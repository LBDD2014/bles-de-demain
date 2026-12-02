-- ============================================================
-- v20.362 — Page client pro.html : garde-fou anti-doublons dans pro_page_upsert_order (02/12/2026)
--
-- Constat du 01/12/2026 : 14 commandes pros de novembre en double (Loire Valley Lodge : 10 copies
-- identiques le 24/11, créées à quelques secondes d'écart par la page client, created_by = pro_self).
-- Cause : « ✓ Valider » n'avait pas de verrou, un client qui tape plusieurs fois (page lente) envoie
-- plusieurs créations. Le front (v20.362) grise le bouton ; ici la base se protège aussi :
--
--   Une CRÉATION (p_order_id null) qui retrouve une commande NON annulée du même pro, même jour de
--   livraison, même boutique qui prépare, même créneau, créée par la page client (created_by pro_self…)
--   il y a MOINS DE 2 MINUTES → on la remplace (mêmes champs, lignes réécrites) au lieu d'en créer
--   une deuxième. Un vrai nouvel envoi plus de 2 minutes après n'est pas concerné (et la page client
--   passe de toute façon en modification dès qu'une commande existe pour ce jour).
--
-- Sans risque : aucune colonne ajoutée, la fonction garde la même signature. Rien à lancer avant le
-- front : sans cette migration, le verrou d'écran suffit ; avec, un double envoi concurrent est aussi
-- absorbé. Retour arrière : relancer le bloc 3 de migration-v20.290-creneaux-pros.sql.
-- ============================================================

create or replace function public.pro_page_upsert_order(p_token text, p_order_id uuid, p_row jsonb, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_pro public.pros; v_id uuid; v_creneau text; v_recent uuid;
begin
  select * into v_pro from public.pro_page_etabs(p_token) where id = p_row ->> 'pro_id';
  if v_pro.id is null then raise exception 'lien invalide pour cet établissement'; end if;
  v_creneau := case when p_row ->> 'creneau' = 'apres_midi' then 'apres_midi' else 'matin' end;

  -- v20.362 — création qui ressemble à une commande toute fraîche de la page client : on la reprend
  if p_order_id is null then
    select o.id into v_recent
    from public.pro_orders o
    where o.pro_id = v_pro.id
      and o.date_livraison = (p_row ->> 'date_livraison')::date
      and o.boutique_source = p_row ->> 'boutique_source'
      and coalesce(o.creneau, 'matin') = v_creneau
      and o.statut <> 'annule'
      and o.created_by like 'pro_self%'
      and o.created_at > now() - interval '2 minutes'
    order by o.created_at desc
    limit 1;
    if v_recent is not null then p_order_id := v_recent; end if;
  end if;

  if p_order_id is not null then
    update public.pro_orders set date_livraison = (p_row ->> 'date_livraison')::date, boutique_source = p_row ->> 'boutique_source',
      statut = coalesce(p_row ->> 'statut', 'confirme'), notes = p_row ->> 'notes', created_by = p_row ->> 'created_by',
      creneau = v_creneau
    where id = p_order_id and pro_id = v_pro.id returning id into v_id;
    if v_id is null then raise exception 'commande introuvable'; end if;
    delete from public.pro_order_items where pro_order_id = v_id;
  else
    insert into public.pro_orders (tenant_id, pro_id, date_livraison, boutique_source, statut, notes, created_by, creneau)
    values (v_pro.tenant_id, v_pro.id, (p_row ->> 'date_livraison')::date, p_row ->> 'boutique_source',
            coalesce(p_row ->> 'statut', 'confirme'), p_row ->> 'notes', p_row ->> 'created_by', v_creneau)
    returning id into v_id;
  end if;
  insert into public.pro_order_items (pro_order_id, product_id, qty, prix_applique)
  select v_id, x ->> 'product_id', (x ->> 'qty')::numeric, nullif(x ->> 'prix_applique', '')::numeric
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x;
  return jsonb_build_object('id', v_id);
end $$;

-- Vérification (lecture seule) : la fonction contient bien le garde-fou
-- select pg_get_functiondef('public.pro_page_upsert_order(text, uuid, jsonb, jsonb)'::regprocedure) like '%2 minutes%';
