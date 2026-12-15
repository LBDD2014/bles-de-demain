-- v20.402 — Remise sur les commandes clients (Spéciales / carte de la fête), 15/12/2026
-- Phil : « rajouter 5 % 10 % 15 % 20 % de remise sur la prise de commande, juste au-dessus de À régler / Réglé / Acompte ».
-- special_orders.total = ce que le client paie (après remise) ; remise_pct = la remise appliquée (null = aucune).
-- Sans risque : une colonne en plus, rien n'est modifié.

alter table public.special_orders
  add column if not exists remise_pct numeric;

alter table public.special_orders
  drop constraint if exists special_orders_remise_pct_check;
alter table public.special_orders
  add constraint special_orders_remise_pct_check check (remise_pct is null or (remise_pct > 0 and remise_pct < 100));

-- Vérification : doit renvoyer une ligne « remise_pct »
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'special_orders' and column_name = 'remise_pct';
