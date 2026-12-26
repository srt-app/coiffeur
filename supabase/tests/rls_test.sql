\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');
create function public.expect_fail(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'OK bloqueado: % (%)', label, sqlerrm; return; end;
  raise exception 'FALHA: % foi permitido', label;
end $$;
create function public.expect(cond boolean, label text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALHA: %', label; end if; raise notice 'OK: %', label; end $$;
grant execute on all functions in schema public to authenticated;

set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000a';
select create_salon('Salão A') as sa \gset
insert into clients (salon_id,name) values (:'sa','Maria') returning id as ca \gset
insert into professionals (salon_id,name) values (:'sa','Bia') returning id as pa \gset
insert into appointments (salon_id,client_id,professional_id,starts_at,ends_at) values (:'sa',:'ca',:'pa','2027-01-04 10:00-03','2027-01-04 11:00-03');
select expect_fail(format($f$insert into appointments (salon_id,client_id,professional_id,starts_at,ends_at) values (%L,%L,%L,'2027-01-04 10:30-03','2027-01-04 11:30-03')$f$, :'sa',:'ca',:'pa'), 'conflito de horário');
select expect_fail(format($f$insert into schedule_blocks (salon_id,professional_id,starts_at,ends_at) values (%L,%L,'2027-01-04 09:00-03','2027-01-04 10:30-03')$f$, :'sa',:'pa'), 'bloqueio sobre agendamento');
select expect((select count(*) = 8 from service_categories), 'categorias padrão');
select expect_fail($$select create_salon('Outro')$$, 'segundo salão');

set app.uid = '00000000-0000-0000-0000-00000000000b';
select create_salon('Salão B') as sb \gset
select expect((select count(*) from clients) = 0, 'B não vê clientes de A');
select expect((select count(*) from salons) = 1, 'B só vê o próprio salão');
select expect((select count(*) from appointments) = 0, 'B não vê agenda de A');
select expect_fail(format($f$insert into clients (salon_id,name) values (%L,'Invasora')$f$, :'sa'), 'gravar no salão alheio');
select expect_fail(format($f$insert into appointments (salon_id,client_id,professional_id,starts_at,ends_at) values (%L,%L,%L,'2027-02-01 10:00-03','2027-02-01 11:00-03')$f$, :'sb',:'ca',:'pa'), 'referência cruzada entre salões');
select expect_fail(format($f$insert into salon_members (salon_id,user_id) values (%L,auth.uid())$f$, :'sa'), 'auto-inclusão em salão alheio');
select expect_fail(format($f$insert into storage.objects values ('branding', %L)$f$, :'sa'||'/logo.png'), 'upload na pasta alheia');

set app.uid = '00000000-0000-0000-0000-00000000000a';
insert into salon_members (salon_id,user_id,permissions) values (:'sa','00000000-0000-0000-0000-00000000000c','{agenda_propria}');
insert into expenses (salon_id,description,amount) values (:'sa','Aluguel',100);
set app.uid = '00000000-0000-0000-0000-00000000000c';
select expect((select count(*) from expenses) = 0, 'equipe sem permissão não vê despesas');
select expect((select count(*) from appointments) = 0, 'agenda própria oculta a de outras');
update salon_members set permissions = '{financeiro}' where user_id = auth.uid();
select expect((select permissions = '{agenda_propria}' from salon_members where user_id = auth.uid()), 'não eleva a própria permissão');
reset role;
set role anon;
select expect_fail('select * from clients', 'anônimo sem acesso');
