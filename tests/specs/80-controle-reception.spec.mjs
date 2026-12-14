/* ============================================================
   v20.384 — 🧼 Hygiène, étape 2 : contrôle à réception dans le 📸 Bon (Phil, 14/12/2026 : approche A,
   une température par livraison, lot et date limite facultatifs lus sur le bon).
   Boutique : fournisseur « frais » → bloc ouvert, température obligatoire, hors norme → ce qu'on a fait ; lot / DLC lus.
   Fournisseur sans contrôle → bloc fermé, ouvrable à la main ; surgelé : 18 devient −18.
   BackOffice → 🧼 Hygiène : réceptions de la semaine, détail du jour, feuille A4, réglage des fournisseurs.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';

const LECTURE = {
  type_document: 'bon_livraison', fournisseur: 'FUSEAU Distribution', numero: '1553133', date: '2026-07-21', total_ht: null, total_tva: null, total_ttc: null,
  lignes: [
    { ref: '29313A', libelle: 'COULE D\'OEUF 10L BIB', qte: 4, unite_facture: 'carton', ignore: false, lot: 'L24312', dlc: '2026-08-02' },
    { ref: '11', libelle: 'CREME 35% 5L', qte: 2, unite_facture: 'seau', ignore: false, lot: null, dlc: 'illisible' },
  ],
};
function dbApp() {
  const d = makeDB();
  d.ach_fournisseurs = [{ id: 'four_fuseau', nom: 'Fuseau', actif: true, controle_froid: 'frais' }, { id: 'four_suire', nom: 'Suire / Girardeau', actif: true, controle_froid: null }];
  d.ach_documents = []; d.ach_lignes = [];
  d.ft_sites = [{ site: 'veigne', societe: 'societe_1' }];
  return d;
}
async function ouvrir(ctx) {
  const page = await preparePage(ctx, { db: dbApp() });
  await gotoApp(page);
  await enterBoutique(page, 'veigne');
  await page.evaluate((lec) => {
    supa.storage = { from: () => ({ upload: async (p) => ({ data: { path: p }, error: null }) }) };
    supa.functions = { invoke: async () => ({ data: { ok: true, lecture: JSON.parse(JSON.stringify(lec)) }, error: null }) };
  }, LECTURE);
  return page;
}
async function envoyer(page, four) {
  await page.evaluate(() => openBonLivraison());
  await page.waitForFunction(() => document.getElementById('bl-four'));
  await page.evaluate(async (f) => { document.getElementById('bl-four').value = f;
    await blEnvoyer({ files: [new File([new Uint8Array([37, 80, 68, 70])], 'bon.pdf', { type: 'application/pdf' })], value: '' }); }, four);
}

export const tests = [
  {
    name: 'Réception — fournisseur frais : température obligatoire, hors norme → ce qu\'on a fait ; lot / DLC lus sur le bon',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await envoyer(page, 'four_fuseau');
      const l = await page.evaluate(() => window.__mockDB.ach_lignes);
      assert(l[0].lot === 'L24312' && l[0].dlc === '2026-08-02' && !l[1].dlc, 'lot / dlc lus, date illisible ignorée : ' + JSON.stringify(l));
      let txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('Contrôle à réception') && txt.includes('+4 °C maximum') && txt.includes('Camion propre et froid') && txt.includes('Lot'), txt);
      await page.evaluate(async () => { document.getElementById('bl-note').value = 'livré à 7h'; await blValider(true); });
      let d = await page.evaluate(() => window.__mockDB.ach_documents[0]);
      assert(d.statut === 'a_pointer', 'sans température, pas de pointage');
      assert((await page.evaluate(() => document.getElementById('bl-note').value)) === 'livré à 7h', 'la note tapée reste');
      await page.evaluate(() => blRecepTemp('7,5'));
      txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('hors norme') && txt.includes('Qu\'avez-vous fait'), txt);
      await page.evaluate(async () => { await blValider(true); });
      assert((await page.evaluate(() => window.__mockDB.ach_documents[0].statut)) === 'a_pointer', 'hors norme sans réponse : pas de pointage');
      await page.evaluate(() => { blRecepAction('Produits refusés, le reste accepté'); blSetLot(1, 'lot', 'C998'); });
      await page.evaluate(async () => { await blValider(true); });
      d = await page.evaluate(() => window.__mockDB.ach_documents[0]);
      assert(d.statut === 'pointe' && d.recep_type === 'frais' && d.recep_temp === 7.5 && d.recep_hors === true && d.recep_camion === true && d.recep_action === 'Produits refusés, le reste accepté' && d.note === 'livré à 7h', JSON.stringify(d));
      assert((await page.evaluate(() => window.__mockDB.ach_lignes[1].lot)) === 'C998', 'lot tapé à la main');
      txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('🌡️ 7,5 °C'), 'température dans la liste des bons : ' + txt);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Réception — fournisseur sans contrôle : bloc fermé ; ouvert à la main en surgelé, 18 → −18, camion « Non » = hors norme',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await envoyer(page, 'four_suire');
      let txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('Il y a du frais ou du surgelé') && !txt.includes('Camion propre'), txt);
      await page.evaluate(() => { blRecepActiver(true); blRecepType('surgele'); blRecepTemp('18'); });
      txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('✓ bon') && (await page.evaluate(() => blEd.r.temp)) === -18, txt);
      await page.evaluate(() => blRecepOuiNon('camion', false));
      txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('Qu\'avez-vous fait'), 'camion pas conforme = réponse demandée');
      await page.evaluate(async () => { blRecepAction('Fournisseur prévenu'); await blValider(true); });
      const d = await page.evaluate(() => window.__mockDB.ach_documents[0]);
      assert(d.statut === 'pointe' && d.recep_type === 'surgele' && d.recep_temp === -18 && d.recep_hors === true && d.recep_camion === false, JSON.stringify(d));
      await page.close();
    },
  },
  {
    name: 'Réception — BackOffice → 🧼 Hygiène : réceptions de la semaine, détail du jour, feuille A4, réglage des fournisseurs',
    fn: async (ctx) => {
      const d = makeDB();
      d.hy_appareils = []; d.hy_taches = []; d.hy_produits = []; d.hy_ouverts = []; d.hy_releves = []; d.hy_faits = [];
      d.ach_fournisseurs = [{ id: 'four_fuseau', nom: 'Fuseau', actif: true, controle_froid: 'frais' }, { id: 'four_dgf', nom: 'DGF Touraine', actif: true, controle_froid: null }];
      d.ach_documents = [
        { id: 31, type: 'bon_livraison', site: 'tours', fournisseur_id: 'four_fuseau', numero: '1553133', statut: 'pointe', pointe_par: 'Zora', saisi_le: '2026-07-21T05:10:00Z', pointe_le: '2026-07-21T05:20:00Z',
          recep_type: 'frais', recep_temp: 7.5, recep_hors: true, recep_camion: true, recep_emballage: true, recep_action: 'Produits refusés, le reste accepté', lecture: {} },
        { id: 32, type: 'bon_livraison', site: 'tours', fournisseur_id: 'four_dgf', statut: 'pointe', saisi_le: '2026-07-21T06:00:00Z', lecture: {} },
      ];
      d.ach_lignes = [{ id: 1, document_id: 31, libelle: 'COULE D\'OEUF', qte: 4, lot: 'L24312', dlc: '2026-08-02' }];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page);
      await enterBoutique(page, 'backoffice');
      await page.evaluate(() => setVue('hygiene_admin'));
      await page.waitForFunction(() => document.querySelector('.hy-tbl'));
      let txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Réceptions contrôlées (frais / surgelé) · 1, dont 1 hors norme') && txt.includes('Fuseau') && txt.includes('+7,5 °C') && txt.includes('lot L24312 DLC 02/08') && !txt.includes('DGF Touraine,'), txt);
      await page.evaluate(() => hyAdminJour('tours', '2026-07-21'));
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('📦 Fuseau · bon n° 1553133') && txt.includes('Produits refusés'), txt);
      const a4 = await page.evaluate(() => hyAdminRegistreHtml());
      assert(a4.includes('Contrôle à réception') && a4.includes('Tours') && a4.includes('L24312') && a4.includes('Produits refusés'), 'feuille A4');
      await page.evaluate(() => { hyA.vue = 'regl'; renderHygieneAdmin(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Contrôle à réception · fournisseurs') && txt.includes('DGF Touraine'), txt);
      await page.evaluate(async () => { await hyAdminFroid('four_dgf', 'mixte'); });
      assert((await page.evaluate(() => window.__mockDB.ach_fournisseurs.find((x) => x.id === 'four_dgf').controle_froid)) === 'mixte', 'réglage enregistré');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
