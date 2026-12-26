-- Etapa 2: gravação atômica de agendamentos (preço e duração vêm do banco)
alter table salon_settings add column if not exists timezone text not null default 'America/Sao_Paulo';

create or replace function save_appointment(
  p_salon uuid, p_client uuid, p_professional uuid, p_starts timestamptz, p_services uuid[],
  p_discount numeric default 0, p_notes text default null, p_id uuid default null,
  p_deposit numeric default 0, p_method text default null, p_force boolean default false
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := p_id; v_count int; v_minutes int; v_price numeric; v_ends timestamptz;
  v_tz text; v_local timestamp; v_end_local timestamp; v_old jsonb := '{}';
begin
  if coalesce(cardinality(p_services),0) = 0 then raise exception 'Selecione ao menos um serviço'; end if;
  if p_id is not null then
    select coalesce(jsonb_object_agg(service_id, jsonb_build_object('p',price,'d',duration_min)),'{}')
      into v_old from appointment_services where appointment_id = p_id and salon_id = p_salon;
  end if;

  -- serviços já agendados mantêm o preço combinado
  select count(*), sum(coalesce((v_old->s.id::text->>'d')::int, s.duration_min) + s.buffer_min),
         sum(coalesce((v_old->s.id::text->>'p')::numeric, s.price))
    into v_count, v_minutes, v_price
    from services s where s.salon_id = p_salon and s.id = any(p_services);
  if v_count <> cardinality(p_services) then raise exception 'Serviço inválido'; end if;
  if coalesce(p_discount,0) > v_price then raise exception 'Desconto maior que o valor dos serviços'; end if;
  v_ends := p_starts + make_interval(mins => v_minutes);

  if exists (select 1 from professional_services where professional_id = p_professional)
     and exists (select 1 from unnest(p_services) x where not exists (
       select 1 from professional_services ps where ps.professional_id = p_professional and ps.service_id = x)) then
    raise exception 'Esta profissional não realiza todos os serviços escolhidos';
  end if;

  if not p_force and exists (select 1 from professional_schedules where professional_id = p_professional) then
    select coalesce((select timezone from salon_settings where salon_id = p_salon), 'America/Sao_Paulo') into v_tz;
    v_local := p_starts at time zone v_tz; v_end_local := v_ends at time zone v_tz;
    if v_local::date <> v_end_local::date or not exists (select 1 from professional_schedules h
        where h.professional_id = p_professional and h.weekday = extract(dow from v_local)
          and v_local::time >= h.starts and v_end_local::time <= h.ends) then
      raise exception 'Fora do horário de atendimento da profissional';
    end if;
  end if;

  if p_id is null then
    insert into appointments (salon_id, client_id, professional_id, starts_at, ends_at, discount, total, notes)
    values (p_salon, p_client, p_professional, p_starts, v_ends, coalesce(p_discount,0), v_price - coalesce(p_discount,0), p_notes)
    returning id into v_id;
  else
    update appointments set client_id = p_client, professional_id = p_professional, starts_at = p_starts,
      ends_at = v_ends, discount = coalesce(p_discount,0), total = v_price - coalesce(p_discount,0), notes = p_notes
    where id = p_id and salon_id = p_salon;
    if not found then raise exception 'Agendamento não encontrado'; end if;
    delete from appointment_services where appointment_id = p_id;
  end if;

  insert into appointment_services (salon_id, appointment_id, service_id, price, duration_min)
    select p_salon, v_id, s.id, coalesce((v_old->s.id::text->>'p')::numeric, s.price),
           coalesce((v_old->s.id::text->>'d')::int, s.duration_min)
    from services s where s.salon_id = p_salon and s.id = any(p_services);

  if coalesce(p_deposit,0) > 0 then
    if p_method is null then raise exception 'Informe a forma de pagamento do sinal'; end if;
    insert into payments (salon_id, appointment_id, method, amount, is_deposit, paid_at, description)
    values (p_salon, v_id, p_method, p_deposit, true, now(), 'Sinal');
  end if;
  return v_id;
end $$;
revoke execute on function save_appointment from public, anon;
grant execute on function save_appointment to authenticated;

-- Quem tem só a agenda própria também registra o pagamento dos seus atendimentos
drop policy if exists payments_own_read on payments;
drop policy if exists payments_own_insert on payments;
create policy payments_own_read on payments for select to authenticated
  using (has_perm(salon_id,'agenda_propria') and exists (select 1 from appointments a where a.id = appointment_id and a.professional_id = my_professional(a.salon_id)));
create policy payments_own_insert on payments for insert to authenticated
  with check (has_perm(salon_id,'agenda_propria') and exists (select 1 from appointments a where a.id = appointment_id and a.professional_id = my_professional(a.salon_id)));
