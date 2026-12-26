-- Parte 3: salões só usam o sistema depois de liberados pela desenvolvedora
create table if not exists platform_admins (user_id uuid primary key references auth.users on delete cascade);
create table if not exists platform_contact (id boolean primary key default true check (id), whatsapp text);
create table if not exists salon_access (
  salon_id uuid primary key references salons on delete cascade,
  status text not null default 'pendente' check (status in ('pendente','ativo','bloqueado')),
  paid_until date,
  created_at timestamptz not null default now()
);
-- Sem políticas: ninguém lê ou grava direto, apenas pelas funções abaixo
alter table platform_admins enable row level security;
alter table platform_contact enable row level security;
alter table salon_access enable row level security;
revoke all on platform_admins, platform_contact, salon_access from anon, authenticated;

-- Quem já tinha salão continua liberado
insert into salon_access (salon_id, status) select id, 'ativo' from salons on conflict do nothing;

create or replace function new_salon_access() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into salon_access (salon_id) values (new.id); return new; end $$;
drop trigger if exists salon_access_new on salons;
create trigger salon_access_new after insert on salons for each row execute function new_salon_access();

create or replace function salon_active(s uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from salon_access where salon_id = s and status = 'ativo'
    and (paid_until is null or paid_until >= (now() at time zone 'America/Sao_Paulo')::date))
$$;

create or replace function has_perm(s uuid, variadic perms text[] default '{}') returns boolean
language sql stable security definer set search_path = public as $$
  select salon_active(s) and exists (select 1 from salon_members m
    where m.salon_id = s and m.user_id = auth.uid() and m.active
      and (m.role = 'owner' or cardinality(perms) = 0 or m.permissions && perms))
$$;

-- Mesmo bloqueada, a pessoa vê o nome do próprio salão na tela de aviso
drop policy if exists salons_read on salons;
create policy salons_read on salons for select to authenticated using (
  exists (select 1 from salon_members m where m.salon_id = salons.id and m.user_id = auth.uid() and m.active));

create or replace function is_platform_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid())
$$;

create or replace function my_access(s uuid) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('active', salon_active(s), 'status', a.status, 'paid_until', a.paid_until,
    'admin', is_platform_admin(), 'contact', (select whatsapp from platform_contact))
  from salon_access a where a.salon_id = s
    and exists (select 1 from salon_members m where m.salon_id = s and m.user_id = auth.uid() and m.active)
$$;

create or replace function admin_salons() returns table (
  id uuid, name text, email text, phone text, status text, paid_until date, active boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Acesso restrito'; end if;
  return query select s.id, s.name, u.email::text, coalesce(s.whatsapp, s.phone), a.status, a.paid_until, salon_active(s.id), s.created_at
    from salons s join salon_access a on a.salon_id = s.id
    left join salon_members m on m.salon_id = s.id and m.role = 'owner'
    left join auth.users u on u.id = m.user_id
    order by a.status = 'pendente' desc, s.name;
end $$;

create or replace function admin_set_access(s uuid, action text) returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not is_platform_admin() then raise exception 'Acesso restrito'; end if;
  if action = 'dias30' then
    -- soma ao prazo que ainda resta
    update salon_access set status = 'ativo', paid_until = greatest(coalesce(paid_until, today), today) + 30 where salon_id = s;
  elsif action = 'sem_prazo' then update salon_access set status = 'ativo', paid_until = null where salon_id = s;
  elsif action = 'bloquear' then update salon_access set status = 'bloqueado' where salon_id = s;
  else raise exception 'Ação inválida';
  end if;
end $$;

create or replace function admin_set_contact(phone text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Acesso restrito'; end if;
  insert into platform_contact (id, whatsapp) values (true, phone) on conflict (id) do update set whatsapp = excluded.whatsapp;
end $$;

revoke execute on function my_access, admin_salons, admin_set_access, admin_set_contact, is_platform_admin, salon_active from public, anon;
grant execute on function my_access, admin_salons, admin_set_access, admin_set_contact, is_platform_admin, salon_active to authenticated;
