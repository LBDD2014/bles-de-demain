-- v20.407 — ⚖️ Comparatif des prix fournisseurs + 🛒 liste de commande par site (16/12/2026, maquettes
-- comparatif-prix-mockup.html et commande-fournisseurs-mockup.html validées par Phil : « Oui, code les deux »).
-- Responsable achats : un code par site (« achats_local », « achats_veigne », « achats_tours », « achats_saint-avertin »),
-- réglé dans BackOffice → Codes et accès ; il voit les prix d'achat et la liste de commande de SON site, jamais les marges.
-- Nom de compte = boutique_id en minuscules, tout ce qui n'est pas lettre / chiffre devient « - » (lbdd_auth_email) :
-- achats_saint-avertin → achats-saint-avertin@lbdd.app → lbdd_compte() = 'achats-saint-avertin'.

-- 1) un prix peut être « bloqué » (garanti par le fournisseur) jusqu'à une date
alter table public.ft_prix_achat add column if not exists bloque_jusquau date;

-- 2) fournisseurs : franco, jours de livraison, façon de commander
alter table public.ach_fournisseurs add column if not exists franco numeric;      -- € HT minimum sans frais de port
alter table public.ach_fournisseurs add column if not exists livraison text;      -- « livre le mardi et le vendredi »
alter table public.ach_fournisseurs add column if not exists canal text;          -- mail / whatsapp / telephone / sur_place

-- 3) liste habituelle de chaque site : une ligne par matière, quantité en kg / L / pièces
create table if not exists public.ach_listes (
  id text primary key default gen_random_uuid()::text,
  site text not null,
  ingredient_id text not null,
  qte numeric,                 -- quantité habituelle (kg, L ou pièces, l'unité de la matière)
  fournisseur text,            -- fournisseur choisi d'habitude (null = le moins cher)
  position integer,
  maj_le timestamptz default now(),
  maj_par text,
  unique (site, ingredient_id)
);
-- 4) commandes passées : une par site × fournisseur × envoi
create table if not exists public.ach_commandes (
  id text primary key default gen_random_uuid()::text,
  site text not null,
  societe text,
  fournisseur text not null,
  lignes jsonb not null default '[]'::jsonb,   -- [{ingredient_id, nom, colis, contenu, unite, prix_colis, montant, raison}]
  total_ht numeric,
  canal text,
  commande_par text,
  commande_le timestamptz default now()
);
alter table public.ach_listes enable row level security;
alter table public.ach_commandes enable row level security;
grant select, insert, update, delete on public.ach_listes to authenticated;
grant select, insert, update on public.ach_commandes to authenticated;

drop policy if exists ach_listes_acces on public.ach_listes;
create policy ach_listes_acces on public.ach_listes for all to authenticated
  using (lbdd_compte() in ('backoffice','master') or lbdd_compte() = 'achats-' || site)
  with check (lbdd_compte() in ('backoffice','master') or lbdd_compte() = 'achats-' || site);
drop policy if exists ach_commandes_acces on public.ach_commandes;
create policy ach_commandes_acces on public.ach_commandes for all to authenticated
  using (lbdd_compte() in ('backoffice','master') or lbdd_compte() = 'achats-' || site)
  with check (lbdd_compte() in ('backoffice','master') or lbdd_compte() = 'achats-' || site);

-- 5) le responsable achats lit les prix d'achat (pas les marges, pas les prix « entre nous »)
drop policy if exists ft_achats_lecture on public.ft_prix_achat;
create policy ft_achats_lecture on public.ft_prix_achat for select to authenticated using (lbdd_compte() like 'achats-%');

-- 6) codes des responsables achats : lisibles seulement depuis le BackOffice / maître
drop policy if exists codes_equipe on public.boutique_codes;
create policy codes_equipe on public.boutique_codes for all to anon, authenticated
  using ((boutique_id <> all (array['master','backoffice','communication','recettes','allergenes']) and boutique_id not like 'achats\_%')
         or lbdd_compte() = any (array['master','backoffice']))
  with check ((boutique_id <> all (array['master','backoffice','communication','recettes','allergenes']) and boutique_id not like 'achats\_%')
         or lbdd_compte() = any (array['master','backoffice']));

-- 7) correction v20.406 : les comptes des chefs s'appellent « veigne-pat-chef » et « local-tour-chef » (tirets)
do $$ declare t text; begin
  foreach t in array array['ft_recettes','ft_lignes','ft_compositions','ft_produits'] loop
    execute format('drop policy if exists ft_ecriture on public.%I', t);
    execute format('create policy ft_ecriture on public.%I for all to authenticated using (lbdd_compte() = any (array[''backoffice'',''master'',''communication'',''recettes'',''veigne-pat-chef'',''local-tour-chef''])) with check (lbdd_compte() = any (array[''backoffice'',''master'',''communication'',''recettes'',''veigne-pat-chef'',''local-tour-chef'']))', t);
  end loop;
end $$;

-- Vérification : select column_name from information_schema.columns where table_name = 'ach_fournisseurs' and column_name in ('franco','livraison','canal');
--               select count(*) from ach_listes; select count(*) from ach_commandes;
