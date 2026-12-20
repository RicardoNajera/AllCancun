#!/usr/bin/env node
/* =====================================================================
   Importa los lugares (POIs) de Cancún desde OpenStreetMap a la tabla
   `lugares` de Supabase.  Costo: $0.  Se corre 1 vez al mes, no por
   usuario.

   Trae: clínicas, hospitales, farmacias, escuelas, plazas, tiendas,
   restaurantes, bancos, oficinas, etc. — con nombre, dirección, colonia
   y coordenadas.  Con esto el buscador responde "clínica Juárez está en
   tal lugar" sin Google.

   Uso (Node 18+):
     $env:SUPABASE_URL="https://xxxx.supabase.co"
     $env:SUPABASE_SERVICE_ROLE_KEY="eyJ..."   # nunca en el navegador
     node importar-lugares-osm.mjs

   Variables opcionales:
     CON_DIRECCIONES=1   también importa casas/números (pesado)
     BBOX="21.02,-87.15,21.35,-86.65"  sur,oeste,norte,este
   ===================================================================== */

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.ALL_CANCUN_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BBOX = (process.env.BBOX || "21.02,-87.15,21.35,-86.65").split(",").map(Number);
const CON_DIRECCIONES = process.env.CON_DIRECCIONES === "1";

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno.");
  process.exit(1);
}

const [sur, oeste, norte, este] = BBOX;
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function consulta() {
  const b = `${(sur - 0.002).toFixed(4)},${(oeste - 0.002).toFixed(4)},${(norte + 0.002).toFixed(4)},${(este + 0.002).toFixed(4)}`;
  const partes = [
    `nwr["name"]["amenity"](${b});`,
    `nwr["name"]["shop"](${b});`,
    `nwr["name"]["leisure"](${b});`,
    `nwr["name"]["tourism"](${b});`,
    `nwr["name"]["office"](${b});`,
    `nwr["name"]["healthcare"](${b});`,
    `nwr["name"]["craft"](${b});`,
    `nwr["name"]["club"](${b});`,
    `nwr["name"]["public_transport"](${b});`,
  ];
  if (CON_DIRECCIONES) {
    partes.push(`nwr["addr:street"]["addr:housenumber"](${b});`);
  }
  return `[out:json][timeout:180];(${partes.join("")});out center tags;`;
}

function categoriaDe(tags = {}) {
  return (
    tags.healthcare || tags.amenity || tags.shop || tags.leisure ||
    tags.tourism || tags.office || tags.craft || tags.club ||
    tags.public_transport || "lugar"
  );
}

function direccionDe(tags = {}) {
  const calle = tags["addr:street"] || "";
  const num = tags["addr:housenumber"] || "";
  return [calle, num].filter(Boolean).join(" ").trim() || null;
}

function filaDe(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  const nombre = String(t.name || "").trim();
  if (!nombre || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    nombre,
    alias: t["alt_name"] || t["short_name"] || t["loc_name"] || null,
    categoria: categoriaDe(t),
    direccion: direccionDe(t),
    colonia: t["addr:suburb"] || t["addr:neighbourhood"] || t["addr:quarter"] || null,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    telefono: t.phone || t["contact:phone"] || null,
    fuente: "osm",
    externo_id: `${el.type}/${el.id}`,
    activo: true,
  };
}

async function overpass(q) {
  let ultimoError;
  for (const url of OVERPASS) {
    try {
      console.log(`Consultando Overpass: ${url} …`);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(q),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return data.elements || [];
    } catch (err) {
      ultimoError = err;
      console.warn(`  falló: ${err.message}`);
    }
  }
  throw ultimoError;
}

async function upsert(rows) {
  const url = `${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/lugares?on_conflict=fuente,externo_id`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const texto = await res.text().catch(() => "");
    throw new Error(`Supabase ${res.status}: ${texto.slice(0, 300)}`);
  }
}

async function main() {
  const elementos = await overpass(consulta());
  console.log(`Elementos devueltos por OSM: ${elementos.length}`);

  const vistos = new Set();
  const filas = [];
  for (const el of elementos) {
    const f = filaDe(el);
    if (!f) continue;
    const llave = `${f.nombre.toLowerCase()}|${Math.round(f.lat * 500)}|${Math.round(f.lng * 500)}`;
    if (vistos.has(llave)) continue;
    vistos.add(llave);
    filas.push(f);
  }
  console.log(`Lugares con nombre y coordenadas: ${filas.length}`);

  const TAM = 500;
  for (let i = 0; i < filas.length; i += TAM) {
    const lote = filas.slice(i, i + TAM);
    await upsert(lote);
    console.log(`  subidos ${Math.min(i + TAM, filas.length)} / ${filas.length}`);
  }
  console.log("Listo. Prueba en Supabase:");
  console.log("  select * from public.buscar_lugares('clinica juarez', 21.1619, -86.8515, 5);");
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
