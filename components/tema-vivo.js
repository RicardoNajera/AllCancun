const TOTAL = { navidad: 14, muertos: 10, patrias: 12, valentin: 9, madres: 10, verano: 10, normal: 5 };
const SIMBOLO = { navidad: "❄", muertos: "✿", patrias: "●", valentin: "♥", madres: "✿", verano: "○", normal: "" };

function domingoPascua(anio) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anio, mes - 1, dia);
}

function esPascua(fecha) {
  const p = domingoPascua(fecha.getFullYear());
  const dif = Math.round((fecha.getTime() - p.getTime()) / 86400000);
  return dif >= -3 && dif <= 1;
}

export function festivoDe(fecha) {
  const m = fecha.getMonth() + 1;
  const d = fecha.getDate();
  if (m === 12 || (m === 1 && d <= 6)) return "navidad";
  if ((m === 10 && d >= 28) || (m === 11 && d <= 2)) return "muertos";
  if (m === 9 && d >= 13 && d <= 17) return "patrias";
  if (m === 2 && d >= 10 && d <= 14) return "valentin";
  if (m === 5 && d >= 6 && d <= 10) return "madres";
  if (esPascua(fecha)) return "pascua";
  if (m === 7 || (m === 8 && d <= 20)) return "verano";
  return "normal";
}

export function momentoDe(hora) {
  if (hora >= 6 && hora < 10) return "manana";
  if (hora >= 10 && hora < 17) return "dia";
  if (hora >= 17 && hora < 20) return "tarde";
  return "noche";
}

function modoAhorro() {
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
    if (navigator.connection?.saveData === true) return true;
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) return true;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) return true;
  } catch {
    /* sin datos: rendimiento normal */
  }
  return false;
}

function capaAmbiente() {
  const app = document.getElementById("app") || document.body;
  let capa = document.getElementById("tema-ambiente");
  if (!capa) {
    capa = document.createElement("div");
    capa.id = "tema-ambiente";
    capa.className = "tema-ambiente";
    capa.setAttribute("aria-hidden", "true");
    app.insertBefore(capa, app.firstChild);
  }
  return capa;
}

function pintarParticulas(festivo) {
  const capa = capaAmbiente();
  if (capa.dataset.tipo === festivo && capa.childElementCount) return;

  capa.dataset.tipo = festivo;
  capa.textContent = "";

  const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reducir) return;

  const total = modoAhorro() ? Math.max(3, Math.round((TOTAL[festivo] || 6) / 3)) : TOTAL[festivo] || 8;
  const simbolo = SIMBOLO[festivo] || "";

  for (let i = 0; i < total; i += 1) {
    const parte = document.createElement("span");
    parte.className = "tema-part" + (festivo === "normal" ? " is-bokeh" : "");
    if (simbolo) parte.textContent = simbolo;
    parte.style.left = (Math.random() * 100).toFixed(2) + "%";
    parte.style.setProperty("--dur", (10 + Math.random() * 12).toFixed(1) + "s");
    parte.style.setProperty("--delay", (-Math.random() * 14).toFixed(1) + "s");
    parte.style.setProperty("--size", (11 + Math.random() * 12).toFixed(0) + "px");
    parte.style.setProperty("--drift", (Math.random() * 70 - 35).toFixed(0) + "px");
    capa.appendChild(parte);
  }
}

function pintarLuces(festivo) {
  const app = document.getElementById("app") || document.body;
  let capa = document.getElementById("tema-luces");

  if (festivo !== "navidad") {
    if (capa) capa.remove();
    return;
  }

  if (!capa) {
    capa = document.createElement("div");
    capa.id = "tema-luces";
    capa.className = "tema-luces";
    capa.setAttribute("aria-hidden", "true");
    app.appendChild(capa);
  }

  if (capa.childElementCount) return;

  const total = 10;
  for (let i = 0; i < total; i += 1) {
    const bulbo = document.createElement("span");
    bulbo.className = "tema-bulbo tono-" + (i % 4);
    bulbo.style.left = (((i + 0.5) / total) * 100).toFixed(2) + "%";
    bulbo.style.setProperty("--i", String(i));
    capa.appendChild(bulbo);
  }
}

function aplicar() {
  const ahora = new Date();
  const festivo = festivoDe(ahora);
  const momento = momentoDe(ahora.getHours());

  const raiz = document.documentElement;
  if (raiz.dataset.tema !== festivo) raiz.dataset.tema = festivo;
  if (raiz.dataset.momento !== momento) raiz.dataset.momento = momento;

  raiz.classList.toggle("ahorro", modoAhorro());

  pintarParticulas(festivo);
  pintarLuces(festivo);
}

export function iniciarTemaVivo() {
  aplicar();
  window.setInterval(aplicar, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) aplicar();
  });
}
