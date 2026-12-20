/**
 * All Cancún — Componente Header
 * Marca + botón de instalación PWA.
 *
 * El botón SIEMPRE está visible:
 *   - Android / Chrome / Edge → instala con un toque (prompt nativo).
 *   - iPhone, iPad, Mac, otros → abre los pasos exactos, en lenguaje simple.
 *   - Si ya está instalada → el botón no se muestra.
 */

import { icons } from "./icons.js";
import {
  watchInstall,
  promptInstall,
  canPrompt,
  isInstalled,
  isHidden,
  hide,
  stepsFor,
  tryNativeMenu,
  waitForPrompt,
  diagnose,
} from "../features/shared/install.js";

const escape = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });

export function renderHeader(mount) {
  mount.innerHTML = `
    <header class="app-header" id="app-header">
      <button type="button" class="app-header__back" id="app-back" hidden
              aria-label="Regresar">
        <span aria-hidden="true">‹</span>
      </button>
      <div class="brand">
        <div class="brand__text">
          <span class="brand__row">
            <span class="brand__name">All Cancún</span>
            <span class="brand__fiesta" aria-hidden="true">🎅</span>
          </span>
          <span class="brand__tagline">${escape("Toda la ciudad en un solo lugar")}</span>
        </div>
      </div>
      <span class="renos" aria-hidden="true">
        <span class="reno" style="--s:22px;--y:2px;--d:11s;--dl:-1.2s">🦌</span>
        <span class="reno" style="--s:30px;--y:16px;--d:8.5s;--dl:-4.5s">🦌</span>
        <span class="reno" style="--s:38px;--y:-4px;--d:13s;--dl:-7.8s">🦌</span>
        <span class="reno" style="--s:26px;--y:22px;--d:9.5s;--dl:-3s">🦌</span>
        <span class="reno" style="--s:34px;--y:8px;--d:15s;--dl:-10.4s">🦌</span>
      </span>
    </header>
    <button
      type="button"
      class="install-button"
      id="install-button"
      aria-label="Instalar All Cancún en este dispositivo"
    >
      ${icons.install}
      <span class="install-button__label">Instalar All Cancún</span>
      <span class="install-button__fiesta" aria-hidden="true">🎄</span>
    </button>
    <div class="install-sheet" id="install-sheet" hidden>
      <div class="install-sheet__backdrop" data-install-close></div>
      <div class="install-sheet__panel" role="dialog" aria-modal="true"
           aria-labelledby="install-title">
        <div class="install-sheet__grab" aria-hidden="true"></div>
        <h2 class="install-sheet__title" id="install-title"></h2>
        <p class="install-sheet__note" id="install-note"></p>
        <ol class="install-sheet__steps" id="install-steps"></ol>
        <p class="install-sheet__hint" id="install-hint"></p>
        <button type="button" class="install-sheet__cta" data-install-close>
          Entendido
        </button>
        <button type="button" class="install-sheet__later" id="install-later">
          No mostrar de nuevo
        </button>
      </div>
    </div>
  `;

  initHeaderScrollState(mount);
  initBackButton(mount);
  return initInstallButton(mount);
}

/**
 * Botón "regresar" fijo en la barra de arriba.
 *
 * Vive aquí y no dentro de cada vista para que el cliente lo alcance
 * sin importar cuánto haya bajado. App.js lo muestra u oculta según la
 * ruta con `setHeaderBack()`.
 */
export function setHeaderBack(on, action) {
  const boton = document.querySelector("#app-back");
  if (!boton) return;

  boton.hidden = !on;
  if (!on) return;

  boton.onclick = () => {
    if (typeof action === "function") action();
    else window.history.back();
  };
}

function initBackButton(mount) {
  const boton = mount.querySelector("#app-back");
  if (!boton) return;
  // Por defecto vuelve a la pantalla anterior.
  boton.onclick = () => window.history.back();
}

/* Cristal del header según el scroll: 0 arriba, 1 al bajar ~180px */
function initHeaderScrollState(mount) {
  const header = mount.querySelector("#app-header");
  const screen = document.querySelector(".screen");
  if (!header || !screen) return;

  let ticking = false;
  const update = () => {
    const y = Math.max(0, screen.scrollTop);
    const t = Math.min(1, y / 180);
    const suave = t * t * (3 - 2 * t);
    header.style.setProperty("--cabecera", suave.toFixed(3));
    header.classList.toggle("is-scrolled", suave > 0.02);
    ticking = false;
  };

  screen.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    },
    { passive: true }
  );

  update();
}

/* Instalación PWA */
function initInstallButton(mount) {
  const button = mount.querySelector("#install-button");
  const sheet = mount.querySelector("#install-sheet");
  if (!button || !sheet) return;

  const title = mount.querySelector("#install-title");
  const note = mount.querySelector("#install-note");
  const steps = mount.querySelector("#install-steps");
  const hint = mount.querySelector("#install-hint");
  const later = mount.querySelector("#install-later");

  /* Sincroniza la visibilidad del botón. El texto siempre dice "Instalar". */
  const sync = () => {
    button.hidden = isInstalled();
  };

  const openSheet = () => {
    const info = stepsFor();
    title.textContent = info.title;
    note.textContent = info.note;
    steps.innerHTML = info.steps
      .map((step) => `<li>${escape(step)}</li>`)
      .join("");
    hint.textContent = info.hint;
    hint.hidden = !info.hint;
    later.hidden = false;
    sheet.hidden = false;
    /* fuerza el reflow para que la transición corra */
    void sheet.offsetWidth;
    sheet.classList.add("is-open");
    document.body.classList.add("is-install-open");
    sheet.querySelector(".install-sheet__panel").focus?.();
  };

  /* Reemplaza los pasos por el motivo concreto de por qué no se puede */
  const showBlocker = (blockers) => {
    title.textContent = "Aún no se puede instalar";
    note.textContent = "Esto es lo que falta:";
    steps.innerHTML = blockers
      .map((item) => `<li class="is-warning">${escape(item)}</li>`)
      .join("");
    hint.textContent = "Si ya recargaste y sigue igual, abre el sitio desde Chrome.";
    hint.hidden = false;
    later.hidden = false;
    sheet.hidden = false;
    void sheet.offsetWidth;
    sheet.classList.add("is-open");
    document.body.classList.add("is-install-open");
  };

  const closeSheet = () => {
    sheet.classList.remove("is-open");
    document.body.classList.remove("is-install-open");
    setTimeout(() => {
      sheet.hidden = true;
    }, 220);
  };

  watchInstall(sync);
  sync();
  if (isHidden()) button.classList.add("is-optional-hidden");

  button.addEventListener("click", async () => {
    /* 1) Chrome / Edge / Samsung Internet / Opera: prompt nativo.
       Chrome a veces entrega el evento unos ms tarde, así que esperamos. */
    await waitForPrompt(800);
    if (canPrompt()) {
      const result = await promptInstall();
      sync();
      if (result === "ok" || result === "dismissed") return;
    }
    /* 2) Safari de escritorio y navegadores con API install(). */
    if (tryNativeMenu()) return;
    /* 3) Si el navegador no ofrece instalación nativa, dilo con el motivo
       real antes de mostrar pasos que no aplican. */
    const blockers = await diagnose();
    if (blockers.length) {
      showBlocker(blockers);
      return;
    }
    /* 4) Navegador apto pero el evento aún no llega: pasos concretos. */
    openSheet();
  });

  sheet.addEventListener("click", (event) => {
    if (event.target.closest("[data-install-close]")) closeSheet();
  });

  later.addEventListener("click", () => {
    hide();
    closeSheet();
    button.classList.add("is-optional-hidden");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !sheet.hidden) closeSheet();
  });
}
