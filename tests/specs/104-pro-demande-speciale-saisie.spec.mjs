/* v20.443 — « Demande spéciale / Hors catalogue » d'une commande pro (Phil, 28/12/2026) : « je ne peux pas taper
   d'une traite, il faut que je clique à chaque fois ». Le formulaire se redessinait à chaque lettre.
   Vrai clavier, base factice, rien vers Supabase. */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';

export const tests = [
  {
    name: 'Commande pro — la demande hors catalogue se tape d\'une traite au clavier, et elle est enregistrée',
    fn: async (ctx) => {
      const d = makeDB();
      d.pros = [{ id: 'dakota', tenant_id: TENANT_ID, nom: 'Dakota Chambray', actif: true, boutique_principale: 'local', groupe: null, contacts: [], jours_livraison: {}, catalogue_restreint: null }];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'backoffice');
      await page.evaluate(() => setVue('pros'));
      await page.waitForFunction(() => /🚑 Dépannage/.test(document.getElementById('main-content').textContent));
      await page.evaluate(() => { openProDepannage(); handleProOrderField('pro_id', 'dakota'); });
      await page.waitForTimeout(300);
      const zone = 'textarea[placeholder^="Ex: 2 rouleaux"]';
      const texte = '2 rouleaux de feuilletage\net 6 mini burgers';
      await page.click(zone);
      await page.keyboard.type(texte);   // un seul clic, puis tout au clavier
      const r = await page.evaluate((z) => ({ val: document.querySelector(z).value, focus: document.activeElement === document.querySelector(z), draft: proOrderDraft.notes }), zone);
      assert(r.val === texte && r.focus && r.draft === texte, 'saisie : ' + JSON.stringify(r));
      await page.evaluate(() => saveProOrder());
      await page.waitForTimeout(400);
      const notes = await page.evaluate(() => window.__mockDB.pro_orders.map((o) => o.notes).join('|'));
      assert(notes.includes(texte), 'note enregistrée : ' + notes);
      await page.close();
    },
  },
];
