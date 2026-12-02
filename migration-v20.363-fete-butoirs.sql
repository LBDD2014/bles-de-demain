-- v20.363 — Fêtes : clôture des commandes PAR JOURS DE RETRAIT ET PAR BOUTIQUE (02/12/2026)
-- Flyer Noël 2026 : « Nous clôturons vos commandes de Noël le dimanche 20 décembre à Saint-Avertin
-- & le lundi 21 à Tours et Veigné ; du Jour de l'An le dimanche 27 décembre à Saint-Avertin & le lundi 28
-- à Tours et Veigné. » L'app n'avait qu'un seul butoir (fete_events.butoir) pour toute la fête et toutes
-- les boutiques : impossible de fermer Noël sans fermer le Jour de l'An.
--
-- fete_events.butoirs (jsonb) = liste de fenêtres :
--   [{ "label": "Noël", "retrait_de": "2026-12-24", "retrait_a": "2026-12-25",
--      "par_boutique": { "saint-avertin": "2026-12-20T23:59", "tours": "2026-12-21T23:59", "veigne": "2026-12-21T23:59" } }, …]
-- Heures locales (France), bout de la journée annoncée. Une boutique absente (Le Local, marchés) suit la plus tardive.
-- Un jour de retrait hors de toute fenêtre retombe sur l'ancien butoir commun (vide = pas de butoir).
-- Réglable ensuite dans BackOffice → Fêtes → « Clôtures par retrait ». Sans risque, rejouable.

alter table public.fete_events add column if not exists butoirs jsonb;
comment on column public.fete_events.butoirs is 'v20.363 — fenêtres de clôture [{label, retrait_de, retrait_a, par_boutique{boutique: YYYY-MM-DDTHH:MM local}}]';

update public.fete_events set butoirs = '[
  {"label": "Noël", "retrait_de": "2026-12-24", "retrait_a": "2026-12-25",
   "par_boutique": {"saint-avertin": "2026-12-20T23:59", "tours": "2026-12-21T23:59", "veigne": "2026-12-21T23:59"}},
  {"label": "Jour de l''An", "retrait_de": "2026-12-31", "retrait_a": "2027-01-01",
   "par_boutique": {"saint-avertin": "2026-12-27T23:59", "tours": "2026-12-28T23:59", "veigne": "2026-12-28T23:59"}}
]'::jsonb
where id = 'noel' and butoirs is null;

-- Contrôle
select id, label, butoir, jsonb_pretty(butoirs) from public.fete_events where id = 'noel';
