-- v20.445 (28/12/2026) — galettes crues qui restent au froid en boutique le soir (comptées par Veigné et Tours). LANCÉE le 28/12/2026.
create table if not exists public.galettes_crues (
  tenant_id uuid not null,
  boutique_id text not null,
  product_id text not null,          -- fiche vendue (gal_frangipane_4…), pas la fiche « _cru »
  date date not null,
  qty numeric,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, boutique_id, product_id, date)
);
alter table public.galettes_crues enable row level security;
drop policy if exists lbdd_equipe_all on public.galettes_crues;
create policy lbdd_equipe_all on public.galettes_crues for all to authenticated using (true) with check (true);
drop policy if exists allow_all_galettes_crues on public.galettes_crues;
create policy allow_all_galettes_crues on public.galettes_crues for all to public using (true) with check (true);
revoke all on public.galettes_crues from anon, authenticated;
grant select, insert, update on public.galettes_crues to anon, authenticated;
