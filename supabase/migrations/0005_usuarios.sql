alter table salon_members add column if not exists name text, add column if not exists email text;
alter table salon_members drop constraint if exists salon_members_permissions_check;
alter table salon_members add constraint salon_members_permissions_check check (permissions <@ array[
  'agenda','agenda_propria','agenda_incluir','agenda_alterar','agenda_cancelar',
  'clientes','clientes_incluir','clientes_alterar','clientes_excluir',
  'financeiro','profissionais','servicos','estoque','comissoes','relatorios','marketing','configuracoes']);

create table if not exists salon_invites (
  email text primary key, salon_id uuid not null references salons on delete cascade,
  name text not null, permissions text[] not null default '{}'
);
alter table salon_invites enable row level security;
revoke all on salon_invites from anon, authenticated;
grant select, delete on salon_invites to authenticated;
drop policy if exists invites_owner on salon_invites;
create policy invites_owner on salon_invites for all to authenticated using (has_perm(salon_id,'__owner'));

create or replace function invite_member(s uuid, p_email text, p_name text, p_perms text[]) returns void
language plpgsql security definer set search_path = public as $$
declare mail text := lower(trim(p_email));
begin
  if not has_perm(s,'__owner') then raise exception 'Apenas a proprietária pode convidar'; end if;
  if exists (select 1 from auth.users u join salon_members m on m.user_id = u.id where lower(u.email) = mail)
     or exists (select 1 from salon_invites where email = mail and salon_id <> s) then
    raise exception 'Este e-mail já está em uso no sistema';
  end if;
  insert into salon_invites values (mail, s, trim(p_name), p_perms)
  on conflict (email) do update set name = excluded.name, permissions = excluded.permissions;
end $$;

-- Chamada no login de quem ainda não tem salão: aceita o convite do próprio e-mail confirmado
create or replace function join_salon() returns text language plpgsql security definer set search_path = public as $$
declare i salon_invites; mail text;
begin
  if exists (select 1 from salon_members where user_id = auth.uid()) then
    return case when exists (select 1 from salon_members where user_id = auth.uid() and active) then 'joined' else 'inactive' end;
  end if;
  select lower(email) into mail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  select * into i from salon_invites where email = mail;
  if not found then return null; end if;
  insert into salon_members (salon_id, user_id, role, permissions, name, email)
    values (i.salon_id, auth.uid(), 'staff', i.permissions, i.name, i.email);
  delete from salon_invites where email = mail;
  return 'joined';
end $$;
revoke execute on function invite_member, join_salon from public, anon;
grant execute on function invite_member, join_salon to authenticated;

-- Agenda: ver, incluir, alterar, cancelar
drop policy if exists appointments_all on appointments;
drop policy if exists appointments_read on appointments;
drop policy if exists appointments_insert on appointments;
drop policy if exists appointments_update on appointments;
create policy appointments_read on appointments for select to authenticated using (
  has_perm(salon_id,'agenda') or (has_perm(salon_id,'agenda_propria') and professional_id = my_professional(salon_id)));
create policy appointments_insert on appointments for insert to authenticated with check (has_perm(salon_id,'agenda_incluir'));
create policy appointments_update on appointments for update to authenticated
  using (has_perm(salon_id,'agenda_alterar','agenda_cancelar')) with check (has_perm(salon_id,'agenda_alterar','agenda_cancelar'));

create or replace function check_appointment_perm() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('cancelado','nao_compareceu') then
    if not has_perm(old.salon_id,'agenda_cancelar') then raise exception 'Sem permissão para cancelar'; end if;
  elsif not has_perm(old.salon_id,'agenda_alterar') then raise exception 'Sem permissão para alterar';
  end if;
  if (to_jsonb(new) - 'status') <> (to_jsonb(old) - 'status') and not has_perm(old.salon_id,'agenda_alterar') then
    raise exception 'Sem permissão para alterar';
  end if;
  return new;
end $$;
drop trigger if exists appointments_perm on appointments;
create trigger appointments_perm before update on appointments for each row execute function check_appointment_perm();

drop policy if exists appsvc_write on appointment_services;
drop policy if exists appsvc_insert on appointment_services;
drop policy if exists appsvc_delete on appointment_services;
-- created_at = now(): quem só inclui adiciona serviços apenas ao agendamento que está criando
create policy appsvc_insert on appointment_services for insert to authenticated with check (
  has_perm(salon_id,'agenda_alterar') or (has_perm(salon_id,'agenda_incluir')
    and exists (select 1 from appointments a where a.id = appointment_id and a.created_at = now())));
create policy appsvc_delete on appointment_services for delete to authenticated using (has_perm(salon_id,'agenda_alterar'));

drop policy if exists schedule_blocks_write on schedule_blocks;
create policy schedule_blocks_write on schedule_blocks for all to authenticated
  using (has_perm(salon_id,'agenda_alterar','profissionais')) with check (has_perm(salon_id,'agenda_alterar','profissionais'));

drop policy if exists payments_read on payments;
create policy payments_read on payments for select to authenticated using (
  has_perm(salon_id,'financeiro','relatorios') or (appointment_id is not null and has_perm(salon_id,'agenda')));
drop policy if exists payments_insert on payments;
create policy payments_insert on payments for insert to authenticated with check (
  has_perm(salon_id,'financeiro') or (appointment_id is not null and has_perm(salon_id,'agenda_incluir','agenda_alterar')));

-- Clientes: ver, incluir, alterar, excluir
drop policy if exists clients_write on clients;
drop policy if exists clients_insert on clients;
drop policy if exists clients_update on clients;
drop policy if exists clients_delete on clients;
create policy clients_insert on clients for insert to authenticated with check (has_perm(salon_id,'clientes_incluir'));
create policy clients_update on clients for update to authenticated
  using (has_perm(salon_id,'clientes_alterar')) with check (has_perm(salon_id,'clientes_alterar'));
create policy clients_delete on clients for delete to authenticated using (has_perm(salon_id,'clientes_excluir'));

drop policy if exists client_photos_write on client_photos;
drop policy if exists photos_insert on client_photos;
drop policy if exists photos_delete on client_photos;
create policy photos_insert on client_photos for insert to authenticated with check (has_perm(salon_id,'clientes_incluir','clientes_alterar'));
create policy photos_delete on client_photos for delete to authenticated using (has_perm(salon_id,'clientes_excluir'));

drop policy if exists photos_rw on storage.objects;
drop policy if exists photo_files_read on storage.objects;
drop policy if exists photo_files_add on storage.objects;
drop policy if exists photo_files_remove on storage.objects;
create policy photo_files_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and file_perm(name,'clientes','profissionais'));
create policy photo_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and file_perm(name,'clientes_incluir','clientes_alterar','profissionais'));
create policy photo_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and file_perm(name,'clientes_excluir','profissionais'));
