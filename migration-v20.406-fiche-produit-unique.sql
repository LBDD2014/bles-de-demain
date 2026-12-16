-- v20.406 — Fiche produit unique (16/12/2026, maquette fiche-produit-mockup.html validée par Phil : « là on est au top, vas-y »)
-- Une seule fiche pour créer / modifier un produit : type (fabriqué / acheté), actif + saison, recette ou achat,
-- où il est vendu / fait, prix + TVA + marge, et ce qu'il faut pour n'importe quelle caisse (code article fixe,
-- nom court du ticket, famille caisse, code-barres). Rien n'est retiré : les écrans actuels continuent de marcher.

-- 1) products : type, saison, TVA, caisse
alter table public.products add column if not exists type_produit text not null default 'fabrique';
alter table public.products drop constraint if exists products_type_produit_chk;
alter table public.products add constraint products_type_produit_chk check (type_produit in ('fabrique','achete'));
alter table public.products add column if not exists saison jsonb;          -- null = toute l'année ; {mode:'mois', mois:[6,7,8]} ; {mode:'dates', du:'2027-02-01', au:'2027-02-14'}
alter table public.products add column if not exists tva_pct numeric;       -- null = TVA de la famille (ft_tva), sinon 5,5 %
alter table public.products add column if not exists code_caisse text;      -- LBDD-0001… : fixe, jamais réutilisé
alter table public.products add column if not exists nom_ticket text;       -- nom court du ticket de caisse (20 lettres)
alter table public.products add column if not exists famille_caisse text;   -- null = d'après la catégorie
alter table public.products add column if not exists ean text;              -- code-barres du fabricant (produits achetés)

create sequence if not exists public.products_code_caisse_seq;
-- codes pour les fiches existantes : d'abord les actives, par catégorie puis nom
with o as (
  select id, row_number() over (order by (not actif), category, name, id) n from public.products where code_caisse is null
)
update public.products p set code_caisse = 'LBDD-' || lpad((o.n + coalesce((select max(nullif(regexp_replace(code_caisse,'\D','','g'),'')::int) from public.products where code_caisse is not null),0))::text, 4, '0')
from o where o.id = p.id;
select setval('public.products_code_caisse_seq', greatest(1, coalesce((select max(nullif(regexp_replace(code_caisse,'\D','','g'),'')::int) from public.products), 0)));
create unique index if not exists products_code_caisse_uniq on public.products (code_caisse) where code_caisse is not null;

create or replace function public.lbdd_products_code_caisse() returns trigger language plpgsql as $$
begin
  if new.code_caisse is null or new.code_caisse = '' then
    new.code_caisse := 'LBDD-' || lpad(nextval('public.products_code_caisse_seq')::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists trg_products_code_caisse on public.products;
create trigger trg_products_code_caisse before insert on public.products for each row execute function public.lbdd_products_code_caisse();

-- 2) procédé du produit (montage, finition) ; une ligne de composition peut compter en pièces (produit acheté)
alter table public.ft_produits add column if not exists procede text;
alter table public.ft_compositions add column if not exists pieces numeric;

-- 3) saisons : chaque nuit (heure de Paris), un produit « une partie de l'année » se réveille le 1er de ses mois et
--    s'endort le 1er d'un mois qu'il n'a pas ; un éphémère s'active le jour « du » et se coupe le lendemain du « au ».
--    Rien les autres jours : un produit allumé / éteint à la main reste comme on l'a mis.
create or replace function public.lbdd_saisons_du_jour() returns integer language plpgsql security definer set search_path = public as $$
declare j date := (now() at time zone 'Europe/Paris')::date; n integer := 0; c integer;
begin
  if extract(day from j) = 1 then
    update products set actif = (extract(month from j)::int in (select (x)::int from jsonb_array_elements_text(saison->'mois') x))
     where saison->>'mode' = 'mois' and jsonb_typeof(saison->'mois') = 'array'
       and actif is distinct from (extract(month from j)::int in (select (x)::int from jsonb_array_elements_text(saison->'mois') x));
    get diagnostics c = row_count; n := n + c;
  end if;
  update products set actif = true where saison->>'mode' = 'dates' and (saison->>'du')::date = j and actif is not true;
  get diagnostics c = row_count; n := n + c;
  update products set actif = false where saison->>'mode' = 'dates' and (saison->>'au')::date + 1 = j and actif is not false;
  get diagnostics c = row_count; n := n + c;
  return n;
end $$;
revoke all on function public.lbdd_saisons_du_jour() from public, anon, authenticated;

-- minuit à Paris = 23 h UTC l'hiver, 22 h UTC l'été : les deux passages sont sans risque (même jour = même résultat)
select cron.unschedule(jobid) from cron.job where jobname in ('lbdd-saisons-ete','lbdd-saisons-hiver');
select cron.schedule('lbdd-saisons-ete',   '5 22 * * *', $$select public.lbdd_saisons_du_jour()$$);
select cron.schedule('lbdd-saisons-hiver', '5 23 * * *', $$select public.lbdd_saisons_du_jour()$$);

-- Vérification : select count(*), count(code_caisse) from products;  select jobname, schedule from cron.job where jobname like 'lbdd-saisons%';

-- 4) recettes : déclinaisons (Ciabatta olives = pâte Ciabatta + 20 % d'olives) et garniture comptée en % de la pâte
alter table public.ft_recettes add column if not exists declinaison_de text;  -- id de la recette de base (la pâte)
alter table public.ft_lignes add column if not exists pct_base numeric;       -- garniture en % du poids de pâte de base

-- 5) ventes d'un produit (bloc « Ses ventes » de la fiche) : même calcul que BackOffice → Pièces (v20.344)
--    vendu = Matin + Après-midi − restes − perte ; Matin vide → prévis du jour (sauf gâteaux, traiteur, gâteaux secs).
--    Réponses en jsonb (une seule ligne : pas de limite de 1000 lignes).
create or replace function public.lbdd_ventes_jours(p_d0 date, p_d1 date, p_pid text default null)
returns table(jour date, boutique text, product_id text, category text, vendu numeric, valide boolean)
language sql stable set search_path = public as $$
  select s.date, s.boutique_id, s.product_id, p.category,
    greatest(0, coalesce(s.matin::numeric,
        case when p.category in ('patisserie_petits','patisserie_gros','traiteur','gateaux_secs') then 0
             else (select pv.qty from previs pv where pv.boutique_id = s.boutique_id and pv.product_id = s.product_id and pv.service_date = s.date limit 1) end, 0)
      + coalesce(s.aprem, 0) - coalesce(s.reste_j1, 0) - coalesce(s.reste_j2, 0) - coalesce(s.perte, 0)),
    coalesce(s.day_closed, false)
  from sales s join products p on p.id = s.product_id
  where s.date between p_d0 and p_d1 and (p_pid is null or s.product_id = p_pid)
$$;
create or replace function public.lbdd_ventes_produit(p_pid text, p_d0 date, p_d1 date)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array(jour, boutique, vendu, valide) order by jour), '[]'::jsonb)
  from lbdd_ventes_jours(p_d0, p_d1, p_pid) where vendu > 0 or not valide
$$;
create or replace function public.lbdd_ventes_periode(p_d0 date, p_d1 date)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array(product_id, category, boutique, v)), '[]'::jsonb)
  from (select product_id, category, boutique, sum(vendu) v from lbdd_ventes_jours(p_d0, p_d1) where valide group by 1, 2, 3 having sum(vendu) > 0) x
$$;
revoke all on function public.lbdd_ventes_jours(date, date, text), public.lbdd_ventes_produit(text, date, date), public.lbdd_ventes_periode(date, date) from public, anon;
grant execute on function public.lbdd_ventes_jours(date, date, text), public.lbdd_ventes_produit(text, date, date), public.lbdd_ventes_periode(date, date) to authenticated;

-- 6) accès aux fiches (Phil, 16/12) : community manager (code « communication ») = fiches produits + prix + marges ;
--    boulangers et pâtissiers (code « recettes », chefs pâtissier / tourier) = recettes et fiches, sans aucun prix.
--    Leurs comptes de connexion sont créés par le déclencheur habituel quand le code est réglé dans BackOffice → Codes et accès.
--    Leurs codes ne se lisent que depuis le BackOffice / maître (comme ceux du BackOffice et du maître).
drop policy if exists codes_equipe on public.boutique_codes;
create policy codes_equipe on public.boutique_codes for all to anon, authenticated
  using (boutique_id <> all (array['master','backoffice','communication','recettes','allergenes']) or lbdd_compte() = any (array['master','backoffice']))
  with check (boutique_id <> all (array['master','backoffice','communication','recettes','allergenes']) or lbdd_compte() = any (array['master','backoffice']));

do $$ declare t text; begin
  foreach t in array array['ft_recettes','ft_lignes','ft_compositions','ft_produits'] loop
    execute format('drop policy if exists ft_ecriture on public.%I', t);
    execute format('create policy ft_ecriture on public.%I for all to authenticated using (lbdd_compte() = any (array[''backoffice'',''master'',''communication'',''recettes'',''veigne_pat_chef'',''local_tour_chef''])) with check (lbdd_compte() = any (array[''backoffice'',''master'',''communication'',''recettes'',''veigne_pat_chef'',''local_tour_chef'']))', t);
  end loop;
  -- prix : la community manager lit les prix (marges) et ajoute le prix d'un produit acheté depuis la fiche ; jamais les boulangers
  foreach t in array array['ft_prix_achat','ft_tva','ic_clients','ic_familles','ic_prix'] loop
    execute format('drop policy if exists ft_communication_lecture on public.%I', t);
    execute format('create policy ft_communication_lecture on public.%I for select to authenticated using (lbdd_compte() = ''communication'')', t);
  end loop;
  drop policy if exists ft_communication_ajout on public.ft_prix_achat;
  create policy ft_communication_ajout on public.ft_prix_achat for insert to authenticated with check (lbdd_compte() = 'communication');
end $$;
