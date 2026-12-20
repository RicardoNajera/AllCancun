// deno-lint-ignore-file no-explicit-any
/* =====================================================================
   All Cancún — Edge Function: `buscar-google`
   ---------------------------------------------------------------------
   Buscador con la calidad de Google Maps, pero pagando lo mínimo:

     1. Llega la consulta del cliente (GET ?q=clinica+juarez&lat&lng).
     2. Se normaliza y se busca en `public.geocache` (30 días).
        Si ya se preguntó antes → se responde desde Postgres. Costo: $0.
     3. Si es nueva, se llama a Google Places API (New) `places:searchText`
        con un field mask mínimo y sesgo a Cancún.
     4. Los resultados se guardan en `public.lugares` (fuente='google')
        para que el buscador propio los tenga siempre, y en `geocache`.
     5. Se devuelve: [{ id, nombre, direccion, categoria, lat, lng }]

   El mapa NO usa Google: se sigue dibujando con MapLibre + OpenFreeMap y
   las rutas con OSRM. Google solo se usa para ENCONTRAR lugares.

   Secretos necesarios (Supabase → Edge Functions → Secrets):
     GOOGLE_MAPS_API_KEY = clave de Google Cloud con Places API (New)
   Deploy:
     supabase functions deploy buscar-google --no-verify-jwt
   ===================================================================== */

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const CANCUN = { lat: 21.1619, lng: -86.8515 };
/* Área de servicio: Cancún + Zona Hotelera + Puerto Juárez */
const BBOX = { west: -87.15, south: 21.02, east: -86.65, north: 21.35 };

const CACHE_DIAS = 30;
/* Solo se piden los campos que la app usa. Cuantos menos campos, más
   barata la categoría de cobro: nada de fotos, reseñas, horarios ni
   calificaciones (esas son las caras). */
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.shortFormattedAddress",
  "places.location",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.types",
].join(",");

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dentroDeCancun(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= BBOX.south && lat <= BBOX.north &&
    lng >= BBOX.west && lng <= BBOX.east
  );
}

interface Resultado {
  id: string;
  nombre: string;
  direccion: string;
  categoria: string;
  lat: number;
  lng: number;
}

async function buscarEnGoogle(
  q: string,
  lat: number,
  lng: number,
  limite: number,
  apiKey: string,
): Promise<Resultado[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({
      textQuery: q,
      languageCode: "es",
      regionCode: "MX",
      maxResultCount: limite,
      /* Sesgo fuerte a Cancún: lo que esté lejos no sirve para un mototaxi.
         (Si el usuario está en otro punto, se usa su posición.) */
      locationBias: {
        circle: {
          center: { latitude: lat, longitude: lng },
          radius: 22000,
        },
      },
    }),
  });

  if (!res.ok) {
    const texto = await res.text().catch(() => "");
    throw new Error(`google ${res.status}: ${texto.slice(0, 300)}`);
  }

  const data = await res.json();
  const lugares: any[] = data?.places || [];

  return lugares
    .map((p) => ({
      id: String(p.id || ""),
      nombre: String(p.displayName?.text || "").trim(),
      direccion: String(p.shortFormattedAddress || p.formattedAddress || "").trim(),
      categoria: String(p.primaryType || p.types?.[0] || "").trim(),
      lat: Number(p.location?.latitude),
      lng: Number(p.location?.longitude),
    }))
    .filter((r) => r.id && r.nombre && dentroDeCancun(r.lat, r.lng));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url = new URL(req.url);
  const crudo = (url.searchParams.get("q") || "").trim();
  const lat = Number(url.searchParams.get("lat")) || CANCUN.lat;
  const lng = Number(url.searchParams.get("lng")) || CANCUN.lng;
  const limite = Math.min(15, Math.max(1, Number(url.searchParams.get("limit")) || 8));

  const consulta = normalizar(crudo);
  if (consulta.length < 3) return json({ resultados: [], fuente: "corto" });

  const apiKey = Deno.env.get("GOOGLE_MAPS_API_KEY") || "";
  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  /* 1) Caché: misma consulta en los últimos 30 días → $0 */
  try {
    const { data: hit } = await sb
      .from("geocache")
      .select("resultado, creado_en")
      .eq("consulta", consulta)
      .maybeSingle();

    if (hit?.resultado) {
      const edadMs = Date.now() - new Date(hit.creado_en).getTime();
      if (edadMs < CACHE_DIAS * 24 * 60 * 60 * 1000) {
        return json({ resultados: hit.resultado, fuente: "cache" });
      }
    }
  } catch {
    /* Si la tabla no existe (falta el SQL 24), se sigue sin caché */
  }

  if (!apiKey) {
    return json({ resultados: [], fuente: "sin-llave", error: "Falta GOOGLE_MAPS_API_KEY" }, 200);
  }

  /* 2) Google Places (New) */
  let resultados: Resultado[];
  try {
    resultados = await buscarEnGoogle(crudo, lat, lng, limite, apiKey);
  } catch (err) {
    return json({ resultados: [], fuente: "error", error: String((err as Error).message) }, 502);
  }

  /* 3) Guardar en los lugares propios para el futuro (y para el resto de
        búsquedas que no pasen por Google). Si falla, no es crítico. */
  if (resultados.length) {
    try {
      await sb.from("lugares").upsert(
        resultados.map((r) => ({
          nombre: r.nombre,
          categoria: r.categoria || null,
          direccion: r.direccion || null,
          lat: r.lat,
          lng: r.lng,
          fuente: "google",
          externo_id: r.id,
          activo: true,
        })),
        { onConflict: "fuente,externo_id", ignoreDuplicates: false },
      );
    } catch {
      /* la tabla lugares puede no existir aún: no bloquea la respuesta */
    }

    try {
      await sb.from("geocache").upsert({
        consulta,
        resultado: resultados,
        creado_en: new Date().toISOString(),
      });
    } catch {
      /* sin caché: la siguiente vez se vuelve a preguntar a Google */
    }
  }

  return json({ resultados, fuente: "google" });
});
