/* v20.459 — Photo du carnet : photo d'iPhone (HEIC) convertie sur PC, photo à côté des commandes, pages lues ensemble,
   🔄 Relire sans reprendre la photo, produits hors marché proposés à la lecture. Horloge : mercredi 22/07/2026 10h. */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';
const HEIC = 'AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAABhW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAOVpcHJwAAAAxGlwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAcGh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAIkIBAQNwAAADALAAAAMAAAMAHqAUIEHBj4h7kWVTcCAgYAiiAAEACUQBwGFyyEBTJAAAABlpcG1hAAAAAAAAAAEAAQaBAgMFhoQAAAAeaWxvYwAAAABEAAABAAEAAAABAAABuQAAACMAAAABbWRhdAAAAAAAAAAzAAAAHygBr6LGR+xl1b8uRN77NL//4ciMwMfQPmdzkjTboVg=';
async function tableau(ctx) {
  const d = makeDB(); d.market_entries = [];
  const p0 = d.products.find((p) => p.id === 'vt_trad'); if (p0) p0.marches = ['amboise'];
  const page = await preparePage(ctx, { db: d });
  await gotoApp(page); await enterBoutique(page, 'amboise');
  await page.evaluate(async () => { setVue('marche'); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => { currentMarketDate = '2026-07-24'; await loadMarketEntries('amboise', currentMarketDate); renderMarket(); });
  return page;
}
const JPG = `const c=document.createElement('canvas');c.width=600;c.height=800;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,800);x.fillStyle='#000';x.font='40px serif';x.fillText('Le carnet',40,80);const jpg=await new Promise(o=>c.toBlob(o,'image/jpeg'));`;

export const tests = [
  {
    name: 'Photo d\'iPhone (HEIC) : convertie en JPEG même quand le navigateur ne sait pas l\'ouvrir ; fichier illisible refusé clairement ; PDF intact',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: makeDB() });
      await gotoApp(page);
      const r = await page.evaluate(async (b64) => {
        const o = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), out = { avant: !!window.HeicTo };
        for (const type of ['image/heic', '']) { // Windows ne donne pas toujours le type
          const b = await blReduire(new File([o], 'IMG_1.HEIC', { type })), e = new Uint8Array(await b.slice(0, 3).arrayBuffer());
          const im = await createImageBitmap(b); out['t_' + type] = [b.type, e[0], e[1], im.width, im.height];
        }
        out.apres = !!window.HeicTo;
        try { await blReduire(new File(['pas une image'], 'x.jpg', { type: 'image/jpeg' })); out.err = null; } catch (e) { out.err = e.message; }
        out.pdf = (await blReduire(new File(['%PDF-1.4 x'], 'a.pdf', { type: '' }))).type;
        return out;
      }, HEIC);
      assertEq(r['t_image/heic'], ['image/jpeg', 255, 216, 64, 64], 'HEIC → JPEG');
      assertEq(r.t_, ['image/jpeg', 255, 216, 64, 64], 'HEIC sans type → JPEG');
      assert(!r.avant && r.apres, 'convertisseur chargé seulement au besoin');
      assert(/pas une photo lisible/.test(r.err || ''), 'illisible : ' + r.err);
      assertEq(r.pdf, 'application/pdf', 'PDF');
      await page.close();
    }
  },
  {
    name: 'Deux pages : photo à côté, une page ratée → message clair et 🔄 Relire (l\'autre page reste corrigée), produits hors marché proposés',
    fn: async (ctx) => {
      const page = await tableau(ctx);
      await page.evaluate(async (js) => {
        const jpg = await (new Function('return (async()=>{' + js + 'return jpg;})()'))();
        window.__n = 0; window.__enCours = 0; window.__max = 0; window.__prods = null;
        supa.functions = { invoke: async (nom, o) => {
          const k = ++window.__n; window.__prods = o.body.produits; window.__enCours++; window.__max = Math.max(window.__max, window.__enCours);
          await new Promise((r) => setTimeout(r, 60)); window.__enCours--;
          if (k === 2) return { data: null, error: { message: 'non-2xx', context: { json: async () => ({ error: '400 Could not process image (error_code: media_processing_failed)' }) } } };
          return { data: { ok: true, lecture: { date_lue: null, remarques: null, clients: [{ client: k === 1 ? 'Donnio' : 'Le Fortier', lignes: [{ texte: '2 tradi', produit_id: 'vt_trad', qte: 2, tranche: false, cuisson: null, note: null, confiance: 'haute' }] }] } } };
        } };
        await marcheCmdPhoto({ files: [new File([jpg], 'a.jpg', { type: 'image/jpeg' }), new File([jpg], 'b.jpg', { type: 'image/jpeg' })], value: '' });
      }, JPG);
      const a = await page.evaluate(() => { const ph = document.querySelector('#mc-ov .mc-ph').getBoundingClientRect(), dr = document.querySelector('#mc-ov .mc-droite').getBoundingClientRect(), im = document.querySelector('#mc-ov .mc-ph-vue img');
        return { max: window.__max, txt: document.getElementById('mc-ov').innerText, noms: [...document.querySelectorAll('#mc-ov .mc-nom')].map((x) => x.value), cote: ph.right <= dr.left, vw: innerWidth, img: im && im.naturalWidth,
          foot: document.querySelector('#mc-ov .mc-foot').closest('.mc-droite') !== null, prods: window.__prods }; });
      assertEq(a.max, 2, 'pages lues en même temps');
      assert(/Page 2 : la photo n'a pas pu être ouverte/.test(a.txt), 'message : ' + a.txt.slice(0, 400));
      assertEq(a.noms, ['Donnio'], 'page 1 lue');
      assert(a.img === 600 && a.foot && (a.vw <= 700 || a.cote), 'photo affichée à côté : ' + JSON.stringify([a.img, a.cote, a.vw]));
      const trad = a.prods.find((p) => p.id === 'vt_trad'), autre = a.prods.find((p) => p.note);
      assert(trad && !trad.note && autre && /pas vendu d'habitude/.test(autre.note), 'produits : ' + JSON.stringify(a.prods.slice(0, 4)));
      const poids = await page.evaluate(() => [mcNotePoids('', '1 mathis 1kg BC', 'vt_trad'), mcNotePoids('1 kg', '1 Kho 1kg', 'vt_trad'), mcNotePoids('entier', '600 g mathis', null), mcNotePoids('7 cm', 'fruité 7 cm', 'vt_trad'), mcNotePoids('', '3 grands pains', null)]);
      assertEq(poids, ['1 kg', '1 kg', '600 g · entier', '7 cm', ''], 'poids gardé dans la précision');
      assertEq(new Set(a.prods.map((p) => p.nom)).size, a.prods.length, 'pas de nom en double');
      await page.evaluate(() => { mcQte(0, 0, 1); mcZoom(0.5); return mcRelire(1); });
      const b = await page.evaluate(() => ({ noms: mcEd.clients.map((c) => [c.client, c.lignes[0].qty, c.page]), warn: document.querySelectorAll('#mc-ov .pn-warn').length, w: document.querySelector('#mc-ov .mc-ph-vue img').style.width }));
      assertEq(b.noms, [['Donnio', 3, 0], ['Le Fortier', 2, 1]], 'correction gardée, page 2 ajoutée');
      assertEq([b.warn, b.w], [0, '150%'], 'plus d\'erreur, zoom gardé');
      await page.evaluate(() => mcValider());
      await page.waitForFunction(() => !document.getElementById('mc-ov'));
      const n = await page.evaluate(() => window.__mockDB.marche_commandes.map((x) => [x.client, Number(x.qty)]));
      assertEq(n, [['Donnio', 3], ['Le Fortier', 2]], 'enregistré');
      // Annuler pendant la lecture : rien ne se rouvre
      await page.evaluate(async (js) => { const jpg = await (new Function('return (async()=>{' + js + 'return jpg;})()'))(); const p = marcheCmdPhoto({ files: [new File([jpg], 'a.jpg', { type: 'image/jpeg' })], value: '' }); mcFermer(); await p; }, JPG);
      assert(await page.evaluate(() => !document.getElementById('mc-ov')), 'fermé');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
];
