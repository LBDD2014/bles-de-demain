-- v20.447 (30/12/2026) — la hollandaise est cuite à Veigné : le Local l'envoie crue. À passer APRÈS la mise en ligne. Rejouable.
-- Retour arrière : supply veigne = 'local' sur les 3 galettes, actif = false et saison = null sur les 3 crues.
begin;
update products set supply_by_boutique = supply_by_boutique || '{"veigne":"on_site"}'::jsonb
 where id in ('gal_hollandaise_4','gal_hollandaise_6','gal_hollandaise_8');
update products set actif = true, marches = '{}', supply_by_boutique = '{"veigne":"local"}'::jsonb,
       saison = '{"mode":"dates","du":"2026-12-23","au":"2027-01-31"}'::jsonb
 where id in ('gal_hollandaise_4_cru','gal_hollandaise_6_cru','gal_hollandaise_8_cru');
commit;
