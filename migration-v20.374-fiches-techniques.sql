-- ============================================================================
-- v20.374 — Fiches techniques, étape 1 : matières + recettes de base (12/12/2026, Phil : « Oui, option A »)
-- Option A : les fiches ont LEURS recettes ; Fabrication et le bilan bio (Bureau Veritas) ne bougent pas.
--   · matières = les ingrédients de Fabrication (fab_ingredients), partagés : on leur ajoute les
--     14 allergènes et le rendement après épluchage ; une matière créée depuis les fiches est marquée
--     fiches_seul (Fabrication ne l'affiche pas) ;
--   · ft_recettes / ft_lignes : recettes de référence (site null) et versions par boutique (site = veigne…,
--     parent_id = la référence) ; une ligne = une matière OU une sous-recette ;
--   · les 51 recettes actives de Fabrication sont copiées une fois comme références (fab_recette_id garde le lien) ;
--   · ft_sites : boutique → société (hypothèse du 12/12 : société 1 = Veigné, Le Local, St-Avertin, marchés,
--     livreur ; société 2 = Tours Grand Marché). Servira à séparer les prix d'achat (étape 2, après le verrou).
-- PAS de prix ici. Tables nouvelles fermées à la clé publique dès aujourd'hui : lecture pour les comptes
-- connectés, écriture pour les comptes backoffice / master seulement.
-- Sans risque : aucune table existante modifiée à part 3 colonnes vides ajoutées à fab_ingredients.
-- ============================================================================

-- 1. Matières : allergènes, rendement, origine
alter table public.fab_ingredients add column if not exists allergenes text[];
alter table public.fab_ingredients add column if not exists rendement_pct numeric;
alter table public.fab_ingredients add column if not exists fiches_seul boolean not null default false;

-- 2. Boutiques → sociétés
create table if not exists public.ft_sites (
  site text primary key,
  nom text not null,
  societe text not null
);
insert into public.ft_sites (site, nom, societe) values
  ('local', 'Le Local', 'societe_1'),
  ('veigne', 'Veigné', 'societe_1'),
  ('saint-avertin', 'St-Avertin', 'societe_1'),
  ('marche', 'Marchés', 'societe_1'),
  ('livreur', 'Livreur', 'societe_1'),
  ('tours', 'Tours Grand Marché', 'societe_2')
on conflict (site) do nothing;

-- 3. Recettes et lignes
create table if not exists public.ft_recettes (
  id text primary key,
  tenant_id uuid not null default '00000000-0000-0000-0000-000000000001',
  nom text not null,
  famille text not null default 'boulangerie',       -- boulangerie / patisserie / traiteur
  sous_cat text,
  rendement numeric,
  unite text default 'kg',                           -- kg, pièces, bac, kg de farine, L
  procede text,
  site text references public.ft_sites(site),        -- null = référence ; sinon version de cette boutique
  parent_id text references public.ft_recettes(id) on delete cascade,
  fab_recette_id bigint,                             -- copiée de cette recette de Fabrication
  actif boolean not null default true,
  maj_le timestamptz not null default now(),
  maj_par text
);
create unique index if not exists ft_recettes_version_unique on public.ft_recettes (parent_id, site) where site is not null;

create table if not exists public.ft_lignes (
  id text primary key,
  recette_id text not null references public.ft_recettes(id) on delete cascade,
  ingredient_id text,                                -- fab_ingredients.id
  sous_recette_id text references public.ft_recettes(id),
  quantite numeric,
  unite text default 'kg',
  note text,
  position integer default 0
);
create index if not exists ft_lignes_recette on public.ft_lignes (recette_id);

-- 4. Droits : rien pour la clé publique ; lecture pour les comptes connectés ; écriture BackOffice / maître
alter table public.ft_sites enable row level security;
alter table public.ft_recettes enable row level security;
alter table public.ft_lignes enable row level security;
revoke all on public.ft_sites, public.ft_recettes, public.ft_lignes from anon;
grant select on public.ft_sites to authenticated;
grant select, insert, update, delete on public.ft_recettes, public.ft_lignes to authenticated;
do $$
declare t text;
begin
  foreach t in array array['ft_sites', 'ft_recettes', 'ft_lignes'] loop
    execute format('drop policy if exists ft_lecture on public.%I', t);
    execute format('drop policy if exists ft_ecriture on public.%I', t);
    execute format('create policy ft_lecture on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['ft_recettes', 'ft_lignes'] loop
    execute format('create policy ft_ecriture on public.%I for all to authenticated using (public.lbdd_compte() in (''backoffice'', ''master'')) with check (public.lbdd_compte() in (''backoffice'', ''master''))', t);
  end loop;
end $$;

-- 5. Copie des recettes actives de Fabrication (une fois ; relancer ne recopie pas)
insert into public.ft_recettes (id, nom, famille, sous_cat, rendement, unite, procede, fab_recette_id, maj_par)
select 'fab_' || r.id,
       coalesce(p.nom, r.produit_id),
       case when p.categorie like 'patisserie%' then 'patisserie' else 'boulangerie' end,
       case p.categorie when 'pain' then 'Pains' when 'melange' then 'Mélanges' when 'viennoiserie' then 'Viennoiserie'
         when 'brioches_special' then 'Brioches' when 'patisserie_gros' then 'Gros gâteaux' when 'preparation' then 'Préparations'
         else coalesce(p.categorie, 'Autres') end,
       r.rendement_base, r.unite_base, r.procede, r.id, 'copie Fabrication'
from public.fab_recettes r
left join public.fab_produits p on p.id = r.produit_id
where r.actif
on conflict (id) do nothing;

insert into public.ft_lignes (id, recette_id, ingredient_id, quantite, unite, note, position)
select 'fab_' || l.id, 'fab_' || l.recette_id, l.ingredient_id, l.quantite, coalesce(l.unite, 'kg'), l.note,
       row_number() over (partition by l.recette_id order by l.id)
from public.fab_recette_lignes l
where exists (select 1 from public.ft_recettes f where f.id = 'fab_' || l.recette_id)
on conflict (id) do nothing;

-- Vérification : 3 lignes attendues (recettes copiées, lignes copiées, sociétés)
select 'recettes copiées' quoi, count(*)::text n from public.ft_recettes where fab_recette_id is not null
union all select 'lignes copiées', count(*)::text from public.ft_lignes
union all select 'boutiques', string_agg(site || '=' || societe, ', ') from public.ft_sites;

-- Retour arrière (ne touche ni Fabrication ni le bilan bio) :
-- drop table if exists public.ft_lignes; drop table if exists public.ft_recettes; drop table if exists public.ft_sites;
-- alter table public.fab_ingredients drop column if exists allergenes, drop column if exists rendement_pct, drop column if exists fiches_seul;
