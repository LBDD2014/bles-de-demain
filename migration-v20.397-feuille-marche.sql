-- v20.397 — Feuille de marché (Phil, 14/12/2026)
-- Tableau marché : cuisson par boutons (BC = bien cuit, PTC = pas trop cuit, le reste doré),
-- retour du marché et où il part (Veigné / St-Avertin = ajouté au Matin de ses Ventes le lendemain ;
-- Beaujardin = déduit du marché de Beaujardin qui suit Amboise).
-- Sans risque : trois colonnes ajoutées, rien n'est modifié ni supprimé.

alter table public.market_entries
  add column if not exists cuisson jsonb,          -- { "marche": {"bc":6,"ptc":40}, "commande": {...}, "commande_tranchee": {...} }
  add column if not exists retour numeric,         -- ce qui revient du marché (≠ pertes = ce qu'on jette)
  add column if not exists retour_dest text;       -- 'veigne' | 'saint-avertin' | 'beaujardin'

alter table public.market_entries drop constraint if exists market_entries_retour_dest_chk;
alter table public.market_entries
  add constraint market_entries_retour_dest_chk
  check (retour_dest is null or retour_dest in ('veigne', 'saint-avertin', 'beaujardin'));

-- Vérification
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'market_entries' and column_name in ('cuisson', 'retour', 'retour_dest');
