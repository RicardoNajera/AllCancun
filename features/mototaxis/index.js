/**
 * All Cancún — Mototaxis · Interfaz de pedido tipo Uber
 * Todo exclusivo de esta carpeta: mapa, servicio, destino, tarifa y conductor.
 */

import { content } from "./content.js";
import { traza } from "../shared/forense.js";
import {
  CANCUN,
  STYLE_URL,
  loadMapLibre,
  getToken,
  saveToken,
  searchPlaces,
  fetchRoute,
  reverseGeocode,
  formatDistance,
  formatDuration,
} from "./map.js";
import {
  crearViaje,
  esperarConductor,
  leerViaje,
  cancelarViaje,
  getConductorPublico,
  haySupabase,
} from "./viajes.js";
import { iconoDe, ICONO_ORIGEN } from "./icons.js";

const motoIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="5" cy="17" r="3" />
    <circle cx="19" cy="17" r="3" />
    <path d="M8 17h6l2-5h-3" />
    <path d="M14 12V8h3" />
    <path d="M11 12 9 8H6" />
  </svg>`;

const carIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 16.5V13l1.8-4.2A2 2 0 0 1 7.6 7.5h8.8a2 2 0 0 1 1.8 1.3L20 13v3.5" />
    <path d="M4 13h16" />
    <circle cx="7.5" cy="16.8" r="1.9" />
    <circle cx="16.5" cy="16.8" r="1.9" />
  </svg>`;

const boxIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9L12 3z" />
    <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
    <path d="M7.8 5.3 16.3 9.8" />
  </svg>`;

const pinIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.6" />
  </svg>`;

/* ---- Pin del destino en el mapa ----------------------------------------
 * La gota es el marco; el ícono de dentro lo pone `iconoDe(place)` según la
 * categoría del lugar (ferry, bolsa de compras, playa, hotel...).
 *
 * POR QUÉ NO ES NEGRO. Antes el cuerpo era un degradado #1B2733 → #0E161D,
 * que es exactamente la pizarra del mapa (#1F242D): el pin no tenía silueta
 * propia y sólo se veía el filo turquesa, como un contorno flotando. Ahora el
 * cuerpo es AGUA DE CANCÚ — turquesa profundo con brillo arriba y sombra
 * abajo — así el marcador es un objeto de color que se apoya sobre la ciudad
 * oscura, no un agujero en ella. El ícono interior va en blanco-crema (espuma)
 * sobre ese turquesa: el contraste de valor es máximo y se lee a 34 px.
 *
 * Se genera con el `id` en el nombre de los gradientes porque puede haber
 * varios marcadores de destino vivos a la vez (al cambiar de destino antes de
 * que el anterior se pinte) y dos `id` iguales en el documento hacen que el
 * navegador resuelva el `url(#…)` al primero que encuentre: el barco nuevo
 * saldría con el degradado del viejo.
 *
 * @param {{id: string, label: string, svg: string}} icono
 * @param {string} ref  identificador único para los gradientes
 */
const destinoPinIcon = (icono, ref) => `
  <svg viewBox="0 0 30 38" width="30" height="38" fill="none" aria-hidden="true">
    <defs>
      <!-- Cuerpo de agua: turquesa de orilla arriba, mar abierto abajo. -->
      <linearGradient id="mt-dest-body-${ref}" x1="15" y1="2" x2="15" y2="37"
                      gradientUnits="userSpaceOnUse">
        <stop stop-color="#3FC9D2" />
        <stop offset="0.45" stop-color="#1E8C9E" />
        <stop offset="1" stop-color="#0C3E52" />
      </linearGradient>
      <!-- Brillo especular: la luz entra por arriba-izquierda y se posa en el
           hombro del pin. Va CONTENIDO en un arco mínimo, no sobre todo el
           cuerpo: cuando cubría media gota el relleno se lavaba a blanco y el
           pin parecía un globo de cristal en vez de agua. -->
      <linearGradient id="mt-dest-gloss-${ref}" x1="9" y1="6" x2="13" y2="14"
                      gradientUnits="userSpaceOnUse">
        <stop stop-color="#E8FEFF" stop-opacity="0.3" />
        <stop offset="1" stop-color="#E8FEFF" stop-opacity="0" />
      </linearGradient>
      <!-- Sombra al suelo: un óvalo bajo la punta que ancla el pin al mapa. -->
      <radialGradient id="mt-dest-floor-${ref}">
        <stop stop-color="#04080F" stop-opacity="0.5" />
        <stop offset="1" stop-color="#04080F" stop-opacity="0" />
      </radialGradient>
    </defs>

    <!-- Sombra proyectada: sin ella el pin parece pegado con cinta. Va DENTRO
         del viewBox (y=36.6 + 1.6 de radio = 38.2 no cabe; por eso termina en
         36.2+1.3). Una sombra que sale del lienzo recorta la punta de la gota. -->
    <ellipse cx="15" cy="36.2" rx="5.6" ry="1.4" fill="url(#mt-dest-floor-${ref})" />

    <!-- Cuerpo: gota de agua con borde espuma. El borde claro (no turquesa)
         recorta la silueta contra la pizarra aunque el relleno sea oscuro en
         la punta. Fino y translúcido: un filo blanco macizo convierte el pin en
         un sticker recortado; a 0.45 de opacidad sólo separa, no dibuja. -->
    <path d="M15 36.4s12.6-11.9 12.6-20.8A12.6 12.6 0 0 0 2.4 15.6C2.4 24.5 15 36.4 15 36.4Z"
          fill="url(#mt-dest-body-${ref})" stroke="#CFEFF4" stroke-width="1"
          stroke-opacity="0.45" />

    <!-- Brillo especular sobre el cuerpo. -->
    <path d="M15 36.4s12.6-11.9 12.6-20.8A12.6 12.6 0 0 0 2.4 15.6C2.4 24.5 15 36.4 15 36.4Z"
          fill="url(#mt-dest-gloss-${ref})" />

    <!-- Disco interior: espacio negativo que separa el ícono del degradado del
         cuerpo. Un velo OSCURO al 0.58 apagaba el blanco del ícono; al 0.34 sólo
         crea el plano y deja que el ícono brille a plena intensidad. -->
    <circle cx="15" cy="15.4" r="7.8" fill="#07222E" fill-opacity="0.34" />

    <!-- Ícono de la categoría, centrado en el disco.
         El disco está en (15, 15.4) con radio 7.8.

         POR QUÉ ANTES SE VEÍA "GLOBO". El ícono se colocaba con
         translate(8.76 9.16) scale(0.52), que centra la CAJA de 24x24 — pero
         los dibujos no llenan su caja: el carrito del súper va de y=4.5 a y=20.1
         y el ferry de y=6 a y=20.7. Cada uno tiene su centro óptico en un sitio
         distinto, así que el ícono se hundía en la mitad baja del disco y dejaba
         la mitad alta vacía: la gota parecía un globo con algo pegado abajo.

         Medido en el navegador, el desfase era de 3.81 px hacia abajo y 1.18 px
         a la derecha. Se compensa aquí, en la traslación, en vez de retocar
         cada SVG. El orden importa: se escala primero (0.52), se traslada al
         centro del disco (15, 15.4), y sólo entonces se descuenta el desfase
         óptico ya escalado (-12 -12.9 + 3.5 2.3).
         Ojo: subir la escala a 0.76 desborda el disco y trepa a la punta. -->
    <g transform="translate(15 15.4) scale(0.52) translate(-13.96 -19.27)" color="#F2FDFF">
      ${icono.svg}
    </g>
  </svg>`;

/* Contador para que cada pin de destino tenga gradientes propios. */
let destinoPinSeq = 0;

/* Iconos por categoría de lugar: la lista se lee de un vistazo,
 * como en Google Maps (parque, tienda, comida, salud, playa…). */
const CATEGORY_ICONS = {
  park: `<path d="M12 21v-6" /><path d="M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" /><path d="M8.5 18h7" />`,
  store: `<path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z" /><path d="M9 9V6.5a3 3 0 0 1 6 0V9" />`,
  food: `<path d="M6 3v8a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3" /><path d="M8 13v8" /><path d="M17 3c-1.7 1.5-2.5 3.5-2.5 6s.8 3 2.5 3v9" />`,
  health: `<path d="M12 21s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 12 7.8a4.3 4.3 0 0 1 7.5 3c0 5.5-7.5 10.2-7.5 10.2z" />`,
  beach: `<path d="M3 18h18" /><path d="M12 18V9" /><path d="M12 9a5 5 0 0 1 9 2" /><path d="M12 9H4" /><circle cx="6.5" cy="6" r="2" />`,
  fuel: `<path d="M5 21V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v16" /><path d="M3 21h12" /><path d="M13 9h2.5a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-2-2" />`,
  bank: `<path d="M3 10h18" /><path d="M5 10v9" /><path d="M9.5 10v9" /><path d="M14.5 10v9" /><path d="M19 10v9" /><path d="M3 21h18" /><path d="M12 3l9 7H3z" />`,
  hotel: `<path d="M3 20V8h7v12" /><path d="M10 12h7a4 4 0 0 1 4 4v4" /><path d="M3 20h18" /><circle cx="6.5" cy="5.5" r="1.8" />`,
  address: `<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" /><circle cx="12" cy="10" r="2.6" />`,
};

/* Elige el icono a partir del `maki` de Mapbox y del tipo/nombre del lugar */
function categoryIcon(place) {
  const maki = String(place.maki || "").toLowerCase();
  const name = String(place.name || "").toLowerCase();
  const type = String(place.placeType || "");

  if (maki) {
    if (/park|garden|playground/.test(maki)) return "park";
    if (/grocery|shop|store|convenience|mall|supermarket/.test(maki)) return "store";
    if (/restaurant|cafe|bar|fast|food|bakery|pizza/.test(maki)) return "food";
    if (/hospital|doctor|pharmacy|medical|dentist/.test(maki)) return "health";
    if (/beach|swimming/.test(maki)) return "beach";
    if (/fuel|gas/.test(maki)) return "fuel";
    if (/bank|atm/.test(maki)) return "bank";
    if (/lodging|hotel/.test(maki)) return "hotel";
  }
  if (/parque|jard[ií]n|plaza|glorieta/.test(name)) return "park";
  if (/oxxo|walmart|soriana|chedraui|comer|costco|super|tienda|mercado/.test(name)) return "store";
  if (/taco|pizza|caf|restaur|bar|comida|marquesita|antojito/.test(name)) return "food";
  if (/farmacia|hospital|cl[ií]nica|consultorio|dental/.test(name)) return "health";
  if (/playa|malec[oó]n/.test(name)) return "beach";
  if (/gasolina|pemex|gas/.test(name)) return "fuel";
  if (/banco|banorte|bbva|santander|hsbc/.test(name)) return "bank";
  if (/hotel|hostal|suites/.test(name)) return "hotel";
  if (type === "poi") return "store";
  return "address";
}

/* Marcador del pasajero: "estás aquí". Mismo lenguaje de agua que el destino
   (turquesa con brillo arriba y sombra abajo) para que los dos pines cuenten
   la misma historia, pero un escalón MÁS CLARO y más pequeño: el origen es
   quien ya está en pantalla, el destino es a donde se va y manda.

   El origen lleva un anillo de sonar que late hacia afuera: eso dice "estás
   aquí" sin necesidad de ojos ni boca. Los tres anillos viajan en desfase
   para que el pulso nunca se sienta mecánico.

   La persona de dentro es el MISMO dibujo que "Mi ubicación" en la tarjeta de
   ruta: lo que se ve en la lista es lo que se ve en el mapa. */
const kawaiiPinIcon = `
  <svg viewBox="0 0 44 56" width="30" height="38" fill="none" aria-hidden="true">
    <defs>
      <!-- Turquesa de agua honda: el origen es agua más profunda que el
           destino, no otro color. Antes caía en azul marino y rompía la
           familia; aquí conserva cian y se distingue por VALOR, no por tono. -->
      <linearGradient id="mt-origin-body" x1="12" y1="12" x2="32" y2="52" gradientUnits="userSpaceOnUse">
        <stop stop-color="#2FBFC9" />
        <stop offset="0.5" stop-color="#177F93" />
        <stop offset="1" stop-color="#093F52" />
      </linearGradient>
      <linearGradient id="mt-origin-gloss" x1="14" y1="14" x2="22" y2="28" gradientUnits="userSpaceOnUse">
        <stop stop-color="#E8FEFF" stop-opacity="0.32" />
        <stop offset="1" stop-color="#E8FEFF" stop-opacity="0" />
      </linearGradient>
      <radialGradient id="mt-origin-floor">
        <stop stop-color="#04080F" stop-opacity="0.5" />
        <stop offset="1" stop-color="#04080F" stop-opacity="0" />
      </radialGradient>
    </defs>

    <!-- Sombra al suelo: ancla el pin a su coordenada real. Cabe completa en el
         viewBox de 56 de alto (54.2 + 1.6 = 55.8); más abajo la punta de la
         gota se aplastaba contra el borde del lienzo. -->
    <ellipse cx="22" cy="54.2" rx="6.6" ry="1.6" fill="url(#mt-origin-floor)" />

    <!-- Cuerpo: gota de agua con filo espuma. El filo claro (no turquesa)
         recorta la silueta contra la pizarra; el relleno de color evita que el
         pin se confunda con el mapa oscuro. Fino y translúcido: un filo blanco
         macizo convierte el pin en un sticker recortado. -->
    <path d="M22 53.5c0 0 15.5-12.4 15.5-24.2C37.5 18.9 30.6 12 22 12S6.5 18.9 6.5 29.3C6.5 41.1 22 53.5 22 53.5z"
          fill="url(#mt-origin-body)" stroke="#CFEFF4" stroke-width="1"
          stroke-opacity="0.45" />
    <path d="M22 53.5c0 0 15.5-12.4 15.5-24.2C37.5 18.9 30.6 12 22 12S6.5 18.9 6.5 29.3C6.5 41.1 22 53.5 22 53.5z"
          fill="url(#mt-origin-gloss)" />

    <!-- Disco interior: el mismo espacio negativo que el destino, al 0.34 para
         que la persona no pierda luminosidad. -->
    <circle cx="22" cy="29.3" r="9.4" fill="#07222E" fill-opacity="0.3" />

    <!-- PERSONA, no una ola: el mismo dibujo que lleva "Mi ubicación" en la
         tarjeta de ruta. Lo que se ve en la lista es lo que se ve en el mapa. -->
    <g fill="#F2FDFF">
      <circle cx="22" cy="26.4" r="2.7" />
      <path d="M17.4 33c0-2.8 2.1-4.7 4.6-4.7s4.6 1.9 4.6 4.7Z" />
    </g>
  </svg>`;

/* Anillos de sonar del pasajero. Van en el elemento del marcador, no dentro
   del svg, para poder animarlos con transform sin tocar el dibujo. */
const sonarRings = `<span class="mt-sonar" aria-hidden="true"></span>`;

/* Pin del centro en modo "pon tu ubicación": la MISMA forma que el pin del
   origen, pero sin la mancha de halo (el halo es del GPS, no del punto que se
   está eligiendo) y con un punto de mira para dar a entender que se puede
   mover. Reutiliza los gradientes de `kawaiiPinIcon` cuando convive con él;
   aquí usa ids propios para no depender del orden de inserción en el DOM. */
const pinOriginIcon = `
  <svg viewBox="0 0 44 56" width="34" height="43" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="mt-center-body" x1="8" y1="4" x2="36" y2="52" gradientUnits="userSpaceOnUse">
        <stop stop-color="#f2e4c2" />
        <stop offset="1" stop-color="#c9ad74" />
      </linearGradient>
    </defs>
    <path d="M22 53.5c0 0 15.5-12.4 15.5-24.2C37.5 18.9 30.6 12 22 12S6.5 18.9 6.5 29.3C6.5 41.1 22 53.5 22 53.5z"
          fill="url(#mt-center-body)" stroke="#fdf7ea" stroke-width="1.5" />
    <circle cx="22" cy="29.3" r="6.4" fill="#ffffff" opacity="0.95" />
    <!-- La misma persona que el pin del origen y que "Mi ubicación". -->
    <g fill="#0077b6">
      <circle cx="22" cy="27.4" r="2.2" />
      <path d="M18.2 32.8c0-2.3 1.7-3.9 3.8-3.9s3.8 1.6 3.8 3.9Z" />
    </g>
  </svg>`;

/* Marcador de mototaxi: vista de frente, para que se lea a cualquier ángulo */
const riderPinIcon = `
  <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="mt-rider-bg" x1="6" y1="4" x2="38" y2="42" gradientUnits="userSpaceOnUse">
        <stop stop-color="#1b2431" />
        <stop offset="1" stop-color="#0d1218" />
      </linearGradient>
    </defs>
    <circle cx="22" cy="22" r="19" fill="url(#mt-rider-bg)" stroke="#64d2ff" stroke-width="2" />

    <g stroke="#64d2ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <circle cx="13" cy="30" r="4.2" />
      <circle cx="31" cy="30" r="4.2" />
      <path d="M17 30h5l2.5-6h-3.5" />
      <path d="M24.5 24v-3.6h3.2" />
      <path d="M21.5 24 19 20.4h-3.4" />
      <path d="M26.5 16.5h4.2" />
    </g>
    <circle cx="27" cy="16.5" r="2.1" fill="#64d2ff" opacity="0.85" />
  </svg>`;

const services = [
  {
    id: "moto",
    name: "Mototaxi",
    desc: "Casco incluido",
    eta: "3 min",
    price: "$35",
    icon: motoIcon,
    popular: true,
  },
  {
    id: "auto",
    name: "Auto",
    desc: "Con aire acondicionado",
    eta: "6 min",
    price: "$70",
    icon: carIcon,
  },
  {
    id: "envio",
    name: "Envío",
    desc: "Paquetes y mandados",
    eta: "4 min",
    price: "$45",
    icon: boxIcon,
  },
];

export default {
  id: "mototaxis",
  accent: "viajes",
  styles: "features/mototaxis/view.css",
  content,

  render({ category }) {
    const html = `
      <div class="fv-body mt-body mt-app" data-step="destino" data-dock-material="dark">
        <section class="mt-map" aria-label="Mapa de la zona">
          <div class="mt-map__cargando" data-map-cargando aria-hidden="true">
            <span class="mt-map__cargando-icono"></span>
          </div>

          <div class="mt-map__canvas" id="mt-map-canvas" role="application"
               aria-label="Mapa interactivo de Cancún"></div>

          <!-- Mar en degradado. El mapa ya pinta el agua en el tono profundo
               (#0E1C28); esta capa añade el paso a turquesa marino (#185868)
               hacia arriba. mix-blend-mode: multiply la hace morder SOLO la
               zona oscura del mapa: sobre el agua se ve el degradado, sobre la
               pizarra del suelo casi no se nota. Sin JS y sin tocar MapLibre. -->
          <div class="mt-map__sea" aria-hidden="true"></div>

          <!-- Pin fijo al centro: en modo "pon tu ubicación" el mapa se
               arrastra debajo y este pin decide el punto. Su punta marca el
               centro exacto, por eso el desplazamiento del contenedor. -->
          <div class="mt-map__pin-centro" data-pin-centro hidden aria-hidden="true">
            ${pinOriginIcon}
          </div>

          <!-- Barra de confirmación del origen manual -->
          <div class="mt-origen-bar" data-editar-origen hidden>
            <p class="mt-origen-bar__hint">Mueve el mapa: el pin marca dónde te recogen</p>
            <p class="mt-origen-bar__dir" data-pin-etiqueta>Arrastra el mapa</p>
            <div class="mt-origen-bar__actions">
              <button type="button" class="mt-origen-bar__btn" data-action="cancelar-origen">
                Cancelar
              </button>
              <button type="button" class="mt-origen-bar__btn mt-origen-bar__btn--ok"
                      data-action="aplicar-origen">
                Usar esta ubicación
              </button>
            </div>
          </div>

          <div class="mt-map__fallback" data-map-fallback hidden>
            <svg class="mt-map__fallback-icon" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
                 stroke-linejoin="round" aria-hidden="true">
              <path d="M9 20l-5.5 2V6L9 4l6 2 5.5-2v16L15 22l-6-2z" />
              <path d="M9 4v16M15 6v16" />
            </svg>
            <p class="mt-map__fallback-text" data-map-fallback-text>Cargando mapa…</p>
            <button type="button" class="mt-map__fallback-btn" data-action="reload">
              Reintentar
            </button>
          </div>
        </section>

        <section class="mt-sheet" data-sheet aria-live="polite">
          <span class="mt-sheet__grab" aria-hidden="true"></span>

          <!-- ══ Paso 1 · ¿A dónde vamos? ══ -->
          <div class="mt-step" data-step-panel="destino">
            <h1 class="mt-title">¿A dónde vamos?</h1>

            <div class="mt-field">
              <span class="mt-field__icon" aria-hidden="true">${pinIcon}</span>
              <input class="mt-field__input" type="text" inputmode="search"
                     placeholder="Busca tu destino"
                     aria-label="Destino" autocomplete="off"
                     data-search-input />
              <span class="mt-field__spinner" data-search-spinner hidden aria-hidden="true"></span>
            </div>

            <p class="mt-error" data-error hidden></p>
            <ul class="mt-results" data-results hidden></ul>
            <ul class="mt-quick" aria-label="Destinos frecuentes" data-quick hidden></ul>
          </div>

          <!-- ══ Paso 2 · ¿En qué quieres viajar? ══ -->
          <div class="mt-step" data-step-panel="vehiculo" hidden>
            <!-- Orden visual del viaje: primero A DÓNDE VAS y luego de dónde
                 SALES, como en Uber y Apple Maps (el destino manda).
                   1. Arriba el DESTINO: lo que el usuario acaba de elegir.
                      Va en blanco roto y con pin negro, el color de la ruta.
                   2. Abajo "Mi ubicación", en ARENA: el punto de partida, el
                      único que ya se conoce sin preguntar. Es la franja de
                      playa: donde el pasajero está parado antes de subir.
                 Entre los dos corre una barra AZUL PLAYA que se dibuja de
                 arriba (destino) hacia abajo (origen), con un pulso que viaja
                 hacia el origen y se detiene antes de llegar: el vehículo
                 viene a por ti. Arena y azul Caribe son los dos tonos de la
                 orilla de Cancún, así que combinan por naturaleza. -->
            <div class="mt-route">
              <div class="mt-route__to">
                <span class="mt-route__dot mt-route__dot--to" data-route-dest-icon>
                  <!-- Palmera por defecto. En cuanto se elige destino, el JS
                       la sustituye por el ícono de SU categoría (ferry, bolsa
                       de compras, playa...). El dibujo sale de iconoDe(), la
                       misma función que pinta el pin del mapa, así que los dos
                       no pueden desincronizarse. -->
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor"
                       stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
                       aria-hidden="true" focusable="false">
                    <!-- Tronco: corto, grueso y con curva de viento. -->
                    <path d="M9.6 16.6c0-2.2.1-3.8.4-4.9" />
                    <!-- Frondas: masas anchas desde un solo punto. -->
                    <g fill="currentColor" stroke="none">
                      <!-- derecha, cayendo -->
                      <path d="M10.4 10.2c1.2-.7 2.8-.6 3.8.5-1.2.6-2.8.5-3.8-.5Z" />
                      <!-- derecha, arriba -->
                      <path d="M10.4 10.2c1.4-.1 2.6.7 3 2-1.4 0-2.6-.8-3-2Z" />
                      <!-- izquierda, cayendo -->
                      <path d="M10.4 10.2c-1.2-.7-2.8-.6-3.8.5 1.2.6 2.8.5 3.8-.5Z" />
                      <!-- izquierda, arriba -->
                      <path d="M10.4 10.2c-1.4-.1-2.6.7-3 2 1.4 0 2.6-.8 3-2Z" />
                      <!-- copa -->
                      <path d="M10.2 10.4c-.2-1.5.4-2.9 1.6-3.6.2 1.5-.4 2.9-1.6 3.6Z" />
                    </g>
                    <!-- Isla de arena: base firme. -->
                    <path d="M6.4 16.6c0-.9 1.8-1.6 4-1.6s4 .7 4 1.6"
                          stroke-width="1.4" opacity="0.8" />
                  </svg>
                </span>
                <span class="mt-route__text" data-route-dest>Destino</span>
                <button type="button" class="mt-route__edit" data-action="edit-dest">
                  Cambiar
                </button>
              </div>

              <!-- Eje conector: punto — barra — punto.
                   Tres piezas, no una barra llena: el ritmo • — • se lee como
                   un trayecto con estaciones, y el punto que viaja de arriba
                   abajo es el vehículo en camino. -->
              <div class="mt-route__track" aria-hidden="true">
                <span class="mt-route__track-pip mt-route__track-pip--top"></span>
                <span class="mt-route__track-rail"></span>
                <span class="mt-route__track-travel"></span>
                <span class="mt-route__track-pip mt-route__track-pip--bottom"></span>
              </div>

              <div class="mt-route__from">
                <span class="mt-route__dot mt-route__dot--from">
                  <!-- Icono de persona: "Mi ubicación" es YO, no un punto
                       genérico. Es el MISMO dibujo que lleva el pin del origen
                       en el mapa (ICONO_ORIGEN), para que pin y fila hablen
                       del mismo sujeto. -->
                  ${ICONO_ORIGEN}
                </span>
                <span class="mt-route__text" data-route-origin>Mi ubicación</span>
                <!-- Poner el origen a mano: a veces el GPS falla en interiores
                     o el cliente está pidiendo el viaje para otra persona. -->
                <button type="button" class="mt-route__edit" data-action="edit-origin">
                  Cambiar
                </button>
              </div>
            </div>

            <h2 class="mt-title">¿En qué quieres viajar?</h2>

            <div class="mt-trip" data-trip hidden>
              <div class="mt-trip__metric">
                <span class="mt-trip__label">Distancia</span>
                <strong data-trip-distance>—</strong>
              </div>
              <div class="mt-trip__metric">
                <span class="mt-trip__label">Tiempo</span>
                <strong data-trip-duration>—</strong>
              </div>
            </div>

            <ul class="mt-services">
              ${services
                .map(
                  (s) => `
                <li>
                  <button type="button" class="mt-service${s.popular ? " is-active" : ""}"
                          data-service="${s.id}"
                          aria-label="${s.name}: ${s.desc}, llega en ${s.eta}"
                          aria-pressed="${s.popular ? "true" : "false"}">
                    <span class="mt-service__icon" aria-hidden="true">${s.icon}</span>
                    <span class="mt-service__body">
                      <span class="mt-service__name">${s.name}</span>
                      <span class="mt-service__desc">${s.desc} · llega en ${s.eta}</span>
                    </span>
                  </button>
                </li>`
                )
                .join("")}
            </ul>

            <!-- Elegir el vehículo ya no salta al pago: primero se pregunta
                 el precio. Este botón está en el flujo inicial para que el
                 avance sea explícito y nunca se dependa de deslizar. -->
            <button type="button" class="mt-next" data-action="a-oferta">
              Continuar
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none"
                   stroke="currentColor" stroke-width="2.2"
                   stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h13M13 6l6 6-6 6" />
              </svg>
            </button>
          </div>

          <!-- ══ Paso 3 · Pon tu precio ══
               Separado de la lista de vehículos a propósito. Antes iban en
               el mismo panel y juntos medían 673 px en una hoja de 559: la
               hoja se deslizaba y el precio quedaba debajo de la barra.
               Ahora cada pregunta ocupa su pantalla y ninguna se desplaza.
               La oferta es opcional: se manda como "ofrecido_centavos" y el
               conductor la ve antes de aceptar; sin oferta se usa la
               tarifa sugerida. -->
          <div class="mt-step" data-step-panel="oferta" hidden>
            <section class="mt-offer" data-offer aria-labelledby="mt-offer-title">
              <div class="mt-offer__head">
                <span class="mt-offer__badge" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none"
                       stroke="currentColor" stroke-width="1.9"
                       stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z" />
                  </svg>
                </span>
                <div class="mt-offer__intro">
                  <h3 class="mt-offer__title" id="mt-offer-title">Pon tu precio</h3>
                  <p class="mt-offer__hint" data-offer-hint>
                    Sugerido: <strong data-offer-suggested>$35</strong>. Ofrece más y te recogen antes.
                  </p>
                </div>
              </div>

              <div class="mt-offer__stepper">
                <button type="button" class="mt-offer__step" data-offer-down
                        aria-label="Bajar el precio" disabled>−</button>
                <div class="mt-offer__amount">
                  <span class="mt-offer__sign" aria-hidden="true">$</span>
                  <span class="mt-offer__value" data-offer-value>35</span>
                  <span class="mt-offer__cur">MXN</span>
                </div>
                <button type="button" class="mt-offer__step" data-offer-up
                        aria-label="Subir el precio">+</button>
              </div>

              <input class="mt-offer__range" type="range" min="20" max="200" step="5"
                     value="35" data-offer-range aria-label="Precio ofrecido en pesos" />

              <div class="mt-offer__chips" role="group" aria-label="Precios rápidos">
                <button type="button" class="mt-chip" data-offer-chip="sugerido"
                        aria-pressed="true">Sugerido</button>
                <button type="button" class="mt-chip" data-offer-chip="5">+$5</button>
                <button type="button" class="mt-chip" data-offer-chip="10">+$10</button>
                <button type="button" class="mt-chip" data-offer-chip="20">+$20</button>
              </div>

              <p class="mt-offer__status" data-offer-status aria-live="polite"></p>
            </section>

            <button type="button" class="mt-next" data-action="a-pago">
              Continuar
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none"
                   stroke="currentColor" stroke-width="2.2"
                   stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h13M13 6l6 6-6 6" />
              </svg>
            </button>
          </div>

          <!-- ══ Paso 4 · ¿Cómo vas a pagar? ══ -->
          <div class="mt-step" data-step-panel="pago" hidden>
            <h2 class="mt-title">¿Cómo vas a pagar?</h2>

            <div class="mt-pays">
              <button type="button" class="mt-pay" data-pay-method="efectivo"
                      aria-pressed="false">
                <span class="mt-pay__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
                       stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2" y="6" width="20" height="12" rx="2" />
                    <circle cx="12" cy="12" r="2.6" />
                    <path d="M6 12h.01M18 12h.01" />
                  </svg>
                </span>
                <span class="mt-pay__body">
                  <span class="mt-pay__name">Efectivo</span>
                  <span class="mt-pay__desc">Pagas al conductor al bajar</span>
                </span>
                <span class="mt-pay__tick" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
                       stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                </span>
              </button>

              <button type="button" class="mt-pay" data-pay-method="tarjeta"
                      aria-pressed="false">
                <span class="mt-pay__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
                       stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2" y="5" width="20" height="14" rx="2.5" />
                    <path d="M2 10h20M6 15h4" />
                  </svg>
                </span>
                <span class="mt-pay__body">
                  <span class="mt-pay__name">Tarjeta</span>
                  <span class="mt-pay__desc">Débito o crédito, sin efectivo</span>
                </span>
                <span class="mt-pay__tick" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
                       stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                </span>
              </button>
            </div>
          </div>

          <!-- ══ Paso 4 · Confirmar (15 s, o se cancela solo) ══ -->
          <div class="mt-step" data-step-panel="confirmar" hidden>
            <div class="mt-count" aria-hidden="true">
              <svg class="mt-count__ring" viewBox="0 0 120 120" width="132" height="132">
                <circle class="mt-count__track" cx="60" cy="60" r="54" />
                <circle class="mt-count__bar" cx="60" cy="60" r="54"
                        data-count-bar pathLength="100" />
              </svg>
              <span class="mt-count__num" data-count-num>15</span>
              <span class="mt-count__unit">seg</span>
            </div>

            <h2 class="mt-title">Todo listo</h2>
            <p class="mt-summary" data-summary></p>

            <button type="button" class="mt-cta" data-action="request">
              <span data-cta-label>Pedir ahora</span>
              <span class="mt-cta__price" data-price>$35</span>
            </button>

            <button type="button" class="mt-ghost" data-action="cancel">
              Cancelar
            </button>
          </div>

          <!-- ══ Buscando conductor ══ -->
          <div class="mt-step" data-step-panel="buscando" hidden>
            <div class="mt-riding">
              <span class="mt-riding__pulse" aria-hidden="true">
                <span class="mt-riding__core"></span>
              </span>
              <div class="mt-riding__text">
                <h2 class="mt-title" data-ride-title>Buscando tu mototaxi…</h2>
                <p class="mt-ride-sub" data-ride-sub>Esto toma unos segundos</p>
              </div>
            </div>

            <div class="mt-riding__bar" aria-hidden="true"><span></span></div>

            <!-- Etapas del viaje: se revela al asignarse conductor y
                 avanza con cada estado (aceptado → en_camino → a_bordo →
                 en_viaje → llegado). -->
            <div class="mt-track" data-ride-track hidden>
              <div class="mt-track__rail" aria-hidden="true">
                <div class="mt-track__fill" data-ride-fill></div>
              </div>
              <div class="mt-track__step" data-step="0">
                <span class="mt-track__dot">1</span>
                <span class="mt-track__label">Asignado</span>
              </div>
              <div class="mt-track__step" data-step="1">
                <span class="mt-track__dot">2</span>
                <span class="mt-track__label">En camino</span>
              </div>
              <div class="mt-track__step" data-step="2">
                <span class="mt-track__dot">3</span>
                <span class="mt-track__label">A bordo</span>
              </div>
              <div class="mt-track__step" data-step="3">
                <span class="mt-track__dot">4</span>
                <span class="mt-track__label">Al destino</span>
              </div>
              <div class="mt-track__step" data-step="4">
                <span class="mt-track__dot">5</span>
                <span class="mt-track__label">Llegamos</span>
              </div>
            </div>

            <!-- Aviso de cancelación: lo pinta el JS cuando el viaje se
                 cancela por el otro lado (conductor o panel). -->
            <div class="mt-alert" data-cancel-alert hidden>
              <span class="mt-alert__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                     stroke="currentColor" stroke-width="1.9"
                     stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7.6v5.2M12 16.4h.01" />
                </svg>
              </span>
              <div class="mt-alert__body">
                <strong class="mt-alert__title" data-cancel-title>Viaje cancelado</strong>
                <p class="mt-alert__text" data-cancel-text></p>
              </div>
            </div>

            <button type="button" class="mt-ghost mt-ghost--danger" data-action="cancel">
              Cancelar viaje
            </button>
            <button type="button" class="mt-ghost" data-action="retry" hidden>
              Pedir otro viaje
            </button>
          </div>
        </section>
      </div>
    `;

    const onMount = (root) => {
      const $ = (sel) => root.querySelector(sel);

      const priceEl = $("[data-price]");
      const offerEl = $("[data-offer]");
      const input = $("[data-search-input]");
      const cta = $(".mt-cta");
      const resultsEl = $("[data-results]");
      const errorEl = $("[data-error]");
      const spinner = $("[data-search-spinner]");
      const tripEl = $("[data-trip]");
      const quickEl = $("[data-quick]");
      /* ---- Piezas del flujo por pasos ---- */
      const appEl = root.querySelector(".mt-app");
      const stepPanels = Array.from(root.querySelectorAll("[data-step-panel]"));
      const summaryEl = $("[data-summary]");
      const routeDestEl = $("[data-route-dest]");
      const routeOriginEl = $("[data-route-origin]");
      /* Contenedor del ícono de la categoría del destino en la tarjeta. */
      const destIconEl = $("[data-route-dest-icon]");
      const countNumEl = $("[data-count-num]");
      const countBarEl = $("[data-count-bar]");
      const countEl = root.querySelector(".mt-count");
      const rideTitleEl = $("[data-ride-title]");
      const rideSubEl = $("[data-ride-sub]");
      const ctaLabelEl = $("[data-cta-label]");

      /* El mapa va de borde a borde: se quita el padding que el shell
         reserva para el header. Se restaura al salir de la vista. */
      const pantalla = root.closest(".screen");
      pantalla?.classList.add("mt-fullbleed");

      let token = getToken();
      /* En Android el token puede agregarse después de montar la vista
         (config.js nueva o ?mapbox=...). Se reintenta leerlo. */
      const tokenActual = () => {
        if (!token) token = getToken();
        return token;
      };
      let map = null;
      let resizeObserver = null;
      let markers = [];
      let routeData = null;
      let origin = { ...CANCUN };
      let destination = null;
      let searchTimer = 0;
      let searchController = null;
      let destroyed = false;
      let payMethod = null; // "efectivo" | "tarjeta" | null
      /* Modo "poner el origen a mano": el pin central se arrastra con el dedo
         y la dirección se resuelve al soltar. `null` = fuera de ese modo. */
      let editandoOrigen = false;
      let pinManual = null;
      let reverseTimer = 0;
      let reverseController = null;
      /* Texto de la fila de origen. Vacío = "Mi ubicación" (GPS). */
      let origenEtiqueta = "";

      const setError = (msg) => {
        if (!errorEl) return;
        errorEl.textContent = msg || "";
        errorEl.hidden = !msg;
      };

      /* ---------- Auto-posicionamiento ----------
       * Cualquier bloque que crezca (resultados, métricas, pasos) puede
       * quedar fuera de la ventana de la hoja. `reveal()` lo deja visible
       * sin que el usuario tenga que arrastrar.
       * Se ejecuta tras pintar para medir el layout definitivo. */

      /* La hoja es flotante y tiene su propio scroll: si el bloque pedido
         queda fuera de su ventana visible, se desplaza la hoja —no la
         página— para que el paso nuevo entre a la vista. */
      const reveal = (el, { extra = 16 } = {}) => {
        const hoja = root.querySelector("[data-sheet]");
        if (!el || !hoja) return;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (destroyed || !el.isConnected || !hoja.isConnected) return;
            const box = el.getBoundingClientRect();
            if (!box.height) return;

            const ventana = hoja.getBoundingClientRect();
            const visibleArriba = ventana.top;
            const visibleAbajo = ventana.bottom;

            if (box.top >= visibleArriba && box.bottom <= visibleAbajo) return;

            const desplazamiento =
              box.height > visibleAbajo - visibleArriba
                ? box.top - visibleArriba - extra
                : box.bottom - visibleAbajo + extra;

            hoja.scrollTo({
              top: Math.max(0, hoja.scrollTop + desplazamiento),
              behavior: "smooth",
            });
          })
        );
      };

      const mapEl = $(".mt-map");
      const capaCargando = $("[data-map-cargando]");
      let mapaPintado = false;

      const marcarMapaPintado = () => {
        if (mapaPintado) return;
        mapaPintado = true;
        if (window.__MT_UBICADO__) return listo();
        window.addEventListener(
          "mt:ubicado",
          () => {
            window.setTimeout(listo, 500);
          },
          { once: true }
        );
        window.setTimeout(listo, 6000);
      };

      const listo = () => {
        mapEl?.classList.add("mt-mapa-listo");
        capaCargando?.setAttribute("aria-hidden", "true");
      };

      window.setTimeout(marcarMapaPintado, 8000);

      /* Respaldo visible: el mapa nunca queda negro en silencio */
      const mapFallback = $("[data-map-fallback]");
      const hideMapFallback = () => {
        if (mapFallback) mapFallback.hidden = true;
      };
      const failMap = (msg) => {
        if (mapFallback) {
          mapFallback.hidden = false;
          const text = mapFallback.querySelector("[data-map-fallback-text]");
          if (text && msg) text.textContent = msg;
        }
        marcarMapaPintado();
      };
      /* ---------- Mapa ---------- */
      const setMarker = (kind, point, label, place) => {
        if (!map || !window.maplibregl) return null;
        const el = document.createElement("span");
        el.className = `mt-pin mt-pin--${kind}`;
        if (kind === "origin") {
          el.innerHTML = sonarRings + kawaiiPinIcon;
          el.setAttribute("role", "img");
          el.setAttribute("aria-label", label || "Mi ubicación");
        } else {
          /* Sin esto el marcador de destino se creaba vacío: existía en el
             DOM pero no se veía nada en el mapa, así que al elegir destino
             no aparecía la ruta completa.

             ÍCONO CONTEXTUAL: la marca de destino ya no es siempre la misma
             palmera. Se resuelve con `iconoDe(place)` —la misma función que
             usa la fila de la tarjeta— y así el barco del ferry en el mapa es
             el barco del ferry en la tarjeta. Si no se pasa `place`, cae en la
             palmera de siempre (`lugar`), que es el destino genérico de Cancún. */
          const icono = iconoDe(place);
          destinoPinSeq += 1;
          el.innerHTML = destinoPinIcon(icono, String(destinoPinSeq));
          el.dataset.icono = icono.id;
          el.setAttribute("role", "img");
          el.setAttribute("aria-label", `${icono.label}: ${label || "Destino"}`);
        }

        const marker = new window.maplibregl.Marker({
          element: el,
          /* `bottom` en ambos: la PUNTA del pin marca el punto exacto. Con
             `center` el destino flotaba centrado y su punta caía más abajo,
             así que parecía señalado un lugar distinto del elegido. */
          anchor: "bottom",
        }).setLngLat([point.lng, point.lat]);

        if (label) marker.setPopup(new window.maplibregl.Popup({ offset: 22 }).setText(label));
        marker.addTo(map);
        /* MapLibre estampa `aria-label="Map marker"` en el elemento al añadir
           el marcador y PISA el que se puso antes. Se reescribe DESPUÉS de
           `addTo`, si no, el lector de pantalla anuncia "Map marker" en vez de
           "Centro comercial: Plaza Las Américas". */
        if (kind !== "origin") {
          const icono = iconoDe(place);
          el.setAttribute("aria-label", `${icono.label}: ${label || "Destino"}`);
        } else if (label) {
          el.setAttribute("aria-label", label);
        }
        markers.push({ kind, marker });
        return marker;
      };

      const clearMarkers = (kind) => {
        markers = markers.filter((entry) => {
          if (kind && entry.kind !== kind) return true;
          entry.marker.remove();
          return false;
        });
      };

      /* ---------- Mototaxis rondando (simulación) ----------
       * Las motos circulan por CALLES REALES: se leen los trazados viales del
       * estilo vectorial (OpenFreeMap usa el esquema OpenMapTiles, capa "road")
       * y cada moto se desliza por tramos válidos cercanos a ti.
       * Ciclo de vida: cada moto vive unos segundos, se desvanece y otra
       * aparece en un punto distinto — así la escena nunca se congela. */
      const RIDER_MIN_M = 1500; // distancia mínima de aparición
      const RIDER_MAX_M = 4000; // distancia máxima de aparición
      const ROAD_LAYERS = ["road", "transportation", "road_network", "roads"];
      let riderAnim = 0;
      let glideAnim = 0; // animaciones puntuales (acercar la moto asignada)
      let riderLoopOn = false;
      let riderSpawner = 0;
      let riders = [];
      let assignedRider = null;
      let roadNetwork = null; // { segments: [{a,b,len}], builtAt }

      /* Metros → desplazamiento en grados (aprox. en Cancún) */
      const offsetLatLng = (point, meters, bearingRad) => {
        const dLat = (meters * Math.cos(bearingRad)) / 111320;
        const dLng = (meters * Math.sin(bearingRad)) / (111320 * Math.cos((point.lat * Math.PI) / 180));
        return { lng: point.lng + dLng, lat: point.lat + dLat };
      };

      /* Distancia entre dos puntos en metros (Haversine) */
      const metersBetween = (a, b) => {
        const R = 6371000;
        const dLat = ((b.lat - a.lat) * Math.PI) / 180;
        const dLng = ((b.lng - a.lng) * Math.PI) / 180;
        const la1 = (a.lat * Math.PI) / 180;
        const la2 = (b.lat * Math.PI) / 180;
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(h));
      };

      const stopRiderAnim = () => {
        if (riderAnim) cancelAnimationFrame(riderAnim);
        if (glideAnim) cancelAnimationFrame(glideAnim);
        riderAnim = 0;
        glideAnim = 0;
        riderLoopOn = false;
      };

      const stopRiderSpawner = () => {
        if (riderSpawner) clearTimeout(riderSpawner);
        riderSpawner = 0;
      };

      /* Devuelve la primera capa vial que exista en el estilo cargado */
      const roadLayerId = () => {
        if (!map) return null;
        const layers = map.getStyle()?.layers || [];
        for (const name of ROAD_LAYERS) {
          const found = layers.find((l) => l.id === name || l.id.startsWith(`${name}_`));
          if (found) return found.id;
        }
        const anyRoad = layers.find((l) => /road|street|highway/i.test(l.id));
        return anyRoad?.id || null;
      };

      /* Capas/source-layers viales disponibles según el esquema del estilo
       * (OpenFreeMap/OpenMapTiles usan "transportation"; otros varían). */
      const roadSourceInfo = () => {
        const guess = ["transportation", "road", "roads", "streets"];
        const fallback = { sources: ["openmaptiles", "composite"], layers: guess };
        if (!map) return fallback;
        const style = map.getStyle() || {};
        const sources = [];
        const layers = new Set(guess);
        Object.entries(style.sources || {}).forEach(([id, src]) => {
          if (src?.type !== "vector") return;
          sources.push(id);
          (src.vector_layers || []).forEach((vl) => {
            if (/transportation|road|street/i.test(vl.id)) layers.add(vl.id);
          });
        });
        return { sources: sources.length ? sources : fallback.sources, layers: [...layers] };
      };

      /* Extrae los segmentos de calle visibles y los guarda en [lng, lat] */
      const buildRoadNetwork = () => {
        if (!map) return null;
        if (roadNetwork && Date.now() - roadNetwork.builtAt < 45000) return roadNetwork;

        const { sources, layers: sourceLayers } = roadSourceInfo();

        let features = [];
        /* 1º: la fuente vectorial completa da TODAS las vías del área cargada
           (queryRenderedFeatures solo devuelve las visibles y ya filtradas). */
        for (const sourceId of sources) {
          for (const sl of sourceLayers) {
            try {
              const extra = map.querySourceFeatures(sourceId, { sourceLayer: sl });
              if (extra?.length > features.length) features = extra;
            } catch {
              /* esquema distinto: se prueba el siguiente */
            }
          }
          if (features.length > 40) break;
        }

        /* 2º respaldo: lo dibujado en pantalla */
        if (!features.length) {
          const layerId = roadLayerId();
          if (layerId) {
            try {
              features = map.queryRenderedFeatures({ layers: [layerId] });
            } catch {
              features = [];
            }
          }
        }

        const segments = [];
        features.forEach((f) => {
          const g = f.geometry;
          if (!g) return;
          const lines =
            g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
          lines.forEach((line) => {
            for (let i = 0; i < line.length - 1; i += 1) {
              const a = { lng: line[i][0], lat: line[i][1] };
              const b = { lng: line[i + 1][0], lat: line[i + 1][1] };
              const len = metersBetween(a, b);
              if (len > 8 && len < 6000) segments.push({ a, b, len });
            }
          });
        });

        roadNetwork = { segments, builtAt: Date.now() };
        return roadNetwork;
      };

      /* Punto aleatorio sobre una calle, a una distancia dada de `near` */
      const randomRoadPoint = (near, minM, maxM) => {
        const net = buildRoadNetwork();
        if (!net || !net.segments.length) return null;
        const candidates = net.segments.filter((s) => {
          const mid = { lng: (s.a.lng + s.b.lng) / 2, lat: (s.a.lat + s.b.lat) / 2 };
          const d = metersBetween(near, mid);
          return d >= minM && d <= maxM;
        });
        if (!candidates.length) return null;
        const seg = candidates[Math.floor(Math.random() * candidates.length)];
        const t = Math.random();
        return {
          point: {
            lng: seg.a.lng + (seg.b.lng - seg.a.lng) * t,
            lat: seg.a.lat + (seg.b.lat - seg.a.lat) * t,
          },
          segment: seg,
        };
      };

      /* Siguiente tramo conectado al punto `anchor` donde llegó la moto */
      const neighborSegment = (net, seg, anchor) => {
        if (!anchor) return null;
        const same = (p) => Math.abs(p.lng - anchor.lng) < 0.0004 && Math.abs(p.lat - anchor.lat) < 0.0004;
        const pool = net.segments.filter((s) => s !== seg && (same(s.a) || same(s.b)));
        if (!pool.length) return null;
        const next = pool[Math.floor(Math.random() * pool.length)];
        return same(next.a) ? { seg: next, from: next.a, to: next.b } : { seg: next, from: next.b, to: next.a };
      };

      /* Pin de moto en el mapa */
      const createRider = (point) => {
        if (!map || !window.maplibregl) return null;
        const el = document.createElement("div");
        el.className = "mt-rider";
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", "Mototaxi cerca de ti");
        el.innerHTML = riderPinIcon;
        const marker = new window.maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([point.lng, point.lat])
          .addTo(map);
        return { el, marker, lat: point.lat, lng: point.lng, heading: 0, progress: 0 };
      };

      /* Aparece una moto en una calle lejana (1.5–4 km) */
      const spawnOneRider = (near) => {
        if (!map || destroyed) return null;
        const spot = randomRoadPoint(near, RIDER_MIN_M, RIDER_MAX_M);
        if (!spot) return null;
        const rider = createRider(spot.point);
        if (!rider) return null;
        rider.segment = spot.segment;
        /* Arranca justo en el punto elegido de la calle, avanzando hacia un extremo */
        const reverse = Math.random() < 0.5;
        rider.from = reverse ? spot.segment.b : spot.segment.a;
        rider.to = reverse ? spot.segment.a : spot.segment.b;
        const largoRestante = metersBetween(spot.point, rider.to);
        rider.progress = 1 - largoRestante / Math.max(1, spot.segment.len);
        rider.ttl = 12000 + Math.random() * 12000; // vive 12–24 s
        rider.bornAt = performance.now();
        rider.el.classList.add("is-entering");
        setTimeout(() => rider.el?.classList.remove("is-entering"), 500);
        riders.push(rider);
        return rider;
      };

      /* Se retira una moto: fundido y limpieza del marcador */
      const retireRider = (rider) => {
        rider.el.classList.add("is-leaving");
        const el = rider.el;
        const marker = rider.marker;
        setTimeout(() => {
          el.remove();
          marker.remove();
        }, 420);
      };

      /* Recambio: una se va, otra llega. Mantiene la escena viva. */
      const scheduleRiderSpawn = (near) => {
        stopRiderSpawner();
        riderSpawner = setTimeout(() => {
          if (destroyed || !root.classList.contains("mt-is-simulating")) return;
          const free = riders.filter((r) => r !== assignedRider);
          if (free.length < 5) spawnOneRider(near);
          scheduleRiderSpawn(near);
        }, 4000 + Math.random() * 4000);
      };

      /* Bucle de movimiento: cada moto avanza por su tramo de calle */
      const startRiderLoop = () => {
        riderLoopOn = true;
        let last = performance.now();

        const tick = (now) => {
          if (!riderLoopOn || destroyed) return;
          const dt = Math.min(64, Math.max(0, now - last));
          last = now;

          for (let i = riders.length - 1; i >= 0; i -= 1) {
            const rider = riders[i];
            if (rider === assignedRider || rider.gliding) continue;

            /* Fin de vida: desaparece y se reprograma otra */
            if (now - rider.bornAt > rider.ttl) {
              riders.splice(i, 1);
              retireRider(rider);
              continue;
            }

            if (!rider.segment || !rider.from || !rider.to) continue;

            /* ~8 m/s (29 km/h), ritmo de moto urbana */
            const tramo = metersBetween(rider.from, rider.to);
            rider.progress += (8 * dt) / Math.max(1, tramo);

            if (rider.progress >= 1) {
              /* Sigue por una calle conectada al punto donde llegó */
              const net = buildRoadNetwork();
              const next = net ? neighborSegment(net, rider.segment, rider.to) : null;
              if (next) {
                rider.segment = next.seg;
                rider.from = next.from;
                rider.to = next.to;
                rider.progress = 0;
              } else {
                /* Calle sin continuación: se muda a otra calle del rango */
                const spot = randomRoadPoint(origin, RIDER_MIN_M, RIDER_MAX_M);
                if (spot) {
                  rider.segment = spot.segment;
                  rider.from = spot.segment.a;
                  rider.to = spot.segment.b;
                  rider.progress = 0;
                  rider.marker.setLngLat([spot.point.lng, spot.point.lat]);
                } else {
                  rider.progress = 0;
                }
                continue;
              }
            }

            const p = Math.max(0, Math.min(1, rider.progress));
            const lng = rider.from.lng + (rider.to.lng - rider.from.lng) * p;
            const lat = rider.from.lat + (rider.to.lat - rider.from.lat) * p;
            rider.marker.setLngLat([lng, lat]);
            rider.lat = lat;
            rider.lng = lng;

            /* Orienta el pin hacia el avance */
            const angle =
              (Math.atan2(rider.to.lng - rider.from.lng, rider.to.lat - rider.from.lat) * 180) / Math.PI;
            if (Math.abs(angle - rider.heading) > 10) {
              rider.heading = angle;
              rider.el.style.setProperty("--mt-heading", `${angle.toFixed(1)}deg`);
            }
          }

          riderAnim = requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };

      const clearRiders = () => {
        stopRiderAnim();
        stopRiderSpawner();
        riders.forEach((r) => r.marker.remove());
        riders = [];
        assignedRider = null;
        root.classList.remove("mt-is-tracking", "mt-is-simulating");
      };

      const glideRider = (rider, to, durationMs = 2200) =>
        new Promise((resolve) => {
          const from = { lat: rider.lat, lng: rider.lng };
          const start = performance.now();
          rider.gliding = true;
          const step = (now) => {
            if (destroyed) {
              rider.gliding = false;
              resolve();
              return;
            }
            const p = Math.min(1, (now - start) / durationMs);
            const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            const lat = from.lat + (to.lat - from.lat) * e;
            const lng = from.lng + (to.lng - from.lng) * e;
            rider.marker.setLngLat([lng, lat]);
            rider.lat = lat;
            rider.lng = lng;
            if (p < 1) glideAnim = requestAnimationFrame(step);
            else {
              rider.gliding = false;
              resolve();
            }
          };
          glideAnim = requestAnimationFrame(step);
        });

      /* Recorre una ruta completa (varios puntos) calculando distancia acumulada,
       * así la velocidad es constante y no se frena en las curvas. */
      const glideAlongPath = (rider, path, durationMs = 6000) =>
        new Promise((resolve) => {
          const pts = path.map((p) => ({ lat: p.lat, lng: p.lng }));
          const legs = [];
          let total = 0;
          for (let i = 0; i < pts.length - 1; i += 1) {
            const len = metersBetween(pts[i], pts[i + 1]);
            legs.push({ from: pts[i], to: pts[i + 1], len, startAt: total });
            total += len;
          }
          if (!legs.length || !total) return resolve();

          const start = performance.now();
          rider.gliding = true;
          const step = (now) => {
            if (destroyed) {
              rider.gliding = false;
              resolve();
              return;
            }
            const p = Math.min(1, (now - start) / durationMs);
            const traveled = total * p;
            const leg = legs.find((l) => traveled <= l.startAt + l.len) || legs[legs.length - 1];
            const t = leg.len ? Math.min(1, (traveled - leg.startAt) / leg.len) : 1;
            const lat = leg.from.lat + (leg.to.lat - leg.from.lat) * t;
            const lng = leg.from.lng + (leg.to.lng - leg.from.lng) * t;
            rider.marker.setLngLat([lng, lat]);
            rider.lat = lat;
            rider.lng = lng;
            const angle = (Math.atan2(leg.to.lng - leg.from.lng, leg.to.lat - leg.from.lat) * 180) / Math.PI;
            rider.el.style.setProperty("--mt-heading", `${angle.toFixed(1)}deg`);
            if (p < 1) glideAnim = requestAnimationFrame(step);
            else {
              rider.gliding = false;
              resolve();
            }
          };
          glideAnim = requestAnimationFrame(step);
        });

      /* Elige la moto más cercana, la acerca POR CALLES y la marca asignada */
      const assignNearestRider = async (near) => {
        if (!riders.length) return null;
        let best = null;
        let bestDist = Infinity;
        riders.forEach((rider) => {
          const d = metersBetween(near, rider);
          if (d < bestDist) {
            bestDist = d;
            best = rider;
          }
        });
        if (!best) return null;

        /* La ETA se calcula con la distancia real de origen, antes de mover */
        const startDistance = bestDist;
        /* OJO: no se detiene el bucle global. Solo esta moto se excluye del
           bucle con `gliding`, para que las demás sigan circulando. */
        best.el.classList.add("is-approaching");

        /* Intenta traerla por calles reales; si no hay token, cae a línea recta */
        best.gliding = true;
        let path = null;
        const tk = tokenActual();
        if (tk) {
          try {
            const ruta = await fetchRoute(best, near, tk);
            if (ruta?.geometry?.coordinates?.length) {
              path = ruta.geometry.coordinates.map((c) => ({ lng: c[0], lat: c[1] }));
            }
          } catch {
            path = null;
          }
        }
        if (destroyed) {
          best.gliding = false;
          return null;
        }

        if (path && path.length > 1) {
          await glideAlongPath(best, path, Math.min(9000, Math.max(3000, startDistance * 3)));
        } else {
          const stop = offsetLatLng(near, 60, Math.random() * Math.PI * 2);
          await glideRider(best, stop, 2400);
        }
        if (destroyed) return null;

        best.gliding = false;
        best.el.classList.remove("is-approaching");
        best.el.classList.add("is-assigned");
        best.marker.setPopup(
          new window.maplibregl.Popup({ offset: 20 }).setText("Tu mototaxi te espera aquí")
        );
        best.startDistance = startDistance;
        assignedRider = best;
        root.classList.add("mt-is-tracking");
        return best;
      };

      const drawRoute = (geometry) => {
        if (!map) return;
        /* Se normaliza ANTES de pintar: `line-trim-offset` y `line-progress`
           se miden del primer punto al último, así que si la geometría viniera
           invertida el trazo crecería desde el destino hacia el pasajero. */
        if (geometry?.coordinates?.length) asegurarSalidaEnOrigen(geometry);
        const source = map.getSource("mt-route");
        const data = geometry
          ? { type: "Feature", properties: {}, geometry }
          : { type: "FeatureCollection", features: [] };
        source?.setData(data);
        if (geometry) animarTrazo();
      };

      /* Invierte la geometría si el primer punto está más cerca del destino
         que del origen. Compara distancias al cuadrado: basta para decidir. */
      const asegurarSalidaEnOrigen = (geometry) => {
        const coords = geometry.coordinates;
        const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
        if (!origin || !destination?.center) return;
        const a0 = coords[0];
        const aN = coords[coords.length - 1];
        const saleDeOrigen =
          dist2(a0, [origin.lng, origin.lat]) <= dist2(aN, [origin.lng, origin.lat]);
        if (!saleDeOrigen) geometry.coordinates = coords.slice().reverse();
      };

      /* La ruta se dibuja desde el origen hacia el destino, como en el iPhone:
         el trazo crece en lugar de aparecer entero de golpe. Se hace con
         `line-trim-offset` animado por frame (ver `animarTrazo`). */
      let trazoFrame = 0;
      /* Trazo que se dibuja desde el ORIGEN del pasajero hacia el destino.
         Como la ruta ahora es de un solo color (negro), no se puede "revelar"
         con un degradado: se recorta la línea por el final con
         `line-trim-offset`, que es lo que hace MapLibre para este caso. */
      const animarTrazo = () => {
        if (!map?.getLayer("mt-route-line")) return;
        cancelAnimationFrame(trazoFrame);
        const DURACION = 900;
        const t0 = performance.now();
        const pinta = (ahora) => {
          const avance = Math.min(1, (ahora - t0) / DURACION);
          /* Curva suave al final: el trazo frena al llegar al destino. */
          const p = 1 - (1 - avance) ** 2.2;
          try {
            /* [inicio, fin]: se abre desde 0 hacia 1. El cierre se limita a
               1 - p, así el extremo visible avanza desde el origen. */
            map.setPaintProperty("mt-route-line", "line-trim-offset", [0, 1 - p]);
            map.setPaintProperty("mt-route-glow", "line-trim-offset", [0, 1 - p]);
          } catch {
            /* Si la capa aún no existe (estilo recargando) se aborta callado:
               el próximo drawRoute() la vuelve a pintar. */
            return;
          }
          if (avance < 1) trazoFrame = requestAnimationFrame(pinta);
        };
        trazoFrame = requestAnimationFrame(pinta);
      };

      /* Calcula el hueco útil (header arriba, hoja abajo). Se devuelve aparte
         porque hace falta DOS veces: para el encuadre (`fitBounds`) y para el
         padding persistente del mapa. */
      const huecoUtil = () => {
        const hoja = root.querySelector("[data-sheet]");
        /* El header ya no lleva velo: es solo texto flotando. Aun así su
           altura cuenta, porque el título no puede quedar tapado por el pin.
           `--safe-top` se suma porque el mapa ahora sube hasta el notch. */
        const headerEl = document.querySelector(".app-header");
        const header = headerEl?.getBoundingClientRect().bottom || 68;
        const alto = window.innerHeight;
        /* El pin del destino mide 43 px y se ancla por la PUNTA: la punta es
           la coordenada, y la cabeza sobresale 43 px hacia arriba. Por eso el
           margen superior nunca puede bajar del alto del pin más un respiro,
           o la cabeza queda bajo el header (en pantallas bajas se veía el pin
           cortado por la barra).
           64 en vez de 76: sin velo oscuro arriba, 12 px más de mapa a la vista
           sin que la punta del pin toque el botón "regresar". */
        const arribaDeseado = Math.round(header) + 64;
        const abajoDeseado = hoja
          ? Math.round(alto - hoja.getBoundingClientRect().top + 18)
          : Math.round(alto * 0.4);
        /* TOPE: la hoja manda. Su margen real se respeta casi entero, porque
           la ruta no puede dibujarse debajo del cristal. Solo se recorta si
           con eso dejaría menos de 150 px de hueco útil, y en ese caso cede la
           hoja un poco, nunca el pin de arriba. */
        const minimoUtil = 150;
        const arriba = arribaDeseado;
        let abajo = abajoDeseado;
        const maxAbajo = Math.max(40, alto - arriba - minimoUtil);
        if (abajo > maxAbajo) abajo = maxAbajo;
        return { top: arriba, bottom: Math.max(40, abajo), left: 30, right: 30 };
      };

      /* Encuadre de la ruta. */
      const fitRoute = (geometry) => {
        if (!map || !geometry?.coordinates?.length) return;
        const bounds = geometry.coordinates.reduce(
          (acc, coord) => acc.extend(coord),
          new window.maplibregl.LngLatBounds(geometry.coordinates[0], geometry.coordinates[0])
        );
        /* La geometría y los pines no siempre coinciden: el proveedor de rutas
           puede devolver un trazado que termina en un punto distinto del POI
           elegido (o el origen real difiere del primer vértice). Si solo se
           encuadra la geometría, el pin del destino queda fuera del cuadro y
           se ve pegado al header. Se incluyen los dos extremos reales. */
        if (origin) bounds.extend([origin.lng, origin.lat]);
        if (destination?.center) bounds.extend([destination.center.lng, destination.center.lat]);
        const padding = huecoUtil();
        /* El padding va SOLO en `fitBounds`. Antes se llamaba también a
           `setPadding`, y MapLibre lo aplicaba dos veces al desplazar el
           encuadre: la ruta se iba hacia abajo y terminaba bajo la hoja. */
        map.fitBounds(bounds, { padding, maxZoom: 15.5, duration: 700 });
      };
      /* Expuesto para el arnés de pruebas: permite leer qué padding se aplicó
         sin adivinar. No se usa en producción. */
      if (window.__MT_DEBUG__) window.__mtFitRoute = fitRoute;

      /* Encuadre de dos puntos (sin ruta todavía). El hueco útil no es la
         pantalla entera: arriba manda el header y abajo la hoja. */
      const encuadrarPuntos = (puntos) => {
        if (!map || !window.maplibregl || !puntos?.length) return;
        const validos = puntos.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (!validos.length) return;
        const bounds = new window.maplibregl.LngLatBounds(
          [validos[0].lng, validos[0].lat],
          [validos[0].lng, validos[0].lat]
        );
        validos.forEach((p) => bounds.extend([p.lng, p.lat]));
        /* El tamaño del mapa lo mantiene sincronizado un ResizeObserver;
           aquí no se toca para no dejar el lienzo en blanco a medio pintar. */
        const padding = huecoUtil();
        map.fitBounds(bounds, { padding, maxZoom: 15.5, duration: 700 });
      };

      /* ---- Tinta del mapa · DARK MODE CARIBEÑO -------------------------
         Pizarra oscura, no negro: el negro puro mata el contraste de las
         calles y se ve como una pantalla apagada. Los tonos salen del Caribe
         de noche, que es exactamente lo que se ve desde la Zona Hotelera a
         las 8 pm: agua casi tinta, arena gris y manglar apagado.

           fondo      #1F242D  pizarra · el suelo urbano
           viaPrincipal #5A6472  gris arena claro · avenidas
           viaSecundaria #434B59  gris arena sutil · calles
           parque     #2A3C38  salvia apagado · manglar y camellones
           agua       #0E1C28  turquesa marino PROFUNDO (base del degradado)
           aguaAlta   #185868  el mismo mar un paso más claro
           costa      #5AC8D0  turquesa pastel · línea de orilla
           etiqueta   #A7B6C4  gris azulado legible
           etiquetaHalo #1F242D  el mismo suelo: separa sin brillar

         El mar va en DEGRADADO (agua → aguaAlta) y NO se hace aquí: MapLibre no
         tiene gradientes de relleno. El mapa pinta el tono profundo plano y el
         paso a `aguaAlta` lo pone la capa CSS `.mt-map__sea` encima del canvas.
         La línea de costa sí es de MapLibre (`line-color` de las capas de agua). */
      const TINTA = {
        fondo: "#1F242D",
        /* El agua NO puede ser #0E1C28 plano: contra la pizarra #1F242D la
           diferencia es de 17 niveles y el mar desaparece —se veía negro y
           sin forma en Zona Hotelera—. Se usa un turquesa marino un paso más
           arriba como tono base; el degradado a #185868 lo remata la capa CSS
           `.mt-map__sea`, y la línea de costa turquesa pastel dibuja el
           contorno, que es lo que hace legible la silueta de Cancún. */
        agua: "#12293A",
        aguaAlta: "#185868",
        costa: "#5AC8D0",
        /* Arena: gris cálido apagado. No es el marfil del tema claro; en
           pizarra, una playa clara brillaría como un foco. */
        arena: "#3A3F45",
        parque: "#2A3C38",
        edificio: "#252B35",
        edificioBorde: "#2E3641",
        viaPrincipal: "#5A6472",
        viaSecundaria: "#434B59",
        viaBorde: "#3A414D",
        etiqueta: "#A7B6C4",
        etiquetaHalo: "#1F242D",
      };
      /* Pinta UNA capa. Todo va dentro para que un fallo se quede en esa
         capa y no tumbe el resto. */
      const aplicarTinta = (capa, id) => {
        /* Las capas del viaje NO son parte del mapa base: si se repintan con
           "vía secundaria", la ruta pierde su coral y queda un trazo del color
           del asfalto. Se protegen por prefijo. */
        if (id.startsWith("mt-")) return;
        if (id === "background" || capa.type === "background") {
          map.setPaintProperty(id, "background-color", TINTA.fondo);
          return;
        }
        if (capa.type === "symbol") {
          /* Las etiquetas son la otra mitad de la lectura: en gris azulado
             se perdían y el mapa se veía vacío. Marrón cálido con halo de
             papel. `getPaintProperty` devuelve undefined si la capa no usa
             esa propiedad, y `setPaintProperty` lanzaría. */
          if (map.getPaintProperty(id, "text-color") !== undefined) {
            map.setPaintProperty(id, "text-color", TINTA.etiqueta);
          }
          if (map.getPaintProperty(id, "text-halo-color") !== undefined) {
            map.setPaintProperty(id, "text-halo-color", TINTA.etiquetaHalo);
          }
          return;
        }
        /* Las capas `raster` son texturas de imagen (en "liberty",
           `natural_earth` trae terreno satelital en negro). No tienen color que
           cambiar y se dibujan ENCIMA del papel: por eso el agua y la laguna
           salían negras aunque su `fill-color` ya fuera el azul correcto. Se
           apagan. Va ANTES del filtro de tipo, porque si no se descartan. */
        if (capa.type === "raster") {
          map.setPaintProperty(id, "raster-opacity", 0);
          return;
        }
        if (capa.type !== "fill" && capa.type !== "line") return;

        /* Se decide por nombre de capa: el estilo base nombra cada capa con
           su función (water, park, road-primary...). */
        /* AGUA PRIMERO y con prioridad absoluta. La laguna de Nichupté salía
           negra porque caía en `landuse_` (una capa de uso de suelo que dibuja
           sobre el agua) y esa regla le ganaba al azul. El agua nunca debe
           heredar el color del suelo. */
        const esAgua = /water|ocean|sea|river|lake|lagoon|bay|coast/i.test(id);
        /* Vegetación y suelo: nombres reales del estilo "liberty"
           (park, landcover_wood, landcover_grass, landuse_pitch...). */
        const esParque =
          /park|wood|grass|forest|vegetation|cemeter|pitch|golf|track|landcover|landuse_|sand|wetland/i.test(id);
        /* La ARENA va aparte. Al caer en la regla de "parque" se teñía de
           salvia y dejaba una franja verde oliva pegada a la costa que
           ensuciaba justo el borde que la línea turquesa tiene que dibujar.
           En el Caribe de noche la arena es gris claro, no vegetación. */
        const esArena = /sand|beach|dune/i.test(id);
        /* Residencial/mancha urbana: se iguala al fondo. Si se deja caer en la
           regla de "parque", el suelo habitado se tiñe de verde y compite con
           las áreas verdes reales. */
        const esResidencial = /landuse_residential|residential|urban/i.test(id);
        const esEdificio = /building/i.test(id);
        const esVia = /road|street|highway|bridge|tunnel|rail|transportation/i.test(id);
        const esViaPrincipal =
          /motorway|trunk|primary|secondary|main|highway/i.test(id);

        if (capa.type === "fill") {
          /* Hay capas que pintan con `fill-pattern` (textura) y no con
             `fill-color`: si solo se mira el color, conservan su verde
             original y quedan como un parche de césped sobre el sepia. Se
             anula el patrón antes de pintar. */
          if (map.getPaintProperty(id, "fill-pattern") !== undefined) {
            try {
              map.setPaintProperty(id, "fill-pattern", null);
            } catch {
              /* si el estilo no lo permite, se sigue con el color */
            }
          }

          /* El agua se resuelve antes de cualquier otra regla y no depende de
             que la capa tenga `fill-color` pintado: si la laguna se pinta con
             una propiedad distinta, se le fuerza el azul igual. */
          if (esAgua) {
            if (map.getPaintProperty(id, "fill-color") !== undefined) {
              map.setPaintProperty(id, "fill-color", TINTA.agua);
            }
            if (map.getPaintProperty(id, "fill-opacity") !== undefined) {
              map.setPaintProperty(id, "fill-opacity", 1);
            }
            return;
          }

          /* `landcover_wetland` llega SIN `fill-color` en el estilo base (solo
             define opacidad), así que conservaba el negro por defecto y se
             comía el suelo entero. Cualquier capa de suelo sin color propio se
             alinea al fondo en vez de dejarla en negro. */
          if (map.getPaintProperty(id, "fill-color") === undefined) {
            try {
              map.setPaintProperty(id, "fill-color", TINTA.fondo);
            } catch {
              /* si la capa no acepta fill-color, se deja como está */
            }
            return;
          }
          if (esAgua) map.setPaintProperty(id, "fill-color", TINTA.agua);
          else if (esResidencial) {
            map.setPaintProperty(id, "fill-color", TINTA.fondo);
            /* La opacidad base del estilo deja ver el fondo a medias y en
               zonas grandes se lee como una mancha: se sube a opaco para que
               el suelo urbano quede igual que el papel. */
            if (map.getPaintProperty(id, "fill-opacity") !== undefined) {
              map.setPaintProperty(id, "fill-opacity", 1);
            }
          } else if (esArena) {
            /* Gris arena apagado: se distingue del suelo (#1F242D) lo justo
               para leerse como playa, sin competir con el agua. */
            map.setPaintProperty(id, "fill-color", TINTA.arena);
            if (map.getPaintProperty(id, "fill-opacity") !== undefined) {
              map.setPaintProperty(id, "fill-opacity", 1);
            }
          } else if (esParque) map.setPaintProperty(id, "fill-color", TINTA.parque);
          else if (esEdificio) {
            map.setPaintProperty(id, "fill-color", TINTA.edificio);
            if (map.getPaintProperty(id, "fill-outline-color") !== undefined) {
              map.setPaintProperty(id, "fill-outline-color", TINTA.edificioBorde);
            }
          } else map.setPaintProperty(id, "fill-color", TINTA.fondo);
          return;
        }

        /* Las capas de línea son vías, bordes de agua o rejilla. */
        if (map.getPaintProperty(id, "line-color") === undefined) return;
        if (esAgua) {
          /* LÍNEA DE COSTA en turquesa pastel: es lo que dibuja el contorno de
             Cancún sobre la pizarra. Sin ella, el mar y el suelo se funden y
             la isla desaparece. Va opaca y con el trazo del estilo, que es
             fino: a media opacidad se perdía en las zonas de agua grandes. */
          map.setPaintProperty(id, "line-color", TINTA.costa);
          if (map.getPaintProperty(id, "line-opacity") !== undefined) {
            map.setPaintProperty(id, "line-opacity", 0.9);
          }
          return;
        }
        if (esViaPrincipal) {
          map.setPaintProperty(id, "line-color", TINTA.viaPrincipal);
        } else if (esVia) {
          map.setPaintProperty(id, "line-color", TINTA.viaSecundaria);
        } else {
          map.setPaintProperty(id, "line-color", TINTA.viaBorde);
        }
      };

      const pintarMapa = () => {
        const capas = map.getStyle()?.layers || [];
        /* Sin capas no hay nada que pintar y sí mucho que romper. */
        if (!capas.length) return;
        for (const capa of capas) {
          try {
            aplicarTinta(capa, capa.id);
          } catch {
            /* NADA puede escapar de aquí. MapLibre lanza objetos que no
               siempre son `Error`, y un throw se lleva por delante el resto
               del handler `load`: sin capas, sin marcador y sin ocultar el
               fallback. El mapa se quedaba en blanco ENTERO. Un color que no
               se pudo aplicar es un fallo cosmético; un handler roto es la
               pantalla vacía. */
          }
        }
      };

      const ensureRouteLayers = () => {
        if (!map || map.getSource("mt-route")) return;

        /* ---- El mapa también entra en la paleta -------------------------
           El estilo "liberty" de OpenFreeMap viene con papel casi blanco,
           agua azul eléctrico y parques verde menta: en un móvil de noche eso
           es una lámpara encendida. Aquí se repinta a PIZARRA OSCURA con el
           mar Caribe de fondo y el turquesa pastel como único acento frío.

           Se recorre POR ID de capa y se filtra por tipo, que es lo que
           sobrevive a cualquier estilo base. La tinta vive en `TINTA`. */
        map.addSource("mt-route", {
          type: "geojson",
          /* `lineMetrics` es obligatorio para `line-gradient`: sin él la capa
             no pinta nada y la ruta desaparecía. */
          lineMetrics: true,
          data: { type: "FeatureCollection", features: [] },
        });

        /* ---- Mar en DEGRADADO ------------------------------------------
           El estilo base ya trae las capas de agua; aquí se les da el
           degradado. En vez de pelearse con el polígono de la costa de
           OpenMapTiles (que obligaría a copiarlo entero), se pinta UNA capa
           `fill` propia por debajo de la ruta que cubre el área de servicio
           completa y se desvanece hacia arriba: `agua` abajo, `aguaAlta`
           arriba. Las capas de agua reales quedan encima con el tono
           profundo, así que el resultado se lee como mar Caribe con
           profundidad en el horizonte.

           `line-gradient` no sirve aquí (solo funciona en líneas); para
           relleno se usa `fill-color` con la opacidad justa para mezclarse. */
        /* ---- Mar en DEGRADADO ------------------------------------------
           El degradado #0E1C28 → #185868 NO se hace aquí. MapLibre no tiene
           gradientes de relleno sobre `fill`, y falsearlos con una capa
           geojson inventada encima del estilo base rompía el agua real de
           OpenMapTiles (la tapaba antes de que se pintara).

           El mar se resuelve en CSS, con una capa `mt-map__sea` sobre el
           canvas: un degradado vertical con `mix-blend-mode: multiply` que
           tiñe SOLO las zonas donde el mapa ya es agua oscura. Ver view.css.
           Aquí solo se deja el agua plana del estilo en el tono profundo. */

        /* Ruta en CIAN / TURQUESA PASTEL LUMINOSO. El casing es pizarra oscura
           (no blanco): sobre un mapa oscuro un contorno claro se ve como un
           tubo de neón, y lo que hace el casing es SEPARAR la ruta del suelo.
           El oscuro separa igual y deja que el cian sea el único que brilla. */
        map.addLayer({
          id: "mt-route-casing",
          type: "line",
          source: "mt-route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#0E161D",
            "line-width": 10,
            "line-opacity": 0.85,
            /* Desenfocado: no es una segunda línea, es la separación entre la
               ruta y el mapa. */
            "line-blur": 0.4,
          },
        });
        map.addLayer({
          id: "mt-route-line",
          type: "line",
          source: "mt-route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#44C8CD",
            "line-width": 5.5,
          },
        });
        /* Halo del primer tramo: cian más claro y difuso. Marca de dónde sale
           el viaje y da volumen sin aportar un segundo color. */
        map.addLayer({
          id: "mt-route-glow",
          type: "line",
          source: "mt-route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#8FE6EA",
            "line-width": 2,
            "line-opacity": 0.3,
            "line-blur": 1.6,
          },
        });
      };

      const initMap = async () => {
        try {
          const maplibregl = await loadMapLibre();
          if (destroyed) return;
          if (!window.maplibregl) {
            failMap("No se pudo cargar el motor del mapa.");
            return;
          }

          map = new maplibregl.Map({
            container: "mt-map-canvas",
            style: STYLE_URL,
            center: [CANCUN.lng, CANCUN.lat],
            zoom: 12.2,
            attributionControl: false,
            pitchWithRotate: false,
            dragRotate: false,
          });
          if (window.__MT_DEBUG__) window.__mtMap = map;

          let styleReady = false;
          map.on("load", () => {
            styleReady = true;
            map.resize();
            /* El repintado va APARTE y protegido: es cosmético. Si algo falla
               ahí, el mapa tiene que seguir vivo (capas, marcador, fallback
               oculto). Iba en línea y un `throw` dejaba la pantalla en blanco.
               El catch lleva `err` y lo reporta solo en debug: un fallo
               silencioso aquí se confunde con "no se llamó nunca". */
            try {
              pintarMapa();
            } catch (err) {
              if (window.__MT_DEBUG__) {
                console.error("[mt] pintarMapa falló:", err && err.message ? err.message : String(err));
              }
            }
            ensureRouteLayers();
            hideMapFallback();
            // Si la ubicación llegó antes que el mapa, pintamos el origen ahora
            clearMarkers("origin");
            setMarker("origin", origin, "Mi ubicación");
            marcarMapaPintado();
          });

          map.once("styledata", () => {
            if (!styleReady) {
              map.resize();
              try {
                pintarMapa();
              } catch {
                /* cosmético: nunca debe impedir que el mapa arranque */
              }
              ensureRouteLayers();
              hideMapFallback();
              marcarMapaPintado();
            }
          });

          /* El estilo "liberty" de OpenFreeMap pide iconos que su sprite no
             incluye (p. ej. "gate"): MapLibre avisa por consola y el mapa
             sigue funcionando. Se responde con una imagen vacía para que
             ese aviso no ensucie la consola ni se confunda con un fallo. */
          map.on("styleimagemissing", (event) => {
            const id = event.id;
            if (!id || map.hasImage(id)) return;
            map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
          });

          map.on("error", (event) => {
            if (!styleReady) {
              failMap("No se pudo cargar el mapa. Revisa tu conexión.");
            } else if (!map?.getSource("mt-route")) {
              ensureRouteLayers();
            }
            if (event?.error) console.warn("[mt-map]", event.error?.message || event.error);
          });

          /* El canvas nace con el tamaño que tenga el contenedor en ese
             instante. Si el shell aún no ha terminado de medir (fuente,
             barra del navegador, transición de entrada), queda corto o en
             cero. Un ResizeObserver lo mantiene sincronizado sin adivinar
             con temporizadores. */
          const contenedorMapa = map.getContainer();
          if (window.ResizeObserver && contenedorMapa) {
            const observar = () => map?.resize();
            resizeObserver = new ResizeObserver(observar);
            resizeObserver.observe(contenedorMapa);
          }
          setTimeout(() => map?.resize(), 260);
          setTimeout(() => map?.resize(), 900);
          setTimeout(() => {
            // Solo mostramos el aviso si de verdad no hay nada pintado:
            // con red lenta los tiles pueden seguir en camino.
            if (map && !styleReady && !map.isStyleLoaded()) {
              failMap("El mapa tardó demasiado. Revisa tu conexión.");
            }
          }, 20000);

        } catch (error) {
          failMap("No se pudo cargar el mapa. Revisa tu conexión.");
          console.warn("[mt-map]", error);
        }
      };

      /* ---------- Ubicación ---------- */
      /* Centra el mapa en el usuario. Sin trucos de offset: el panel de vidrio
         ya cubre la parte baja del mapa, así que basta con centrar el punto
         y dejar que el marcador quede visible en la franja superior. */
      const centerOnUser = (point, duration = 700) => {
        if (!map || !point) return;
        const target = { center: [point.lng, point.lat], zoom: 15.2, essential: true };
        if (duration > 0) map.flyTo({ ...target, duration });
        else map.jumpTo(target);
      };

      /* ---------- Poner el origen con el dedo ----------
       * El GPS no siempre sirve: en interiores, en un estacionamiento o en la
       * playa da un punto equivocado, y a veces el viaje se pide para otra
       * persona. Aquí el cliente arrastra el mapa y el pin del centro decide
       * la dirección: al soltar se resuelve el nombre y ese punto pasa a ser
       * el origen del viaje. */

      const barraEdicion = () => $("[data-editar-origen]");

      const formatearCoord = (p) =>
        `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;

      /* Pide la dirección del punto al soltar. Nada de pedirla en cada frame
         del arrastre: sería una consulta por píxel. Se espera a que el dedo
         se detenga. */
      const resolverDireccion = () => {
        if (!editandoOrigen || !map) return;
        const c = map.getCenter();
        const punto = { lat: c.lat, lng: c.lng };

        clearTimeout(reverseTimer);
        reverseController?.abort();
        reverseController = new AbortController();
        const miControl = reverseController;

        const etiqueta = barraEdicion()?.querySelector("[data-pin-etiqueta]");
        if (etiqueta) etiqueta.textContent = "Buscando la dirección…";

        reverseTimer = setTimeout(async () => {
          try {
            const lugar = await reverseGeocode(punto, tokenActual(), {
              signal: miControl.signal,
            });
            if (destroyed || !editandoOrigen) return;
            const texto = lugar ? nombreLugar(lugar) : formatearCoord(punto);
            const el = barraEdicion()?.querySelector("[data-pin-etiqueta]");
            if (el) el.textContent = texto;
            /* Se guarda el texto ya resuelto para que "Listo" no tenga que
               esperar otra consulta. */
            if (el) el.dataset.resuelto = texto;
          } catch (err) {
            if (err?.name === "AbortError") return;
            const el = barraEdicion()?.querySelector("[data-pin-etiqueta]");
            if (el) {
              el.textContent = formatearCoord(punto);
              el.dataset.resuelto = formatearCoord(punto);
            }
          }
        }, 420);
      };

      const abrirEditorOrigen = () => {
        if (!map) return;
        editandoOrigen = true;
        /* La clase va en `.mt-app`, no en `root`: `root` envuelve la vista
           entera (header y dock incluidos), así que apuntar ahí no activaba
           ninguna regla y la hoja seguía tapando el mapa. */
        appEl?.classList.add("mt-editando-origen");

        /* El pin visual está al 42% del alto, no al 50%. Para que ese pin
           apunte al punto real, el mapa se desplaza: se le dice a MapLibre
           que arriba sobra menos margen que abajo. Así `getCenter()` sigue
           siendo el punto que el usuario ve bajo la punta. */
        const alto = map.getContainer().clientHeight || 0;
        map.setPadding({ top: 0, bottom: Math.round(alto * 0.16), left: 0, right: 0 });

        /* El pin del GPS estorba mientras se elige el punto: se retira y se
           repone al cerrar. */
        clearMarkers("origin");

        /* Se centra en el origen actual para arrancar desde algo conocido. */
        map.easeTo({ center: [origin.lng, origin.lat], zoom: 16, duration: 420 });

        const barra = barraEdicion();
        if (barra) {
          const el = barra.querySelector("[data-pin-etiqueta]");
          if (el) {
            el.textContent = "Arrastra el mapa";
            delete el.dataset.resuelto;
          }
          barra.hidden = false;
        }
        const pin = $("[data-pin-centro]");
        if (pin) pin.hidden = false;
        /* `resize` es necesario: la hoja inferior se acaba de ocultar, así que
           la franja de mapa cambió de alto y MapLibre tiene que enterarse
           antes de calcular el centro. */
        map.resize();
        /* Al terminar de moverse, se resuelve la dirección. */
        map.on("moveend", resolverDireccion);
      };

      const cerrarEditorOrigen = ({ aplicar } = {}) => {
        if (!editandoOrigen) return;
        clearTimeout(reverseTimer);
        reverseController?.abort();
        map?.off("moveend", resolverDireccion);

        const barra = barraEdicion();
        const etiqueta = barra?.querySelector("[data-pin-etiqueta]");
        const texto = etiqueta?.dataset.resuelto || "";

        if (aplicar && map) {
          const c = map.getCenter();
          origin = { lat: c.lat, lng: c.lng };
          origenEtiqueta = texto || formatearCoord(origin);
          setMarker("origin", origin, origenEtiqueta);
          pintarResumen();
          /* Si ya había destino, la ruta cambia: se recalcula para que
             distancia, tiempo y precio no queden del viaje anterior. */
          if (destination) planTrip();
          else centerOnUser(origin, 420);
        } else {
          setMarker("origin", origin, origenEtiqueta || "Mi ubicación");
        }

        editandoOrigen = false;
        appEl?.classList.remove("mt-editando-origen");
        /* El padding se quita al salir: dejarlo desplazaría el centro en
           cualquier vuelo posterior del mapa. */
        map?.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
        if (barra) barra.hidden = true;
        const pin = $("[data-pin-centro]");
        if (pin) pin.hidden = true;
        map?.resize();
      };

      const detectLocation = () => {
        if (!navigator.geolocation) {
          setError("Tu navegador no permite geolocalización. Escribe tu destino igual.");
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { longitude: lng, latitude: lat } = pos.coords;
            origin = { lng, lat };
            clearMarkers("origin");
            setMarker("origin", origin, "Mi ubicación");
            // El panel de vidrio tapa la parte de abajo del mapa. En vez de
            // padding (que se desborda si el canvas es bajo), desplazamos el
            // centro con el offset real disponible.
            centerOnUser(origin);
            window.__MT_UBICADO__ = true;
            document.documentElement.dataset.mtUbicado = "1";
            window.dispatchEvent(new CustomEvent("mt:ubicado"));

            setError("");
            if (destination) planTrip();
          },
          (error) => {
            const denied = error?.code === 1;
            window.__MT_UBICADO__ = true;
            document.documentElement.dataset.mtUbicado = "1";
            window.dispatchEvent(new CustomEvent("mt:ubicado"));
            setError(
              denied
                ? "Bloqueaste la ubicación. Actívala en el candado de la barra de direcciones para usar tu punto de partida real."
                : "No pudimos leer tu ubicación. Usamos el centro de Cancún como origen."
            );
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
      };

      /* ---------- Ruta ---------- */
      const priceForDistance = (meters) => {
        const km = Math.max(0.5, meters / 1000);
        return `$${Math.round(20 + km * 12)}`;
      };

      /* Mismo cálculo pero en pesos, para guardar el precio del viaje.
         Se centraliza aquí para que la cifra mostrada y la guardada no
         puedan divergir si un día cambia la tarifa. */
      const precioDeRuta = (meters) => {
        const km = Math.max(0.5, meters / 1000);
        return Math.round(20 + km * 12);
      };

      const paintTrip = () => {
        if (!tripEl || !routeData) return;
        tripEl.hidden = false;
        const distanciaEl = $("[data-trip-distance]");
        const duracionEl = $("[data-trip-duration]");
        if (distanciaEl) distanciaEl.textContent = formatDistance(routeData.distance);
        if (duracionEl) duracionEl.textContent = formatDuration(routeData.duration);
        if (priceEl) priceEl.textContent = priceForDistance(routeData.distance);
        /* La tarifa sugerida manda sobre "Pon tu precio": al cambiar el
           destino, la oferta vuelve al sugerido de la ruta nueva. */
        sincronizarOferta(precioDeRuta(routeData.distance));
      };

      const planTrip = async () => {
        if (!destination) return false;
        /* Ya NO se exige token: `fetchRoute` cae a OSRM (OpenStreetMap, sin
           llave) cuando no hay clave de Mapbox. Antes, en un dispositivo nuevo
           sin token guardado, aquí se abortaba con "Agrega tu token" y el
           pasajero se quedaba sin línea en el mapa — solo veía los dos pines. */
        try {
          routeData = await fetchRoute(origin, destination.center, tokenActual());
          if (destroyed) return false;
          traza("[mapa]", "ruta calculada", {
            destino: destination.name,
            fuente: routeData.fuente || "?",
            metros: Math.round(routeData.distance || 0),
            segundos: Math.round(routeData.duration || 0),
            tarifa: precioDeRuta(routeData.distance),
          });
          drawRoute(routeData.geometry);
          /* Se espera al layout definitivo antes de encuadrar: si se hace con
             el alto anterior de la hoja, la ruta se escala para un hueco que
             ya no existe y queda medio tapada. */
          requestAnimationFrame(() => {
            if (!destroyed && routeData?.geometry) fitRoute(routeData.geometry);
          });
          paintTrip();
          setError("");
          return true;
        } catch (err) {
          traza("[mapa]", "ruta: ERROR", { destino: destination?.name || null, mensaje: err?.message || String(err) });
          if (err.message === "token") {
            setError("El token de Mapbox no es válido o expiró.");
          } else {
            setError("No pudimos trazar la ruta. Prueba con otra dirección.");
          }
          return false;
        }
      };

      /* ---------- Buscador ---------- */
      const renderResults = (places) => {
        if (!resultsEl) return;
        if (!places.length) {
          resultsEl.hidden = true;
          resultsEl.innerHTML = "";
          return;
        }
        resultsEl.innerHTML = places
          .map((place, index) => {
            const iconKey = categoryIcon(place);
            const iconBody = CATEGORY_ICONS[iconKey] || CATEGORY_ICONS.address;
            return `
            <li>
              <button type="button" class="mt-result" data-result="${index}">
                <span class="mt-result__icon mt-result__icon--${iconKey}" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    ${iconBody}
                  </svg>
                </span>
                <span class="mt-result__body">
                  <span class="mt-result__name"></span>
                  <span class="mt-result__address"></span>
                </span>
              </button>
            </li>`;
          })
          .join("");
        resultsEl.hidden = false;

        resultsEl.querySelectorAll("[data-result]").forEach((btn) => {
          const place = places[Number(btn.dataset.result)];
          const nameEl = btn.querySelector(".mt-result__name");
          const addrEl = btn.querySelector(".mt-result__address");
          /* El geocodificador a veces devuelve un nombre de una letra ("A")
             y la dirección real en `address`. En ese caso se intercambian:
             la dirección pasa arriba y el nombre corto deja de ocupar la
             línea principal, porque "A" no le dice nada a nadie. */
          const corto = String(place.name || "").trim().length <= 2;
          if (corto && place.address) {
            nameEl.textContent = place.address;
            addrEl.textContent = "";
            addrEl.hidden = true;
          } else {
            nameEl.textContent = place.name;
            addrEl.textContent = place.address || "";
            addrEl.hidden = !place.address;
          }
          btn.addEventListener("click", () => chooseDestination(place));
        });

        /* Auto-posicionamiento: al aparecer la lista, el buscador puede quedar
           recortado arriba si el sheet es más alto que el área visible.
           Se mantiene el campo de búsqueda a la vista junto con la lista. */
        reveal(resultsEl, { extra: 12 });
        sincronizarDifuminado();
      };

      /* ---------- Difuminado del borde -----------------------------------
         El iPhone no corta el contenido contra el borde inferior del panel:
         lo va disolviendo. Aquí se hace igual y de forma dinámica.

         `--mt-fade-bottom` crece cuando quedan filas por ver debajo (hay más
         lista de la que entra) y se encoge a casi nada cuando el último
         resultado ya está a la vista, para no comerle cuerpo a la lista.

         `--mt-fade-top` solo existe cuando el scroll dejó filas ocultas
         arriba: si se aplicara siempre, la primera fila nacería borrosa. */
      const sincronizarDifuminado = () => {
        if (!resultsEl || resultsEl.hidden) return;
        const sobraArriba = resultsEl.scrollTop > 2;
        const sobraAbajo =
          resultsEl.scrollHeight - resultsEl.scrollTop - resultsEl.clientHeight > 2;
        resultsEl.style.setProperty("--mt-fade-top", sobraArriba ? "26px" : "0px");
        resultsEl.style.setProperty("--mt-fade-bottom", sobraAbajo ? "52px" : "22px");
      };

      resultsEl?.addEventListener("scroll", sincronizarDifuminado, { passive: true });
      window.addEventListener("resize", sincronizarDifuminado, { passive: true });
      /* El alto del eje conector depende del ancho (breakpoints): al girar el
         teléfono o cambiar de tamaño hay que remedirlo o el punto viajero
         vuelve a quedarse corto. */
      window.addEventListener(
        "resize",
        () => { if (typeof sincronizaAltoDelEje === "function") sincronizaAltoDelEje(); },
        { passive: true }
      );

      const chooseDestination = (place) => {
        destination = place;
        traza("[mapa]", "destino elegido", {
          nombre: place.name,
          direccion: place.address || null,
        });
        clearMarkers("destination");
        setMarker("destination", place.center, nombreLugar(place), place);
        if (input) input.value = place.name && place.name.length > 2 ? place.name : (place.address || place.name || "");
        if (resultsEl) {
          resultsEl.hidden = true;
          resultsEl.innerHTML = "";
        }
        if (quickEl) quickEl.hidden = true;
        setError("");
        /* 1) Primero se cambia de paso: así la hoja ya tiene su alto FINAL y
              la franja de mapa es la definitiva.
           2) Se calcula la ruta y, cuando llega, `planTrip` encuadra con el
              layout correcto. Antes se encuadraba aquí mismo —con el alto del
              paso viejo— y la ruta se estiraba hasta debajo de la hoja, así
              que solo se veía un trozo.
           3) Si no hay ruta (sin token), se encuadran los dos puntos cuando el
              layout ya se aplicó, para no dejar el destino fuera de cuadro. */
        irA("vehiculo");
        pintarResumen();
        const conRuta = planTrip();
        requestAnimationFrame(() => {
          requestAnimationFrame(async () => {
            if (destroyed) return;
            const llego = await conRuta;
            if (destroyed) return;
            /* `planTrip` ya encuadró si hubo ruta; si no, encuadramos puntos. */
            if (!llego) encuadrarPuntos([origin, place.center]);
          });
        });
      };

      const runSearch = async (query) => {
        const text = String(query || "").trim();
        if (!text) {
          renderResults([]);
          return;
        }
        searchController?.abort();
        searchController = new AbortController();
        if (spinner) spinner.hidden = false;
        try {
          const places = await searchPlaces(text, tokenActual(), {
            near: origin,
            signal: searchController.signal,
          });
          if (destroyed) return;
          /* El geocodificador devuelve a veces la misma entrada dos veces
             (mismo punto y mismo texto). Se ve como una lista repetida y
             hace creer que hay más opciones de las que hay. */
          const vistos = new Set();
          const unicos = places.filter((pl) => {
            const clave = `${pl.name}|${pl.address}|${pl.center?.lat},${pl.center?.lng}`;
            if (vistos.has(clave)) return false;
            vistos.add(clave);
            return true;
          });
          traza("[mapa]", "búsqueda", {
            consulta: text,
            resultados: unicos.length,
            corregido: places.corrected || null,
          });
          unicos.corrected = places.corrected;
          renderResults(unicos);
          if (unicos.length) {
            /* Si el motor corrigió la escritura, se avisa sin interrumpir. */
            const fixed = unicos.corrected;
            setError(fixed ? `Mostrando resultados para “${fixed}”.` : "");
          } else {
            setError("Sin resultados. Prueba con otra palabra o una dirección.");
          }
        } catch (err) {
          if (err?.name === "AbortError") return;
          traza("[mapa]", "búsqueda: ERROR", { consulta: text, mensaje: err?.message || String(err) });
          if (err?.message === "token") {
            setError("El token de Mapbox no es válido o expiró.");
          } else {
            setError("No pudimos buscar. Revisa tu conexión.");
          }
        } finally {
          if (spinner) spinner.hidden = true;
        }
      };

      const onInput = () => {
        clearTimeout(searchTimer);
        const value = input.value;
        /* El título se retira mientras hay texto: libera alto y deja la
           lista subir hasta la barra, como el buscador del iPhone.
           El flag va en `.mt-app` porque es la raíz de los estilos de paso,
           no en `root` (que envuelve a toda la vista). */
        appEl?.classList.toggle("is-writing", Boolean(String(value).trim()));

        /* La espera se ajusta a lo que se está escribiendo. Con una o dos
           letras se responde casi de inmediato: el usuario apenas empieza y
           quiere ver algo ya. Con texto largo se espera un poco más, porque
           cada tecla nueva afina la consulta y no vale la pena pedir seis
           veces la misma lista. */
        const limpio = String(value).trim();
        const espera = limpio.length <= 2 ? 160 : 300;
        searchTimer = setTimeout(() => runSearch(value), espera);
      };

      /* ---------- Servicios / CTA ---------- */
      const onClick = (event) => {
        /* Avance explícito entre pasos: vehículo → precio → pago. */
        const aOferta = event.target.closest('[data-action="a-oferta"]');
        if (aOferta) {
          irA("oferta");
          return;
        }
        const aPago = event.target.closest('[data-action="a-pago"]');
        if (aPago) {
          irA("pago");
          return;
        }
        const reload = event.target.closest('[data-action="reload"]');
        if (reload) {
          // Limpia todo y recarga: garantiza la última versión sin caché vieja
          Promise.resolve()
            .then(() => window.caches?.keys?.())
            .then((keys) => Promise.all((keys || []).map((key) => caches.delete(key))))
            .catch(() => {})
            .then(() => location.reload());
          return;
        }
        const btn = event.target.closest(".mt-service");
        if (btn) {
          root.querySelectorAll(".mt-service").forEach((el) => {
            const active = el === btn;
            el.classList.toggle("is-active", active);
            el.setAttribute("aria-pressed", active ? "true" : "false");
          });
          servicioElegido = btn.dataset.service || "moto";
          pintarResumen();
          /* Elegir vehículo ya no salta al pago: el orden es
             destino → vehículo → precio → pago → confirmar.
             El salto ocurre en el botón "Continuar" de este panel. */
          return;
        }
        const quick = event.target.closest(".mt-quick__item");
        if (quick && input) {
          input.value = quick.textContent.trim();
          input.focus({ preventScroll: true });
          runSearch(input.value);
        }
      };

      /* ---------- Forma de pago ---------- */
      const setPayMethod = (method) => {
        if (method !== "efectivo" && method !== "tarjeta") return;
        payMethod = method;
        root.querySelectorAll("[data-pay-method]").forEach((btn) => {
          const active = btn.dataset.payMethod === method;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
        setError("");
        pintarResumen();
        /* Con el pago elegido queda todo definido: se muestra el resumen
           con la cuenta atrás de 5 s para confirmar o cancelar. */
        irA("confirmar");
        iniciarCuenta();
      };

      const onPayClick = (event) => {
        const option = event.target.closest("[data-pay-method]");
        if (option) {
          setPayMethod(option.dataset.payMethod);
          return true;
        }
        return false;
      };

      /* Estado del viaje y de la selección. Se declara todo aquí arriba
         porque los handlers se registran más abajo pero pueden dispararse
         (o leerse) antes de que el archivo termine de evaluarse. Declarar
         con `let` y usar antes de la línea de declaración lanza TDZ y
         rompe el montaje completo de la vista. */
      let servicioElegido = "moto";
      let viajeId = null;
      let viajeAsignado = false;
      let terminarEspera = () => {};
      /* Se declara junto al resto del estado porque `onCancel` la usa antes
         de que aparezca su definición más abajo. Un `let` sin inicializar
         en ese punto lanzaba "Cannot access before initialization" y roto
         el montaje completo de la vista. */
      let hacerCancelar = () => {};

      /* ---------- Cancelar ----------
         El cliente siempre puede salir: en la confirmación cancela el pedido
         antes de que exista, y mientras se busca cancela el viaje de verdad
         en la base para que el conductor lo deje de ver. */
      hacerCancelar = () => {
        const enEspera = paso === "buscando";
        if (enEspera && viajeId) {
          traza("[viaje]", "cancelado por el cliente", { viajeId });
          cancelarViaje(viajeId).then(({ error }) => {
            if (error) traza("[viaje]", "no se pudo cancelar", { error });
          });
          terminarEspera();
          viajeId = null;
          viajeAsignado = false;
        }
      };

      const onCancel = () => {
        hacerCancelar();
        /* Vuelve al paso del vehículo si ya había destino: cancelar el pedido
           no debería borrar lo que al cliente le costó elegir. */
        if (destination) {
          payMethod = null;
          root.querySelectorAll("[data-pay-method]").forEach((b) => {
            b.classList.remove("is-active");
            b.setAttribute("aria-pressed", "false");
          });
          if (cta) cta.classList.remove("is-loading", "is-done");
          if (ctaLabelEl) ctaLabelEl.textContent = "Pedir ahora";
          setError("");
          pintarResumen();
          irA("vehiculo");
        } else {
          reiniciar();
        }
      };

      /* Cancelar con viaje vivo pide un toque más: el primero pregunta, el
         segundo (en 4 s) cancela. Un viaje buscándose no se cae por un roce. */
      let cancelarTimer = null;
      const cancelarConConfirmacion = (btn) => {
        if (paso !== "buscando" || !viajeId) {
          onCancel();
          return;
        }
        if (btn.dataset.confirm === "1") {
          clearTimeout(cancelarTimer);
          btn.dataset.confirm = "";
          btn.classList.remove("is-confirming");
          btn.textContent = btn.dataset.label || "Cancelar viaje";
          onCancel();
          return;
        }
        btn.dataset.label = btn.textContent.trim();
        btn.dataset.confirm = "1";
        btn.classList.add("is-confirming");
        btn.textContent = "¿Seguro? Toca otra vez para cancelar";
        clearTimeout(cancelarTimer);
        cancelarTimer = setTimeout(() => {
          btn.dataset.confirm = "";
          btn.classList.remove("is-confirming");
          btn.textContent = btn.dataset.label || "Cancelar viaje";
        }, 4000);
      };

      /* ---------- Máquina de pasos ----------
         Cada paso es una tarjeta dentro de la misma hoja. Se oculta y se
         muestra en vez de navegar: el mapa nunca se recarga y se puede
         volver atrás sin perder lo elegido.

         Se declaran con `var` porque chooseDestination() —definido más
         arriba— ya llama a irA(): así se izan y no hay zona muerta. */
      var paso = "destino";
      var countdownTimer = null;

      const PASOS = ["destino", "vehiculo", "oferta", "pago", "confirmar", "buscando"];

      /* ---- Alto real del eje conector -----------------------------------
         El punto viajero del eje • — • tiene que nacer en la bolita de abajo y
         morir en la de arriba. Ese recorrido depende del alto de la columna,
         que cambia con el paso (22 px buscando, 26-28 px en vehículo) y con el
         breakpoint. En vez de duplicar esos números en el CSS, se mide aquí y
         se publica como --mt-track-alto; el keyframe `mt-travel` hace el resto
         con calc(). */
      const ejeConector = root.querySelector(".mt-route__track");
      var sincronizaAltoDelEje = () => {
        if (!ejeConector) return;
        const eje = ejeConector.getBoundingClientRect();
        if (eje.height <= 0) return;
        ejeConector.style.setProperty("--mt-track-alto", `${eje.height}px`);
        const centroEje = eje.top + eje.height / 2;
        const medio = (sel) => {
          const el = root.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (r.height <= 0) return null;
          return r.top + r.height / 2 - centroEje;
        };
        const desde = medio(".mt-route__dot--from");
        const hasta = medio(".mt-route__dot--to");
        if (desde !== null) ejeConector.style.setProperty("--mt-origen-y", `${desde}px`);
        if (hasta !== null) ejeConector.style.setProperty("--mt-destino-y", `${hasta}px`);
      };
      /* Primera medida tras el layout inicial (requestAnimationFrame, porque al
         montar la hoja todavía no tiene alto). */
      requestAnimationFrame(sincronizaAltoDelEje);
      if (ejeConector) new ResizeObserver(sincronizaAltoDelEje).observe(ejeConector);



      var irA = (nuevo) => {
        if (!PASOS.includes(nuevo)) return;

        /* Al salir de "confirmar" se frena la cuenta atrás, si no seguiría
           corriendo y cancelaría un viaje que ya no está en pantalla. */
        if (paso === "confirmar" && nuevo !== "confirmar") detenerCuenta();

        paso = nuevo;
        if (appEl) appEl.dataset.step = nuevo;
        stepPanels.forEach((p) => {
          p.hidden = p.dataset.stepPanel !== nuevo;
        });

        /* El alto del eje cambia con el paso: remedir YA, antes de que el
           punto viajero vuelva a arrancar, para que el recorrido termine justo
           en la bolita y no a medio riel. */
        sincronizaAltoDelEje();
        requestAnimationFrame(sincronizaAltoDelEje);

        /* La hoja cambia de alto en cada paso; se revela para que el título
           nuevo quede a la vista aunque se viniera desplazado. */
        reveal(root.querySelector(`[data-step-panel="${nuevo}"]`), { extra: 12 });

        /* Y el mapa se re-encuadra: al cambiar de paso la hoja crece o
           decrece, y la ruta tiene que seguir entera en el hueco que queda
           entre el header y la hoja. Sin esto, el encuadre se hacía con el
           alto del paso anterior y un extremo de la ruta quedaba tapado. */
        if (routeData?.geometry) {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (!destroyed && routeData?.geometry) fitRoute(routeData.geometry);
            })
          );
        } else if (destination?.center) {
          /* Sin ruta (falta el token) también hay que reencuadrar: al cambiar
             de paso la hoja se hace más baja y el destino, que estaba justo
             arriba de ella, se quedaba fuera del mapa. */
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (!destroyed) encuadrarPuntos([origin, destination.center]);
            })
          );
        }
      };

      /* ---------- Cuenta atrás de confirmación ----------
         15 s para decidir: tiempo de sobra para leer el resumen sin que se
         quede colgado. El anillo avanza de forma continua (cada 50 ms), no
         a saltos de un segundo: así se siente fluido y no "trabado". */
      const SEGUNDOS = 15;

      var detenerCuenta = () => {
        if (countdownTimer) clearInterval(countdownTimer);
        countdownTimer = null;
      };

      var iniciarCuenta = () => {
        detenerCuenta();
        const inicio = Date.now();

        const pintar = () => {
          const transcurrido = (Date.now() - inicio) / 1000;
          const restante = Math.max(0, SEGUNDOS - transcurrido);

          if (countNumEl) countNumEl.textContent = String(Math.ceil(restante));
          if (countBarEl) {
            countBarEl.style.strokeDasharray = "100";
            countBarEl.style.strokeDashoffset = String(
              Math.min(100, (transcurrido / SEGUNDOS) * 100)
            );
          }
          /* Los últimos 3 segundos se avisan con color: el número se vuelve
             ámbar y el anillo lo sigue. */
          if (countEl) countEl.classList.toggle("is-urgent", restante <= 3);
        };
        pintar();

        countdownTimer = setInterval(() => {
          if (Date.now() - inicio >= SEGUNDOS * 1000) {
            detenerCuenta();
            traza("[viaje]", "confirmación vencida", { paso });
            reiniciar();
            return;
          }
          pintar();
        }, 50);
      };

      /* Vuelve al primer paso dejando todo limpio. */
      var reiniciar = () => {
        detenerCuenta();
        hacerCancelar();
        countEl?.classList.remove("is-urgent");
        payMethod = null;
        root.querySelectorAll("[data-pay-method]").forEach((b) => {
          b.classList.remove("is-active");
          b.setAttribute("aria-pressed", "false");
        });
        if (input) input.value = "";
        if (resultsEl) resultsEl.hidden = true;
        destination = null;
        setError("");
        irA("destino");
      };

      /* ---------- Resumen antes de pedir ---------- */
      /* El geocodificador devuelve `name` corto ("A", "Palacio Municipal") y
         `address` con la calle y la ciudad. Mostrar solo el nombre dejaba la
         ruta con una letra suelta; aquí se prefiere el nombre y, si es muy
         corto para orientarse, se muestra la dirección, que es lo que el
         pasajero reconoce en la calle.

         Se declara con `var` porque chooseDestination() —definido más
         arriba— ya lo usa para el marcador y el buscador. */
      var nombreLugar = (place) => {
        if (!place) return "tu destino";
        const n = String(place.name || "").trim();
        const d = String(place.address || "").trim();
        if (!n) return d || "tu destino";
        /* Un nombre de 1-2 caracteres no dice nada: manda la dirección. */
        if (n.length <= 2 && d) return d;
        return n;
      };

      const pintarResumen = () => {
        const servicio = services.find((s) => s.id === servicioElegido) || services[0];
        const nombre = nombreLugar(destination);
        const pago = payMethod === "tarjeta" ? "Tarjeta" : "Efectivo";
        if (summaryEl) {
          /* El nombre ya puede ser la dirección entera (cuando el POI venía
             con un nombre de una letra). Se recorta a la primera parte para
             que el resumen no repita la misma cadena dos veces. */
          const corto = nombre.split(",")[0].trim();
          const paraResumen = corto.length >= 4 ? corto : nombre;
          summaryEl.textContent = `${servicio.name} a ${paraResumen} · pagas con ${pago.toLowerCase()}`;
        }
        if (routeDestEl) {
          /* ÍCONO DEL DESTINO: el mismo que el pin del mapa, resuelto con la
             misma función. Sin esto la fila mostraba siempre la palmera aunque
             el pin del mapa fuera un barco. El `data-ico` permite verificar en
             pruebas que mapa y tarjeta coinciden. */
          if (destIconEl) {
            const icono = iconoDe(destination);
            if (destIconEl.dataset.ico !== icono.id) {
              destIconEl.innerHTML = icono.svg;
              destIconEl.dataset.ico = icono.id;
            }
            destIconEl.setAttribute("aria-label", icono.label);
          }
          /* Dos líneas: el nombre arriba y la calle/zona abajo, sin repetir
             texto. Si el nombre es solo la dirección completa, se recorta a
             su primera parte (antes de la primera coma) para que destaque lo
             relevante y el resto quede como apoyo. */
          const completo = nombre;
          const corto = completo.split(",")[0].trim();
          const arriba = corto.length >= 6 && corto.length <= 34 ? corto : completo;
          routeDestEl.textContent = arriba;

          const detalle = arriba !== completo
            ? completo.slice(completo.indexOf(arriba) + arriba.length).replace(/^[,\s]+/, "")
            : "";
          let sub = routeDestEl.parentElement?.querySelector(".mt-route__sub");
          if (detalle) {
            if (!sub) {
              sub = document.createElement("span");
              sub.className = "mt-route__sub";
              routeDestEl.insertAdjacentElement("afterend", sub);
            }
            sub.textContent = detalle;
          } else if (sub) {
            sub.remove();
          }
        }
        /* El origen puede dejar de ser "Mi ubicación" cuando el cliente lo
           mueve a mano: sin esto la fila seguía diciendo "Mi ubicación" aunque
           el viaje saliera de otra dirección. */
        if (routeOriginEl) {
          routeOriginEl.textContent = origenEtiqueta || "Mi ubicación";
        }
      };

      /* ---------- Pon tu precio ----------
         Lógica: la tarifa sugerida la calcula la ruta (`precioDeRuta`).
         El usuario puede ofrecer MÁS para que lo recojan antes (lo que en
         la calle funciona de verdad), pero nunca por debajo del sugerido:
         por debajo la oferta no le conviene a nadie y el conductor la
         ignora, así que solo genera viajes que nadie toma.

         `ofertaPesos` manda sobre el precio guardado. Sin tocar nada,
         ofertaPesos === sugerido → se envía el viaje a tarifa normal. */

      const PASO_OFERTA = 5;
      let ofertaPesos = 0;     // 0 = todavía no se calculó (sin ruta)
      let sugeridoPesos = 0;

      const offerValueEl = $("[data-offer-value]");
      const offerRangeEl = $("[data-offer-range]");
      const offerSuggestedEl = $("[data-offer-suggested]");
      const offerStatusEl = $("[data-offer-status]");
      const offerDownEl = $("[data-offer-down]");
      const offerUpEl = $("[data-offer-up]");

      /* Traduce la oferta en una frase corta que se entienda de un vistazo. */
      function textoOferta() {
        if (!sugeridoPesos || !ofertaPesos) return "";
        const extra = ofertaPesos - sugeridoPesos;
        if (extra <= 0) return "";
        if (extra >= 30) return "Oferta alta: es lo primero que ven los conductores.";
        if (extra >= 15) return "Buena oferta: te van a aceptar rápido.";
        return "Ofreces un poco más que la tarifa sugerida.";
      }

      function pintarOferta() {
        if (!offerValueEl) return;
        offerValueEl.textContent = String(ofertaPesos || 0);

        const activa = sugeridoPesos > 0 && ofertaPesos > sugeridoPesos;
        offerEl?.classList.toggle("is-boosted", activa);

        if (offerDownEl) offerDownEl.disabled = !sugeridoPesos || ofertaPesos <= sugeridoPesos;
        if (offerUpEl) offerUpEl.disabled = ofertaPesos >= topeOferta();

        if (offerSuggestedEl) offerSuggestedEl.textContent = `$${sugeridoPesos || 0}`;

        if (offerRangeEl) {
          const min = sugeridoPesos || 20;
          const max = topeOferta();
          offerRangeEl.min = String(min);
          offerRangeEl.max = String(max);
          /* BUG IMPORTANTE: escribir `.value` mientras el pulgar está
             arrastrando reinicia el arrastre y el valor se queda clavado.
             Por eso el precio no se movía al deslizar (los +/chips sí
             funcionaban). Solo se sincroniza si el valor cambió de verdad. */
          const objetivo = String(Math.min(Math.max(ofertaPesos, min), max));
          if (offerRangeEl.value !== objetivo) offerRangeEl.value = objetivo;
          /* Relleno de la pista: se calcula aquí porque el CSS no puede
             saber en qué punto del rango va el valor. */
          const pct = max > min ? ((ofertaPesos - min) / (max - min)) * 100 : 0;
          offerRangeEl.style.setProperty("--mt-offer-fill", `${pct}%`);
        }

        /* Chips: el activo es el que coincide exactamente con el extra. */
        const extra = ofertaPesos - sugeridoPesos;
        offerEl?.querySelectorAll("[data-offer-chip]").forEach((chip) => {
          const k = chip.dataset.offerChip;
          const coincide = k === "sugerido" ? extra === 0 : Number(k) === extra;
          chip.setAttribute("aria-pressed", coincide ? "true" : "false");
        });

        if (offerStatusEl) {
          const txt = textoOferta();
          offerStatusEl.textContent = txt;
          offerStatusEl.classList.toggle("is-on", Boolean(txt));
        }

        /* El precio grande del botón de pedir sigue a la oferta: lo que el
           usuario ve es exactamente lo que se va a cobrar. */
        if (priceEl && ofertaPesos) priceEl.textContent = `$${ofertaPesos}`;
      }

      function topeOferta() {
        return Math.max((sugeridoPesos || 20) + 100, 100);
      }

      function fijarOferta(pesos, { anunciar = true } = {}) {
        if (!sugeridoPesos) return;
        const min = sugeridoPesos;
        const max = topeOferta();
        const limpio = Math.round(Math.min(Math.max(Number(pesos) || min, min), max));
        const antes = ofertaPesos;
        ofertaPesos = limpio;
        pintarOferta();
        if (anunciar && antes !== limpio) traza("[oferta]", "cambio", { pesos: limpio, extra: limpio - sugeridoPesos });
      }

      /* Se llama cuando la ruta cambia: el sugerido manda y la oferta se
         reinicia a la tarifa sugerida (nadie espera conservar un extra de
         la ruta anterior si cambió el destino). */
      function sincronizarOferta(pesosSugeridos) {
        if (!offerEl) return;
        sugeridoPesos = Math.max(0, Math.round(Number(pesosSugeridos) || 0));
        ofertaPesos = sugeridoPesos;
        pintarOferta();
      }

      /* Sin ruta calculada (sin token, sin red) el sugerido sería 0 y los
         controles quedarían muertos: el botón "+" no haría nada y se vería
         roto. Se arranca con la tarifa base de la moto para que el apartado
         siempre responda desde el primer toque. */
      sincronizarOferta(35);

      const onOfferClick = (event) => {
        const chip = event.target.closest?.("[data-offer-chip]");
        if (chip) {
          const k = chip.dataset.offerChip;
          fijarOferta(k === "sugerido" ? sugeridoPesos : sugeridoPesos + Number(k));
          return;
        }
        if (event.target.closest?.("[data-offer-up]")) {
          fijarOferta((ofertaPesos || sugeridoPesos) + PASO_OFERTA);
          return;
        }
        if (event.target.closest?.("[data-offer-down]")) {
          fijarOferta((ofertaPesos || sugeridoPesos) - PASO_OFERTA);
        }
      };

      const onOfferRange = (event) => {
        if (!offerRangeEl || event.target !== offerRangeEl) return;
        /* Sin anuncio: el rango dispara decenas de eventos por segundo. */
        fijarOferta(Number(offerRangeEl.value), { anunciar: false });
      };

      const onRequest = () => {
        if (!cta || cta.classList.contains("is-loading")) return;
        if (!destination) {
          setError("Elige primero a dónde quieres ir.");
          irA("destino");
          input?.focus();
          return;
        }
        /* OBLIGATORIO: sin forma de pago no se pide el mototaxi */
        if (!payMethod) {
          setError("Antes de pedir, elige cómo vas a pagar: efectivo o tarjeta.");
          irA("pago");
          return;
        }
        detenerCuenta();
        cta.classList.add("is-loading");
        if (ctaLabelEl) ctaLabelEl.textContent = "Buscando tu mototaxi…";
        irA("buscando");

        /* Primero se intenta pedir el viaje de verdad. Si el pedido no se
           pudo guardar, buscarConductorReal ya mostró el motivo y aquí NO
           se simula nada: era justo lo que hacía creer que el viaje había
           llegado al conductor cuando no se había guardado. */
        buscarConductorReal().then((encontrado) => {
          if (encontrado) return;
          if (destroyed) return;
          /* Solo se simula si Supabase no está configurado en absoluto. */
          if (!haySupabase()) simularAsignacion();
        });
      };

      /* ---------- Pedido real contra Supabase ---------- */

      let cerrarEscucha = null;
      let respaldoTimer = null;

      async function buscarConductorReal() {
        const { viaje, error } = await crearViaje({
          origen: {
            lat: origin.lat,
            lng: origin.lng,
            name: `${origenEtiqueta || "Mi ubicación"} (${origin.lat.toFixed(5)}, ${origin.lng.toFixed(5)})`,
          },
          /* destination guarda el lugar completo; crearViaje espera
             {lat,lng}, que aquí viven en .center (igual que fetchRoute). */
          destino: destination?.center
            ? {
                lat: destination.center.lat,
                lng: destination.center.lng,
                name: nombreLugar(destination),
              }
            : null,
          /* Se calcula con la distancia de la ruta, no leyendo el texto
             de la UI: ese elemento pasa a mostrar el estado del viaje.
             Si el usuario subió la oferta, se manda ESA cifra: es el
             precio que va a pagar y el que el conductor debe ver. */
          precio: ofertaPesos || (routeData?.distance ? precioDeRuta(routeData.distance) : 0),
          ofrecido: ofertaPesos || null,
          sugerido: routeData?.distance ? precioDeRuta(routeData.distance) : 0,
          notas: null,
        });

        if (!viaje) {
          /* Antes esto caía a la simulación en silencio, y el usuario veía
             "conductor en camino" creyendo que el pedido llegó al conductor
             cuando en realidad no se guardó nada. Ahora se avisa. */
          traza("[viaje]", "pedido rechazado en la UI", {
            error: error || null,
            motivo: error ? "error de red/base" : "sin sesión",
            origen: origin?.name || `lat ${origin?.lat}, lng ${origin?.lng}`,
            destino: destination?.name || null,
            precio: routeData?.distance ? precioDeRuta(routeData.distance) : 0,
            hayRuta: Boolean(routeData),
          });
          setError(
            error
              ? "No pudimos enviar tu viaje. Revisa tu conexión e inténtalo otra vez."
              : "Inicia sesión en Perfil y tu viaje le llega a un conductor real."
          );
          cta.classList.remove("is-loading");
          const labelCta = cta.querySelector("span");
          if (labelCta) labelCta.textContent = "Pedir mototaxi";
          return false;
        }

        viajeId = viaje.id;
        traza("[viaje]", "esperando conductor", {
          viajeId,
          codigo: viaje.codigo_abordaje,
        });

        const detener = () => {
          if (cerrarEscucha) cerrarEscucha();
          if (respaldoTimer) clearInterval(respaldoTimer);
          cerrarEscucha = null;
          respaldoTimer = null;
        };
        terminarEspera = detener;

        const aplicar = async (fila) => {
          if (!fila || !fila.estado) return;
          if (destroyed) return;

          traza("[viaje]", "estado recibido", {
            viajeId,
            estado: fila.estado,
            conductor: fila.conductor_id ? fila.conductor_id.slice(0, 8) + "…" : null,
          });

          /* 'solicitado' es el estado normal mientras se busca conductor:
             se sigue escuchando. Cualquier otro estado ya es progreso. */
          if (fila.estado === "solicitado") return;

          if (fila.estado === "cancelado") {
            traza("[viaje]", "cancelado", { viajeId });
            terminarEspera();
            cta.classList.remove("is-loading", "is-done");
            if (ctaLabelEl) ctaLabelEl.textContent = "Pedir ahora";
            setError("El viaje se canceló. Pide otro cuando quieras.");
            return;
          }

          if (!viajeAsignado) {
            viajeAsignado = true;
            cta.classList.remove("is-loading");
            cta.classList.add("is-done");
            terminarEspera(); // solo se deja de escuchar el alta

            /* Se sigue el viaje hasta completarse: el conductor avanza
               los estados y aquí se reflejan en tiempo real. */
            seguirViaje();
          }
        };

        /* Estado mostrado al cliente según el avance del conductor. */
        const TEXTOS = {
          aceptado: "¡Ya va por ti!",
          en_camino: "Va en camino",
          a_bordo: "¡Ya vas a bordo!",
          en_viaje: "En camino al destino",
          llegado: "¡Hemos llegado!",
          completado: "Viaje finalizado",
        };

        /* Título grande de la tarjeta: es lo primero que se lee y lo
           que debe dejar claro en qué momento va el viaje. */
        const TITULOS = {
          aceptado: "Tu mototaxi ya va por ti",
          en_camino: "Tu mototaxi va en camino",
          a_bordo: "¡Ya vas a bordo!",
          en_viaje: "En camino a tu destino",
          llegado: "¡Hemos llegado!",
          completado: "Viaje finalizado",
        };

        let ultimoEstado = null;

        /* Orden de los estados para la barra de etapas del pasajero.
           'solicitado' no entra: mientras se busca conductor la barra
           está oculta, porque todavía no hay viaje que mostrar. */
        const ORDEN_ETAPAS = ["aceptado", "en_camino", "a_bordo", "en_viaje", "llegado"];

        /**
         * Pinta la barra de 5 etapas y da un destello al cambiar.
         * Deja al pasajero saber en qué punto va sin leer nada.
         */
        function pintarEtapasPasajero(estado) {
          const track = $("[data-ride-track]");
          const panel = $("[data-step-panel='buscando']");
          const fill = $("[data-ride-fill]");
          if (!track) return;

          const idx = estado === "completado"
            ? ORDEN_ETAPAS.length
            : ORDEN_ETAPAS.indexOf(estado);
          if (idx === -1) {
            track.hidden = true;
            return;
          }
          track.hidden = false;

          track.querySelectorAll(".mt-track__step").forEach((el, i) => {
            el.classList.toggle("is-done", i < idx);
            el.classList.toggle("is-now", i === idx);
          });

          const pct = Math.min(100, (idx / (ORDEN_ETAPAS.length - 1)) * 100);
          if (fill) fill.style.width = `${pct}%`;

          /* Destello solo si de verdad cambió el estado: repetirlo en
             cada re-render haría parpadear la tarjeta sin motivo. */
          const riding = panel?.querySelector(".mt-riding");
          if (riding && !riding.classList.contains("is-flash")) {
            riding.classList.add("is-flash");
            setTimeout(() => riding.classList.remove("is-flash"), 1200);
          }
        }

        /**
         * Pinta el aviso de cancelación y deja la pantalla en un estado
         * cerrado (no "buscando" para siempre).
         *
         * `propio` = lo canceló el pasajero desde aquí; entonces no hace
         * falta explicarle nada, solo confirmar.
         */
        function avisarCancelacion(fila, propio) {
          const alertEl = $("[data-cancel-alert]");
          const titleEl = $("[data-cancel-title]");
          const textEl = $("[data-cancel-text]");
          const retryEl = $("[data-action=\"retry\"]");
          const cancelEl = $(".mt-ghost--danger");

          root.classList.remove("mt-is-simulating");
          root.classList.add("mt-is-cancelled");

          if (titleEl) {
            titleEl.textContent = propio ? "Cancelaste el viaje" : "Este viaje se canceló";
          }
          if (textEl) {
            const motivo = String(fila?.cancelado_motivo || "").trim();
            if (propio) {
              textEl.textContent = "Sin cargos. Cuando quieras pedimos otro.";
            } else if (motivo) {
              textEl.textContent = `Motivo: ${motivo}`;
            } else {
              textEl.textContent =
                "Tu conductor no pudo continuar. Pide otro y seguimos.";
            }
          }
          if (alertEl) alertEl.hidden = false;
          if (cancelEl) cancelEl.hidden = true;
          if (retryEl) retryEl.hidden = false;

          if (rideTitleEl) {
            rideTitleEl.textContent = propio ? "Viaje cancelado" : "Este viaje no se pudo hacer";
          }
          if (rideSubEl) {
            rideSubEl.textContent = propio
              ? "Sin cargos"
              : "Tu conductor lo liberó";
          }
          traza("[viaje]", "cancelación visible", {
            viajeId,
            propio,
            por: fila?.cancelado_por || null,
            motivo: fila?.cancelado_motivo || null,
          });
        }

        async function pintarEstado(fila) {
          if (destroyed || !fila?.estado) return;
          if (fila.estado === ultimoEstado) return;
          ultimoEstado = fila.estado;

          const texto = TEXTOS[fila.estado];
          if (texto && ctaLabelEl) ctaLabelEl.textContent = texto;

          /* Título grande: cambia con cada estado para que el momento
             se entienda incluso si no se lee el subtítulo. */
          const titulo = TITULOS[fila.estado];
          if (titulo && rideTitleEl) rideTitleEl.textContent = titulo;

          /* La barra de etapas: se entiende sin leer el subtítulo. */
          pintarEtapasPasajero(fila.estado);

          /* Cancelar deja de existir cuando el viaje ya no se puede
             cancelar: llegando, terminado o cancelado. */
          const cancelarBtn = root.querySelector(".mt-ghost--danger");
          if (cancelarBtn) {
            cancelarBtn.hidden = ["llegado", "completado", "cancelado"].includes(fila.estado);
          }

          /* Cancelado: puede haberlo cancelado el pasajero (aquí mismo) o
             el conductor desde su panel. Si el origen no fue este cliente,
             hay que decirlo: antes la pantalla se quedaba "buscando" para
             siempre y el pasajero esperaba un viaje que ya no existía. */
          if (fila.estado === "cancelado") {
            terminarEspera();
            cta.classList.remove("is-loading");
            const propio = fila.cancelado_por === "cliente";
            avisarCancelacion(fila, propio);
            return;
          }

          if (fila.estado === "completado") {
            terminarEspera();
            cta.classList.remove("is-loading");
            cta.classList.add("is-done");
            if (rideSubEl) rideSubEl.textContent = "¡Gracias por viajar con All Cancún!";
            if (priceEl) priceEl.textContent = "Viaje finalizado";
            return;
          }

          /* El nombre del conductor solo se pinta al asignarse. Se usa para
             dos cosas: el subtítulo de la pantalla ("Ana va por ti") y el
             texto del botón. Es lo primero que el pasajero quiere saber. */
          if (fila.conductor_id) {
            const { conductor } = await getConductorPublico(fila.conductor_id);
            const nombre = String(
              conductor?.nombre_completo || conductor?.apodo || ""
            ).trim().split(/\s+/)[0] || "Tu conductor";

            if (rideSubEl) {
              if (fila.estado === "aceptado") rideSubEl.textContent = `${nombre} va por ti`;
              else if (fila.estado === "en_camino") rideSubEl.textContent = `${nombre} va en camino a tu ubicación`;
              else if (fila.estado === "a_bordo") rideSubEl.textContent = `Vas con ${nombre}`;
              else if (fila.estado === "en_viaje") rideSubEl.textContent = `Vas con ${nombre}, rumbo a tu destino`;
              else if (fila.estado === "llegado") rideSubEl.textContent = `Baja con cuidado. ${nombre} cierra el viaje`;
            }

            if (priceEl) {
              if (fila.estado === "aceptado") priceEl.textContent = `Con ${nombre} en camino`;
              else if (fila.estado === "a_bordo") priceEl.textContent = `A bordo con ${nombre}`;
              else if (fila.estado === "en_viaje") priceEl.textContent = "Rumbo a tu destino";
              else if (fila.estado === "llegado") priceEl.textContent = "¡Hemos llegado!";
            }
          }
        }

        /* Escucha el viaje hasta el final, con respaldo por sondeo. */
        async function seguirViaje() {
          cerrarEscucha = await esperarConductor(viaje.id, pintarEstado);

          const { viaje: actual } = await leerViaje(viaje.id);
          if (actual) pintarEstado(actual);

          if (respaldoTimer) clearInterval(respaldoTimer);
          respaldoTimer = setInterval(async () => {
            const { viaje: ahora } = await leerViaje(viaje.id);
            if (ahora) pintarEstado(ahora);
            if (ahora?.estado === "completado" || ahora?.estado === "cancelado") {
              terminarEspera();
            }
          }, 4000);
        }

        /* Se deja el sondeo del alta activo hasta que haya conductor. */
        respaldoTimer = setInterval(async () => {
          if (viajeAsignado || destroyed) return;
          const { viaje: actual } = await leerViaje(viaje.id);
          if (actual && actual.estado !== "solicitado") aplicar(actual);
        }, 4000);

        return true;
      }

      /* ---------- Simulación (sin sesión) ---------- */

      function simularAsignacion() {
        /* Simulación: las motos circulan por calles reales a 1.5–4 km.
           Se van renovando solas; la más cercana viene hacia ti. */
        const near = { lat: origin.lat, lng: origin.lng };
        root.dataset.mtNear = JSON.stringify(near);
        clearRiders();
        root.classList.add("mt-is-simulating");

        /* Al pedir, se abre el plano: a 1.5–4 km las calles quedarían fuera
           de cuadro con el zoom de detalle, así que se aleja un poco. */
        if (map) {
          map.flyTo({ center: [near.lng, near.lat], zoom: 13.1, duration: 900, essential: true });
        }

        /* Arranque: se espera a que el estilo tenga calles cargadas */
        const boot = () => {
          if (destroyed) return;
          const net = buildRoadNetwork();
          if (!net || !net.segments.length) {
            riderSpawner = setTimeout(boot, 1200);
            return;
          }
          const iniciales = 3 + Math.floor(Math.random() * 2); // 3-4
          for (let i = 0; i < iniciales; i += 1) spawnOneRider(near);
          startRiderLoop();
          scheduleRiderSpawn(near);
          assignNearestRider(near).then((rider) => {
            if (destroyed) return;
            cta.classList.remove("is-loading");
            cta.classList.add("is-done");
            if (ctaLabelEl) ctaLabelEl.textContent = "¡Mototaxi asignado!";
            if (priceEl) {
              const km = (rider?.startDistance || 1500) / 1000;
              priceEl_text(km);
            }
          });
        };
        boot();
      }

      function priceEl_text(km) {
        if (priceEl) priceEl.textContent = `${Math.max(3, Math.round(km * 2.2) + 2)} min`;
      }

      /* ---------- Ubicación ----------
         El botón flotante de "centrar en mí" se quitó: estorbaba sobre el
         mapa y tapaba la esquina. La geolocalización ahora la pide el
         buscador al enfocarse (y el origen ya se detecta al montar). */
      let askedLocation = false;
      const onFocusSearch = () => {
        if (askedLocation) return;
        askedLocation = true;
        if (!navigator.permissions) return;
        navigator.permissions
          .query({ name: "geolocation" })
          .then((p) => {
            if (p.state === "prompt") detectLocation();
          })
          .catch(() => {});
      };

      /* ---------- Arranque ---------- */
      root.addEventListener("click", onClick);
      input?.addEventListener("input", onInput);
      input?.addEventListener("focus", onFocusSearch);
      cta?.addEventListener("click", onRequest);
      offerEl?.addEventListener("click", onOfferClick);
      offerRangeEl?.addEventListener("input", onOfferRange);

      /* Pago: tarjetas de un toque dentro de su propio contenedor. */
      $("[data-step-panel=\"pago\"]")?.addEventListener("click", onPayClick);

      /* Cancelar y cambiar destino se resuelven en la hoja completa, así
         funcionan tanto en la confirmación como mientras se busca. */
      root.querySelector("[data-sheet]")?.addEventListener("click", (event) => {
        const cancelBtn = event.target.closest('[data-action="cancel"]');
        if (cancelBtn) {
          cancelarConConfirmacion(cancelBtn);
          return;
        }
        /* Tras una cancelación, "Pedir otro viaje" rehace la solicitud con
           el mismo destino y la misma oferta. */
        if (event.target.closest('[data-action="retry"]')) {
          root.classList.remove("mt-is-cancelled");
          const alertEl = $("[data-cancel-alert]");
          if (alertEl) alertEl.hidden = true;
          const retryEl = $('[data-action="retry"]');
          if (retryEl) retryEl.hidden = true;
          const cancelEl = root.querySelector(".mt-ghost--danger");
          if (cancelEl) cancelEl.hidden = false;
          onRequest();
          return;
        }
        if (event.target.closest('[data-action="edit-dest"]')) {
          irA("destino");
          input?.focus();
          return;
        }

        /* Poner el origen con el dedo: el mapa se arrastra y el pin central
           decide. Es la salida cuando el GPS falla o el viaje es para otra
           persona. */
        if (event.target.closest('[data-action="edit-origin"]')) {
          abrirEditorOrigen();
          return;
        }
      });

      /* Los botones del editor de origen se escuchan en `root`, NO dentro del
         listener de `[data-sheet]`: la barra vive al lado del mapa y es
         HERMANA de la hoja, no parte de ella. Escuchándolos ahí, el click
         nunca llegaba y "Usar esta ubicación" no hacía nada. */
      root.addEventListener("click", (event) => {
        if (event.target.closest('[data-action="cancelar-origen"]')) {
          cerrarEditorOrigen({ aplicar: false });
          return;
        }
        if (event.target.closest('[data-action="aplicar-origen"]')) {
          cerrarEditorOrigen({ aplicar: true });
        }
      });

      root.addEventListener("keydown", (event) => {
        /* Escape cancela el pedido: la salida de emergencia siempre responde. */
        if (event.key === "Escape") {
          if (paso === "confirmar" || paso === "buscando") onCancel();
          else if (paso !== "destino") irA("destino");
        }

        /* Enter en el buscador: busca de inmediato, sin esperar el debounce.
           Si ya hay resultados, elige el primero — así "sm 22" + Enter resuelve. */
        if (event.key === "Enter" && event.target === input) {
          event.preventDefault();
          clearTimeout(searchTimer);
          const text = input.value.trim();
          if (!text) return;
          const first = resultsEl?.querySelector("[data-result]");
          if (first && !resultsEl.hidden) {
            first.click();
          } else {
            runSearch(text);
          }
        }
      });

      initMap();
      detectLocation();

      return () => {
        destroyed = true;
        clearTimeout(searchTimer);
        /* Se corta la escucha del viaje y el sondeo: si no, al salir de la
           vista seguirían vivos consultando Supabase en segundo plano. */
        if (cerrarEscucha) { cerrarEscucha(); cerrarEscucha = null; }
        if (respaldoTimer) { clearInterval(respaldoTimer); respaldoTimer = null; }
        searchController?.abort();
        root.removeEventListener("click", onClick);
        input?.removeEventListener("input", onInput);
        input?.removeEventListener("focus", onFocusSearch);
        cta?.removeEventListener("click", onRequest);
        offerEl?.removeEventListener("click", onOfferClick);
        offerRangeEl?.removeEventListener("input", onOfferRange);
        detenerCuenta();
        clearRiders();
        pantalla?.classList.remove("mt-fullbleed");
        resizeObserver?.disconnect();
        resizeObserver = null;
        markers.forEach((entry) => entry.marker.remove());
        markers = [];
        map?.remove();
        map = null;
      };
    };

    return { html, onMount };
  },
};
