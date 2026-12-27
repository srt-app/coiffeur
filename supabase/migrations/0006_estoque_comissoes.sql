alter table commission_rules add column if not exists scope text not null default 'servico' check (scope in ('servico','produto'));
alter table commission_rules drop constraint if exists commission_rules_professional_id_service_id_product_id_key;
create unique index if not exists commission_rules_one on commission_rules (professional_id, scope, service_id, product_id) nulls not distinct;

-- Comissão calculada no fim da transação, já com os serviços definitivos
create or replace function calc_commission() returns trigger language plpgsql security definer set search_path = public as $$
declare a appointments; v numeric;
begin
  select * into a from appointments where id = new.id;
  if not found or exists (select 1 from commissions where appointment_id = a.id and paid_at is not null) then return null; end if;
  delete from commissions where appointment_id = a.id;
  if a.status <> 'concluido' then return null; end if;
  select round(sum(case r.kind when 'fixo' then r.value
      else s.price * (a.total / nullif(a.total + a.discount, 0)) * r.value / 100 end), 2) into v
  from appointment_services s
  cross join lateral (select kind, value from commission_rules c
    where c.professional_id = a.professional_id and c.scope = 'servico' and (c.service_id = s.service_id or c.service_id is null)
    order by c.service_id nulls last limit 1) r
  where s.appointment_id = a.id;
  if v > 0 then insert into commissions (salon_id, professional_id, appointment_id, amount) values (a.salon_id, a.professional_id, a.id, v); end if;
  return null;
end $$;
drop trigger if exists appointments_commission on appointments;
create constraint trigger appointments_commission after insert or update on appointments
  deferrable initially deferred for each row execute function calc_commission();

-- Movimentação de estoque; venda também gera entrada no caixa e comissão
create or replace function move_stock(s uuid, p_product uuid, p_kind text, p_qty numeric,
  p_price numeric default null, p_method text default null, p_professional uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare p products; mov uuid; unit numeric; v numeric;
begin
  if not has_perm(s,'estoque') then raise exception 'Sem permissão para o estoque'; end if;
  select * into p from products where id = p_product and salon_id = s for update;
  if not found then raise exception 'Produto não encontrado'; end if;
  if p_qty <= 0 then raise exception 'Quantidade inválida'; end if;
  if p_kind <> 'entrada' and p_qty > p.quantity then raise exception 'Estoque insuficiente'; end if;
  unit := coalesce(p_price, p.price);
  insert into stock_movements (salon_id, product_id, kind, quantity, unit_price)
    values (s, p.id, p_kind, p_qty, case when p_kind = 'venda' then unit end) returning id into mov;
  if p_kind = 'venda' and unit * p_qty > 0 then
    if p_method is null then raise exception 'Informe a forma de pagamento'; end if;
    insert into payments (salon_id, method, amount, paid_at, description) values (s, p_method, round(unit * p_qty, 2), now(), 'Venda: ' || p.name);
    select round(case kind when 'fixo' then value * p_qty else unit * p_qty * value / 100 end, 2) into v
      from commission_rules where salon_id = s and professional_id = p_professional and scope = 'produto' and product_id is null;
    if v > 0 then insert into commissions (salon_id, professional_id, stock_movement_id, amount) values (s, p_professional, mov, v); end if;
  end if;
end $$;

-- Quita as comissões pendentes e lança a despesa no Financeiro
create or replace function pay_commissions(s uuid, p_professional uuid, p_method text) returns void
language plpgsql security definer set search_path = public as $$
declare total numeric; who text;
begin
  if not has_perm(s,'comissoes') then raise exception 'Sem permissão para comissões'; end if;
  select name into who from professionals where id = p_professional and salon_id = s;
  with paid as (update commissions set paid_at = now() where salon_id = s and professional_id = p_professional and paid_at is null returning amount)
  select sum(amount) into total from paid;
  if total > 0 then
    insert into expenses (salon_id, description, category, amount, due_date, paid_at, method)
    values (s, 'Comissão: ' || who, 'comissao', total, (now() at time zone 'America/Sao_Paulo')::date, now(), p_method);
  end if;
end $$;
revoke execute on function move_stock, pay_commissions from public, anon;
grant execute on function move_stock, pay_commissions to authenticated;
