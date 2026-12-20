const CANCUN = { lat: 21.1619, lng: -86.8515 };
const CLAVE_CLIMA = "allcancun_clima_v1";
const VIDA_CLIMA_MS = 15 * 60 * 1000;
const RITMO_SPOT_MS = 7000;

const ICONO_CLIMA = {
  despejado: "☀️",
  pocas_nubes: "🌤️",
  nublado: "☁️",
  niebla: "🌫️",
  lluvia: "🌧️",
  tormenta: "⛈️",
  frio: "❄️"
};

const MES_TEMP = [25, 26, 27, 29, 30, 30, 30, 30, 29, 28, 27, 26];
const HORA_TEMP = [-3, -3.3, -3.5, -3.5, -3.2, -2.6, -1.7, -0.7, 0.1, 0.8, 1.2, 1.5, 1.7, 1.6, 1.2, 0.8, 0.3, -0.2, -0.8, -1.4, -1.9, -2.3, -2.7, -3];

export function condicionDe(codigo) {
  if (codigo == null) return "despejado";
  if (codigo === 0) return "despejado";
  if (codigo <= 2) return "pocas_nubes";
  if (codigo === 3) return "nublado";
  if (codigo === 45 || codigo === 48) return "niebla";
  if (codigo >= 51 && codigo <= 67) return "lluvia";
  if (codigo >= 80 && codigo <= 82) return "lluvia";
  if (codigo >= 95) return "tormenta";
  if (codigo >= 71 && codigo <= 77) return "frio";
  return "despejado";
}

function climaEstimado(ahora) {
  const base = MES_TEMP[ahora.getMonth()] + HORA_TEMP[ahora.getHours()];
  return Math.round(base);
}

async function leerClima() {
  try {
    const guardado = JSON.parse(sessionStorage.getItem(CLAVE_CLIMA) || "null");
    if (guardado && Date.now() - guardado.en < VIDA_CLIMA_MS) return guardado;
  } catch {
    /* sin caché */
  }

  const control = new AbortController();
  const corte = window.setTimeout(() => control.abort(), 5000);
  try {
    const url =
      "https://api.open-meteo.com/v1/forecast?latitude=" + CANCUN.lat +
      "&longitude=" + CANCUN.lng +
      "&current=temperature_2m,weather_code&timezone=America%2FCancun";
    const respuesta = await fetch(url, { signal: control.signal });
    const datos = await respuesta.json();
    const grados = Math.round(Number(datos?.current?.temperature_2m));
    const codigo = datos?.current?.weather_code ?? null;
    if (!Number.isFinite(grados)) throw new Error("sin temperatura");
    const clima = { en: Date.now(), grados, codigo };
    try {
      sessionStorage.setItem(CLAVE_CLIMA, JSON.stringify(clima));
    } catch {
      /* modo privado */
    }
    return clima;
  } catch {
    return null;
  } finally {
    window.clearTimeout(corte);
  }
}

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

function esSemanaSanta(fecha) {
  const pascua = domingoPascua(fecha.getFullYear());
  const dif = Math.round((fecha.getTime() - pascua.getTime()) / 86400000);
  return dif >= -3 && dif <= 1;
}

function fechaDe(ahora, mes, dia) {
  return ahora.getMonth() + 1 === mes && ahora.getDate() === dia;
}

function spotsDeContexto({ condicion, grados, ahora }) {
  const spots = [];
  const mes = ahora.getMonth() + 1;
  const dia = ahora.getDate();
  const hora = ahora.getHours();
  const diaSemana = ahora.getDay();

  if (condicion === "tormenta") {
    spots.push({ k: "Tormenta eléctrica en Cancún", t: "¿Se fue la luz o el internet? Electricistas de confianza, a un toque.", a: "lluvia" });
    spots.push({ k: `Llueve fuerte · ${grados}°C`, t: "Lonas, impermeables y un buen plomero por si llueve dentro de casa.", a: "lluvia" });
  } else if (condicion === "lluvia") {
    spots.push({ k: `Está lloviendo · ${grados}°C`, t: "Consigue los mejores impermeables, paraguas y abrigos a los mejores precios.", a: "lluvia" });
    spots.push({ k: "Día de lluvia en Cancún", t: "Pide comida caliente a domicilio y deja que la lluvia lave la ciudad.", a: "lluvia" });
  } else if (condicion === "nublado" || condicion === "niebla") {
    spots.push({ k: `Cielo tapado · ${grados}°C`, t: "Sin sol encima, es el momento ideal para un masaje o un café largo.", a: "dia" });
  } else if (grados >= 32) {
    spots.push({ k: `Sol a plomo · ${grados}°C`, t: "Aires, abanicos y bebidas bien frías: que el calor no te gane.", a: "calor" });
  } else {
    spots.push({ k: `${grados}°C en Cancún`, t: "Buen día para la playa, el malecón o una vuelta en mototaxi sin prisa.", a: "dia" });
  }

  if (hora >= 6 && hora <= 11) {
    spots.push({ k: "Buenos días, Cancún", t: "Desayuno, café y lo que necesites hoy, a un toque.", a: "dia" });
  } else if (hora >= 12 && hora <= 15) {
    spots.push({ k: "Hora de comer", t: "Comida corrida, mariscos o pizza: pídelo y te lo llevan.", a: "calor" });
  } else if (hora >= 16 && hora <= 19) {
    spots.push({ k: "Para la tarde", t: "¿Algo se descompuso? Un técnico lo resuelve hoy, no mañana.", a: "dia" });
  } else if (hora >= 20 && hora <= 23) {
    spots.push({ k: "Buenas noches, Cancún", t: "Cena, postres y masajes a domicilio; también farmacia de guardia.", a: "noche" });
  } else {
    spots.push({ k: "Madrugada en Cancún", t: "Farmacias de guardia, mototaxis y comida 24 horas.", a: "noche" });
  }

  if (mes === 11 && dia <= 2) {
    spots.push({ k: "Día de Muertos", t: "Cempasúchil, pan de muerto, velas y todo para tu altar.", a: "fiesta" });
  }
  if (mes === 11 && dia >= 15 && dia <= 20) {
    spots.push({ k: "Puente de la Revolución", t: "Planes, antojos y viajes cortos para aprovechar el fin largo.", a: "fiesta" });
  }
  if (mes === 12 && dia >= 1 && dia <= 12) {
    spots.push({ k: "Rumbo al 12 de diciembre", t: "Flores, velas y algo rico para la caminata a la Virgen.", a: "fiesta" });
  }
  if (mes === 12 && dia >= 16 && dia <= 23) {
    spots.push({ k: "Posadas y Navidad", t: "Piñatas, buñuelos, cena y regalos: todo a domicilio.", a: "fiesta" });
  }
  if (mes === 12 && dia >= 24) {
    spots.push({ k: "¡Feliz Navidad!", t: "Si se antoja algo, aquí están los negocios que hoy sí abren.", a: "fiesta" });
  }
  if ((mes === 12 && dia >= 28) || (mes === 1 && dia === 1)) {
    spots.push({ k: "Año Nuevo en Cancún", t: "Cena, uvas, brindis y un mototaxi que te lleve seguro a casa.", a: "noche" });
  }
  if (fechaDe(ahora, 1, 6)) {
    spots.push({ k: "Día de Reyes", t: "Roscón, regalos de última hora y el mejor pan de la ciudad.", a: "fiesta" });
  }
  if (fechaDe(ahora, 2, 14)) {
    spots.push({ k: "San Valentín", t: "Cena, masaje, flores… el detalle que le va a encantar.", a: "fiesta" });
  }
  if (esSemanaSanta(ahora)) {
    spots.push({ k: "Semana Santa en Cancún", t: "Playas llenas y antojos por todos lados: pide y te lo llevan.", a: "calor" });
  }
  if (fechaDe(ahora, 5, 10)) {
    spots.push({ k: "Día de las Madres", t: "Masaje, flores y comida: consentirla como se debe.", a: "fiesta" });
  }
  if (mes === 9 && (dia === 15 || dia === 16)) {
    spots.push({ k: "Fiestas Patrias", t: "Pozole, bandera, música y el antojo que se te ocurra.", a: "fiesta" });
  }
  if (mes >= 6 && mes <= 11) {
    spots.push({ k: "Temporada de huracanes", t: "Impermeabiliza, revisa coladeras y ten a mano un plomero de confianza.", a: "lluvia" });
  }
  if (mes >= 5 && mes <= 8) {
    spots.push({ k: "Temporada de sargazo", t: "¿Amaneciste con sargazo? Limpieza de playa y jardín, aquí mismo.", a: "dia" });
  }
  if (mes === 7 || mes === 8) {
    spots.push({ k: "Vacaciones de verano", t: "Cursos, albercas, snacks y planes para todos en casa.", a: "calor" });
  }
  if (diaSemana === 6 || diaSemana === 0) {
    spots.push({ k: "Fin de semana", t: "Descansa y deja que alguien más haga el quehacer.", a: "dia" });
  }

  return spots;
}

const SIEMPRE = [
  { k: "¿Antojo?", t: "Mariscos, tacos, pizza, sushi… de todo en una sola app.", a: "calor" },
  { k: "Mototaxis al instante", t: "Pide tu mototaxi y llega a cualquier punto de la ciudad.", a: "dia" },
  { k: "Hoy puedes sonreír", t: "Odontólogos con cita el mismo día. Urgencias, también.", a: "dia" },
  { k: "Consiéntete", t: "Uñas, pestañas, peinado y masajes: las mejores manos de Cancún.", a: "fiesta" },
  { k: "Tu casa como nueva", t: "Limpieza, jardín y fumigación con gente de confianza.", a: "dia" },
  { k: "Médicos y farmacia", t: "Consultas, laboratorio y farmacia de guardia a la vuelta de tu casa.", a: "dia" },
  { k: "Del tianguis al Mercado 28", t: "Fresco, local y a buen precio: el sabor de aquí, a domicilio.", a: "calor" },
  { k: "Plomero, electricista, cerrajero", t: "El oficio que necesitas, resuelto hoy y con precio claro.", a: "dia" },
  { k: "Todo para la escuela", t: "Útiles, impresiones y papelería de barrio, sin complicaciones.", a: "dia" },
  { k: "Cancún entero en tu bolsillo", t: "Isla Mujeres, cenotes, tours y traslados con guías locales.", a: "dia" },
  { k: "Oficio verificado", t: "Negocios locales revisados, sin intermediarios y con precio justo.", a: "dia" },
  { k: "Para tu lomito", t: "Veterinaria, baño y peluquería que sí entienden de mascotas.", a: "dia" },
  { k: "¿Fiesta?", t: "Pastel, tortas, sillas, sonido y todo lo que falta, en un solo lugar.", a: "fiesta" },
  { k: "Barbería y estilo", t: "Corte, barba y un rato de calma: reserva en dos toques.", a: "dia" },
  { k: "Algo se rompió", t: "Línea blanca, climas y electrónica: técnicos con refacciones.", a: "dia" },
  { k: "Belleza a domicilio", t: "Cabello, uñas y maquillaje en tu casa para tu evento.", a: "fiesta" },
  { k: "Salud a domicilio", t: "Enfermería, toma de muestras y consultas sin filas.", a: "dia" },
  { k: "¿Te mudas?", t: "Fletes, mudanzas y guardamuebles con gente que no rompe nada.", a: "dia" },
  { k: "A tu antojo", t: "Aquí también encuentras lo que no sabías que buscabas.", a: "dia" },
  { k: "De aquí, para ti", t: "Hoy Cancún se mueve en una app: pide, encuentra y disfruta.", a: "dia" }
];

export async function montarHeroVivo(mount) {
  const hero = mount.querySelector("[data-hero-vivo]");
  if (!hero) return;

  const gradosEl = hero.querySelector("[data-clima-grados]");
  const iconoEl = hero.querySelector("[data-clima-icono]");
  const kickerEl = hero.querySelector("[data-spot-kicker]");
  const textoEl = hero.querySelector("[data-spot-texto]");
  const spotEl = hero.querySelector("[data-spotlight]");

  const ahora = new Date();
  let clima = null;
  try {
    clima = await leerClima();
  } catch {
    clima = null;
  }

  const condicion = condicionDe(clima?.codigo ?? null);
  const grados = Number.isFinite(clima?.grados) ? clima.grados : climaEstimado(ahora);

  hero.dataset.clima = condicion;
  hero.dataset.acento = "dia";
  if (gradosEl) gradosEl.textContent = String(grados);
  if (iconoEl) iconoEl.textContent = ICONO_CLIMA[condicion] || "☀️";

  const spots = [...spotsDeContexto({ condicion, grados, ahora }), ...SIEMPRE].filter(
    (spot, i, todos) => todos.findIndex((otro) => otro.t === spot.t) === i
  );

  if (!spots.length || !kickerEl || !textoEl) return;

  let indice = 0;
  const pintar = (spot) => {
    hero.dataset.acento = spot.a || "dia";
    kickerEl.textContent = spot.k;
    textoEl.textContent = spot.t;
  };
  pintar(spots[0]);

  const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reducir) return;

  let temporizador = null;
  const rotar = () => {
    indice = (indice + 1) % spots.length;
    spotEl?.classList.add("is-saliendo");
    window.setTimeout(() => {
      pintar(spots[indice]);
      spotEl?.classList.remove("is-saliendo");
    }, 420);
  };
  const arrancar = () => {
    window.clearInterval(temporizador);
    temporizador = window.setInterval(rotar, RITMO_SPOT_MS);
  };
  arrancar();

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) window.clearInterval(temporizador);
    else arrancar();
  });

  window.setInterval(async () => {
    const nuevo = await leerClima();
    if (!nuevo) return;
    const c = condicionDe(nuevo.codigo);
    if (gradosEl) gradosEl.textContent = String(nuevo.grados);
    if (iconoEl) iconoEl.textContent = ICONO_CLIMA[c] || "☀️";
    hero.dataset.clima = c;
  }, VIDA_CLIMA_MS);
}
