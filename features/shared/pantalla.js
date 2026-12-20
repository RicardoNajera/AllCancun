const CONSULTAS = ["(display-mode: standalone)", "(display-mode: fullscreen)", "(display-mode: minimal-ui)"];

function coincide(consulta) {
  try {
    return Boolean(window.matchMedia && window.matchMedia(consulta).matches);
  } catch {
    return false;
  }
}

export function esInstalada() {
  if (window.navigator.standalone === true) return true;
  return CONSULTAS.some((q) => q !== "(display-mode: minimal-ui)" && coincide(q));
}

let yaPedido = false;

function pedirPantallaCompleta() {
  if (document.fullscreenElement) return;
  const raiz = document.documentElement;
  if (typeof raiz.requestFullscreen !== "function") return;
  try {
    const peticion = raiz.requestFullscreen({ navigationUI: "hide" });
    if (peticion && typeof peticion.catch === "function") peticion.catch(() => {});
  } catch {
    /* el navegador no lo permite: se queda a pantalla completa de la PWA */
  }
}

export function activarPantallaCompleta() {
  const raiz = document.documentElement;

  const aplicar = () => {
    const instalada = esInstalada();
    raiz.classList.toggle("es-pwa", instalada);
    if (!instalada) return;

    const meta = document.querySelector('meta[name="viewport"]');
    if (meta && String(meta.content).indexOf("viewport-fit=cover") === -1) {
      meta.content =
        "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover";
    }

    if (!yaPedido) {
      yaPedido = true;
      window.addEventListener("pointerdown", pedirPantallaCompleta, { once: true, passive: true });
    }
  };

  aplicar();

  try {
    const mq = window.matchMedia("(display-mode: standalone)");
    if (mq.addEventListener) mq.addEventListener("change", aplicar);
  } catch {
    /* sin listener: la clase ya quedó aplicada al arrancar */
  }
}
