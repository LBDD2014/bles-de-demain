-- ============================================================================
-- v20.376 — Fiches techniques, étape 4 : 🤝 Fournisseur & clients (12/12/2026)
-- Phil : la société 1 livre Tours (société 2) et facture : % de remise par famille sur le prix de vente TTC,
-- base TTC ou HT modifiable, « même remise partout » possible ; les relevés déjà faits gardent leurs prix.
-- Flux comptés : réassorts du Local → Tours, pâtisserie Veigné → Tours, commandes spéciales de Tours faites ailleurs.
-- L'app sort un RELEVÉ mensuel (A4 + Excel) reporté dans l'outil de facturation : pas de numéro de facture ici.
--   · ic_clients  : un client interne (Tours ; la Scellerie viendra) ;
--   · ic_familles : remise % et TVA % par famille (catégorie produit) ;
--   · ic_prix     : prix « entre nous » tapé à la main (produits sans prix de vente : ingrédients, farine…) ;
--   · ic_releves  : relevé validé = lignes FIGÉES (jsonb), un par client et par mois.
-- Données financières : lecture ET écriture réservées aux comptes BackOffice / maître. Rien pour la clé publique,
-- rien pour les tablettes des boutiques. Sans risque : 4 tables nouvelles, rien d'existant modifié.
-- ============================================================================

create table if not exists public.ic_clients (
  id text primary key,
  nom text not null,
  site text,                                  -- boutique livrée (tours)
  societe_vendeur text not null default 'societe_1',
  societe_client text,
  base text not null default 'ttc',           -- ttc / ht : comment le relevé présente les prix
  actif boolean not null default true
);
insert into public.ic_clients (id, nom, site, societe_vendeur, societe_client)
values ('tours', 'Tours Grand Marché', 'tours', 'societe_1', 'societe_2')
on conflict (id) do nothing;

create table if not exists public.ic_familles (
  client_id text not null references public.ic_clients(id) on delete cascade,
  famille text not null,                      -- products.category (ou « speciales_sans_fiche »)
  remise_pct numeric not null default 0,
  tva_pct numeric not null default 5.5,
  primary key (client_id, famille)
);

create table if not exists public.ic_prix (
  client_id text not null references public.ic_clients(id) on delete cascade,
  product_id text not null,                   -- products.id (TEXT)
  prix numeric not null,                      -- prix TTC à la pièce, remise comprise
  maj_le timestamptz not null default now(),
  primary key (client_id, product_id)
);

create table if not exists public.ic_releves (
  id text primary key,                        -- <client>_<AAAA-MM>
  client_id text not null references public.ic_clients(id) on delete cascade,
  mois text not null,                         -- AAAA-MM
  base text not null default 'ttc',
  lignes jsonb not null,                      -- lignes figées (prix, remise, TVA du jour de validation)
  ajouts jsonb,                               -- lignes ajoutées à la main
  total_ht numeric, total_tva numeric, total_ttc numeric,
  valide_le timestamptz not null default now(),
  valide_par text,
  unique (client_id, mois)
);

alter table public.ic_clients enable row level security;
alter table public.ic_familles enable row level security;
alter table public.ic_prix enable row level security;
alter table public.ic_releves enable row level security;
revoke all on public.ic_clients, public.ic_familles, public.ic_prix, public.ic_releves from anon;
grant select, insert, update, delete on public.ic_clients, public.ic_familles, public.ic_prix, public.ic_releves to authenticated;
do $$
declare t text;
begin
  foreach t in array array['ic_clients', 'ic_familles', 'ic_prix', 'ic_releves'] loop
    execute format('drop policy if exists ic_backoffice on public.%I', t);
    execute format('create policy ic_backoffice on public.%I for all to authenticated using (public.lbdd_compte() in (''backoffice'', ''master'')) with check (public.lbdd_compte() in (''backoffice'', ''master''))', t);
  end loop;
end $$;

-- Vérification : 4 lignes attendues
select tablename, count(*) regles from pg_policies where tablename like 'ic\_%' group by 1 order by 1;

-- Retour arrière : drop table if exists public.ic_releves, public.ic_prix, public.ic_familles, public.ic_clients;
