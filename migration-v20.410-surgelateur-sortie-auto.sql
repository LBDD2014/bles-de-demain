-- ============================================================
-- v20.410 — ❄️ Surgélateur : sortie automatique (16/12/2026)
-- Phil : « une sortie automatique qui se met seule au bout de 2 h » + « un minuteur qui sonne pour rappeler aux équipes ».
-- La tablette sonne à la fin du minuteur ; sans réponse au bout de 15 min, l'app note la sortie à la fin du minuteur (sortie_par = 'auto').
-- Cette tâche fait la même chose côté base, toutes les 5 minutes, pour une tablette éteinte ou en veille.
-- Minuteur par entrée (Phil : 2 h par défaut pour les crèmes à chaud et les mousses, 1 h pour le reste, modifiable) :
-- colonne duree_min ; une ligne sans durée (avant cette migration) compte 2 h.
-- Prérequis : migration v20.409 (table hy_surgel) lancée.
-- ============================================================
alter table public.hy_surgel add column if not exists duree_min integer;

create or replace function public.hy_surgel_auto() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.hy_surgel
     set sortie_le = entree_le + make_interval(mins => coalesce(duree_min, 120)), sortie_par = 'auto'
   where sortie_le is null and coalesce(annule, false) = false
     and entree_le + make_interval(mins => coalesce(duree_min, 120) + 15) < now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.hy_surgel_auto() from public, anon, authenticated;

select cron.unschedule('lbdd-surgel-auto') where exists (select 1 from cron.job where jobname = 'lbdd-surgel-auto');
select cron.schedule('lbdd-surgel-auto', '*/5 * * * *', 'select public.hy_surgel_auto()');

-- Vérification : 1 tâche + la colonne
select (select count(*) from information_schema.columns where table_name = 'hy_surgel' and column_name = 'duree_min') as colonne_duree;
select jobname, schedule from cron.job where jobname = 'lbdd-surgel-auto';

-- Retour arrière :
--   select cron.unschedule('lbdd-surgel-auto'); drop function if exists public.hy_surgel_auto();
--   (la colonne duree_min peut rester)
