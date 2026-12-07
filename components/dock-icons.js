/**
 * All Cancún — Iconos del dock
 * SVG nativos, 24x24, trazo 1.6px, `currentColor`. Cero dependencias.
 *
 * Regla de dibujo: trazo 1.6 (medio punto más fino que antes) y formas
 * abiertas, con una intención de "instrumento" en vez de pictograma. El
 * trazo fino es lo que hace que el icono se lea nítido dentro de una barra
 * de cristal: un trazo grueso se ve como una mancha sobre el desenfoque.
 */

const svg = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const dockIcons = {
  /* Inicio: casa con alero que sobresale y puerta hundida. El alero dibujado
     como trazo aparte (y no como un triángulo cerrado) le da la sensación de
     techo real, con vuelo a los lados. */
  home: svg(`
    <path d="M3.4 11.2 12 4.1l8.6 7.1"/>
    <path d="M5.9 9.6v9.9a.9.9 0 0 0 .9.9h10.4a.9.9 0 0 0 .9-.9V9.6"/>
    <path d="M9.8 20.4v-4.7a.9.9 0 0 1 .9-.9h2.6a.9.9 0 0 1 .9.9v4.7"/>
  `),

  /* Carrito: bolsa de asa alta con base redondeada. Antes era un carrito de
     supermercado con ruedas, que a 21px se convertía en cuatro puntos
     borrosos. Las dos líneas verticales se quitaron porque a este tamaño el
     asa alta las volvía un bote de basura: se queda solo la boca y el asa. */
  cart: svg(`
    <path d="M6.2 8.4h11.6l-.9 10.1a2 2 0 0 1-2 1.8H9.1a2 2 0 0 1-2-1.8L6.2 8.4Z"/>
    <path d="M9.1 10.4V7.3a2.9 2.9 0 0 1 5.8 0v3.1"/>
  `),

  /* En curso: tres ondas concéntricas que salen de un punto. Es el mismo
     lenguaje del sonar del mapa, así el icono y el pin del pasajero
     pertenecen a la misma familia visual. Antes tenía cuatro arcos
     simétricos que se cerraban en un rombo y se leía como un altavoz. */
  live: svg(`
    <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none"/>
    <path d="M8.6 8.6a4.8 4.8 0 0 0 0 6.8"/>
    <path d="M15.4 15.4a4.8 4.8 0 0 0 0-6.8"/>
    <path d="M5.9 5.9a8.6 8.6 0 0 0 0 12.2"/>
    <path d="M18.1 18.1a8.6 8.6 0 0 0 0-12.2"/>
  `),

  /* Perfil: busto con hombros en curva amplia, sin cortar en seco. La cabeza
     es un círculo perfecto y el cuerpo entra por debajo con un solo arco, que
     es como se dibuja un retrato en miniatura. */
  profile: svg(`
    <circle cx="12" cy="8" r="3.5"/>
    <path d="M4.7 20.3c.5-3.9 3.5-6.4 7.3-6.4s6.8 2.5 7.3 6.4"/>
  `),

  /* Asistente: bombillo que se enciende. Es el símbolo universal de "se me
     ocurrió algo" — funciona para cualquier edad y cultura — y la chispa que
     sale de él siembra curiosidad sin resultar infantil. Capas separadas para
     animar el filamento (ico-idea__fil) y el destello (ico-idea__spark). */
  spark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"
        class="ico-idea">
    <g class="ico-idea__body">
      <path class="ico-idea__glass" d="M12 2.9a6.6 6.6 0 0 0-4 11.9c.7.6 1.1 1.5 1.1 2.4v.4h5.8v-.4c0-.9.4-1.8 1.1-2.4A6.6 6.6 0 0 0 12 2.9Z"/>
      <path class="ico-idea__fil" d="M12 7.2l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9Z"/>
      <path d="M9.4 19.9h5.2"/>
      <path d="M10.3 21.7h3.4"/>
      <path class="ico-idea__spark" d="M20.6 2.4l.55 1.5 1.5.55-1.5.55-.55 1.5-.55-1.5-1.5-.55 1.5-.55Z"/>
    </g>
  </svg>`,
};

