-- Avisos por mail + botón de WhatsApp (diciembre 2026).
-- Ejecutar UNA vez en Supabase → SQL Editor → New query → Run. Se puede correr de nuevo sin problema.

-- Mail real de cada alumna (para los avisos). Es distinto del usuario con el que entra a la web.
alter table public.profiles add column if not exists email text;

-- El historial de avisos ahora guarda por dónde salió cada uno: 'email' o 'whatsapp'.
alter table public.messages add column if not exists channel text not null default 'whatsapp';
create index if not exists messages_student_type_idx on public.messages (student_id, type, created_at desc);
