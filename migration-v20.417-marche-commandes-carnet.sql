-- v20.417 — Commandes clients des marchés, lues sur la photo du carnet (Phil, 17/12/2026, « façon A »)
-- Une ligne = un produit commandé par un client pour un marché et un jour.
-- Les cases Cmd / Cmd 🔪 du Tableau marché (market_entries.commande / commande_tranchee + cuisson.commande)
-- deviennent la SOMME de ces lignes pour les produits qui en ont : la production lit toujours market_entries,
-- rien n'est compté deux fois. Pas de téléphone (au marché on ne le prend pas).
-- Sans risque : une table ajoutée, rien n'est modifié ni supprimé.

create table if not exists public.marche_commandes (
  id          text primary key,
  tenant_id   uuid not null default '00000000-0000-0000-0000-000000000001',
  market_id   text not null,                 -- 'amboise' | 'beaujardin'
  service_date date not null,
  client      text not null,
  product_id  text,                          -- fiche du marché (TEXT, convention LBDD) ; null = produit pas trouvé (texte libre)
  libelle     text,                          -- ce qui est écrit sur le carnet
  qty         numeric not null default 1,
  tranche     boolean not null default false,
  cuisson     text,                          -- 'bc' | 'ptc' | null (doré)
  note        text,                          -- « 7 cm », « 1 kg », « entier »…
  position    integer not null default 0,
  lot         text,                          -- une photo validée = un lot (pour retrouver ce qui vient d'une même page)
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint marche_commandes_cuisson_chk check (cuisson is null or cuisson in ('bc', 'ptc'))
);
create index if not exists marche_commandes_jour_idx on public.marche_commandes (market_id, service_date);

alter table public.marche_commandes enable row level security;
drop policy if exists lbdd_equipe_all on public.marche_commandes;
create policy lbdd_equipe_all on public.marche_commandes for all to authenticated using (true) with check (true);
-- Mode doux (comme market_entries) : la clé publique garde l'accès jusqu'au verrou (migration v20.289b, qui retire tout à anon)
drop policy if exists allow_all_marche_commandes on public.marche_commandes;
create policy allow_all_marche_commandes on public.marche_commandes for all to public using (true) with check (true);
grant select, insert, update, delete on public.marche_commandes to authenticated;
grant select, insert, update, delete on public.marche_commandes to anon;

-- Vérification
select count(*) as lignes, (select count(*) from pg_policies where tablename = 'marche_commandes') as regles from public.marche_commandes;
