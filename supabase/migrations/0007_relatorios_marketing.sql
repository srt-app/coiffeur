-- Relatório do período, calculado no banco (sem limite de linhas)
create or replace function report(s uuid, d1 date, d2 date) returns json
language plpgsql stable security definer set search_path = public as $$
declare tz text; a timestamptz; b timestamptz;
begin
  if not has_perm(s,'relatorios') then raise exception 'Sem permissão para relatórios'; end if;
  select coalesce((select timezone from salon_settings where salon_id = s),'America/Sao_Paulo') into tz;
  a := d1::timestamp at time zone tz; b := (d2 + 1)::timestamp at time zone tz;
  return json_build_object(
    'resumo', json_build_object(
      'faturamento', (select coalesce(sum(amount),0) from payments where salon_id=s and status='pago' and paid_at>=a and paid_at<b),
      'despesas', (select coalesce(sum(amount),0) from expenses where salon_id=s and due_date between d1 and d2),
      'atendimentos', (select count(*) from appointments where salon_id=s and status='concluido' and starts_at>=a and starts_at<b),
      'cancelamentos', (select count(*) from appointments where salon_id=s and status='cancelado' and starts_at>=a and starts_at<b),
      'faltas', (select count(*) from appointments where salon_id=s and status='nao_compareceu' and starts_at>=a and starts_at<b)),
    'servicos', (select coalesce(json_agg(x),'[]') from (
      select v.name as nome, count(*) as quantidade, sum(i.price) as valor
      from appointment_services i join appointments p on p.id=i.appointment_id join services v on v.id=i.service_id
      where p.salon_id=s and p.status='concluido' and p.starts_at>=a and p.starts_at<b group by v.name order by 2 desc) x),
    'profissionais', (select coalesce(json_agg(x),'[]') from (
      select r.name as nome, count(p.id) as atendimentos, coalesce(sum(p.total),0) as valor,
        (select coalesce(sum(amount),0) from commissions c where c.professional_id=r.id and c.created_at>=a and c.created_at<b) as comissao
      from professionals r left join appointments p on p.professional_id=r.id and p.status='concluido' and p.starts_at>=a and p.starts_at<b
      where r.salon_id=s group by r.id, r.name order by 3 desc) x),
    'frequentes', (select coalesce(json_agg(x),'[]') from (
      select c.name as nome, count(*) as visitas, sum(p.total) as valor
      from appointments p join clients c on c.id=p.client_id
      where p.salon_id=s and p.status='concluido' and p.starts_at>=a and p.starts_at<b group by c.id, c.name order by 2 desc, 3 desc limit 20) x),
    'inativas', (select coalesce(json_agg(x),'[]') from (
      select c.name as nome, c.phone as telefone, (max(p.starts_at) at time zone tz)::date as ultima_visita
      from clients c join appointments p on p.client_id=c.id and p.status='concluido'
      where c.salon_id=s and c.active group by c.id, c.name, c.phone
      having max(p.starts_at) < now() - interval '60 days' order by 3) x),
    'produtos', (select coalesce(json_agg(x),'[]') from (
      select d.name as nome, sum(m.quantity) as quantidade, round(sum(m.quantity*m.unit_price),2) as valor
      from stock_movements m join products d on d.id=m.product_id
      where m.salon_id=s and m.kind='venda' and m.created_at>=a and m.created_at<b group by d.name order by 3 desc) x));
end $$;

-- Fidelidade: um selo por atendimento concluído
create unique index if not exists loyalty_one_per_visit on loyalty_stamps (appointment_id) where delta > 0;
create or replace function stamp_loyalty() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'concluido' and exists (select 1 from loyalty_programs where salon_id=new.salon_id and active) then
    insert into loyalty_stamps (salon_id, client_id, appointment_id) values (new.salon_id, new.client_id, new.id) on conflict do nothing;
  elsif new.status <> 'concluido' then
    delete from loyalty_stamps where appointment_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists appointments_loyalty on appointments;
create trigger appointments_loyalty after update of status on appointments for each row
  when (old.status is distinct from new.status) execute function stamp_loyalty();

drop policy if exists loyalty_stamps_write on loyalty_stamps;
create policy loyalty_stamps_write on loyalty_stamps for all to authenticated
  using (has_perm(salon_id,'marketing')) with check (has_perm(salon_id,'marketing'));

create or replace function loyalty_cards(s uuid) returns table (client_id uuid, name text, phone text, stamps int)
language sql stable security invoker set search_path = public as $$
  select c.id, c.name, c.phone, sum(l.delta)::int from loyalty_stamps l join clients c on c.id=l.client_id
  where l.salon_id=s group by c.id, c.name, c.phone having sum(l.delta) > 0 order by 4 desc, 2
$$;
create or replace function redeem_loyalty(s uuid, p_client uuid) returns void language plpgsql security definer set search_path = public as $$
declare need int;
begin
  if not has_perm(s,'marketing') then raise exception 'Sem permissão'; end if;
  perform pg_advisory_xact_lock(hashtext(p_client::text));
  select stamps_required into need from loyalty_programs where salon_id=s;
  if coalesce((select sum(delta) from loyalty_stamps where salon_id=s and client_id=p_client),0) < need then
    raise exception 'Ainda faltam selos';
  end if;
  insert into loyalty_stamps (salon_id, client_id, delta) values (s, p_client, -need);
end $$;
revoke execute on function report, loyalty_cards, redeem_loyalty from public, anon;
grant execute on function report, loyalty_cards, redeem_loyalty to authenticated;
