-- v20.443 — 🚚 Livraisons aux clients de passage : associations, mairies, entreprises (Phil, 28/12/2026)
-- Une livraison = une commande client (special_orders, origin_shop 'local') avec une adresse. Facturée par Le Local.
-- Sans risque : que des colonnes en plus, les commandes existantes ne changent pas.
ALTER TABLE public.special_orders
  ADD COLUMN IF NOT EXISTS livraison boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS livraison_adresse text,
  ADD COLUMN IF NOT EXISTS livraison_contact text,          -- contact sur place (nom, téléphone, étage…)
  ADD COLUMN IF NOT EXISTS livraison_frais numeric,         -- facultatif, compris dans total
  ADD COLUMN IF NOT EXISTS livre_at timestamptz,            -- « ✓ Livré » du livreur
  ADD COLUMN IF NOT EXISTS facture_at timestamptz,          -- « 🧾 Facturé » par Le Local
  ADD COLUMN IF NOT EXISTS facture_par text;
CREATE INDEX IF NOT EXISTS special_orders_livraison_idx ON public.special_orders (tenant_id, pickup_date) WHERE livraison;
NOTIFY pgrst, 'reload schema';
