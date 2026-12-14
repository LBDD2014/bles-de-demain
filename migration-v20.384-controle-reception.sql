-- ============================================================================
-- v20.384 — 🧼 Hygiène, étape 2 : contrôle à réception dans le 📸 Bon (14/12/2026)
-- Phil : « passe à l'étape 2, le contrôle à réception » ; choix : dans le 📸 Bon (approche A), une température par
-- livraison, lot et date limite facultatifs, lus sur le bon par l'IA.
--   · ach_fournisseurs : + controle_froid ('frais' / 'surgele' / 'mixte', null = pas de contrôle, ex. farines)
--   · ach_documents    : + recep_type ('frais' / 'surgele'), recep_temp (°C), recep_hors (hors norme),
--                        recep_camion / recep_emballage (true = bon état, false = problème), recep_action (ce qu'on a fait)
--   · ach_lignes       : + lot, dlc (date limite lue sur le bon ou tapée)
-- Droits : rien de nouveau (les boutiques pointent déjà leurs bons, le BackOffice règle les fournisseurs).
-- Sans risque : colonnes ajoutées seulement, rien de supprimé.
-- ============================================================================

alter table public.ach_fournisseurs add column if not exists controle_froid text;
alter table public.ach_documents add column if not exists recep_type text;
alter table public.ach_documents add column if not exists recep_temp numeric;
alter table public.ach_documents add column if not exists recep_hors boolean;
alter table public.ach_documents add column if not exists recep_camion boolean;
alter table public.ach_documents add column if not exists recep_emballage boolean;
alter table public.ach_documents add column if not exists recep_action text;
alter table public.ach_lignes add column if not exists lot text;
alter table public.ach_lignes add column if not exists dlc date;

-- Vérification : 9 colonnes
select table_name, column_name from information_schema.columns
where table_schema = 'public' and table_name in ('ach_fournisseurs', 'ach_documents', 'ach_lignes')
  and (column_name like 'recep_%' or column_name in ('controle_froid', 'lot', 'dlc'))
order by 1, 2;

-- Retour arrière : alter table … drop column … (les 9 colonnes ci-dessus).
