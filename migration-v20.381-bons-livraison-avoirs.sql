-- ============================================================================
-- v20.381 — 📸 Bons de livraison photographiés en boutique + avoirs (13/12/2026)
-- Phil : « mes bons de livraison et factures doivent être lus par un OCR » (étapes 2 et 3 du plan B) ; choix du 13/12 :
-- photo + pointage (« ✓ Tout est bon » ou manquant / abîmé ligne par ligne), bouton en haut de l'écran de chaque boutique,
-- bons de farine bio de Fabrication réutilisés (pas de 2e photo), manquants signalés à Phil dans 🧾 Factures avec un mail d'avoir.
--   · ach_documents : + site (boutique qui a reçu), pointe_par / pointe_le, avoir_demande_le / avoir_note
--     (un bon de livraison = type 'bon_livraison', statut 'a_pointer' puis 'pointe')
--   · ach_lignes    : + etat ('ok' / 'manquant' / 'abime'), qte_recue (en bon état)
--   · Droits : chaque compte boutique (local, veigne, tours, saint-avertin) lit, crée et pointe SES bons seulement,
--     jamais les factures ni les prix ; lit la liste des fournisseurs ; dépose ses photos dans achats/bons/<boutique>/.
--     Le BackOffice et le maître gardent tout (règle ach_backoffice de la v20.379).
-- Sans risque : colonnes ajoutées, règles ajoutées, rien de supprimé.
-- ============================================================================

alter table public.ach_documents add column if not exists site text;
alter table public.ach_documents add column if not exists pointe_par text;
alter table public.ach_documents add column if not exists pointe_le timestamptz;
alter table public.ach_documents add column if not exists avoir_demande_le timestamptz;
alter table public.ach_documents add column if not exists avoir_note text;
alter table public.ach_lignes add column if not exists etat text;
alter table public.ach_lignes add column if not exists qte_recue numeric;
create index if not exists ach_documents_type_site on public.ach_documents (type, site);

-- les bons de SA boutique : lecture, création, pointage (pas de suppression : règles par action)
do $$
declare a text; t text;
begin
  foreach t in array array['ach_documents', 'ach_lignes'] loop
    foreach a in array array['select', 'insert', 'update'] loop
      execute format('drop policy if exists %I on public.%I', 'ach_bons_boutique_' || a, t);
    end loop;
  end loop;
end $$;
create policy ach_bons_boutique_select on public.ach_documents for select to authenticated
  using (type = 'bon_livraison' and site = public.lbdd_compte());
create policy ach_bons_boutique_insert on public.ach_documents for insert to authenticated
  with check (type = 'bon_livraison' and site = public.lbdd_compte() and public.lbdd_compte() in ('local', 'veigne', 'tours', 'saint-avertin'));
create policy ach_bons_boutique_update on public.ach_documents for update to authenticated
  using (type = 'bon_livraison' and site = public.lbdd_compte())
  with check (type = 'bon_livraison' and site = public.lbdd_compte());
create policy ach_bons_boutique_select on public.ach_lignes for select to authenticated
  using (exists (select 1 from public.ach_documents d where d.id = document_id and d.type = 'bon_livraison' and d.site = public.lbdd_compte()));
create policy ach_bons_boutique_insert on public.ach_lignes for insert to authenticated
  with check (exists (select 1 from public.ach_documents d where d.id = document_id and d.type = 'bon_livraison' and d.site = public.lbdd_compte()));
create policy ach_bons_boutique_update on public.ach_lignes for update to authenticated
  using (exists (select 1 from public.ach_documents d where d.id = document_id and d.type = 'bon_livraison' and d.site = public.lbdd_compte()))
  with check (exists (select 1 from public.ach_documents d where d.id = document_id and d.type = 'bon_livraison' and d.site = public.lbdd_compte()));
-- la liste des fournisseurs (pour choisir sur la tablette)
drop policy if exists ach_fournisseurs_lecture on public.ach_fournisseurs;
create policy ach_fournisseurs_lecture on public.ach_fournisseurs for select to authenticated using (true);

-- les photos : achats/bons/<boutique>/…
drop policy if exists "achats bons boutique envoi" on storage.objects;
create policy "achats bons boutique envoi" on storage.objects for insert to authenticated
  with check (bucket_id = 'achats' and name like 'bons/' || public.lbdd_compte() || '/%'
    and public.lbdd_compte() in ('local', 'veigne', 'tours', 'saint-avertin'));
drop policy if exists "achats bons boutique lecture" on storage.objects;
create policy "achats bons boutique lecture" on storage.objects for select to authenticated
  using (bucket_id = 'achats' and name like 'bons/' || public.lbdd_compte() || '/%');

-- Vérification : 7 règles nouvelles sur les tables, 2 sur le stockage, 7 colonnes
select tablename, policyname from pg_policies where policyname like 'ach_bons_boutique_%' or policyname = 'ach_fournisseurs_lecture'
union all select 'storage', policyname from pg_policies where policyname like 'achats bons boutique%' order by 1, 2;
select table_name, column_name from information_schema.columns where table_name in ('ach_documents', 'ach_lignes')
  and column_name in ('site', 'pointe_par', 'pointe_le', 'avoir_demande_le', 'avoir_note', 'etat', 'qte_recue') order by 1, 2;

-- Retour arrière :
--   drop policy if exists ach_bons_boutique_select / _insert / _update on public.ach_documents et public.ach_lignes ;
--   drop policy if exists ach_fournisseurs_lecture on public.ach_fournisseurs;
--   drop policy if exists "achats bons boutique envoi" on storage.objects; drop policy if exists "achats bons boutique lecture" on storage.objects;
