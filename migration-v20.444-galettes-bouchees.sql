-- v20.444 (28/12/2026) — galettes spéciales faites au Local, bouchées et galettes de la carte reliées à leur fiche.
-- Retour arrière : data-backups/2026-12-28-galettes-bouchees-avant.json. Rejouable.
begin;

-- 1. Galettes spéciales (étoile chocolat, hollandaise, La Pomme) : les boutiques les commandent FINIES au Local
update products set usage = 'both', supply_by_boutique = '{"veigne":"local","tours":"local","saint-avertin":"local"}'::jsonb
 where id in ('gal_etoile_choco_4','gal_etoile_choco_6','gal_hollandaise_4','gal_hollandaise_6','gal_hollandaise_8','gal_pomme_6','gal_pomme_8');

-- 2. Commandes déjà envoyées en « crue » : même ligne, sur la galette finie
update reappros r set product_id = left(r.product_id, length(r.product_id) - 4), updated_at = now()
 where r.product_id ~ '^gal_(etoile|hollandaise|pomme).*_cru$' and r.service_date >= date '2026-12-28'
   and not exists (select 1 from reappros x where x.tenant_id = r.tenant_id and x.boutique_id = r.boutique_id
                     and x.service_date = r.service_date and x.product_id = left(r.product_id, length(r.product_id) - 4));

-- 3. Leurs fiches crues ne servent plus (la frangipane crue reste)
update products set actif = false, saison = null where id ~ '^gal_(etoile|hollandaise|pomme).*_cru$';

-- 4. Carte de Noël et carte des galettes reliées aux fiches
update fete_products set product_id = 'bouchee_reine_marche', prod_site = 'local' where id = 59 and nom = 'Bouchées à la reine';
update fete_products f set product_id = p.id
  from products p
 where f.product_id is null and f.event_id in ('noel','galettes') and f.nom like 'Galette %'
   and p.id like 'gal\_%' and p.id not like '%\_cru' and p.name = f.nom || ' ' || f.taille;

-- 5. Commandes clients à venir déjà prises sur la carte
update special_order_items i set product_id = f.product_id, prod_site = 'local'
  from fete_products f, special_orders o
 where i.fete_product_id = f.id and o.id = i.order_id and i.product_id is null and f.product_id is not null
   and (f.id = 59 or f.nom like 'Galette %') and o.pickup_date >= date '2026-12-28';

commit;
