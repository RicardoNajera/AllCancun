/**
 * All Cancún — Componente Dock
 * Barra inferior translúcida + esfera flotante de IA.
 * Sin dependencias externas: SVG nativos, animación 100% CSS.
 *
 * Navegación: cada pestaña tiene un `route` que el router resuelve
 * (features/tabs.js). El dock NO decide qué se muestra: solo avisa
 * del destino y refleja la pestaña activa que le indique la app.
 */

import { dockIcons } from "./dock-icons.js";

const TABS = [
  { id: "inicio", label: "Inicio", icon: "home", route: "inicio" },
  { id: "carrito", label: "Carrito", icon: "cart", route: "carrito" },
  { id: "en-curso", label: "En curso", icon: "live", route: "en-curso" },
  { id: "perfil", label: "Perfil", icon: "profile", route: "perfil" },
];

const state = { active: "inicio", cart: 0, live: 0 };

const NAV_KEY = "all-cancun:dock";
const listeners = new Set();

function persist() {
  try {
    sessionStorage.setItem(NAV_KEY, JSON.stringify({ cart: state.cart, live: state.live }));
  } catch {
    /* Sin almacenamiento el dock sigue funcionando */
  }
}

function restore() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(NAV_KEY) || "null");
    if (!raw) return;
    if (Number.isInteger(raw.cart)) state.cart = Math.max(0, raw.cart);
    if (Number.isInteger(raw.live)) state.live = Math.max(0, raw.live);
  } catch {
    /* Datos corruptos: se ignoran */
  }
}

function tab(item) {
  const badge =
    item.id === "en-curso"
      ? `<span class="dock__badge" data-dock-badge hidden></span>`
      : "";
  return `
    <button type="button" class="dock__tab" data-dock-tab="${item.id}"
            data-route="${item.route}"
            aria-label="${item.label}" aria-selected="false" role="tab">
      <span class="dock__icon">
        ${dockIcons[item.icon]}
        ${badge}
      </span>
      <span class="dock__label">${item.label}</span>
    </button>`;
}

// Asistente: botón del centro, dentro de la barra.
function aiButton() {
  return `
    <button type="button" class="dock__ai" id="dock-ai" data-dock-ai
      aria-label="Abrir el asistente All Cancún">
      <span class="dock__ai-disc" aria-hidden="true">
        <span class="dock__ai-halo"></span>
        <span class="dock__ai-ring"></span>
        <span class="dock__ai-core">${dockIcons.spark}</span>
      </span>
      <span class="dock__ai-label" aria-hidden="true">Asistente</span>
    </button>`;
}

export function renderDock(mount) {
  restore();

  mount.innerHTML = `
    <div class="dock" id="app-dock">
      <div class="dock__grabber" aria-hidden="true"></div>
      <nav class="dock__bar" role="tablist" aria-label="Navegación principal">
        <span class="dock__glider" aria-hidden="true"></span>
        ${TABS.slice(0, 2).map(tab).join("")}
        ${aiButton()}
        ${TABS.slice(2).map(tab).join("")}
      </nav>
    </div>
  `;

  const root = mount.querySelector("#app-dock");
  if (!root) return () => {};

  bindTabs(root);
  bindAi(root);
  bindDynamicBar(root);
  sync(root);

  return () => {
    unbindDynamicBar();
    listeners.clear();
    root.remove();
  };
}

/* ---- Interacción ---- */

function bindTabs(root) {
  root.querySelectorAll("[data-dock-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      // Volver a tocar la pestaña activa lleva al inicio
      const id = button.dataset.dockTab;
      const route = id === state.active ? "inicio" : button.dataset.route;
      emit("navigate", { tab: id, route });
    });
  });
}

function bindAi(root) {
  const button = root.querySelector("#dock-ai");
  if (!button) return;

  // Un solo listener: el elemento existe desde el montaje y no se recrea
  button.addEventListener("click", () => emit("ai", { active: state.active }));

  // Pulso de atención cuando hay actividad en curso
  button.dataset.alert = state.live > 0 ? "true" : "false";
}

/* ---- Barra desplegable ---- */

/* Se oculta al bajar (leer contenido), reaparece al subir o al detenerse.
   El scroll se escucha pasivo: cero costo en el hilo principal. */
const SCROLL_HIDE = 18;   // px de bajada antes de esconderse
const SCROLL_SHOW = 6;    // px de subida antes de mostrarse
const IDLE_SHOW = 700;    // ms quieto arriba -> reaparece

let lastY = 0;
let idleTimer = 0;
let cleanupBar = () => {};

function bindDynamicBar(root) {
  const bar = root.querySelector(".dock__bar");
  if (!bar) return;

  // El scroller se resuelve en cada evento: al montar la pantalla todavía no
  // tiene contenido y `main.screen` aún no desborda.
  const getScroller = () => findScroller();

  const onScroll = (ev) => {
    const el = ev.currentTarget;
    const isDoc = el === document || el === window;
    const y = isDoc ? window.scrollY || 0 : el.scrollTop;
    const delta = y - lastY;

    if (y <= 8) {
      // Cerca del inicio siempre visible y completa
      bar.dataset.hidden = "false";
      bar.dataset.compact = "false";
    } else if (delta > SCROLL_HIDE) {
      bar.dataset.hidden = "true";
      bar.dataset.compact = "false";
    } else if (delta < -SCROLL_SHOW) {
      bar.dataset.hidden = "false";
      bar.dataset.compact = "false";
    }

    // Quieto en mitad de la página: la barra vuelve sola
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const sc = getScroller();
      if ((sc ? sc.scrollTop : window.scrollY || 0) <= 8) return;
      bar.dataset.hidden = "false";
    }, IDLE_SHOW);

    lastY = y;
  };

  // El cinturón inferior y la propia barra la devuelven al instante
  const forceShow = () => {
    bar.dataset.hidden = "false";
    bar.dataset.compact = "false";
  };

  const grabber = root.querySelector(".dock__grabber");
  grabber?.addEventListener("pointerenter", forceShow);
  grabber?.addEventListener("click", forceShow);
  bar.addEventListener("pointerenter", forceShow);
  bar.addEventListener("touchstart", forceShow, { passive: true });

  // Se escucha en el documento y en cualquier contenedor con overflow: el
  // scroller real puede no existir al montar (la pantalla aún está vacía), así
  // que se resuelve en caliente y se engancha en cuanto aparece.
  const watched = new WeakSet();
  const targets = [];

  function watch(el) {
    if (!el || watched.has(el)) return;
    watched.add(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    targets.push(el);
  }

  watch(document);
  watch(window);
  watch(getScroller());

  // Reintenta tras el primer render real de la pantalla
  const scanTimer = setInterval(() => {
    const sc = getScroller();
    if (sc) {
      watch(sc);
      lastY = sc.scrollTop;
      clearInterval(scanTimer);
    }
  }, 300);

  // La píldora se recoloca si cambia el ancho (rotación, teclado, resize)
  const onResize = () => placeGlider(root);
  window.addEventListener("resize", onResize, { passive: true });

  // Superficie: el material del dock necesita saber si detrás hay claro u
  // oscuro para elegir la tinta. Se observa qué elemento cubre el centro de la
  // barra: si es un sheet o una vista de mapa, la tinta se invierte.
  const surfaceObserver = new MutationObserver(syncSurface);
  surfaceObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "data-view", "hidden", "aria-hidden", "open"],
  });
  syncSurface();

  cleanupBar = () => {
    targets.forEach((t) => t.removeEventListener("scroll", onScroll));
    window.removeEventListener("resize", onResize);
    clearInterval(scanTimer);
    clearTimeout(idleTimer);
    surfaceObserver.disconnect();
  };

  // Estado inicial: visible, completa y con la píldora en su pestaña
  bar.dataset.hidden = "false";
  bar.dataset.compact = "false";
  placeGlider(root);
}

function unbindDynamicBar() {
  cleanupBar();
}

/* Decide si la tinta del dock debe ser clara u oscura según lo que queda
   detrás de la barra. No se adivina por clase del contenedor (frágil): se
   pregunta al documento qué elemento está en el centro de la barra y se usa su
   color de fondo. Es la misma idea que la vibrancy de iOS, que deriva la tinta
   del material que tiene detrás. */
function syncSurface() {
  const bar = document.querySelector(".dock__bar");
  if (!bar) return;
  const r = bar.getBoundingClientRect();
  if (!r.width) return;

  // Una vista puede declarar su material cuando el dock queda sobre un vidrio
  // ya desenfocado. Ese caso no se puede adivinar desde aquí: `elementsFromPoint`
  // sigue devolviendo el sheet aunque su máscara CSS ya lo haya recortado en
  // esta franja (las máscaras afectan al pintado, no al hit-testing). Por eso
  // la vista lo declara explícitamente con `data-dock-material` en su
  // contenedor, y el dock obedece sin heurísticas.
  const declared = document.querySelector("[data-dock-material]");
  if (declared) {
    const value = declared.getAttribute("data-dock-material");
    if (value === "sheet" || value === "dark" || value === "light") {
      bar.dataset.surface = value;
      return;
    }
  }

  // Se sondea POR ENCIMA de la barra, no dentro: el centro de la barra devuelve
  // sus propios iconos (transparentes) y el fallback de "6px arriba" seguía
  // cayendo en la barra de 58px. Hay que salir del rectángulo completo.
  const gap = 14;
  const probes = [
    [Math.round(r.left + r.width * 0.5), Math.round(r.top - gap)],
    [Math.round(r.left + r.width * 0.25), Math.round(r.top - gap)],
    [Math.round(r.left + r.width * 0.75), Math.round(r.top - gap)],
  ];

  let lum = null;
  for (const [px, py] of probes) {
    // Se recorren TODAS las capas bajo el punto, no solo la superior: la de
    // arriba puede ser una foto sin color de fondo.
    const layers = document.elementsFromPoint(px, py);
    for (const el of layers) {
      if (el.closest(".dock")) continue;
      const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
      if (!m) continue;
      const [rr, gg, bb, aa = "1"] = m[1].split(",").map((v) => parseFloat(v));
      if (parseFloat(aa) > 0.4) {
        // Luminancia relativa (sRGB aproximada): basta para claro/oscuro.
        lum = (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255;
        break;
      }
    }
    if (lum !== null) break;
  }

  bar.dataset.surface = lum === null || lum < 0.5 ? "dark" : "light";
}

/* Busca el contenedor real que scrollea (la app usa <main class="screen"> con
   overflow propio; el body no se desplaza). */
function findScroller() {
  const candidates = document.querySelectorAll(
    "main.screen, main, .app, .app__main, .screen, #app-main"
  );
  for (const el of candidates) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 4) {
      return el;
    }
  }
  return null;
}

/* Posiciona la píldora bajo la pestaña activa; en el asistente se apaga.

   OJO: no vale contar `[data-dock-tab]` en orden y usar ese índice como
   columna. El asistente es un <button> hermano intercalado justo en el centro
   (el orden real es Inicio · Carrito · ASISTENTE · En curso · Perfil), así que
   al buscar la 4ª pestaña el índice salía 3 y la píldora se quedaba una
   columna a la izquierda. Hay que mirar el ORDEN REAL de los hijos de la barra
   y tomar la columna del que está seleccionado. */
function placeGlider(root) {
  const bar = root.querySelector(".dock__bar");
  const glider = root.querySelector(".dock__glider");
  if (!bar || !glider) return;

  const cells = [...bar.children].filter(
    (el) => el.dataset.dockTab || el.hasAttribute("data-dock-ai")
  );
  const index = cells.findIndex(
    (el) => el.dataset.dockTab && el.dataset.active === "true"
  );

  if (index < 0) {
    bar.dataset.glider = "off";
    return;
  }

  bar.dataset.glider = "on";
  /* El ancho útil es el del CONTENIDO (sin padding), no `clientWidth`: al
     entrar en modo compacto la barra cambia de alto y de padding y
     `clientWidth` arrastra esa diferencia, lo que dejaba la píldora desfasada
     medio paso. `getBoundingClientRect` mide el borde real y el padding se
     descuenta explícitamente. Estos números viven también en dock.css. */
  const PAD = 8;
  const box = bar.getBoundingClientRect();
  const cell = (box.width - PAD * 2) / cells.length;
  glider.style.transform = `translate3d(${PAD + index * cell}px, 0, 0)`;
}

/* ---- Render sincronizado ---- */

function sync(root) {
  root.querySelectorAll("[data-dock-tab]").forEach((button) => {
    const on = state.active === button.dataset.dockTab;
    button.setAttribute("aria-selected", on ? "true" : "false");
    button.dataset.active = on ? "true" : "false";
  });

  const liveTab = root.querySelector('[data-dock-tab="en-curso"]');
  const badge = liveTab?.querySelector("[data-dock-badge]");
  if (badge) {
    const count = state.live;
    badge.hidden = count <= 0;
    badge.textContent = count > 9 ? "9+" : String(count);
  }

  const ai = root.querySelector("#dock-ai");
  if (ai) ai.dataset.alert = state.live > 0 ? "true" : "false";

  placeGlider(root);
}

/* ---- API pública ---- */

function emit(name, detail) {
  document.dispatchEvent(new CustomEvent(`dock:${name}`, { detail }));
  listeners.forEach((fn) => fn(name, detail));
}

function refresh() {
  const root = document.querySelector("#app-dock");
  if (root) sync(root);
}

export const dock = {
  /* Cambia la pestaña activa (la app la fija tras navegar) */
  setActive(id) {
    state.active = id || "inicio";
    persist();
    refresh();
  },

  /* Carrito */
  setCart(count) {
    state.cart = Math.max(0, Number(count) || 0);
    persist();
    refresh();
  },

  /* Actividad en curso (viajes / pedidos activos) */
  setLive(count) {
    state.live = Math.max(0, Number(count) || 0);
    persist();
    refresh();
  },

  getState: () => ({ ...state }),

  /* Suscripción: devuelve la función para darse de baja */
  on(handler) {
    listeners.add(handler);
    return () => listeners.delete(handler);
  },
};
