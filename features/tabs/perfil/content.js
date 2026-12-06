/**
 * All Cancún — Perfil · Contenido
 * Edita aquí los textos. Nada de lógica aquí.
 */

export const content = {
  eyebrow: "",
  title: "",
  lead: "",
  status: "",

  /* Invitado — incita a iniciar sesión */
  loginTitle: "Entra a All Cancún",
  loginLead:
    "Guarda lo que te importa y llévalo contigo en cualquier dispositivo.",
  loginCta: "Iniciar sesión con Google",
  loginLegal: "Al continuar aceptas los términos y el aviso de privacidad.",

  /* Qué gana al entrar (se muestra solo al invitado) */
  perksTitle: "Con tu cuenta",
  perks: [
    { icon: "bag", title: "Tus compras", hint: "Historial y pedidos en curso" },
    { icon: "pin", title: "Lugares guardados", hint: "Casa, trabajo y favoritos" },
    { icon: "heart", title: "Favoritos", hint: "Lo que marcaste con el corazón" },
    { icon: "bolt", title: "Sincronizado", hint: "Todo igual en cada dispositivo" },
  ],


  /* Encabezado de sección */
  accountSectionLabel: "Tu cuenta",

  /* Filas del panel de identidad (abren un editor) */
  rows: [
    { id: "nombre_completo", label: "Nombre completo", hint: "Solo lo ves tú" },
  ],

  /* Ajustes de cuenta */
  settingsLabel: "Ajustes de cuenta",

  /* Fila de mantenimiento: fuerza la descarga de la última versión publicada.
     Existe porque un service worker viejo puede servir código ya arreglado
     como si estuviera roto, y cerrar la app no siempre basta. */
  updateLabel: "Actualizar la app",
  updateHint: "Descarga la última versión",
  updateWorking: "Buscando la última versión…",
  updateDone: "Listo. Recargando…",

  note: "",
};

