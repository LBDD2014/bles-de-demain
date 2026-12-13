-- ============================================================================
-- v20.380 — 📧 Factures reçues par mail, lues et validées toutes seules (13/12/2026)
-- Phil : « je veux que mon application aille chercher les factures dans mon adresse email pour que ce ne soit
-- pas une charge de travail pour moi » ; choix : boîte Gmail (pas celle reliée à Claude), approche A = un petit
-- programme Google (Apps Script) dans cette boîte, factures reconnues PAR L'EXPÉDITEUR, « validée seule si tout va bien ».
--   · ach_config       : le mot de passe que seul le programme Gmail connaît (créé ici, au hasard) + son dernier passage
--   · ach_expediteurs  : les expéditeurs de mails avec PDF relevés par le programme ; Phil coche ceux qui sont des fournisseurs
--   · ach_mails        : chaque mail déjà reçu (jamais lu deux fois) et ce qu'il est devenu
--   · ach_fournisseurs : + emails (adresses d'envoi des factures) + societe_defaut (société facturée)
--   · ach_documents    : + source (depot / mail), + auto_valide, + motifs (pourquoi elle reste « à vérifier »)
-- Lecture ET écriture réservées aux comptes BackOffice / maître ; la fonction serveur écrit avec sa propre clé.
-- Sans risque : 3 tables nouvelles, 5 colonnes ajoutées, rien de supprimé.
-- ============================================================================

alter table public.ach_fournisseurs add column if not exists emails text[] not null default '{}';
alter table public.ach_fournisseurs add column if not exists societe_defaut text not null default 'societe_1';
alter table public.ach_documents add column if not exists source text not null default 'depot';
alter table public.ach_documents add column if not exists auto_valide boolean not null default false;
alter table public.ach_documents add column if not exists motifs text[];

create table if not exists public.ach_config (
  cle text primary key,
  valeur text,
  maj_le timestamptz not null default now()
);
insert into public.ach_config (cle, valeur)
values ('mail_secret', md5(random()::text || clock_timestamp()::text) || md5(random()::text || clock_timestamp()::text))
on conflict (cle) do nothing;

create table if not exists public.ach_expediteurs (
  email text primary key,                     -- en minuscules
  nom text,                                   -- nom affiché dans le mail
  nb int not null default 0,                  -- mails avec pièce jointe sur 90 jours
  dernier timestamptz,
  ignore boolean not null default false,      -- « pas un fournisseur »
  maj_le timestamptz not null default now()
);

create table if not exists public.ach_mails (
  message_id text primary key,                -- identifiant Gmail du mail
  expediteur text,
  sujet text,
  recu_le timestamptz,
  statut text not null default 'en_cours',    -- en_cours / lu / ignore / erreur
  erreur text,
  document_ids bigint[],
  traite_le timestamptz not null default now()
);

alter table public.ach_config enable row level security;
alter table public.ach_expediteurs enable row level security;
alter table public.ach_mails enable row level security;
revoke all on public.ach_config, public.ach_expediteurs, public.ach_mails from anon;
grant select, insert, update, delete on public.ach_config, public.ach_expediteurs, public.ach_mails to authenticated;
do $$
declare t text;
begin
  foreach t in array array['ach_config', 'ach_expediteurs', 'ach_mails'] loop
    execute format('drop policy if exists ach_backoffice on public.%I', t);
    execute format('create policy ach_backoffice on public.%I for all to authenticated using (public.lbdd_compte() in (''backoffice'', ''master'')) with check (public.lbdd_compte() in (''backoffice'', ''master''))', t);
  end loop;
end $$;

-- Vérification : 3 tables à 1 règle, le mot de passe créé (64 caractères), les colonnes ajoutées
select tablename, count(*) regles from pg_policies where tablename in ('ach_config', 'ach_expediteurs', 'ach_mails') group by 1 order by 1;
select cle, length(valeur) longueur from public.ach_config;
select column_name from information_schema.columns where table_name in ('ach_fournisseurs', 'ach_documents')
  and column_name in ('emails', 'societe_defaut', 'source', 'auto_valide', 'motifs') order by 1;

-- Retour arrière : drop table if exists public.ach_config, public.ach_expediteurs, public.ach_mails;
--   alter table public.ach_fournisseurs drop column if exists emails, drop column if exists societe_defaut;
--   alter table public.ach_documents drop column if exists source, drop column if exists auto_valide, drop column if exists motifs;
