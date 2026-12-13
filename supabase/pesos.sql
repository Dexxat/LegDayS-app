-- LegDay · registro de pesos por ejercicio
-- Ejecutar una vez en Supabase > SQL Editor > New query (si ya corriste schema.sql antes de esta función).
-- Es seguro ejecutarlo más de una vez.

create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles on delete cascade,
  exercise text not null,                       -- nombre como aparece en la rutina
  exercise_key text generated always as (lower(btrim(exercise))) stored,
  weight numeric(6,2) not null check (weight > 0 and weight <= 1000),  -- en kg
  reps smallint check (reps is null or (reps between 1 and 200)),
  logged_on date not null,
  note text,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists weight_logs_student_ex_idx on public.weight_logs (student_id, exercise_key, logged_on desc);

alter table public.weight_logs enable row level security;
drop policy if exists "pesos propios o admin" on public.weight_logs;
create policy "pesos propios o admin" on public.weight_logs for select using (student_id = auth.uid() or public.is_admin());
-- Las escrituras se hacen desde el servidor con la clave de servicio,
-- después de verificar quién carga (la propia alumna o la entrenadora).
