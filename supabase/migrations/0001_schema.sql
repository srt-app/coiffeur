-- Etapa 1: esquema multi-tenant completo, RLS e Storage
create extension if not exists btree_gist;

-- ===== Empresas e usuários =====
create table salons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  phone text, whatsapp text, instagram text, address text,
  logo_path text,
  created_at timestamptz not null default now()
);
create table salon_members (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'staff' check (role in ('owner','staff')),
  permissions text[] not null default '{}' check (permissions <@ array[
    'agenda','agenda_propria','clientes','financeiro','profissionais','servicos',
    'estoque','comissoes','relatorios','marketing','configuracoes']),
  active boolean not null default true,
  unique (salon_id, user_id)
);
create table salon_themes (
  salon_id uuid primary key references salons on delete cascade,
  primary_color text not null default '#8E5F62' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  secondary_color text not null default '#E9D8CC' check (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text not null default '#B39560' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  background_color text not null default '#FAF7F3' check (background_color ~ '^#[0-9A-Fa-f]{6}$')
);
create table salon_settings (
  salon_id uuid primary key references salons on delete cascade,
  opening_hours jsonb not null default '{}',
  holidays date[] not null default '{}',
  cancellation_policy text,
  commission_defaults jsonb not null default '{}'
);

-- ===== Cadastros =====
create table clients (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  name text not null check (length(trim(name)) > 1),
  phone text, email text, birth_date date, notes text, preferences text,
  is_vip boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (salon_id, id)
);
create table client_photos (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  client_id uuid not null,
  kind text not null check (kind in ('antes','depois')),
  path text not null,
  consent boolean not null check (consent),
  created_at timestamptz not null default now(),
  foreign key (salon_id, client_id) references clients (salon_id, id) on delete cascade
);
create table professionals (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  user_id uuid references auth.users on delete set null,
  name text not null, phone text, email text, photo_path text,
  specialties text[] not null default '{}',
  active boolean not null default true,
  unique (salon_id, id), unique (salon_id, user_id)
);
create table professional_schedules (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  professional_id uuid not null,
  weekday smallint not null check (weekday between 0 and 6),
  starts time not null, ends time not null check (ends > starts),
  foreign key (salon_id, professional_id) references professionals (salon_id, id) on delete cascade
);
create table service_categories (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  name text not null,
  unique (salon_id, id), unique (salon_id, name)
);
create table services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  category_id uuid,
  name text not null, description text,
  price numeric(12,2) not null default 0 check (price >= 0),
  duration_min int not null check (duration_min > 0),
  buffer_min int not null default 0 check (buffer_min >= 0),
  is_combo boolean not null default false,
  active boolean not null default true,
  unique (salon_id, id),
  foreign key (salon_id, category_id) references service_categories (salon_id, id)
);
create table combo_items (
  salon_id uuid not null references salons on delete cascade,
  combo_id uuid not null, service_id uuid not null,
  quantity int not null default 1 check (quantity > 0),
  primary key (combo_id, service_id),
  foreign key (salon_id, combo_id) references services (salon_id, id) on delete cascade,
  foreign key (salon_id, service_id) references services (salon_id, id)
);
create table professional_services (
  salon_id uuid not null references salons on delete cascade,
  professional_id uuid not null, service_id uuid not null,
  primary key (professional_id, service_id),
  foreign key (salon_id, professional_id) references professionals (salon_id, id) on delete cascade,
  foreign key (salon_id, service_id) references services (salon_id, id) on delete cascade
);
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  name text not null, phone text, email text, notes text,
  unique (salon_id, id)
);
create table products (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  supplier_id uuid,
  name text not null,
  cost numeric(12,2) not null default 0 check (cost >= 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  quantity numeric(12,3) not null default 0 check (quantity >= 0),
  min_quantity numeric(12,3) not null default 0 check (min_quantity >= 0),
  internal_use boolean not null default false,
  active boolean not null default true,
  unique (salon_id, id),
  foreign key (salon_id, supplier_id) references suppliers (salon_id, id)
);

-- ===== Agenda =====
create table appointments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  client_id uuid not null, professional_id uuid not null,
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'pendente' check (status in
    ('pendente','confirmado','aguardando','em_atendimento','concluido','cancelado','nao_compareceu')),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  notes text,
  created_at timestamptz not null default now(),
  unique (salon_id, id),
  foreign key (salon_id, client_id) references clients (salon_id, id),
  foreign key (salon_id, professional_id) references professionals (salon_id, id),
  constraint appointments_no_overlap exclude using gist (
    professional_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status not in ('cancelado','nao_compareceu'))
);
create table appointment_services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  appointment_id uuid not null, service_id uuid not null,
  price numeric(12,2) not null check (price >= 0),
  duration_min int not null check (duration_min > 0),
  foreign key (salon_id, appointment_id) references appointments (salon_id, id) on delete cascade,
  foreign key (salon_id, service_id) references services (salon_id, id)
);
create table schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  professional_id uuid not null,
  starts_at timestamptz not null, ends_at timestamptz not null check (ends_at > starts_at),
  kind text not null default 'bloqueio' check (kind in ('bloqueio','folga','intervalo','ferias')),
  reason text,
  foreign key (salon_id, professional_id) references professionals (salon_id, id) on delete cascade
);

-- ===== Financeiro =====
create table payments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  appointment_id uuid,
  description text,
  method text check (method in ('pix','dinheiro','debito','credito')),
  amount numeric(12,2) not null check (amount > 0),
  is_deposit boolean not null default false,
  status text not null default 'pago' check (status in ('pago','pendente')),
  due_date date, paid_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (salon_id, appointment_id) references appointments (salon_id, id)
);
create table expenses (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  supplier_id uuid,
  description text not null, category text,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null default current_date,
  paid_at timestamptz,
  method text check (method in ('pix','dinheiro','debito','credito')),
  foreign key (salon_id, supplier_id) references suppliers (salon_id, id)
);
create table cash_closings (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  period text not null check (period in ('dia','mes')),
  reference date not null,
  totals jsonb not null,
  closed_at timestamptz not null default now(),
  unique (salon_id, period, reference)
);
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  product_id uuid not null,
  kind text not null check (kind in ('entrada','saida','uso_interno','venda')),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2),
  notes text,
  created_at timestamptz not null default now(),
  unique (salon_id, id),
  foreign key (salon_id, product_id) references products (salon_id, id)
);
create table commission_rules (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  professional_id uuid not null, service_id uuid, product_id uuid,
  kind text not null check (kind in ('percentual','fixo')),
  value numeric(12,2) not null check (value >= 0 and (kind = 'fixo' or value <= 100)),
  check (service_id is null or product_id is null),
  unique nulls not distinct (professional_id, service_id, product_id),
  foreign key (salon_id, professional_id) references professionals (salon_id, id) on delete cascade,
  foreign key (salon_id, service_id) references services (salon_id, id) on delete cascade,
  foreign key (salon_id, product_id) references products (salon_id, id) on delete cascade
);
create table commissions (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  professional_id uuid not null, appointment_id uuid, stock_movement_id uuid,
  amount numeric(12,2) not null check (amount >= 0),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (salon_id, professional_id) references professionals (salon_id, id),
  foreign key (salon_id, appointment_id) references appointments (salon_id, id),
  foreign key (salon_id, stock_movement_id) references stock_movements (salon_id, id)
);

-- ===== Marketing =====
create table coupons (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  code text not null, kind text not null check (kind in ('percentual','fixo')),
  value numeric(12,2) not null check (value > 0),
  valid_until date, active boolean not null default true,
  unique (salon_id, code)
);
create table campaigns (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  kind text not null default 'promocao' check (kind in ('promocao','campanha')),
  title text not null, message text,
  starts_on date, ends_on date,
  created_at timestamptz not null default now()
);
create table loyalty_programs (
  salon_id uuid primary key references salons on delete cascade,
  stamps_required int not null default 10 check (stamps_required > 1),
  reward text not null, active boolean not null default true
);
create table loyalty_stamps (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  client_id uuid not null, appointment_id uuid,
  delta int not null default 1,
  created_at timestamptz not null default now(),
  foreign key (salon_id, client_id) references clients (salon_id, id) on delete cascade,
  foreign key (salon_id, appointment_id) references appointments (salon_id, id)
);

-- ===== Funções de acesso =====
create function has_perm(s uuid, variadic perms text[] default '{}') returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from salon_members m
    where m.salon_id = s and m.user_id = auth.uid() and m.active
      and (m.role = 'owner' or cardinality(perms) = 0 or m.permissions && perms))
$$;
create function my_professional(s uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from professionals where salon_id = s and user_id = auth.uid()
$$;

-- Cria salão + dona + padrões em uma única transação
create function create_salon(salon_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if exists (select 1 from salon_members where user_id = auth.uid() and role = 'owner') then
    raise exception 'Este usuário já possui um salão';
  end if;
  insert into salons (name) values (trim(salon_name)) returning id into sid;
  insert into salon_members (salon_id, user_id, role) values (sid, auth.uid(), 'owner');
  insert into salon_themes (salon_id) values (sid);
  insert into salon_settings (salon_id) values (sid);
  insert into service_categories (salon_id, name)
    select sid, unnest(array['Cabelo','Unhas','Sobrancelhas','Cílios','Maquiagem',
      'Depilação','Estética facial','Estética corporal']);
  return sid;
end $$;

-- Bloqueios x agendamentos (o lock por profissional evita corrida)
create function check_blocks() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.professional_id::text));
  if tg_table_name = 'appointments' then
    if new.status not in ('cancelado','nao_compareceu') and exists (select 1 from schedule_blocks b
        where b.professional_id = new.professional_id
        and tstzrange(b.starts_at,b.ends_at) && tstzrange(new.starts_at,new.ends_at)) then
      raise exception 'Horário bloqueado para esta profissional';
    end if;
  elsif exists (select 1 from appointments a
        where a.professional_id = new.professional_id and a.status not in ('cancelado','nao_compareceu')
        and tstzrange(a.starts_at,a.ends_at) && tstzrange(new.starts_at,new.ends_at)) then
    raise exception 'Já existe agendamento neste período';
  end if;
  return new;
end $$;
create trigger appointments_blocks before insert or update on appointments for each row execute function check_blocks();
create trigger blocks_appointments before insert or update on schedule_blocks for each row execute function check_blocks();

-- Estoque atualizado pelas movimentações (histórico imutável)
create function apply_stock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update products set quantity = quantity + case when new.kind = 'entrada' then new.quantity else -new.quantity end
    where id = new.product_id and salon_id = new.salon_id;
  return new;
end $$;
create trigger stock_apply after insert on stock_movements for each row execute function apply_stock();

create function keep_salon() returns trigger language plpgsql as $$
begin
  if new.salon_id <> old.salon_id then raise exception 'salon_id não pode ser alterado'; end if;
  return new;
end $$;

-- ===== RLS =====
alter table salons enable row level security;
create policy salons_read on salons for select to authenticated using (has_perm(id));
create policy salons_update on salons for update to authenticated
  using (has_perm(id,'configuracoes')) with check (has_perm(id,'configuracoes'));

alter table salon_members enable row level security;
create policy members_read on salon_members for select to authenticated
  using (user_id = auth.uid() or has_perm(salon_id,'__owner'));
create policy members_insert on salon_members for insert to authenticated
  with check (has_perm(salon_id,'__owner') and role = 'staff');
create policy members_update on salon_members for update to authenticated
  using (has_perm(salon_id,'__owner') and role = 'staff') with check (has_perm(salon_id,'__owner') and role = 'staff');
create policy members_delete on salon_members for delete to authenticated
  using (has_perm(salon_id,'__owner') and role = 'staff');

-- tabela, quem lê, quem grava ('*' = qualquer membro)
do $$
declare r record; rd text; wr text;
begin
  for r in select * from (values
    ('salon_themes','*','configuracoes'),
    ('salon_settings','*','configuracoes'),
    ('clients','clientes,agenda,agenda_propria,marketing,relatorios','clientes,agenda'),
    ('client_photos','clientes','clientes'),
    ('professionals','*','profissionais'),
    ('professional_schedules','*','profissionais'),
    ('service_categories','*','servicos'),
    ('services','*','servicos'),
    ('combo_items','*','servicos'),
    ('professional_services','*','servicos,profissionais'),
    ('suppliers','estoque,financeiro','estoque'),
    ('products','estoque,relatorios','estoque'),
    ('schedule_blocks','agenda,agenda_propria,profissionais','agenda,profissionais'),
    ('expenses','financeiro,relatorios','financeiro'),
    ('cash_closings','financeiro,relatorios','financeiro'),
    ('commission_rules','comissoes','comissoes'),
    ('commissions','comissoes,relatorios','comissoes'),
    ('coupons','marketing,agenda','marketing'),
    ('campaigns','marketing','marketing'),
    ('loyalty_programs','*','marketing'),
    ('loyalty_stamps','marketing,agenda,clientes','marketing,agenda')
  ) v(t, reads, writes) loop
    rd := case when r.reads = '*' then 'has_perm(salon_id)'
      else format('has_perm(salon_id, variadic %L::text[])', string_to_array(r.reads, ',')) end;
    wr := format('has_perm(salon_id, variadic %L::text[])', string_to_array(r.writes, ','));
    execute format('alter table %I enable row level security', r.t);
    execute format('create policy %I on %I for select to authenticated using (%s)', r.t||'_read', r.t, rd);
    execute format('create policy %I on %I for all to authenticated using (%s) with check (%s)', r.t||'_write', r.t, wr, wr);
    execute format('create trigger keep_salon before update on %I for each row execute function keep_salon()', r.t);
  end loop;
end $$;

-- Agenda: completa ou somente a própria
alter table appointments enable row level security;
create policy appointments_all on appointments for all to authenticated
  using (has_perm(salon_id,'agenda') or (has_perm(salon_id,'agenda_propria') and professional_id = my_professional(salon_id)))
  with check (has_perm(salon_id,'agenda') or (has_perm(salon_id,'agenda_propria') and professional_id = my_professional(salon_id)));
create policy appointments_reports on appointments for select to authenticated using (has_perm(salon_id,'relatorios','financeiro'));
alter table appointment_services enable row level security;
create policy appsvc_read on appointment_services for select to authenticated
  using (exists (select 1 from appointments a where a.id = appointment_id));
create policy appsvc_write on appointment_services for all to authenticated
  using (has_perm(salon_id,'agenda') or exists (select 1 from appointments a where a.id = appointment_id and a.professional_id = my_professional(a.salon_id) and has_perm(a.salon_id,'agenda_propria')))
  with check (has_perm(salon_id,'agenda') or exists (select 1 from appointments a where a.id = appointment_id and a.professional_id = my_professional(a.salon_id) and has_perm(a.salon_id,'agenda_propria')));

alter table payments enable row level security;
create policy payments_read on payments for select to authenticated using (has_perm(salon_id,'financeiro','agenda','relatorios'));
create policy payments_insert on payments for insert to authenticated with check (has_perm(salon_id,'financeiro','agenda'));
create policy payments_update on payments for update to authenticated using (has_perm(salon_id,'financeiro')) with check (has_perm(salon_id,'financeiro'));
create policy payments_delete on payments for delete to authenticated using (has_perm(salon_id,'financeiro'));

alter table stock_movements enable row level security;
create policy stock_read on stock_movements for select to authenticated using (has_perm(salon_id,'estoque','relatorios'));
create policy stock_insert on stock_movements for insert to authenticated with check (has_perm(salon_id,'estoque'));

do $$ declare t text; begin
  foreach t in array array['salon_members','appointments','appointment_services','payments'] loop
    execute format('create trigger keep_salon before update on %I for each row execute function keep_salon()', t);
  end loop;
end $$;

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on %I from anon', t.tablename);
    execute format('grant select, insert, update, delete on %I to authenticated', t.tablename);
    if t.tablename not in ('salons','salon_members','salon_themes','salon_settings','loyalty_programs','combo_items','professional_services') then
      execute format('create index on %I (salon_id)', t.tablename);
    end if;
  end loop;
end $$;
create index on salon_members (user_id);
create index on appointments (salon_id, starts_at);
revoke execute on function create_salon(text) from public, anon;
grant execute on function create_salon(text) to authenticated;

-- ===== Storage: arquivos em <salon_id>/arquivo =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('branding','branding',true, 2097152, array['image/png','image/jpeg','image/webp']),
  ('photos','photos',false, 5242880, array['image/png','image/jpeg','image/webp']);
create function file_perm(object_name text, variadic perms text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from salons s where s.id::text = split_part(object_name,'/',1) and has_perm(s.id, variadic perms))
$$;
create policy branding_rw on storage.objects for all to authenticated
  using (bucket_id = 'branding' and file_perm(name,'configuracoes'))
  with check (bucket_id = 'branding' and file_perm(name,'configuracoes'));
create policy photos_rw on storage.objects for all to authenticated
  using (bucket_id = 'photos' and file_perm(name,'clientes','profissionais'))
  with check (bucket_id = 'photos' and file_perm(name,'clientes','profissionais'));

-- Aniversariantes do dia (respeita o RLS de clients)
create function birthdays(s uuid, d date) returns table (id uuid, name text, phone text)
language sql stable security invoker set search_path = public as $$
  select c.id, c.name, c.phone from clients c
  where c.salon_id = s and c.active and to_char(c.birth_date,'MM-DD') = to_char(d,'MM-DD')
  order by c.name
$$;
