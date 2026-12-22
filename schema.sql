-- Gastos de casa · Iván y Alicia
-- Pega TODO este archivo en Supabase > SQL Editor > New query y pulsa "Run".
-- Se puede ejecutar más de una vez sin perder datos (por ejemplo, al actualizar la app).

-- 1. Quién es quién (solo dos plazas: ivan y alicia)
create table if not exists public.miembros (
  user_id uuid primary key references auth.users(id) on delete cascade,
  persona text not null unique check (persona in ('ivan','alicia')),
  creado timestamptz not null default now()
);

create or replace function public.es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.miembros where user_id = auth.uid());
$$;

create or replace function public.plazas_ocupadas() returns setof text
language sql stable security definer set search_path = public as $$
  select persona from public.miembros;
$$;
grant execute on function public.plazas_ocupadas() to authenticated;

-- 2. Movimientos: gastos, pagos entre vosotros (saldar) y aportaciones al bote
create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'gasto',
  concepto text not null,
  importe numeric(10,2) not null check (importe > 0),
  fecha date not null default current_date,
  categoria text,
  pagador text check (pagador in ('ivan','alicia','bote')),
  pct_ivan int not null default 50 check (pct_ivan between 0 and 100),
  de text check (de in ('ivan','alicia')),
  a text check (a in ('ivan','alicia')),
  fijo_id uuid,
  nota text,
  creado_por uuid default auth.uid() references auth.users(id) on delete set null,
  creado timestamptz not null default now(),
  editado timestamptz
);
create index if not exists gastos_fecha_idx on public.gastos (fecha desc);

-- 2b. Permitir movimientos de ahorro (versión 3 de la app)
alter table public.gastos drop constraint if exists gastos_tipo_check;
alter table public.gastos add constraint gastos_tipo_check check (tipo in ('gasto','pago','aporte','ahorro'));

-- 2c. Foto del ticket (ruta dentro del almacén privado "tickets")
alter table public.gastos add column if not exists foto text;

-- 3. Gastos fijos que se repiten cada mes
create table if not exists public.fijos (
  id uuid primary key default gen_random_uuid(),
  concepto text not null,
  importe numeric(10,2) not null check (importe > 0),
  categoria text not null,
  pagador text not null check (pagador in ('ivan','alicia','bote')),
  pct_ivan int not null default 50 check (pct_ivan between 0 and 100),
  dia int not null default 1 check (dia between 1 and 31),
  creado timestamptz not null default now()
);

-- 4. Presupuesto mensual por categoría
create table if not exists public.presupuesto (
  categoria text primary key,
  importe numeric(10,2) not null default 0 check (importe >= 0),
  editado timestamptz not null default now()
);

-- 4b. Ajustes compartidos (p. ej. el punto desde el que se cuenta el saldo al "Empezar de cero")
create table if not exists public.ajustes (
  clave text primary key,
  valor jsonb,
  editado timestamptz not null default now()
);

-- 4c. Móviles que reciben avisos, y claves internas que solo puede leer la función "avisos"
create table if not exists public.suscripciones (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  persona text not null check (persona in ('ivan','alicia')),
  p256dh text not null,
  auth text not null,
  creado timestamptz not null default now()
);
create table if not exists public.interno (
  clave text primary key,
  valor text not null
);
insert into public.interno (clave, valor)
  values ('cron', gen_random_uuid()::text || gen_random_uuid()::text) on conflict (clave) do nothing;
alter table public.suscripciones enable row level security;
alter table public.interno enable row level security;
drop policy if exists "mis moviles" on public.suscripciones;
create policy "mis moviles" on public.suscripciones for all to authenticated
  using (user_id = auth.uid() and public.es_miembro()) with check (user_id = auth.uid() and public.es_miembro());

-- 4d. Apuntar sin abrir la app (Siri y Apple Pay)
-- atajos: la clave de cada móvil, guardada solo como huella. bandeja: pagos por revisar, que solo ve quien pagó.
create table if not exists public.atajos (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  persona text not null check (persona in ('ivan','alicia')),
  hash text not null unique,
  creado timestamptz not null default now()
);
create table if not exists public.bandeja (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  concepto text not null,
  importe numeric(10,2) not null check (importe > 0),
  fecha date not null default current_date,
  creado timestamptz not null default now()
);
alter table public.atajos enable row level security;
alter table public.bandeja enable row level security;
drop policy if exists "mi atajo" on public.atajos;
create policy "mi atajo" on public.atajos for all to authenticated
  using (user_id = auth.uid() and public.es_miembro()) with check (user_id = auth.uid() and public.es_miembro());
drop policy if exists "mi bandeja" on public.bandeja;
create policy "mi bandeja" on public.bandeja for all to authenticated
  using (user_id = auth.uid() and public.es_miembro()) with check (user_id = auth.uid() and public.es_miembro());

-- 5. Seguridad: solo vosotros dos veis y tocáis los datos
alter table public.miembros enable row level security;
alter table public.gastos enable row level security;
alter table public.fijos enable row level security;
alter table public.presupuesto enable row level security;
alter table public.ajustes enable row level security;

drop policy if exists "ver miembros" on public.miembros;
create policy "ver miembros" on public.miembros for select to authenticated
  using (public.es_miembro() or user_id = auth.uid());

drop policy if exists "reclamar plaza" on public.miembros;
create policy "reclamar plaza" on public.miembros for insert to authenticated
  with check (user_id = auth.uid() and not public.es_miembro());

drop policy if exists "gastos de la casa" on public.gastos;
create policy "gastos de la casa" on public.gastos for all to authenticated
  using (public.es_miembro()) with check (public.es_miembro());

drop policy if exists "fijos de la casa" on public.fijos;
create policy "fijos de la casa" on public.fijos for all to authenticated
  using (public.es_miembro()) with check (public.es_miembro());

drop policy if exists "presupuesto de la casa" on public.presupuesto;
create policy "presupuesto de la casa" on public.presupuesto for all to authenticated
  using (public.es_miembro()) with check (public.es_miembro());

drop policy if exists "ajustes de la casa" on public.ajustes;
create policy "ajustes de la casa" on public.ajustes for all to authenticated
  using (public.es_miembro()) with check (public.es_miembro());

-- 5b. Permisos de acceso desde la app. Supabase ya no los da solos a las tablas nuevas:
-- sin esto sale "permission denied for table ...". Qué filas ve cada uno lo deciden las reglas de arriba.
grant usage on schema public to authenticated;
grant select, insert on public.miembros to authenticated;
grant select, insert, update, delete on public.gastos, public.fijos, public.presupuesto, public.ajustes to authenticated;
grant execute on function public.es_miembro() to authenticated;
grant select, insert, update, delete on public.suscripciones, public.atajos, public.bandeja to authenticated;
revoke all on public.interno from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.miembros, public.gastos, public.fijos, public.presupuesto,
  public.ajustes, public.suscripciones, public.interno, public.atajos, public.bandeja to service_role;

-- 6. Tiempo real: lo que apunta uno le aparece al otro al momento
do $$ begin
  begin alter publication supabase_realtime add table public.gastos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.fijos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.presupuesto; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.bandeja; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.ajustes; exception when duplicate_object then null; end;
end $$;

-- 6b. Almacén privado para las fotos de los tickets: solo lo abrís vosotros dos
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('tickets', 'tickets', false, 5242880, array['image/jpeg'])
    on conflict (id) do update set public = false;
  drop policy if exists "tickets de la casa" on storage.objects;
  create policy "tickets de la casa" on storage.objects for all to authenticated
    using (bucket_id = 'tickets' and public.es_miembro())
    with check (bucket_id = 'tickets' and public.es_miembro());
exception when others then raise warning 'Fotos sin configurar: %', sqlerrm;
end $$;

-- 6c. Avisos diarios (hacia las 9-10 de la mañana): llama a la función "avisos"
do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.schedule('avisos-diarios', '0 8 * * *', $job$
    select net.http_post(
      url := 'https://swdmavsecqsgjcfbfltu.supabase.co/functions/v1/avisos',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-clave', (select valor from public.interno where clave = 'cron')),
      body := '{"tipo":"diario"}'::jsonb);
  $job$);
exception when others then raise warning 'Avisos diarios sin configurar: %', sqlerrm;
end $$;

-- 7. Que la API se entere de los cambios al momento
notify pgrst, 'reload schema';
