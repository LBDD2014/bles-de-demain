-- ============================================================================
-- v20.373 — Codes vérifiés par la base (12/12/2026)
-- Constat : le code maître et le code BackOffice étaient écrits en clair dans l'app (fichier public sur
-- GitHub Pages) et la table boutique_codes se lisait en entier par n'importe quel appareil. Avec ce code,
-- on ouvre le compte BackOffice qui voit tout : le verrou (v20.289b) ne protégeait rien.
-- Ici :
--   1. les lignes « master » et « backoffice » de boutique_codes ne se lisent / ne s'écrivent plus
--      que depuis les comptes master et backoffice ;
--   2. deux fonctions vérifient un code sans le révéler : lbdd_code_ok (ce code est-il celui de X ?)
--      et lbdd_code_boutique (à quelle boutique est ce code ?) ; 0,5 s d'attente sur un mauvais code
--      pour freiner les essais en rafale ; refusées à la clé publique une fois le verrou posé.
-- Sans risque pour les tablettes : elles sont connectées (session) ; l'app v20.373 passe par ces fonctions.
-- À lancer AVANT la mise en ligne de la v20.373. Retour arrière : bloc en fin de fichier (commenté).
-- ============================================================================

-- compte de la session : « master », « backoffice », « veigne »… ('' pour la clé publique)
create or replace function public.lbdd_compte() returns text
language sql stable set search_path = public as $$
  select split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1)
$$;

-- 1. boutique_codes : master / backoffice réservés aux comptes master et backoffice
drop policy if exists "boutique_codes all" on public.boutique_codes;
drop policy if exists lbdd_equipe_all on public.boutique_codes;
drop policy if exists codes_equipe on public.boutique_codes;
create policy codes_equipe on public.boutique_codes for all to anon, authenticated
  using (boutique_id not in ('master', 'backoffice') or public.lbdd_compte() in ('master', 'backoffice'))
  with check (boutique_id not in ('master', 'backoffice') or public.lbdd_compte() in ('master', 'backoffice'));

-- 2. vérifier un code sans le lire
-- La clé publique n'y a droit que tant qu'elle lit encore boutique_codes (avant le verrou) : après le verrou, non.
create or replace function public.lbdd_code_ok(p_id text, p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  if auth.uid() is null and not has_table_privilege('anon', 'public.boutique_codes', 'SELECT') then return false; end if;
  select exists (select 1 from public.boutique_codes
                 where tenant_id = '00000000-0000-0000-0000-000000000001'
                   and boutique_id = p_id and trim(code) = trim(coalesce(p_code, ''))
                   and coalesce(trim(code), '') <> '') into ok;
  if not ok then perform pg_sleep(0.5); end if;
  return ok;
end $$;

create or replace function public.lbdd_code_boutique(p_code text, p_ids text[]) returns text
language plpgsql security definer set search_path = public as $$
declare b text;
begin
  if auth.uid() is null and not has_table_privilege('anon', 'public.boutique_codes', 'SELECT') then return null; end if;
  select c.boutique_id into b
  from public.boutique_codes c
  where c.tenant_id = '00000000-0000-0000-0000-000000000001'
    and c.boutique_id = any (p_ids) and trim(c.code) = trim(coalesce(p_code, '')) and coalesce(trim(c.code), '') <> ''
  order by array_position(p_ids, c.boutique_id)
  limit 1;
  if b is null then perform pg_sleep(0.5); end if;
  return b;
end $$;

revoke all on function public.lbdd_code_ok(text, text), public.lbdd_code_boutique(text, text[]) from public;
grant execute on function public.lbdd_code_ok(text, text), public.lbdd_code_boutique(text, text[]) to anon, authenticated;

-- Vérification : 1 règle « codes_equipe » et 2 fonctions attendues
select 'regle' as quoi, policyname as nom from pg_policies where tablename = 'boutique_codes'
union all
select 'fonction', proname from pg_proc where proname in ('lbdd_code_ok', 'lbdd_code_boutique')
order by 1, 2;

-- ===== Retour arrière (à lancer seulement en cas de problème) =====
-- drop policy if exists codes_equipe on public.boutique_codes;
-- create policy "boutique_codes all" on public.boutique_codes for all to public using (true) with check (true);
-- create policy lbdd_equipe_all on public.boutique_codes for all to authenticated using (true) with check (true);
