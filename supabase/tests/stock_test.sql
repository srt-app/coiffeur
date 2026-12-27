\set ON_ERROR_STOP on
reset role; set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000a';
select id as sa from salons \gset
select id as pa from professionals limit 1 \gset
select id as sv from services limit 1 \gset
select id as ca from clients limit 1 \gset
insert into commission_rules (salon_id,professional_id,kind,value) values (:'sa',:'pa','percentual',40);
insert into commission_rules (salon_id,professional_id,kind,value,scope) values (:'sa',:'pa','percentual',10,'produto');
select save_appointment(:'sa',:'ca',:'pa','2027-01-19 10:00-03', array[:'sv']::uuid[], 20) as ap \gset
update appointments set status = 'concluido' where id = :'ap';
select expect((select amount = 72 from commissions where appointment_id = :'ap'), 'comissão do serviço com desconto (40% de 180)');
update appointments set status = 'confirmado' where id = :'ap';
select expect((select count(*) = 0 from commissions where appointment_id = :'ap'), 'desfazer conclusão remove comissão');
update appointments set status = 'concluido' where id = :'ap';
insert into products (salon_id,name,price) values (:'sa','Óleo',50) returning id as pr \gset
select move_stock(:'sa',:'pr','entrada',5);
select move_stock(:'sa',:'pr','venda',2,null,'pix',:'pa');
select expect((select quantity = 3 from products where id = :'pr'), 'estoque baixa na venda');
select expect((select count(*) = 1 from payments where description = 'Venda: Óleo' and amount = 100), 'venda entra no caixa');
select expect_fail(format($f$select move_stock(%L,%L,'saida',10)$f$, :'sa', :'pr'), 'não fica negativo');
select pay_commissions(:'sa',:'pa','pix');
select expect((select amount = 82 from expenses where category = 'comissao'), 'pagamento vira despesa (72 + 10)');
set app.uid = '00000000-0000-0000-0000-00000000000b';
select expect_fail(format($f$select move_stock(%L,%L,'entrada',1)$f$, :'sa', :'pr'), 'outro salão não movimenta');
