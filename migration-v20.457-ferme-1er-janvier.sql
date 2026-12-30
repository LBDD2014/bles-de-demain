-- ============================================================
-- v20.457 — Fermé le 1er janvier (Phil, 30/12/2026)
-- La base refuse toute commande datée d'un 1er janvier : pros, clients et livraisons, commandes des marchés.
-- Protège aussi contre une page restée ouverte dans une ancienne version. Vaut tous les ans.
-- Une commande annulée n'est pas concernée ; une commande déjà en base n'est vérifiée que si on change sa date
-- ou si on la remet en route.
-- Sans risque : aucune ligne modifiée. Retour arrière : les 3 « drop trigger » en bas.
-- ============================================================
create or replace function public.lbdd_refuse_1er_janvier() returns trigger
language plpgsql set search_path = public as $$
declare
  n jsonb := to_jsonb(new);
  jour date := (n ->> tg_argv[0])::date;
begin
  if to_char(jour, 'MM-DD') = '01-01' and coalesce(n ->> 'statut', n ->> 'status', '') not in ('annule', 'annulee') then
    raise exception 'Nous sommes fermés le 1er janvier : choisissez un autre jour.';
  end if;
  return new;
end $$;

drop trigger if exists lbdd_ferme_1er_janvier on public.pro_orders;
create trigger lbdd_ferme_1er_janvier before insert or update of date_livraison, statut on public.pro_orders
  for each row execute function public.lbdd_refuse_1er_janvier('date_livraison');

drop trigger if exists lbdd_ferme_1er_janvier on public.special_orders;
create trigger lbdd_ferme_1er_janvier before insert or update of pickup_date, status on public.special_orders
  for each row execute function public.lbdd_refuse_1er_janvier('pickup_date');

drop trigger if exists lbdd_ferme_1er_janvier on public.marche_commandes;
create trigger lbdd_ferme_1er_janvier before insert or update of service_date on public.marche_commandes
  for each row execute function public.lbdd_refuse_1er_janvier('service_date');

-- Vérification : doit afficher 3 lignes
select tgrelid::regclass as table_protegee, tgname from pg_trigger where tgname = 'lbdd_ferme_1er_janvier' order by 1;

-- Retour arrière :
-- drop trigger lbdd_ferme_1er_janvier on public.pro_orders;
-- drop trigger lbdd_ferme_1er_janvier on public.special_orders;
-- drop trigger lbdd_ferme_1er_janvier on public.marche_commandes;
