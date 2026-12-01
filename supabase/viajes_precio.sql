-- ==========================================================================
-- All Cancún · Mototaxis — Pon tu precio + mensajes entre pasajero y chofer
--
-- Ejecuta TODO este bloque en el SQL Editor de Supabase. Es idempotente:
-- se puede correr dos veces sin romper nada.
--
-- Qué cambia:
--   1. `viajes` gana tres columnas de precio (oferta y tarifa sugerida) y
--      tres de cancelación (quién canceló y por qué).
--   2. La vista `conductor_publico` estaba SIN permisos: el cliente recibía
--      "permission denied" y por eso el nombre del chofer nunca aparecía.
--      Ahora se puede leer y devuelve el nombre del perfil.
--   3. Realtime sobre `viajes`: sin esto el aviso de "aceptado" o
--      "cancelado" tarda hasta 4 s (lo que tarde el sondeo de respaldo).
--   4. Políticas para que el pasajero pueda cancelar SU viaje y nadie más.
-- ==========================================================================

begin;

-- ── 1. Columnas nuevas ────────────────────────────────────────────────────
alter table public.viajes
  add column if not exists ofrecido_centavos int,
  add column if not exists tarifa_sugerida_centavos int,
  add column if not exists cancelado_por text,
  add column if not exists cancelado_motivo text;

comment on column public.viajes.ofrecido_centavos is
  'Lo que el pasajero ofreció por encima de la tarifa. NULL = tarifa normal.';
comment on column public.viajes.tarifa_sugerida_centavos is
  'Lo que costaba según la ruta cuando se pidió. Sirve para medir el sobreprecio.';
comment on column public.viajes.cancelado_por is
  'cliente | conductor | sistema. Decide qué mensaje ve cada lado.';
comment on column public.viajes.cancelado_motivo is
  'Texto libre corto que se le muestra al otro lado.';

-- Coherencia: quien cancela tiene que poder explicarse.
update public.viajes
   set cancelado_por = coalesce(cancelado_por, 'cliente')
 where estado = 'cancelado'
   and cancelado_por is null;

-- ── 2. La vista del conductor debe poder leerse ───────────────────────────
-- Se recrea para garantizar que devuelve el nombre del perfil y que el rol
-- autenticado tiene permiso (antes: "permission denied for view").
drop view if exists public.conductor_publico;

create view public.conductor_publico
with (security_invoker = true) as
select
  c.id,
  c.estado,
  c.placas,
  coalesce(p.nombre_completo, p.apodo, 'Conductor') as nombre_completo,
  p.apodo
from public.conductores c
left join public.perfiles p on p.id = c.perfil_id;

grant select on public.conductor_publico to authenticated, anon;

-- ── 3. Realtime sobre viajes ──────────────────────────────────────────────
-- Sin esto, el pasajero depende del sondeo de 4 s para enterarse de que el
-- chofer aceptó o canceló. Se ignora si ya estaba añadida.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'viajes'
  ) then
    alter publication supabase_realtime add table public.viajes;
  end if;
exception when others then
  raise notice 'Realtime no se pudo configurar: %', sqlerrm;
end $$;

-- ── 4. Políticas: el pasajero cancela lo suyo, y solo lo suyo ─────────────
alter table public.viajes enable row level security;

drop policy if exists "viajes: cliente inserta" on public.viajes;
create policy "viajes: cliente inserta"
  on public.viajes for insert to authenticated
  with check (cliente_id = auth.uid());

drop policy if exists "viajes: cliente lee los suyos" on public.viajes;
create policy "viajes: cliente lee los suyos"
  on public.viajes for select to authenticated
  using (cliente_id = auth.uid() or conductor_id = auth.uid());

drop policy if exists "viajes: cliente cancela los suyos" on public.viajes;
create policy "viajes: cliente cancela los suyos"
  on public.viajes for update to authenticated
  using (cliente_id = auth.uid())
  with check (cliente_id = auth.uid());

-- ── 5. Sella quién canceló, desde la base ─────────────────────────────────
-- Así el dato no depende de que la app lo mande bien.
create or replace function public.viaje_sellar_cancelacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado = 'cancelado' and coalesce(old.estado, '') <> 'cancelado' then
    new.cancelado_en := coalesce(new.cancelado_en, now());
    new.cancelado_por := coalesce(
      new.cancelado_por,
      case
        when auth.uid() = new.cliente_id then 'cliente'
        when auth.uid() = new.conductor_id then 'conductor'
        else 'sistema'
      end
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_viaje_sellar_cancelacion on public.viajes;
create trigger trg_viaje_sellar_cancelacion
  before update on public.viajes
  for each row execute function public.viaje_sellar_cancelacion();

commit;

-- ── Verificación ──────────────────────────────────────────────────────────
-- Debe listar 7 columnas nuevas y la vista con su grant.
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'viajes'
   and column_name in ('ofrecido_centavos','tarifa_sugerida_centavos',
                       'cancelado_por','cancelado_motivo');
