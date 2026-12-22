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

-- 6. Tiempo real: lo que apunta uno le aparece al otro al momento
do $$ begin
  begin alter publication supabase_realtime add table public.gastos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.fijos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.presupuesto; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.ajustes; exception when duplicate_object then null; end;
end $$;

-- 7. Que la API se entere de los cambios al momento
notify pgrst, 'reload schema';
