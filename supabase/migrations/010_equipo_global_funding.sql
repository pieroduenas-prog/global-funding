-- Renombra la tabla del personal autorizado: staff → equipo_global_funding.
-- Solo hace falta si ejecutaste schema.sql antes de este cambio; si no, no hace nada.
do $$
begin
  if to_regclass('public.staff') is not null and to_regclass('public.equipo_global_funding') is null then
    alter table public.staff rename to equipo_global_funding;
  end if;
end $$;

create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.equipo_global_funding where user_id = auth.uid());
$$;
