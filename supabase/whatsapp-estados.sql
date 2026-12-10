-- Estado de entrega de los WhatsApp (entregado / leído / falló), informado por Meta.
-- Ejecutar UNA vez en Supabase → SQL Editor. Se puede correr de nuevo sin problema.
alter table public.messages add column if not exists status_at timestamptz;
create index if not exists messages_wa_message_id_idx on public.messages (wa_message_id);

-- Los mensajes viejos del modo prueba figuraban como "sent": se marcan como simulados.
update public.messages set status = 'simulado' where wa_message_id = 'dry-run' and status = 'sent';
