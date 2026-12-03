-- OPTIONAL demo data so the dashboard is not empty on day one.
-- These clients and runs are FICTIONAL. Do not run this in a workspace that holds real client data.
-- To remove later:  delete from public.clients where name in ('Hillcrest Stays','Northwind Finance','Kite Motors','Saffron Foods');

insert into public.clients (name) values
  ('Hillcrest Stays'),('Northwind Finance'),('Kite Motors'),('Saffron Foods')
on conflict (name) do nothing;

insert into public.runs (client_id, name, run_date, row_count, pass_count, fails, cleared, mode, by_name)
select c.id, v.name, v.run_date::date, v.row_count, v.pass_count, v.fails::jsonb, true, 'ai', 'Demo data'
from (values
  ('Northwind Finance','Technical audit','2026-07-18',14,8,'{"C4":4,"C1":2}'),
  ('Hillcrest Stays','Blog QC sheet, July','2026-07-24',20,9,'{"C1":6,"C2":3,"C3":2}'),
  ('Kite Motors','Model pages audit','2026-07-30',12,9,'{"C3":2,"C1":1}'),
  ('Saffron Foods','Recipe hub QC','2026-08-12',10,5,'{"C1":3,"C5":2}'),
  ('Northwind Finance','Calculator pages QC','2026-08-22',12,8,'{"C4":3,"C1":1}'),
  ('Kite Motors','Blog QC sheet, August','2026-08-27',14,11,'{"C3":2,"C5":1}'),
  ('Hillcrest Stays','Blog QC sheet, August','2026-08-28',20,11,'{"C1":5,"C2":2,"C3":2}'),
  ('Northwind Finance','Blog QC sheet, September','2026-09-12',12,8,'{"C4":3,"C1":1}'),
  ('Saffron Foods','Category page audit','2026-09-16',12,8,'{"C1":2,"C5":2}'),
  ('Kite Motors','Dealer pages audit','2026-09-24',12,10,'{"C1":1,"C3":1}'),
  ('Hillcrest Stays','Blog QC sheet, September','2026-09-26',18,12,'{"C1":4,"C3":2}'),
  ('Kite Motors','Blog QC sheet, October','2026-10-09',14,13,'{"C3":1}'),
  ('Hillcrest Stays','Category page audit','2026-10-14',22,15,'{"C1":4,"C2":1,"C6":2}'),
  ('Northwind Finance','Loan pages QC','2026-10-17',15,12,'{"C4":2,"C5":1}'),
  ('Saffron Foods','Blog QC sheet, October','2026-10-21',12,9,'{"C1":2,"C5":1}'),
  ('Hillcrest Stays','Blog QC sheet, October','2026-10-30',16,10,'{"C1":3,"C2":2,"C6":1}'),
  ('Kite Motors','Blog QC sheet, November','2026-11-18',12,12,'{}'),
  ('Northwind Finance','Blog QC sheet, November','2026-11-20',10,6,'{"C4":4}'),
  ('Hillcrest Stays','Destination pages audit','2026-11-21',18,13,'{"C1":3,"C2":1,"C3":1}'),
  ('Saffron Foods','Blog QC sheet, November','2026-11-25',14,12,'{"C5":1,"C2":1}')
) as v(client, name, run_date, row_count, pass_count, fails)
join public.clients c on c.name = v.client;
