/* ============================================================
   v20.404 — 🧼 Hygiène : étiquettes par famille et par état (Phil, 16/12/2026 : « classe ça par famille »,
   « les éclairs et la pâtisserie c'est fabriqué, d'autres c'est décongelé le / congelé le / mis sous vide le »,
   approche B + « jours et date modifiables avec un appui long »).
   Date des tests : mercredi 22/07/2026 10h.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';
const iso = (s) => new Date(s).toISOString();

function db() {
  const d = makeDB();
  d.shop_people = [{ id: 1, site: 'veigne', prenom: 'Zora', ordre: 1 }];
  d.hy_appareils = []; d.hy_taches = []; d.hy_releves = []; d.hy_faits = [];
  d.hy_produits = [
    { id: 'p_eclair', site: 'veigne', nom: 'Éclair', jours: 2, famille: 'patisserie', ordre: 1, actif: true,
      etats: [{ action: 'fabrique', duree: 2, unite: 'j' }, { action: 'congele', duree: 90, unite: 'j' }, { action: 'decongele', duree: 24, unite: 'h' }] },
    { id: 'p_beurre', site: null, nom: 'Beurre', jours: 30, famille: 'cremerie', ordre: 2, actif: true, etats: [{ action: 'ouvert', duree: 30, unite: 'j' }] },
    { id: 'p_vieux', site: null, nom: 'Coulis', jours: 3, ordre: 3, actif: true },   // sans la migration : « ouvert », famille Autres
    { id: 'met_pat_ech', site: 'veigne', nom: 'Eclair Chocolat', jours: 2, famille: 'patisserie', metier: 'patissier', product_id: 'ech', ordre: 1001, actif: true,
      etats: [{ action: 'fabrique', duree: 2, unite: 'j' }, { action: 'congele', duree: 90, unite: 'j' }, { action: 'decongele', duree: 1, unite: 'j' }] },
    { id: 'met_tou_cro', site: 'veigne', nom: 'Croissant', jours: 90, famille: 'viennoiserie', metier: 'tourier', ordre: 2001, actif: true,
      etats: [{ action: 'congele', duree: 90, unite: 'j' }, { action: 'decongele', duree: 2, unite: 'j' }] },
  ];
  d.hy_ouverts = [{ id: 701, site: 'veigne', produit_id: 'p_beurre', nom: 'Beurre', action: 'ouvert', jours: 30, ouvert_le: iso('2026-07-20T08:00:00'), limite: '2026-08-19', par: 'Zora', clos_le: null }];
  return d;
}

export const tests = [
  {
    name: 'Hygiène étiquettes — familles, états (fabriqué / décongelé en heures), appui long = date et durée modifiées, étiquette en cours modifiée',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('hygiene'));
      await page.waitForFunction(() => document.querySelector('.hy-tabs'));
      await page.evaluate(() => { window.__printed = []; window.printLabels = (h) => window.__printed.push(h); hy.prenom = 'Zora'; hy.onglet = 'etq'; renderHygiene(); });
      let txt = await page.locator('#main-content').innerText();
      const iCr = txt.indexOf('Crèmerie'), iPat = txt.indexOf('Pâtisserie maison'), iAut = txt.indexOf('Autres');
      assert(iCr > -1 && iPat > iCr && iAut > iPat, 'familles dans l\'ordre : ' + txt);
      assert(txt.includes('Fabriqué 2 j · Congelé 90 j · Décongelé 24 h') && txt.includes('Ouvert 3 j'), txt);
      // un appui : fabriqué (premier état), choix « Décongelé » → 24 h
      await page.evaluate(() => hyOuvrirProduit('p_eclair'));
      let m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Fabriqué le 22/07/2026') && m.includes('VENDREDI 24/07/2026'), m);
      await page.evaluate(() => hySelEtat(2));
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Décongelé le 22/07/2026') && /JEUDI 23\/07\/2026 à 10h/.test(m), m);
      await page.evaluate(async () => { await hyEnregistrerOuvert('p_eclair', true); });
      let o = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.produit_id === 'p_eclair'));
      assert(o && o.action === 'decongele' && o.limite === '2026-07-23' && o.limite_at && o.par === 'Zora', JSON.stringify(o));
      let pr = await page.evaluate(() => window.__printed[0] || '');
      assert(pr.includes('Décongelé le 22/07/2026') && pr.includes('Décongelé · ') && !pr.includes('Ouvert le'), pr);
      // appui long sur un produit : la fenêtre s'ouvre en modification → date d'hier, 5 jours
      const btn = page.locator('.hy-prods button', { hasText: 'Beurre' });
      const bb = await btn.boundingBox();
      await page.mouse.move(bb.x + 10, bb.y + 10); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
      await page.waitForFunction(() => document.querySelector('#hy-modal .hy-ed'));
      await page.evaluate(() => { hySelSet('jour', '2026-07-21'); hySelSet('duree', '5'); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Ouvert le 21/07/2026') && m.includes('DIMANCHE 26/07/2026'), m);
      await page.evaluate(async () => { await hyEnregistrerOuvert('p_beurre', false); });
      o = await page.evaluate(() => window.__mockDB.hy_ouverts.filter((x) => x.produit_id === 'p_beurre').pop());
      assert(o.limite === '2026-07-26' && o.ouvert_le.startsWith('2026-07-21') && o.jours === 5, JSON.stringify(o));
      // la date limite tapée à la main
      await page.evaluate(() => { hyOuvrirProduit('p_vieux', true); hySelSet('limite', '2026-07-30'); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('JEUDI 30/07/2026') && m.includes('Ouvert le'), m);
      await page.evaluate(() => { hySel = null; hyFermer(); });
      // une étiquette en cours modifiée (✏️ / appui long) puis réimprimée
      await page.evaluate(() => hyModifierOuvert('701'));
      await page.evaluate(() => { hySelEtat(0); hySelSet('limite', '2026-07-25'); });
      await page.evaluate(async () => { await hyEnregistrerModif(true); });
      o = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.id === 701));
      assert(o.limite === '2026-07-25' && o.par === 'Zora', JSON.stringify(o));
      pr = await page.evaluate(() => window.__printed.pop() || '');
      assert(pr.includes('Ouvert le 20/07/2026') && pr.includes('SAMEDI 25/07/2026'), pr);
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('décongelé le 22/07') && txt.includes('jusqu\'au 23/07 à 10h'), txt);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Hygiène réglages — famille et états d\'un produit (ajout, durée en heures, retrait), registre avec l\'état',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await page.evaluate(async () => { hyA = null; await openHygieneAdmin(); hyA.vue = 'regl'; hyA.site = 'veigne'; renderHygieneAdmin(); });
      await page.waitForFunction(() => typeof hyA !== 'undefined' && hyA.data);
      await page.evaluate(async () => { await hyAdminEtat('p_beurre', -1, 'ajouter'); });
      let p = await page.evaluate(() => window.__mockDB.hy_produits.find((x) => x.id === 'p_beurre'));
      assert(p.etats.length === 2 && p.etats[1].action === 'fabrique', JSON.stringify(p));
      await page.evaluate(async () => { await hyAdminEtat('p_beurre', 1, 'action', 'sous_vide'); await hyAdminEtat('p_beurre', 1, 'unite', 'h'); await hyAdminEtat('p_beurre', 1, 'duree', '48'); });
      p = await page.evaluate(() => window.__mockDB.hy_produits.find((x) => x.id === 'p_beurre'));
      assert(p.etats[1].action === 'sous_vide' && p.etats[1].unite === 'h' && p.etats[1].duree === 48 && p.jours === 30, JSON.stringify(p));
      await page.evaluate(async () => { await hyAdminEtat('p_beurre', 0, 'retirer'); await hyAdminMaj('hy_produits', 'p_vieux', { famille: 'pates' }); });
      p = await page.evaluate(() => window.__mockDB.hy_produits.find((x) => x.id === 'p_beurre'));
      assert(p.etats.length === 1 && p.etats[0].action === 'sous_vide' && p.jours === 2, JSON.stringify(p));
      const txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Pâtes et préparations') && txt.includes('+ état'), txt);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Hygiène métiers + éphémère — Pâtissier / Tourier filtrent, produit éphémère écrit à la main (gardé ou non), appui long « garder cette durée »',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => { localStorage.removeItem('lbdd_hy_metier'); setVue('hygiene'); });
      await page.waitForFunction(() => document.querySelector('.hy-tabs'));
      await page.evaluate(() => { window.__printed = []; window.printLabels = (h) => window.__printed.push(h); hy.prenom = 'Zora'; hy.onglet = 'etq'; renderHygiene(); });
      let txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Pâtissier') && txt.includes('Tourier') && txt.includes('Beurre') && txt.includes('Eclair Chocolat') && txt.includes('Autre produit'), 'txt : ' + txt);
      await page.evaluate(() => hyChoisirMetier('patissier'));
      txt = await page.locator('.hy-cols > div').first().innerText();
      assert(txt.includes('Eclair Chocolat') && !txt.includes('Beurre') && !txt.includes('Croissant'), 'txt : ' + txt);
      await page.evaluate(() => hyChoisirMetier('tourier'));
      txt = await page.locator('.hy-cols > div').first().innerText();
      assert(txt.includes('Croissant') && !txt.includes('Eclair Chocolat') && txt.includes('Congelé 90 j · Décongelé 2 j'), 'txt : ' + txt);
      // éphémère sans nom → refusé ; avec nom, gardé dans la liste du tourier
      await page.evaluate(() => hyOuvrirLibre());
      let m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Produit éphémère') && m.includes('Garder ce produit dans la liste'), 'modal : ' + m);
      await page.evaluate(async () => { await hyEnregistrerLibre(true); });
      let n = await page.evaluate(() => window.__mockDB.hy_ouverts.length);
      assert(n === 1, 'sans nom : rien ' + n);
      await page.evaluate(async () => { hySelEtat(3); hySelSet('duree', '60'); hySel.garder = true; document.getElementById('hy-libre-nom').value = 'Brioche de Noël'; await hyEnregistrerLibre(true); });
      const pr = await page.evaluate(() => window.__mockDB.hy_produits.find((x) => x.nom === 'Brioche de Noël'));
      assert(pr && pr.site === 'veigne' && pr.metier === 'tourier' && pr.famille === 'viennoiserie' && pr.etats[0].action === 'congele' && pr.etats[0].duree === 60, JSON.stringify(pr));
      const o = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.nom === 'Brioche de Noël'));
      assert(o && o.action === 'congele' && o.limite === '2026-09-20' && o.produit_id === pr.id, JSON.stringify(o));
      const lab = await page.evaluate(() => window.__printed.pop());
      assert(lab && lab.includes('Congelé le 22/07/2026') && lab.includes('Brioche de Noël'), 'étiquette : ' + lab);
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Brioche de Noël'), 'gardé dans la liste : ' + txt);
      // éphémère pas gardé
      await page.evaluate(async () => { hyOuvrirLibre(); document.getElementById('hy-libre-nom').value = 'Tarte du moment'; await hyEnregistrerLibre(false); });
      n = await page.evaluate(() => window.__mockDB.hy_produits.filter((x) => x.nom === 'Tarte du moment').length);
      assert(n === 0, 'pas gardé');
      // appui long sur un produit du site : « garder cette durée »
      await page.evaluate(async () => { hyOuvrirProduit('met_tou_cro', true); hySelEtat(1); hySelSet('duree', '3'); hySel.garderDuree = true; await hyEnregistrerOuvert('met_tou_cro', false); });
      const cro = await page.evaluate(() => window.__mockDB.hy_produits.find((x) => x.id === 'met_tou_cro'));
      assert(cro.etats[1].action === 'decongele' && cro.etats[1].duree === 3 && cro.etats[0].duree === 90, JSON.stringify(cro));
      // produit « tous les sites » : pas de case « garder » (BackOffice)
      await page.evaluate(() => hyOuvrirProduit('p_vieux', true));
      m = await page.locator('#hy-modal').innerText();
      assert(!m.includes('Garder cette durée') && m.includes('BackOffice'), 'modal : ' + m);
      assert(page.__pageErrors.length === 0, 'erreurs : ' + page.__pageErrors.map((e) => e && (e.stack || e.message || JSON.stringify(e))).join(' | '));
      await page.close();
    },
  },
];
