-- Figuras animadas de los ejercicios (diciembre 2026).
-- Ejecutar UNA vez en Supabase > SQL Editor si la base se creó antes de esta actualización.
-- Agrega la columna donde se guarda la figura elegida por la entrenadora.
-- Vacía (null) = la web elige la figura sola según el nombre del ejercicio.
alter table public.exercises add column if not exists anim text;
