-- ============================================================
-- v20.390 — Allergènes déclarés sur le produit (Phil, 14/12/2026 : « fais A »)
-- Le catalogue Excel de Phil (feuilles Pains / Viennoiseries / Pâtisseries / Traiteur / Éphémères, cases grisées)
-- donne les 14 allergènes PAR PRODUIT. On les range sur la fiche étiquette du produit (ft_produits) :
--   · allergenes = null  → pas renseigné
--   · allergenes = '{}'  → vérifié, aucun des 14
-- Quand un produit a une composition (grammes de recettes / matières), c'est elle qui compte ;
-- sinon l'affiche A4 des boutiques prend ces allergènes déclarés.
-- Mêmes droits que ft_produits (lecture comptes connectés, écriture BackOffice / maître) : rien à changer.
-- ============================================================

alter table public.ft_produits add column if not exists allergenes text[];
alter table public.ft_produits add column if not exists allergenes_source text;   -- 'catalogue' (Excel) ou 'backoffice'

-- Vérification
select column_name, data_type from information_schema.columns
where table_name = 'ft_produits' and column_name in ('allergenes', 'allergenes_source');

-- Retour arrière : alter table public.ft_produits drop column if exists allergenes, drop column if exists allergenes_source;
