/**
 * All Cancún — En curso · Vista
 * Contrato estándar de features (ver features/shared/shell.js).
 */

import { hero, sectionTitle, steps } from "../../shared/ui.js";
import { content } from "./content.js";

export default {
  id: "en-curso",
  accent: "viajes",
  styleBase: "features/shared/feature-view.css",
  styles: "features/tabs/shared/tab-view.css",

  render({ navigate }) {
    const html = `
      <div class="tv-entrada" data-tv-entrada aria-live="polite">
        <div class="tv-entrada__anillo">
          <span class="tv-entrada__punto">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
                 stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path d="M3 12h4l2.2-5.4a1.6 1.6 0 0 1 1.5-1h2.6a1.6 1.6 0 0 1 1.5 1L17 12h4" />
              <path d="M5 12v4.2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12" />
              <circle cx="7.5" cy="18.6" r="1.4" fill="currentColor" stroke="none" />
              <circle cx="16.5" cy="18.6" r="1.4" fill="currentColor" stroke="none" />
            </svg>
          </span>
        </div>
        <p class="tv-entrada__texto">Preparando tu actividad</p>
        <div class="tv-entrada__barra"><span></span></div>
      </div>

      ${hero({
        eyebrow: content.eyebrow,
        title: content.title,
        lead: content.lead,
        status: content.status,
      })}

      <div class="tv-body">
        ${sectionTitle(content.emptyTitle)}
        <p class="tv-lead">${content.emptyText}</p>
        ${sectionTitle(content.stepsTitle)}
        ${steps(content.steps)}
        <button type="button" class="tv-cta" data-tab-go="inicio">
          ${content.ctaLabel}
        </button>
      </div>
    `;

    return {
      html,
      onMount(root) {
        const capa = root.querySelector("[data-tv-entrada]");
        let temporizador;
        let tope;
        let quitarOyente = () => {};
        if (capa) {
          document.body.appendChild(capa);
          document.documentElement.setAttribute("data-tv-transicion", "");
          const retirar = () => {
            if (!capa.isConnected) return;
            quitarOyente();
            window.clearTimeout(tope);
            document.documentElement.removeAttribute("data-tv-transicion");
            capa.setAttribute("data-saliendo", "");
            capa.addEventListener("animationend", () => capa.remove(), { once: true });
          };
          const arrancar = () => {
            quitarOyente();
            window.clearTimeout(tope);
            temporizador = window.setTimeout(retirar, 260);
          };
          if (document.documentElement.dataset.mtUbicado === "1") {
            requestAnimationFrame(() => requestAnimationFrame(arrancar));
          } else {
            const alUbicar = () => arrancar();
            window.addEventListener("mt:ubicado", alUbicar, { once: true });
            quitarOyente = () => window.removeEventListener("mt:ubicado", alUbicar);
            tope = window.setTimeout(arrancar, 3500);
          }
        }

        const cta = root.querySelector("[data-tab-go]");
        const onClick = () => navigate?.(cta?.dataset.tabGo);
        if (cta) cta.addEventListener("click", onClick);

        return () => {
          window.clearTimeout(temporizador);
          window.clearTimeout(tope);
          quitarOyente();
          document.documentElement.removeAttribute("data-tv-transicion");
          if (cta) cta.removeEventListener("click", onClick);
          capa?.remove();
        };
      },
    };
  },
};
