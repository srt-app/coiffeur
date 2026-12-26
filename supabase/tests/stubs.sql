-- Simula o mínimo do Supabase em um Postgres comum (só para testes)
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to authenticated, anon;
grant all on storage.objects to authenticated;
