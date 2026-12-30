-- v20.448 (30/12/2026) — stock de galettes crues du Local (touriers) : un journal, une ligne par geste, jamais modifiée.
-- Stock = dernier comptage + tout ce qui a bougé après. Rejouable, ne touche à aucune donnée existante.
create table if not exists public.galettes_stock_mvt (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  product_id text not null,          -- fiche vendue (gal_frangipane_4…), pas la fiche « _cru »
  kind text not null check (kind in ('fabrique','cuit','envoi','compte')),
  qty numeric not null,              -- + ou − ; pour « compte » : le chiffre compté
  theo numeric,                      -- « compte » : ce que l'app croyait
  jour date not null,                -- jour servi (cuit, envoi) ou jour du geste
  boutique_id text,                  -- envoi : la boutique servie
  updated_by text,
  created_at timestamptz not null default now()
);
create index if not exists galettes_stock_mvt_idx on public.galettes_stock_mvt (tenant_id, jour);
alter table public.galettes_stock_mvt enable row level security;
drop policy if exists lbdd_equipe_all on public.galettes_stock_mvt;
create policy lbdd_equipe_all on public.galettes_stock_mvt for all to authenticated using (true) with check (true);
drop policy if exists allow_all_galettes_stock_mvt on public.galettes_stock_mvt;
create policy allow_all_galettes_stock_mvt on public.galettes_stock_mvt for all to public using (true) with check (true);
revoke all on public.galettes_stock_mvt from anon, authenticated;
grant select, insert on public.galettes_stock_mvt to anon, authenticated;
