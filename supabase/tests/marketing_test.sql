\set ON_ERROR_STOP on
reset role; set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000a';
select id as sa from salons \gset
select id as pa from professionals limit 1 \gset
select id as sv from services limit 1 \gset
select id as ca from clients limit 1 \gset
insert into loyalty_programs (salon_id,stamps_required,reward) values (:'sa',2,'Escova');
select save_appointment(:'sa',:'ca',:'pa','2027-02-02 10:00-03', array[:'sv']::uuid[]) as a1 \gset
select save_appointment(:'sa',:'ca',:'pa','2027-02-02 13:00-03', array[:'sv']::uuid[]) as a2 \gset
update appointments set status='concluido' where id = :'a1';
select expect_fail(format($f$select redeem_loyalty(%L,%L)$f$, :'sa', :'ca'), 'sem selos suficientes');
update appointments set status='concluido' where id = :'a2';
select expect((select stamps = 2 from loyalty_cards(:'sa') where client_id = :'ca'), 'selo por atendimento');
select redeem_loyalty(:'sa',:'ca');
select expect((select count(*) = 0 from loyalty_cards(:'sa')), 'resgate zera o cartão');
select expect((report(:'sa','2027-02-01','2027-02-28')->'resumo'->>'atendimentos')::int = 2, 'relatório do período');
set app.uid = '00000000-0000-0000-0000-00000000000b';
select expect_fail(format($f$select report(%L,'2027-02-01','2027-02-28')$f$, :'sa'), 'outro salão não vê o relatório');
