-- ============================================================
-- v20.404 — 🧼 Hygiène : étiquettes par famille et par état (16/12/2026)
-- Phil : « classe ça par famille » ; « sur tous les produits tu as écrit ouvert le, alors que les éclairs
-- et la pâtisserie c'est fabriqué ; d'autres c'est décongelé le, congelé le, mis sous vide le » ;
-- approche B validée + « jours et date modifiables avec un appui long ».
--
--   hy_produits.famille : cremerie / fromages / traiteur / patisserie / viennoiserie / pates / condiments / autre
--   hy_produits.etats   : [{ "action": "fabrique"|"ouvert"|"decongele"|"congele"|"sous_vide", "duree": 3, "unite": "j"|"h" }, …]
--                         (vide = l'ancien « ouvert le » + jours)
--   hy_ouverts.action    : l'état imprimé sur l'étiquette (défaut « ouvert »)
--   hy_ouverts.limite_at : limite à l'heure près quand la durée est en heures (sinon vide, limite = la date)
--
-- Pré-remplissage : chaque produit garde SA durée actuelle, on ne fait que poser la famille et le mot
-- (fabriqué / ouvert / congelé / décongelé). Les autres états (ex. Éclair décongelé) s'ajoutent dans
-- BackOffice → 🧼 Hygiène → Réglages. Ne touche que les produits sans famille (relançable sans risque).
-- ============================================================
alter table public.hy_produits add column if not exists famille text;
alter table public.hy_produits add column if not exists etats jsonb;
alter table public.hy_ouverts add column if not exists action text default 'ouvert';
alter table public.hy_ouverts add column if not exists limite_at timestamptz;

update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_local_p1' and famille is null;   -- Beurre motte
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":5,"unite":"j"}]'::jsonb where id = 'oct_local_p2' and famille is null;   -- Oeufs entier liquide - blanc - jaune
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_local_p3' and famille is null;   -- Bûchette de Sainte-Maure de Touraine
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_stav_p1' and famille is null;   -- Bûchette de Sainte-Maure de Touraine
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_tours_p1' and famille is null;   -- Beurre Motte
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":5,"unite":"j"}]'::jsonb where id = 'oct_tours_p2' and famille is null;   -- Oeufs entier liquide - blanc - jaune
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p3' and famille is null;   -- Crème fleurette - Lait
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":5,"unite":"j"}]'::jsonb where id = 'oct_tours_p4' and famille is null;   -- Crème fraîche - Fromage blanc
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":1,"unite":"j"}]'::jsonb where id = 'oct_tours_p5' and famille is null;   -- Dorure
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":4,"unite":"j"}]'::jsonb where id = 'oct_tours_p6' and famille is null;   -- Fromage frais à tartiner
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p7' and famille is null;   -- Fromage tranché ou râpé
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p8' and famille is null;   -- Fromages non pasteurisés
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":5,"unite":"j"}]'::jsonb where id = 'oct_tours_p9' and famille is null;   -- Fromages pasteurisés
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":60,"unite":"j"}]'::jsonb where id = 'oct_tours_p10' and famille is null;   -- Bûchette de Sainte Maure de Touraine
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p11' and famille is null;   -- Charcuterie cuite tranchée
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p12' and famille is null;   -- Charcuterie sèche tranchée
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p13' and famille is null;   -- Crudités non assaisonnées
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p14' and famille is null;   -- Féculents cuits
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":2,"unite":"j"}]'::jsonb where id = 'oct_tours_p15' and famille is null;   -- Fruits frais transformés
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p16' and famille is null;   -- Légumes cuits
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_tours_p17' and famille is null;   -- Mayonnaise stabilisée
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_tours_p18' and famille is null;   -- Moutarde
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p19' and famille is null;   -- Oeufs écalés
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_tours_p20' and famille is null;   -- Olives, cornichons, câpres
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":2,"unite":"j"}]'::jsonb where id = 'oct_tours_p21' and famille is null;   -- Salades assaisonnées
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p22' and famille is null;   -- Saumon fumé
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p23' and famille is null;   -- Thon en conserve
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p24' and famille is null;   -- Viande cuite
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":15,"unite":"j"}]'::jsonb where id = 'oct_tours_p25' and famille is null;   -- Biscuits - Gâteaux secs
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":5,"unite":"j"}]'::jsonb where id = 'oct_tours_p26' and famille is null;   -- Cakes
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":5,"unite":"j"}]'::jsonb where id = 'oct_tours_p27' and famille is null;   -- Cannelés
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":10,"unite":"j"}]'::jsonb where id = 'oct_tours_p28' and famille is null;   -- Macarons
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":2,"unite":"j"}]'::jsonb where id = 'oct_tours_p29' and famille is null;   -- Pâte à choux + crème
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p30' and famille is null;   -- Petits fours
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p31' and famille is null;   -- Quiche
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p32' and famille is null;   -- Tarte appareil / crème cuite
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":2,"unite":"j"}]'::jsonb where id = 'oct_tours_p33' and famille is null;   -- Tarte fruits crus avec appareil / crème
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p34' and famille is null;   -- Tartes fines
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p35' and famille is null;   -- Crème à chaud
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p36' and famille is null;   -- Crème au beurre
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p37' and famille is null;   -- Mousses
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p38' and famille is null;   -- Pâte à gâteaux crue
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p39' and famille is null;   -- Pâte feuilletée
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p40' and famille is null;   -- Pâte levée
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p41' and famille is null;   -- Pâte levée feuilletée
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"decongele","duree":3,"unite":"j"}]'::jsonb where id = 'oct_tours_p42' and famille is null;   -- Viennoiseries décongelées
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p1' and famille is null;   -- Eclair Ca / Va / Cho
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p2' and famille is null;   -- Mont blanc
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p3' and famille is null;   -- Coeur caramel
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p4' and famille is null;   -- Rouge Plaisir
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p5' and famille is null;   -- Paris Brest
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p6' and famille is null;   -- Dulcey
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p7' and famille is null;   -- Royal
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p8' and famille is null;   -- Stick pistache
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":60,"unite":"j"}]'::jsonb where id = 'oct_veigne_p9' and famille is null;   -- Verrine choco/noisette sans gluten
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p10' and famille is null;   -- 100% vanille
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p11' and famille is null;   -- Citron/yuzu
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p12' and famille is null;   -- Bûchettes yuzu fruit rouge
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p13' and famille is null;   -- Cœur Caramel (gros gâteau)
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p14' and famille is null;   -- Tarte Citron
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p15' and famille is null;   -- Dulcey (gros gâteau)
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p16' and famille is null;   -- Royal (gros gâteau)
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p17' and famille is null;   -- Stick pistache (gros gâteau)
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p18' and famille is null;   -- Rouge Plaisir (gros gâteau)
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p19' and famille is null;   -- Macaron
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p20' and famille is null;   -- Forêt noire 4 pers
update public.hy_produits set famille = 'patisserie', etats = '[{"action":"fabrique","duree":120,"unite":"j"}]'::jsonb where id = 'oct_veigne_p21' and famille is null;   -- Forêt noire indiv
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_veigne_p22' and famille is null;   -- Beurre
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p23' and famille is null;   -- Blanc d’œuf - Jaune d’œuf
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":4,"unite":"j"}]'::jsonb where id = 'oct_veigne_p24' and famille is null;   -- Crème fleurette - Lait
update public.hy_produits set famille = 'cremerie', etats = '[{"action":"ouvert","duree":5,"unite":"j"}]'::jsonb where id = 'oct_veigne_p25' and famille is null;   -- Crème fraîche - Fromage Blanc
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":2,"unite":"j"}]'::jsonb where id = 'oct_veigne_p26' and famille is null;   -- Dorure
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":4,"unite":"j"}]'::jsonb where id = 'oct_veigne_p27' and famille is null;   -- Fromage frais à tartiner
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p28' and famille is null;   -- Fromage tranché ou râpé
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p29' and famille is null;   -- Fromages non pasteurisés
update public.hy_produits set famille = 'fromages', etats = '[{"action":"ouvert","duree":5,"unite":"j"}]'::jsonb where id = 'oct_veigne_p30' and famille is null;   -- Fromages pasteurisés
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p31' and famille is null;   -- Charcuterie cuite tranchée
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p32' and famille is null;   -- Charcuterie sèche tranchée
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p33' and famille is null;   -- Crudités non assaisonnées
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p34' and famille is null;   -- Féculents cuits
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p35' and famille is null;   -- Fruits frais transformés
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":5,"unite":"j"}]'::jsonb where id = 'oct_veigne_p36' and famille is null;   -- Légumes cuits
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_veigne_p37' and famille is null;   -- Mayonnaise stabilisée
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_veigne_p38' and famille is null;   -- Moutarde
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p39' and famille is null;   -- Oeufs écalés
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":30,"unite":"j"}]'::jsonb where id = 'oct_veigne_p40' and famille is null;   -- Olives, cornichons, câpres
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":2,"unite":"j"}]'::jsonb where id = 'oct_veigne_p41' and famille is null;   -- Salades assaisonnées
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p42' and famille is null;   -- Saumon fumé
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"ouvert","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p43' and famille is null;   -- Thon en sachet
update public.hy_produits set famille = 'traiteur', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p44' and famille is null;   -- Viande cuite
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p45' and famille is null;   -- Crème à chaud
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p46' and famille is null;   -- Crème au beurre
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p47' and famille is null;   -- Mousses
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p48' and famille is null;   -- Pâte à gâteaux crue
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p49' and famille is null;   -- Pâte feuilletée
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p50' and famille is null;   -- Pâte levée
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p51' and famille is null;   -- Pâte levée feuilletée
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"decongele","duree":2,"unite":"j"}]'::jsonb where id = 'oct_veigne_p52' and famille is null;   -- Viennoiseries décongelées
update public.hy_produits set famille = 'pates', etats = '[{"action":"fabrique","duree":3,"unite":"j"}]'::jsonb where id = 'oct_veigne_p53' and famille is null;   -- Appareil à cannelés
update public.hy_produits set famille = 'condiments', etats = '[{"action":"ouvert","duree":4,"unite":"j"}]'::jsonb where id = 'oct_veigne_p54' and famille is null;   -- Compote de pommes
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p55' and famille is null;   -- Croissants congelés
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p56' and famille is null;   -- Pains au chocolat
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p57' and famille is null;   -- Pains aux raisins
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p58' and famille is null;   -- Cannelés de Bordeaux
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p59' and famille is null;   -- Flans vanille
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p60' and famille is null;   -- Pains suisses / Torsades
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p61' and famille is null;   -- Brioche Gabriel
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p62' and famille is null;   -- Chocolactée
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p63' and famille is null;   -- Chaussons aux pommes
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p64' and famille is null;   -- Cookies
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":30,"unite":"j"}]'::jsonb where id = 'oct_veigne_p65' and famille is null;   -- Kouign-amann
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p66' and famille is null;   -- Brioches feuilletées
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":60,"unite":"j"}]'::jsonb where id = 'oct_veigne_p67' and famille is null;   -- Viennoiseries du week-end
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p68' and famille is null;   -- Tartes aux fruits
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p69' and famille is null;   -- Pains de mie
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p70' and famille is null;   -- Pains burgers crus
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p71' and famille is null;   -- Nougats de Tours
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p72' and famille is null;   -- Brioche grand-mère
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":15,"unite":"j"}]'::jsonb where id = 'oct_veigne_p73' and famille is null;   -- Feuilletage
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":60,"unite":"j"}]'::jsonb where id = 'oct_veigne_p74' and famille is null;   -- Babka
update public.hy_produits set famille = 'viennoiserie', etats = '[{"action":"congele","duree":90,"unite":"j"}]'::jsonb where id = 'oct_veigne_p75' and famille is null;   -- Sablé breton

-- Vérification : une ligne par famille
select famille, count(*) as produits, string_agg(distinct etats->0->>'action', ', ') as etats from public.hy_produits where actif group by famille order by famille;

-- Retour arrière (les étiquettes déjà imprimées restent) :
--   alter table public.hy_produits drop column if exists famille, drop column if exists etats;
--   alter table public.hy_ouverts drop column if exists action, drop column if exists limite_at;
