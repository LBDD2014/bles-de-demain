-- ============================================================================
-- v20.375 — Fiches techniques, étape 3 : produits vendus reliés aux fiches (12/12/2026)
-- Phil : composition (recettes / matières avec un poids par pièce), étiquette Brother ingrédients + allergènes,
-- affiche A4 allergènes par boutique, impression par les boutiques.
--   · ft_compositions : un produit de l'app (products.id, TEXT) = des lignes « recette OU matière + grammes par pièce » ;
--   · ft_produits : ce qui va sur l'étiquette (dénomination, poids net, jours de conservation, conservation).
-- Lecture : comptes connectés (les tablettes impriment) ; écriture : BackOffice / maître. Rien pour la clé publique.
-- Sans risque : 2 tables nouvelles, rien d'existant modifié. À lancer AVANT la mise en ligne de la v20.375.
-- ============================================================================

create table if not exists public.ft_compositions (
  id text primary key,
  product_id text not null,                              -- products.id (TEXT)
  recette_id text references public.ft_recettes(id) on delete cascade,
  ingredient_id text,                                    -- fab_ingredients.id
  grammes numeric,                                       -- poids de ce composant dans UNE pièce
  position integer default 0
);
create index if not exists ft_compositions_produit on public.ft_compositions (product_id);

create table if not exists public.ft_produits (
  product_id text primary key,                           -- products.id (TEXT)
  denomination text,                                     -- nom sur l'étiquette (sinon nom du produit)
  poids_net_g numeric,
  dlc_jours integer,                                     -- à consommer avant = fabrication + N jours
  conservation text,                                     -- « À conserver au frais (0-4 °C) »…
  maj_le timestamptz not null default now(),
  maj_par text
);

alter table public.ft_compositions enable row level security;
alter table public.ft_produits enable row level security;
revoke all on public.ft_compositions, public.ft_produits from anon;
grant select, insert, update, delete on public.ft_compositions, public.ft_produits to authenticated;
do $$
declare t text;
begin
  foreach t in array array['ft_compositions', 'ft_produits'] loop
    execute format('drop policy if exists ft_lecture on public.%I', t);
    execute format('drop policy if exists ft_ecriture on public.%I', t);
    execute format('create policy ft_lecture on public.%I for select to authenticated using (true)', t);
    execute format('create policy ft_ecriture on public.%I for all to authenticated using (public.lbdd_compte() in (''backoffice'', ''master'')) with check (public.lbdd_compte() in (''backoffice'', ''master''))', t);
  end loop;
end $$;

-- Vérification : 2 lignes attendues
select tablename, count(*) regles from pg_policies where tablename in ('ft_compositions', 'ft_produits') group by 1 order by 1;

-- Retour arrière : drop table if exists public.ft_compositions; drop table if exists public.ft_produits;
