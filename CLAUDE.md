# LBDD — Les Blés de Demain

Contexte projet pour Claude Code. À lire en premier à chaque session.

## Qui

Phil, propriétaire de Les Blés de Demain. Boulangerie artisanale multi-sites en France. Communication **en français, casual et pragmatique**. Utilisateurs finaux de l'app = boulangers, vendeurs, livreurs **non-techniques**. (Noé, ancien apprenti BTS GPME, a quitté l'entreprise le 29/10/2026.)

## Sites

- **Le Local** : atelier central de production, hub principal
- **Veigné** : boutique autonome (pains + pâtisserie sur place)
- **Tours** : boutique autonome (pains + sandwiches traiteur sur place)
- **St-Avertin** : boutique cold, livrée quotidiennement par Le Local
- **Marché Amboise** (vendredi matin) + **Marché Beaujardin** (samedi matin)
- **Pros** (v21, pas encore codé) : restos, cafés, hôtels livrés par Le Local

## Coordonnées des boutiques (fiches contact de Phil, 29/10/2026)

| Site | Téléphone (ticket client) | Adresse |
|---|---|---|
| Tours | 02 47 64 14 51 (fixe) | 31 Place du Grand Marché, 37000 Tours |
| Veigné | 02 47 26 02 82 (fixe) ; portable 07 57 77 05 39 | 20 Place du Maréchal Leclerc, 37250 Veigné |
| Saint-Avertin | 09 80 99 96 52 | 17 Mail René Cassin, 37550 Saint-Avertin |
| Le Local | 07 50 05 22 96 (portable) | 1 bis rue Alexandre Darracq, 37320 Esvres-sur-Indre |
| Marchés Amboise / Beaujardin | numéro de Veigné | — |

Dans l'app : `SHOP_TELS_FIXES` (tickets), `SHOP_ADRESSES`, `SHOP_TELS` (portables, message d'accès pros).

## Stack

- **Frontend** : HTML/JS vanilla single-file (~6500 lignes, ~280 Ko)
- **Backend** : Supabase (PostgreSQL + RLS)
- **Realtime** : Supabase Realtime channels
- **Déploiement** : GitHub Pages
- **Pas de build tools**. Pas de webpack, pas de React.

## Fichiers clés

- `index-cloud-test.html` : fichier principal de l'app (tout est dedans)
- URL live : https://lbdd2014.github.io/bles-de-demain/index-cloud-test.html
- Supabase : https://utavpdhphdztvrmzyeeo.supabase.co

## Convention BDD critique

`product_id` est stocké en **TEXT** (ex : `vt_fou`, `vp_ord`), **pas en UUID**.
Toute nouvelle table doit utiliser `product_id TEXT`.

## Sécurité BDD (migration-securite-v1b, 2026-07-30)

- La clé publique n'a **plus le droit DELETE** sauf sur ~20 tables où l'app supprime
  réellement (liste dans `migration-securite-v1b.sql`). Les nouvelles tables n'ont
  **pas** DELETE par défaut : si une nouvelle fonctionnalité fait du `.delete()`,
  ajouter `GRANT DELETE ON public.ma_table TO anon;` dans sa migration.
- **Sauvegarde nocturne** (pg_cron, 1h30 UTC) : toutes les tables → `db_backups`
  (jsonb, rétention 10 jours). Table append-only : l'app peut lire, jamais modifier.
  Restauration = régénérer les lignes depuis `db_backups.data`.

## Connexion équipe (v20.289 — front EN LIGNE depuis le 25/10/2026 avec la v20.290, SQL pas encore lancé : mode doux)

Constat : app équipe et page client partagent la même clé publique, les règles de base disent
« tout le monde peut tout ». Le code boutique et le PIN sont des barrières d'écran. Réponse validée
par Phil : **le code boutique devient la clé**, sans rien distribuer de nouveau.

- **Comptes** : un compte Supabase Auth par ligne de `boutique_codes` (`<boutique>@lbdd.app`,
  mot de passe = le code), créés et tenus à jour par un trigger (`migration-v20.289-auth-equipe.sql`).
  Compte `backoffice` = le PIN. `master` = code maître. Nouveau code possible : `marche` (marchés).
- **App** : taper le code = `signInWithPassword`. Le code est mémorisé sur l'appareil (`boutiqueCode`)
  pour rouvrir la session sans rien demander (rechargement, session expirée, lock day). Mode « doux »
  tant que le verrou n'est pas posé : un code juste sans compte créé laisse entrer comme avant.
  `authStrict` = la base a répondu « permission denied » à la clé publique → le code est toujours demandé
  (marchés compris) ; l'accueil reste affiché. fabrication.html ouvre la même session (même navigateur).
- **Page client pro.html** : plus aucune lecture/écriture directe des tables, uniquement les fonctions
  `pro_page_*` (SECURITY DEFINER) qui ne répondent qu'au lien présenté ; le lien secret ne sort jamais.
- **État au 25/10** : le front est en ligne (fusion de la branche pour la v20.290), mais
  `migration-v20.289-auth-equipe.sql` n'a pas été lancé : l'app tourne en mode doux, rien ne change pour l'équipe.
  ⚠️ pro.html passe déjà par les fonctions `pro_page_*` : elles existent en base (sinon la page client
  afficherait « Connexion impossible ») — vérifier au moindre doute avec `select proname from pg_proc where proname like 'pro_page%'`.
- **Bascule en 3 temps** : (1) `migration-v20.289-auth-equipe.sql` (sans risque, comptes + droits
  authenticated + fonctions) ; (2) mise en ligne du front, chaque appareil retape son code une fois ;
  (3) le jour choisi, `migration-v20.289b-verrou.sql` (clé publique révoquée). Retour arrière :
  `migration-v20.289c-deverrou.sql`. Avant (3) : un code réglé pour CHAQUE site utilisé, marchés compris.
- **v20.373 — codes vérifiés par la base (12/12/2026, `migration-v20.373-codes-verifies-par-la-base.sql`)** : le code maître = code
  BackOffice était **écrit en clair dans l'app** (`BACKOFFICE_PIN`, replis `|| '2412'`, fichier public sur GitHub Pages) → le compte
  BackOffice (qui voit tout) était ouvert à qui lisait le source. Désormais : **aucun code dans le source** (test spec 70) ; le cadenas
  BackOffice = même pavé que les boutiques (`openBackOfficePin` → `authSignIn('backoffice')`) ; règle `codes_equipe` : les lignes
  `master` / `backoffice` de `boutique_codes` ne se lisent / n'écrivent que depuis les comptes master / backoffice ; le code maître se
  vérifie par **`lbdd_code_ok(id, code)`** (`codeServeurOk`, `askCodeOuMaitre` : Stock Pât., Prod Noël, chefs, marchés, Metro,
  garde-fou « Changer ») et Fabrication par **`lbdd_code_boutique(code, ids)`** (`fabCodeBoutique`, 6 points, touche ✓ pour un code à
  4 chiffres) ; 0,5 s d'attente sur un mauvais code ; refusées à la clé publique dès le verrou. **BackOffice → Codes** : ligne 🔒 BackOffice,
  nouveau code = **6 chiffres**, ni évident (000000, 123456, 121212…) ni déjà pris (`codeTropFaible`). Phil passe tous les codes à
  6 chiffres après la mise en ligne, **jamais l'ancien code maître** (public pour toujours dans l'historique GitHub).
- **v20.394 — même code pour plusieurs boutiques (14/12/2026)** : Phil : « pouvoir mettre le même code à 6 chiffres si je le souhaite », choix
  « Boutiques seulement ». `codeTropFaible` ne refuse plus un code déjà pris par une autre ligne **boutique** (boutiques, livreur, marchés, chefs,
  page Allergènes) ; le **BackOffice et le code maître ne peuvent jamais être égaux à un code boutique** (`CODES_PERSO`), mais peuvent l'être entre eux.
  Fabrication (`fabCodeSites`, `pinChoisirSite`) : un code qui ouvre plusieurs sites affiche **« Quel site ? »** (un bouton par site), le site choisi
  est retenu sur la tablette (`fabUnlockBoutique`). Pas de SQL. Test : spec 70.
- Tests : `tests/specs/43-connexion-equipe.spec.mjs` ; le faux Supabase simule auth, les fonctions
  `pro_page_*` et le verrou (`preparePage(ctx, { strict: true })`).

## Convention "supply" par produit × boutique

Chaque produit a une origine par boutique destinataire :
- `on_site` : produit sur place
- `local` : livré par Le Local
- `veigne` : livré par Veigné
- `none` : pas disponible

Exemples :
- Pain Tradition : Veigné=`on_site`, Tours=`on_site`, St-Av=`local`
- Croissant (frozen) : partout=`local`

## RÈGLES DE TRAVAIL OBLIGATOIRES

**Avant d'écrire DU CODE, toujours :**
1. **Reformuler** la demande pour vérifier la compréhension
2. **Lister les questions ouvertes** (ne jamais supposer)
3. **Proposer 2-3 approches** avec pros/cons/effort
4. **Attendre validation EXPLICITE** avant de coder

**Autres règles :**
- SQL séparé du front-end (jamais mélangés dans le même fichier)
- Mobile-first (cible iPad/tablette en boutique)
- Convention `product_id TEXT` pour toute nouvelle table
- Toute règle métier émergente doit être consignée
- Réponses pragmatiques : pas de théorie inutile, solutions concrètes
- Éviter le jargon technique côté communication équipe

## Charte graphique (CSS variables actuelles)

```css
--gold: #CEAB52;       --gold-light: #E8D5A3;    --gold-dark: #8B6914;
--grey: #474950;       --grey-dark: #2E3044;     --grey-light: #5A5C66;
--cream: #FAF6EE;      --brown: #3D2B1F;         --brown-mid: #6B4226;
--green: #4A7C59;      --red: #B83232;           --orange: #D4701A;
--blue: #2C5F8A;       --white: #FFFFFF;
```

Typo : Playfair Display + Georgia.
Logo : `logo-splash.png.png` (fond noir, accent or sur "é").

## Architecture fonctionnelle v20.1

### Modules par site

- **Veigné** (10 onglets) : Reap. / Prev.Pain / Prev.Pat / Traiteur / Ventes / Special / Prod. / Recap / Livr. / Msg
- **Tours** (7 onglets) : Reap. / Prev.Pain / Prev.Pat / Traiteur / Ventes / Special / Recap
- **St-Avertin** (6 onglets) : Reap.Pain / Reap.Vienn / Prev.Trait / Ventes / Special / Recap
- **Le Local** (5 onglets) : Prod.Reap / Prod.St-Av / Stock / Special / Msg
- **Livreur** (2 onglets) : Tournee / Messages
- **Marchés** : Tableau marche
- **BackOffice** (PIN protégé) : Produits / Categ. / Valorisation

### Règles métier clés

**Prévis (prévision quotidienne)** :
- 3 onglets par boutique : Pain (pains+viennoiseries) / Pâtisserie (petits+gros gâteaux) / Traiteur (sandwiches)
- Toggle `a_previs` configuré par catégorie en BackOffice (pas hardcoded)
- Prévis quotidien = ce que la boutique produit/plaque pour le lendemain

**Réappro (réassort externe)** :
- Veigné : 2 sections (Surgelés-Brioches + Ingrédients)
- Tours : 3 sections (Pâtisserie Veigné + Surgelés Local + Ingrédients)
- St-Avertin : 2 onglets séparés (Reap.Pain + Reap.Vienn-Brioche)
- Bouton "Envoyer à X" par section
- ~~Valeurs persistantes semaine en semaine~~ → **v20.253 (23/09/2026)** : une commande
  **déjà envoyée** ne se recopie plus toute seule (envoyé = remis à zéro). Seul un brouillon
  jamais envoyé est reproposé à J+7. Reprise sur demande : ↩️ Comme la dernière fois /
  📅 Comme la semaine dernière (écrans St-Av + Cmd Veigné Pât. ; Tours : Hier / Semaine dernière)
- Priorité affichage : Tradition, Tradition Graines, Baguette Épeautre en tête

**Stock Local** :
- 4 colonnes : Stock théo + Stock réel + Écart + Seuil
- Théo = auto (dernier réel + receptions − sorties réappro)
- Réel = saisi à l'inventaire physique
- Bouton Réception pour livraisons entrantes
- Alerte rouge si réel <30% du seuil, orange 30-50%, vert sinon
- Écart en rouge si gap absolu >10%

**Dépannages de farine entre sites (v20.327, suite contrôle BV Tours 22/10/2026)** :
- C'est **celui qui reçoit** les sacs qui note le dépannage, au moment où il les range :
  Fabrication → Prod. du jour → 📥 « J'ai reçu des sacs d'un autre site » (sacs entiers + kg du sac entamé, au menu)
- Bandeau rouge sur Prod. du jour si une farine bio passe **sous zéro de plus de 10 kg** depuis le dernier
  comptage → il manque une entrée (dépannage ou bon de livraison)
- Même farine + même trajet + même jour déjà noté → l'app demande confirmation (évite le double comptage avec 🚚 Dispatch)

**Tournée livreur** :
- Réappros groupés par boutique
- Validation ligne par ligne OU "Tout valider [Boutique]" (PAS de bouton global)
- Si qty short : livreur saisit qty réellement livrée
- Auto-déduction Stock Local pour viennoiserie + brioches uniquement
- Colonnes : `livre_at`, `qty_livree`, `livre_by`

**Ventes** :
- Matin(J) = Prévis(J-1) − J1(J-1) + ajustements
- Pré-remplie mais éditable, conserve valeur d'origine pour tracking gap
- Bouton ✖ Ventes : désactivation globale via BackOffice

**Commandes spéciales** :
- Heure butoir J-2
- Saisies par boutique, traitées par destinataire (Local ou Veigné)
- **Tout ce qu'une vendeuse tape à la main doit être visible en production, en direct**
  (v20.277-279, 14/10/2026) : note par produit ✏️, note de commande ⭐, produit en texte libre 📝.
  Rendu partagé `specialNotesHtml()`. Écrans concernés : Prod. St-Av, bloc « Spéciales du jour »
  (ouvert tout seul s'il y a quelque chose à lire), colonne ⭐ Spé cliquable (détail client par
  client), vue Production de l'onglet Fêtes, bloc « Plaquettes & messages à écrire » à Veigné
  (une plaquette par note, notes par produit comprises, pour les gâteaux faits ailleurs).
  Rechargement en direct via Realtime, jamais pendant une saisie.
  **Mais chaque atelier ne voit que ce qui le concerne** (v20.281) : une note sur une ligne
  faite au Local n'ouvre rien et ne s'affiche pas à Veigné (et inversement) ; la note de
  commande vaut pour tous ceux qui fabriquent une ligne. Sinon Veigné « voit toutes les commandes ».
  Tout nouvel écran de production qui affiche des commandes doit afficher ces notes, filtrées ainsi.

**Pros — deux créneaux par jour (v20.290, 25/10/2026, cas Le Strapontin et Le Châteauneuf)** :
- Deux restos de Tours qui **viennent chercher** (`tournee: retrait`) et commandent **pour le matin ET pour
  l'après-midi** du même jour. Strapontin : Tradition seule ; Châteauneuf : Tradition + Grande Tourte de Meule.
  Création : `migration-v20.290b-strapontin-chateauneuf.sql` (produits retrouvés par leur nom, lien client généré).
- Modèle : `pro_orders.creneau` (`matin` par défaut / `apres_midi`) ; fiche `pros.creneau_aprem`
  (`null` = un seul créneau, sinon `{ actif, butoir_decalage (0 = jour même), butoir_heure, livraison }`).
  L'après-midi **reprend les jours cochés** du matin avec sa propre heure limite (défaut : jour même 11h,
  retrait vers 15h). Réglable dans la fiche BackOffice et dans « ⏰ Horaires des pros » (bloc partagé).
- Une commande par créneau et par jour, **indépendantes** (modifier/annuler l'une ne touche pas l'autre) ;
  les morceaux par site d'une commande sont ceux du même créneau. Helpers `proCreneauCfg`, `proDeuxCreneaux`,
  `proCreneauBadge` (app) / `creneauCfg`, `deuxCreneaux` (pro.html).
- pro.html : boutons Matin / Après-midi sous les jours, « la dernière fois » lue par créneau, un jour passe
  « déjà commandé » seulement quand plus aucun créneau n'est libre. **Un pro à un seul créneau ne voit rien de nouveau.**
- Écrans équipe : badge 🌅/🌇 sur les cartes (onglet Pros, à anticiper, récap semaine), matin avant après-midi ;
  production : une ligne par pro **et** par créneau dans le détail d'un produit ; grille semaine : ligne 🌇 à part.
- Tests : `tests/specs/44-pros-deux-creneaux.spec.mjs`.
- **v20.291 (25/10)** : dans la carte d'une commande, **changer le pro, la date ou le créneau déplace la commande**
  (les morceaux d'origine sont réécrits, `origProId` / `origDate` / `origCreneau` dans `saveProOrderSplit`) ;
  avant, ça créait un doublon sous le nouveau pro en laissant l'ancien (commande du QG de Loulou tapée sur « la folie »).

**Page client pro.html — anti-doublons (v20.362, 02/12/2026)** : le 01/12, 14 commandes pros de novembre en double (Loire Valley Lodge :
10 copies identiques le 24/11 à quelques secondes d'écart, `created_by` pro_self) : « ✓ Valider » n'avait **aucun verrou**, un client qui insiste
sur une page lente envoyait autant de créations. Désormais (1) **verrou d'écran** : `saving` + bouton `#btn-valider` grisé « ⏳ Enregistrement… »
le temps de l'enregistrement (`saveOrder` = verrou, `saveOrderInner` = le travail), relâché quoi qu'il arrive ; (2) **garde-fou en base**
(`migration-v20.362-pro-page-anti-doublons.sql`, **lancée le 02/12/2026**, fonction `pro_page_upsert_order`) : une création qui retrouve une commande non annulée du
même pro, même jour, même boutique, même créneau, créée par la page client **il y a moins de 2 minutes** la **remplace** au lieu d'en faire une
deuxième ; au-delà, création normale. Sans colonne nouvelle, signature inchangée ; le faux Supabase des tests imite le garde-fou. Test : spec 36.

**Prix de vente sur la fiche produit (v20.364, 02/12/2026, fichier OneDrive « liste produits.xlsx » de Phil, migration
`migration-v20.364-prix-vente.sql` **lancée par Phil le 02/12/2026**)** : l'app ne connaissait que le prix de cession (pros) et la carte des fêtes. `products.prix_vente` +
`prix_vente_unite` (`piece` défaut / `kg` / `100g`), réglables dans BackOffice → Produits (case « vente » + unité à côté du prix de cession,
`upsertProductPrixVente`). **Hors carte d'une commande spéciale : un produit à prix pièce arrive avec son prix sur la ligne** (`prixVenteAuto`,
modifiable, « sans prix » possible) ; au kg / aux 100 g → rappel « 8,00 € / kg » (`prixVenteRappel`), la vendeuse tape le prix pesé. Données
du 02/12 : 113 fiches renseignées depuis le fichier (feuilles Pains / Viennoiseries / Pâtisseries / Traiteur ; Éphémères et produits retirés
ignorés), tourtes de meule au prix pièce du flyer, Cannelés et Madeleine 1,40 (le « 6 € les 5 » reste en caisse), Stick Pistache = Finger
pistache 4,95 ; **24 fiches créées en vente, aucune boutique cochée** (visibles dans le choix hors carte, rien dans Ventes ; cocher la boutique
sur la fiche si elle doit les compter) ; Financiers, Madeleine, Finger noisette réactivées. Sauvegardes `data-backups/2026-12-02-prix-vente-avant.json`
et `2026-12-02-fiches-creees-v20-364.json`. Export Excel des produits : colonnes prix_vente / prix_vente_unite. Test : spec 64.

**Pros — prix visibles seulement en BackOffice (v20.292, 26/10/2026)** : `prixVisibles()` =
`currentBoutique === 'backoffice'`. Onglet Pros des boutiques (cartes + formulaire), tournée livreur et
ancien espace pro intégré n'affichent que les quantités ; `prix_applique` reste enregistré sur chaque ligne
pour les récaps / la facturation du BackOffice (fiche prix spéciaux, Récap, Semaine inchangés). Tout nouvel
écran équipe qui montre une commande pro doit passer par `prixVisibles()`. Test : spec 45.

**Pros — « 💶 Mise en compte » (v20.293, 26/10/2026)** : « c'est notre façon à nous de dire que c'est entré
dans la caisse ». Colonnes `pro_orders.mise_en_compte_at / _by` (`migration-v20.293-mise-en-compte.sql`). Bouton sur
chaque carte de l'onglet Pros (un tap = heure + boutique, un second = annulé ; rien sur annulée / brouillon).
Chaque boutique compte **les commandes qu'elle prépare** (`boutique_source`), Le Local compris, St-Avertin non.
Bandeau « oublis à rattraper » : ligne « 💶 Commandes pros pas mises en compte » avec les noms des pros, jours
passés + **aujourd'hui à partir de 17h** (`OUBLIS_PROCOMPTE_HEURE`) **ou dès que les ventes du jour sont validées** ;
rappel (toast) à la validation des ventes (`rappelProsEnCompte`). BackOffice → Oublis : ligne par site. Test : spec 46.
**v20.294 — Livreur** : « au Local c'est lui qui met en compte ». Bouton 💶 sur ses cartes de tournée (toutes les
commandes qu'il livre, Local et Veigné), `mise_en_compte_by = 'livreur'`. **Pop-up** (`livreurProsEnComptePopup`,
liste + bouton 💶 par commande + « Plus tard ») : à la **dernière livraison pro cochée** du jour, et à l'ouverture de la
Tournée **à partir de 17h**, une fois par jour. Le Local garde sa ligne dans le bandeau. Test : spec 47.

**Pros — « 📦 Les pros commandent par colis » (v20.340, 05/11/2026, cas Terre y Fruits)** : la fiche « Nougat de Tours Indiv. » est en
caisse de 60 pour le congélo tourier (v20.335) et, depuis la v20.275, un conditionnement sur la fiche s'imposait AUSSI aux pros (compteur pro.html
en colis) → Terre y Fruits tapait 10 et la commande enregistrait 600 (1500 le 28/10 ; Prod. Touriers a retiré 10 caisses du congélo le 05/11).
Désormais `products.pros_colis` (case « Pros » sur la fiche, BackOffice → Produits, édition et création) : **cochée = les pros commandent par
colis** (`proPackOf` / `packOf` de pro.html), décochée = pièces même si la fiche a un conditionnement. Cochée d'office par la migration
`migration-v20.340-pros-colis.sql` pour les 6 produits du Relais d'Amboise seulement (Phil, 09/11 : les Minis restent à la pièce pour les pros ;
règle générale : les pros des touriers commandent à la pièce, sauf ceux qui prennent du surgelé en caisse/sac). Données corrigées le 05/11 (600 → 10,
1500 → 25, stock nti −5 → 4,83, `production_done` 05/11 remis à 10 / 0,17 caisse ; sauvegarde `data-backups/2026-11-05-nougat-terre-y-fruit-avant.json`).
Test : spec 38. Tout nouvel écran pro qui compte des colis passe par `proPackOf` / `packOf`, jamais par `conditioning_qty` directement.

**Pros — « page séparée » dans un groupe (v20.346, 10/11/2026, cas Dakota)** : Dakota Café Tours et Chambray étaient dans le groupe `dakota` :
chacun de leurs deux liens ouvrait une page avec les DEUX cafés côte à côte, et enregistrer la journée réécrivait les lignes des deux (erreur le
10/11). Phil : « qu'ils puissent commander chacun de leur côté sans toucher la commande de leur collègue ». `pros.page_separee` (case « Chaque
établissement a sa propre page de commande » sous le champ Groupe de la fiche) : **cochée = le lien de la fiche n'ouvre que cet établissement**
(`pro_page_etabs` : la fiche du lien seule, et un établissement « page séparée » n'apparaît jamais chez un autre) ; le groupe ne sert plus qu'au
« ↳ Total Dakota » de Pièces par client. `migration-v20.346-pros-page-separee.sql` (colonne + fonction + Dakota remis en groupe, pages séparées ;
le 10/11 le groupe avait été retiré en urgence, sauvegarde `data-backups/2026-11-10-dakota-groupe-avant.json`). pro.html inchangé. Test : spec 36.

**Pros — couper une fiche demande confirmation (v20.365, 06/12/2026, cas Kami)** : le bouton ON/OFF de BackOffice → Pros coupait d'un appui,
sans question ; Kami a été coupé par erreur → leur page affichait « Compte temporairement inactif » (= fiche `actif = false` ; lien supprimé =
« Lien invalide ou expiré »). Désormais ON → OFF passe par un `confirm` qui nomme le pro et prévient que le lien ne marchera plus ; OFF → ON reste
en un appui (`togglePro`). Pas de SQL. Test : spec 65.

**Commandes internes = fiches pros « interne » (10/11/2026, données seulement)** : Phil : « ça nous arrive de faire des commandes que nous venons
chercher dans les différents sites, moi aussi ; il faudrait pouvoir commander et venir chercher comme un pro ». Fiches `marc_antoine` (06 64 43 58 75)
et `philippe` (réactivée) : boutique principale Le Local, **tout le catalogue** (`catalogue_restreint = null`), tous les jours en **retrait 8h**,
heure limite la veille 23h59, groupe `interne` avec **pages séparées** (v20.346) → ligne « ↳ Total Interne » dans Pièces par client. Chacun a son lien
(📱 Liens pros) ou l'équipe saisit dans l'onglet Pros. Elles suivent tout le circuit pro : production 💼 Pros, « ✓ parti » pour les retraits.
**v20.347 — Phil : « pas de mise en compte, pas de prix »** : une fiche du groupe `interne` (`proEstInterne`, `PRO_GROUPE_INTERNE`) n'a **aucun prix
appliqué** (`getProAppliedPrice` et `appliedPrice` de pro.html renvoient null, même avec un prix de cession ou un prix spécial) et **pas de mise en
compte** : pas de bouton 💶 sur ses cartes, absente du pop-up du livreur, du rappel à la validation des ventes, du bandeau des oublis et de
BackOffice → Oublis. Pas de SQL (le groupe sert de drapeau). Tests : specs 46 et 36.

**Marchés — produits du stand (v20.341, 09/11/2026)** : Phil : « une coche pour choisir quel produit figure dans les marchés d'Amboise et
Beaujardin ». `products.marches text[]` (`migration-v20.341-marches-produits.sql` : liste de départ = les produits saisis sur un marché depuis le
01/10, posés sur les DEUX marchés). Tableau marché : seuls les produits cochés pour le marché affiché (`marketProduitChoisi`) **+ tout produit qui a un
chiffre ce jour-là** (`marketRowActive`) ; aucun produit coché pour un marché = tous les produits comme avant. « ⚙️ Choisir les produits » (barre du
filtre, **code maître** via `askCodeModal`) = une case par produit, enregistrée à chaque tap (`marketChoixToggle`), liste à part par marché. Mêmes
cases « Marchés » sur la fiche produit en BackOffice (édition + création). Test : spec 58.

**🧺 Feuille de marché (v20.397, 14/12/2026, maquette `marche-prod-mockup.html`, migration `migration-v20.397-feuille-marche.sql` **lancée par Phil le 14/12/2026**)** :
Phil : ses feuilles Excel « Quantités MARCHE d'AMBOISE / BEAUJARDIN » (Cmd / Cmd tranchées / Marché / Total / Retour / X ou rectifié),
« mêmes mises en page qu'à Noël ». Constat 14/12 : le Tableau marché n'avait servi que 2 jours depuis octobre (l'équipe est sur l'Excel).
- **Tableau marché** : sous chaque pain qui a un chiffre, **BC / PTC par boutons − N +** pour chaque case (Marché, Cmd, Cmd 🔪), plafonnés au
  chiffre de la case, **le reste = doré** (`market_entries.cuisson` jsonb `{ marche: {bc, ptc}, commande: {…}, commande_tranchee: {…} }`,
  `marcheCuisson`). Les autres consignes (7 cm, tranché fin…) restent dans la note du produit. **Retour** (≠ Pertes = jeté) + destination
  **Veigné / St-Avertin / Beaujardin** (Beaujardin seulement depuis Amboise) (`retour`, `retour_dest`, `marcheRetourDest`).
- **Retour → Veigné / St-Avertin = ajouté au Matin de ses Ventes le lendemain** (`marcheRetoursBoutique` dans `autoFillMatinFromYesterday`).
  **Retour → Beaujardin = déduit du marché de Beaujardin** (« déduire le reste ») : dernier Amboise des 6 jours avant (`marcheRetoursVers`), colonnes
  « Retour Amboise » / « À faire » sur la feuille, total Beaujardin de la production du Local diminué (`loadMarketUpcoming`).
- **« 🧺 Feuille »** (bouton du Tableau marché + « 🧺 Feuille Amb. / Beauj. » dans Prod. Boulangers et Prod. Touriers du Local), lecture seule,
  plein écran (`openMarcheFeuille`, `renderMarcheFeuille`) : onglets des jours de marché (± 2 semaines + jours déjà saisis, marchés déplacés compris),
  **🥖 Pains / 🥐 Touriers / 🍰 Pâtisserie** (`marcheFamille` : pains = catégorie pains ; pâtisserie = bûches, bûchettes, Mont-Blanc → **fait à Veigné** ;
  tout le reste (viennoiserie, tartes rustiques = gourmandes, tartelettes, basques, flans, cookies, chouquettes) → **fait au Local**, choix de Phil),
  note du marché, consignes en rouge, puces BC / PTC / doré. **🖨 Imprimer A4** (portrait, colonne ✓ = « X ou rectifié » au chargement).
- **Production du Local** : sous le nom, « 🧺 Amb. 60 : 6 BC · 40 PTC · 14 dorés · note » (`marcheRappelHtml`).
- **v20.399 — sous-ligne repliée** (Phil, 14/12 : « ça veut dire quoi tes chiffres », PTC bloqué à 1 sur une commande d'un pain) : sous chaque produit, un bouton
  **« 🔥 Cuisson · ↩️ Retour »** + le résumé (« 6 BC · 40 PTC · ↩️ 3 → Beaujardin ») ; ouvert = « **Sur les 15 du marché :** BC / PTC / N dorés », « Sur les 4 de la
  commande : … », « ↩️ Revenu du marché : … part à … » (`marcheSousOuvert`, `marcheSousToggle`). BC + PTC ne dépassent jamais le chiffre de la case.
- **v20.400 — un bloc par produit** (Phil : « on voit mal que la cuisson et le retour sont sur la bonne case ») : chaque produit du Tableau marché = un bloc
  (`.market-item`, bandes alternées, trait épais entre deux produits), **bouton « 🔥 Cuisson · ↩️ Retour » + résumé sous le nom du produit** (`marcheSousBoutonHtml`),
  panneau ouvert dans le même bloc, bordé d'or, titré « <produit> · cuisson et retour ».
- **v20.401 — Prod. Boulangers : seulement le marché du jour** (Phil : « pourquoi j'ai Beaujardin le vendredi ») : le pain du marché se cuit le jour même, la
  colonne et le total ne comptent que le marché de la date affichée. **v20.416 (17/12) : Prod. Touriers pareil** (Phil : « le marché d'Amboise apparaît toute la semaine », « comme St-Avertin ») : colonne du marché le jour du marché seulement. Rappel sous le nom **compact** : « 🧺 Amb. » + puces
  BC / PTC / doré + note sur une ligne (complète au survol).
- **v20.398 — ce que Veigné fait pour les marchés** (Phil, 14/12 : cake citron et cake marbré « doivent apparaître à Veigné et au Local en consultation,
  pour pas qu'ils oublient et pour que Veigné puisse l'envoyer ») : **bûches, bûchettes, Mont-Blanc et cakes** (`marcheFamille`, nom « cake ») = fait à Veigné.
  Tiroir **« 🧺 Marchés »** (`marcheVeigneTiroirHtml`, lecture seule, marchés des 3 prochains jours) : à Veigné (« À produire » : « à faire et à envoyer ») et
  au Local (Prod. Boulangers / Touriers : « vient de Veigné, à charger »). « Cake chocolat » renommé « Cake marbré chocolat » ; les deux cakes cochés sur les marchés.
  **Ajouter une case au marché** : ⚙️ Choisir les produits (Tableau marché, code maître) pour une fiche existante ; fiche nouvelle = BackOffice → Produits, cases « Marchés ». Test : spec 87.
- **Une fiche par taille** (Phil) : créées le 14/12 « Intégral 600 g / 700 g / 800 g / 1 kg » et « Petit épeautre 1,5 kg » (gros, 1,5 kg cru), marchés seulement
  (aucune boutique), `data-backups/2026-12-14-fiches-marche-creees.json` ; **« Petit Épeautre » `vp_pep` = le petit (500 g cru)**. Figues = poids unique ;
  grand / petit pain d'épices = consigne (« grand = un cadre entier »).
- Sans la migration : tout s'affiche, mais pas de BC / PTC ni de retour (bandeau orange). Test : spec 87.
- **Premier marché repris de l'Excel (14/12, données)** : Beaujardin du 19/12 saisi d'après les photos + explications de Phil (69 lignes, `updated_by`
  `claude-excel`, sauvegarde `data-backups/2026-12-14-marche-beaujardin-19-12-saisi.json`). Lecture des feuilles de Phil : **baguettes (Tradition, graines,
  épeautre) en bacs** sur l'Excel → **saisies en baguettes dans l'app, 20 par bac** (Phil, 14/12 : « en baguettes » ; la colonne Matin SA du Local compte en baguettes), BC / PTC dans les boutons, brioches Gabriel / Cannelle 1 cadre = 24 boules, cannelés 1 plaque = ½ caisse,
  **viennoiserie en plaques → pièces** (pain au chocolat × 12, croissant × 12, pain aux raisins × 8, amandes 1 = 6 + 6), chaussons a+b = cassonade + rayés,
  cookies choco + caramel noisette, flans = 4 pers. au marché, focaccia = 4 sortes, tartes gourmandes = Tarte rustique. Fiches créées : Tarte fine tomate,
  Tarte fine courgettes (exclusives marché), Focaccia (marché, 4 sortes), Pain comté noix, Mont-Blanc (pâtisserie → Veigné) ; 47 fiches cochées sur les deux marchés (Pain du Mois `vp_moi` compris).

**📷 Commandes clients des marchés — photo du carnet (v20.417, 17/12/2026, migration `migration-v20.417-marche-commandes-carnet.sql` **lancée par Phil le 17/12/2026**)** : Phil : l'équipe
note les commandes du marché sur un **carnet papier** (« Donnio : 1 Kho 1kg (T) », « Le Fortier : 3 blés anciens BC + 8 p. raisins ») ; choix « façon A ».
- Tableau marché → bloc **« 🧾 Commandes clients »** : **📷 Photo du carnet** (photos ou PDF, plusieurs à la fois) → `lire-facture` avec `{ carnet: true }`
  (tout compte de l'équipe ; la liste des produits du marché est envoyée pour rapprocher) → écran de vérification : un bloc par client, produit (liste du
  marché puis les autres), − N +, 🔪 Tranché, BC / PTC, précision (« 7 cm »), « carnet : « … » » ; **orange** = mal lu ou produit à choisir (✓ Valider
  bloqué tant qu'une ligne n'a pas de produit) ; « Ce qui change dans le Tableau marché : Cmd 3 → 6 ». **✏️ À la main** = même écran vide ; ✏️ / 🗑 par client.
- **Pas de téléphone** (Phil : au marché on ne le prend pas). **Doublons** : un client déjà enregistré ce jour-là (nom sans accents / majuscules) →
  « Remplacer par celle-ci » (par défaut) / « Ajouter en plus » / « Garder l'ancienne ».
- `marche_commandes` (une ligne par client × produit : `client`, `product_id` TEXT, `qty`, `tranche`, `cuisson` bc/ptc, `note`, `lot`). **Les cases Cmd et
  Cmd 🔪 (et BC / PTC des commandes) d'un produit qui a des commandes = leur somme, en lecture seule** (`marcheCmdAppliquer`, `marcheCmdVerrou`) : la production
  lit toujours `market_entries`, rien n'est compté deux fois. Produit sans commande du carnet : cases tapées à la main comme avant.
- **Feuille de marché** : « 👤 Le Fortier 3 BC · Donnio 2 🔪 (1 kg) » sous chaque produit (écran + A4) ; **🥐 Touriers et 🍰 Pâtisserie sans colonne ni chiffre
  « tranchées »** ; lignes **dans l'ordre de l'atelier** : pains par bandeaux du Planning (couleurs), le reste par catégorie comme leur écran de production
  (`marcheFeuilleSeq`). **Prod. Boulangers** : colonne **« Amb. 🔪 »** à côté du marché le jour du marché (cachée s'il n'y a rien à trancher), la colonne du
  marché montre le reste (`marketTrMids`). « Reprendre la semaine d'avant » n'efface plus les commandes du jour.
- Module `marche-carnet.js` (chargé par l'app). Sans la migration : message dans le bloc, rien d'autre ne change. Test : spec 93.
- **Une ligne du carnet sans fiche n'arrive dans aucune production** (ni Tableau marché, ni feuille, ni Prod.) : toujours la relier à une fiche.
  Fiche **« Bouchée à la reine »** `bouchee_reine_marche` (traiteur, marchés, faite au Local) créée le 19/12 pour le 31/12.
- **v20.459 (30/12) — photo d'iPhone sur PC + écran plus pratique** (Phil : « pas pratique », option B) : le 30/12 à 17h15, une photo **HEIC** envoyée depuis un PC Windows
  a été refusée (Windows ne l'ouvre pas, l'app l'envoyait telle quelle) et Beaujardin du 9/01 a été tapé à la main. **`photo-heic.js`** (`photoReduire`) = le seul chemin d'une photo
  vers la lecture (carnet, 📸 Bon, 🧾 Factures) : JPEG 2400 px, HEIC converti par `heic-to.js` (3 Mo, chargé seulement au besoin), fichier illisible = message clair, jamais envoyé.
  Écran : **photo à côté** (− / + pour agrandir, une page par bouton, « page 2 » sur le client), **pages lues en même temps**, **🔄 Relire** sans reprendre la photo (les autres pages
  gardent leurs corrections), messages en clair (`mcErreurTxt`), **tous les produits vendus** envoyés à la lecture, ceux hors du marché signalés (`mcProduitsLecture`),
  un poids écrit au carnet reste toujours dans la précision (`mcNotePoids`). Pas de SQL, `lire-facture` inchangée. Pas repris : scan des bons bio de Fabrication. Test : spec 108.
- **v20.421 (19/12) — Prod. Touriers montre tout produit du marché du jour fait au Local** (`marcheTourierDuJour` : même règle que
  la feuille 🧺, ni pain ni Veigné) : basque, focaccia, pâte feuilletée, tarte rustique, plateaux, bouchées. Avant : seulement viennoiserie,
  brioches et pâtisserie St-Av. **Marchés de Noël 2026 déplacés au jeudi** (Amboise 24 et 31/12) : rien à régler, tout se lit par date ;
  le 19/12 une tablette avait saisi Amboise sur le ven. 25 → passé sur le 24. **v20.422 : mignardises (plateaux mini sucrés) = Veigné** (feuille 🍰, tiroir 🧺 de Veigné, pas chez les touriers). Test : spec 96.
- **v20.423 (19/12) — la feuille 🧺 se modifie** (Phil : « je vois mes marchés mais je n'arrive pas à les modifier ») : un appui sur une ligne
  (✏️) = fenêtre (`marcheFeuilleEditer`, `mfEdEnregistrer`) : Marché − N +, Cmd / Cmd 🔪 à la main **ou**, si le produit a des commandes du carnet,
  une ligne par client (quantité, 🔪, BC / PTC ; à 0 = ligne retirée, Cmd recalculée), BC / PTC (pains), retour + destination, consigne.
  **« + Ajouter un produit »** (produits cochés pour ce marché, recherche 2 lettres = tous) pour un produit qui n'a rien ce jour-là.
  **« Reprendre la semaine d'avant » = le dernier marché tenu dans les 14 jours** (avant : 7 jours pile → un marché déplacé ne trouvait rien,
  d'où Amboise saisi sur le ven. 25). **Beaujardin le mercredi 23/12/2026** (exceptionnel). Test : spec 97.
- **19/12 — « petit pain blanc » renommé « Petit pain tradition »** (même fiche `petit_pain_blanc_pxsmqg`, Phil : « petit pain trad et petit pain tradition
  c'est la même chose »). **v20.424** : dans 🎄 Prod Noël, les fiches petit pain tradition / graines tombent sur les lignes « Petits pains trad / graines »
  (`NOEL_FICHE_ALIAS`, commandes et marché d'Amboise) : avant, le marché faisait une 2e ligne et les commandes sur la fiche n'étaient pas comptées.

**Pros — « 🚑 Dépannage » (v20.342, 09/11/2026, cas Dakota Chambray)** : Phil : « passer une commande une fois la date échue pour dire que nous
avons livré » (appel le samedi matin pour 100 burgers oubliés, faits et livrés, rien dans l'app). BackOffice → Pros → bouton rouge
**🚑 Dépannage** (`openProDepannage`, `adminProsView = 'depannage'`) = le formulaire habituel (`renderProOrderForm`), date du jour par défaut,
passée possible. À l'enregistrement : **statut `livre` d'office**, `created_by = 'depannage:backoffice'` → badge rouge « 🚑 dépannage » partout où
`proCreneauBadge` s'affiche (cartes Pros, grille semaine, récaps, tournée), note préfixée « 🚑 Dépannage. », **stock sorti comme à la livraison
cochée** (`proDepannageStock` : `proStockSortieCommande` pour le Boul. Pro + congélo tourier pièces ÷ pièces par caisse, règle ❄️). La mise en
compte reste à faire. **Si le pro a déjà une commande ce jour-là (même créneau), elle s'ouvre en modification** (`proDepannageCheckExisting`,
bandeau « Rajout ») : une « Nouvelle commande » écraserait l'existante (`saveProOrderSplit` réécrit les morceaux du jour) ; seules les lignes
ajoutées sortent du stock, note « 🚑 rajout dépannage ». `renderProOrders` en BackOffice ne rend que ce formulaire puis revient à la liste des pros.
Pas de SQL. Test : spec 59. `migration-v20.293-mise-en-compte.sql` n'avait jamais été lancée (constaté le 09/11, bouton 💶 muet depuis le 26/10) → **lancée le 09/11/2026**.

**Pièces par client — par produit (v20.343, 09/11/2026)** : Phil : « trier par sorte : Dakota, nombre de burgers / mois, de hot dogs / mois ».
Dans « 📊 Pièces par client » (onglet Pros de chaque site) : **un client déplié montre d'abord ses produits du mois** (une ligne par produit,
semaines + mois, `prodRows`), puis ses livraisons ; la ligne « ↳ Total Dakota » se déplie aussi (`proRecapOpenClients['groupe:dakota']`).
Boutons **Par client / Par produit** (`proRecapVue`) : la vue produits = une ligne par produit tous clients confondus, un produit déplié = qui en a
pris. Même filtre de site, mêmes exclusions (brouillons, annulées), CSV inchangé. Le Récap du BackOffice (par pro, en €) ne change pas. Test : spec 37.

**🗓️ Production de la semaine (v20.366, 10/12/2026, maquette `production-semaine-mockup.html`)** : Phil : « mes pâtissiers ont besoin
d'une vision pour les trois boutiques » + « un visuel à la semaine comme celui des pros ». Bouton **« 🗓️ Semaine »** en haut de l'écran de
production de chaque atelier (Prod. Boulangers / Prod. Touriers du Local, « À produire » de Veigné et de Tours), sans code, **lecture seule**.
Grille produit × jour (lun → dim, ◀ ▶) : chaque case = tout ce que l'atelier fabrique ce jour-là, **barre de couleurs = pour qui**, un appui
= le détail (pros par nom, clients des spéciales avec heure et boutique de retrait, prévis / commande). Vues **Par produit / Pour qui**,
une case à cocher par source (mémorisée par tablette, `lbdd_ps_off_<site>_<atelier>`). Sources validées par Phil :
- **Le Local · Boulangers** : marchés + magasin St-Avertin (prévis + après-midi − restes d'hier) + réassorts V/T (pain de mie…) + pros du Local + spéciales.
- **Le Local · Touriers** : marchés + St-Avertin (le plus grand de prévis / réassort, v20.198) + pros (viennoiserie / brioches) + spéciales ;
  **réassorts surgelés V/T = congélo (Stock Tourier), case décochée d'office** (Phil : « je veux pouvoir le cacher si je veux »), cochée = caisses × pièces.
- **Veigné** : Boulangerie / 🍰 Pâtisserie (pâtisserie, gâteaux secs, traiteur) / Tout. Magasin Veigné (prévis − restes) + **Tours et St-Av
  (Cmd Veigné Pât., grilles × pièces via `pbMult`)** + St-Av prévis (traiteur / gros gâteaux / gâteaux secs, le plus grand avec sa commande) + pros + spéciales.
- **Tours** : 🥖 Boulangerie (pains, viennoiserie, tartes cuites sur place) / 🥪 Traiteur (traiteur, sec traiteur) / Tout (Phil, 10/12 : « à Tours c'est boulanger / traiteur »). Magasin Tours (prévis − restes) + pros + spéciales.
- Spéciales : seulement les lignes fabriquées ICI (`getItemProductionShop`) ; texte libre et carte de fête sans fiche restent dans les tiroirs de l'écran du jour.
- **« ≈ » en italique** : magasin (prévis ou commande) pas encore saisi pour ce jour, **aujourd'hui et après seulement** → chiffre de la même journée J-7.
- **Fiche réassort rattachée à la fiche vendue de même nom** (`pbVenteKey`, une seule ligne « Eclair Chocolat ») ; le max prévis / commande
  se prend **après** ce regroupement (constat sur les vraies données le 10/12 : Brookie St-Av prévis 4 sur la fiche vente + commande 50 sur la
  fiche réassort donnait 54).
Fonctions `openProdSemaine`, `loadProdSemaine` (7 requêtes en parallèle, lecture paginée), `psCompute`, `renderProdSemaine`, `psDansAtelier`. Pas de SQL. Test : spec 66.
**v20.428 — ✏️ Récap pâtisserie du jour, modifiable par le chef (21/12/2026, option A2, module `recap-pat.js`)** : Phil : « une fiche visuelle consultable
et un récapitulatif modifiable par le chef pâtissier (commande et prévis magasin) », « les trois boutiques ». Depuis 🗓️ Semaine de Veigné (vue 🍰 Pâtisserie ou Tout) :
bouton « ✏️ Récap pâtisserie du jour » ou appui sur un jour (✏️ dans l'en-tête). Une ligne par gâteau (fiche réassort rattachée à la fiche vendue, `pbVenteKey`) :
**Veigné** = son Prévis (pièces) · **Tours** = sa commande Cmd Veigné Pât. (unité de la boutique, « gr. = 56 ») · **St-Av** = son Prévis quand Veigné fabrique d'après lui
(`veigneFaitPrevisStAv`), sinon sa commande (le plus grand des deux compte) · ⭐ clients faits à Veigné et 💼 pros de Veigné en lecture (détail d'un appui) · total en pièces.
Regarder et **modifier = sans code** (v20.431, Phil : « enlève-le » ; la v20.428 demandait le code chef pâtissier). Écrit avec `updated_by = 'chef_pat'` → **« ✏️ chef »** sur la
ligne côté boutique (Prévis, Cmd Veigné Pât.) jusqu'à ce qu'elle retape. **Une commande posée par le chef compte comme envoyée** (`sent_at`, `supplier veigne`) : Stock Pât.
la voit et le stock baisse comme à l'envoi (`patDecompteEnvoi`). Jour de Noël : Prod Noël suit (`noelPrevisSaisi`). 🖨 A4 avec colonne ✓. Pas de SQL. Test : spec 99.
**v20.432 — 🍡 Petits fours dans le récap pâtisserie (22/12/2026, option A)** : Phil : « voir les petits fours sucrés et salés, et pouvoir les modifier ». Bloc en haut du
récap (`RP_FOURS`, `rpFours`, `rpFoursHtml`), **en plateaux**, une ligne par plateau = la fiche **+** le produit de la carte de Noël sans fiche (rattaché par le nom) : sucrés x16, x9,
plateau douceurs, truffettes ; salés x25 (= « Mini feuilletés x25 »), bouchées à la reine (carte seulement ; celles du marché restent au Local). Prévis Veigné / St-Av modifiables,
🧺 marché du jour = la feuille 🧺 au-dessus (`rpMarche`, relu par `rpApresFeuille`), ⭐ clients et 💼 pros en lecture ; dans l'A4 aussi. **Tous ces plateaux sont faits à Veigné, quelle que soit la
boutique ou le marché** (`PETITS_FOURS_VEIGNE`, `petitFourVeigne` : `getProductionShopForProduct`, `marcheFamille`) ; avant, les salés du marché sortaient chez les touriers et un plateau commandé
à St-Avertin / Tours y restait. Prod Noël : fiches et carte sur la même ligne (`NOEL_FICHE_ALIAS`). Pas de SQL. Test : spec 101.
**v20.433** : colonne **Tours** dans les petits fours (Phil : « je ne vois pas la case Tours ») = `reappros` de Tours, comptée comme envoyée (le livreur la voit). Détail ⭐ : la note de la commande est annoncée « note de toute la commande : … » (`rpNote`).
**v20.434 — Tours commande ses plateaux elle-même** (Phil : « oui, ajoute-les », données + code) : les 5 fiches (sucrés x16 / x9, douceurs, truffettes, salés x25) passent `usage both`, supply **Tours = `veigne`
seulement** (Veigné et St-Avertin gardent leur prévis, pas de deuxième chemin), et entrent au catalogue du pâtissier (`veigne_pat_stock`, `shops ["tours"]`, stock 0) → visibles dans Cmd Veigné Pât. de Tours,
Stock Pât. (à préparer), le récap et la tournée. `renderReappro` : un plateau salé (traiteur) n'est plus écarté (`petitFourVeigne`). Sauvegarde `data-backups/2026-12-22-plateaux-tours-avant.json`. Test : spec 101.
**v20.435 — commandes clients sous la case de chaque magasin** (Phil, 22/12 : « modifier son magasin et ses commandes juste en dessous », « chiant de devoir aller dans Prod Noël ») : la colonne ⭐ Clients
disparaît ; sous chaque case Veigné / Tours / St-Av : **« ⭐ 33 cmd = 61 »** (magasin de retrait `cliSh`, vitrine + commandes ; un appui = les noms de ce magasin, `rpDetail('<produit>|<ve|to|sa|au|pro>')`).
**Bûches de la carte de Noël comprises** (sans fiche → fiche vitrine `noel_buche*` par `noelCleItem`, `rpItemPid`). Avant, le total du récap les ignorait (56 au lieu de 129 Tourangelle le 24/12). Section
**« 📝 Autres commandes clients (sans fiche) »** (`rpAutres` : Mont-Blanc, pain d'épices, texte libre faits à Veigné). Autre lieu de retrait = « dont ⭐ N ailleurs » sous le total. La case = **vitrine seule**, Tours compris. A4 pareil. Test : spec 99.
**v20.436 — la feuille complète du 24** (Phil, 22/12 : « c'est Veigné qui envoie toute la pâtisserie dans tous les magasins ce jour-là exceptionnellement ») : (1) fiches **sans origine** (Mont-Blanc, Forêt noire
ind, cakes : `rpSansOrigine`) = Veigné, affichées dès qu'un prévis existe ; le Mont-Blanc de la carte rejoint sa fiche (même nom). (2) **24, 25 et 31/12 seulement** : bloc **« 🟡 Fait au Local, à envoyer aussi »** (`rpLocal` : tartes,
tartelettes, cannelés, cookies, flans ; prévis des 3 magasins modifiables, commandes clients), hors du total de Veigné ; un petit gâteau livré par Veigné commandé par un client de St-Av / Tours compte à Veigné (`rpCmdVeigne`).
(3) Deux impressions : **🖨 A4 quantités** (magasins + commandes, 2 pages le 24) et 🖨 A4 avec les noms. Pain d'épices visible dans le récap ET Prod Noël (Phil : « on garde la vision dans les deux »). Test : spec 99.
**v20.437 — Prod Noël pâtisserie suit le récap tout seul** (Phil, 22/12) : plus de total à part pour les plateaux et le Mont-Blanc (`NOEL_SUIVI`, `noelFicheSuivie`, `noelSuivreRecap`) : Veigné / St-Av = **Prévis du magasin + commandes** ;
taper le total dans Prod Noël écrit le Prévis (total − commandes, jamais sous les commandes). **Tours** (bûches comprises) = Cmd Veigné Pât. + commandes, **en lecture**. Bouchées à la reine = commandes seulement. Les anciens totaux
`fete_objectifs` de ces lignes ne comptent plus. **v20.438 — bûches et bûchettes pareil** (Phil : « la commande s'ajoute au total ») : une commande ne baisse plus jamais la vitrine (remplace la règle v20.427, `noelPatPrevis` supprimé). Les **pains** gardent leur règle : la commande se déduit du magasin.
Écran ouvert relu chaque minute sans rien écrire (`prodNoelRelire`, `loadProdNoel(true)`). Test : spec 69.
**v20.439 — 🖨 Répartition pâtisserie par boutique** (Phil, 22/12 : « ne pas confondre magasin et commande magasin et commande clients », préparer les caisses) : bouton du récap (`rpRepartition`, `rpRepartitionData`), chaque jour.
Par boutique, une page à **deux blocs jamais additionnés** : 🏪 Sortie magasin (Veigné / St-Av = prévis, Tours = sa commande à Veigné) | ⭐ Commandes clients, puis client par client (n°, heure). Marché du jour (ce que Veigné lui fait) et pros
de Veigné à part. **Règle : une feuille qui sert à envoyer sépare toujours magasin et clients.** Test : spec 101.
**v20.440 — Bulle de minuit et Horloge chocolatée (31/12/2026)** : 2 gâteaux éphémères 6 pers. à 36 €, fiches `noel_bulle_minuit` / `noel_horloge_chocolatee` (gros gâteaux, faits à Veigné, 3 boutiques, éphémères du 22/12 au 01/01 :
se coupent seules), Cmd Veigné Pât. de Tours, reliées à la carte de Noël (lignes 15 et 16, sorties de pause) ; Prod Noël : lignes du 31/12 seulement (`seul`). Test : spec 69.
**v20.429 — ✏️ Récap du jour du Local, chef boulanger / chef tourier (21/12/2026, approche A, module `recap-local.js`)** : Phil : « la même fiche pour le chef
tourier et les boulangers, et surtout au Local modifier les quantités et les commandes depuis cette fiche » + « rentrer les noms des clients des marchés à la main ».
Depuis 🗓️ Semaine du Local (bouton « ✏️ Récap boulangers / touriers du jour » ou appui sur un jour) : une ligne par produit (`pbVenteKey`), colonnes **🧺 marché du jour**
(un appui = la ligne dans la feuille 🧺 au-dessus du récap, `rlMarche` ; relu à la fermeture, `rlApresFeuille`) · **St-Av prévis** (boulangers : + après-midi − reste d'hier ;
touriers : le plus grand avec son **réassort**, modifiable aussi) · **Veigné / Tours réassort** (touriers : surgelé en caisses `reapproCmdEnCaisses`, colonnes cachées d'office,
case ❄️ `lbdd_rl_vt`) · 💼 pros et ⭐ clients **en lecture** · total en pièces. Modifier = **sans code** (v20.430, Phil : « ne mets pas de code » ; la v20.429 demandait un code chef boulanger / tourier). Écrit `updated_by` = `chef_boul` / `chef_tour` ; un réassort posé ici = envoyé (`sent_at`,
`supplier local`) ; « ✏️ chef » côté boutique pour les 3 chefs (`CHEF_BY`, `chefMkHtml`). **Feuille 🧺 : « 👤 + Ajouter un client »** (`mfEdAjouterClient`) : nom tapé, quantité,
🔪, BC / PTC → `marche_commandes`, Cmd = somme ; une Cmd tapée à la main sans nom devient une ligne « Sans nom ». A4. Pas de SQL. Fiches d'aide `aide.html?role=chefboul` / `cheftour`. Test : spec 100.
**v20.367 — Récap du jour pour les 3 boutiques** (Phil, 10/12 : « oui fais le récap du jour 3 boutiques ») : en haut du 📋 Récap du jour,
boutons **Veigné / Tours / St-Avertin / Les 3** (+ « Autre lieu… » : Le Local, marchés). « Les 3 » = les retraits des trois boutiques, **pastille de
la boutique** sur chaque ligne, Matin / Après-midi selon la coupure de chaque boutique, feuille A4 « Retraits à Veigné, Tours et St-Avertin ».
**Mis de côté, contenants et tickets retrait restent à la boutique de retrait** (`recapPeutAgir` : une des 3 boutiques ne coche pas pour une autre,
ligne « 🏪 Retrait Tours » à la place des boutons ; Le Local, le BackOffice et les marchés gardent la main). « Tous les tickets retrait » ne compte
que les siennes. `RECAP_TROIS`, `recapSitesDe`, `recapSiteOf`. Test : spec 67.
**v20.368 — Garde-fou : le code de la boutique pour en sortir** (Phil, 10/12 : « pour sortir de sa page boutique on met le même code que
pour accéder à sa boutique, ça servira de garde-fou », « les deux ») : (1) le bouton **« Changer »** (retour à l'accueil) demande le code de la
boutique affichée, à chaque fois (`changerBoutique` → `demanderCodeBoutique`, puis `goSplash`) ; (2) dans le **Récap du jour**, regarder une autre
boutique que la sienne (Tours / St-Av / Les 3 / Autre lieu) demande ce code **une fois par ouverture du récap** (`recapJour.codeOk`) ; revenir sur sa
boutique, jamais. Le **code maître** passe toujours ; Annuler = on reste. Pas concernés : BackOffice (PIN), marchés, une boutique sans code réglé.
Vérification sur l'appareil (`authCodeMatchesLocal` + code mémorisé), la session ne change pas. Les déconnexions automatiques appellent toujours
`goSplash` directement. Test : spec 68.
**v20.369 — « Les 3 » lisible en production** (Phil, 10/12 : « tu trouves ça lisible ? », maquette `recap-trois-mockup.html` validée) : en « Les 3 »
seulement, chaque ligne = **produit d'abord et en gros** (quantité en rouge, « 🔪 à trancher » en rouge), note de commande sur fond jaune, « pour <client> »
en petit, **ni téléphone, ni paiement, ni « prise par »** ; heure + **n° avec la boutique** (`recapNumTrois` : V-02, T-02, SA-02, « pas de n° ») ;
bande de couleur à gauche + pastille à droite ; **séparateurs par heure** (tri par heure, cachés par la loupe s'ils sont vides) ; boutons (`recapActHtml`)
seulement sur les commandes de sa boutique. Feuille A4 « Les 3 » : n° avec la boutique. Une boutique seule : affichage inchangé (téléphone, paiement). Test : spec 67.

**🎄 Prod Noël (v20.370, 10/12/2026, maquette `fetes-pains-mockup.html`, migration `migration-v20.370-fete-objectifs.sql` à lancer)** :
Phil : un visuel pour les **24, 25 et 31 décembre**, prévu / fait 2025 (ses feuilles papier de Veigné) et 2026. Onglet **« 🎄 Prod Noël »** du 15/11 au
31/12 dans Veigné, Tours, St-Avertin, Le Local et BackOffice, ~~code 24~~ **sans code depuis la v20.426** (21/12, Phil : « on a du mal à cliquer sur Prod Noël, à Veigné surtout »). **v20.426 — ouverture rapide** :
  tout est lu en même temps (42 lectures l'une après l'autre → 13 en parallèle, 4 s → 1,5 s au bureau), le recalcul magasin = objectif − commandes se fait
  **après l'affichage** avec ce qui vient d'être lu (`noelRecalc(site, date, pre)`), message « 🎄 Ouverture de Prod Noël… », un appui pendant le chargement
  ne relance rien (`prodNoelOuverture`).
- **Écart des feuilles** (Phil) : 2ᵉ colonne = ce qui a été **fait** (magasin + commandes + rajout ; les « kg » sont une erreur) ; **+ = on avait
  trop produit, − = à enlever cette année** → **objectif de départ à Veigné = prévu 2025, moins l'écart quand il est négatif** (`noelDefaut2025`).
- **Objectif = magasin + commandes** (`fete_objectifs` : site × jour × `product_id` TEXT, clé `noel_…` pour un pain sans fiche). Chaque commande
  **se déduit** : **Magasin = Objectif − Commandes − Commandes 🔪 tranchées**, écrit dans le **Prévis** de Veigné / St-Avertin (`noelRecalc`),
  recalculé à chaque commande enregistrée, annulée, supprimée (`noelApresCommande`) et à l'ouverture de l'onglet → les écrans de production ne changent
  pas, rien n'est compté deux fois. **Taper le Prévis un jour de Noël = taper le magasin** : l'objectif suit (`noelPrevisSaisi`, dans `upsertPrevis`).
  Prévis écrit seulement pour les fiches « pains » (brioches : objectif ici seulement). Magasin négatif (commandes > objectif) → 0 dans le Prévis, rouge à l'écran.
- **Première ouverture** : objectif = Prévis déjà tapé (chiffre global, le prévis St-Av de Phil du 24), sinon les feuilles 2025 (Veigné).
- **Violet = fait à Veigné, jaune = fait au Local, selon le jour** (`NOEL_LOCAL`) : le 24 (et le 31, « comme le 24 ») le Local ne fait que figues, noix,
  seigle, seigle citron, pain de mie, sarrasin, brioches ; le 25 Veigné ne garde que baguettes et petits pains. **St-Avertin : tout au Local, jamais
  à Veigné** (v20.371, Phil : « Veigné ne produit pas le pain pour St-Avertin » : la v20.370 rangeait les lignes de St-Av sous « 🟣 Fait à Veigné »).
  **Tours** fait son pain : seul le pain de mie compte (objectif ici, pas de Prévis écrit). Pain de mie rond + carré fusionnés (pas de rond en 2026).
- Vues : Veigné / St-Avertin / Tours (pain de mie) / 🟣 Atelier Veigné / 🟡 Atelier Local (part jaune de Veigné + St-Av + pain de mie de Tours).
  Commandes rattachées par la fiche, sinon par le nom (`noelCleItem` : « Ciabatta comté noix », « Petit pain de table », « Tranches de fruité » ;
  bûches et douceurs ignorées). ⚠️ Le routage habituel ne change pas : « À produire » de Veigné affiche aussi les pains jaunes (figues le 24…) ; la
  répartition du jour se lit dans Prod Noël. Sans la migration : lecture seule (le Prévis tient lieu d'objectif). En attente : feuilles du 31/12/2025 et de St-Av 2025. Test : spec 69.
- **v20.372 (10/12, maquette validée)** : colonnes **Cmd | Cmd 🔪 | Magasin | Total (objectif)**, le total (modifiable) au bout ; case **« Voir 2025 »**
  (cache les colonnes de l'an dernier, mémorisée par tablette `lbdd_pn_25`). Vue **🧺 Marché Amboise** = ce qui est tapé dans le **Tableau marché**
  d'Amboise à cette date (`market_entries` : marché / commande / tranchée, `noelChargeMarche`), lecture seule ici, fait au Local et compté dans
  🟡 Atelier Local (produits du marché hors liste de Noël en lignes de plus, `noelLignesMarche`). Vue **🌍 Vue globale** (`prodNoelGlobal`) : une ligne
  par pain, une colonne par destination **Veigné / Tours (pain de mie) / St-Avertin / Marché Amboise** + Total, **cases à cocher** (`lbdd_pn_src`),
  case violette = fait à Veigné, jaune = fait au Local, « dont N cmd + N 🔪 » en petit. Les vues Atelier restent (feuilles de production).
- **v20.386 (14/12) — Tours complet** (Phil : feuilles « Production Noël 2025 » de Tours du 24 et du 31, « on repart sur les mêmes quantités,
  déduites à chaque commande ») : vue **Tours** = tous ses pains, objectif de départ = feuille 2025 (`NOEL_2025_TOURS`, `noelDefautTours`), Prévis de
  Tours écrit pour ses **pains faits sur place** (supply `on_site`) ; **pain de mie (carré seulement en 2026 : 100 le 24, 40 le 31) et brioches = Local**
  (`noelToursLocal`), commandés par Tours en réassort, comptés dans 🟡 Atelier Local, jamais dans le Prévis de Tours. Brioche pépites : « 1 cadre » =
  24 brioches. Vert = fait à Tours (vue globale). « Pain nordique » = Norvégien (commande rattachée). Marchés déplacés Noël 2026 : Amboise jeudis 24 et 31,
  Beaujardin mercredi 23, pas de Beaujardin le 26. Test : spec 69.
- **v20.419 (19/12) — paquets de fruité et petits pains** (Phil : « le fruité 9 tranches, c'est 9 paquets de 250 g », « les petits pains, nous n'en
  faisons pas pour le magasin, juste les commandes ») : une ligne « Tranches de fruité 250 g » comptait 1 paquet = 1 fruité → magasin à 0 au 24/12 (St-Av, Tours,
  Veigné). Désormais **9 paquets = 1 fruité entier de 2,4 kg** (`FRUITE_PAQUETS`, `fruitesPourPaquets` arrondi au-dessus), comptés en Cmd 🔪, « dont 21 paquets
  ≈ 3 fruités entiers » sous le nom (Prod Noël) et dans le tiroir 🎄 de la production (`fruiteEquivTxt`). **Petits pains trad / graines (`cmdSeul`) : total =
  commandes, jamais de magasin, case non modifiable** (les objectifs tapés avant sont ignorés). Test : spec 69.
- **v20.395 (14/12) — 🖨 Imprimer A4** (Phil : « je dois pouvoir imprimer sur feuille A4 », choix « l'écran affiché ») : bouton en haut de l'onglet,
  imprime **le jour et la vue affichés** (« Voir 2025 » respecté) par l'onglet d'impression (`_printDocument`, imprimante A4) : même tableau, cases de
  saisie remplacées par leur chiffre, colonne des barres retirée, couleurs violet / jaune / vert gardées, chiffres clés en tête ; **vue globale en paysage**,
  les autres en portrait (`prodNoelSheetHtml`, `prodNoelPrint`, `PN_PRINT_CSS`). Test : spec 69.
- **v20.396 (14/12) — 🥐 Touriers et 🍰 Pâtisserie** (Phil : « j'aime le visuel de la production boulangerie, le même pour les touriers et la
  pâtisserie », choix : sélecteur en haut, visuel seulement, on part de zéro) : boutons **🥖 Pains / 🥐 Touriers / 🍰 Pâtisserie** en tête de l'onglet
  (`NOEL_FAMS`, `prodNoelFam`, retenu par tablette `lbdd_pn_fam`), mêmes jours, vues, colonnes et 🖨 A4. Lignes = `NOEL_LIGNES` avec `fam` :
  **Touriers** = les brioches (sorties des Pains, chiffres 2025 gardés) + croissant, pain au chocolat, pain aux raisins, suisse, croissant amandes,
  chaussons ×2, chouquette, kouign amann, brioches feuilletées ; une autre viennoiserie commandée = ligne de plus (`noelLignesCmd`). Atelier selon la
  fiche (`noelAtSite` : supply du site, chouquette = Veigné). **Pâtisserie** = 12 bûches (fiches vitrine `noel_buche(tte)_*`, Indiv. = bûchette),
  6 douceurs, 2 salés, **tout fait à Veigné** (pas d'Atelier Local) ; commandes de la carte rattachées par le nom (`re`, la pâtisserie avant le pain :
  « Fraîcheur fruitée » n'est pas du fruité). Lignes `zero` : **objectif tapé dans Prod Noël seulement, jamais lu ni écrit dans le Prévis** (graines,
  `noelPrevisSaisi`, `noelRecalc` les ignorent) ; toutes les lignes affichées dans les vues boutique pour pouvoir taper. Pain d'épices reste avec les
  brioches (Local). Test : spec 69.
- **v20.427 (21/12) — bûches et bûchettes au Prévis** (Phil : « fiche consultable et récap modifiable par le chef pâtissier », option B avant la grille Semaine
  modifiable) : à **Veigné et St-Avertin**, les 12 fiches vitrine `noel_buche_*` / `noel_buchette_*` ne sont plus des lignes `zero` : **magasin = total − commandes
  écrit dans le Prévis de la boutique** (`noelPatPrevis`, Veigné fabrique d'après son prévis et celui de St-Av), taper le Prévis dans Ventes change le total.
  1re ouverture : un prévis déjà tapé par la boutique = le magasin → total = prévis + commandes (le Prévis ne bouge pas). **Tours** : total repère seulement
  (ses bûches passent par Cmd Veigné Pât.) ; douceurs et salé : rien au Prévis. Test : spec 69.

**BackOffice → « Pièces » — pièces par boutique (v20.344, 09/11/2026)** : Phil : « les besoins des boutiques, ventilés par site et produits,
suivant les réassorts et les ventes », « je veux voir ça moi mais pas accessible à tout le monde » → onglet BackOffice (PIN) `pieces_boutiques`.
Un mois (◀ ▶) : par boutique (Veigné, Tours, St-Avertin) puis par produit, ou **Par produit** puis par boutique. Colonnes **Commandé** (réassorts
`sent_at` non nul, `commander` × pièces du contenant de la fiche, règle v20.337 : pas si la fiche est déjà dans cette unité ; grilles pâtissières via
`veigne_pat_stock.unit_pieces`), **Livré** (`qty_livree`, sinon commandé si `livre_at`), **Vendu** et **Perte** (`sales`, **journées validées
seulement**, Vendu = Matin + Après-midi − restes − perte comme l'onglet Récap, **Matin vide → prévis du jour** sauf catégories « sortie du jour » ;
journées non validées comptées et signalées en orange), % perte. Raccord par nom avec œ → oe (« Cœur Caramel » ↔ « Coeur Caramel »). Constat sur octobre
(09/11) : Veigné 25 j et Tours 21 j non validés → vendu très partiel ; les réassorts Chaussons / Minis d'avant le 15/10 étaient en pièces → gonflés ×80 / ×50.
**Raccord** réassort ↔ vente : `pbVenteKey` = la fiche `ventes`/`both` de même nom (comme `tourierStockPidFor`). Ingrédients et consommables exclus,
marchés pas encore. Lecture paginée (`oublisFetchAll`, > 1000 lignes). CSV Boutique;Catégorie;Produit;Commandé;Livré;Vendu;Perte. Test : spec 60.

**Planning (Fabrication) — déplacer une ligne (v20.418, 19/12/2026)** : Phil : « le fruité, je ne peux pas le mettre où je veux avec les
petites flèches ». Cause : ↑↓ échangeaient les places de deux lignes, et Fruité / Sarrasin (comme Tradition graines / petit pain) avaient la même
place (12) → rien ne bougeait. Désormais chaque flèche **renumérote le bandeau dans l'ordre affiché** (10, 20, 30…, `planRenumeroter`).
**Appui long (0,55 s) sur le nom d'une ligne** du Planning (sans « Modifier la liste ») = sa fenêtre : nom, **bandeau** (section), unité, **pâte de base**,
**« Place dans le bandeau »** (en premier / après une ligne, `planPosOptions`), kg de farine, pièces par bac. Une déclinaison reste rangée sous sa pâte
(rappel dans la fenêtre : vider ou changer « Pâte de base » pour la sortir). L'ordre du Planning sert partout (Prod. Boulangers, feuille de marché,
Prod Noël, `planGroupBreads`). Pas de SQL. Test : spec 94.

**Fabrication — Bilan bio, feuille BV tous sites (v20.295, 27/10/2026, jour du contrôle Bureau Veritas)** :
bouton « 🖨️ Feuille BV tous sites » (code maître seulement) = un document : tableau consolidé entreprise farine par
farine (les envois entre sites s'annulent : Entrées = bons seulement, Sorties = production + pertes, Compté = somme
des comptages, sites sans comptage signalés), puis une page par site (tableau + bons à pointer + envois), signatures
une fois. `bilExportToutHtml` réutilise `bilComputeRows` et `bilExportHtml(site, d1, d2, sansSignature)`. Test : spec 33.
Vue globale des bons = Livraisons → « Registre des lots » avec Site = Tous les sites + période → PDF.
**v20.296** : les champs photo (bon, facture, perte, planning) n'imposent plus l'appareil photo (`capture` retiré) :
sur iPad on choisit photo / photothèque / fichier ; **PDF accepté** pour bon, facture et perte (ouvert en lien 📷 / 🧾) ;
la lecture automatique (IA) reste réservée aux photos. **v20.297** : une pièce jointe refusée par le stockage ne bloque
plus la saisie (confirmation « enregistrer sans la pièce jointe ») ; `migration-v20.297-storage-bons-bio-pdf.sql` ajoute
les règles Storage pour les PDF dans `bons-bio` (la règle d'origine, créée dans le tableau de bord, n'accepte que les images).
**v20.372b (12/12/2026, `migration-v20.372b-bons-bio-photos.sql`, lancée par Phil le 12/12)** : depuis la connexion équipe (25/10), les
tablettes ont une session « authenticated » et la règle des photos ne valait que pour la clé publique (anon) → **plus aucune photo de bon
enregistrée du 25/10 au 12/12** (186 livraisons, 0 photo ; 186 / 202 avant). Règles « bons-bio equipe envoi / lecture » pour authenticated,
tout le dossier. Les livraisons de cette période restent sans photo (bons papier à garder pour BV). **Règle** : toute règle Storage ou RLS
nouvelle vaut pour `authenticated` (les tablettes), pas seulement pour `anon`. Requête de diagnostic `sql/17_bilan_ce_qui_manque_par_site.sql`
(lecture seule) : même calcul que le Bilan, à aujourd'hui, une ligne par farine × site. Chez le GAEC des Mimosas,
« farine de blé type bise » = **Blés de pop** (`ing_bp`), pas le T80 Bio Bise.
**v20.298 — « 🌾 Conso farine bio »** (carte sous le Bilan) : par site, **par mois ou par semaine** (du lundi), une
colonne par farine bio + total ; seulement les **produits bio** (`fab_produits.bio`) et les farines bio, production
validée, farine des levains comprise ; période = celle du Bilan ; impression A4. `consoCompute` lit `bilProd`
(qui charge désormais `produit_id`). Équivalent SQL : `sql/18_conso_farine_bio_par_site.sql`. Test : spec 33.
**v20.299** : colonne **« Fleurage / pesées »** = sorties validées de farine bio (`fab_sorties`), c'est-à-dire le
fleurage posé à la validation de la journée (`FLEURAGE_PCT` = 5 % du total farine du jour, pains bio et non bio,
imputé sur Tradition Bio) + les pesées à la main. Le tableau colle ainsi au Bilan (qui comptait déjà ces sorties).

**Commandes pros — site fermé ce jour-là** (v20.282 → v20.286, 20-21/10/2026, cas Steff le boulanger) :
- Le site qui fabrique vient de la fiche pro (principale / sources par catégorie), **puis** on vérifie
  les jours de fermeture du Planning (`fab_jours_off`, 0=lundi…6=dimanche). Site fermé → **boutique
  de secours** de la fiche. Sans réglage (Phil, 21/10) : **Le Local → Veigné** ; **Tours → pas de
  secours, commande refusée** avec un message clair (le jour est grisé « fermé » sur pro.html) ;
  **Veigné ouvert 7/7**. Même règle dans l'app (`proSourceEffective`, null = refusé) et dans `pro.html`
  (`sourceEffective`) ; la génération auto passe par le même chemin.
- Formulaire équipe (onglet Pros) : une boutique **changée à la main** = dépannage, elle vaut pour
  toute la commande et gagne sur la fiche (cassé entre v20.257 et v20.281). L'équipe voit un message
  « Le Local fermé ce lundi → commande envoyée à Veigné ».

**Pros — fiches et liens** (v20.283-286, 21/10/2026) :
- Liste des pros (BackOffice) et « 📱 Liens pros » : **une colonne par boutique qui fabrique**
  (Le Local / Veigné / Tours ; St-Avertin seulement si un pro l'a en principale), en-tête avec la règle
  de fermeture/secours, **boutique de secours à droite du nom** (« Veigné (par défaut) » pour le Local
  sans réglage, « — » sinon), un tap ouvre la fiche.
- **Catalogue restreint** : `null` = tout autorisé, **`[]` = rien** (avant v20.286, `[]` valait « tout »).
  Une **nouvelle fiche démarre à `[]`** (rien de coché), message rouge « 0 produit autorisé », confirmation
  à l'enregistrement. Migration `migration-v20.286-catalogue-vide.sql` : les fiches existantes à `[]`
  repassent à `null`.
- **Jours de livraison** : ligne « Tous les jours cochés » (v20.287) = un réglage posé sur les jours cochés,
  cases vides seulement (case « remplacer » pour écraser). **« ⏰ Horaires des pros »** (v20.288) dans l'onglet
  Pros de chaque site : les pros dont ce site est la boutique principale, bouton ⏰ Régler → fenêtre avec les
  jours seuls (bloc partagé `proJoursBlockHtml`), enregistrée sans passer par le BackOffice.
- Envoi de l'accès : « 📤 Image + message » = image QR + message dans la feuille de partage (iPhone/iPad :
  WhatsApp met le texte en légende) ; partage abouti = « envoyé le … ». « 📋 Copier » ne marque « envoyé »
  qu'après confirmation. Message signé Philippe, 4 boutiques (portables) en fin, la sienne en premier.
- **Case « envoyé » à la main** (v20.300, 29/10/2026) : dans « 📱 Liens pros », chaque ligne a une case à cocher
  devant le repère. Coche = `magic_sent_at` à maintenant (lien envoyé autrement : SMS, mail, de vive voix), décoche =
  `null` (repère retiré). Ne crée ni ne touche le lien lui-même. Un seul point d'écriture : `proLinksSetSent(pro, iso)`. **v20.301** : la même case dans la
  fiche du pro (section Magic link, avec ou sans lien, pas sur une nouvelle fiche) ; le réglage met à jour les deux écrans.
- **pro.html — « la dernière fois » et « 📑 Refaire »** (v20.302, 29/10/2026, photo d'un nouveau pro « tout à 0 ») :
  le pré-remplissage reprend la commande **la plus proche avant le jour choisi, même pas encore livrée** (même créneau) ;
  sans commande avant ce jour : la plus récente, sinon la commande de base de la fiche, sinon 0 avec l'étiquette
  « première commande : rien à pré-remplir ». Bouton **📑** sur chaque ligne (à venir + livrées) et « 📑 Refaire cette
  commande pour <jour> » dans le détail : ouvre le **prochain jour libre** (`nextFreeDate`, même créneau si possible) avec
  les quantités de cette commande (produits sortis du catalogue ignorés) ; dans un groupe, seul l'établissement de la
  commande est rempli. Pas de bouton quand aucun jour n'est libre. Tests : specs 36 et 44.
- **App équipe — « 📑 Dupliquer »** (v20.303, 29/10/2026) : bouton sur chaque carte de l'onglet Pros (`proOrderDuplicate`) →
  formulaire « Nouvelle commande » déjà rempli (pro, lignes, prix appliqués, créneau ; note pas recopiée), date = **prochain
  jour coché de la fiche sans commande du même créneau** (`proNextFreeDate`, 3 semaines ; à défaut prochain jour coché, à
  défaut demain), modifiable avant « Créer ». Boutique non forcée (la fiche décide). Brouillon partagé `proOrderDraftFrom(o)`.
  **v20.304** : le même bouton dans le détail d'une commande (formulaire de modification, bloc « 📑 Refaire cette commande »,
  à partir de la commande enregistrée). Test : spec 48.

**Fêtes + Spéciales = une seule commande (v20.328, EN LIGNE le 31/10/2026, migration `migration-v20.328-fetes-dans-speciales.sql` lancée)** :
Phil (29/10) : « si les clients veulent du pain et des bûches, on fait comment ? ». Maquette `fetes-speciales-mockup.html`.
- **Pendant une fête active, l'onglet Special est grisé** (barré, `bnav-ghost`) et un appui renvoie vers l'onglet de la fête
  (`feteRemplaceSpecial`), qui affiche **le même écran** (semaine, + Nouvelle commande, récap du jour, prénoms, 🔁…) avec le bandeau de
  la fête ; Veigné et Le Local ont en plus « 🍰 Production ». Le lendemain de la fête, Special revient tout seul avec toutes les commandes.
- **Formulaire** : la **carte de la fête** en tête (prix fixes, + / −, 🔪 sur les pains, 🔍 dans la carte, produits en pause masqués),
  puis « ⭐ Hors carte » (gâteau d'anniversaire… sans prix), puis le **Total**. Une commande = un numéro, un ticket, un total, un acompte.
  Pendant la fête, le menu des dates va jusqu'au dernier jour de retrait. Butoir de la fête passé = carte close (commandes hors carte toujours possibles).
- **Base** : tout dans `special_orders` / `special_order_items`. Ligne de la carte = `fete_product_id` + `unit_price` (**prix figé** :
  une commande prise garde son prix si le tarif change) + `product_name_custom` (nom de carte) + `product_id` si le produit de la carte est
  **relié à sa fiche** (`fete_products.product_id` : pains et viennoiseries → production habituelle, ⭐ SPÉ, règle de chaque boutique)
  sinon `prod_site` (bûches, douceurs, salé → Veigné). Commande : `total`, `event_id`, `canal` (`boutique`). Les anciennes `fete_orders`
  restent lues (vue Production, tickets) ; plus rien ne s'y écrit.
- **Vue 🍰 Production de la fête** : anciennes fete_orders + lignes de la carte **sans fiche** (`feteProdCommandes`). Les lignes reliées
  sont dans la production habituelle, pas ici.
- **Tickets** : bandeau de la fête, prix par ligne et total / acompte / reste sur le ticket client (et l'A4) ; ticket retrait sans prix.
- **BackOffice → Fêtes → 💶 Tarifs et noms** (Phil : « facile de changer les tarifs », pareil pour les noms des bûches) : grille nom /
  taille / prix, enregistrée en quittant la case (`feteAdminSet`) ; « Tous les prix de [carte | groupe] + / − X % » avec aperçu jaune
  avant « Appliquer », arrondi aux 5 centimes. ✎ = groupe et atelier.
- **Prêt pour une boutique en ligne** (Phil, 31/10 : « pas encore, mais fais comme si ») : `canal`, prix et total enregistrés, lignes avec
  identifiants stables, un seul chemin de création (`upsertSpecialOrder`) à recopier un jour dans une fonction `SECURITY DEFINER` (comme `pro_page_*`).
  Pas encore : page web, paiement en ligne, délais bloquants, plafond par créneau.
- Carte de Noël en base (31/10) : 59 produits, prix 2025 (Excel feuille « Données »), 32 reliés à leur fiche par la migration ;
  `fete_events.noel` : **activé le 22/11/2026, visible du 23/11/2026 au 01/01/2027**, clôtures par retrait × boutique v20.363 (date avancée pour la réunion des référents du 23/11 ; remettre 01/12 en BackOffice → Fêtes si Phil veut attendre).
  **Mise à jour d'après le flyer 2026 (22/11/2026, données seulement, sauvegarde `data-backups/2026-11-22-carte-noel-avant.json`)** :
  bûches « Tourangelle (sans gluten) », « Fraîcheur fruitée (sans gluten) » (ex fruits rouges), « Écureuil » (ex choco), grande 35 → 36 € ;
  Pain de mie carré 700 g 7,70, Grande tourte de meule 6,60, Khorasan 8, Blés anciens 7, Petit épeautre 5,20, Mignardises x16 24 ;
  ajoutés Mignardises x9 13,50 et Pain au sarrasin 3,50 (`vp_sar`) ; **en pause** (absents du flyer, ▶️ pour les remettre) : bonnet, horloge,
  bulle de minuit, diamants, pain de mie rond, croissant, pain au chocolat, brioches Gabriel. 61 lignes.
- Tests : `tests/specs/51-fetes-dans-speciales.spec.mjs` (+ spec 41 adaptée).
- **v20.363 — le flyer Noël 2026 dans l'app (02/12/2026, SQL `migration-v20.363-fete-butoirs.sql` **lancée par Phil le 02/12/2026**)** : (1) carte : ajout
  « Sachet truffettes (150 g) » 9,95 € (données, 62 lignes, sauvegarde `data-backups/2026-12-02-carte-noel-avant-truffettes.json`).
  (2) **Clôtures par jours de retrait et par boutique** : `fete_events.butoirs` (jsonb) = fenêtres `{ label, retrait_de, retrait_a,
  par_boutique: { 'saint-avertin': '2026-12-20T23:59', tours, veigne } }` (heures locales, bout de la journée annoncée) ; Noël posé par
  la migration : retraits 24-25 → clôture dim 20 (St-Av) / lun 21 (Tours, Veigné) ; Jour de l'An (31-1er) → 27 / 28. Passé l'heure
  de la boutique, **la carte se ferme pour ce jour de retrait** (`speCarteOuverte(d)`, `feteButoirPour(iso, boutique)`, message
  « Carte close pour un retrait le … »), **le hors carte reste possible** ; Le Local et les marchés suivent la plus tardive ; un jour hors
  fenêtre retombe sur l'ancien butoir commun. Bandeau de la fête : une ligne par fenêtre pour la boutique affichée (« clos » en rouge).
  Réglable : BackOffice → Fêtes → « Clôtures par retrait » (`feteAdminButoirsHtml`, + fenêtre, 🗑). Sans la migration : toast.
  (3) **Menu des dates de retrait** : boutique fermée ce jour-là (`boutiqueOuverte` : 25/12 Tours et St-Avertin, 1er janvier partout,
  fériés) → option grisée « — fermé » (sauf si la commande est déjà dessus) ; **heures plafonnées** les jours de fête
  (`RETRAIT_HEURE_MAX_FETE` : 24 et 31/12 → 15h partout, 25/12 → Veigné 12h) avec rappel « 🕒 Retrait jusqu'à 15h ». Test : spec 63.

**Prise de commande plus fluide (v20.329, 31/10/2026, maquette `prise-commande-mockup.html`, Phil : « Oui, les 5 »)** — même formulaire
pour Special et l'onglet de la fête :
1. **Barre fixe en bas** (`.sp-bar`, sticky au-dessus des onglets) : total (ou nombre d'articles) + « ✓ Créer » grisé tant qu'il n'y a aucun produit.
2. **Paiement sous le total** (on choisit l'acompte quand on connaît le montant), boutons **30 % / 50 %**, reste affiché ;
   téléphone et « 👤 Prise par » côte à côte.
3. **Carte de la fête repliée par groupe** : un appui ouvre ; un groupe avec un produit reste ouvert (« 2 pris ») ; la loupe ouvre ce qui correspond.
4. **Produits : plus de menus Catégorie → Produit → Quantité.** Une recherche (2 lettres) **ou** une catégorie (puces) liste les produits,
   un appui ajoute la ligne (ou +1), puis **− [quantité] +** (la liste 1-50 / « Autre… » au clavier reste au milieu, v20.200).
   « ✏️ Autre : « … » » = texte libre (avertissement v20.235 gardé). ✏️ note par produit et 🔪 (pains) sur la ligne. Commande vide au départ.
   Fonctions : `specialPickerHtml`, `specialSearchPick(pid)`, `specialPickCat`, `specialAddLibre`, `specialItemQtyStep`.
5. **« € prix » à la main sur un produit hors carte** (Phil) : prix **à la pièce**, pour cette commande seulement, toute vendeuse ;
   `special_order_items.unit_price` → total de la commande (`special_orders.total`, carte + prix tapés), acompte, ticket client et A4
   (« + produits sans prix, en caisse » s'il en reste). Badge « 💶 total » sur la carte d'une commande hors fête.
Tests : spec 52 (+ specs 11, 12, 13, 30 adaptées au nouveau choix des produits).
**v20.332** (maquette `speciales-favoris-mockup.html`, Phil : « Oui, code les deux ») : **⭐ Les plus commandés ici** = 8 grosses
touches en tête des produits, calculées toutes seules sur les commandes de la boutique des 60 derniers jours (nombre de lignes, sans
surgelé ni annulées ; `loadSpecialFavoris`, cache 30 min, chargées en arrière-plan sans re-rendre le formulaire) ; un appui = +1.
**📑 Refaire sa dernière commande** : client choisi dans les suggestions → bandeau bleu avec sa dernière commande non annulée
(`specialClientsIndex[].lastId`) → un appui recopie produits, quantités, 🔪, notes produit, prix tapés, carte de la fête au tarif du
jour ; **pas** la note de commande, ni date / heure / paiement. Nouvelles commandes seulement. Test : spec 53.
**v20.331** (Phil, 31/10 : « le surgelé, ça pollue la vision de la vente ; ne les supprime pas, mets-les dans un onglet pros ») :
dans le choix des produits des commandes clients, tout produit dont le nom contient **« surgelé »** sort des catégories et de la
recherche et se range dans la catégorie **« 🧊 Pros (surgelé) »**, toujours en dernier (`specialEstPro`, `SPE_CAT_PROS`). Rien n'est
supprimé ; une catégorie qui ne contient que du surgelé n'a plus de puce. Les commandes des pros (onglet Pros, pro.html) ne changent pas.
**v20.345 (10/11/2026) — hors carte et notes retrouvables** (Phil : « je n'ai plus de note pour prendre une pièce montée ou un gâteau spécial
hors carte ») : rien n'avait disparu, mais depuis la v20.329 le texte libre n'apparaissait qu'en tapant dans la loupe (« Aucun produit. Vérifie
l'orthographe » puis « ✏️ Autre ») et la note de commande était tout en bas, après le paiement. Désormais : puce **« ✏️ Hors carte »** toujours
visible après les catégories (`specialLibreOuvrir` → case « Produit hors carte » + « + Ajouter », `specialLibreAjouter`, Entrée valide) ; recherche
sans résultat = « Pas dans la liste ? Ajoute-le en hors carte » + « ✏️ Hors carte : « … » » ; bloc **« 📝 Note de commande »** (plaques comprises)
remonté **juste sous les produits**, avant total et paiement. Règle : tout nouveau champ que la vendeuse doit trouver sans chercher reste au-dessus du paiement. Tests : specs 52 et 13.
**v20.402 — remise 5 / 10 / 15 / 20 % (15/12/2026, `migration-v20.402-remise-commandes.sql`, lancée par Phil le 15/12/2026)** : Phil : « juste au-dessus de À régler / Réglé /
Acompte ». Boutons **Remise** entre le Total et le Paiement (dès qu'il y a un prix), **toute vendeuse**, un 2e appui retire. Total = « Sous-total · Remise
10 % −X € · À payer » ; **`special_orders.total` = ce que le client paie (après remise)**, `remise_pct` = la remise ; acompte 30 / 50 % et reste sur le
montant remisé (`specialDraftNet`, `setSpecialRemise`, `SP_REMISES`). Produits sans prix : la remise ne porte que sur ce qui a un prix (« remise à faire
en caisse »). Ticket client / A4 : « Sous-total · Remise 10 % · Total » (`ticketPaiement`) ; ticket retrait inchangé ; badge « 💶 45,00 € (−10 %) ».
Sans la migration : remise appliquée au total, pas gardée à part (toast, `speRemiseReady`). Pas recopiée par 📑 Refaire / 🔁. Test : spec 88.
**v20.403 — anti-doublons « ✓ Créer » (15/12/2026)** : commande Rayo (Tours, 18/12) créée deux fois à 3 s d'écart par la même tablette (aussi Prin 28/10,
Jannie et Berthault 12/12) : le bouton n'avait aucun verrou. (1) **verrou** `specialSaving` + bouton « ⏳ Enregistrement… » (`upsertSpecialOrder` = verrou,
`upsertSpecialOrderInner` = le travail) ; (2) **même commande refaite dans les 2 min** sur la tablette (boutique, client, téléphone, jour de retrait,
`specialCleDoublon`) → « En créer une DEUXIÈME ? ». Pas de SQL. Test : spec 88.
**v20.420 — toutes les lignes des commandes (19/12/2026, cas Goin à St-Avertin)** : « le total était bon sur le ticket client mais on ne voyait pas
tous les produits » ; la commande a été recréée 3 fois (n° 88, 89, 91) puis supprimée. Cause : la semaine de Noël compte 1 182 lignes de produits
(353 commandes) et la base n'en renvoie que **1 000 par lecture** → les dernières lignes manquaient sur les cartes, les tickets, le formulaire de
modification, la production et Prod Noël. Désormais **`specialItemsDe(ids)`** lit par paquets de 100 commandes puis par pages de 1 000 (11 lectures
remplacées). Vérifié : aucune commande n'avait perdu de lignes depuis la sauvegarde de la nuit. **Règle : toute lecture qui peut dépasser 1 000 lignes
passe par `oublisFetchAll` / `specialItemsDe`.** Test : spec 95 (le faux Supabase plafonne à 1 000 avec `__mockMaxRows`).
**v20.330** : l'avertissement d'un produit tapé à la main nomme le **vrai atelier** (atelier principal de la commande, ex. St-Avertin + bûches → Veigné) au lieu de toujours « restera à <boutique> ».

**Écrans de production (v20.333, 31/10/2026, après le tour des écrans sur les vraies données)** :
- **Colonnes de la grille** (les boulangers du Local : « masquer certaines colonnes ») : une colonne **vide toute la journée et sans case
  à remplir** se cache toute seule ; **« ⚙️ Colonnes »** (barre au-dessus de la grille) = chaque tablette cache ce qu'elle veut, par écran
  (`localStorage lbdd_prod_cols_<site>_<vue>`) ; Produit, Total et ✓ jamais. **Garde-fou** : une colonne cachée à la main qui porte un
  chiffre l'affiche sous le total (« 👁 💼 Pros 260 »). Appliqué après l'affichage (`prodColonnesAppliquer`), le calcul ne change pas.
- **Plaquettes à Veigné** : seulement les **gâteaux** (pâtisserie, texte libre, carte de fête sans fiche ; `plaquetteLigne`). Le 31/10 le
  bloc annonçait 5 « plaquettes » qui étaient des consignes de cuisson de pains de Tours (« Bien blanches », « Pas trop cuit »).
- **v20.334 — tiroirs** (maquette `production-veigne-mockup.html`, Phil : 1 ok, 2 ok, 4 oui) : sur tous les écrans de production
  (Veigné, Tours, Boulangers, Touriers), **plus de fenêtre** « X commandes spéciales à produire » à l'ouverture (le bandeau suffit) ;
  ⭐ Spéciales du jour, ✏️ Plaquettes, 🍕 Ardoise focaccia et **🎄 <fête> à produire** deviennent des **tiroirs** (`productionTiroir`,
  `toggleProductionTiroir`, un seul ouvert) ; **plus d'ouverture automatique** des Spéciales (règle v20.277 remplacée) : un tiroir fermé
  qui a quelque chose à lire est bordé de rouge avec la pastille « ✏️ N à lire » ; « Reporter les stocks d'hier » en bas de l'écran.
  Tiroir fête (`feteTiroirHtml`) : produits de la carte **sans fiche** du jour affiché pour ce site (Veigné ; Boulangers du Local), un appui
  sur un total = détail client. Résultat mesuré à Veigné (31/10) : la grille commence à ~660 px au lieu de ~3 000.
- **Coche ✓ « fait »** gardée partout (Phil, 31/10 : « je vais leur demander de s'y mettre, mais c'est juste pour les aider, pas de mal
  s'ils ne le font pas »). Utilisée 29 j/31 au Local, 4 j à Veigné, 1 j à Tours en octobre.
- **Tradition Graines : une seule fiche (01/11/2026, données seulement)** : Phil : « c'est bien des Tradition Graines cuites du matin,
  sauf s'il y a écrit précuite surgelée ». L'ancienne fiche réassort `bp_trg` « Tradition graines » est **désactivée** ; les 7 fiches pros
  qui l'avaient (Dakota ×2, Boui Boui, Bon d'Ici, Kami, QG de Loulou, philippe) et ses 8 lignes de commandes pointent `vp_trg`.
  Prod. Boulangers du Local : une ligne, la part pros dans 💼 Pros (détail par pro d'un appui). `tradition_graines_precuite` (surgelée) inchangée.
  Retour arrière : `data-backups/2026-11-01-tradition-graines-avant.json`.
- **Grands cookies : une seule fiche par cookie (02/12/2026, données seulement, option A de Phil)** : Tours avait créé le 25/11 deux fiches
  réassort en viennoiserie (« Grand cookie caramel / choco », Tours = Veigné, commandées dans Cmd Veigné Pât.) puis le 02/12 trois fiches
  gâteaux secs vente + réassort (« Grand cookies caramel / pépites », « Grand coonies ») réglées **Tours = sur place** → invisibles dans Cmd
  Veigné Pât. (et absentes du catalogue du pâtissier, règle v20.78 pour un gâteau sec commandé à Veigné). Gardées : les 3 du 02/12,
  Tours et St-Avertin = `veigne`, Veigné = `on_site`, inscrites à `veigne_pat_stock` (pièce, 3 boutiques) comme Brownie / Brookie ;
  les 2 du 25/11 désactivées, leurs réassorts / ventes / ligne de spéciale basculés (choco → pépites). Sauvegarde
  `data-backups/2026-12-02-grands-cookies-avant.json`. **Règle** : un gâteau sec fait à Veigné pour une autre boutique = fiche gâteaux secs
  + supply `veigne` + ligne au catalogue du pâtissier, sinon la boutique ne peut pas le commander.
  Tests : specs 54, 55 (+ specs 12 et 40 : plaquettes sur des tartes, tiroirs).
- **Bûches et bûchettes en vitrine (10/12/2026, données seulement)** : Phil : « activer les bûches et les bûchettes dans les magasins et en ventes »,
  « les 3 boutiques, bûchettes et grandes, toutes, jusqu'au 1er janvier ». Elles n'existaient que sur la carte de Noël (`fete_products`, commandes).
  **12 fiches** `noel_buchette_<sorte>` (Petits gâteaux, 6 € / 4,75 €) et `noel_buche_<sorte>` (Gros gâteaux, 36 € / 28,50 €), sortes : tourangelle,
  fraicheur, ecureuil, trad_praline, trad_chocolat, trad_cafe ; `usage both`, Veigné = sur place, Tours et St-Avertin = livrées par Veigné (Cmd Veigné Pât.),
  inscrites à `veigne_pat_stock` (pièce, 3 boutiques, stock 0). **La carte de Noël n'est PAS reliée aux fiches** (les commandes restent dans le tiroir 🎄
  de Veigné, rien ne bouge en production). Lignes créées : `data-backups/2026-12-10-fiches-buches-creees.json`. **À désactiver après le 1er janvier 2027**
  (fiches `actif = false` + `veigne_pat_stock.actif = false`).

**Écrans Stock refaits — congélo (v20.335, 01/11/2026, maquette `stock-congelo-mockup.html`, migration `migration-v20.335-stocks-congelo.sql`)** :
Phil : « rentrer la prod du jour qui va au congélateur dans le stock et la décompter de la production du mois ou de la semaine ».
- **Même grille** pour Stock Tourier, Stock Pât. et Stock Boul. Pro (`sgGrilleHtml`) : Produit (nom, unité, état en clair coloré) |
  Stock (lecture seule) | **＋ mettre au congélo** (touches en caisses / sacs entiers, « … Autre ») | **Reste à faire** (barre, « fait / objectif »,
  « dont 🥐 X frais »). Semaine / Mois + résumé « N à produire · N ok · N trop d'avance ». Retirés : menus Entrée / Stock / Mini, « À partir », légende.
- ＋ = stock + production de la période (`stock_entries`), « +X aujourd'hui » sous le bouton, **↩️ Annuler** 6 s (`stockPadAdd`, `stockPadUndo`, `sgStockDelta`).
- **Reste à faire = « ma prévision »** (`products.conso_mois_manuel`) − production ; sans prévision : « — · pas d'objectif ».
  « Trop d'avance » seulement au-delà de la tenue au congélo **et** de la fin de période (avant, rien ne pouvait être vert en début de mois).
  **v20.336 — mode Semaine** (Phil, 01/11 : « ils n'ont pas besoin de tout produire cette semaine ») : à faire cette semaine =
  prévision ÷ 30,4 × **7 prochains jours** + **Mini** − stock (`sgBesoinSemaine`), sinon « ✓ rien d'urgent » ; le reste du mois est
  rappelé en petit (« 100 d'ici fin nov »). Pastille rouge « sous le Mini d'ici 7 jours » quand le stock tient mais passe sous le Mini.
  Avant : prévision coupée en 4, stock ignoré (« 🟢 tient » à côté de « 83 à faire »). Le mode Mois ne change pas.
  **v20.337 — Chouquette au congélo tourier** (Phil, 01/11) : une seule fiche `chouquette`, vendue et stockée en **grilles de 50**.
  Le décompte ❄️ de Prod. Touriers ne divise plus quand la ligne est déjà dans l'unité du congélo (`unit` de la fiche = unité du stock) :
  St-Av 3 grilles = −3 grilles (avant : −0,06). Chouquettes du Local = **St-Avertin seulement** ; Tours les reçoit toujours **de Veigné**
  (supply inchangé), Veigné les fait sur place.
  **v20.338 — stock reporté** (Phil, 01/11 : « s'il me reste du stock en fin de mois, tu le reportes d'office le mois suivant ») :
  reste à faire du mois = prévision − **stock au 1er** − mis au congélo depuis ; « 25 reportés d'oct. », « ✓ couvert par le stock ».
  Photo du stock des 3 écrans chaque 1er à minuit (Paris) par pg_cron : `snapshot_stock_mois()` → `stock_report_mois`
  (`migration-v20.338-stock-report-mois.sql`, jobs `lbdd-stock-report-mois` 22h05/23h05 UTC + rattrapage 0h10 UTC le 1er ;
  une photo prise n'est jamais remplacée). Stock négatif reporté comme 0. Novembre 2026 : photo prise le 01/11 par la migration.
- **📋 Compter le congélo** (tout le monde) : seule façon de changer le stock à la main ; écart gardé dans `stock_comptages` (prénom de la tablette).
- **Réglages sans code** : appui long sur le nom (0,55 s) ou ⚙️ → prévision du mois, pièces par caisse/sac (`products.conditioning_qty` ;
  Pât. : `veigne_pat_stock.unit_pieces`), Mini, tenue au congélo. ⚠️ les pièces par caisse valent partout (réassorts, pros) : averti en orange.
- **Prod. Touriers — ❄️ du congélo / 🥐 plaqué frais** (Phil : « pas de jour fixe, je coche croissant / pain au chocolat et je valide le reste en sortie du
  congélateur ») : bouton sous le nom de chaque ligne qui correspond à un produit du congélo tourier (même nom, fiche vente ≠ fiche réassort, `tourierStockPidFor`).
  ❄️ par défaut. Quand la ligne part (✓, partiel, Tout valider) : ❄️ → congélo − pièces ÷ pièces par caisse (**caisses à virgule**) ;
  🥐 → stock inchangé, compté en production (`stock_entries` screen `tourier_frais`). `production_done.congelo_mode / congelo_applique / congelo_qty` :
  décocher ou changer d'avis défait. Avant, St-Avertin ne faisait jamais baisser le congélo (sa viennoiserie passe par Prod. Touriers, pas par « À préparer »).
- **Boul. Pro : le stock baisse quand le livreur coche la livraison** (`proStockSortieCommande`, rejouable, remonte si décoché, pas deux fois avec un ancien
  « ✓ préparé ») ; bloc « 💼 Pros du jour » à la place de « À préparer », « ✓ parti » pour les retraits.
- **Stock Pât. : le stock baisse à l'envoi de la boutique** (`patDecompteEnvoi`) ; `reappros.stock_decompte_qty` = déjà retiré (renvoi = différence,
  « ✓ préparé » ne retire que le reste). Stock Tourier (Veigné / Tours) : toujours au « ✓ préparé » (coché 232 fois sur 235 en octobre).
- Test : spec 56.

**Tickets Brother QL-820NWB, numéro du jour, récap du jour (v20.305, 29/10/2026)** :
- **Numéro de commande du jour** : `special_orders.num_jour` / `fete_orders.num_jour`, donné à l'enregistrement, **par boutique de
  retrait (`origin_shop`) et par jour de retrait (`pickup_date`), spéciales et fêtes dans la même suite** (fonction SQL
  `next_order_num` + table `order_day_counters`, `migration-v20.305-tickets-numeros.sql`, **lancée le 29/10/2026**). Secours sans migration : max + 1.
  Changer le jour ou la boutique de retrait = nouveau numéro. Anciennes commandes : numéro à la 1re impression (`assignOrderNum`).
- **Étiquettes 62 mm** (rouleau continu DK-22205, noir) : `ticketLabelHtml(o, kind, 'client'|'sac')`, impression par `printLabels`
  (div `#print-label`, classe `printing-label`, `@page 62mm auto` injectée le temps de l'impression). Bouton 🖨 (formulaire spéciale,
  carte fête) → fenêtre `openTicketChoice` (v20.318) : « 🏷️ Étiquette sac » (en premier, une par sac) / « 🎫 Ticket client »
  (réimpression) / « 📄 Ticket A4 ». **Flux validé par Phil (29/10) : à la création d'une commande (spéciale ou fête), le ticket
  client sort d'office, seul ; le matin du retrait, les vendeurs sortent les étiquettes sac** (récap du jour : 🏷️ Sac par ligne,
  « Tous les tickets retrait »). `printOrderTickets(kind, id, false | 'sac' | true)`. **v20.320 : l'étiquette « sac » s'appelle
  « ticket retrait »** (Phil : « je veux le ticket du retrait avec le numéro de téléphone des gens »), code interne inchangé (`'sac'`).
  Retrait : n° du jour en gros, **téléphone client toujours** (« 📞 pas de numéro » sinon),
  **pas de pied de page** (v20.322 : plus de « RETRAIT · Préparé par »), réglé ou non sans montant (v20.312), pas de prix, pas de « fait à X » (retiré v20.313). Client : paiement (réglé / acompte + reste / à régler), téléphone
  de la boutique (`SHOP_TELS_FIXES`, v20.315 : Tours 02 47 64 14 51, Veigné 02 47 26 02 82 (v20.316), St-Av 09 80 99 96 52, Local 07 50 05 22 96 ;
  marchés = Veigné), adresse de la boutique sous le lieu de retrait (v20.317, Tours / Veigné / St-Av, Le Local depuis v20.324 ; pas les marchés ; `SHOP_ADRESSES`), pied « Merci de votre confiance, à très bientôt ! » (v20.321). Marchés : nom du marché en haut.
- **Interrupteur par tablette « 🖨 Brother branchée sur cette tablette »** (v20.325, `brotherBranchee()`, `localStorage lbdd_brother`,
  dans l'onglet Special sous « Récap du jour » et dans la barre de l'onglet Fêtes) : **éteint par défaut** → aucune impression
  automatique à la commande (les imprimantes arrivent en boutique quelques jours après le 29/10) ; allumé → le ticket client sort
  d'office à chaque commande. Les boutons 🖨 marchent dans les deux cas.
- **Rouge** (v20.326) : la QL-820NWB imprime noir + rouge avec le rouleau **DK-22251** (62 mm) ; les lignes « à trancher » sont en
  rouge souligné « — À TRANCHER » (`.lb-tranche`), noires sur le rouleau noir seul (DK-22205). Cocher « Couleur » dans la fenêtre d'impression.
- **Tablettes Logicom (Android)** : impression via la fenêtre de Chrome avec le **Brother Print Service Plugin** installé
  (Paramètres → Impression), Brother choisie comme imprimante, papier 62 mm continu.
  ⚠️ **Sur Android, `window.print()` rend la main tout de suite et l'aperçu se fabrique après** : le mode impression
  (`printing-label`, `_printModeStart`) reste posé jusqu'au premier geste sur la page ou 2 min (v20.310 : `afterprint` ignoré, Chrome Android l'envoie trop tôt) ;
  un retrait au bout de 0,3 s envoyait toute l'app à l'imprimante. v20.319 avait mis les étiquettes dans un iframe invisible :
  **sur Chrome Android, `print()` lancé depuis un cadre imprime quand même l'onglet entier** (aperçu « Éditer commande », 25/11).
  **v20.349 : l'impression passe par un ONGLET À PART, `ticket.html`** (`_printDocument` → travail dans `localStorage.lbdd_print_job`
  = html + règle `@page` + `TICKET_PRINT_CSS`, onglet nommé `lbdd_print` réutilisé) : la page attend que tout soit chargé (logo décodé,
  polices) **avant** d'appeler `print()`, titre vide (pas d'en-tête Chrome), barre à l'écran seulement : 🖨 Imprimer / format de papier
  (par défaut **62 mm × hauteur mesurée sur le ticket** + 5 mm, ou hauteur fixe 90 / 100 / 120 mm, mémorisé par tablette
  `lbdd_print_papier`) / ✕ Fermer. ⚠️ **`@page { size: 62mm auto }` n'est PAS du CSS valide** (depuis la v20.305 Chrome jetait la
  taille → page A4 : la Brother défilait sans rien imprimer, 25/11) : la règle est toujours `62mm <H>mm` (`LABEL_PAGE_RULE` = 120 mm
  de départ, `labelPageRuleMesuree` pour le secours plein écran, `mmHaut()` dans ticket.html, mesurée après le décodage du logo). Hors Android l'onglet se referme tout seul après l'impression ; sur Android on ferme à la main
  (`afterprint` arrive trop tôt). **`printWindowOpen()` s'appelle dans le geste, avant les `await`** (Chrome n'ouvre un onglet que
  juste après un appui) : bouton 🖨, récap du jour, création avec Brother branchée (`printWindowCancel()` si l'enregistrement rate) ;
  la page attend le travail jusqu'à 40 s. Fenêtre bloquée → `_printModeStart` (secours plein écran). La feuille A4 du récap passe par
  le même onglet ; le ticket A4 d'une commande (`printing-ticket`) ne change pas. Un ticket fait ~120-135 mm de haut (logo compris).
- **v20.354 — Tickets par l'app Brother iPrint&Label (26/11 → 01/12/2026, test à St-Avertin)** : sur Android, le format vient du plugin
  Brother, pas du CSS : « 62mm x 100mm » = étiquettes prédécoupées (l'imprimante affiche « Mauvais type de rouleau »), « 62mm x 1m » = le
  rouleau continu mais **page d'un mètre** (ticket + 86 cm de blanc, « Coupe auto » ne coupe qu'entre les pages). Phil garde le rouleau
  continu → **l'app fabrique une IMAGE de chaque ticket** (`ticketsEnImages` : même HTML + `TICKET_PRINT_CSS` rendus par SVG/foreignObject
  → canvas, 62 mm à 300 dpi = 732 px, un PNG par `.lb`, nom `ticket-<n° du jour>-<i>.png`) et l'envoie à la **feuille de partage**
  (`partageTickets`, `navigator.share` avec fichiers) : la vendeuse choisit **iPrint&Label** puis Imprimer, l'app Brother coupe au bout de
  l'image (vérifié par Phil avec une capture d'écran). Réglage par tablette `lbdd_print_mode` (case « 📲 Tickets par l'app Brother » sous
  « Brother branchée », `printModeApp()` ; **v20.355 : décoché d'office** — sur la tablette de St-Avertin (01/12) iPrint&Label n'apparaît PAS
  dans la feuille de partage (elle n'accepte pas les images envoyées) et Brother Mobile Connect refuse la QL : la voie partage est
  bouchée tant qu'aucune app Brother n'accepte une image partagée ; Phil refuse l'USB-C ; QL-820NWB(c) = Bluetooth classique, pas BLE
  → pas de Web Bluetooth ; service d'impression par défaut d'Android : ne voit pas la QL (01/12). Phil : « On garde le mètre » puis
  « je veux que ça coupe à la bonne taille », câble USB A>B + adaptateur USB-C acheté).
- **v20.356 — Brother en USB, en direct (WebUSB, 01/12/2026)** : la tablette de la boutique reliée à la QL-820NWB par câble USB → l'app
  parle elle-même à l'imprimante, **sans plugin ni fenêtre** : 🖨 → ticket coupé au bout. Bloc « 🔌 Brother branchée par câble USB ? »
  sous les cases Brother (onglet Special) : **Connecter** (geste → Chrome demande l'autorisation une fois, mémorisée ; `lbdd_usb_brother`),
  Débrancher, case « ↔ image inversée » (`lbdd_usb_miroir`, si le ticket sort en miroir). `printLabels` : USB d'abord (`usbBrotherVoulu()` +
  `usbBrotherSupporte()`), puis iPrint&Label (📲), puis onglet. Langage raster Brother (`usbBrotherRaster` : 200 × 0x00, ESC @, ESC i a 01,
  ESC i z [0x86, 0x0A continu, 62, 0, nb lignes LE32, 0, 0], ESC i M 0x40 coupe auto, ESC i A 01, ESC i K 0x08 coupe en fin, ESC i d 35 pts,
  M 00, puis « g 00 5A » + 90 octets par ligne (720 points, 696 imprimables à partir du point 12), 1A). Canvas 696 px de large
  (`ticketsEnCanvas(html, 696)`, un travail par ticket). Envoi `usbBrotherEnvoyer` : interface classe 7, bulk OUT, morceaux de 16 Ko.
  Imprimante absente ou erreur → fenêtre d'impression (onglet). Vendor Brother 0x04F9. **Essai réel le 01/12 à St-Avertin : « ça s'imprime
  nickel, en miroir »** → **v20.357 : raster en miroir par défaut** (la QL numérote ses points de droite à gauche ; `usbBrotherMiroir()` =
  `!usbBrotherFlip()`, case « ↔ image inversée » = `lbdd_usb_flip`, pour une imprimante qui ferait l'inverse). Charge : l'adaptateur USB-C
  simple ne charge pas la tablette → hub USB-C alimenté à prévoir. Test : spec 49 (raster sur canvas connu, routage, secours).
- **Recette d'installation Brother par boutique (validée à St-Avertin le 01/12/2026 ; fiche équipe : `aide.html?role=brother`)** :
  1. Matériel : QL-820NWB + rouleau continu DK-22205 (62 mm) + **câble USB A → B** + **adaptateur USB-C** (USB-A femelle → USB-C) pour la
     tablette ; l'adaptateur simple ne recharge pas la tablette → **hub USB-C avec port d'alimentation** si la tablette reste à poste.
  2. Imprimante : rouleau en place, allumée ; le câble réseau n'est plus nécessaire (si on le garde : **WLAN Off** sur l'imprimante,
     sinon la prise câble est coupée). Ne pas installer / utiliser les apps Brother sur la tablette (Mobile Connect, iPrint&Label).
  3. Brancher : si Android propose « Ouvrir Brother Print Service Plugin ? » → **Non** (« ne plus demander »).
  4. App → boutique → onglet **Spéciales** (ou **🎄 Noël** pendant une fête) → sous « 📋 Récap du jour » : ligne « 🔌 Brother branchée
     par câble USB sur cette tablette ? » → **Connecter** → fenêtre Chrome → **QL-820NWB** → valider (une seule fois, mémorisé).
  5. Test : 🖨 sur une commande → 🏷️ Ticket retrait → sort coupé au bout. En miroir → cocher « ↔ image inversée » (ne devrait plus arriver
     depuis v20.357). Cocher « 🖨 Brother branchée » si on veut le ticket client automatique à chaque commande.
  6. Une tablette par boutique au câble ; les autres tablettes retombent sur la fenêtre d'impression (plugin Brother, 1 m par ticket, format
     « 62mm x 1m » à choisir ; « 62mm x 100mm » = « Mauvais type de rouleau »).
  Dépannage (**v20.358**) : Brother pas vue en USB (câble débranché / rebranché : Chrome redemande l'autorisation) → fenêtre
  « 🔌 Brother USB pas trouvée » avec **« Reconnecter la Brother et imprimer »** (un appui = autorisation + impression, `usbBrotherReconnecter`)
  ou « Imprimer par la fenêtre d'impression » (1 m, `usbBrotherFenetre`). Plus de bascule silencieuse vers la fenêtre (le 01/12 Phil a débranché,
  réimprimé, et retrouvé « Mauvais type de rouleau » sans comprendre). Boutiques faites : **St-Avertin (01/12), Veigné (02/12), Tours (avant le 14/12)** ; à faire : Le Local (Phil cherche une imprimante, 14/12 : servira aussi aux étiquettes « entamé » 🧼 et aux tickets de commande).
  **v20.359** (Phil : « ça fait un peu fouillis ») : les réglages Brother sont dans un bloc repliable « 🖨 Imprimante Brother · <état> »
  (`<details class="brother-reglages">`, fermé, `brotherEtatCourt()` : « USB : QL-820NWB · ticket client auto » / « fenêtre d'impression ») ;
  la case iPrint&Label (📲) n'est plus affichée (sauf si déjà cochée) puisque aucune app Brother n'accepte l'image partagée.
  **v20.360 — ticket client à la commande en 3 positions** (Phil : « pour les fêtes oui tout le temps, mais en général c'est au choix du
  client ») : réglage par tablette `lbdd_ticket_client` = `jamais` (défaut ; le client le demande : 🖨 → 🎫) / `fete` (pendant une fête
  active dans l'app, `feteActive` + `feteRemplaceSpecial`) / `toujours`. Boutons « 🎫 Ticket client à la commande : Jamais / Pendant une
  fête / Toujours » dans le bloc repliable ; `brotherBranchee()` = « doit sortir ici et maintenant » (ancienne case `lbdd_brother` = '1'
  → toujours). Le ticket retrait ne change pas (le matin, Récap du jour). Test : spec 49. Partage refusé sans geste récent
  (`NotAllowedError`, par ex. ticket client automatique après l'enregistrement) → fenêtre « 📲 Envoyer à l'app Brother » (un appui) ; feuille
  fermée (`AbortError`) → rien ; image impossible (Safari) ou pas de partage → onglet ticket.html. `printWindowOpen()` n'ouvre rien en mode
  image. La feuille A4 du récap reste par l'onglet. Recette tablette : iPrint&Label installé (Play Store), imprimante choisie dedans une fois
  (réseau câblé, Wi-Fi de l'imprimante OFF sinon la prise câble est coupée). Test : spec 49.
  La règle A4 `body::before` (« Les Blés de Demain - »)
  est neutralisée pendant l'impression des étiquettes (v20.308). `APP_VERSION` doit être bumpé à chaque version (il était
  resté à v20.294, impossible de savoir ce que la tablette avait chargé).
- **🧺 Qui a préparé** (v20.322, `migration-v20.322-prepare-par.sql`, **lancée le 29/10/2026** : `special_orders` / `fete_orders.prepared_by, prepared_at`) :
  « Mis de côté ✓ » (récap du jour, carte spéciale, carte fête) enregistre **le prénom réglé sur la tablette** (`rememberedPerson()`,
  demandé une fois via `ticketDemandePreparateur` si rien n'est réglé et que la boutique a sa liste) et l'heure. Écriture tolérante
  `updateAvecPrepare` (sans la migration : statut seul + toast une fois). Affiché : badge 🧺 sur les cartes (`preparedBadge`), ligne
  faite du récap (« ✓ Mis de côté · 🧺 Zora 07h12 »), prénom sous le ✓ de la feuille A4. Rien sur les tickets.
  **↩️ Annuler** (v20.323, erreur de clic) : dans le récap la ligne qu'on vient de mettre de côté reste visible (`justDone`) avec
  « ↩️ Annuler » (aussi sous « Voir les faites »), et sur les cartes spéciale / fête quand le statut est « Mis de côté » → retour
  « À préparer », `prepared_by/at` effacés (`updateAvecPrepare(…, effacer)`, `recapAnnuleMisDeCote`).
- **Coupure matin / après-midi** : `ticket_reglages.coupure_aprem` par site, **défaut 14h00**, réglable en BackOffice → Codes
  (`coupureAprem(site)`, `ticketPeriode(o)`) ; sans heure de retrait = matin.
- **📋 Récap du jour** (`openRecapJour('special'|'fete')`, bouton sous « + Nouvelle commande » de l'onglet Special et dans la barre
  de l'onglet Fêtes) : date + site, tri par heure / par nom (civilité ignorée), Tout / Matin / Après-midi, loupe nom ou n° (filtre
  sans re-rendu), bouton « Mis de côté ✓ » qui **cache la ligne au fur et à mesure** (statut `prete`), « Voir les faites (n) »
  (prête + venu chercher), 🏷️ par ligne (client + sac), « 🏷️ Tous les sacs » (liste affichée, ordre des heures) et « 🖨 Feuille A4 ».
  **v20.361 — puces d'heures** (Phil, 02/12 : « choisir d'imprimer par heure pour classer mes tickets ») : sous Tout / Matin / Après-midi,
  une puce par **heure de retrait** présente (« 09h (2) », « Sans heure (1) », `recapHeures`, heure pleine `recapHeureOf`), « Toutes les
  heures » pour revenir ; une heure choisie (`recapJour.heure`) filtre la liste et le bouton devient « 🏷️ Tickets retrait de 09h (2) »
  (`recapPrintSacs` imprime la liste visible). Changer de période / jour / site remet toutes les heures. Test : spec 49.
- **🏷️ Plusieurs tickets retrait par commande — « Combien de contenants ? » (v20.348, 23/11/2026)** : Phil (22/11) : « par défaut 1 étiquette,
  mais ils peuvent choisir plus manuellement », et l'app « apprend au quotidien auprès des équipes par rapport aux clics qu'ils font sur la
  tablette ». Compteur **« Contenants − N + »** dans la fenêtre 🖨 (au-dessus de « Ticket retrait ») et sur chaque ligne du Récap du jour
  (`contenantsStepHtml`) ; « Ticket retrait », 🏷️ Retrait et « Tous les tickets retrait » sortent **N tickets numérotés 1/3, 2/3, 3/3**
  (`ticketsRetraitHtml`, cadre `.lb-part` à côté du n° du jour ; rien de plus quand N = 1), plafond 9. Le ticket client ne change pas.
  **Mémoire** : `special_orders` / `fete_orders.nb_contenants` + `contenants_cle` (`migration-v20.348-contenants.sql`), écrits à l'impression
  (`contenantsEnregistre`, tolérant sans la migration : toast une fois). Clé = « type de contenu » (`contenantsCle` : familles bûche / gâteau /
  pain / vienn / traiteur, le nombre compte pour ce qui va en boîte : `buche1+pain`, `buche3+vienn` ; hors carte lu d'après le nom).
  **Proposition** (`contenantsPropose`) : commande déjà imprimée → son nombre ; sinon le nombre **le plus souvent choisi dans la même boutique pour
  la même clé** sur 120 jours (`loadContenantsStats`, dès 2 fois, égalité → le plus petit, « d'après vos habitudes (N fois) ») ; sinon 1.
  Un choix fait aujourd'hui compte tout de suite. Aucune règle écrite d'avance. Test : spec 61 (+ spec 49 adaptée).
- Test : spec 49.

### Quantités par caisse (viennoiserie)

Croissant 77 / Pain choc 130 / Pain raisin 80 / Suisse 60 / Tartelettes 12 / Cannelé 170 / Chausson aux pommes 80 /
Croissant amandes 72 / Minis (croissant, pain choc, pain raisin) sac de 50 / Flan 6 pers. grille de 4 / Flan 4 pers. grille de 6.
(Chausson 80 validé par les prévis des semaines passées, 13/10/2026.) Source de vérité = fiche produit en BackOffice (`pces_per_caisse` + `conditioning_*`).
**v20.339 (05/11/2026) — le menu « caisse » des boutiques enregistre des CAISSES** : une fiche avec `pces_per_caisse` **et** un
contenant (`conditioning_unit` caisse / sac / grille / carton / seau) → « 1/2 caisse (40 pces) / 1 caisse (80 pces) » enregistre 0,5 / 1
dans `reappros.commander` (`reapproCmdEnCaisses`), comme le Croissant (menu 0-50) ; le « (N pces) » vient de `conditioning_qty`. Sans
contenant (crêpes) : pièces comme avant. Avant : « 1 caisse » de Suisse enregistrait 60 → le congélo tourier du Local (compté en caisses)
retirait 60 caisses au « ✓ préparé » (Suisse à −50, Chaussons à −38 le 05/11). Lignes du 15/10 → 06/11 converties en base (80→1, 40→0,5,
60→1, 50→1 ; sauvegarde `data-backups/2026-11-05-reappros-caisses-avant.json`), stocks remis (Suisse 8,43 ; Chaussons 1,35).
Règle : **tout ce qui entre au congélo tourier du Local se commande et se compte dans l'unité de la fiche** ; une vieille valeur en
pièces s'affiche « 60 caisses ⚠️ à vérifier ». **Matin des Ventes** (fiches vendues ET commandées, ex. Chaussons) : la commande de la veille
est multipliée par les pièces par caisse avant de pré-remplir (1 caisse → 80). Phil (05/11) : les menus tels qu'ils étaient lui plaisaient, pas de refonte. Test : spec 57. ⚠️ Fiche Cannelés `vv_can` : 170 par caisse d'un côté, caisse de 140 de l'autre, à trancher.

**RÈGLE DES UNITÉS DU CONGÉLO TOURIER (Phil, 30/11/2026 : « c'est important de t'en rappeler ») — v20.350** :
**un réassort boutique → Local se compte en contenants (caisse / grille / sac) ; une demande ou prévision du magasin pour sa journée
se compte en pièces.** Le congélo tourier est en contenants. Seule exception : la Chouquette, vendue et stockée en grilles (prévis St-Av 3 = 3 grilles, v20.337).
Diagnostic du 30/11 (recoupement des 10 photos nocturnes `db_backups` de `tourier_stock` avec chaque mouvement : rien ne se perd, tout s'additionne) :
trois portes ne parlaient pas la même unité. (1) Tartelettes Pomme / Poires Amandines / Abricot Pistache portaient l'unité « grille » sur la fiche →
la règle chouquette s'appliquait : 3 tartelettes de St-Av retiraient 3 grilles (36) par jour (Pomme à −48) → **unité « pièce » remise sur les 3 fiches**
(données), le ❄️ divise à nouveau par 12. (2) Le menu 0-50 des boutiques n'avait pas d'unité pour les fiches à contenant sans « pièces par caisse »
(nougat, croissant, cookies, cannelés, flans, brioches feuilletées) : Veigné a tapé « 15 » nougats le 17/11, le ✓ préparé a retiré 15 caisses →
`reapproCmdEnCaisses(p, boutique)` = contenant + quantité, **et** (pièces par caisse **ou** Veigné / Tours avec supply `local`) ; St-Avertin reste en pièces.
(3) Le ＋ du Stock Tourier ne proposait que des contenants : un tourier a tapé 74 Tartelettes Pomme (pièces) dans un stock en grilles →
touches **10 / 20 / 50 / 100 pièces** converties (74 pièces → 6,2 grilles), « … Autre (grilles) » / « … Autre (pièces) », bandeau « +6,2 grilles (74 pièces) ».
(4) Données remises (sauvegarde `data-backups/2026-11-30-stock-tourier-unites-avant.json`) : nougat −11,43 → 3,32 (ligne Veigné 15 → 0,25 caisse),
＋ du 27/11 tap / tpo ÷ 12, `production_done.congelo_qty` de tap / tpo depuis le 01/11 ÷ 12, stocks tap 16 → 5,01 et tpo 17 → 13,35.
Les touriers avaient **arrêté « 📋 Compter le congélo » début novembre** à cause des écarts : un comptage complet est à refaire après la mise en ligne.
Tests : specs 56 et 57. Pros : une commande pro de tartelettes (40 tpo le 01/12) passe aussi par le ❄️ de Prod. Touriers, pièces ÷ 12.
**v20.351 — chiffres pleins à l'écran** (Phil, 30/11 : « 3 caisses et non 3,01 ») : `sgFq` arrondit à l'entier partout sur les 3 écrans Stock
(stock, fait / à faire, comptage, bandeaux) ; **la base garde les décimales** (le ❄️ continue de retirer 1,4 caisse pour 108 croissants).
`sgFq1` (une décimale) reste pour les lignes de commande (« 0,5 caisse de 60 » à préparer, lignes pros). L'écart du comptage se calcule sur le chiffre affiché.
Le bandeau du ＋ en pièces dit « +10 pièces Croissant au congélo ».

**BackOffice → « 💶 Pros » — mises en compte du mois (v20.352, 01/12/2026)** : Phil : « j'ai eu un souci de caisse pour facturer et des jours
où mon livreur n'a pas pu mettre en compte ; j'ai besoin d'un visuel et d'une déduction des produits mis en compte pour le mois pour rectifier
la caisse ». Onglet BackOffice (PIN) `mec_admin` : un mois (◀ ▶), les commandes pros **hors annulées, brouillons et internes**, par site qui prépare
(`boutique_source` : Local = livreur, Tours, Veigné). Tuiles « N pas mises en compte sur M » par site, filtres site × état (pas mis en compte /
déjà / tout), **calendrier du mois** (vert tout en compte, rouge rien, orange en partie, un appui ouvre le jour), **total par produit** du filtre
(= la déduction à rentrer en caisse ; colis via `proPackOf` ; € seulement sur les lignes qui ont un `prix_applique`, presque toutes vides en nov. :
pas de total € fiable), détail jour par jour en cartes avec le **bouton 💶** (`proMiseEnCompteBtnHtml` / `toggleProMiseEnCompte`, qui cherche
aussi dans `mecData`) : une mise en compte faite ici est signée `mise_en_compte_by = 'backoffice'` → « 🔧 rattrapée en BackOffice ». CSV
(`mecCsvText`). Rappel orange sur novembre 2026 : avant le 10/11 le bouton 💶 n'enregistrait rien (migration v20.293 lancée le 09/11).
Constat du 01/12 sur novembre : 389 commandes, 170 sans 💶 (Local 102/168 dont les 19-21 et 24/11 ; Tours 29/179 ; Veigné 39/42, Veigné
n'utilise pas le bouton). **14/12/2026** : Phil : « Veigné met en compte » (en caisse) → les 94 commandes de Veigné jusqu'au 13/12 cochées « rattrapées en BackOffice »
(`data-backups/2026-12-14-veigne-mises-en-compte-avant.json`) ; à partir de là Veigné appuie sur 💶 comme Tours et le livreur. Lecture paginée (`oublisFetchAll`). Pas de SQL. Test : spec 62.
**v20.353 — vue Par pro** (Phil, 01/12 : « je veux pouvoir voir et modifier par pro et avoir un visuel sur le mois ») : boutons **Par produit /
Par pro** au-dessus du calendrier ; vue Par pro = un tableau un pro par ligne (commandes, pas en compte, pièces, €) ; un appui sur un pro (ou sur
son nom dans une carte, `mecChoisirPro`) = **son mois seul** : bandeau 👤, calendrier, total par produit, cartes avec le 💶, et **« 💶 Tout mettre
en compte (N) »** (`mecToutMettreEnCompte`, confirmation, une seule écriture `in('id', …)`, signée `backoffice`) ; « ✕ Tous les pros » revient.
Le filtre site × état s'applique aussi au pro choisi.

**📋 Récap du marché (v20.441, 23/12/2026)** : Phil : « un récap comme en boutique par heure ou par clients et aussi pour imprimer les tickets
retrait ». Tableau marché → 🧾 Commandes clients → **« 📋 Récap · tickets »** (`openMarcheRecap`, `marche-carnet.js`) : par heure / par client, puces
d'heures, loupe client ou produit, contenants − N +, 🏷️ ticket retrait (un ou tous, Brother), 🖨 feuille A4, « Mis de côté ✓ » / ↩️. Pas de SQL :
**l'heure est écrite dans la précision d'une ligne** (« retrait 9h », `mrHeure`) ; mis de côté et contenants restent **sur la tablette**
(`lbdd_mr_<marché>_<date>`). Ticket : « Réglé ✓ » seulement si « réglé » est noté, jamais « à régler » (le carnet ne le dit pas). Un client
« <pain> à découper au marché » est réparti : chaque morceau sur le ticket de son client (`mrRepartir`). Test : spec 103.
**v20.442 — prix et total** (Phil : « prix carte de Noël + les prix que tu connais déjà, si tu ne sais pas tu mets un ? ») sur l'écran, le ticket retrait
**du marché** (celui des boutiques reste sans prix) et l'A4 : prix de la **carte de la fête**, sinon prix à la pièce de la fiche, sinon **« ? »** avec le prix
au kilo en rappel (`mrPrix`). Moitié, morceau, ou poids noté qui ne colle pas au pain de la carte = « ? ». Total « 45,60 € + ? » (`mrTotalTxt`). Rien n'est enregistré.

**🚚 Livraisons aux clients de passage (v20.443, 28/12/2026, module `livraisons.js`, `migration-v20.443-livraisons-clients.sql` **lancée le 28/12/2026**)** : Phil : « mon livreur doit livrer des
clients éphémères, des associations ou des professionnels » (période des galettes). Réponses de Phil : saisie **normalement au BackOffice**, départ **du Local**, **facturé par Le Local**, frais « aucun, ou à préciser par
Marc-Antoine », **toute l'année**. Une livraison = une commande client ordinaire (`special_orders`, `origin_shop 'local'`, `livraison = true`) + `livraison_adresse` / `_contact` / `_frais` (frais compris dans `total`),
paiement `facture` = « 🧾 À facturer » par défaut, `livre_at`, `facture_at / _par`. Onglet **« 🚚 Livraisons »** au BackOffice (Pros & clients) et au Local : À venir (sans limite de semaine) / À facturer / Passées (120 j),
« + Nouvelle livraison » = le formulaire des Spéciales (jusqu'à 90 jours, avertissement dimanche / lundi, pas de 🔁). Atelier de chaque ligne = `lvAtelier` (viennoiserie et brioches au Local, sinon la règle de St-Avertin :
pâtisserie et traiteur à Veigné). **Livreur** : bloc en tête de Ma journée (dimanche / lundi compris) et de Tournée : adresse 🧭, 📞, « Charger au Local » / « Prendre à Veigné », ✓ Livré, **aucun prix**. Ticket « LIVRAISON » + adresse.
**Une fiche pro `interne` en retrait (Marc-Antoine, Philippe) n'apparaît jamais chez le livreur** : pour qu'il livre, passer par 🚚. Test : spec 105.
**Commandes pros au-delà de la semaine (v20.443)** : onglet Pros : « Plus tard (N) », « Passées » (60 j, la plus récente d'abord), 📅 un jour précis ; BackOffice → Pros → **📋 Commandes** = la même liste, toutes boutiques, modifiable ;
grille 📅 Semaine : un appui sur une commande l'ouvre. `loadProOrders` lit par pages (plus de 1 000 commandes). Champs tapés au clavier (demande spéciale, date) : pas de re-rendu pendant la frappe. Tests : specs 104 et 105.

**🔒 Fermé le 1er janvier (v20.457, 30/12/2026, `migration-v20.457-ferme-1er-janvier.sql` **lancée le 30/12/2026**)** : Phil : « que personne ne puisse commander pour le 1er janvier ». Avant, pro.html et l'onglet Pros ne
connaissaient aucun jour férié. Tous les ans (`jourFermeMaison(iso)`, app et pro.html) : page pro = jour « fermé » + **« 🥂 Bonne année … Rendez-vous le samedi 2 janvier »** du 26/12 au 1er/01 (`voeuxHtml`) ; app = refus à l'enregistrement
(`refuse1erJanvier`, `saveProOrderSplit` dépannage compris, commandes clients, livraisons, Tableau marché, carnet, feuille 🧺). La base refuse aussi (déclencheurs `lbdd_ferme_1er_janvier` sur `pro_orders`, `special_orders`, `marche_commandes` ;
une commande annulée passe). Les autres fériés (à Tours, 25/12 à St-Av) ne sont **pas** bloqués pour les pros. Test : spec 107.
**v20.458 — 1er mai pareil** (Phil, 30/12, `migration-v20.458-ferme-1er-mai.sql` **lancée le 30/12/2026**) : `JOURS_FERMES_MAISON` = 1er janvier + 1er mai, **Le Local et les marchés compris** (`boutiqueOuverte`) ; page pro : « 🌿 Bon 1er mai ! » du 24/04 au 1er/05 ;
« Rendez-vous le … » = premier jour où la boutique du client travaille (Tours fermé le dimanche → lundi 3 mai 2027).

## 🔴 Rien ne doit échapper au Local, 👑 galettes, lendemains de fermeture (v20.444, 28/12/2026, module `touriers.js`, `migration-v20.444-galettes-bouchees.sql` **lancée le 28/12/2026**)

Deux ratés du 26/12 : Veigné n'a pas sorti les gâteaux de St-Avertin (fermé le 25) ; 8 bouchées à la reine commandées à Tours, invisibles au Local.
- **Lendemain de fermeture de St-Avertin = un mardi** (`stAvFermeVeille` : veille = lundi ou jour férié fermé) : 26/12, 2/1, 2/5… Veigné voit ses petits gâteaux en « Matin SA » (`veigneFaitPrevisStAv`,
  fiches sans origine comprises : Forêt noire ind, Mont-Blanc), les petits gâteaux des clients de St-Av vont à Veigné, bandeau « St-Avertin était fermé la veille » (À produire + récap pâtisserie).
- **Toujours au Local, quelle que soit la boutique** (`toujoursLocal`) : **bouchée à la reine** (`LOCAL_TOUJOURS`) et **galettes spéciales**. Toute commande client du jour à faire au Local qui a une fiche est dans un des
  deux tableaux (pain → Boulangers, le reste → Touriers). Sans fiche (texte libre, carte non reliée, fiche coupée) : **bandeau rouge toujours ouvert** chez les boulangers ET les touriers, « ✓ Vu » par équipe
  (`production_done.product_id` = `vu_boul_<ligne>` / `vu_tour_<ligne>`, redevient rouge si la quantité change).
- **Galettes (règle de Phil)** : **spéciales** (étoile chocolat, hollandaise, La Pomme, + brioches des rois) = **faites au Local**, les boutiques commandent la galette finie dans Cmd Local (fiches crues coupées) ;
  **frangipane** = **cuite en boutique** (Veigné, Tours commandent la crue `…_cru`), cuite au Local pour St-Avertin, marchés, pros, livraisons. Dans Prod. Touriers les commandes de Veigné / Tours comptent (fabriquées, pas du congélo).
- **Onglet « 👑 Galettes »** (Le Local, tant qu'une galette est active ; bouton dans Prod. Touriers) : à faire par galette et par boutique, **restes d'hier soir** (« pas saisis » ≠ 0), clients, pros, marché, 7 jours, 🖨 A4.
  Spéciale à Veigné / Tours = le plus grand entre prévis − reste et commande. Test : spec 106.

**v20.445 — les touriers gèrent les galettes (28/12/2026, `migration-v20.445-galettes-crues.sql` lancée)** : Phil : « ne pas se tromper entre ce que on commande en cru, ce que nous voulons et ce qu'il reste au magasin le soir » ;
« les galettes spéciales sont envoyées cuites ». Les boutiques **ne commandent plus** de galettes ni brioches des rois (retirées de Cmd Local). Trois chiffres jamais mélangés : **voulu** = `previs` au jour de VENTE ; **cuites** qui restent
le soir = `sales.reste_j1` (même case que Ventes) ; **crues** au froid le soir après cuisson = table **`galettes_crues`** (fiche vendue, pas `_cru`).
- **Tournée du mardi au samedi** (`galLivre`, pas les 1/1, 1/5, 25/12), Tours fermé le dimanche, St-Av le lundi (`galOuvert`). Un envoi couvre tous les jours de vente jusqu'au passage suivant (`galJoursCouverts`) : **crues** (Veigné, Tours,
  cuites le soir pour le lendemain) = jours après l'envoi, passage suivant compris (samedi → dim + lun + mar ; jeudi 31/12 → samedi 2), + clients et pros servis par la boutique, − crues au froid du dernier soir ouvert ; **cuites** (spéciales) =
  jour de l'envoi + jours sans passage, − cuites de la veille. St-Avertin : tout cuit, au jour le jour. « Pas compté » = rien déduit.
- **👑 Galettes au Local** : à faire, détail par jour, **📦 Envoyer** par boutique (quantités modifiables) → écrit `reappros` (`updated_by touriers`, `sent_at`) : le livreur la voit dans sa tournée, le relevé 🤝 de Tours la compte. Besoin = le plus grand de
  calcul / envoyé. Prod. Touriers, 🗓️ Semaine et ✏️ Récap lisent la même source (`galVT`).
- **👑 Galettes en boutique** (le soir) : ① cuites qui restent → ② **à cuire ce soir** (calculé) → ③ crues au froid après cuisson ; « Voulu » modifiable ; alerte s'il manque des crues. Le Matin des Ventes d'une galette = le voulu du jour, plus jamais l'envoi d'hier.
- Tailles : étoile, La Pomme, brioches des rois = **6 pers. seulement**. Test : spec 106.
- **v20.446 — Châtaigne-Cassis 6 parts** (30/12, `gal_chataigne_cassis_6`, 22,50 €, 3 boutiques + marchés, cuite au Local) : toute fiche `gal_…` autre que frangipane est désormais une galette spéciale (`galetteSpeciale`). **Prix des galettes entières = étiquettes** : frangipane et hollandaise 15 / 22,50 / 30, étoile 19,50, La Pomme 22,50 ; la part 4 € (jamais part × nombre).
- **v20.447 — hollandaise cuite à Veigné** (Phil, 30/12 : « Veigné sera autonome au niveau de la cuisson de ses hollandaises », `migration-v20.447-hollandaise-veigne.sql` **lancée le 30/12/2026**) : le Local la fabrique et l'envoie **crue** à Veigné, qui la cuit le soir comme
  la frangipane (cuites qui restent, à cuire, crues au froid ; ses clients compris). Tours, St-Avertin, marchés, livraisons : toujours cuite au Local. Le réglage est sur la fiche : galette « sur place » pour la boutique + sa fiche `_cru` active (`galCuitIci(pid, sh)`, à utiliser
  partout où on demande « qui cuit ? », jamais `galetteSpeciale` seul). **Retour d'Amboise gardé pour Beaujardin déduit** aussi dans 👑 Galettes.
  **Tableau « 🏪 Dans chaque magasin » au Local** (Phil : « le Local doit voir tout ce qu'on cuit dans chaque magasin » + « modifiable à la main, directement sur la page ») : par galette et boutique, le voulu du jour affiché (case = `previs` de la boutique,
  `updated_by chef_tour`), clients à côté, « 🔥 cuire N (− reste) » pour ce qui est cuit sur place ; alerte si l'envoi de ce jour-là est déjà parti (`galMagasinsHtml`, `galMagasinSaisir`). Test : spec 106.
- **v20.450 — cuisson le soir OU le matin** (Phil, 30/12 : « on cuit la déduction de ce qu'il va rester, le soir ou le matin pas de souci ») : à cuire = voulu + clients − cuites restantes ; aucun écran n'impose le soir. ③ Crues au froid se compte **sans celles à cuire (②)**, sinon elles seraient déduites deux fois quand on cuit le matin.
- **v20.456 — dimanche et lundi : « ne rien refaire »** (Phil, 30/12 : « il faut pas que les mecs pensent qu'ils doivent le produire quand même ») : les jours sans tournée, les galettes de Veigné et Tours cuites au Local sont **grises** « ✓ envoi de sam 2 », bandeau ✋ (`galEnvoiAvant`). Les commandes clients de ces jours-là pour Veigné / Tours sont comptées dans l'envoi du samedi. St-Avertin reste au jour le jour : **le Local cuit ses galettes du dimanche le dimanche matin** (confirmé par Phil, 30/12). Test : spec 106.
- **v20.455 — plus d'onglet « À faire », Magasins = la page principale** (Phil, 30/12 : « l'onglet À faire est de trop ») : deux boutons **Magasins / Stock cru**. Magasins : colonne **« 🔥 Local »** (ce que les touriers cuisent, restes déduits ; le samedi « avec dim 3, lun 4 » car l'envoi couvre les jours sans tournée ; un appui = détail), les 3 boutiques modifiables, marché du jour, « Autres » (pros, livraisons), puis cartons de crues, 📦 Envoyer, 🖨 A4 (`galFaireHtml` ne sert plus qu'à l'A4). **Correction v20.454** : les commandes clients cuites au Local manquaient dans les totaux des boutiques → `galVente` (affichage), jamais `galVoulu` seul (calcul du Local, qui compte ces clients à part). Test : spec 106.
- **v20.454 — totaux et couleur du lieu de cuisson** (Phil, 30/12) : total sous le nom de chaque colonne (À faire, Magasins). **Magasins : le fond de la case dit où la galette est cuite** (jaune = Local, violet = Veigné, vert = Tours ; `cu-<site>`), jamais dans À faire (tout y est cuit au Local). Résumé en tête : au Local « N galettes · cuites au Local / à Veigné / à Tours » (à la vente, clients compris, sans déduire les restes, part non comptée) ; en boutique « Pour dim 3 : N galettes · à cuire ici · cuites au Local · déjà en boutique ». Test : spec 106.
- **v20.452 — appui long sur le titre d'une colonne** (Phil, 30/12 : « la colonne qui m'intéresse en premier, cacher les autres, juste un appui long ») : tous les tableaux de 👑 Galettes sauf les 7 jours. **v20.453 : appui long puis on glisse la colonne** (Phil : « juste pouvoir la décaler dans l'ordre de mon besoin ») ; relâcher sans glisser = fenêtre « Cacher / Remettre comme au départ » ; « 👁 Caché : … · réafficher » sous le tableau. Retenu par tablette, par site et par tableau (`lbdd_gal_cols_<site>_<tableau>`, `galColsAppliquer`, après l'affichage : le calcul et l'A4 ne changent pas). Test : spec 106.
- **v20.451 — les crues se commandent EN CARTONS** (Phil, 30/12, `migration-v20.451-galettes-cartons.sql` **lancée le 30/12/2026** ; **remplace** pour les crues le calcul v20.445 et le comptage « ③ crues au froid ») : Veigné (frangipane, hollandaise) et Tours (frangipane) commandent leurs cartons dans
  **Cmd Local** (4 pers. × 50, 6 pers. × 30, 8 pers. × 18) et se gèrent ; le Local voit « 2 cartons · 60 galettes », jamais de quantité calculée. Les spéciales, tout St-Avertin restent **cuites au Local**, calculées (voulu + clients − cuites restantes). **31/12/2026 : tout est cuit au Local**, clients compris (`GAL_TOUT_LOCAL`,
  `galToutLocal(iso)` ; `galCuitIci(pid, sh, iso)` prend la date). `galGeree` = rien à commander ; `galetteCrue` = se commande. En boutique : cuites qui restent, à cuire, voulu. Le stock du Local retire cartons × pièces à 📦 Envoyer.
  **Page touriers allégée** (Phil : « trop chargé visuellement ») : trois boutons **À faire / Stock cru / Magasins** ; À faire = un tableau « 🔥 À cuire et envoyer » (clients compris dans la colonne de leur boutique, lignes à zéro cachées, détail d'un appui) + « 📦 Cartons de crues à préparer ». Test : spec 106.
- **v20.448 — 🧊 stock de galettes crues du Local** (Phil, 30/12 : « marquer leur stock sur la même page », « il faudrait que ça se décompte directement ? » ; `galettes-stock.js`, `migration-v20.448-stock-galettes-local.sql` **lancée le 30/12/2026**) : sur 👑 Galettes du Local, par galette : stock, ＋ Fabriqué (tapé), 🔥 Cuit au Local
  (un appui = la quantité prévue pour le jour affiché, « autre quantité », ↩️), à fabriquer (stock déduit, jours les plus proches d'abord, 7 jours). **📦 Envoyer retire les crues tout seul** (envoi corrigé = la différence). 📋 Compter recale (case vide = pas compté, écart gardé). Journal `galettes_stock_mvt`, une ligne par geste,
  jamais modifiée : stock = dernier comptage + mouvements d'après. Sous zéro = rouge ; rappel après 3 jours sans comptage. Sans la migration : message, le reste marche. Test : spec 106.

## 🎨 Code couleur commun (v20.425, 19/12/2026)

Phil : « je n'ai pas le même code couleur partout, je souhaite les mêmes » (production, feuille 🧺, Récap du jour, Prod Noël). **Une couleur = un sens,
sur tous les écrans** (variables `--c-*` dans `:root`) : 🧺 **marchés orange** · ⭐ **commandes clients doré** (Spé, Cmd du marché, commandes de Noël) ·
🔪 **à trancher rouge, rien d'autre** · 💼 **pros bleu** · **Veigné violet** (`--c-veigne`) · **Tours vert** · **St-Avertin turquoise** (`--c-sa`, Matin SA et
Aprem SA) · **Le Local jaune** · **gris** (`--c-gris`) = réassorts, pertes, restes, zéros. Appliqué : Prod. (titres, cases ; Amb. et 🔪 = pastilles comme ⭐ / 💼,
un appui = la ligne dans la feuille 🧺, `marcheProdLigne`), 🗓️ Semaine (`PS_SRC_COL`), Tableau marché, feuille 🧺 écran + A4 (`MF_CC`, classes `cc-cmd` /
`cc-tr` / `cc-mk`), 🎄 Prod Noël (colonnes, barres, légende, A4), Récap « Les 3 » (pastilles et bandes de boutique, quantité en brun). **Tout nouvel écran
reprend ce code.** Test : spec 98.

## Veigné fabrique d'après le prévis de St-Avertin (v20.392, 14/12/2026)

Avant : l'écran « À produire » de Veigné ne prenait le prévis St-Av que pour traiteur / gros gâteaux / gâteaux secs (v20.23) ; les petits
gâteaux de St-Av passaient par Cmd Veigné Pât. (Stock Pât.). Phil : « la production pâtisserie voit le prévis de St-Avertin le mardi matin,
c'est eux qui sortent les gâteaux le mardi pour St-Avertin » (St-Av fermée le lundi : pas de commande la veille) + « en période de bûchettes,
les voir à Veigné, elles sont envoyées dans les boutiques au jour le jour ». Règle `veigneFaitPrevisStAv(p, iso)` : + **petits gâteaux livrés par
Veigné le mardi**, + **bûchettes tous les jours** (`estBuchette` : fiches `noel_buchette_*` / nom « Bûchette… » ; s'éteint avec les fiches).
Une commande Cmd Veigné Pât. de St-Av pour le même gâteau ce jour-là (`stAvCmdPatPieces`, × pièces `pbMult`, fiche vendue `pbVenteKey`) est
**retirée** du prévis (repère « 📦 −N ») : le plus grand des deux, jamais la somme. Grille 🗓️ Semaine : même règle. Tours ne saisit pas de prévis
pour les bûchettes (fiche Tours = livrée par Veigné) : ses bûchettes restent dans Cmd Veigné Pât. Test : spec 85.

## 🏠 BackOffice : accueil « À regarder » + 4 familles (v20.391, 14/12/2026, maquette `backoffice-accueil-mockup.html` validée)

Phil : « trop d'onglets », « ne pas savoir ce qui est en retard ». La barre du bas du BackOffice = **🏠 À regarder** (pastille = nombre de tuiles
« À faire ») + 4 familles (`BO_FAMILLES`) : **📊 Pilotage** (Oublis, Pièces, Hygiène, 🎄 Prod Noël), **💼 Pros & clients** (Pros, 💶 Mises en compte,
🤝 Clients, Fêtes), **🥐 Produits & achats** (Produits, Catégories, 📒 Fiches, Valorisation), **⚙️ Réglages** (Équipe, Codes et accès). Les onglets de la
famille s'affichent en haut (`#bo-subnav`), une famille rouvre le dernier onglet ouvert (`lbdd_bo_fam_<famille>`) ; un onglet ajouté au BackOffice
sans famille tombe dans Pilotage — **tout nouvel onglet BackOffice doit être ajouté à une famille**. Les écrans eux-mêmes ne changent pas.
Accueil (`boAccueilCharger`, une lecture par sujet, une erreur n'empêche pas les autres, « Pas pu lire : … ») : **À faire** = 🌡️ hors norme sans
réponse (7 j) + sondes en alerte / muettes, 💾 sauvegarde de la nuit absente, 💶 commandes pros pas mises en compte (30 j, aujourd'hui dès 17h, hors
internes ; la tuile ouvre Mises en compte sur le bon mois), 📝 oublis de saisie d'hier (ventes / fabrication), 🧾 factures à vérifier + bons avec un
manquant (ouvre `fiches.html?onglet=fac`), 🔐 codes pas prêts pour le verrou, 🎄 jours de fête sans objectifs (moins de 3 lignes) ; **Pour plus tard** =
produits vendus sans allergènes (`fiches.html?onglet=pv`), congélo tourier pas compté depuis 30 j ; **Tout va bien** = coches vertes. Test : spec 84.

## 📒 Fiches techniques (v20.374, 12/12/2026, maquette `fiches-techniques-mockup.html`, migration `migration-v20.374-fiches-techniques.sql`)

Objectif long terme de Phil : « l'app comme Otami / ChefsTouch / Kooklin » (achats, factures, marges, fiches, HACCP), par société.
**Étape 1 (en ligne) : matières + recettes de base, SANS prix.** Page à part **`fiches.html`** (BackOffice → 📒 Fiches), réservée aux
comptes **backoffice / master** (même session que l'app ; sinon code demandé). **Option A validée** : les fiches ont leurs propres recettes,
**Fabrication et le bilan bio ne bougent pas**.
- **Matières** = `fab_ingredients` (partagées) + `allergenes text[]` (`null` = pas renseigné, `[]` = vérifié sans), `rendement_pct`, `fiches_seul`
  (créée depuis les fiches → **Fabrication ne l'affiche pas**, filtre au chargement). Les 14 allergènes INCO ; suggestions 💡 d'après le nom
  (`matSuggest`, à vérifier). Nom / catégorie / unité d'une matière de Fabrication ne se changent que dans Fabrication.
- **Recettes** `ft_recettes` / `ft_lignes` (id text) : référence = `site null` ; **version d'une boutique** = copie avec `site` + `parent_id`
  (✏️ Adapter pour X / ↩️ Revenir à la référence / ⬆️ Cette version devient la référence). « Je regarde : » = la recette que la boutique utilise
  (`effective`). Une ligne = matière **ou** sous-recette ; allergènes calculés en remontant les sous-recettes (`recAllergenes`) ; « Pour faire N » recalcule.
  Les **51 recettes actives de Fabrication copiées** comme références (`fab_<id>`, `fab_recette_id`) ; badge **« ≠ Fabrication »** si la recette
  d'atelier et la fiche divergent (`ecartFab`).
- **Import / export Excel** : feuilles Matières (Nom · Catégorie · Unité · Rendement % · Allergènes) et Recettes (une ligne par ingrédient,
  colonne Boutique vide = référence) ; **aperçu avant écriture** (`impAnalyse`), même nom = recette remplacée ; modèle à télécharger.
- **Sociétés** `ft_sites` (**confirmé par Phil le 12/12**) : société 1 = Veigné, Le Local, St-Avertin, marchés, livreur ; société 2 = Tours Grand Marché.
  **Tours Scellerie** (4ᵉ boutique, mars 2027, aujourd'hui fiche pro `la_boulangerie_de_la_scellerie`) sera ajoutée = **société 3** (Phil, 12/12) : ligne `ft_sites` ('scellerie', 'societe_3') à créer avec la boutique. **Droits** : tables `ft_*` fermées à la clé publique ; lecture comptes connectés ; écriture backoffice / master.
- **Étape 3 — v20.375 (12/12, `migration-v20.375-produits-composition.sql`)** : Phil : « Composition », « Ingrédients + allergènes », affiche A4 « Oui »,
  « Les boutiques ». **Fiches → 🥐 Produits vendus** : un produit de l'app (`products`, usage ventes/both, vendu si `supply_by_boutique[site]` ≠ none) =
  `ft_compositions` (recette **ou** matière + **grammes par pièce**) + `ft_produits` (nom d'étiquette, poids net, jours avant « à consommer avant »,
  conservation) ; aperçu de l'étiquette et alertes. **Calcul commun `fiches-calcul.js` (objet `FTC`)**, chargé par fiches.html ET l'app :
  on descend dans les recettes au prorata des poids (unités kg / g / L / cl ; pièce = poids inconnu) → ingrédients **du plus lourd au plus léger**,
  allergènes en gras, l'allergène ajouté entre parenthèses si le nom ne le nomme pas (« Praliné (fruits à coque) ») ; **la boutique utilise SA version**
  d'une recette. **App : Spéciales → « 🏷️ Étiquettes produits · affiche allergènes »** (`openEtiqProduits`, cache 10 min) : produit, date de fabrication,
  nombre → `printLabels` (USB Brother / fenêtre, style `TICKET_PRINT_CSS_FT`) ; **impression bloquée si une matière n'a pas ses allergènes** ;
  **📄 Affiche A4** produits vendus par la boutique × 14 allergènes (`FTC.afficheHtml`, « * » = fiche incomplète). Lecture des fiches = tablette connectée.
  Test : spec 72.
- **Étape 4 (partie clients) — v20.376 (12/12, `migration-v20.376-fournisseur-clients.sql`)** : BackOffice → **🤝 Clients** = relevé mensuel de ce que
  la société 1 (Local, Veigné) livre à **Tours Grand Marché** (Phil : les 3 flux, relevé + export, prix à la main, au mois). Flux : réassorts de Tours dont la
  fiche dit `local` / `veigne` pour Tours, **quantité livrée cochée** (`livre_at`, `qty_livree`, × pièces `pbMult`, rattachés à la fiche vendue `pbVenteKey`),
  envoyés non cochés = signalés, **pas comptés** ; spéciales de Tours (non annulées) dont la ligne se fait au Local / à Veigné (`getItemProductionShop`).
  Prix : **✋ prix « entre nous » à la main** (`ic_prix`, TTC remise comprise, pas de remise en plus) > **🧾 prix de la commande** > prix de vente de la fiche
  (à la pièce) ; sinon ligne orange « sans prix » avec case. `ic_familles` : **remise % et TVA % par famille** (catégorie ; `speciales_sans_fiche`), « Même remise
  partout » avec aperçu avant / après. Affichage TTC / HT (`ic_clients.base`). Lignes ajoutées à la main (sur la tablette jusqu'à la validation).
  **✓ Valider le relevé** = lignes + totaux figés dans `ic_releves` (un par client × mois ; un changement de remise ne le touche plus) ; ↩️ Rouvrir.
  📄 Relevé A4 (« ce document n'est pas une facture », TVA par taux) et ⬇️ Excel. **Pas de numéro de facture** (à reporter dans l'outil de facturation,
  choix Kolecto / Henrri avec la comptable). Tables `ic_*` : lecture ET écriture backoffice / master seulement. Fonctions `icLoad`, `icCompute`, `icTotaux`,
  `renderIc`, `icValider`, `icPrintA4`, `icExcel`. Test : spec 73. Reste de l'étape 4 : factures fournisseurs (prix d'achat) **après le verrou**.
- **Étape 2 — v20.377 (13/12, `migration-v20.377-prix-achat-marges.sql`)** : Phil : prix **par société**, « Import Excel + saisie », coût =
  **matière seule** (frais / main d'œuvre « peut-être dans quelques mois »), Tours = **prix du relevé 🤝**. (Avancée avant le verrou : tables fermées
  à la clé publique comme `ic_*` ; Phil passe d'abord ses codes BackOffice / maître à 6 chiffres.) **Fiches → 💶 Prix d'achat** : une colonne par
  société, prix HT « comme sur la facture » (prix + quantité + unité kg / g / L / cl / pièce, poids d'une pièce), fournisseur, date d'effet ;
  `ft_prix_achat` = **une ligne par prix, jamais écrasée** (prix en cours = date la plus récente, historique + 🗑) ; écart > 15 % signalé ;
  **eau = 0, levain sans prix = sa farine ÷ (1 + eau), rendement % compté** (`FTC.coutMatieres`). Import Excel (feuille « Prix » ou la 1re :
  Matière · Société · Prix HT · Quantité · Unité · Poids pièce · Fournisseur · Date, ou « Prix au kg » ; nom ou **code fournisseur** ; aperçu
  avant / après, prix identiques ignorés, noms inconnus listés) ; « ⬇️ Fichier des prix (à remplir) ». **Fiches → 📊 Marges** (boutique de « Je
  regarde ») : prix de vente TTC de la fiche (au kg / 100 g × poids net ou poids de la composition) → HT avec **`ft_tva`** (TVA par famille, défaut
  5,5 %), coût matière d'une pièce (`FTC.produitCout`, version de la boutique), marge €, coût % (vert ≤ 30, orange ≤ 40, rouge) ; produit livré par une
  **autre société** (supply `local` / `veigne` d'une société différente) = prix « entre nous » `ic_prix`, sinon prix de vente − remise `ic_familles`,
  en HT ; états à compléter / sans composition / sans prix de vente ; détail d'un appui ; Excel. Coût aussi dans la fiche recette (`#edCout`) et dans
  la composition d'un produit. Test : spec 74.
- **v20.378 (13/12, Phil : « A puis B », pas de SQL)** : (A) **Fiches → 🥐 Produits vendus → 📥 Importer (Excel) / ⬇️ Fichier des compositions**
  (feuille « Compositions » : Code · Produit · Composant · Grammes · Nom étiquette · Poids net (g) · DLC (jours) · Conservation ; une ligne par
  composant d'UNE pièce, composant = nom d'une recette de référence ou d'une matière, feuille « Noms » pour les recopier) : produit trouvé par code
  ou nom, **même produit = composition remplacée**, composant vide = produit pas touché, une erreur sur une ligne = ce produit n'est pas touché
  (étiquette comprise si seule), aperçu avant d'écrire (`coAnalyse`, `coAppliquer`). (B) **BackOffice → Codes : « 🔐 Prêt pour le verrou ? »**
  (`verrouPretHtml`) : BackOffice, maître, Local, Veigné, Tours, St-Av, Livreur, Marchés doivent être à 6 chiffres solides (`codeTropFaible`),
  chefs pâtissier / tourier facultatifs ; tout vert = Phil prévient Claude pour poser `migration-v20.289b-verrou.sql`. Phil change les codes
  **en passant dans chaque boutique** (pas de SMS) ; chaque tablette retape le code une fois. Test : spec 75.
- **🧾 Factures lues par l'IA — étape 1, v20.379 (13/12, `migration-v20.379-factures-ia.sql` + fonction serveur `lire-facture`)** : Phil : « mes bons
  de livraison et factures doivent être lus par un OCR », plan **B par étapes** : (1) factures déposées par Phil, (2) bons de livraison photographiés
  en boutique, tous fournisseurs, (3) bon ↔ facture : écarts + **mail d'avoir pré-rempli** (sa boîte). Commandes passées par téléphone / site : pas de
  bon de commande à comparer. **Fiches → 🧾 Factures** : 📷 Déposer (photos ou PDF, plusieurs à la fois) → fichier dans le stockage privé `achats`
  (`<société>/<mois>/…`) → fonction **`lire-facture`** (Edge Function à part de `rapid-worker`, SDK Anthropic, **claude-opus-5-5**, sortie JSON imposée
  par schéma, `fallbacks: "default"`, session BackOffice / maître vérifiée sinon 403, rien écrit en base) → facture **« à vérifier »** (`ach_documents`
  + `ach_lignes`). Écran de vérification : fournisseur (reconnu par son nom ou un autre nom déjà vu, sinon « ➕ Nouveau »), société, n°, date (= date des
  nouveaux prix), totaux ; par ligne : matière, **contenance** (ce que contient UNE unité facturée : sac de 25 kg → 25 kg), prix au kg calculé et écart
  avec le prix en cours ; « ignorer » pour le port / les consignes ; alerte si les lignes ne font pas le total HT, si le n° existe déjà chez ce fournisseur.
  **✓ Valider** = une ligne `ft_prix_achat` par matière dont le prix change (date de la facture, `saisi_par` « backoffice · facture N »), **écart > 15 %
  à confirmer**, et l'app **retient** chez ce fournisseur réf / libellé → matière + contenance ou « à ignorer » (`ach_articles`, clé `ref:` ou `lib:`) :
  la facture suivante arrive déjà rapprochée (🧠), ce qui a été appris passe avant la lecture de l'IA. Lecture impossible = facture gardée, à saisir à la
  main. Registre du mois (◀ ▶) par société et fournisseur, totaux HT / TTC. Tables `ach_*` et stockage `achats` : **BackOffice / maître seulement**
  (les bons des boutiques, étape 2, ouvriront l'écriture aux comptes boutiques). Fonctions `facLoad`, `renderFac`, `facLireUn`, `renderFacEd`,
  `facPrixLigne`, `facValider`. Test : spec 76. **À régler sur les vraies factures** de Phil (Metro, meunier, crèmerie) : le texte de lecture.
- **📧 Factures reçues par mail — v20.380 (13/12, `migration-v20.380-factures-mail.sql`)** : Phil : « que mon application aille chercher les factures
  dans mon adresse email pour que ce ne soit pas une charge de travail pour moi » (boîte **Gmail**, PAS celle reliée à Claude ; factures reconnues **par
  l'expéditeur** ; **validée seule si tout va bien** ; Fuseau et meuniers en PDF). Approche A = **programme Google Apps Script installé par Phil dans cette
  boîte** (généré par Fiches → 🧾 Factures → **📧 Factures par mail** → « 📋 Copier le programme », contient l'adresse de la fonction + le mot de passe
  `ach_config.mail_secret` créé au hasard par la migration ; `lbddInstaller` = minuteur toutes les heures). Chaque heure : relève une fois par jour les
  expéditeurs de PDF (90 j) → `ach_expediteurs` (Phil relie à un fournisseur, en crée un, ou « pas un fournisseur ») ; envoie chaque PDF des adresses
  reliées (`ach_fournisseurs.emails`, 30 j) à **`lire-facture`** avec l'en-tête `x-lbdd-secret` (un appel par pièce jointe, `message_id` = id Gmail + `#n`,
  `ach_mails` = jamais reçu deux fois), étiquette Gmail « Facture lue ». Côté serveur (clé service, lecture en arrière-plan `EdgeRuntime.waitUntil`) :
  rangée dans `achats/<société du fournisseur (societe_defaut)>/<mois>/mail_…`, lue, ce qui est appris appliqué ; pas une facture / n° déjà enregistré
  = mail ignoré ; **validée seule** (`auto_valide`, `valide_par` « auto », prix `ft_prix_achat` « mail · facture N ») si : n°, date et total lus, lignes
  = total HT (±0,05), **chaque ligne déjà apprise** chez ce fournisseur, rien de mal lu, pas d'avoir, **aucun écart > 15 %** ; sinon « à vérifier » avec
  les raisons (`ach_documents.motifs`, bandeau dans la facture). Valider à la main efface les raisons ; une ligne laissée « pas une matière suivie »
  s'apprend aussi. Fonctions `mailLoad`, `mailProgramme`, `renderMail`, `mailRelier`, `mailIgnorer`, `mailSociete` ; serveur `modeMail`, `recevoir`,
  `traiter`. Limites : factures téléchargées sur les sites des fournisseurs = toujours à déposer (leur demander l'envoi par mail). Test : spec 77.
- **📸 Bons de livraison en boutique + avoirs — v20.381 (13/12, `migration-v20.381-bons-livraison-avoirs.sql`)** : étapes 2 et 3 du plan B.
  Choix de Phil : **photo + pointage**, bouton en haut de l'écran de chaque boutique, bons bio réutilisés, manquants chez Phil dans 🧾 Factures.
  **App** : bouton **« 📸 Bon »** dans l'en-tête (Le Local, Veigné, Tours, St-Avertin ; `blMajBouton`, `BL_SITES`), sans code : fournisseur (liste
  `ach_fournisseurs`, sinon reconnu par le nom lu) → photo(s) / PDF → `achats/bons/<boutique>/<mois>/bl_…` → `lire-facture` avec `{ bon: true }`
  (comptes boutiques acceptés pour un bon seulement, catalogue des matières non envoyé) → `ach_documents` type `bon_livraison` (`site`, `societe`
  d'après `ft_sites`, statut `a_pointer`) + `ach_lignes` (`etat` ok, `qte_recue` = livré) → pointage : **« ✓ Tout est bon »** en un appui, ou par ligne
  ✓ / Manquant / Abîmé + « reçu en bon état » ; bon illisible = « Il manque quelque chose » avec note obligatoire ; prénom (`peopleOf`) ; statut `pointe`,
  `avoir_note = 'manquant'` s'il y a un problème. **Aucun prix à l'écran.** Liste des bons des 14 derniers jours (rouvrir, pointer plus tard).
  Fonctions `openBonLivraison`, `blEnvoyer`, `blPointage`, `blSetL`, `blSetQ`, `blValider`. **Droits** : une boutique lit / crée / pointe SES bons
  (règles par action, pas de suppression), jamais les factures ; lit la liste des fournisseurs ; photos sous `bons/<son compte>/`.
  **Fiches → 🧾 Factures** : une facture retrouve ses bons par les numéros imprimés dessus (`lecture.bons_livraison`, espaces ignorés, `facBonsDe`) :
  bons des boutiques **et bons de farine bio de Fabrication** (`fab_livraisons.numero_bon`, information seulement) ; bloc « 📸 Bons de livraison »
  (pointé tout bon / manquants / pas encore pointé / pas photographié, « voir » = photo + lignes, `facBonVoir`) ; tableau **à créditer** (facturé − reçu ×
  PU de la ligne de facture, `facManquants`) ; **« ✉️ Demander un avoir »** = `mailto:` à l'adresse du fournisseur (`email`, sinon 1re de `emails`),
  objet + texte pré-remplis signés Philippe (`facAvoirTexte`), puis `avoir_demande_le` (« ✉️ avoir demandé le … », Redemander). Registre : « ✉️ Avoirs à
  demander », « 📸 Bons avec un manquant, facture pas encore arrivée », badges. **Facture par mail** : un bon rattaché avec un manquant / abîmé =
  jamais validée seule (motif « avoir à demander »). Test : spec 78.
- **v20.390 — allergènes déclarés (14/12, `migration-v20.390-allergenes-produits.sql`, lancée par Phil)** : `ft_produits.allergenes` (`null` = pas
  renseigné, `[]` = vérifié sans) + `allergenes_source` (`catalogue` / `backoffice`). **145 fiches remplies depuis le catalogue Excel OneDrive** (cases
  grisées des feuilles Pains / Viennoiseries / Pâtisseries / Traiteur / bûches de Noël). Affiche A4 des boutiques = composition complète, sinon allergènes
  déclarés (`FTC.allergenesProduit`) ; l'étiquette produit exige toujours la composition. Fiches → 🥐 Produits vendus : chips, filtre « Sans allergènes »,
  bloc « Allergènes déclarés » sur la fiche, écart composition ≠ déclaré en rouge (`FTC.ecartDeclare`). **Tranché par Phil le 14/12** : Forêt Noire sans gluten,
  Rouge Plaisir et Croque d'amour ni gluten ni lait, bûches Fraîcheur **sans gluten** (le catalogue Excel se trompe), quiches = gluten, lait, œufs (+ poisson
  pour saumon-épinard) → 157 fiches. Restent vides : les produits absents du catalogue (à compléter sur leur fiche). Test : spec 83.
- **v20.393 — page « Allergènes » d'Élodie (14/12, `migration-v20.393-allergenes-elodie.sql`, lancée par Phil le 14/12)** : Élodie (communication,
  site, réseaux) garde Canva + son Excel, mais coche les allergènes dans l'app : **`allergenes.html`** (téléphone), son code = ligne
  **`allergenes`** de `boutique_codes` (BackOffice → Codes et accès, « 🥜 Page Allergènes (Élodie) », lien 📋 Copier). **Pas de compte de connexion**
  pour cette ligne (le déclencheur `lbdd_boutique_codes_sync` la saute) : son code n'ouvre que deux fonctions `allergenes_page_liste` /
  `allergenes_page_enregistrer` (SECURITY DEFINER, ouvertes à la clé publique même après le verrou, comme `pro_page_*`) ; liste = produits actifs
  usage ventes / both ; écrit `ft_produits.allergenes` (source `page_allergenes`, « par Élodie » dans Fiches) et `ft_allergenes_journal` (avant / après).
  0,5 s sur un mauvais code, blocage 15 min après 20 essais faux (`allergenes_page_echecs`). Code retenu sur son téléphone (`lbdd_allergenes_code`),
  redemandé s'il change. Test : spec 86.
- **Fiches traiteur de Tours (14/12/2026, données seulement, d'après les 5 fiches recettes de Tours envoyées par Phil)** : (A) allergènes déclarés
  corrigés sur 6 produits (Thon crudités sans lait + poissons / moutarde, Grec, Norvégien + mollusques, Rosette + sulfites, Wrap mexicain + moutarde,
  Plateau minis ; sauvegarde `data-backups/2026-12-14-allergenes-traiteur-avant.json`, journal `ft_allergenes_journal`). (B) **66 matières** `ft_*`
  (catégorie traiteur, `fiches_seul`), **9 sauces / préparations** + **16 sandwichs et salades** en recettes de référence `trt_*` (famille traiteur),
  **16 compositions** `cmp_<product_id>` (une pièce = la recette). Pain sandwich = **160 g cuit** (Phil : 200-220 g cru, 150-170 g cuit), pains = recettes
  de Fabrication (Tradition graines, Baguette épeautre, Sandwichs, Ciabatta, Pain burger, burger encre de seiche, Focaccia ; L'Italien = 1 cadre pour
  12). Quantités absentes des fiches laissées vides (jamais inventées) ; **produits achetés composés à allergènes vides** (mayonnaise, pesto, jambons,
  rosette, coppa, croûtons, wrap, pain bagnat, tomates confites…) → tant qu'ils ne sont pas cochés, l'affiche garde les allergènes déclarés.
  Retour arrière : supprimer `ft_compositions` `cmp_*`, `ft_lignes` / `ft_recettes` `trt_*` et les 66 matières `ft_*` créées ce jour-là.
- **« Mexicain » fusionné dans « Wrap mexicain » (14/12/2026, Phil : « c'est le même », données seulement)** : `mexicain_1wq2sw` était la fiche de
  **Tours** (sur place, 5,50 €) ; « Wrap mexicain » (`wrap_mexicain_wzj1t4`, 6,50 €) est maintenant aussi **Tours = sur place**. Ventes (64 jours) et
  prévis (46) de Tours + 2 lignes de spéciales passées sur le Wrap ; fiche Mexicain **désactivée** ; ses 9 lignes de ventes restantes (Veigné / St-Av,
  vides, en double du Wrap) restent dessus. Sauvegarde `data-backups/2026-12-14-mexicain-fusion-avant.json`.
- **Factures fournisseurs et marges des pains (16/12/2026, données seulement)** : 132 factures saisies et validées (Fuseau, Délices & Créations,
  Metro, GAEC Mimosas, Les Renouées, **Minoterie Girardeau** `four_suire` 44, **Minoterie Bellot** `four_bellot` (Belle Jaune 67 €/q, prix inchangé
  depuis 2024), **D.A.R. S.R.L.** `four_dar` (fruits secs, Italie, sans TVA)). Girardeau : client 03633 = Tours (société 2), 00764 = Veigné,
  « livré à ESVRES » = Local. Rattachements de Phil : Émilie T65 = Tradition conventionnelle, Pain Maison T65 = Belle Jaune, gruau = T45 Fine 45,
  améliorant = Top Fournil, farine de maïs = maïs topping, beurre fondu / noisette = beurre doux. **Pâtes de base = sous-recettes** dans les fiches
  (Pâte de Tradition et pâte fermentée → Tradition, Pâte à viennoise → La Viennoise, Pâte Essentiel/Idéal → Essentiel/Idéal, Empois de maïs).
  **Pains : composition = poids de pâte crue d'une pièce** (bac ÷ 20, burgers ÷ 30 ; Tradition 340 g, ficelle = demi-tradition 170 g, tourte 500 g / 1 kg…),
  ids `cmp_<product_id>` : 22 pains, 6 à 21 % de coût matière. **v20.415 — Tours = prix de Veigné** (Phil, 16/12) : dans le calcul du coût (`FTC.coutMatieres`), une matière
  sans prix dans la société 2 prend le prix en cours de la société 1 ; un prix propre à Tours passe avant. L'écran 💶 Prix d'achat montre toujours « à saisir » par société. **v20.408 — seuils de Phil** : coût matière **vert ≤ 25 %, orange ≤ 40 %, rouge au-delà = pas rentable**
  (`MG_VERT`, `MG_ORANGE`, `mgCoulPct`, filtre « 🔴 Pas rentables » dans 📊 Marges ; `fpCoul` de la fiche produit, prix conseillé visé à 25 %).
  Brioche Feuilletée Garnie séparée en **Framboise** (`vv_bfg`, ancienne fiche, historique gardé) et **Praliné** (`vv_bfg_pra`, LBDD-0361, 4,20 € gardé par Phil : 50 %). En attente : burger rouge (cochenille), encre du burger noir, olives Kalamata / herbes
  (Metro), citrouille, recette du mélange fruité, allergènes du maïs topping, poids de vente des pains au kg.
- **Étapes suivantes** : (2bis) frais / main d'œuvre par famille (coefficient, plus tard) ; (4) factures, fournisseur & clients (remise % par famille sur le TTC, facture électronique Kolecto / Henrri à confirmer avec la comptable).
- Test : spec 71.

## 🗂 Fiche produit unique (v20.406, 16/12/2026, maquette `fiche-produit-mockup.html`, migration `migration-v20.406-fiche-produit-unique.sql` **lancée par Phil le 16/12/2026**)

Phil : « quand on crée un produit, va chercher les allergènes de la recette, le prix, où on le vend, où c'est produit et envoyé, le prix de revient,
la marge, et mets tout à jour en une seule fois » + compatible avec n'importe quelle caisse (Menlog veut 1 000 € pour son API : export fichier).
Code : **`fiche-produit.js`** (chargé par `fiches.html`), ouvert depuis BackOffice → Produits (« 🗂 Fiche », « + Ajouter un produit (fiche complète) » ;
l'ancien formulaire reste en « Formulaire rapide ») et Fiches → 🥐 Produits (`fiches.html?onglet=pv&pid=…` / `&nouveau=1`).
- **Une fiche, « ✓ Enregistrer partout »** (`fpEnregistrer`) : `products` + `ft_compositions` + `ft_produits` (+ matière et prix d'achat pour un produit acheté).
  Blocs : 1 Produit (type **🥖 Fabriqué par nous / 🛒 Acheté** — jamais « fait maison » sur les références, Phil —, nom, catégorie dont Gâteaux secs, Boissons,
  Épicerie / revente, **Actif**, saison : toute l'année / **certains mois** (se réveille chaque année le 1er) / **dates éphémères**) · 2 Recette (composants d'une
  pièce en grammes ou en pièces, ⇄ = **tuiles** pour changer une couche : pâte sucrée / sablé breton / fond acheté 🛒, allergènes et coût calculés, procédé,
  étiquette, allergènes déclarés) ou Achat (fournisseur, prix du colis → prix d'une pièce, allergènes) · 3 Où (vendu par boutique, qui le fait, marchés,
  usage, prix de cession pros) · 4 Prix (TTC, TVA, marge par boutique, Tours = prix du relevé 🤝, prix conseillé pour une cible %) · 5 Caisse · 6 **Ses ventes**.
- **Produit acheté** = matière `fiches_seul` + prix en pièces (`ft_prix_achat`) ; composition `ft_compositions.pieces = 1` ; une facture qui change le prix change la marge.
- **Saisons** : `products.saison` + `lbdd_saisons_du_jour()` (pg_cron `lbdd-saisons-ete` / `-hiver`) n'agit que les jours de bascule : un produit allumé / éteint à la main reste.
- **Recettes** : **déclinaisons** (`ft_recettes.declinaison_de` : Ciabatta olives = 1re ligne la pâte Ciabatta en kg, sa farine pas comptée deux fois, garnitures
  en **% de la pâte** `ft_lignes.pct_base`, qui suivent le poids de pâte ; rangées « ↳ » sous la base) ; « ou N pièces de X g » (2 % de pertes) ; **🖨 Fiche recette A4**
  (cases ☐, sous-recettes détaillées, procédé, allergènes, Fait par / Lot) depuis la recette ou depuis la fiche produit (« quantités à produire » pour N pièces).
- **Ses ventes** : jour / semaine / mois / année, comparé à la période d'avant, rang dans la catégorie, barres, par boutique, **camemberts** (ventes par catégorie,
  sa part dans sa catégorie, couleurs par catégorie). Calcul = BackOffice → Pièces (journées validées, Matin vide → prévis), fonctions `lbdd_ventes_produit` /
  `lbdd_ventes_periode`. Marchés, spéciales et pros pas encore comptés.
- **Caisse** : `code_caisse` **LBDD-0001…** fixe, jamais réutilisé (donné par la base à la création), `nom_ticket` (20 lettres), `famille_caisse`, `ean`, `tva_pct`.
  **🧾 Export caisse** (Fiches → Produits) par boutique, CSV (;, UTF-8) ou Excel : code, libellé ticket, libellé, famille, prix TTC, TVA, HT, unité, EAN, actif ;
  « seulement ce qui a changé depuis le dernier export » (mémoire sur l'ordinateur). API plus tard avec la future caisse.
- **📥 Importer des produits / ⬇️ Fichier des produits** : un seul format aller-retour (feuille « Produits »), colonnes reconnues par leur titre, case vide = pas touché,
  code inconnu / catégorie inconnue = ligne refusée, **aperçu avant / après** (`pxAnalyse`, `pxAppliquer`).
- **Accès** : BackOffice / maître = tout ; code **`communication`** (community manager) = Matières, Recettes, Produits, Prix d'achat, Marges ; code **`recettes`**
  + chefs pâtissier / tourier = Matières, Recettes, Produits **sans aucun prix** (`ftPrix()`, classe `sans-prix`), pas de produit acheté. Codes réglés dans
  BackOffice → Codes et accès, **uniques** (`CODES_FICHES`), lisibles seulement depuis le BackOffice. Tests : spec 90 (+ 72, 83 adaptées).

## ⚖️ Comparatif des prix + 🛒 Commande fournisseurs (v20.407, 16/12/2026, maquettes `comparatif-prix-mockup.html` et `commande-fournisseurs-mockup.html`, migration `migration-v20.407-comparatif-commandes.sql` **lancée par Phil le 16/12/2026**)

Phil : « comparatif de prix entre mes fournisseurs avec code couleur, hausse / baisse, prix bloqués » (choix : tableau + courbes) puis « une liste de
pointage : en face du produit, en vert le fournisseur chez qui commander » + « donner accès au responsable au niveau des tarifs » (choix B : liste
habituelle par site). Code : **`achats.js`** (chargé par `fiches.html`), onglets **⚖️ Comparatif** et **🛒 Commande**.
- **Comparatif** (par société) : une ligne par matière, une colonne par fournisseur (dernier prix de ce fournisseur, `ft_prix_achat.fournisseur`,
  ramené au kg / L / pièce par `FTC.prixUnitaire`) ; **vert = le moins cher, rouge = le plus cher**, ▲ / ▼ = par rapport au prix d'avant **du même
  fournisseur**, « meilleur prix sur 12 mois », **🔒 prix bloqué** = `ft_prix_achat.bloque_jusquau` (noté au 🔒 du détail, BackOffice ; orange à moins
  d'un mois). Cartes « à regarder », indice du panier (pondéré par les listes habituelles), fiche par fournisseur, filtres, **courbe en marches** sur
  6 / 12 mois / 2 ans (un prix vaut jusqu'au suivant, prix garanti en pointillés « à venir »), « Ce qu'il faut retenir ». Économie = (prix du dernier
  fournisseur − moins cher) × liste habituelle des sites × 4,33. Couleurs fournisseurs fixes (bleu, or, violet, sarcelle ; vert / rouge réservés).
- **Commande** (par site) : `ach_listes` = liste habituelle (site × matière, quantité en kg / L / pièces, fournisseur d'habitude si ce n'est pas le
  moins cher) ; à l'ouverture, quantités converties **en colis du fournisseur** (contenu = la quantité du prix), le moins cher proposé en vert ; choisir
  un autre = ligne orange « +X € · Pourquoi ? » (raison obligatoire pour « ✓ Commandé ») ; récap par fournisseur : total HT, **franco**
  (`ach_fournisseurs.franco`, « il manque X € »), livraison, façon de commander (`canal` : 📧 mail pré-rempli, 💬 WhatsApp, 📋 copier) ; **✓ Commandé**
  = `ach_commandes` (lignes, total, raison, prénom gardé sur l'appareil) et la ligne sort du brouillon ; brouillon par tablette (`lbdd_cde_<site>`) ;
  « 💾 Ces quantités deviennent l'habitude », « + Ajouter une matière », ⚙️ Fournisseurs (BackOffice : franco, canal, livraison, mail, téléphone).
- **Responsable achats** : codes `achats_local` / `achats_veigne` / `achats_tours` / `achats_saint-avertin` (BackOffice → Codes et accès, uniques,
  lisibles seulement depuis le BackOffice) → fiches.html avec **Comparatif + Commande de son site seulement**, prix d'achat visibles, **jamais les marges,
  ni les prix entre sociétés, ni la saisie des prix**. Comptes `achats-<site>@lbdd.app` (règles `'achats-' || site`).
- **Correction** : les comptes des chefs s'appellent `veigne-pat-chef` / `local-tour-chef` (le « _ » devient « - ») : la v20.406 les cherchait avec « _ »,
  ils ne pouvaient pas entrer dans les fiches ni écrire (règles `ft_ecriture` corrigées par la migration v20.407).
- Sans la migration : Comparatif sans 🔒, Commande affiche « SQL pas lancé ». Peu de prix en base au 16/12 (6 prix, 1 fournisseur) : le comparatif se
  remplit avec les factures (🧾, 📧) et l'import Excel des prix (💶). Test : spec 91.

## 🧼 Hygiène (HACCP) — remplace Octopus (v20.382, 13/12/2026, maquette `hygiene-mockup.html`, migration `migration-v20.382-hygiene.sql`)

Comparatif Otami / Kooklin / ChefsTouch (13/12) : le vrai manque de l'app = l'hygiène. Phil : « Remplacer Octopus » (logiciel HACCP
utilisé aujourd'hui). Plan en 3 étapes : (1) onglet Hygiène, (2) contrôle à réception dans 📸 Bon (lot / DLC / température), (3) sondes
connectées (Phil va en acheter, modèle à donner). **Garder Octopus en marche** pendant le rodage et **exporter son historique** avant de résilier.
- **Étape 1 (v20.382)** : module à part **`hygiene.js`** (chargé par l'app, `hygiene.js?v=…`). Onglet **« 🧼 Hygiène »** au Local, à Veigné, Tours,
  St-Avertin (fin de la barre), **pastille** = à noter + à cocher + à jeter (`hyBadgeCount`, chargé en arrière-plan à l'entrée, `hyBadgeMaj`).
  Prénom choisi une fois en haut (`peopleOf`, mémorisé `rememberPerson`), obligatoire pour toute saisie.
  - **Températures** : chaque appareil noté **matin (avant 14h, `HY_SOIR`) et soir** au pavé (signe moins tout seul pour un congélateur) ;
    **hors norme** (`t_min` / `t_max`) = fenêtre « Qu'avez-vous fait ? » (choix + détail) → `action` ; bandeau rouge tant qu'il n'y a pas de réponse.
  - **Nettoyage** : tâches `jour` / `semaine` (jour prévu, 0 = lundi) / `mois` ; un appui = fait (`hy_faits`, clé de période `2026-12-14`,
    `S:<lundi>`, `M:2026-12`), un 2e = annulé (dans la journée seulement, règle en base) ; « En retard : c'était lundi ».
  - **Étiquettes « entamé »** : produit ouvert → étiquette Brother (`printLabels`, classes `.lb`) « ouvert le… / à utiliser jusqu'au… » (+ N jours
    de la fiche) → `hy_ouverts` ; liste jusqu'à **Fini / 🗑 Jeté** (dernier jour / dépassé en rouge) ; 🖨 réimprimer.
  - **BackOffice → 🧼 Hygiène** : **Registre** semaine × 4 sites (% de ce qui devait être fait : 2 relevés par appareil + tâches à leur échéance,
    `hyBilanJour` ; rien avant la création de l'appareil / la tâche), détail d'une journée, hors normes, produits jetés, **feuille A4 paysage**
    (`hyAdminRegistreHtml`, une page par site : températures, nettoyage, entamés). **Réglages** par site : appareils (min / max), tâches, produits
    (tous sites ou un seul) ; « Retirer » = `actif false` (le registre garde l'historique) ; **modèle de départ** (`HY_MODELE`, 3 appareils,
    8 tâches, 8 produits) à corriger d'après Octopus.
  - **Droits** (`hy_*`) : rien pour la clé publique ; une boutique lit les réglages de SON site et tient SON journal ; BackOffice / maître : tout.
  - Test : spec 79.
  - **Réglages de Tours repris d'Octopus (13/12, données)** : 5 appareils, 42 produits « entamé », nettoyage **une coche par zone**
    (Phil : « ça fait pas mal de choses à remplir, simplifie ») : 19 tâches (8 jour, 6 semaine, 5 mois), le nom = la zone Octopus, la
    consigne = la liste des choses à faire (« (après usage) » pour ce qu'Octopus mettait après usage). Ids `oct_tours_*`.
  - **v20.383** : la pastille de l'onglet ne compte plus que les **températures à noter / sans réponse + produits à jeter** (le nettoyage
    garde sa pastille dans l'onglet). Règle : un site = une coche par zone et par fréquence, pas une coche par geste.
  - **v20.404 — étiquettes par famille et par état (16/12/2026, `migration-v20.404-hygiene-familles-etats.sql`, **lancée par Phil le 16/12/2026**)** : Phil : « classe ça par famille »,
    « sur tous les produits tu as écrit ouvert le, alors que les éclairs et la pâtisserie c'est fabriqué ; d'autres c'est décongelé le, congelé le, mis sous vide le »
    (comparé à ePackPro / Komia / Traqfood), approche B + « jours et date modifiables avec un appui long ». `hy_produits.famille` (crèmerie, fromages, traiteur,
    pâtisserie, viennoiserie et congelés, pâtes et préparations, condiments, autres : `HY_FAMILLES`) + `etats` jsonb `[{action, duree, unite j|h}]`
    (`HY_ETATS` : fabriqué / ouvert / décongelé / congelé / mis sous vide ; vide = « ouvert » + `jours`) ; `hy_ouverts.action` + `limite_at` (durée en heures).
    Onglet « Étiquettes » rangé par famille ; plusieurs états = boutons au moment d'imprimer ; étiquette « Décongelé le … », « À utiliser jusqu'au JEUDI 23/07 »
    (jour en toutes lettres, + heure si durée en heures). **Appui long (0,55 s)** sur un produit ou une étiquette en cours (ou ✏️) = date / heure de l'action, durée,
    date limite modifiables pour CETTE étiquette (`hySel`, `hyRenderSel`, `hySelSet`, `hyModifierOuvert`, `hyEnregistrerModif`). Réglages BackOffice : famille + états
    par produit (`hyAdminEtat`, `jours` = premier état). Pré-remplissage : 121 produits, chacun garde SA durée, seul le mot change (pâtisserie Veigné = fabriqué,
    viennoiserie / pains / nougats Veigné à 30-90 j = congelé, « Viennoiseries décongelées » = décongelé, pâtes / crèmes / dorure = fabriqué, traiteur cuit = fabriqué,
    crèmerie / fromages / charcuterie / condiments = ouvert) ; les états en plus (ex. Éclair décongelé) sont à ajouter par Phil. Sans la migration : étiquette notée
    sans état ni heure (toast). Test : spec 89 (+ spec 79).
  - **v20.405 — métiers Pâtissier / Tourier + produits éphémères (16/12/2026, `migration-v20.405-hygiene-metiers-ephemeres.sql`, **lancée par Phil le 16/12/2026**)** : Phil : « reprends tout le
    stock pâtissier, pareil pour les touriers, comme ça ils cliquent sur leur métier » + « des exemples vierges pour écrire un produit éphémère et l'enregistrer ».
    `hy_produits.metier` (`patissier` / `tourier`) + `product_id`. Créés par la migration : **Pâtissier = Stock Pât. (57 fiches, site Veigné)** : fabriqué 2 j
    (gâteaux secs 15 j, quiche 3 j), congelé 90 j (120 / 60 j là où Octopus le disait), décongelé 1 j ; **Tourier = Stock Tourier (45, site Le Local)** : congelé 90 j
    (kouign 30, week-end 60), fabriqué 2 j (fonds / bretons 3 j), décongelé 2 j. Les durées Octopus de Phil sont gardées ; seule incohérence corrigée : la
    pâtisserie Octopus de Veigné à 60-120 j « fabriqué » → « congelé » (même durée) + « décongelé 1 j ». Onglet Étiquettes : boutons **Tout / 🍰 Pâtissier /
    🥐 Tourier** (mémorisés par tablette `lbdd_hy_metier`) ; case **« ✏️ Autre produit »** = nom tapé, état, durée, date (`hyOuvrirLibre`, `hyEnregistrerLibre`),
    case « 📌 Garder ce produit dans la liste » = fiche du site (métier affiché). Appui long sur un produit du site : case « 📌 Garder cette durée pour la prochaine
    fois » (`hyGarderDurees`). Droits : une boutique ajoute / modifie les produits de SON site (pas ceux « tous les sites »). Réglages BackOffice : métier par produit.
    Test : spec 89.
- **❄️ Surgélateur — v20.409 (16/12/2026, `migration-v20.409-surgelateur.sql`)** : Phil : « un bouton mise au surgélateur et un autre sortie, les
  contrôleurs me demandent à quelle heure j'ai mis et à quelle heure j'ai enlevé le produit ». Option B : onglet **« ❄️ Surgélateur »** dans 🧼 Hygiène
  au **Local, à Veigné, à Tours** (`HY_SURGEL_SITES`, pas St-Avertin) : un appui sur un produit (métiers, familles, « ✏️ Autre produit ») = fenêtre
  quantité (facultative) + heure (maintenant, modifiable) + **étiquette « Congelé le … » imprimée à la mise** (Phil : « on colle avant de mettre au
  surgélateur, sinon ça colle mal » ; durée = état « congelé » du produit, sinon 90 j ; aussi dans `hy_ouverts`) ; liste « Au surgélateur maintenant »
  avec « depuis 1 h 12 » (rafraîchi chaque minute), **rouge au-delà de 2 h** (`HY_SURGEL_MAX_H`, compté dans la pastille) ; **⏹ Sortir** = heure
  (modifiable), durée, **température à cœur facultative** (bouton −/+, au-dessus de −18 °C = hors norme → « Qu'avez-vous fait ? » obligatoire) ;
  ✕ = mis par erreur (`annule`). Table `hy_surgel` (entree_le / _par, sortie_le / _par, temp_coeur, hors_norme, action, ouvert_id). BackOffice → 🧼 Hygiène :
  détail du jour, section « ❄️ Surgélateur » du registre, tableau sur la feuille A4. Sans la migration : message dans l'onglet. Test : spec 92.
  **v20.410 — ENTRÉE / SORTIE, minuteur et sonnerie (16/12, maquette `surgelateur-mockup.html`, `migration-v20.410-surgelateur-sortie-auto.sql`)** : Phil :
  « beaucoup à scroller », « un bouton entrée et sortie », « une sortie automatique au bout de 2 h », « un minuteur qui sonne ». L'onglet = **deux gros
  boutons ❄️ ENTRÉE / ⏹ SORTIE** + « Dedans maintenant » (minuteur à la seconde, « sonne à 11h05 », orange le dernier quart d'heure) + tiroir « Sortis
  aujourd'hui » (✏️ corriger l'heure). ENTRÉE = fenêtre : recherche 2 lettres (sans accents), puces Derniers mis / métiers / ✏️ Autre, quantité, heure,
  aperçu de l'étiquette, « 🖨 Étiquette + ENTRÉE » ou « ENTRÉE sans étiquette ». SORTIE = on touche le produit (ou sa carte), heure, durée, T° facultative.
  **À 2 h : alerte plein écran par-dessus toute l'app** (`#hy-alarme`, bip WebAudio toutes les 1,5 s, autorisé au premier appui sur la page) jusqu'à
  « ⏹ C'est sorti » ; « 🔕 Encore 10 min » ; **sans réponse 15 min = sortie notée à entrée + 2 h, `sortie_par = 'auto'`** (« ⏱ auto » au registre et sur l'A4).
  Tâche pg_cron `lbdd-surgel-auto` (5 min, `hy_surgel_auto()`) = même chose pour une tablette éteinte. Tant qu'un produit est dedans : écran gardé allumé
  (wake lock) et pas de rechargement automatique (`hySurgelOccupe` dans `autoRefreshBusy`). Tablette en veille / app fermée = pas de son.
  **Minuteur par entrée** (Phil, 16/12) : **2 h par défaut pour « Crème à chaud » et « Mousses »** (`hySurgDefautMin`, nom contenant mousse / crème (à) chaud),
  **1 h pour le reste**, modifiable à l'entrée (30 min / 1 h / 1 h 30 / 2 h / 3 h) → `hy_surgel.duree_min` (sans valeur = 2 h, lignes d'avant la v20.410). Test : spec 92.
  **v20.411 — listes par métier (16/12, données + code)** : métiers **🥖 Boulanger / 🥐 Tourier / 🍰 Pâtissier / 🥪 Traiteur** (`HY_METIERS`), un bouton par
  métier dans ENTRÉE et dans Étiquettes, le choix reste sur la tablette (`lbdd_hy_metier`) et ENTRÉE s'ouvre dessus. Listes de Phil : **Local** Boulanger = viennoise
  nature / chocolat, pains burger 70 / 90, hot-dog (sortis des touriers) + les 39 pains commandés par les pros du Local sur 60 j (`met_bou_local_<product_id>`) ;
  Tourier = l'existant (croissants, viennoiserie, flans, cookies, coonies…) + crème pâtissière, tartes fines tomate / courgettes, gâteau basque, tarte rustique ;
  **Veigné** Boulanger = petits pains graines / blancs, viennoise nature / chocolat, pains burgers crus ; Pâtissier = l'existant + flans vanille, crème à chaud,
  crème au beurre, mousses ; **Tours** Boulanger = viennoise nature / chocolat / chocolat cranberries, pain sandwich ; Traiteur = quiche, tartes fines, flan.
  Sauvegarde `data-backups/2026-12-16-hygiene-produits-metiers-avant.json`. **Veigné** a aussi 🥪 Traiteur (famille traiteur d'Octopus + pain sandwich ; la quiche reste aux pâtissiers, Phil). Test : spec 92.
  **v20.412 — renommer par appui long (16/12, `migration-v20.412-hygiene-renommer.sql`)** : appui long (0,55 s) sur un appareil (Températures) ou un secteur
  (Nettoyage) → fenêtre « Nom de l'appareil / du secteur » ; fonction `hy_renommer(quoi, id, nom)` SECURITY DEFINER qui ne change **que le nom**, et seulement
  pour le site de la tablette (BackOffice / maître : tous) : les boutiques n'ont toujours pas le droit de modifier les limites ni les fréquences. Test : spec 79.
  **v20.413 — 👥 prénoms depuis l'Hygiène (16/12)** : bouton « 👥 ＋ / − » au bout de « Qui fait l'hygiène ? » = la même fenêtre que ⚙️ Prénoms des Spéciales
  (`openPeopleModal`, table `shop_people`, une liste par site, partagée avec les commandes) ; à la fermeture on revient sur l'Hygiène. Pas de SQL. Test : spec 79.
- **Étape 2 — v20.384 (14/12/2026, `migration-v20.384-controle-reception.sql`)** : contrôle à réception **dans le 📸 Bon** (Phil : approche A,
  une température par livraison, lot / DLC facultatifs). Fournisseur réglé dans BackOffice → 🧼 Hygiène → Réglages (`ach_fournisseurs.controle_froid` :
  `frais` +4 °C max / `surgele` −18 °C, hors norme au-dessus de −15 / `mixte` = l'équipe choisit / rien = farines) → bloc « 🌡️ Contrôle à réception »
  ouvert d'office ; sinon bouton « Il y a du frais ou du surgelé ». Température obligatoire (surgelé : 18 tapé = −18, pas de signe moins sur l'iPad),
  camion propre et froid / emballages intacts Oui-Non ; hors norme ou Non → « Qu'avez-vous fait ? » obligatoire (`BL_RECEP_ACTIONS`).
  `ach_documents.recep_type / recep_temp / recep_hors / recep_camion / recep_emballage / recep_action` ; `ach_lignes.lot / dlc` lus par `lire-facture`
  (schéma + texte : lot et DLC reportés sur l'article). Registre BackOffice : « 📦 Réceptions contrôlées », détail du jour, tableau sur la feuille A4.
  Sans la migration : le pointage passe, la température n'est pas gardée (message). Fonctions `blRecepInit`, `blRecepHtml`, `blRecepControle`,
  `blLotHtml`, `hyAdminFroid`. Test : spec 80.
- **Étape 3 — v20.385 (14/12/2026, `migration-v20.385-sondes.sql` + fonction serveur `sonde-releve`)** : sondes connectées. Phil : « les acheter
  une seule fois et qu'elles soient en temps réel sur mon téléphone lorsqu'il n'y a personne au labo » ; choix : **Shelly filaires** (boîtier
  Shelly Plus Uni ou Plus 1 + Add-on, jusqu'à 5 sondes DS18B20 à fil, secteur + Wi-Fi, pas d'abonnement), **alertes par l'appli ntfy** (gratuite,
  sujet secret `hy_config.ntfy_topic`), **un appareil sondé n'est plus noté à la main**, essai à **St-Avertin**. Chaque boîtier fait tourner un
  programme (script Shelly généré par BackOffice → 🧼 Hygiène → Réglages, `hySondeProgramme`, clé du site `hy_config.sonde_cle_<site>`) qui
  envoie ses sondes (composants `temperature:100` à `104`) toutes les 5 min à `sonde-releve` (Verify JWT OFF) → `hy_sondes` (dernière mesure,
  `hors_depuis`), relevé « 📡 sonde » au registre `hy_releves` le matin (dès 7h) et le soir (dès 18h, heure de Paris). **Veille** pg_cron
  `lbdd-sondes-veille` toutes les 5 min (`hy_veille()` → pg_net → fonction, secret `veille_secret`) : hors norme depuis plus de
  `alerte_delai_min` (30) → alerte ntfy priorité max + `hy_alertes` ; **sonde muette** depuis `muette_delai_min` (30, coupure de courant /
  internet) → une notification par site ; retour à la normale → notification. Relier une sonde = `hy_appareils.sonde_boitier / sonde_capteur`
  (`hyAdminLierSonde`, une sonde = un appareil). Onglet boutique : carte « 📡 il y a N min », rouge si hors norme ou muette, pas de bouton noter,
  hors pastille. Registre : « 📡 Alertes des sondes », feuille A4. « 🔔 Alerte d'essai » (navigateur → ntfy.sh). Tests : spec 81 ; logique de la
  fonction vérifiée sous Node avec une fausse base (pas de Deno sur le Mac).

## Workflow déploiement

1. Modif faite dans Claude Code → diff revu → validé
2. Commit avec message clair (ex : "Fix v20.1.X — description")
3. Push origin main
4. Attendre 30s redéploiement GitHub Pages
5. Tester sur l'URL live avec `?v=N` pour bypass cache Safari
6. Cmd+Shift+R pour forcer rechargement sans cache

## Maintenir Supabase actif

Les projets gratuits Supabase sont mis en pause après **7 jours d'inactivité**.
Solution : se connecter au dashboard OU utiliser l'app au moins 1× / semaine.
Si pause survient : dashboard Supabase → "Resume project" (30s à 2min).

## Bugs / TODOs connus

0. **Fêtes + Spéciales (v20.328) EN LIGNE le 31/10/2026** (voir la section « Fêtes + Spéciales = une seule commande »).
   Reste à faire par Phil : activer Noël en BackOffice → Fêtes (dates déjà réglées 01/12 → 01/01). Prix 2025 à revoir par Phil dans la grille 💶 Tarifs et noms quand il veut.
   Autre point du 29/10 à garder en tête : imprimantes Brother posées en boutique « dans quelques jours » (interrupteur par tablette
   v20.325 éteint par défaut) ; rouleau noir/rouge DK-22251 à commander pour le rouge des lignes « À TRANCHER » (v20.326).

1. **Évolution BackOffice : unités de conditionnement** (sac/caisse/seau/carton/pièce/kg/L + qté 1-200). Périmètre exact à finaliser.
2. **v21 — module Pros** : MVP v21.0 complet en prod (2026-05-19). Paliers suivants v21.1 (génération auto récurrent), v21.2 (magic link client pro), v21.3 (facturation Menlog).
