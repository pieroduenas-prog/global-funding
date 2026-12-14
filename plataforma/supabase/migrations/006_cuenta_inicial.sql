-- Global Funding · La ficha de cliente abre la cuenta individual.
-- Ejecutar una vez en Supabase (SQL Editor), después de 005_actualizaciones.sql.
--
-- Esquema (Piero, dic. 2026): todo se llena en la ficha inicial, incluida la cuenta (apoderado, inversión y cuentas
-- bancarias). Al enviar la ficha se crea su cuenta individual, que queda firmada junto con la ficha (Keynua).
-- Desde la plataforma el cliente solo abre cuentas mancomunadas (con código al correo, como antes).

alter table public.cuentas add column if not exists inicial boolean not null default false;
create unique index if not exists cuentas_inicial_ficha_idx on public.cuentas (ficha_id) where inicial;

-- Solo los datos de la cuenta que vienen en la ficha.
create or replace function public.datos_cuenta_de_ficha(p jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) || '{"tipo_titularidad": "individual"}'::jsonb
  from jsonb_each(coalesce(p, '{}'::jsonb))
  where key in ('tiene_apoderado', 'moneda_inversion', 'monto_pen', 'monto_usd', 'cuentas_bancarias') or key like 'apoderado\_%';
$$;

create or replace function public.fichas_cuenta_inicial() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_cuenta uuid;
begin
  if new.user_id is null or new.estado = 'borrador' then return new; end if;
  select id into v_cuenta from public.cuentas where ficha_id = new.id and inicial;
  if v_cuenta is null then
    insert into public.cuentas (abierta_por, ficha_id, tipo, estado, inicial, datos)
    values (new.user_id, new.id, 'individual', 'por_revisar', true, public.datos_cuenta_de_ficha(new.datos))
    returning id into v_cuenta;
    insert into public.cuenta_titulares (cuenta_id, orden, rol, tipo_documento, numero_documento, nombre, email, porcentaje,
                                         user_id, ficha_id, aceptado_at, constancia)
    values (v_cuenta, 0, 'titular', coalesce(new.tipo_documento, ''), coalesce(new.numero_documento, ''), new.nombre_completo, new.email, 100,
            new.user_id, new.id, now(), jsonb_build_object('metodo', 'ficha_cliente', 'email', new.email, 'ficha_id', new.id));
  else
    -- Si el cliente corrige su ficha (o actualiza sus datos), la cuenta inicial aún no activada toma los datos nuevos.
    update public.cuentas set datos = public.datos_cuenta_de_ficha(new.datos)
     where id = v_cuenta and estado in ('por_revisar', 'observada');
  end if;
  return new;
end $$;

drop trigger if exists fichas_cliente_cuenta_inicial on public.fichas_cliente;
create trigger fichas_cliente_cuenta_inicial after insert or update of datos, estado on public.fichas_cliente
  for each row execute function public.fichas_cuenta_inicial();

-- Desde la plataforma solo se agregan inversiones mancomunadas.
create or replace function public.abrir_cuenta_solo_mancomunada() returns trigger
language plpgsql as $$
begin
  if not new.inicial and new.tipo <> 'mancomunada' and not public.es_staff() then
    raise exception 'Desde la plataforma solo se agregan inversiones mancomunadas';
  end if;
  return new;
end $$;
drop trigger if exists cuentas_solo_mancomunada on public.cuentas;
create trigger cuentas_solo_mancomunada before insert on public.cuentas
  for each row execute function public.abrir_cuenta_solo_mancomunada();
