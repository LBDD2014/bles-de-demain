-- ============================================================
-- v20.405 — 🧼 Hygiène : métiers Pâtissier / Tourier + produits éphémères (16/12/2026)
-- Phil : « reprends tout ce que nous avons dans le stock pâtissier et pareil pour les touriers, comme ça
-- ils cliquent sur leur métier et n'ont pas besoin de chercher » ; « des exemples vierges pour écrire un
-- produit éphémère et l'enregistrer si je souhaite » ; durées : option A (fabriqué / congelé 90 j / décongelé),
-- « ce sont des durées que j'avais choisies moi-même ; si elles ne sont pas cohérentes tu peux changer,
-- ou mets-les modifiables avec un appui long ».
--
--   hy_produits.metier     : 'patissier' / 'tourier' / null
--   hy_produits.product_id : la fiche produit de l'app (text, convention LBDD)
--   Droits : une boutique peut ajouter un produit à SON site (éphémère gardé) et changer ses durées
--            (appui long → « garder ces durées »). Les produits « tous les sites » restent au BackOffice.
-- Prérequis : migration v20.404 lancée.
-- ============================================================
alter table public.hy_produits add column if not exists metier text;
alter table public.hy_produits add column if not exists product_id text;

drop policy if exists hy_site_ajout on public.hy_produits;
drop policy if exists hy_site_maj on public.hy_produits;
create policy hy_site_ajout on public.hy_produits for insert to authenticated with check (site = public.lbdd_compte());
create policy hy_site_maj on public.hy_produits for update to authenticated using (site = public.lbdd_compte()) with check (site = public.lbdd_compte());

-- 1) Pâtissier = le Stock Pât. (Veigné). Fabriqué 2 j (gâteaux secs 15 j comme Octopus « Biscuits - Gâteaux secs »,
--    quiche 3 j, crêpes 2 j), congelé 90 j (120 / 60 j quand Phil l'avait réglé ainsi dans Octopus), décongelé 1 j.
insert into public.hy_produits (id, site, nom, jours, famille, metier, product_id, etats, ordre, actif)
select 'met_pat_' || x.pid, 'veigne', x.nom, x.fab, x.fam, 'patissier', x.pid,
       case when x.fam = 'traiteur' or x.pid = 'cre'
            then jsonb_build_array(jsonb_build_object('action', 'fabrique', 'duree', x.fab, 'unite', 'j'))
            else jsonb_build_array(jsonb_build_object('action', 'fabrique', 'duree', x.fab, 'unite', 'j'),
                                   jsonb_build_object('action', 'congele', 'duree', x.cong, 'unite', 'j'),
                                   jsonb_build_object('action', 'decongele', 'duree', 1, 'unite', 'j')) end,
       1000 + row_number() over (order by x.nom), true
from (
  select distinct on (lower(translate(p.name, 'œŒ', 'oo'))) s.product_id as pid, p.name as nom,
         case when p.id = 'qui' then 'traiteur' else 'patisserie' end as fam,
         case when p.id = 'qui' then 3 when p.id = 'cre' then 2 when p.category in ('sec_traiteur', 'gateaux_secs') then 15 else 2 end as fab,
         case when p.name ~* '(pistache|100% vanille|yuzu|bûchette|tarte (citron|cœur caramel|coeur caramel)|cœur caramel \(|forêt noire)' then 120
              when p.name ~* 'verrine' then 60 else 90 end as cong
  from public.veigne_pat_stock s join public.products p on p.id = s.product_id
  where s.actif is not false
  order by lower(translate(p.name, 'œŒ', 'oo')), s.product_id
) x
on conflict (id) do nothing;

-- 2) Tourier = le Stock Tourier (Le Local). Congelé 90 j (kouign-amann 30 j, viennoiserie du week-end 60 j, comme Octopus),
--    fabriqué 2 j (fonds et bretons crus 3 j = « pâte crue » d'Octopus), décongelé 2 j (Octopus « viennoiseries décongelées »).
insert into public.hy_produits (id, site, nom, jours, famille, metier, product_id, etats, ordre, actif)
select 'met_tou_' || t.product_id, 'local', p.name,
       case when p.name ~* 'kouign' then 30 when p.name ~* 'week' then 60 else 90 end,
       case when p.category = 'bases_patisserie' then 'pates' when p.category like 'patisserie%' then 'patisserie' else 'viennoiserie' end,
       'tourier', t.product_id,
       jsonb_build_array(
         jsonb_build_object('action', 'congele', 'duree', case when p.name ~* 'kouign' then 30 when p.name ~* 'week' then 60 else 90 end, 'unite', 'j'),
         jsonb_build_object('action', 'fabrique', 'duree', case when p.category = 'bases_patisserie' then 3 else 2 end, 'unite', 'j'),
         jsonb_build_object('action', 'decongele', 'duree', 2, 'unite', 'j')),
       2000 + row_number() over (order by p.name), true
from public.tourier_stock t join public.products p on p.id = t.product_id
on conflict (id) do nothing;

-- 3) Cohérence des réglages Octopus de Veigné : la pâtisserie à 60-120 jours, c'est une durée de congélateur.
--    « Fabriqué 90 j » devient « Congelé 90 j » (même durée) + « Décongelé 1 j ». Forêt noire 4 pers (3 j) ne bouge pas.
update public.hy_produits
set etats = jsonb_build_array(jsonb_build_object('action', 'congele', 'duree', jours, 'unite', 'j'),
                              jsonb_build_object('action', 'decongele', 'duree', 1, 'unite', 'j'))
where id like 'oct_veigne_p%' and famille = 'patisserie' and jours >= 30
  and etats = jsonb_build_array(jsonb_build_object('action', 'fabrique', 'duree', jours, 'unite', 'j'));

-- Vérification
select coalesce(metier, '(familles)') as metier, site, count(*) from public.hy_produits where actif group by 1, 2 order by 1, 2;

-- Retour arrière :
--   delete from public.hy_produits where id like 'met\_%' and not exists (select 1 from public.hy_ouverts o where o.produit_id = hy_produits.id);
--   update public.hy_produits set actif = false where id like 'met\_%';
