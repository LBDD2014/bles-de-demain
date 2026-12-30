-- ============================================================
-- v20.458 — Fermé aussi le 1er mai (Phil, 30/12/2026 : « fais pareil pour le 1er mai »)
-- Les 3 verrous posés par la v20.457 (pros, clients et livraisons, commandes des marchés) refusent désormais
-- le 1er janvier ET le 1er mai, tous les ans. Seule la fonction change, aucune ligne modifiée.
-- Retour arrière : relancer migration-v20.457-ferme-1er-janvier.sql.
-- ============================================================
create or replace function public.lbdd_refuse_1er_janvier() returns trigger
language plpgsql set search_path = public as $$
declare
  n jsonb := to_jsonb(new);
  jour date := (n ->> tg_argv[0])::date;
begin
  if to_char(jour, 'MM-DD') in ('01-01', '05-01') and coalesce(n ->> 'statut', n ->> 'status', '') not in ('annule', 'annulee') then
    raise exception 'Nous sommes fermés le 1er % : choisissez un autre jour.', case when to_char(jour, 'MM') = '05' then 'mai' else 'janvier' end;
  end if;
  return new;
end $$;

-- Vérification : doit afficher 3 verrous, 1er mai = true
select (select count(*) from pg_trigger where tgname = 'lbdd_ferme_1er_janvier') as verrous,
       pg_get_functiondef('public.lbdd_refuse_1er_janvier()'::regprocedure) like '%05-01%' as premier_mai;
