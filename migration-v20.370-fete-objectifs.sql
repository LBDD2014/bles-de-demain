-- v20.370 — 🎄 Prod Noël : objectif de la journée par boutique et par pain (24, 25 et 31 décembre)
-- (Phil, 10/12/2026 : « on repart sur le prévisionnel et on déduit les commandes au fur et à mesure »).
-- objectif = le total de la journée (magasin + commandes). L'app écrit dans le Prévis de la boutique
-- le MAGASIN = objectif − commandes, recalculé à chaque commande : les écrans de production ne changent pas
-- et les commandes ne sont pas comptées deux fois.
-- product_id TEXT : la fiche (vp_tra…) ou une clé « noel_… » pour un pain sans fiche (petits pains, focaccia…).
-- Sans risque : table nouvelle, rien de modifié. Relançable. Tant que ce n'est pas lancé, l'onglet 🎄 Prod Noël
-- s'affiche en lecture seule avec un message.

create table if not exists public.fete_objectifs (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null default '00000000-0000-0000-0000-000000000001',
  site          text not null,          -- 'veigne' | 'saint-avertin' | 'tours'
  service_date  date not null,
  product_id    text not null,
  objectif      numeric,                -- null = pas d'objectif
  updated_by    text,
  updated_at    timestamptz not null default now(),
  unique (tenant_id, site, service_date, product_id)
);
create index if not exists fete_objectifs_date_idx on public.fete_objectifs (tenant_id, service_date);
alter table public.fete_objectifs enable row level security;
do $$ begin
  create policy "fete_objectifs all" on public.fete_objectifs for all using (true) with check (true);
exception when duplicate_object then null; end $$;
grant select, insert, update on public.fete_objectifs to anon;
grant select, insert, update on public.fete_objectifs to authenticated;

-- Vérification :
--   select site, service_date, count(*), sum(objectif) from public.fete_objectifs group by 1, 2 order by 2, 1;
