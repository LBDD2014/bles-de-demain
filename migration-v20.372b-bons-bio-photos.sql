-- ============================================================================
-- v20.372b — Photos des bons bio refusées depuis le 25/10/2026 (12/12/2026)
-- Constat : depuis la mise en ligne de la connexion équipe (v20.290, 25/10), les tablettes
-- ouvrent une session « authenticated ». Les règles du stockage `bons-bio` n'autorisaient les
-- PHOTOS qu'à la clé publique (anon) ; les tablettes connectées ne pouvaient envoyer que des PDF.
-- Résultat : 186 livraisons de farine saisies depuis le 25/10, aucune photo (186 / 202 avant).
-- Correctif : les tablettes connectées envoient et lisent tous les fichiers du dossier bons-bio.
-- Sans risque : ne retire rien, ne touche aucune donnée. Les règles « anon » partiront avec le verrou.
-- ============================================================================
drop policy if exists "bons-bio equipe envoi" on storage.objects;
create policy "bons-bio equipe envoi" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'bons-bio');

drop policy if exists "bons-bio equipe lecture" on storage.objects;
create policy "bons-bio equipe lecture" on storage.objects
  for select to authenticated
  using (bucket_id = 'bons-bio');

-- Vérification : 2 lignes attendues
select policyname, roles, cmd from pg_policies
where schemaname = 'storage' and policyname like 'bons-bio equipe%' order by 1;
