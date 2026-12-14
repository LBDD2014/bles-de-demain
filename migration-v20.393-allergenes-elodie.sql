-- ============================================================================================
-- v20.393 — Page « Allergènes » pour Élodie (Phil, 14/12/2026 : « si je veux lui donner un accès pour les allergènes »,
-- « Oui, fais A »).
--
-- Son code (ligne 'allergenes' de boutique_codes, réglée par Phil dans BackOffice → Codes et accès) n'ouvre QUE cette page :
--   • PAS de compte de connexion pour cette ligne (le déclencheur ne crée rien) → son code ne donne aucun droit sur les tables ;
--   • deux fonctions seulement : la liste des produits vendus avec leurs allergènes déclarés, et l'enregistrement des
--     allergènes d'UN produit (ft_produits.allergenes, rien d'autre) ;
--   • chaque changement est gardé dans ft_allergenes_journal (avant / après / quand) ;
--   • mauvais code : 0,5 s d'attente ; plus de 20 essais faux en 15 min → tout refusé pendant 15 min.
-- Les fonctions restent ouvertes à la clé publique après le verrou (comme pro_page_*) : elles ne répondent qu'au bon code.
-- Sans risque : rien n'est supprimé, aucune donnée existante n'est modifiée.
-- ============================================================================================

-- 1. pas de compte de connexion pour la ligne 'allergenes'
create or replace function public.lbdd_boutique_codes_sync() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.boutique_id = 'allergenes' then return new; end if;   -- v20.393 : code de la page Allergènes seulement
  perform public.lbdd_sync_auth_user(new.boutique_id, new.code);
  return new;
end $$;

-- 2. journal des changements
create table if not exists public.ft_allergenes_journal (
  id bigint generated always as identity primary key,
  product_id text not null,
  avant text[],
  apres text[],
  par text not null,
  le timestamptz not null default now()
);
alter table public.ft_allergenes_journal enable row level security;
revoke all on public.ft_allergenes_journal from anon, authenticated;
grant select on public.ft_allergenes_journal to authenticated;
drop policy if exists ft_allergenes_journal_lecture on public.ft_allergenes_journal;
create policy ft_allergenes_journal_lecture on public.ft_allergenes_journal for select to authenticated using (true);

-- 3. essais de code faux (frein)
create table if not exists public.allergenes_page_echecs (le timestamptz not null default now());
alter table public.allergenes_page_echecs enable row level security;
revoke all on public.allergenes_page_echecs from anon, authenticated;

create or replace function public.allergenes_page_ok(p_code text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare ok boolean;
begin
  if (select count(*) from public.allergenes_page_echecs where le > now() - interval '15 minutes') >= 20 then
    perform pg_sleep(1); return false;
  end if;
  select exists (select 1 from public.boutique_codes
                 where tenant_id = '00000000-0000-0000-0000-000000000001' and boutique_id = 'allergenes'
                   and coalesce(trim(code), '') <> '' and trim(code) = trim(coalesce(p_code, ''))) into ok;
  if not ok then
    insert into public.allergenes_page_echecs default values;
    delete from public.allergenes_page_echecs where le < now() - interval '1 day';
    perform pg_sleep(0.5);
  end if;
  return ok;
end $$;
revoke all on function public.allergenes_page_ok(text) from public, anon, authenticated;

-- 4. la liste : produits vendus (fiche active, usage ventes / both) + allergènes déclarés
create or replace function public.allergenes_page_liste(p_code text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.allergenes_page_ok(p_code) then return jsonb_build_object('erreur', 'code'); end if;
  return jsonb_build_object('produits', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', p.id, 'nom', p.name, 'cat', p.category,
             'allergenes', f.allergenes, 'source', f.allergenes_source, 'maj_le', f.maj_le)
           order by p.category, p.name), '[]'::jsonb)
    from public.products p left join public.ft_produits f on f.product_id = p.id
    where p.tenant_id = '00000000-0000-0000-0000-000000000001'
      and coalesce(p.actif, true) and p.usage in ('ventes', 'both')));
end $$;

-- 5. enregistrer les allergènes d'UN produit (null = « pas renseigné », [] = vérifié, aucun)
create or replace function public.allergenes_page_enregistrer(p_code text, p_product_id text, p_allergenes text[]) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  ordre text[] := array['gluten','crustaces','oeufs','poissons','arachides','soja','lait','fruits_coque','celeri','moutarde','sesame','sulfites','lupin','mollusques'];
  propre text[];
  avant text[];
  existe boolean;
begin
  if not public.allergenes_page_ok(p_code) then return jsonb_build_object('erreur', 'code'); end if;
  if not exists (select 1 from public.products where id = p_product_id and coalesce(actif, true) and usage in ('ventes', 'both')) then
    return jsonb_build_object('erreur', 'produit');
  end if;
  if p_allergenes is not null then
    select coalesce(array_agg(a order by array_position(ordre, a)), '{}') into propre
    from (select distinct a from unnest(p_allergenes) a where a = any(ordre)) x;
  end if;
  select true, allergenes into existe, avant from public.ft_produits where product_id = p_product_id;
  insert into public.ft_produits (product_id, allergenes, allergenes_source, maj_le, maj_par)
  values (p_product_id, propre, case when propre is null then null else 'page_allergenes' end, now(), 'page allergènes')
  on conflict (product_id) do update
    set allergenes = excluded.allergenes, allergenes_source = excluded.allergenes_source, maj_le = now(), maj_par = 'page allergènes';
  if avant is distinct from propre then
    insert into public.ft_allergenes_journal (product_id, avant, apres, par) values (p_product_id, avant, propre, 'page allergènes');
  end if;
  return jsonb_build_object('ok', true, 'allergenes', propre);
end $$;

grant execute on function public.allergenes_page_liste(text) to anon, authenticated;
grant execute on function public.allergenes_page_enregistrer(text, text, text[]) to anon, authenticated;

-- Vérification : select proname from pg_proc where proname like 'allergenes_page%';  → 3 lignes
