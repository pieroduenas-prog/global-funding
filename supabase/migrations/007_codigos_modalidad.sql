-- Global Funding · Folio de la ficha y códigos de inversión.
-- Ejecutar una vez en Supabase (SQL Editor), después de 006_cuenta_inicial.sql.
--
-- Esquema (Piero, dic. 2026): la individual y la mancomunada son MODALIDADES (a nombre de quién se invierte), no
-- inversiones efectivas. Ambas quedan listas para usar aunque el cliente nunca invierta. Códigos correlativos:
--   · GF01 + 6 dígitos (GF01000001…): folio de la ficha de cliente, asignado al enviarla. Es también el código de su
--     inversión individual.
--   · GF02 + 6 dígitos (GF02000001…): inversión mancomunada, asignado recién cuando todos los cotitulares la aceptaron.
-- Las operaciones (cada título valor emitido) se vincularán después desde el panel interno.
-- La columna cuentas.numero se mantiene como identificador interno.

create sequence if not exists public.codigo_gf01_seq;
create sequence if not exists public.codigo_gf02_seq;

alter table public.fichas_cliente add column if not exists folio text unique;
alter table public.cuentas add column if not exists codigo text unique;

-- Folio de la ficha: al dejar de ser borrador.
create or replace function public.fichas_asignar_folio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.folio is not null and new.folio is distinct from old.folio then
    raise exception 'El folio de la ficha no se puede cambiar';
  end if;
  if new.folio is null and new.estado <> 'borrador' then
    new.folio := 'GF01' || lpad(nextval('public.codigo_gf01_seq')::text, 6, '0');
  end if;
  return new;
end $$;

-- "a_" para que corra antes que los demás triggers BEFORE de la tabla.
drop trigger if exists a_fichas_folio on public.fichas_cliente;
create trigger a_fichas_folio before insert or update on public.fichas_cliente
  for each row execute function public.fichas_asignar_folio();

-- Código de la inversión: la individual toma el folio de su ficha; la mancomunada, GF02 cuando todos aceptaron.
create or replace function public.cuentas_asignar_codigo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.codigo is not null and new.codigo is distinct from old.codigo then
    raise exception 'El código de la inversión no se puede cambiar';
  end if;
  if new.codigo is null then
    if new.tipo = 'individual' then
      select folio into new.codigo from public.fichas_cliente where id = new.ficha_id;
    elsif new.estado <> 'pendiente_cotitulares' then
      new.codigo := 'GF02' || lpad(nextval('public.codigo_gf02_seq')::text, 6, '0');
    end if;
  end if;
  return new;
end $$;

drop trigger if exists cuentas_codigo on public.cuentas;
create trigger cuentas_codigo before insert or update on public.cuentas
  for each row execute function public.cuentas_asignar_codigo();

-- Lo que ya existe, en el orden en que se creó.
do $$
declare r record;
begin
  for r in select id from public.fichas_cliente where folio is null and estado <> 'borrador' order by created_at loop
    update public.fichas_cliente set folio = 'GF01' || lpad(nextval('public.codigo_gf01_seq')::text, 6, '0') where id = r.id;
  end loop;
  update public.cuentas k set codigo = f.folio from public.fichas_cliente f
   where k.codigo is null and k.tipo = 'individual' and f.id = k.ficha_id and f.folio is not null;
  for r in select id from public.cuentas where codigo is null and tipo = 'mancomunada' and estado <> 'pendiente_cotitulares' order by numero loop
    update public.cuentas set codigo = 'GF02' || lpad(nextval('public.codigo_gf02_seq')::text, 6, '0') where id = r.id;
  end loop;
end $$;
