/* ============================================================
   v20.364 — Prix de vente sur la fiche produit (02/12/2026, fichier « liste produits.xlsx » de Phil) :
   · hors carte : choisir un produit à prix « pièce » met son prix sur la ligne (modifiable) ; au kg → rappel « X € / kg », pas de prix auto
   · BackOffice → Produits : case « vente » + unité, enregistrées dans products.prix_vente / prix_vente_unite
   Base factice. Horloge : mercredi 22/07/2026 10h00.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';

function db() {
  const d = makeDB();
  d.products.find((p) => p.id === 'vt_trad').prix_vente = 1.2;
  Object.assign(d.products.find((p) => p.id === 'vt_fou'), { prix_vente: 16, prix_vente_unite: 'kg' });
  return d;
}
async function ouvrir(ctx, site) {
  const page = await preparePage(ctx, { db: db() });
  await gotoApp(page);
  await enterBoutique(page, site);
  return page;
}

export const tests = [
  {
    name: 'Hors carte — Tradition (1,20 € pièce) : prix posé tout seul, total affiché ; Fougasse (16 €/kg) : pas de prix, rappel « 16,00 € / kg »',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'veigne');
      const r = await page.evaluate(async () => {
        await setVue('specials'); openNewSpecialOrder();
        specialSearchPick('vt_trad'); specialSearchPick('vt_trad'); specialSearchPick('vt_fou');
        renderSpecials();
        const btns = Array.from(document.querySelectorAll('.sp-px-btn')).map((b) => b.textContent.trim());
        return { items: specialFormDraft.items.map((it) => [it.product_id, it.qty, it.unit_price]), btns,
          hint: Array.from(document.querySelectorAll('.sp-px-hint')).map((h) => h.textContent.trim()),
          total: (document.querySelector('.sp-total-l') || {}).textContent || '' };
      });
      assert(r.items[0][0] === 'vt_trad' && r.items[0][2] === 1.2 && String(r.items[0][1]) === '2', 'Tradition : prix 1,20 de la fiche, qté 2 : ' + JSON.stringify(r.items));
      assert(r.items[1][0] === 'vt_fou' && r.items[1][2] == null, 'Fougasse au kg : pas de prix auto : ' + JSON.stringify(r.items));
      assert(r.btns[0].indexOf('1,20 €') !== -1 && r.btns[1] === '€ prix', 'boutons prix : ' + r.btns.join(' | '));
      assert(r.hint.length === 1 && /16,00 € \/ kg/.test(r.hint[0]), 'rappel au kg : ' + r.hint.join('|'));
      assert(/2,40 €/.test(r.total.replace(/\s+/g, ' ')), 'total 2 × 1,20 : ' + r.total);
      await page.close();
    },
  },
  {
    name: 'BackOffice → Produits — case « vente » pré-remplie, un prix tapé et une unité choisie sont enregistrés dans la fiche',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'veigne');
      const r = await page.evaluate(async () => {
        currentBoutique = 'backoffice'; await loadAdminProducts(); renderAdminProducts();
        const row = Array.from(document.querySelectorAll('.admin-row')).find((el) => /Tradition/.test(el.textContent) && el.querySelector('.admin-prix-vente'));
        const inp = row.querySelector('.admin-prix-vente .admin-prix'); const avant = inp.value;
        await upsertProductPrixVente('vt_trad', '1,35'); await upsertProductPrixVenteUnite('vt_fou', '100g');
        const t = window.__mockDB.products.find((p) => p.id === 'vt_trad'), f = window.__mockDB.products.find((p) => p.id === 'vt_fou');
        return { avant, unites: Array.from(row.querySelectorAll('.admin-prix-unite option')).map((o) => o.value), prix: t.prix_vente, unite: f.prix_vente_unite,
          enMemoire: products.find((p) => p.id === 'vt_trad').prix_vente };
      });
      assert(r.avant === '1,2', 'case pré-remplie : ' + r.avant);
      assert(r.unites.join(',') === 'piece,kg,100g', 'unités : ' + r.unites.join(','));
      assert(r.prix === 1.35 && r.unite === '100g' && r.enMemoire === 1.35, 'enregistré en base et en mémoire : ' + JSON.stringify(r));
      await page.close();
    },
  },
];
