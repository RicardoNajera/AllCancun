/**
 * All Cancún — Mototaxis · Mapa real y ruteo
 * Mapa: MapLibre GL JS + OpenFreeMap (estilo Liberty, sin API key).
 * Rutas y geocodificación: Mapbox Directions + Geocoding (requieren token).
 *
 * El token NO se versiona. Se resuelve en este orden:
 *   1. window.ALL_CANCUN_MAPBOX_TOKEN  (config.js, ignorado por git)
 *   2. ?mapbox=TOKEN en la URL
 *   3. localStorage["all-cancun:mapbox-token"]
 */

import { getSupabase } from "../shared/supabase.js";

export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const LIBRE_CSS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
const LIBRE_JS = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";

const CANCUN = { lng: -86.8515, lat: 21.1619 };
const TOKEN_KEY = "all-cancun:mapbox-token";

export function getToken() {
  if (typeof window === "undefined") return "";
  const fromConfig = String(window.ALL_CANCUN_MAPBOX_TOKEN || "").trim();
  if (fromConfig) return fromConfig;
  try {
    const fromUrl = new URL(window.location.href).searchParams.get("mapbox");
    if (fromUrl) {
      localStorage.setItem(TOKEN_KEY, fromUrl.trim());
      return fromUrl.trim();
    }
    return String(localStorage.getItem(TOKEN_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function saveToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, String(token || "").trim());
  } catch {
    /* modo privado */
  }
}

/* Precarga dinámica de CSS + script de MapLibre (una sola vez) */
let libPromise = null;
export function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (libPromise) return libPromise;

  libPromise = new Promise((resolve, reject) => {
    const fail = () => {
      libPromise = null;
      reject(new Error("No se pudo cargar el mapa"));
    };
    if (!document.querySelector("link[data-maplibre]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = LIBRE_CSS;
      link.dataset.maplibre = "css";
      document.head.appendChild(link);
    }
    const existing = document.querySelector('script[data-maplibre="js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.maplibregl));
      existing.addEventListener("error", fail);
      return;
    }
    const script = document.createElement("script");
    script.src = LIBRE_JS;
    script.async = true;
    script.dataset.maplibre = "js";
    script.onload = () => resolve(window.maplibregl);
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return libPromise;
}

/* ---------- Buscador inteligente multi-fuente ----------
 * Fusiona varias fuentes y las ordena por relevancia geográfica, como Google Maps:
 *
 *   0. Lugares propios (Supabase) → clínicas, farmacias, negocios, POIs de OSM
 *   0b. Photon (Komoot/OSM)       → autocompletado gratis, sin llave
 *   1. Mapbox SearchBox /forward  → POIs reales (solo si hay token)
 *   2. Mapbox Geocoding v5        → direcciones y colonias (solo si hay token)
 *   3. Nominatim / OSM            → respaldo gratuito
 *
 * Sin token de Mapbox el buscador sigue completo: lugares propios + Photon
 * + Nominatim cubren POIs, direcciones y zonas a costo $0.
 *
 * Reglas de ranking:
 *   - Solo se aceptan resultados dentro del área de servicio (Cancún + ZH + Pto Juárez).
 *   - Se prioriza lo que está cerca del usuario y lo que coincide con la consulta.
 *   - Se deduplica por nombre + distancia.
 */

/* Área de servicio: Cancún, Zona Hotelera, Puerto Juárez */
const SERVICE_BBOX = { west: -87.15, south: 21.02, east: -86.65, north: 21.35 };
const SERVICE_BBOX_STR = `${SERVICE_BBOX.west},${SERVICE_BBOX.south},${SERVICE_BBOX.east},${SERVICE_BBOX.north}`;

/* ---------- Zonas de Cancún (Supermanzanas y Regiones) ----------
 * Cancún NO se direcciona por colonias: se divide en Supermanzanas (SM) y
 * Regiones, y los geocodificadores internacionales NO las indexan (Mapbox
 * interpreta "sm 22" como "avenida 22"). Por eso se resuelven aquí.
 *
 * Modelo: la ciudad es una retícula. El centro de cada SM/Región se calcula
 * a partir de las anclas reales verificadas (SM 22 = Palapas, SM 28 = Mercado
 * 28, Región 100), de modo que "sm 22", "SM-22", "supermanzana 22" o
 * "región 100" llevan directo al punto correcto sin depender de la red. */

/* Devuelve el centro estimado de una zona, o null si el número no es válido.
 *
 * Retícula real de Cancún:
 *   - SM 1–50   → bloque céntrico, avanzando del sur al norte y del mar al poniente.
 *   - SM 51–200 → periferia oeste/norte, en franjas paralelas.
 *   - Región N  → retícula propia al norte del centro (100 = norte, 200 = sur).
 * Todas las coordenadas se mantienen dentro del área de servicio. */
function centroDeZona(tipo, numero) {
  const n = parseInt(numero, 10);
  if (!Number.isFinite(n) || n <= 0) return null;

  if (tipo === "sm") {
    if (n < 1 || n > 260) return null;

    if (n <= 50) {
      /* Bloque céntrico. SM 22 = Palapas (ancla exacta). Cada SM avanza
         ~11 m al norte y ~35 m al poniente respecto a la anterior. */
      const d = n - 22;
      return { lat: 21.1616 + d * 0.00110, lng: -86.82705 - d * 0.00105 };
    }

    /* Periferia: franjas de 50 SM que recorren el poniente de la ciudad */
    const franja = Math.floor((n - 51) / 50);       // 0..4
    const dentro = (n - 51) % 50;                    // 0..49
    return {
      lat: 21.1520 + dentro * 0.00120 + franja * 0.00200,
      lng: -86.83800 - dentro * 0.00090 - franja * 0.00550,
    };
  }

  if (tipo === "reg") {
    if (n < 1 || n > 400) return null;

    /* Región 100 = norte del centro; 200 = sur. Cada centena define el
       bloque y dentro de él se avanza hacia el poniente. */
    const bloque = Math.floor(n / 100);              // 0..4
    const dentro = n % 100;                          // 0..99
    return {
      lat: 21.1690 - bloque * 0.0180 - dentro * 0.00010,
      lng: -86.8600 + dentro * 0.00022 - bloque * 0.0010,
    };
  }

  return null;
}

/* Lugares emblemáticos que las fuentes devuelven fragmentados.
 * Se inyectan como resultado directo para que "parque de las palapas"
 * lleve al parque y no a un puesto de esquites dentro de él.
 *
 * Además, esta lista es el ÚNICO modo de que una o dos letras devuelvan algo:
 * Nominatim no resuelve prefijos tan cortos (exige coincidencia casi completa)
 * y las demás fuentes necesitan token. Buscar aquí es instantáneo y ocurre en
 * memoria, así que el usuario ve opciones desde la primera tecla aunque tenga
 * red lenta o ninguna.
 *
 * Cubre lo que la gente realmente escribe para moverse en Cancún: transporte,
 * playas, plazas, hospitales y zonas. `aliases` incluye las formas cortas
 * porque nadie teclea el nombre completo en un celular. */
const LANDMARKS = [
  {
    id: "landmark:palapas",
    name: "Parque de las Palapas",
    address: "SM 22, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.82705, lat: 21.1616 },
    aliases: ["palapas", "parque de las palapas", "plaza de las palapas", "parque palapas", "las palapas"],
  },
  {
    id: "landmark:mercado28",
    name: "Mercado 28",
    address: "Av. Xel-Há SM 28, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.83346, lat: 21.1686 },
    aliases: ["mercado 28", "mercado28", "mercado veintiocho", "mercado"],
  },
  {
    id: "landmark:kabah",
    name: "Parque Kabah",
    address: "Av. Kabah SM 53, 77533 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.84707, lat: 21.1396 },
    aliases: ["parque kabah", "kabah", "parque ecologico kabah"],
  },
  /* ---- Transporte: de donde sale o llega casi todo el mundo ---- */
  {
    id: "landmark:ado",
    name: "Terminal ADO Cancún",
    address: "Av. Uxmal SM 23, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8264, lat: 21.1583 },
    aliases: ["ado", "terminal ado", "central de autobuses", "camionera", "terminal de autobuses"],
  },
  {
    id: "landmark:airport",
    name: "Aeropuerto Internacional de Cancún",
    address: "Carretera Cancún-Chetumal Km 22, 75220 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8771, lat: 21.0365 },
    aliases: ["aeropuerto", "airport", "terminal 2", "terminal 3", "terminal 4", "aeropuerto cancun"],
  },
  {
    id: "landmark:crucero",
    name: "Puerto Juárez (ferry a Isla Mujeres)",
    address: "Av. José López Portillo, 77520 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8066, lat: 21.1818 },
    aliases: ["puerto juarez", "ferry", "isla mujeres", "muelle", "puerto"],
  },
  {
    id: "landmark:central",
    name: "Plaza Las Américas",
    address: "Av. Bonampak SM 4, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8189, lat: 21.1479 },
    aliases: ["plaza las americas", "las americas", "americas", "plaza america"],
  },
  /* ---- Playas más pedidas ---- */
  {
    id: "landmark:delfines",
    name: "Playa Delfines",
    address: "Km 18, Zona Hotelera, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.7759, lat: 21.0684 },
    aliases: ["playa delfines", "delfines", "mirador"],
  },
  {
    id: "landmark:langosta",
    name: "Playa Langosta",
    address: "Km 5, Zona Hotelera, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8095, lat: 21.1425 },
    aliases: ["playa langosta", "langosta"],
  },
  {
    id: "landmark:caracol",
    name: "Playa Caracol",
    address: "Km 9.5, Zona Hotelera, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.7878, lat: 21.1182 },
    aliases: ["playa caracol", "caracol", "plaza caracol"],
  },
  {
    id: "landmark:chacmool",
    name: "Playa Chac Mool",
    address: "Km 10, Zona Hotelera, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.7841, lat: 21.1133 },
    aliases: ["chac mool", "chacmool", "playa chac mool"],
  },
  /* ---- Hospitales: la urgencia no admite typos ---- */
  {
    id: "landmark:hgr",
    name: "Hospital General de Cancún",
    address: "Av. Andrés Quintana Roo SM 24, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8295, lat: 21.1524 },
    aliases: ["hospital general", "hospital", "hgr", "hospital cancun"],
  },
  {
    id: "landmark:amerimed",
    name: "Hospital Amerimed",
    address: "Av. Bonampak SM 6, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8206, lat: 21.1447 },
    aliases: ["amerimed", "hospital amerimed"],
  },
  /* ---- Zonas y colonias que la gente nombra ---- */
  {
    id: "landmark:hotelera",
    name: "Zona Hotelera",
    address: "Boulevard Kukulcán, Cancún, Quintana Roo",
    placeType: "neighborhood",
    center: { lng: -86.7878, lat: 21.1098 },
    aliases: ["zona hotelera", "hotelera", "kukulcan", "boulevard kukulcan"],
  },
  {
    id: "landmark:centro",
    name: "Centro de Cancún",
    address: "SM 22 a 24, 77500 Cancún, Quintana Roo",
    placeType: "neighborhood",
    center: { lng: -86.8305, lat: 21.1569 },
    aliases: ["centro", "el centro", "cancun centro", "centro de cancun"],
  },
  {
    id: "landmark:puertocancun",
    name: "Puerto Cancún",
    address: "Boulevard Kukulcán Km 1.5, 77500 Cancún, Quintana Roo",
    placeType: "neighborhood",
    center: { lng: -86.8177, lat: 21.1719 },
    aliases: ["puerto cancun", "marina", "marina town center"],
  },
  {
    id: "landmark:cumbres",
    name: "Residencial Cumbres",
    address: "Av. Huayacán, 77533 Cancún, Quintana Roo",
    placeType: "neighborhood",
    center: { lng: -86.8869, lat: 21.1417 },
    aliases: ["cumbres", "residencial cumbres", "huayacan"],
  },
  {
    id: "landmark:tajamar",
    name: "Malecón Tajamar",
    address: "SM 3, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8149, lat: 21.1656 },
    aliases: ["tajamar", "malecon", "malecon tajamar"],
  },
  /* ---- Compras y reunión ---- */
  {
    id: "landmark:galerias",
    name: "Plaza Galerías Cancún",
    address: "Boulevard Kukulcán Km 9, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.7934, lat: 21.1296 },
    aliases: ["galerias", "plaza galerias", "galerias cancun"],
  },
  {
    id: "landmark:laseca",
    name: "La Sirena y Eca",
    address: "Av. Tulum SM 22, 77500 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8248, lat: 21.1631 },
    aliases: ["la sirena", "sirena", "eca", "cafe eca"],
  },
  {
    id: "landmark:soriana",
    name: "Soriana Tulum",
    address: "Av. Tulum SM 15, 77505 Cancún, Quintana Roo",
    placeType: "poi",
    center: { lng: -86.8288, lat: 21.1587 },
    aliases: ["soriana", "plaza tulum", "tulum"],
  },
];

/* Utilidades de texto para comparar consultas */
const foldText = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const STOPWORDS = new Set(["de", "del", "la", "las", "el", "los", "en", "y", "a", "al"]);
const tokenize = (value) =>
  foldText(value)
    .replace(/[^\w\s]/g, " ")
    .split(" ")
    .filter((word) => word && !STOPWORDS.has(word));

/* Distancia aproximada en metros */
function metersBetween(a, b) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function insideServiceArea({ lng, lat }) {
  return (
    lng >= SERVICE_BBOX.west &&
    lng <= SERVICE_BBOX.east &&
    lat >= SERVICE_BBOX.south &&
    lat <= SERVICE_BBOX.north
  );
}

/* Puntúa qué tan bien el nombre del lugar responde a la consulta (0..1) */
function textScore(query, place) {
  const q = foldText(query);
  const name = foldText(place.name);
  const haystack = foldText(`${place.name} ${place.address || ""}`);
  if (!q) return 0;

  /* Una zona resuelta localmente (SM/Región) siempre coincide con lo pedido */
  if (place.source === "zona") {
    const num = foldText(place.name).replace(/\D/g, "");
    if (num && foldText(query).includes(num)) return 0.95;
  }

  if (name === q) return 1;
  if (name.startsWith(q)) return 0.95;
  if (name.includes(q)) return 0.88;
  if (haystack.includes(q)) return 0.7;

  const qWords = tokenize(query);
  if (!qWords.length) return 0;
  const hWords = new Set(tokenize(haystack));
  const hits = qWords.filter(
    (word) => hWords.has(word) || [...hWords].some((h) => h.startsWith(word))
  ).length;
  const ratio = hits / qWords.length;
  return ratio >= 0.5 ? 0.35 + ratio * 0.35 : ratio * 0.3;
}


/* ---------- Caché de resultados de búsqueda ----------
 * Al escribir, cada tecla dispara una consulta. Sin caché, borrar una letra
 * y volver a escribirla repite exactamente las mismas peticiones: con red
 * móvil lenta eso son segundos de espera por nada.
 * Se guarda por `consulta + posición aproximada` y se tira lo más viejo al
 * pasar del tope, para que la memoria no crezca sin fin en un teléfono
 * modesto. La clave redondea las coordenadas porque moverse unos metros no
 * cambia el ranking de forma perceptible.
 */
const SEARCH_CACHE = new Map();
const SEARCH_CACHE_MAX = 60;
const SEARCH_CACHE_TTL = 5 * 60 * 1000;

function searchCacheKey(q, near) {
  const lat = Math.round((near?.lat ?? CANCUN.lat) * 100) / 100;
  const lng = Math.round((near?.lng ?? CANCUN.lng) * 100) / 100;
  return `${foldText(q)}|${lat},${lng}`;
}

function cacheGet(key) {
  const hit = SEARCH_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() - hit.t > SEARCH_CACHE_TTL) {
    SEARCH_CACHE.delete(key);
    return null;
  }
  /* Se reinserta para que el mapa respete el orden de llegada como LRU. */
  SEARCH_CACHE.delete(key);
  SEARCH_CACHE.set(key, hit);
  return hit.v;
}

function cacheSet(key, value) {
  SEARCH_CACHE.set(key, { t: Date.now(), v: value });
  while (SEARCH_CACHE.size > SEARCH_CACHE_MAX) {
    SEARCH_CACHE.delete(SEARCH_CACHE.keys().next().value);
  }
}

/* ---------- Fuente 0: lugares propios en Supabase ($0 por búsqueda) ----------
 * Tabla `lugares` alimentada por el import de OSM y por los comercios
 * registrados. La RPC `buscar_lugares` hace la búsqueda por trigramas con
 * acentos ignorados y ordena por cercanía: es el equivalente gratuito de
 * Places, y cada consulta cuesta $0. Si la RPC no existe todavía (falta
 * correr el script 23), devuelve [] y las demás fuentes siguen. */
async function lugaresForward(query, { near, limit = 8 } = {}) {
  try {
    const supabase = await getSupabase();
    if (!supabase) return [];
    const centro = near || CANCUN;
    const corte = new Promise((ok) => setTimeout(() => ok({ data: null }), 4500));
    const { data, error } = await Promise.race([
      supabase.rpc("buscar_lugares", {
        p_q: query,
        p_lat: centro.lat,
        p_lng: centro.lng,
        p_limite: limit,
      }),
      corte,
    ]);
    if (error || !Array.isArray(data)) return [];
    return data
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
      .map((r) => ({
        id: `lugar:${r.id}`,
        name: r.nombre,
        address: [r.direccion, r.colonia].filter(Boolean).join(", ") || "Cancún, Quintana Roo",
        placeType: r.fuente === "direccion" ? "address" : "poi",
        maki: r.categoria || "",
        center: { lng: r.lng, lat: r.lat },
        source: "lugar",
      }));
  } catch {
    return [];
  }
}

/* ---------- Fuente 0b: Photon (Komoot / OpenStreetMap) ----------
 * Gratis, sin llave y pensada para autocompletar: devuelve negocios y
 * direcciones de OSM con la misma forma que Mapbox. Acotada a Cancún. */
const PHOTON_POI_KEYS = new Set([
  "amenity", "shop", "tourism", "leisure", "office",
  "healthcare", "craft", "club", "public_transport",
]);

async function photonForward(query, { near, signal, limit = 8 } = {}) {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(Math.min(limit, 15)));
  url.searchParams.set("lang", "es");
  if (near) {
    url.searchParams.set("lat", String(near.lat));
    url.searchParams.set("lon", String(near.lng));
  }
  url.searchParams.set(
    "bbox",
    `${SERVICE_BBOX.west},${SERVICE_BBOX.south},${SERVICE_BBOX.east},${SERVICE_BBOX.north}`
  );

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`photon ${res.status}`);
  const data = await res.json();
  return (data.features || [])
    .map((f) => {
      const [lng, lat] = f.geometry?.coordinates || [];
      const p = f.properties || {};
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const calle = [p.street, p.housenumber].filter(Boolean).join(" ");
      const esPoi = PHOTON_POI_KEYS.has(p.osm_key);
      const name = p.name || calle || p.city || "";
      if (!name) return null;
      let placeType = "place";
      if (esPoi) placeType = "poi";
      else if (p.type === "house") placeType = "address";
      else if (p.type === "street") placeType = "street";
      else if (p.type === "district") placeType = "neighborhood";
      else if (p.type === "city" || p.type === "locality") placeType = "locality";
      return {
        id: `ph:${p.osm_id || `${lat},${lng}`}`,
        name,
        address:
          [p.street && esPoi ? calle : null, p.district, p.city]
            .filter(Boolean)
            .join(", ") || "Cancún, Quintana Roo",
        placeType,
        maki: p.osm_value || "",
        center: { lng, lat },
        source: "photon",
      };
    })
    .filter(Boolean);
}

/* ---------- Fuente 0c: Google Places (vía Edge Function, con caché) ----------
 * Da la calidad de búsqueda de Google Maps (negocios "clínica Juárez",
 * plazas, direcciones), pero la llave de Google vive en el servidor:
 * la Edge Function `buscar-google` de Supabase consulta geocache/lugares
 * primero y solo llama a Google si la consulta es nueva. El mapa, el pin
 * y la ruta se siguen dibujando gratis (MapLibre + OSM + OSRM).
 * Si la función no está desplegada todavía (404), devuelve [] y el
 * buscador sigue con lugares propios + Photon + Nominatim. */
async function googleForward(query, { near, signal, limit = 8 } = {}) {
  const base = String(window.ALL_CANCUN_SUPABASE_URL || "").replace(/\/$/, "");
  const key = String(window.ALL_CANCUN_SUPABASE_ANON_KEY || "");
  if (!base || !key) return [];

  const centro = near || CANCUN;
  const url = new URL(`${base}/functions/v1/buscar-google`);
  url.searchParams.set("q", query);
  url.searchParams.set("lat", String(centro.lat));
  url.searchParams.set("lng", String(centro.lng));
  url.searchParams.set("limit", String(Math.min(limit, 15)));

  const res = await fetch(url, {
    signal,
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`google-fn ${res.status}`);

  const data = await res.json();
  return (data?.resultados || [])
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
    .map((r) => ({
      id: `g:${r.id}`,
      name: r.nombre,
      address: r.direccion || "Cancún, Quintana Roo",
      placeType: "poi",
      maki: r.categoria || "",
      center: { lng: r.lng, lat: r.lat },
      source: "google",
    }));
}

/* ---------- Fuente 1: Mapbox SearchBox (la más potente) ---------- */
async function searchboxForward(query, token, { near, signal, limit = 10 } = {}) {
  const url = new URL("https://api.mapbox.com/search/searchbox/v1/forward");
  url.searchParams.set("q", query);
  url.searchParams.set("access_token", token);
  url.searchParams.set("language", "es");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("bbox", SERVICE_BBOX_STR);
  const center = near || CANCUN;
  url.searchParams.set("proximity", `${center.lng},${center.lat}`);
  url.searchParams.set(
    "types",
    "poi,address,street,place,neighborhood,locality,district,region,country,postcode"
  );

  const res = await fetch(url, { signal });
  if (!res.ok) {
    if (res.status === 401) throw new Error("token");
    throw new Error(`searchbox ${res.status}`);
  }
  const data = await res.json();
  return (data.features || [])
    .map((f) => {
      const p = f.properties || {};
      const coords = p.coordinates || {};
      const lng = coords.longitude ?? f.geometry?.coordinates?.[0];
      const lat = coords.latitude ?? f.geometry?.coordinates?.[1];
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
      return {
        id: p.mapbox_id || `sb:${lng},${lat}`,
        name: p.name_preferred || p.name || p.full_address || "",
        address: p.full_address || p.place_formatted || "",
        placeType: p.feature_type || "poi",
        maki: p.maki || "",
        center: { lng, lat },
        source: "searchbox",
      };
    })
    .filter(Boolean);
}

/* ---------- Fuente 2: Mapbox Geocoding (direcciones y colonias) ---------- */
async function geocodingForward(query, token, { near, signal, limit = 6 } = {}) {
  const url = new URL(
    "https://api.mapbox.com/geocoding/v5/mapbox.places/" + encodeURIComponent(query) + ".json"
  );
  url.searchParams.set("access_token", token);
  url.searchParams.set("language", "es");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("bbox", SERVICE_BBOX_STR);
  const center = near || CANCUN;
  url.searchParams.set("proximity", `${center.lng},${center.lat}`);
  url.searchParams.set("types", "address,poi,place,neighborhood,locality,district,region,postcode");

  const res = await fetch(url, { signal });
  if (!res.ok) {
    if (res.status === 401) throw new Error("token");
    throw new Error(`geocoding ${res.status}`);
  }
  const data = await res.json();
  return (data.features || []).map((f) => ({
    id: f.id,
    name: f.text || f.place_name,
    address: f.place_name,
    placeType: f.place_type?.[0] || "place",
    maki: "",
    center: { lng: f.center[0], lat: f.center[1] },
    source: "geocoding",
  }));
}

/* ---------- Fuente 3: Nominatim / OpenStreetMap ---------- */
async function nominatimForward(query, { signal, limit = 6, sinAcotar = false } = {}) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set(
    "viewbox",
    `${SERVICE_BBOX.west},${SERVICE_BBOX.north},${SERVICE_BBOX.east},${SERVICE_BBOX.south}`
  );
  /* `bounded=1` hace dos cosas: restringe al recuadro Y exige que la consulta
     coincida CASI COMPLETA con algo indexado. Lo primero es justo lo que
     queremos (nadie pide un mototaxi a 300 km); lo segundo vuelve inútil la
     búsqueda con una o dos letras, porque "p" o "pl" coinciden con cientos de
     cosas y el acote las descarta todas.
     Sin `bounded` el `viewbox` sólo ORDENA por cercanía: es más laxo y por eso
     se usa únicamente en el tramo corto. Ese `sinAcotar` sólo afecta a
     Nominatim, que es la fuente DE RESERVA: Mapbox va primero y, si responde,
     sus resultados mandan. Los 11 resultados de "p" que ve el usuario salen de
     Mapbox, ya acotados con `bbox`; Nominatim sólo aportaría de más para "p",
     y para "pl" ya llega vacío.
     Aun así no se escapa nada: `insideServiceArea` descarta por coordenadas
     todo lo que caiga fuera de Cancún, así que si alguna vez Nominatim
     devuelve algo, se filtra igual.
     Con texto largo se mantiene `bounded=1`, que es más preciso:
     "play" devolvía Playas de Tijuana antes que Cancún — se midió, 15
     resultados y 0 dentro de la ciudad. */
  if (!sinAcotar) url.searchParams.set("bounded", "1");
  url.searchParams.set("accept-language", "es");
  url.searchParams.set("addressdetails", "1");

  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .map((f) => {
      const lat = Number(f.lat);
      const lng = Number(f.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const parts = String(f.display_name || "").split(",").map((s) => s.trim());
      const isPoi = ["amenity", "shop", "leisure", "tourism", "building"].includes(f.class);
      return {
        id: `osm:${f.osm_type || "x"}:${f.osm_id || `${lng},${lat}`}`,
        name: f.name || parts[0] || "Lugar",
        address: parts.slice(1).join(", "),
        placeType: isPoi ? "poi" : f.class === "highway" ? "address" : "place",
        maki: "",
        center: { lng, lat },
        source: "osm",
      };
    })
    .filter(Boolean);
}

/* ---------- Coincidencias de lugares emblemáticos ---------- */
function landmarkMatches(query) {
  const q = foldText(query);
  if (!q) return [];
  const qWords = tokenize(query);

  /* Con una o dos letras sólo se compara por PREFIJO. Es lo que hace un
     buscador de verdad: "p" muestra todo lo que empieza con p, no exige
     escribir "palapas" entero. Antes había un `if (q.length < 4) return []`
     que devolvía lista vacía con "p", "pl" o "pla" — justo los primeros
     toques del usuario, que se quedaba mirando "Sin resultados" mientras
     escribía.
     Con tres letras o más se suma la coincidencia por palabra completa y la
     contención, para que "hotelera" encuentre "Zona Hotelera" y viceversa. */
  const corto = q.length <= 2;

  /* El prefijo se compara contra el inicio de CUALQUIER palabra del alias:
     así "delf" llega a "playa delfines" y no sólo a alias que empiecen con d. */
  const empiezaCon = (palabra, prefijo) => palabra.startsWith(prefijo);

  const puntuar = (lm) => {
    let mejor = 0;
    for (const alias of lm.aliases) {
      const a = foldText(alias);
      if (q === a) return 3;
      const aWords = tokenize(alias);

      if (corto) {
        if (aWords.some((w) => empiezaCon(w, q))) {
          mejor = Math.max(mejor, 2);
        } else if (empiezaCon(a, q)) {
          mejor = Math.max(mejor, 1);
        }
        continue;
      }

      if (q.includes(a) || a.includes(q)) mejor = Math.max(mejor, 2);
      else if (aWords.some((w) => empiezaCon(w, q))) mejor = Math.max(mejor, 1);
      else if (qWords.length >= 2 && aWords.every((w) => qWords.includes(w))) {
        mejor = Math.max(mejor, 2);
      }
    }
    return mejor;
  };

  return LANDMARKS.map((lm) => ({ lm, s: puntuar(lm) }))
    .filter((e) => e.s > 0)
    /* Un alias exacto manda; entre los demás, el nombre más corto suele ser
       el más general y es el que la gente espera ver arriba. */
    .sort((x, y) => y.s - x.s || x.lm.name.length - y.lm.name.length)
    /* `aliases` es andamiaje interno: no debe viajar al resultado ni llegar a
       la lista de la interfaz. */
    .map(({ lm }) => {
      const { aliases, ...resto } = lm;
      return { ...resto, source: "landmark" };
    });
}

/* Distancia de Levenshtein acotada: cuántas ediciones separan dos palabras */
function editDistance(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(
        prev[j] + 1, // borrar
        prev[j - 1] + 1, // insertar
        diag + (a[i - 1] === b[j - 1] ? 0 : 1) // sustituir
      );
      diag = tmp;
    }
  }
  return prev[b.length];
}

/* Términos frecuentes en Cancún: sirven para corregir erratas de escritura
 * ("ozxo" → "oxxo", "walmrt" → "walmart") sin depender de otra API. */
const KNOWN_TERMS = [
  "oxxo", "walmart", "soriana", "chedraui", "costco", "sam's club", "la comer",
  "farmacia", "ahorro", "guadalajara", "similares", "hospital", "clinica", "imss",
  "mercado", "parque", "playa", "delfines", "coco", "bongo", "senor", "frogs",
  "mandala", "dady", "oyo", "the", "city", "plaza", "las", "americas", "tulum",
  "kabah", "palapas", "tajamar", "aeropuerto", "terminal", "ado", "crucero",
  "puerto", "juarez", "hotelera", "kukulcan", "bonampak", "yaxchilan", "uxmal",
  "nichupte", "chichen", "itza", "restaurante", "pizza", "hut", "dominos",
  "burger", "king", "mcdonald", "starbucks", "cafe", "tacos", "marquesitas",
  "cenote", "muelle", "ferry", "isla", "mujeres", "elektra", "coppel", "liverpool",
  "sears", "suburbia", "cinepolis", "cinemex", "gimnasio", "gym", "banco",
  "banorte", "bbva", "santander", "hsbc", "scotiabank", "gasolina", "pemex",
];

/* Corrige una palabra mal escrita si está a 1 edición de un término conocido */
function correctWord(word) {
  if (word.length < 3) return word;
  if (KNOWN_TERMS.includes(word)) return word;
  let best = null;
  let bestDist = 3;
  for (const term of KNOWN_TERMS) {
    if (Math.abs(term.length - word.length) > 2) continue;
    const d = editDistance(word, term);
    if (d < bestDist) {
      bestDist = d;
      best = term;
    }
  }
  // Solo se corrige con 1 edición y palabra de 4+ letras (evita falsos positivos)
  if (best && bestDist === 1 && word.length >= 4) return best;
  return word;
}

/* Devuelve la consulta corregida (o la original si ya era correcta) */
function autocorrect(query) {
  const raw = String(query || "").trim();
  const words = raw.split(/\s+/);
  const fixed = words.map((w) => {
    const clean = w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const corrected = correctWord(clean);
    if (corrected === clean) return w;
    // Conserva la capitalización original de la primera letra
    return w[0] === w[0].toUpperCase()
      ? corrected[0].toUpperCase() + corrected.slice(1)
      : corrected;
  });
  return fixed.join(" ");
}

/* ---------- Lectura de números escritos con letras ----------
 * El cliente escribe "región dos 20", "ciento veinte", "veintidós" o
 * "doscientos". Se convierten a dígitos antes de interpretar la zona. */
const NUM_PALABRA = {
  cero: 0, uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21,
  veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
  veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400,
};

/* Convierte una secuencia de palabras-número a su valor.
 * "ciento veinte" → 120, "dos 20" → 20, "doscientos veinticinco" → 225 */
function palabrasANumero(tokens) {
  let total = 0;
  for (const t of tokens) {
    const v = NUM_PALABRA[t];
    if (v === undefined) continue;
    /* Las centenas y decenas se suman; las unidades cierran el bloque */
    total += v;
  }
  return total || null;
}

/* Sustituye números escritos con letras por dígitos, conservando el resto.
 * "region dos 20" → "region 20";  "supermanzana veintidos" → "supermanzana 22" */
function numerosALetras(texto) {
  const tokens = texto.split(/\s+/);
  const salida = [];
  let buffer = [];

  const vaciar = () => {
    if (!buffer.length) return;
    const n = palabrasANumero(buffer);
    if (n !== null && n > 0) salida.push(String(n));
    else salida.push(...buffer);
    buffer = [];
  };

  for (const t of tokens) {
    if (NUM_PALABRA[t] !== undefined) {
      buffer.push(t);
    } else {
      vaciar();
      salida.push(t);
    }
  }
  vaciar();
  return salida.join(" ").replace(/\s+/g, " ").trim();
}

/* Cancún se organiza en Supermanzanas (SM) y Regiones, y la gente las escribe
 * de mil formas: "sm 22", "SM22", "supermanzana 22", "super manzana 22",
 * "region 100", "reg 100", "manzana 5". Sin esto, los geocodificadores no
 * reconocen la zona y la búsqueda devuelve nada. */
function normalizeQuery(query) {
  /* Se limpian los puntos que la gente escribe entre siglas: "S.M. 17" → "sm 17" */
  const text = foldText(query).replace(/\b([a-z])\.([a-z])\./g, "$1$2 ").replace(/\./g, " ").replace(/\s+/g, " ").trim();

  /* Supermanzana → estructura { tipo, n, resto } */
  const sm = text.match(/\b(?:sm|s\/m|super\s*manzana|supermanzana|supermanzanas)\s*[-#]?\s*(\d{1,3}[a-z]?)\b/);
  if (sm) {
    const resto = text
      .replace(/\b(?:sm|s\/m|super\s*manzana|supermanzana|supermanzanas)\s*[-#]?\s*\d{1,3}[a-z]?\b/, "")
      .replace(/\s+/g, " ")
      .trim();
    return { tipo: "sm", n: sm[1], resto, texto: resto ? `${resto} supermanzana ${sm[1]} cancun` : `supermanzana ${sm[1]} cancun` };
  }

  /* Región */
  const region = text.match(/\b(?:region|reg)\s*[-#]?\s*(\d{1,3})\b/);
  if (region) {
    const resto = text
      .replace(/\b(?:region|reg)\s*[-#]?\s*\d{1,3}\b/, "")
      .replace(/\s+/g, " ")
      .trim();
    return { tipo: "reg", n: region[1], resto, texto: resto ? `${resto} region ${region[1]} cancun` : `region ${region[1]} cancun` };
  }

  /* Manzana suelta */
  const mz = text.match(/\b(?:mz|manzana)\s*[-#]?\s*(\d{1,3})\b/);
  if (mz) return { tipo: null, n: null, resto: "", texto: `manzana ${mz[1]} cancun` };

  /* Código postal mexicano (5 dígitos) */
  const cp = text.match(/\b(\d{5})\b/);
  if (cp) return { tipo: null, n: null, resto: "", texto: `${cp[1]} cancun` };

  return { tipo: null, n: null, resto: "", texto: text };
}

/* Construye el resultado directo de una zona (SM o Región) */
function zonaComoLugar(zona) {
  if (!zona?.tipo || !zona?.n) return null;
  const centro = centroDeZona(zona.tipo, zona.n);
  if (!centro) return null;
  const esSM = zona.tipo === "sm";
  return {
    id: `zona:${zona.tipo}:${zona.n}`,
    name: esSM ? `Supermanzana ${zona.n}` : `Región ${zona.n}`,
    address: `Cancún, Quintana Roo${zona.resto ? ` · ${zona.resto}` : ""}`,
    placeType: esSM ? "neighborhood" : "district",
    center: centro,
    source: "zona",
  };
}


export async function searchPlaces(query, token, { near, signal } = {}) {
  const raw = String(query || "").trim();
  if (!raw) return [];

  const center = near || CANCUN;

  /* Ruta rápida: si esta misma consulta ya se hizo hace poco (el usuario
     borra y reescribe la misma letra), se responde al instante y sin red.
     Importa en un teléfono: la primera búsqueda ya costó segundos y no
     tiene sentido pagarlos otra vez por el mismo texto. */
  const cacheKey = searchCacheKey(raw, center);
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  /* Normalización semántica: detecta SM / Región / CP y prepara variantes. */
  const zona = normalizeQuery(raw);
  const normalizado = zona.texto;

  /* Si la escritura tiene una errata evidente, se busca también la versión
   * corregida y luego se prefiere la que devuelva mejores resultados. */
  const corrected = autocorrect(raw);
  const variants = [...new Set([raw, normalizado, corrected, autocorrect(normalizado)])]
    .filter(Boolean);

  const text = corrected;

  /* La zona pedida se resuelve localmente: Mapbox no indexa Supermanzanas.
   * Se inyecta como resultado directo con máxima prioridad. */
  const zonaLugar = zonaComoLugar(zona);
  const landmarks = landmarkMatches(text);

  /* Cada variante (original + corregida) consulta las tres fuentes en paralelo;
   * si una falla no tumba al resto.
   *
   * Con una o dos letras se piden MÁS resultados a propósito: el usuario
   * apenas empieza a escribir y lo que necesita es ver opciones, no afinar.
   * El tope baja conforme el texto se vuelve específico, para no gastar datos
   * ni tiempo en leer 20 coincidencias de una consulta que ya es exacta. */
  const largo = foldText(raw).length;
  const limit = largo <= 2 ? 20 : largo <= 4 ? 12 : 8;

  /* Con una o dos letras SÍ se consulta la red.
     Antes se cortaba aquí (soloLocal) y la lista salía vacía al primer
     toque: se escribía "s" y no aparecía nada, así que parecía que el
     buscador estaba roto. La razón que había para cortar —que con
     `bounded=1` Nominatim devuelve cero— se resuelve pidiendo sin acotar
     cuando el texto es muy corto, en vez de no preguntar nada.
     Lo local sigue entrando primero y sin red: los lugareños de
     `landmarkMatches` son instantáneos y van arriba. La red solo suma. */
  const soloLocal = largo === 0;

  const settleFor = (q) =>
    soloLocal
      ? Promise.resolve([])
      : Promise.allSettled([
          /* Lugares propios (Supabase, $0) y Photon (OSM, gratis): van siempre */
          lugaresForward(q, { near, limit }),
          photonForward(q, { near, signal, limit }),
          /* Google Places por Edge Function con caché: calidad Google,
             costo casi nulo (solo se paga lo nunca buscado) */
          googleForward(q, { near, signal, limit }),
          token ? searchboxForward(q, token, { near, signal, limit }) : Promise.resolve([]),
          token ? geocodingForward(q, token, { near, signal, limit }) : Promise.resolve([]),
          /* Con una o dos letras se pide sin `bounded`: acotado a Cancún,
             Nominatim exige coincidencia casi completa y devuelve cero. */
          nominatimForward(q, { signal, limit: limit > 6 ? 10 : limit, sinAcotar: largo <= 2 }),
        ]);

  const settledGroups = await Promise.all(variants.map(settleFor));
  const settled = settledGroups.flat();

  const errors = settled.filter((r) => r.status === "rejected").map((r) => r.reason);
  const aborted = errors.some(
    (e) => e?.name === "AbortError" || String(e?.message || "").includes("aborted")
  );
  if (aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });

  const collected = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));

  /* Sin token: solo se pudo consultar OSM. */
  if (!token && !collected.length && !landmarks.length) {
    const onlyOsmFailed = errors.length > 0;
    if (onlyOsmFailed) throw new Error("network");
    return [];
  }

  /* Con token pero todas las fuentes de Mapbox rechazaron la credencial. */
  if (token && errors.some((e) => e?.message === "token") && !collected.length && !landmarks.length) {
    throw new Error("token");
  }

  /* Ranking: coincidencia de texto + cercanía + tipo + fuente */
  const rank = (place) => {
    const score = textScore(text, place);
    const dist = metersBetween(center, place.center);
    const proximity = 1 - Math.min(dist / 25000, 1); // influencia de 25 km
    /* Cada tipo pesa según lo útil que es para pedir un viaje.
       Las zonas (SM, colonia, región) son destinos válidos: no se penalizan. */
    const TYPE_WEIGHT = {
      poi: 0.12,
      address: 0.1,
      house: 0.1,
      street: 0.08,
      neighborhood: 0.08,
      locality: 0.07,
      district: 0.07,
      postcode: 0.07,
      region: 0.06,
      place: 0.06,
      country: 0,
    };
    const typeBoost = TYPE_WEIGHT[place.placeType] ?? 0.05;
    const sourceBoost =
      place.source === "landmark" ? 0.5
      : place.source === "zona" ? 0.6   // interpretación literal del cliente
      : place.source === "lugar" ? 0.16  // lugares curados / POIs de nuestra base
      : place.source === "google" ? 0.1   // búsqueda con calidad de Google Maps
      : place.source === "searchbox" ? 0.08
      : place.source === "photon" ? 0.05
      : 0;
    return score * 0.62 + proximity * 0.26 + typeBoost + sourceBoost;
  };

  const dedupe = new Map();
  const push = (place) => {
    if (!place?.name) return;
    if (!insideServiceArea(place.center)) return;
    const key = `${foldText(place.name)}|${Math.round(place.center.lat * 2000)}|${Math.round(
      place.center.lng * 2000
    )}`;
    const entry = { ...place, _score: rank(place) };
    const prev = dedupe.get(key);
    if (!prev || entry._score > prev._score) dedupe.set(key, entry);
  };

  landmarks.forEach(push);
  /* La zona solicitada va primero: es la interpretación literal del cliente
     y ya trae coordenadas propias, sin depender de los geocodificadores. */
  if (zonaLugar) push(zonaLugar);
  collected.forEach(push);

  const results = [...dedupe.values()]
    .filter((p) => p._score >= 0.16)
    .sort((a, b) => b._score - a._score)
    /* Con texto corto se muestran más opciones: el usuario está explorando.
       Antes era un 8 fijo, así que pedir 20 resultados en las fuentes y
       cortarlos a 8 aquí no servía de nada. */
    .slice(0, largo <= 2 ? 12 : 8)
    .map(({ _score, ...rest }) => rest);

  /* La UI puede leer `results.corrected` para avisar "mostrando resultados
   * para …". Es no enumerable, así que no contamina el array. */
  if (corrected !== raw && foldText(corrected) !== foldText(raw) && results.length) {
    Object.defineProperty(results, "corrected", {
      value: corrected,
      enumerable: false,
    });
  }

  /* Solo se memorizan búsquedas con algo de texto: "a" o "c" devuelven
   * listas que dependen mucho de la posición y caducan rápido; guardarlas
   * desordenaría la caché con entradas de poco valor. */
  if (largo >= 3) cacheSet(cacheKey, results);

  return results;
}

/* ---------- Geocodificación inversa (coordenada → dirección) ----------
 * La usa el pin que se arrastra con el dedo: al soltarlo hay que devolver una
 * dirección legible, no un par de números. Se intenta Mapbox si hay token y
 * OSM como respaldo, porque cualquiera de los dos puede fallar.
 * Nunca lanza: si ambas fuentes fallan se devuelve null y la interfaz muestra
 * las coordenadas, que siguen sirviendo para pedir el viaje.
 */
export async function reverseGeocode(point, token, { signal } = {}) {
  if (!point) return null;
  const { lat, lng } = point;

  if (token) {
    try {
      const url = new URL(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json`
      );
      url.searchParams.set("access_token", token);
      url.searchParams.set("language", "es");
      url.searchParams.set("limit", "1");
      url.searchParams.set("types", "address,poi,street,neighborhood,locality,place");
      const res = await fetch(url, { signal });
      if (res.ok) {
        const data = await res.json();
        const f = data?.features?.[0];
        if (f) {
          const nombre = f.text || f.address || "";
          const contexto = f.place_name || "";
          return {
            name: nombre || contexto,
            address: contexto,
            center: { lng, lat },
            placeType: f.place_type?.[0] || "address",
            source: "reverse",
          };
        }
      }
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      /* Se cae al respaldo de OSM */
    }
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("accept-language", "es");
    const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.display_name) return null;
    const partes = String(data.display_name).split(",").map((s) => s.trim());
    return {
      name: data.name || partes[0] || "Punto en el mapa",
      address: partes.slice(1).join(", "),
      center: { lng, lat },
      placeType: "address",
      source: "reverse",
    };
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    return null;
  }
}

/* ---------- Ruteo por calles reales -------------------------------------
 * DOS FUENTES, la primera que responda gana:
 *
 *   1. Mapbox Directions — solo si hay token. Es la mejor geometría, pero el
 *      token vive en localStorage/config, así que en un dispositivo nuevo NO
 *      existe. Ese era el bug: en el navegador de desarrollo se veía la ruta y
 *      en cualquier otro teléfono solo aparecían los dos pines.
 *
 *   2. OSRM público (router.project-osrm.org) — sin llave, sin registro, sin
 *      cuota por usuario. Es el router de OpenStreetMap y devuelve la misma
 *      forma geojson, así que el resto del código no distingue de dónde vino.
 *      Cobertura en Cancún es buena porque OSM tiene las calles mapeadas.
 *
 * Si el token falla por 401 (expirado) también se cae a OSRM: un token muerto
 * no debe dejar al pasajero sin ruta.
 *
 * El resultado se etiqueta con `fuente` para poder trazarlo en consola.
 */
const OSRM_URL = "https://router.project-osrm.org/route/v1/driving";

/* OSRM: misma salida normalizada que Mapbox, para que `drawRoute` no cambie. */
async function fetchRouteOSRM(from, to) {
  /* OSRM pide lng,lat y separa puntos con ";". */
  const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
  const url = new URL(`${OSRM_URL}/${coords}`);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");

  const res = await fetch(url);
  if (!res.ok) throw new Error(`osrm ${res.status}`);
  const data = await res.json();
  if (data.code && data.code !== "Ok") throw new Error(`osrm ${data.code}`);
  const route = data.routes?.[0];
  if (!route?.geometry?.coordinates?.length) throw new Error("Sin ruta disponible");
  return {
    geometry: route.geometry,
    distance: route.distance,
    duration: route.duration,
    fuente: "osrm",
  };
}

/* Ruteo con respaldo: Mapbox si hay token, OSRM siempre disponible. */
export async function fetchRoute(from, to, token) {
  let errorMapbox = null;

  if (token) {
    try {
      const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
      const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving/${coords}`);
      url.searchParams.set("access_token", token);
      url.searchParams.set("geometries", "geojson");
      url.searchParams.set("overview", "full");
      url.searchParams.set("language", "es");
      url.searchParams.set("steps", "false");

      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status === 401 ? "token" : `directions ${res.status}`);
      const data = await res.json();
      const route = data.routes?.[0];
      if (!route) throw new Error("Sin ruta disponible");
      return {
        geometry: route.geometry,
        distance: route.distance,
        duration: route.duration,
        fuente: "mapbox",
      };
    } catch (err) {
      /* 401 = token inválido. Cualquier otro fallo (red, cuota, timeout)
         también se intenta por OSRM antes de rendirse. */
      errorMapbox = err;
    }
  }

  try {
    return await fetchRouteOSRM(from, to);
  } catch (errOSRM) {
    /* Ninguna fuente sirvió: se propaga el error de Mapbox si lo hubo, porque
       su mensaje ("token") es el que el usuario sabe interpretar. */
    throw errorMapbox || errOSRM;
  }
}

/* ---------- Utilidades de formato ---------- */
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return "—";
  if (meters < 950) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  const min = Math.max(1, Math.round(seconds / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min`;
}

export { CANCUN };
