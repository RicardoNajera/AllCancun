/**
 * All Cancún — Mototaxis · Íconos por categoría de destino
 *
 * Un destino no es un pin genérico: si vas al ferry, la marca es un barco; si
 * vas a Plaza Las Américas, es una bolsa de compras. Así el mapa y la tarjeta
 * dicen A QUÉ VAS sin que nadie lea el nombre.
 *
 * DOS CONSUMIDORES, UNA SOLA FUENTE:
 *   - el pin del destino en el mapa  (setMarker en index.js)
 *   - la fila del destino en la tarjeta
 * Si cada uno tuviera su propio dibujo, el barco del mapa y el de la tarjeta
 * acabarían distintos con el primer retoque. Por eso aquí se decide una vez.
 *
 * Todos los SVG comparten la misma caja (24x24) para que se vean hermanos
 * dentro de la misma gota del pin.
 */

const ICONO_SVG = {
  /* ---- Transporte ---------------------------------------------------- */
  ferry: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 15.5 5.6 11h12.8L20 15.5" fill="currentColor" fill-opacity="0.9" stroke="none" />
      <path d="M12 11V6" />
      <path d="M12 6h5l-1.6 3H12" fill="currentColor" fill-opacity="0.55" stroke="none" />
      <path d="M3 19.5c1.6 0 1.6-1.3 3.2-1.3s1.6 1.3 3.2 1.3 1.6-1.3 3.2-1.3 1.6 1.3 3.2 1.3 1.6-1.3 3.2-1.3" />
    </svg>`,
  aeropuerto: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3c1 0 1.6.8 1.6 1.8v4.4l6.6 3.9v2.2l-6.6-2v3.6l2.2 1.6V20L12 19l-3.8 1v-1.5l2.2-1.6v-3.6l-6.6 2v-2.2l6.6-3.9V4.8C10.4 3.8 11 3 12 3Z" />
    </svg>`,
  bus: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="4.5" y="4" width="15" height="13" rx="2.5" fill="currentColor" fill-opacity="0.28" />
      <path d="M4.5 11h15" />
      <circle cx="8.2" cy="14.2" r="0.95" fill="currentColor" stroke="none" />
      <circle cx="15.8" cy="14.2" r="0.95" fill="currentColor" stroke="none" />
      <path d="M7 17.4v1.6M17 17.4v1.6" />
    </svg>`,

  /* ---- Compras ------------------------------------------------------- */
  compras: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 8h12l1.2 11a1 1 0 0 1-1 1.1H5.8a1 1 0 0 1-1-1.1L6 8Z"
            fill="currentColor" fill-opacity="0.9" stroke="none" />
      <path d="M9 8V6.4a3 3 0 0 1 6 0V8" stroke-width="1.9" />
    </svg>`,
  super: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 4.5h2.2l2.3 10.2h9.8" />
      <path d="M6.4 7.4h13l-1.6 6.1H8" fill="currentColor" fill-opacity="0.4" stroke="none" />
      <circle cx="9.4" cy="18.6" r="1.5" />
      <circle cx="16.6" cy="18.6" r="1.5" />
    </svg>`,
  farmacia: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="4" y="4.5" width="16" height="15" rx="3.5" fill="currentColor" fill-opacity="0.32" />
      <path d="M12 9v6M9 12h6" stroke-width="2.4" />
    </svg>`,
  banco: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3 21 8H3l9-5Z" fill="currentColor" fill-opacity="0.5" stroke="none" />
      <path d="M5.5 8v9M10 8v9M14 8v9M18.5 8v9" />
      <path d="M3 19.5h18" stroke-width="1.9" />
    </svg>`,

  /* ---- Comer --------------------------------------------------------- */
  restaurante: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6.5 3v6.2a2 2 0 0 0 4 0V3M8.5 3v18" />
      <path d="M16 21V9.6c0-3 1.2-5.6 2.6-6.6V21" />
    </svg>`,
  cafe: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4.5 8.4h13v6a4 4 0 0 1-4 4h-5a4 4 0 0 1-4-4v-6Z"
            fill="currentColor" fill-opacity="0.85" stroke="none" />
      <path d="M17.5 9.8h1.3a2.35 2.35 0 0 1 0 4.7h-1.3" />
      <path d="M9 20.6h6" stroke-width="1.9" />
    </svg>`,
  bar: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4.2 4.8h15.6L12.7 13v6.6h-1.4V13L4.2 4.8Z" fill="currentColor" fill-opacity="0.35" />
      <path d="M8.4 20.4h7.2" stroke-width="1.9" />
    </svg>`,

  /* ---- Hospedaje ----------------------------------------------------- */
  hotel: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 19.4V6.6" stroke-width="1.9" />
      <path d="M3 13.4h18v6" />
      <path d="M3 13.4v-2.2a2 2 0 0 1 2-2h3.6v4.2Z" fill="currentColor" fill-opacity="0.32" />
      <path d="M10.4 13.4V9.2H17a2 2 0 0 1 2 2v2.2Z" fill="currentColor" fill-opacity="0.32" />
      <circle cx="6.2" cy="11.2" r="1.7" fill="currentColor" fill-opacity="0.6" />
      <path d="M3 19.4h18" stroke-width="1.9" />
    </svg>`,

  /* ---- Playa y ocio -------------------------------------------------- */
  playa: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <!-- OLA + SOL, no una sombrilla. Dos intentos de sombrilla se leían como
           una "T" a 12 px: el palo vertical y la cúpula ancha no se distinguen
           a ese tamaño. Una ola es inconfundible porque es una forma
           horizontal con ritmo, no una silueta vertical. -->
      <circle cx="17.6" cy="6.6" r="2.5" fill="currentColor" fill-opacity="0.9" stroke="none" />
      <path d="M2.6 13.2c1.8-2.5 3.6-2.5 5.4 0s3.6 2.5 5.4 0 3.6-2.5 5.4 0"
            stroke-width="2.2" />
      <path d="M2.6 18.2c1.8-2.5 3.6-2.5 5.4 0s3.6 2.5 5.4 0 3.6-2.5 5.4 0"
            stroke-width="2.2" opacity="0.6" />
    </svg>`,
  parque: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3.2 6.2 11h3.2L4.8 16.8h14.4L14.6 11h3.2L12 3.2Z"
            fill="currentColor" fill-opacity="0.6" stroke="none" />
      <path d="M12 16.8v4" stroke-width="1.9" />
    </svg>`,
  barco: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3.4c3.4 1.6 5.4 4.7 5.4 8.1H6.6c0-3.4 2-6.5 5.4-8.1Z"
            fill="currentColor" fill-opacity="0.72" stroke="none" />
      <path d="M3.6 14.6h16.8l-2 4.4H5.6l-2-4.4Z" fill="currentColor" fill-opacity="0.38" />
    </svg>`,

  /* ---- Salud y servicios --------------------------------------------- */
  salud: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 20.4S3.6 15 3.6 9.5A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 8.4 2.1c0 5.5-8.4 10.9-8.4 10.9Z"
            fill="currentColor" fill-opacity="0.75" stroke="none" />
    </svg>`,
  educacion: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 4 22 8.6 12 13.2 2 8.6 12 4Z" fill="currentColor" fill-opacity="0.75" stroke="none" />
      <path d="M6.2 10.8v5c0 1.7 2.6 3 5.8 3s5.8-1.3 5.8-3v-5" />
    </svg>`,

  /* ---- Casa y dirección ---------------------------------------------- */
  casa: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 10.4 12 3.8l8 6.6V19a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 19v-8.6Z"
            fill="currentColor" fill-opacity="0.38" />
      <path d="M9.6 20.2v-5.4h4.8v5.4" stroke-width="1.9" />
    </svg>`,

  /* ---- Respaldo ------------------------------------------------------- */
  lugar: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"
            fill="currentColor" fill-opacity="0.32" />
      <circle cx="12" cy="10" r="2.6" fill="currentColor" fill-opacity="0.9" stroke="none" />
    </svg>`,
};

/* ---- Diccionario de categorías -----------------------------------------
 * EL ORDEN IMPORTA: se evalúa de arriba abajo y gana la primera que coincida.
 * Por eso "supermercado" va antes que "compras", y "ferry" antes que "barco":
 * los términos específicos primero, los generales al final. Al revés,
 * "Plaza Las Américas" caería en el genérico antes de llegar al suyo.
 *
 * `label` es el nombre legible de la categoría. Se usa en el `aria-label` del
 * pin, así un lector de pantalla anuncia "Ferry: Puerto Juárez" y no solo el
 * nombre del lugar. */
const CATEGORIAS = [
  /* Transporte */
  { id: "ferry", label: "Ferry", re: /ferry|ferri|terminal maritima|embarcader|muelle|puerto juarez|isla mujeres|catamaran/i },
  { id: "aeropuerto", label: "Aeropuerto", re: /aeropuerto|airport|terminal 2|terminal 3/i },
  { id: "bus", label: "Terminal de autobuses", re: /terminal de autobuses|central camionera|estacion de autobuses|\bado\b/i },

  /* Compras: de lo específico a lo general */
  { id: "super", label: "Supermercado", re: /soriana|walmart|chedraui|comercial mexicana|cimaco|bodega aurrera|supermercado|mercado 28|mercado municipal|oxxo|sams club|costco/i },
  { id: "farmacia", label: "Farmacia", re: /farmacia|similares|fahne|farmacias del ahorro/i },
  { id: "banco", label: "Banco", re: /banco|banorte|bbva|hsbc|santander|banamex|cajero|scotiabank|banjercito/i },

  /* Playa y ocio: "parque" y "playa" pueden empatar, gana el que esté antes.
     OJO con las trampas de la Zona Hotelera:
       - "Zona Hotelera" contiene "hotel": con `hotel` sin límites, "Playa
         Delfines, Zona Hotelera" se pintaba como hotel. Por eso `hotel` lleva
         `\bhotel\b` y va DESPUÉS de playa.
       - "Puerto Cancún" es a la vez marina y centro comercial. Manda la
         marina, así que `barco` va ANTES que `compras`. */
  { id: "playa", label: "Playa", re: /playa|beach|delfines|langosta|caracol|tortugas|marlin|snorkel|arrecife/i },
  { id: "barco", label: "Marina", re: /marina|yate|velero|nautic|lancha|puerto cancun/i },

  /* Compras: de lo específico a lo general. Va después de barco por lo de
     "Puerto Cancún". */
  { id: "compras", label: "Centro comercial", re: /plaza|mall|centro comercial|forum|la isla|marina town|galerias|city center|outlet|boutique|tienda|shopping/i },

  /* Comer */
  { id: "cafe", label: "Cafetería", re: /cafe|starbucks|caffenio|italian coffee|coffee/i },
  { id: "bar", label: "Bar", re: /\bbar\b|cerveza|cantina|antro|club de playa|beach club|mezcaler|tequila|discoteca|\bpub\b/i },
  { id: "restaurante", label: "Restaurante", re: /restaurant|restaurante|taquer|tacos|pizzer|pizza|mariscos|sushi|parrilla|antojitos|cocina|comida|burger|panader|helader|cremeria|pollo|asador|birrier|torteria|cafeteria/i },

  /* Playa y ocio: "parque" y "playa" pueden empatar, gana el que esté antes.
     OJO con las trampas de la Zona Hotelera:
       - "Zona Hotelera" contiene "hotel": con `hotel` sin límites, "Playa
         Delfines, Zona Hotelera" se pintaba como hotel. Por eso `hotel` lleva
         `\bhotel\b` y va DESPUÉS de playa.
       - "Puerto Cancún" es a la vez marina y centro comercial. Manda la
         marina, así que `barco` sube antes de `compras`. */
  { id: "playa", label: "Playa", re: /playa|beach|delfines|langosta|caracol|tortugas|marlin|snorkel|arrecife/i },
  { id: "barco", label: "Marina", re: /marina|yate|velero|nautic|lancha|puerto cancun/i },
  { id: "parque", label: "Parque", re: /parque|\bpark\b|jardin|kabah|palapas|ventura|ecologic|reserva|cenote|zoologic|acuario|museo|ruinas|el rey|malecon/i },

  /* Hospedaje. `\b` en los dos lados: "hotelera" NO es un hotel, es el nombre
     de una zona; "hoteles" y "hotel boutique" sí. */
  { id: "hotel", label: "Hotel", re: /hotel(es)?\b|hostal|hostel|resort|suites|villas|hospedaje|posada|airbnb/i },

  /* Servicios */
  { id: "salud", label: "Salud", re: /hospital|clinica|consultorio|imss|issste|salud|medic|dentista|laboratorio|urgencias/i },
  { id: "educacion", label: "Educación", re: /escuela|universidad|bachiller|colegio|plantel|campus|instituto|prepa/i },

  /* Domicilio: casi cualquier dirección real cae aquí, por eso va al final.
     Un hotel con número de calle también es "una dirección", y debe ganar el
     hotel: de ahí el orden. */
  { id: "casa", label: "Domicilio", re: /domicilio|residencial|\bcasa\b|privada|condominio|fraccionamiento|supermanzana|\bsm\s?\d|region \d|avenida|\bav\.|\bcalle\b|boulevard|\bblvd\b|carretera|andador|retorno|circuito/i },
];

/* Huella de texto: minúsculas y sin acentos. Se hace a mano (no `normalize`)
 * porque esto corre en el camino caliente del mapa y `normalize` no está en
 * navegadores viejos que esta app todavía soporta. */
const huella = (texto) =>
  String(texto || "")
    .toLowerCase()
    .replace(/[áàäâ]/g, "a")
    .replace(/[éèëê]/g, "e")
    .replace(/[íìïî]/g, "i")
    .replace(/[óòöô]/g, "o")
    .replace(/[úùüû]/g, "u")
    .replace(/ñ/g, "n")
    /* Colapsa espacios dobles: los nombres llegan con dobles espacios y las
       expresiones de dos palabras ("puerto cancun") dejarían de coincidir. */
    .replace(/\s+/g, " ");

/**
 * Devuelve la categoría de un lugar.
 *
 * Se concatenan nombre + dirección + tipo porque el dato útil no siempre está
 * en el nombre: Mapbox pone "Soriana" en `name` y el tipo en `maki`;
 * Nominatim deja el tipo en `class`. Mirando los tres campos hay una sola
 * oportunidad de acertar.
 *
 * @param {object|null} place  lugar con { name, address, placeType, maki }
 * @returns {{ id: string, label: string, svg: string }}
 */
export function iconoDe(place) {
  if (!place) return { id: "lugar", label: "Lugar", svg: ICONO_SVG.lugar };

  const texto = huella(
    `${place.name || ""} ${place.address || ""} ${place.placeType || ""} ${place.maki || ""}`
  );

  for (const cat of CATEGORIAS) {
    if (cat.re.test(texto)) {
      return { id: cat.id, label: cat.label, svg: ICONO_SVG[cat.id] };
    }
  }
  return { id: "lugar", label: "Lugar", svg: ICONO_SVG.lugar };
}

/* El ícono de "Mi ubicación": persona sólida. Se exporta para que el pin del
 * mapa y el punto de la tarjeta usen EL MISMO dibujo. */
export const ICONO_ORIGEN = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="3.7" fill="currentColor" stroke="none" />
    <path d="M4.6 20.6c0-4 3.3-6.7 7.4-6.7s7.4 2.7 7.4 6.7Z" fill="currentColor" stroke="none" />
  </svg>`;

/* Ids disponibles: sirve para probar cobertura sin importar todo el módulo. */
export const CATEGORIA_IDS = CATEGORIAS.map((c) => c.id).concat("lugar");

