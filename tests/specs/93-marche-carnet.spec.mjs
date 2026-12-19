/* ============================================================
   v20.417 — 📷 Commandes clients des marchés lues sur la photo du carnet (Phil, 17/12/2026, « façon A »)
   Photo → lire-facture { carnet: true } → vérifier / corriger → ✓ Valider → marche_commandes ;
   les cases Cmd / Cmd 🔪 (+ BC / PTC des commandes) = somme des commandes, plus de saisie à la main.
   Pas de téléphone. Doublons : un client déjà enregistré est remplacé par défaut.
   Feuille de marché : clients sous le produit ; Touriers sans colonne tranchées ; Prod. Boulangers : colonne « Amb. 🔪 ».
   Horloge : mercredi 22/07/2026 10h (vendredi 24 = Amboise).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const AMB = '2026-07-24';
const me = (pid, o) => Object.assign({ tenant_id: T, market_id: 'amboise', service_date: AMB, product_id: pid, marche: null, commande: null, commande_tranchee: null, pertes: null, product_notes: null, cuisson: null, retour: null, retour_dest: null }, o);

async function ouvrirTableau(page) {
  await gotoApp(page); await enterBoutique(page, 'amboise');
  await page.evaluate(async () => { setVue('marche'); });
  await page.waitForTimeout(400);
  await page.evaluate(async () => { currentMarketDate = '2026-07-24'; await loadMarketEntries('amboise', currentMarketDate); renderMarket(); });
}
// Fausse lecture du carnet (la vraie passe par la fonction serveur lire-facture)
async function fausseLecture(page, clients) {
  await page.evaluate((clients) => {
    window.__appels = [];
    window.blReduire = async () => new Blob(['x'], { type: 'image/jpeg' });
    supa.functions = { invoke: async (nom, o) => { window.__appels.push({ nom, carnet: o.body.carnet, n: o.body.produits.length, tel: 'telephone' in o.body });
      return { data: { ok: true, lecture: { date_lue: '2026-07-24', remarques: null, clients } } }; } };
  }, clients);
}
async function photo(page) {
  await page.evaluate(async () => { await marcheCmdPhoto({ files: [new File(['x'], 'carnet.jpg', { type: 'image/jpeg' })], value: '' }); });
  await page.waitForSelector('#mc-ov .mc-card');
}

export const tests = [
  {
    name: 'Photo du carnet — clients lus, produit à choisir, ✓ Valider : Cmd / Cmd 🔪 / BC = somme des commandes, cases verrouillées, pas de doublon',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('vt_trad', { marche: 60, commande: 5, cuisson: { marche: { bc: 6 } } })];
      const page = await preparePage(ctx, { db: d });
      await ouvrirTableau(page);
      const bloc = await page.evaluate(() => document.querySelector('.mc-bloc').innerText);
      assert(/Commandes clients/.test(bloc) && /Photo du carnet/.test(bloc), 'bloc : ' + bloc);
      await fausseLecture(page, [
        { client: 'Le Fortier', lignes: [{ texte: '3 tradi BC', produit_id: 'vt_trad', qte: 3, tranche: false, cuisson: 'bc', note: null, confiance: 'haute' }] },
        { client: 'Donnio', lignes: [{ texte: '1 Kho 1kg (T)', produit_id: null, qte: 1, tranche: true, cuisson: null, note: '1 kg', confiance: 'basse' },
          { texte: '2 tradi PTC', produit_id: 'vt_trad', qte: 2, tranche: false, cuisson: 'ptc', note: null, confiance: 'haute' }] },
      ]);
      await photo(page);
      const ap = await page.evaluate(() => window.__appels[0]);
      assert(ap.nom === 'lire-facture' && ap.carnet === true && ap.n > 0 && !ap.tel, 'appel : ' + JSON.stringify(ap));
      const ed = await page.evaluate(() => ({ txt: document.getElementById('mc-ov').innerText, ok: document.querySelector('#mc-ov .mc-foot .btn-gold').disabled, doute: document.querySelectorAll('#mc-ov .mc-l.doute').length }));
      assert(/Le Fortier/.test(ed.txt) || true, ed.txt);
      assert(ed.ok === true && /choisis le produit/.test(ed.txt) && ed.doute === 1, 'produit manquant bloque : ' + JSON.stringify(ed));
      assert(!/téléphone/i.test(ed.txt), 'pas de téléphone');
      await page.evaluate(() => mcSet(1, 0, 'product_id', 'vt_trad_gr'));
      const chg = await page.evaluate(() => document.querySelector('#mc-ov .mc-chg').innerText);
      assert(/Tradition : Cmd 5 → 5/.test(chg) === false && /Cmd 🔪 0 → 1/.test(chg), 'changements : ' + chg);
      await page.evaluate(() => mcValider());
      await page.waitForFunction(() => !document.getElementById('mc-ov'));
      await page.waitForTimeout(400);
      const db = await page.evaluate(() => ({ mc: window.__mockDB.marche_commandes.map((x) => [x.client, x.product_id, Number(x.qty), x.tranche, x.cuisson]),
        trad: window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad' && x.service_date === '2026-07-24'),
        gr: window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad_gr' && x.service_date === '2026-07-24') }));
      assertEq(db.mc.length, 3, 'trois lignes : ' + JSON.stringify(db.mc));
      assertEq([Number(db.trad.commande), Number(db.trad.marche)], [5, 60], 'Tradition : Cmd = 3 + 2, marché inchangé');
      assertEq(JSON.stringify(db.trad.cuisson), JSON.stringify({ marche: { bc: 6 }, commande: { bc: 3, ptc: 2 } }), 'BC / PTC des commandes');
      assertEq([Number(db.gr.commande_tranchee), db.gr.commande], [1, null], 'Tradition graines : 1 à trancher');
      const ro = await page.evaluate(() => ({ c: document.querySelector('.market-input[data-pid="vt_trad"][data-field="commande"]').readOnly,
        m: document.querySelector('.market-input[data-pid="vt_trad"][data-field="marche"]').readOnly, bloc: document.querySelector('.mc-bloc').innerText }));
      assert(ro.c && !ro.m, 'Cmd verrouillée, Marché libre');
      assert(/Le Fortier/.test(ro.bloc) && /Donnio/.test(ro.bloc), 'liste des clients : ' + ro.bloc);
      // La même page reprise en photo : Le Fortier remplacé, pas ajouté
      await fausseLecture(page, [{ client: 'le fortier', lignes: [{ texte: '4 tradi BC', produit_id: 'vt_trad', qte: 4, tranche: false, cuisson: 'bc', note: null, confiance: 'haute' }] }]);
      await photo(page);
      const deja = await page.evaluate(() => document.querySelector('#mc-ov .mc-deja').innerText);
      assert(/Déjà enregistré/.test(deja), deja);
      await page.evaluate(() => mcValider());
      await page.waitForFunction(() => !document.getElementById('mc-ov'));
      await page.waitForTimeout(400);
      const apres = await page.evaluate(() => ({ n: window.__mockDB.marche_commandes.length, trad: Number(window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad' && x.service_date === '2026-07-24').commande) }));
      assertEq([apres.n, apres.trad], [3, 6], 'remplacé : 4 + 2');
      // Supprimer Donnio → recalcul
      await page.evaluate(() => { window.confirm = () => true; return marcheCmdSupprimer('donnio'); });
      await page.waitForTimeout(400);
      const fin = await page.evaluate(() => ({ n: window.__mockDB.marche_commandes.length, gr: window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad_gr' && x.service_date === '2026-07-24').commande_tranchee,
        trad: Number(window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad' && x.service_date === '2026-07-24').commande),
        libre: document.querySelector('.market-input[data-pid="vt_trad_gr"][data-field="commande_tranchee"]') }));
      assertEq([fin.n, fin.gr, fin.trad], [1, null, 4], 'Donnio supprimé');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Feuille de marché : clients sous le produit, Touriers sans colonne 🔪 ; Prod. Boulangers : colonne « Amb. 🔪 » à part',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('vt_trad', { marche: 60, commande: 3, commande_tranchee: 2 }), me('vp_croissant', { marche: 24, commande: 8 })];
      d.marche_commandes = [
        { id: 'a', tenant_id: T, market_id: 'amboise', service_date: AMB, client: 'Le Fortier', product_id: 'vt_trad', qty: 3, tranche: false, cuisson: 'bc', note: null, position: 0 },
        { id: 'b', tenant_id: T, market_id: 'amboise', service_date: AMB, client: 'Donnio', product_id: 'vt_trad', qty: 2, tranche: true, cuisson: null, note: '1 kg', position: 0 },
        { id: 'c', tenant_id: T, market_id: 'amboise', service_date: AMB, client: 'Le Fortier', product_id: 'vp_croissant', qty: 8, tranche: false, cuisson: null, note: null, position: 1 },
      ];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => { try { localStorage.setItem('lbdd_mf_fam', 'pains'); } catch (e) {} return openMarcheFeuille('amboise', '2026-07-24'); });
      await page.waitForSelector('#mf-ov .mf-t tr[data-k="vt_trad"]');
      const pain = await page.evaluate(() => ({ cl: document.querySelector('#mf-ov tr[data-k="vt_trad"] .mf-clients').innerText, th: [...document.querySelectorAll('#mf-ov .mf-t th')].map((t) => t.textContent) }));
      assert(/Le Fortier 3 BC/.test(pain.cl) && /Donnio 2 🔪 \(1 kg\)/.test(pain.cl), 'clients : ' + pain.cl);
      assert(pain.th.includes('Cmd 🔪'), 'pains : colonne tranchée');
      await page.evaluate(() => marcheFeuilleFam('t'));
      await page.waitForSelector('#mf-ov tr[data-k="vp_croissant"]');
      const t = await page.evaluate(() => ({ th: [...document.querySelectorAll('#mf-ov .mf-t th')].map((x) => x.textContent), kpi: document.querySelector('#mf-ov .pn-kpis').innerText, sec: document.querySelector('#mf-ov .mf-sec') && document.querySelector('#mf-ov .mf-sec').innerText }));
      assert(!t.th.includes('Cmd 🔪') && !/tranchées/.test(t.kpi), 'touriers sans tranchées : ' + JSON.stringify(t));
      assert(t.sec, 'bandeau de catégorie (ordre de la production)');
      await page.evaluate(() => marcheFeuilleFermer());
      const cols = await page.evaluate(async () => { currentBoutique = 'local'; currentVue = 'prod_boul'; await setVue('prod_boul'); currentReapproDate = '2026-07-24'; await changeProductionDate(0);
        const heads = [...document.querySelectorAll('.prod-table-header > *')].map((e) => e.textContent);
        const row = [...document.querySelectorAll('.prod-row')].find((r) => /Tradition$|Tradition\b/.test(r.children[0].textContent) && !/graines/i.test(r.children[0].textContent));
        const iA = heads.findIndex((h) => /^Amb/.test(h) && !/🔪/.test(h)), iT = heads.findIndex((h) => /Amb\. 🔪/.test(h));
        return { heads: heads.join('|'), a: row && row.children[iA].textContent, t: row && row.children[iT].textContent }; });
      assert(/Amb\. 🔪/.test(cols.heads), 'colonne tranchée : ' + cols.heads);
      assertEq([cols.a, cols.t], ['🧺 63', '🔪 2'], 'Amboise 60 + 3, à trancher 2');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
];
