\set ON_ERROR_STOP on
reset role;
alter table auth.users add column if not exists email_confirmed_at timestamptz default now();
insert into auth.users (id,email) values ('00000000-0000-0000-0000-00000000000e','ana@x.com');
set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000a';
select id as sa from salons \gset
select invite_member(:'sa','Ana@x.com','Ana', '{agenda,agenda_incluir,clientes,clientes_incluir}');
set app.uid = '00000000-0000-0000-0000-00000000000e';
select expect(join_salon() = 'joined', 'funcionária entra pelo convite');
select id as pa from professionals limit 1 \gset
select id as sv from services limit 1 \gset
insert into clients (salon_id,name) values (:'sa','Nova da Ana') returning id as cl \gset
update clients set name = 'Mudou' where id = :'cl';
delete from clients where id = :'cl';
select expect((select name = 'Nova da Ana' from clients where id = :'cl'), 'inclui, mas não altera nem exclui cliente');
select save_appointment(:'sa',:'cl',:'pa','2027-01-12 10:00-03', array[:'sv']::uuid[], p_deposit => 10, p_method => 'pix') as ap \gset
select expect((select count(*) = 1 from appointments where id = :'ap'), 'inclui agendamento com sinal');
select expect_fail(format($f$select save_appointment(%L,%L,%L,'2027-01-12 14:00-03',array[%L]::uuid[],p_id=>%L)$f$, :'sa',:'cl',:'pa',:'sv',:'ap'), 'não reagenda');
update appointments set status = 'cancelado' where id = :'ap';
select expect((select status = 'pendente' from appointments where id = :'ap'), 'não cancela');
select expect((select count(*) = 0 from payments where appointment_id is null), 'não vê lançamentos avulsos');
select expect_fail(format($f$select invite_member(%L,'z@x.com','Z','{financeiro}')$f$, :'sa'), 'não convida');
set app.uid = '00000000-0000-0000-0000-00000000000a';
update salon_members set permissions = '{agenda,agenda_cancelar,clientes}' where email = 'ana@x.com';
set app.uid = '00000000-0000-0000-0000-00000000000e';
select expect_fail(format($f$update appointments set status='confirmado' where id=%L$f$, :'ap'), 'só cancela, não altera');
update appointments set status = 'cancelado' where id = :'ap';
select expect((select status = 'cancelado' from appointments where id = :'ap'), 'cancela quando permitido');
set app.uid = '00000000-0000-0000-0000-00000000000a';
update salon_members set active = false where email = 'ana@x.com';
set app.uid = '00000000-0000-0000-0000-00000000000e';
select expect(join_salon() = 'inactive' and (select count(*) = 0 from clients), 'desativada perde o acesso');
