-- v20.364 — Prix de vente sur la fiche produit (02/12/2026, fichier « liste produits.xlsx » de Phil)
-- L'app ne connaissait que le prix de cession (pros) et la carte des fêtes : une commande spéciale hors carte
-- n'avait de prix que si la vendeuse le tapait. Désormais chaque fiche porte son prix de vente et son unité :
--   prix_vente_unite = 'piece' (défaut) | 'kg' | '100g'
-- Prix à la pièce → repris tout seul sur la ligne d'une commande spéciale (modifiable) ; au kg / aux 100 g → simple rappel.
-- Réglable dans BackOffice → Produits (à côté du prix de cession). Sans risque, rejouable.

alter table public.products add column if not exists prix_vente numeric;
alter table public.products add column if not exists prix_vente_unite text not null default 'piece';
comment on column public.products.prix_vente is 'v20.364 — prix de vente TTC boutique, dans l''unité prix_vente_unite';
comment on column public.products.prix_vente_unite is 'v20.364 — piece | kg | 100g';

-- Contrôle
select count(*) filter (where prix_vente is not null) as avec_prix, count(*) as fiches from public.products;
