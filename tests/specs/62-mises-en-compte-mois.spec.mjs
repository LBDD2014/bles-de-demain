/* ============================================================
   v20.352 — BackOffice → « 💶 Pros » : mises en compte du mois (Phil, 01/12/2026 : « j'ai eu un souci de caisse
   pour facturer et des jours où mon livreur n'a pas pu mettre en compte ; j'ai besoin d'un visuel et d'une déduction
   des produits mis en compte pour le mois pour rectifier la caisse »).
   Un mois : commandes pros hors annulées / brouillons / internes, par site qui prépare, mises en compte ou pas.
   Tuiles par site, filtres site × état, calendrier, total par produit (la déduction), détail par jour avec le bouton 💶
   (rattrapage signé `backoffice`), CSV. Horloge des tests : mercredi 22/07/2026 10h00.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const JOURS = { mardi: { actif: true, butoir_decalage: -1, butoir_heure: '23:59' }, mercredi: { actif: true, butoir_decalage: -1, butoir_heure: '23:59' } };
const pro = (id, nom, src, extra) => Object.assign({ id, tenant_id: T, nom, actif: true, boutique_principale: src, contacts: [], jours_livraison: JOURS, catalogue_restreint: null, prix_speciaux: {}, template_items: [], sources_par_categorie: {} }, extra || {});

function db() {
  const d = makeDB();
  d.products.push({ id: 'trad_surg', tenant_id: T, name: 'Tradition précuite surgelée', category: 'pains', actif: true, usage: 'reappro', pros_colis: true, conditioning_unit: 'sac', conditioning_qty: 20, supply_by_boutique: null });
  d.pros = [pro('lodge', 'Loire Valley Lodge', 'local'), pro('clapotis', 'Le Clapotis', 'tours'), pro('philippe', 'Philippe', 'local', { groupe: 'interne' })];
  d.pro_orders = [
    // Local : 3 et 7 juillet pas en compte, 8 juillet en compte par le livreur
    { id: 'l3', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-03', boutique_source: 'local', statut: 'livre', created_by: 'pro_self' },
    { id: 'l7', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-07', boutique_source: 'local', statut: 'livre', created_by: 'pro_self' },
    { id: 'l8', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-08', boutique_source: 'local', statut: 'livre', created_by: 'pro_self', mise_en_compte_at: '2026-07-08T12:05:00Z', mise_en_compte_by: 'livreur' },
    // Tours : le 7 en compte, le 8 pas (deux commandes le 8 : une en compte, une pas → orange)
    { id: 't7', tenant_id: T, pro_id: 'clapotis', date_livraison: '2026-07-07', boutique_source: 'tours', statut: 'confirme', created_by: 'tours', mise_en_compte_at: '2026-07-07T17:00:00Z', mise_en_compte_by: 'tours' },
    { id: 't8', tenant_id: T, pro_id: 'clapotis', date_livraison: '2026-07-08', boutique_source: 'tours', statut: 'confirme', created_by: 'tours' },
    // ignorées : annulée, brouillon, interne, juin
    { id: 'ann', tenant_id: T, pro_id: 'clapotis', date_livraison: '2026-07-09', boutique_source: 'tours', statut: 'annule', created_by: 'tours' },
    { id: 'brou', tenant_id: T, pro_id: 'clapotis', date_livraison: '2026-07-09', boutique_source: 'tours', statut: 'brouillon', created_by: 'tours' },
    { id: 'int', tenant_id: T, pro_id: 'philippe', date_livraison: '2026-07-07', boutique_source: 'local', statut: 'livre', created_by: 'local' },
    { id: 'juin', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-06-30', boutique_source: 'local', statut: 'livre', created_by: 'pro_self' },
  ];
  d.pro_order_items = [
    { id: 'i1', pro_order_id: 'l3', product_id: 'trad_surg', qty: 40, prix_applique: null },
    { id: 'i2', pro_order_id: 'l7', product_id: 'trad_surg', qty: 60, prix_applique: null },
    { id: 'i3', pro_order_id: 'l7', product_id: 'vt_trad', qty: 10, prix_applique: 1.2 },
    { id: 'i4', pro_order_id: 'l8', product_id: 'vt_trad', qty: 8, prix_applique: 1.2 },
    { id: 'i5', pro_order_id: 't7', product_id: 'vt_trad', qty: 5, prix_applique: null },
    { id: 'i6', pro_order_id: 't8', product_id: 'vt_trad', qty: 7, prix_applique: null },
    { id: 'i7', pro_order_id: 'ann', product_id: 'vt_trad', qty: 99, prix_applique: null },
    { id: 'i8', pro_order_id: 'brou', product_id: 'vt_trad', qty: 99, prix_applique: null },
    { id: 'i9', pro_order_id: 'int', product_id: 'vt_trad', qty: 99, prix_applique: null },
    { id: 'i10', pro_order_id: 'juin', product_id: 'vt_trad', qty: 99, prix_applique: null },
  ];
  return d;
}
const ouvrir = async (page) => {
  await gotoApp(page); await enterBoutique(page, 'backoffice');
  await page.evaluate(() => setVue('mec_admin'));
  await page.waitForSelector('.mec-cal');
};
// texte d'un élément, nœuds de texte séparés par un espace (textContent colle les mots des spans voisins)
const texte = (page, sel) => page.evaluate((s) => Array.from(document.querySelectorAll(s)).map((e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const parts = []; while (w.nextNode()) parts.push(w.currentNode.textContent); return parts.join(' ').replace(/\s+/g, ' ').trim(); }), sel);

export const tests = [
  {
    name: 'BackOffice → 💶 Pros — juillet : tuiles Local 2 / 3 et Tours 1 / 2 (annulée, brouillon, interne et juin ignorés) ; calendrier rouge le 3, orange le 7 et le 8 ; total par produit « pas mis en compte » = Tradition précuite 100 (5 sacs) + Tradition 17',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await ouvrir(page);
      const nav = await page.evaluate(() => Array.from(document.querySelectorAll('#bo-subnav .bo-sub')).map((b) => b.textContent.trim()).join('|'));
      assert(/💶 Mises en compte/.test(nav), 'onglet 💶 Mises en compte (famille Pros & clients) : ' + nav);
      const tuiles = await texte(page, '.mec-tuile');
      assert(tuiles.length === 3 && /^2 Le Local \(livreur\) pas mises en compte sur 3$/.test(tuiles[0]) && /^1 Tours pas mise en compte sur 2$/.test(tuiles[1]) && /^0 Veigné pas mise en compte sur 0$/.test(tuiles[2]), 'tuiles : ' + JSON.stringify(tuiles));
      const cal = await page.evaluate(() => Array.from(document.querySelectorAll('.mec-day')).filter((d) => !d.classList.contains('vide')).map((d) => d.className.replace('mec-day ', '') + ':' + d.querySelector('.mec-n').textContent + ' ' + d.querySelector('.mec-c').textContent));
      assert(cal.join('|') === 'ko:3 0 / 1|mix:7 1 / 2|mix:8 1 / 2', 'calendrier : ' + JSON.stringify(cal));
      const prods = await texte(page, '.mec-prod-table tbody tr');
      assert(prods.length === 2 && /^Tradition précuite surgelée 100 \(5 sacs\) 2 – \(2 sans prix\)$/.test(prods[0]) && /^Tradition 17 2 12,00 € \(1 sans prix\)$/.test(prods[1]), 'total par produit : ' + JSON.stringify(prods));
      const foot = await texte(page, '.mec-prod-table tfoot td');
      assert(foot.filter(Boolean).join(' ') === 'Total 3 12,00 €', 'pied : ' + JSON.stringify(foot));
      const jours = await texte(page, '.mec-jour-tete');
      assert(jours.length === 3 && /3 juil\. 1 commande$/.test(jours[0]) && /7 juil\. 1 commande$/.test(jours[1]) && /8 juil\. 1 commande$/.test(jours[2]), 'jours : ' + JSON.stringify(jours));
      await page.close();
    },
  },
  {
    name: 'BackOffice → 💶 Pros — filtre Tours + « Déjà mis en compte » : une seule carte (Clapotis 7 juil., 5 Tradition) ; filtre « Tout » : 5 commandes ; CSV du filtre « pas mis en compte » = 4 lignes avec site, pro, oui/non',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await ouvrir(page);
      await page.evaluate(() => { mecSetSite('tours'); mecSetEtat('ok'); });
      const cartes = await texte(page, '.mec-carte');
      assert(cartes.length === 1 && /^Le Clapotis Tours ✓ livraison cochée|^Le Clapotis Tours livraison pas cochée/.test(cartes[0]) && /Tradition 5/.test(cartes[0]) && /✓ En compte/.test(cartes[0]), 'carte Tours en compte : ' + JSON.stringify(cartes));
      await page.evaluate(() => { mecSetSite('all'); mecSetEtat('all'); });
      const n = await page.evaluate(() => document.querySelectorAll('.mec-carte').length);
      assert(n === 5, 'Tout : 5 cartes, obtenu ' + n);
      await page.evaluate(() => mecSetEtat('ko'));
      const csv = await page.evaluate(() => mecCsvText());
      const lines = csv.split('\n').filter(Boolean);
      assert(lines.length === 5 && /^"2026-07-03";"Le Local";"Loire Valley Lodge";"non";"";"oui";"Tradition précuite surgelée";40;$/.test(lines[1].replace(/^﻿/, '')) && /^"2026-07-07";"Le Local";"Loire Valley Lodge";"non";"";"oui";"Tradition";10;1,2$/.test(lines[3]) && /^"2026-07-08";"Tours";"Le Clapotis";"non";"";"non";"Tradition";7;$/.test(lines[4]), 'CSV : ' + JSON.stringify(lines));
      await page.close();
    },
  },
  {
    name: 'BackOffice → 💶 Pros — bouton 💶 sur une carte : la commande passe en compte signée backoffice (« rattrapée en BackOffice »), sort du filtre « pas mis en compte », la tuile Local passe à 1 ; un second appui annule',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await ouvrir(page);
      await page.evaluate(() => mecSetSite('local'));
      await page.evaluate(async () => { await toggleProMiseEnCompte('l3'); });
      const row = await page.evaluate(() => window.__mockDB.pro_orders.find((o) => o.id === 'l3'));
      assert(row.mise_en_compte_by === 'backoffice' && /^2026-07-22T/.test(row.mise_en_compte_at), 'signée backoffice : ' + JSON.stringify(row));
      const tuile = await texte(page, '.mec-tuile');
      assert(/^1 Le Local/.test(tuile[0]), 'tuile Local après rattrapage : ' + tuile[0]);
      let cartes = await texte(page, '.mec-carte');
      assert(cartes.length === 1 && /7 juil|Loire Valley Lodge/.test(cartes[0]) && !/rattrapée/.test(cartes[0]), 'il reste la commande du 7 : ' + JSON.stringify(cartes));
      await page.evaluate(() => mecSetEtat('ok'));
      cartes = await texte(page, '.mec-carte');
      assert(cartes.some((c) => /rattrapée en BackOffice/.test(c) && /✓ En compte .*Back Office/.test(c)), 'carte rattrapée : ' + JSON.stringify(cartes));
      await page.evaluate(async () => { await toggleProMiseEnCompte('l3'); });
      const row2 = await page.evaluate(() => window.__mockDB.pro_orders.find((o) => o.id === 'l3'));
      assert(row2.mise_en_compte_at == null && row2.mise_en_compte_by == null, 'second appui = annulé : ' + JSON.stringify(row2));
      await page.close();
    },
  },
  {
    name: 'v20.353 — vue Par pro : tableau un pro par ligne (Lodge 3 commandes / 2 pas en compte / 118 pièces, Clapotis 2 / 1 / 12) ; un appui sur le pro = son mois seul (calendrier, produits, cartes) ; « 💶 Tout mettre en compte (2) » passe ses 2 commandes en compte signées backoffice ; ✕ revient à tous les pros',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await ouvrir(page);
      await page.evaluate(() => { mecSetEtat('all'); mecSetVue('pros'); });
      const l0 = await texte(page, '.mec-pros-table tbody tr');
      assert(l0.length === 2 && /^▶ Loire Valley Lodge 3 2 118 21,60 € \(2 sans prix\)$/.test(l0[0]) && /^▶ Le Clapotis 2 1 12 – \(2 sans prix\)$/.test(l0[1]), 'tableau par pro : ' + JSON.stringify(l0));
      await page.evaluate(() => mecChoisirPro('lodge'));
      const bandeau = (await texte(page, '.mec-pro-bandeau'))[0];
      assert(/👤 Loire Valley Lodge · 3 commandes ce mois, 2 pas mises en compte 💶 Tout mettre en compte \(2\) ✕ Tous les pros/.test(bandeau), 'bandeau du pro : ' + bandeau);
      const cal = await page.evaluate(() => Array.from(document.querySelectorAll('.mec-day')).filter((d) => !d.classList.contains('vide')).map((d) => d.className.replace('mec-day ', '') + ':' + d.querySelector('.mec-n').textContent + ' ' + d.querySelector('.mec-c').textContent));
      assert(cal.join('|') === 'ko:3 0 / 1|ko:7 0 / 1|ok:8 1 / 1', 'calendrier du pro seul : ' + JSON.stringify(cal));
      const prods = await texte(page, '.mec-prod-table tbody tr');
      assert(prods.length === 2 && /^Tradition précuite surgelée 100 \(5 sacs\) 2/.test(prods[0]) && /^Tradition 18 2 21,60 €$/.test(prods[1]), 'produits du pro : ' + JSON.stringify(prods));
      const n = await page.evaluate(() => document.querySelectorAll('.mec-carte').length);
      assert(n === 3, 'cartes du pro seul : ' + n);
      await page.evaluate(async () => { await mecToutMettreEnCompte(); });
      const rows = await page.evaluate(() => window.__mockDB.pro_orders.filter((o) => o.pro_id === 'lodge').map((o) => o.id + ':' + (o.mise_en_compte_by || '-')));
      assert(rows.join('|') === 'l3:backoffice|l7:backoffice|l8:livreur|juin:-', 'tout mis en compte, signé backoffice, juin et l8 intacts : ' + JSON.stringify(rows));
      const b2 = (await texte(page, '.mec-pro-bandeau'))[0];
      assert(/0 pas mise en compte/.test(b2) && !/Tout mettre en compte/.test(b2), 'bandeau après : ' + b2);
      await page.evaluate(() => mecChoisirPro(null));
      const l1 = await texte(page, '.mec-pros-table tbody tr');
      assert(l1.length === 2 && /Loire Valley Lodge 3 0 118/.test(l1[0]), 'retour à tous les pros : ' + JSON.stringify(l1));
      await page.close();
    },
  },
];
