-- ============================================================
-- v20.412 — 🧼 Hygiène : renommer un frigo / un secteur de nettoyage par appui long (16/12/2026)
-- Phil : « pour les secteurs et les frigos je veux pouvoir changer leur nom avec un appui long ».
-- Les boutiques ne peuvent pas modifier hy_appareils / hy_taches (réglages = BackOffice) : cette fonction
-- ne change QUE le nom, et seulement pour un appareil / une tâche du site de la tablette (BackOffice / maître : tous).
-- ============================================================
create or replace function public.hy_renommer(p_quoi text, p_id text, p_nom text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c text := lbdd_compte(); n text := btrim(coalesce(p_nom, '')); k integer;
begin
  if length(n) < 1 or length(n) > 80 then raise exception 'Nom vide ou trop long'; end if;
  if p_quoi = 'appareil' then
    update public.hy_appareils set nom = n where id = p_id and (site = c or c in ('backoffice', 'master'));
  elsif p_quoi = 'tache' then
    update public.hy_taches set nom = n where id = p_id and (site = c or c in ('backoffice', 'master'));
  else raise exception 'Type inconnu'; end if;
  get diagnostics k = row_count;
  if k = 0 then raise exception 'Pas autorisé pour ce site'; end if;
  return true;
end $$;
revoke all on function public.hy_renommer(text, text, text) from public, anon;
grant execute on function public.hy_renommer(text, text, text) to authenticated;

-- Vérification : 1
select count(*) as fonction from pg_proc where proname = 'hy_renommer';
-- Retour arrière : drop function if exists public.hy_renommer(text, text, text);
