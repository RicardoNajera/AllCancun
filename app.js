/**
 * All Cancún — Entry point
 * Orquesta el montaje de componentes, la navegación y el Service Worker.
 *
 * Regla de oro: TODA navegación pasa por `nav` (features/router.js).
 * Nadie más escribe la URL ni sincroniza el dock.
 */

import { renderHeader, setHeaderBack } from "./components/header.js";
import { renderCategoryGrid } from "./components/category-grid.js";
import { renderDock, dock } from "./components/dock.js";
import { createNavigator, resolve } from "./features/router.js";
import { categories } from "./data/categories.js";
import { primeInstall } from "./features/shared/install.js";
import { capturarErrores, instalarDiagnostico, traza } from "./features/shared/forense.js";
import { iniciarTemaVivo } from "./components/tema-vivo.js?v=198";
import { activarPantallaCompleta } from "./features/shared/pantalla.js?v=198";

/* Las trazas se instalan antes que nada: así también quedan registrados
   los errores de arranque, que son los más difíciles de reproducir. */
capturarErrores();
instalarDiagnostico();
iniciarTemaVivo();
activarPantallaCompleta();

/* El navegador emite beforeinstallprompt una sola vez y muy temprano:
   hay que escuchar antes de que se monte el header o se pierde. */
primeInstall();

const $ = (selector, scope = document) => scope.querySelector(selector);

let nav = null;

/* Home: el grid de categorías dentro del mismo `#app-screen` */
function renderHome(screen) {
  renderCategoryGrid(screen);
  screen.scrollTop = 0;
}

/* Pestaña del dock que corresponde a un destino */
function tabFor(route) {
  if (!route) return "inicio";
  // Una ficha ("comercios/hilo-y-trapillo") no resalta pestaña, igual
  // que una categoría.
  const base = String(route).split("/")[0];
  if (["inicio", "carrito", "en-curso", "perfil", "asistente"].includes(base)) return base;
  return null; // una categoría no resalta ninguna pestaña
}

/* Vistas que se abren a pantalla completa: sin header ni dock.
   El asistente tiene su propia cabecera y su propio composer. */
const IMMERSIVE = new Set(["asistente"]);

function setImmersive(on) {
  document.body.classList.toggle("is-immersive", on);
}

function mountApp() {
  const headerMount = $("#app-header-slot");
  const screen = $("#app-screen");
  const dockMount = $("#app-dock-slot");

  if (!headerMount || !screen) return;

  renderHeader(headerMount);
  if (dockMount) renderDock(dockMount);

  nav = createNavigator(screen, {
    onHome: () => renderHome(screen),
    onChange: (route) => {
      const tabId = tabFor(route);
      // En una categoría el dock no marca pestaña activa: evita la
      // sensación de "estar en un lugar que no se entiende".
      dock.setActive(tabId);
      // El asistente ocupa toda la pantalla: adiós header y barra inferior.
      setImmersive(IMMERSIVE.has(route));

      /* El botón "regresar" de la barra aparece en todas las vistas para que
         el cliente siempre tenga salida sin importar cuánto haya bajado.
         Solo se oculta en el inicio (no hay a dónde volver) y en el
         asistente (ocupa toda la pantalla con su propia cabecera). */
      const partes = String(route || "").split("/");
      const base = partes[0];
      const enFicha = base === "comercios" && Boolean(partes[1]);
      const conBoton = Boolean(base) && !IMMERSIVE.has(base);
      setHeaderBack(conBoton, () =>
        enFicha ? nav.go("comercios") : nav.go("inicio")
      );
    },
  });

  // Punto único de entrada desde el home
  screen.addEventListener("category:select", (event) => {
    const id = event.detail?.id;
    if (id && resolve(id)) nav.go(id);
  });

  // Único punto de entrada desde el dock
  document.addEventListener("dock:navigate", (event) => {
    const route = event.detail?.route;
    if (route) nav.go(route);
  });

  // El botón del asistente del dock abre la vista inmersiva
  document.addEventListener("dock:ai", () => nav.go("asistente"));

  // Botón "atrás" del navegador / gesto del sistema
  window.addEventListener("popstate", () => {
    const route = location.hash.replace("#", "");
    nav.go(route || "inicio", { history: false });
  });

  window.addEventListener("keydown", (event) => {
    // En el asistente, Escape lo maneja su propia vista: primero corta el
    // dictado y solo después cierra. Aquí se ignora para no robarle el gesto.
    if (event.key === "Escape" && !document.body.classList.contains("is-immersive")) {
      nav.go("inicio");
    }
  });

  // Arranque: si la URL trae una ruta válida, se abre directo
  const initial = location.hash.replace("#", "");
  nav.go(resolve(initial) ? initial : "inicio", { history: false, replace: true });
}

/* Service Worker (PWA) */
function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  // En local (dev-server) el SW solo estorba: sirve archivos viejos cacheados.
  // Se desregistra y se vacía todo para ver siempre la última versión.
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (isLocal) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => reg.unregister());
    });
    if (window.caches?.keys) {
      caches.keys().then((keys) => keys.forEach((key) => caches.delete(key)));
    }
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker
      /* `updateViaCache: "none"` es la pieza que hace que un arreglo llegue
         de verdad: sin esto el navegador puede servir `sw.js` desde su caché
         HTTP durante horas, así que el SW viejo sigue mandando aunque haya
         una versión nueva publicada. El usuario se queda con la app rota y
         ninguna recarga lo arregla. */
      .register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // Busca una versión nueva del SW en cada apertura
        reg.update().catch(() => {});

        /* Si al abrir la app ya hay un SW nuevo esperando, se activa: el
           usuario no debería tener que borrar datos del sitio para ver un
           arreglo publicado. */
        if (reg.waiting && navigator.serviceWorker.controller) {
          reg.waiting.postMessage({ tipo: "ACTIVAR_AHORA" });
        }

        reg.addEventListener("updatefound", () => {
          const nuevo = reg.installing;
          if (!nuevo) return;
          nuevo.addEventListener("statechange", () => {
            /* Solo se refresca si YA había un SW controlando: si es la
               primera instalación no hay nada viejo que reemplazar y una
               recarga sería molesta. */
            if (nuevo.state === "installed" && navigator.serviceWorker.controller) {
              nuevo.postMessage({ tipo: "ACTIVAR_AHORA" });
            }
          });
        });
      })
      .catch(() => {
        /* Sin SW la app sigue funcionando en línea */
      });

    /* Cuando el SW nuevo toma el control, se recarga una sola vez para que
       la página pase a ejecutar el código recién publicado. */
    let recargando = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (recargando) return;
      recargando = true;
      location.reload();
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountApp, { once: true });
} else {
  mountApp();
}

registerServiceWorker();
