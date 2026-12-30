-- v20.451 (30/12/2026) — galettes crues commandées en CARTONS par Veigné et Tours (Phil : 4 pers. × 50, 6 pers. × 30, 8 pers. × 18, hollandaise pareil).
-- À passer APRÈS la mise en ligne. Rejouable. Retour arrière : conditioning_unit = null, conditioning_qty = null sur ces fiches.
update public.products
   set conditioning_unit = 'carton',
       conditioning_qty = case when id like '%\_4\_cru' then 50 when id like '%\_6\_cru' then 30 else 18 end
 where id in ('gal_frangipane_4_cru','gal_frangipane_6_cru','gal_frangipane_8_cru','gal_hollandaise_4_cru','gal_hollandaise_6_cru','gal_hollandaise_8_cru');
-- L'envoi de Veigné du 29/12 était noté en galettes (3, 3, 2) : on le passe en cartons, sinon BackOffice → Pièces compterait 150 + 90 + 36.
update public.reappros r
   set commander = v.c, qty_livree = v.c::numeric
  from (values ('gal_frangipane_4_cru','3','0.06'), ('gal_frangipane_6_cru','3','0.1'), ('gal_frangipane_8_cru','2','0.11')) as v(pid, avant, c)
 where r.boutique_id = 'veigne' and r.service_date = '2026-12-29' and r.product_id = v.pid and r.commander::text = v.avant;
-- Contrôle : doit afficher 6 lignes, 50 / 30 / 18.
select id, conditioning_unit, conditioning_qty from public.products where id like 'gal\_%\_cru' order by id;
