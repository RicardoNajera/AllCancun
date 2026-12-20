const CANCUN = { lat: 21.1619, lng: -86.8515 };
const CLAVE_CLIMA = "allcancun_clima_v1";
const VIDA_CLIMA_MS = 15 * 60 * 1000;
const RITMO_SPOT_MS = 8000;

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

function temaDe(condicion, hora) {
  if (condicion === "tormenta") return "tormenta";
  if (condicion === "lluvia") return "lluvia";
  if (hora >= 6 && hora < 10) return "manana";
  if (hora >= 10 && hora < 17) return "dia";
  if (hora >= 17 && hora < 20) return "tarde";
  return "noche";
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
    spots.push({ k: "Tormenta eléctrica en Cancún", t: "Si algo falla en casa, hay electricistas que responden cuando de verdad importa.", a: "lluvia" });
    spots.push({ k: `Tormenta · ${grados}°C`, t: "Lonas, impermeables y un plomero de confianza: estar preparado también es cuidarse.", a: "lluvia" });
  } else if (condicion === "lluvia") {
    spots.push({ k: `Lluvia en Cancún · ${grados}°C`, t: "Un impermeable, un paraguas bonito y algo caliente a domicilio: la lluvia se disfruta mejor así.", a: "lluvia" });
    spots.push({ k: "Día de lluvia", t: "Buen momento para un masaje, una película y comida que llega caliente.", a: "lluvia" });
  } else if (condicion === "nublado" || condicion === "niebla") {
    spots.push({ k: `Cielo cubierto · ${grados}°C`, t: "Sin sol encima, la ciudad invita a un café largo o a un masaje reparador.", a: "dia" });
  } else if (grados >= 32) {
    spots.push({ k: `Sol de Cancún · ${grados}°C`, t: "Un aire nuevo, abanicos y algo bien frío hacen la tarde más amable.", a: "calor" });
  } else {
    spots.push({ k: `${grados}°C en Cancún`, t: "Se antoja la playa, el malecón, un buen desayuno y un viaje tranquilo.", a: "dia" });
  }

  if (hora >= 6 && hora <= 11) {
    spots.push({ k: "Buenos días, Cancún", t: "Desayuno, café y un día por delante: todo lo que necesitas empieza aquí.", a: "dia" });
  } else if (hora >= 12 && hora <= 15) {
    spots.push({ k: "Hora de comer", t: "Comida casera, mariscos o pizza: el antojo correcto a la hora correcta.", a: "calor" });
  } else if (hora >= 16 && hora <= 19) {
    spots.push({ k: "La tarde es tuya", t: "Si algo se descompuso, hay quien lo arregle bien y con garantía.", a: "dia" });
  } else if (hora >= 20 && hora <= 23) {
    spots.push({ k: "Buenas noches, Cancún", t: "Cena, postres y un masaje a domicilio: cerrar el día como se merece.", a: "noche" });
  } else {
    spots.push({ k: "Madrugada en Cancún", t: "Farmacias de guardia, viajes y comida disponible cuando el resto duerme.", a: "noche" });
  }

  if (mes === 11 && dia <= 2) {
    spots.push({ k: "Día de Muertos", t: "Cempasúchil, pan de muerto y velas: lo que necesita tu altar está a la vuelta.", a: "fiesta" });
  }
  if (mes === 11 && dia >= 15 && dia <= 20) {
    spots.push({ k: "Puente de la Revolución", t: "Un puente invita a viajar: planes, antojos y escapadas cerca de casa.", a: "fiesta" });
  }
  if (mes === 12 && dia >= 1 && dia <= 12) {
    spots.push({ k: "Rumbo al 12 de diciembre", t: "Flores, velas y algo rico para compartir en la caminata.", a: "fiesta" });
  }
  if (mes === 12 && dia >= 16 && dia <= 23) {
    spots.push({ k: "Posadas y Navidad", t: "Piñatas, buñuelos y la cena: lo que hace falta para recibir en casa.", a: "fiesta" });
  }
  if (mes === 12 && dia >= 24) {
    spots.push({ k: "Feliz Navidad", t: "Estos son los negocios que hoy abren para ti y tu familia.", a: "fiesta" });
  }
  if ((mes === 12 && dia >= 28) || (mes === 1 && dia === 1)) {
    spots.push({ k: "Año Nuevo en Cancún", t: "Cena, uvas y un viaje seguro a casa para cerrar bien el año.", a: "noche" });
  }
  if (fechaDe(ahora, 1, 6)) {
    spots.push({ k: "Día de Reyes", t: "Roscón, regalos de última hora y el pan más rico de la ciudad.", a: "fiesta" });
  }
  if (fechaDe(ahora, 2, 14)) {
    spots.push({ k: "San Valentín", t: "Una cena, un masaje o flores: el detalle que se queda en la memoria.", a: "fiesta" });
  }
  if (esSemanaSanta(ahora)) {
    spots.push({ k: "Semana Santa en Cancún", t: "Playas y antojos por todos lados: lo que necesites, a tu puerta.", a: "calor" });
  }
  if (fechaDe(ahora, 5, 10)) {
    spots.push({ k: "Día de las Madres", t: "Un masaje, flores y comida hecha con cariño: consentirla con calma.", a: "fiesta" });
  }
  if (mes === 9 && (dia === 15 || dia === 16)) {
    spots.push({ k: "Fiestas Patrias", t: "Pozole, bandera y música: el sabor de México en tu mesa.", a: "fiesta" });
  }
  if (mes >= 6 && mes <= 11) {
    spots.push({ k: "Temporada de lluvias", t: "Prevenir es cuidar: impermeabilización, coladeras y un buen plomero de confianza.", a: "lluvia" });
  }
  if (mes >= 5 && mes <= 8) {
    spots.push({ k: "Temporada de sargazo", t: "Limpieza de playa y jardín: tu espacio a punto para disfrutar el mar.", a: "dia" });
  }
  if (mes === 7 || mes === 8) {
    spots.push({ k: "Vacaciones de verano", t: "Cursos, albercas y snacks: ideas para disfrutar a los tuyos.", a: "calor" });
  }
  if (diaSemana === 6 || diaSemana === 0) {
    spots.push({ k: "Fin de semana", t: "Descansa tú y deja que alguien más haga el quehacer.", a: "dia" });
  }

  return spots;
}

const SIEMPRE = [
  { k: "¿Antojo?", t: "Mariscos, tacos, pizza o sushi: de todo, en un solo lugar.", a: "calor" },
  { k: "Viajes a tu medida", t: "Un viaje cómodo por la ciudad, con gente que conoce cada calle.", a: "dia" },
  { k: "Sonríe con confianza", t: "Odontología completa y cita el mismo día, con manos que te escuchan.", a: "dia" },
  { k: "Consiéntete", t: "Uñas, pestañas, peinado y masajes: manos expertas de Cancún.", a: "fiesta" },
  { k: "Tu casa como nueva", t: "Limpieza, jardín y fumigación con gente de confianza.", a: "dia" },
  { k: "Médicos y farmacia", t: "Consultas, laboratorio y farmacia de guardia cerca de ti.", a: "dia" },
  { k: "Del tianguis a tu mesa", t: "Fresco, local y de temporada: el sabor de Cancún a domicilio.", a: "calor" },
  { k: "Oficios que cumplen", t: "Plomero, electricista o cerrajero: trabajo bien hecho y precio claro.", a: "dia" },
  { k: "Todo para la escuela", t: "Útiles, impresiones y papelería de barrio, fáciles de encontrar.", a: "dia" },
  { k: "Cancún entero, cerca de ti", t: "Isla Mujeres, cenotes, tours y traslados con guías de aquí.", a: "dia" },
  { k: "Negocios de aquí", t: "Verificados, sin intermediarios y con precio justo.", a: "dia" },
  { k: "Para tu lomito", t: "Veterinaria, baño y peluquería que sí entienden de mascotas.", a: "dia" },
  { k: "¿Fiesta?", t: "Pastel, sillas, sonido y todo lo que hace falta para celebrar.", a: "fiesta" },
  { k: "Barbería y estilo", t: "Corte, barba y un rato de calma: reservar es muy fácil.", a: "dia" },
  { k: "Algo se rompió", t: "Línea blanca, climas y electrónica: técnicos con refacciones.", a: "dia" },
  { k: "Belleza a domicilio", t: "Cabello, uñas y maquillaje en casa para tu evento.", a: "fiesta" },
  { k: "Salud a domicilio", t: "Enfermería, estudios y consultas sin salir de casa.", a: "dia" },
  { k: "¿Te mudas?", t: "Fletes, mudanzas y guardamuebles con gente cuidadosa.", a: "dia" },
  { k: "Lo que buscas está aquí", t: "Salud, comida, hogar, servicios y más: Cancún completo en una app.", a: "dia" },
  { k: "Hecho en Cancún", t: "Negocios locales que hacen la ciudad más fácil todos los días.", a: "dia" }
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

  const tema = temaDe(condicion, ahora.getHours());
  hero.dataset.clima = condicion;
  hero.dataset.tema = tema;
  hero.dataset.fiesta = document.documentElement.dataset.tema || "normal";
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
    }, 460);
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
    hero.dataset.tema = temaDe(c, new Date().getHours());
  }, VIDA_CLIMA_MS);

  window.setInterval(() => {
    const t = temaDe(condicionDe(clima?.codigo ?? null), new Date().getHours());
    if (hero.dataset.tema !== t) hero.dataset.tema = t;
    const fiesta = document.documentElement.dataset.tema || "normal";
    if (hero.dataset.fiesta !== fiesta) hero.dataset.fiesta = fiesta;
  }, 5 * 60 * 1000);
}
