/* ============================================================
   v20.376 — 🤝 Fournisseur & clients (Phil, 12/12/2026) : relevé mensuel de ce que la société 1 (Local, Veigné) livre
   à Tours. Flux : réassorts du Local, pâtisserie de Veigné, spéciales de Tours faites ailleurs. Quantité livrée en pièces,
   remise % par famille sur le prix de vente TTC, TVA par famille, prix à la main pour ce qui n'a pas de prix,
   « même remise partout » avec aperçu, relevé validé = prix figés, A4 + Excel.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID, TEST_TODAY } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const J = TEST_TODAY;   // 2026-07-22

function db() {
  const d = makeDB();
  d.products.push(
    // croissant : fiche réassort en caisse de 10 (Local) + fiche vendue 1,40 €
    { id: 'r_crois', tenant_id: T, name: 'Croissant beurre', category: 'viennoiserie', unit: 'pièce', usage: 'reappro', actif: true, conditioning_unit: 'caisse', conditioning_qty: 10, supply_by_boutique: { tours: 'local' } },
    { id: 'v_crois', tenant_id: T, name: 'Croissant beurre', category: 'viennoiserie', unit: 'pièce', usage: 'ventes', actif: true, prix_vente: 1.4, prix_vente_unite: 'piece', supply_by_boutique: { tours: 'on_site' } },
    { id: 'r_eclair', tenant_id: T, name: 'Eclair chocolat', category: 'patisserie_petits', unit: 'pièce', usage: 'both', actif: true, prix_vente: 4, prix_vente_unite: 'piece', supply_by_boutique: { tours: 'veigne' } },
    { id: 'r_farine', tenant_id: T, name: 'Farine T65 sac', category: 'ingredients', unit: 'sac', usage: 'reappro', actif: true, supply_by_boutique: { tours: 'local' } },
    { id: 'r_surplace', tenant_id: T, name: 'Pain Tours', category: 'pains', unit: 'pièce', usage: 'reappro', actif: true, supply_by_boutique: { tours: 'on_site' } });
  d.reappros = [
    { id: 'a1', tenant_id: T, boutique_id: 'tours', product_id: 'r_crois', service_date: J, commander: 2, sent_at: J + 'T06:00:00Z', livre_at: J + 'T08:00:00Z', qty_livree: 2 },
    { id: 'a2', tenant_id: T, boutique_id: 'tours', product_id: 'r_eclair', service_date: J, commander: 10, sent_at: J + 'T06:00:00Z', livre_at: J + 'T08:00:00Z', qty_livree: 8 },
    { id: 'a3', tenant_id: T, boutique_id: 'tours', product_id: 'r_farine', service_date: J, commander: 3, sent_at: J + 'T06:00:00Z', livre_at: J + 'T08:00:00Z', qty_livree: null },
    { id: 'a4', tenant_id: T, boutique_id: 'tours', product_id: 'r_eclair', service_date: '2026-07-21', commander: 5, sent_at: '2026-07-21T06:00:00Z', livre_at: null, qty_livree: null },
    { id: 'a5', tenant_id: T, boutique_id: 'tours', product_id: 'r_surplace', service_date: J, commander: 5, sent_at: J + 'T06:00:00Z', livre_at: J + 'T08:00:00Z', qty_livree: 5 },
  ];
  d.special_orders = [
    { id: 's1', tenant_id: T, origin_shop: 'tours', production_shop: 'veigne', pickup_date: J, status: 'confirmee', customer_name: 'Mme Bûche' },
    { id: 's2', tenant_id: T, origin_shop: 'tours', production_shop: 'veigne', pickup_date: J, status: 'annulee', customer_name: 'Annulée' },
  ];
  d.special_order_items = [
    { id: 'i1', order_id: 's1', product_id: null, prod_site: 'veigne', product_name_custom: 'Bûche Écureuil 6 pers.', qty: 2, unit_price: 36, position: 0 },
    { id: 'i2', order_id: 's2', product_id: null, prod_site: 'veigne', product_name_custom: 'Bûche annulée', qty: 5, unit_price: 36, position: 0 },
  ];
  d.ic_clients = [{ id: 'tours', nom: 'Tours Grand Marché', site: 'tours', societe_vendeur: 'societe_1', societe_client: 'societe_2', base: 'ttc', actif: true }];
  d.ic_familles = [{ client_id: 'tours', famille: 'viennoiserie', remise_pct: 40, tva_pct: 5.5 }];
  d.ic_prix = [];
  d.ic_releves = [];
  return d;
}
async function ouvrir(ctx) {
  const page = await preparePage(ctx, { db: db() });
  await gotoApp(page); await enterBoutique(page, 'backoffice');
  await page.evaluate(async () => { icYM = '2026-07'; await setVue('clients_admin'); });
  await page.waitForFunction(() => document.getElementById('main-content').innerText.includes('Tours Grand Marché'));
  return page;
}

export const tests = [
  {
    name: 'Relevé — 3 flux, quantités livrées en pièces, remise par famille, sans prix en orange, non cochés et annulées pas comptés',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const R = await page.evaluate(() => icCompute());
      const l = (nom) => R.lignes.find((x) => x.nom === nom);
      assert(l('Croissant beurre') && l('Croissant beurre').qte === 20 && l('Croissant beurre').flux === 'local', 'croissants : 2 caisses × 10 → 20 pièces, Local');
      assert(l('Croissant beurre').net === 0.84 && l('Croissant beurre').ttc === 16.8, '1,40 − 40 % = 0,84 ; 20 × 0,84 = 16,80 : ' + JSON.stringify(l('Croissant beurre')));
      assert(l('Eclair chocolat').qte === 8 && l('Eclair chocolat').flux === 'veigne' && l('Eclair chocolat').ttc === 32, 'éclairs livrés 8 × 4 € sans remise');
      assert(l('Farine T65 sac').net === null && l('Farine T65 sac').qte === 3, 'farine sans prix');
      assert(l('Bûche Écureuil 6 pers.') && l('Bûche Écureuil 6 pers.').qte === 2 && l('Bûche Écureuil 6 pers.').flux === 'speciales' && l('Bûche Écureuil 6 pers.').ttc === 72, 'bûche de la commande, prix de la commande');
      assert(!l('Pain Tours') && !l('Bûche annulée'), 'fait sur place / annulée : hors relevé');
      assert(R.nonCoches.length === 1 && R.nonCoches[0].qte === 5, 'éclairs du 21 envoyés pas cochés : signalés, pas comptés');
      const t = await page.evaluate(() => icTotaux(icCompute().lignes, []));
      assert(t.ttc === 120.8 && t.manque === 1, JSON.stringify(t));
      const txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Sans prix') && txt.includes('pas cochés livrés'), txt.slice(0, 300));
      if (process.env.LBDD_SHOT) { await page.setViewportSize({ width: 820, height: 1400 }); await page.screenshot({ path: process.env.LBDD_SHOT, fullPage: true }); }
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Relevé — prix à la main, remise et TVA par famille, même remise partout (aperçu puis appliquer), HT',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(async () => { await icSetPrix('r_farine', '25,50'); });
      let r = await page.evaluate(() => { const l = icCompute().lignes.find((x) => x.nom === 'Farine T65 sac'); return { net: l.net, ttc: l.ttc, src: l.source, db: window.__mockDB.ic_prix.length }; });
      assert(r.net === 25.5 && r.ttc === 76.5 && r.src === 'main' && r.db === 1, JSON.stringify(r));
      await page.evaluate(async () => { await icSetFam('patisserie_petits', 'remise_pct', '25'); await icSetFam('patisserie_petits', 'tva_pct', '10'); });
      r = await page.evaluate(() => { const l = icCompute().lignes.find((x) => x.nom === 'Eclair chocolat'); return { net: l.net, ttc: l.ttc, ht: l.ht }; });
      assert(r.net === 3 && r.ttc === 24 && r.ht === 21.82, JSON.stringify(r));
      await page.evaluate(() => { document.getElementById('ic-partout').value = '30'; icApercuPartout(); });
      assert((await page.evaluate(() => document.getElementById('ic-apercu').textContent)).includes('→'), 'aperçu avant / après');
      await page.evaluate(async () => { await icAppliquerPartout(30); });
      const fams = await page.evaluate(() => window.__mockDB.ic_familles.map((f) => f.famille + ':' + f.remise_pct).sort().join(','));
      assert(fams.includes('viennoiserie:30') && fams.includes('patisserie_petits:30') && fams.includes('speciales_sans_fiche:30'), fams);
      const farine = await page.evaluate(() => icCompute().lignes.find((x) => x.nom === 'Farine T65 sac').net);
      assert(farine === 25.5, 'prix à la main : pas de remise en plus');
      await page.evaluate(async () => { await icSetBase('ht'); });
      assert((await page.evaluate(() => window.__mockDB.ic_clients[0].base)) === 'ht');
      await page.close();
    },
  },
  {
    name: 'Relevé — valider fige les prix (un changement de remise ne le touche plus), A4 et Excel, rouvrir',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(async () => { icData.ajouts.push({ libelle: 'Transport exceptionnel', ttc: 12, tva: 20 }); await icValider(); });
      const v = await page.evaluate(() => window.__mockDB.ic_releves[0]);
      assert(v && v.id === 'tours_2026-07' && v.total_ttc === 132.8 && v.lignes.length === 4, JSON.stringify(v && { t: v.total_ttc, n: v.lignes.length }));
      await page.evaluate(async () => { await icSetFam('viennoiserie', 'remise_pct', '0'); renderIc(); });
      const fige = await page.evaluate(() => icReleveCourant().T.ttc);
      assert(fige === 132.8, 'relevé validé inchangé : ' + fige);
      const a4 = await page.evaluate(() => { let g = null; window._printDocument = (h, r) => { g = { h, r }; }; icPrintA4(); return g; });
      assert(a4.r.includes('A4') && a4.h.includes('Croissant beurre') && a4.h.includes('Transport exceptionnel') && a4.h.includes('132,80') && a4.h.includes('pas une facture'), 'A4');
      const xl = await page.evaluate(() => { let rows = null; window.XLSX = { utils: { book_new: () => ({}), aoa_to_sheet: (r) => { rows = r; return {}; }, book_append_sheet: () => {} }, writeFile: () => {} }; icExcel(); return rows; });
      assert(xl[0][0] === 'Flux' && xl.some((r) => r[2] === 'Croissant beurre'), 'Excel');
      await page.evaluate(async () => { await icRouvrir(); });
      const t2 = await page.evaluate(() => ({ n: window.__mockDB.ic_releves.length, ttc: icReleveCourant().T.ttc }));
      assert(t2.n === 0 && t2.ttc === 132.8 + 11.2, 'rouvert : recalculé avec la remise du jour (croissants sans remise) : ' + JSON.stringify(t2));
      await page.close();
    },
  },
];
