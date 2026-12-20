/**
 * All Cancún — Mototaxis · Viajes
 *
 * Pide un viaje a Supabase y espera a que un conductor lo acepte.
 *
 * Regla del negocio: el viaje nace en estado `solicitado` y el PRIMER
 * conductor que lo acepta se lo queda. La app del cliente NO asigna
 * conductor: solo escucha hasta que `conductor_id` deja de ser null.
 *
 * Si no hay sesión, devuelve null y la vista sigue con la simulación
 * de siempre: pedir un viaje sin cuenta nunca debe romperse.
 */

import { getSupabase } from "../shared/supabase.js";
import { traza } from "../shared/forense.js";

/**
 * ¿Están las credenciales de Supabase configuradas?
 *
 * Se usa para decidir si se puede caer a la simulación. Si Supabase SÍ
 * está configurado pero el viaje no se guardó, es un error de verdad y
 * hay que avisarlo: simular ahí engaña al usuario.
 */
export function haySupabase() {
  return Boolean(
    window.ALL_CANCUN_SUPABASE_URL && window.ALL_CANCUN_SUPABASE_ANON_KEY
  );
}

export const ESTADO = {
  SOLICITADO: "solicitado",
  ACEPTADO: "aceptado",
  EN_CAMINO: "en_camino",
  A_BORDO: "a_bordo",
  COMPLETADO: "completado",
  CANCELADO: "cancelado",
};

/** Código de 4 dígitos que el pasajero le dice al conductor al subir. */
function codigoAbordaje() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Crea el viaje. Devuelve { viaje, error }.
 *
 * El precio se guarda en CENTAVOS, igual que en el resto de la base.
 * `tipo` usa el enum tipo_vehiculo; el mototaxi es 'mototaxi'.
 */
export async function crearViaje({
  origen,
  destino,
  precio,
  ofrecido = null,
  sugerido = null,
  notas = null,
  tipo = "mototaxi",
}) {
  const supabase = await getSupabase();
  if (!supabase) {
    traza("[viaje]", "crear: sin supabase (modo demo)", {
      origen: origen?.name || null,
      destino: destino?.name || null,
    });
    return { viaje: null, error: null }; // sin Supabase: modo demo
  }

  const { data: sesion } = await supabase.auth.getSession();
  const clienteId = sesion?.session?.user?.id || null;
  if (!clienteId) {
    /* Este es el caso que antes pasaba desapercibido: la app pedía un
       viaje sin sesión y no se guardaba nada. Ahora queda la huella. */
    traza("[viaje]", "crear: SIN SESIÓN (no se guarda)", {
      origen: origen?.name || `lat ${origen?.lat}, lng ${origen?.lng}`,
      destino: destino?.name || `lat ${destino?.lat}, lng ${destino?.lng}`,
      precio,
      tieneSupabase: true,
    });
    return { viaje: null, error: null }; // sin sesión: modo demo
  }

  traza("[viaje]", "crear: enviando", {
    cliente: clienteId.slice(0, 8) + "…",
    origen: origen?.name || null,
    destino: destino?.name || null,
    precio,
    tipo,
    centavos: Math.round(Number(precio || 0) * 100),
  });

  const { data, error } = await supabase
    .from("viajes")
    .insert({
      cliente_id: clienteId,
      estado: ESTADO.SOLICITADO,
      tipo,
      origen_texto: String(origen?.name || "Origen").slice(0, 200),
      origen_lat: origen?.lat ?? null,
      origen_lng: origen?.lng ?? null,
      destino_texto: String(destino?.name || "Destino").slice(0, 200),
      destino_lat: destino?.lat ?? null,
      destino_lng: destino?.lng ?? null,
      precio_centavos: Math.round(Number(precio || 0) * 100),
      /* La oferta se guarda aparte del precio para que el conductor (y el
         panel) puedan ver de un vistazo cuánto ofreció el pasajero por
         encima de la tarifa sugerida. */
      ofrecido_centavos: ofrecido ? Math.round(Number(ofrecido) * 100) : null,
      tarifa_sugerida_centavos: sugerido ? Math.round(Number(sugerido) * 100) : null,
      moneda: "MXN",
      notas: notas ? String(notas).slice(0, 500) : null,
      codigo_abordaje: codigoAbordaje(),
    })
    .select("id, estado, codigo_abordaje, precio_centavos, solicitado_en")
    .maybeSingle();

  if (error) {
    traza("[viaje]", "crear: ERROR", {
      mensaje: error.message,
      codigo: error.code,
      detalles: error.details,
      pista: error.hint,
    });
    return { viaje: null, error: error.message };
  }

  traza("[viaje]", "crear: OK", {
    viajeId: data.id,
    estado: data.estado,
    codigo: data.codigo_abordaje,
    centavos: data.precio_centavos,
  });

  return { viaje: data || null, error: null };
}

/**
 * Escucha el viaje hasta que un conductor lo tome.
 *
 * `onCambio(fila)` recibe la fila cada vez que cambia: primero
 * `solicitado`, luego `aceptado` con `conductor_id` puesto.
 *
 * Devuelve la función para dejar de escuchar.
 */
export async function esperarConductor(viajeId, onCambio) {
  const supabase = await getSupabase();
  if (!supabase || !viajeId) return () => {};

  const suscrito = Date.now();
  traza("[rt]", "suscribiendo viaje", { viajeId });

  const canal = supabase
    .channel(`viaje-${viajeId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "viajes",
        filter: `id=eq.${viajeId}`,
      },
      (payload) => {
        const fila = payload?.new;
        traza("[rt]", "UPDATE recibido", {
          viajeId,
          esperaMs: Date.now() - suscrito,
          estado: fila?.estado || null,
          conductor: fila?.conductor_id ? fila.conductor_id.slice(0, 8) + "…" : null,
        });
        if (fila) onCambio(fila);
      }
    )
    .subscribe((estado, err) => {
      /* Si el canal falla (Realtime apagado en Supabase), el polling de
         respaldo tarda en traer al conductor. Aquí queda el motivo. */
      traza("[rt]", "canal:" + estado, {
        viajeId,
        error: err?.message || null,
      });
    });

  return () => {
    traza("[rt]", "cerrando canal", { viajeId, ms: Date.now() - suscrito });
    try {
      supabase.removeChannel(canal);
    } catch {
      /* canal ya cerrado */
    }
  };
}

/** Relee el viaje. Sirve de respaldo si Realtime no está activado. */
export async function leerViaje(viajeId) {
  const supabase = await getSupabase();
  if (!supabase || !viajeId) return { viaje: null, error: null };

  const { data, error } = await supabase
    .from("viajes")
    .select(
      "id, estado, conductor_id, codigo_abordaje, precio_centavos, aceptado_en, " +
        "cancelado_en, cancelado_por, cancelado_motivo"
    )
    .eq("id", viajeId)
    .maybeSingle();

  if (error) {
    traza("[viaje]", "poll: ERROR", { viajeId, mensaje: error.message });
  } else if (data) {
    traza("[viaje]", "poll: ok", {
      viajeId,
      estado: data.estado,
      conductor: data.conductor_id ? data.conductor_id.slice(0, 8) + "…" : null,
    });
  }

  return { viaje: data || null, error: error?.message || null };
}

/** Cancela el viaje. Solo funciona si todavía no lo tomó un conductor. */
export async function cancelarViaje(viajeId, motivo = null) {
  const supabase = await getSupabase();
  if (!supabase || !viajeId) return { error: null };

  const { data: cancelado, error: errRpc } = await supabase.rpc("viaje_cancelar", {
    p_viaje_id: viajeId,
    p_motivo: motivo,
  });

  if (!errRpc) {
    traza("[viaje]", cancelado ? "cancelar: ok por RPC" : "cancelar: viaje ya cerrado", {
      viajeId,
    });
    return { error: null };
  }

  traza("[viaje]", "cancelar: RPC falló, update directo", {
    viajeId,
    mensaje: errRpc?.message || null,
  });

  const { error } = await supabase
    .from("viajes")
    .update({ estado: ESTADO.CANCELADO, cancelado_en: new Date().toISOString() })
    .eq("id", viajeId)
    .in("estado", [ESTADO.SOLICITADO, ESTADO.ACEPTADO]);

  return { error: error?.message || null };
}

/**
 * Lee los datos públicos del conductor asignado, para pintar su ficha.
 * Usa la vista `conductor_publico`, que no expone teléfono ni posición
 * exacta.
 */
export async function getConductorPublico(conductorId) {
  const supabase = await getSupabase();
  if (!supabase || !conductorId) return { conductor: null, error: null };

  const { data, error } = await supabase
    .from("conductor_publico")
    .select("*")
    .eq("id", conductorId)
    .maybeSingle();

  return { conductor: data || null, error: error?.message || null };
}
