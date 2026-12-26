-- Modelos de mensagem do WhatsApp por salão
alter table salon_settings add column if not exists messages jsonb not null default '{}';
