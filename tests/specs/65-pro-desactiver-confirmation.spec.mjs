/* ============================================================
   v20.365 — Couper un pro (bouton ON/OFF de BackOffice → Pros) demande confirmation
   (06/12/2026 : Kami coupé d'un appui par erreur, la page client affichait « Compte temporairement inactif »).
   Remettre sur ON reste en un appui.
   ============================================================ */
import { preparePage, gotoApp, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.pros = [{ id: 'kami', tenant_id: T, nom: 'Kami', actif: true, boutique_principale: 'local', contacts: [], jours_livraison: {}, catalogue_restreint: null, prix_speciaux: {}, template_items: [], sources_par_categorie: {} }];
  return d;
}

export const tests = [
  {
    name: 'ON → OFF : confirmation demandée (refus = rien ne change, accord = coupé) ; OFF → ON : sans question',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      const r = await page.evaluate(async () => {
        window.renderAdminPros = () => {};
        await loadAdminPros();
        const actif = () => window.__mockDB.pros.find((p) => p.id === 'kami').actif;
        let q = 0, msg = '';
        window.confirm = (m) => { q++; msg = m; return false; };
        await togglePro('kami'); const apresRefus = actif();
        window.confirm = (m) => { q++; return true; };
        await togglePro('kami'); const apresAccord = actif();
        window.confirm = () => { q++; return false; };
        await togglePro('kami'); const apresOn = actif();
        return { apresRefus, apresAccord, apresOn, q, msg };
      });
      assert(r.apresRefus === true, 'refus : Kami reste actif ' + JSON.stringify(r));
      assert(r.apresAccord === false, 'accord : Kami coupé ' + JSON.stringify(r));
      assert(r.apresOn === true && r.q === 2, 'remise sur ON sans question ' + JSON.stringify(r));
      assert(/Kami/.test(r.msg) && /lien/.test(r.msg), 'le message nomme le pro et le lien : ' + r.msg);
      await page.close();
    },
  },
];
