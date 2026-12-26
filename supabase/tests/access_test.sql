\set ON_ERROR_STOP on
reset role;
alter table auth.users add column if not exists email text;
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000d');
insert into platform_admins values ('00000000-0000-0000-0000-00000000000a');
set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000a';
select expect((select count(*) = 1 from clients), 'salão que já existia segue liberado');
set app.uid = '00000000-0000-0000-0000-00000000000d';
select create_salon('Salão D') as sd \gset
select expect((select count(*) = 1 from salons), 'pendente vê o nome do salão');
select expect((my_access(:'sd')->>'status') = 'pendente', 'novo salão fica pendente');
select expect_fail(format($f$insert into clients (salon_id,name) values (%L,'Xis')$f$, :'sd'), 'pendente não grava');
select expect_fail(format($f$select admin_set_access(%L,'dias30')$f$, :'sd'), 'não se libera sozinha');
select expect_fail(format($f$update salon_access set status='ativo' where salon_id=%L$f$, :'sd'), 'não altera o acesso direto');
select expect_fail('select * from admin_salons()', 'não lista os salões');
set app.uid = '00000000-0000-0000-0000-00000000000a';
select admin_set_access(:'sd','dias30');
select expect((select count(*) = 3 from admin_salons()), 'admin vê todos');
set app.uid = '00000000-0000-0000-0000-00000000000d';
insert into clients (salon_id,name) values (:'sd','Liberada');
select expect((select count(*) = 1 from clients), 'liberada grava e só vê o seu');
reset role; update salon_access set paid_until = current_date - 2 where salon_id = :'sd'; set role authenticated;
select expect((select count(*) = 0 from clients), 'prazo vencido bloqueia');
