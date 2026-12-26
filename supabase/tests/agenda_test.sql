\set ON_ERROR_STOP on
reset role; set role authenticated;
set app.uid = '00000000-0000-0000-0000-00000000000a';
select id as sa from salons \gset
select id as ca from clients limit 1 \gset
select id as pa from professionals limit 1 \gset
insert into services (salon_id,name,price,duration_min,buffer_min) values (:'sa','Corte',150,60,15) returning id as sv \gset
insert into professional_schedules (salon_id,professional_id,weekday,starts,ends) values (:'sa',:'pa',2,'09:00','18:00');
select save_appointment(:'sa',:'ca',:'pa','2027-01-05 10:00-03', array[:'sv']::uuid[], 10, 'obs', null, 50, 'pix') as ap \gset
select expect((select total = 140 and ends_at = '2027-01-05 11:15-03' from appointments where id = :'ap'), 'total e duração calculados no banco');
select expect((select count(*) = 1 from payments where appointment_id = :'ap' and is_deposit), 'sinal registrado');
update services set price = 200 where id = :'sv';
select save_appointment(:'sa',:'ca',:'pa','2027-01-05 14:00-03', array[:'sv']::uuid[], 0, null, :'ap');
select expect((select total = 150 from appointments where id = :'ap'), 'reagendar mantém preço combinado');
select expect_fail(format($f$select save_appointment(%L,%L,%L,'2027-01-05 17:30-03',array[%L]::uuid[])$f$, :'sa',:'ca',:'pa',:'sv'), 'fora do expediente');
select save_appointment(:'sa',:'ca',:'pa','2027-01-05 17:30-03', array[:'sv']::uuid[], p_force => true);
select expect_fail(format($f$select save_appointment(%L,%L,%L,'2027-01-05 14:30-03',array[%L]::uuid[])$f$, :'sa',:'ca',:'pa',:'sv'), 'conflito via função');
set app.uid = '00000000-0000-0000-0000-00000000000b';
select expect_fail(format($f$select save_appointment(%L,%L,%L,'2027-03-02 10:00-03',array[%L]::uuid[])$f$, :'sa',:'ca',:'pa',:'sv'), 'outro salão não agenda aqui');
set app.uid = '00000000-0000-0000-0000-00000000000a';
update salon_settings set messages = '{"lembrete":"oi"}' where salon_id = :'sa';
select expect((select messages->>'lembrete' = 'oi' from salon_settings where salon_id = :'sa'), 'modelos de mensagem salvos');
