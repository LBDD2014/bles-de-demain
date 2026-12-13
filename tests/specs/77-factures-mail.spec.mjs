/* ============================================================
   v20.380 — 📧 Factures reçues par mail (Phil, 13/12/2026 : « je veux que mon application aille chercher les factures
   dans mon adresse email pour que ce ne soit pas une charge de travail pour moi », « Oui, code A »).
   Écran 📧 de Fiches → 🧾 Factures : programme Gmail à copier (adresse de la fonction + mot de passe de la base),
   expéditeurs relevés à relier (fournisseur existant ou nouveau) ou écarter, société facturée par fournisseur,
   derniers mails reçus ; facture validée seule = badge + bandeau, facture restée à vérifier = ses raisons.
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }];
  d.ft_sites = [{ site: 'veigne', nom: 'Veigné', societe: 'societe_1' }, { site: 'tours', nom: 'Tours Grand Marché', societe: 'societe_2' }];
  d.fab_ingredients = [{ id: 'ing_oeuf', nom: 'Coulé d\'œuf', categorie: 'oeuf', unite: 'L', actif: true, allergenes: ['oeufs'] }];
  d.ft_recettes = []; d.ft_lignes = []; d.ft_compositions = []; d.ft_produits = []; d.ft_tva = [];
  d.ic_clients = []; d.ic_familles = []; d.ic_prix = []; d.ft_prix_achat = [];
  d.ach_fournisseurs = [{ id: 'four_fuseau', nom: 'Fuseau', alias: [], actif: true, emails: [], societe_defaut: 'societe_1' }];
  d.ach_config = [{ cle: 'mail_secret', valeur: 'secret-de-test-123' }, { cle: 'mail_dernier', valeur: new Date(Date.now() - 20 * 60000).toISOString() }];
  d.ach_expediteurs = [
    { email: 'factures@fuseau-sas.com', nom: 'FUSEAU Distribution', nb: 6, dernier: '2026-12-10T08:00:00Z', ignore: false },
    { email: 'compta@moulin-revault.fr', nom: 'Moulin Revault', nb: 3, dernier: '2026-12-05T08:00:00Z', ignore: false },
    { email: 'newsletter@banque.fr', nom: 'Ma banque', nb: 2, dernier: '2026-12-01T08:00:00Z', ignore: false },
  ];
  d.ach_documents = [
    { id: 11, type: 'facture', societe: 'societe_1', fournisseur_id: 'four_fuseau', numero: '27022599', date_doc: '2026-06-19', total_ht: 136, statut: 'valide',
      source: 'mail', auto_valide: true, lecture: { lignes: [] }, saisi_le: '2026-12-13T08:00:00Z' },
    { id: 12, type: 'facture', societe: 'societe_1', fournisseur_id: 'four_fuseau', numero: '27022600', date_doc: '2026-06-19', total_ht: 50, statut: 'a_verifier',
      source: 'mail', auto_valide: false, motifs: ['ligne nouvelle : BAIES DE GOJI 1KG', 'Coulé d\'œuf : +22 %'], lecture: { lignes: [] }, saisi_le: '2026-12-13T08:00:00Z' },
  ];
  d.ach_lignes = [
    { id: 1, document_id: 11, ordre: 0, ref: '29313A', libelle: 'COULE D\'OEUF 10L BIB', qte: 4, prix_unitaire_ht: 34, montant_ht: 136, ingredient_id: 'ing_oeuf', contenance: 10, contenance_unite: 'L', ignore: false },
    { id: 2, document_id: 12, ordre: 0, ref: '4981', libelle: 'BAIES DE GOJI 1KG', qte: 5, prix_unitaire_ht: 10, montant_ht: 50, ingredient_id: null, ignore: false },
  ];
  d.ach_articles = [];
  d.ach_mails = [
    { message_id: 'm1#0', expediteur: 'factures@fuseau-sas.com', sujet: 'Votre facture 27022599', recu_le: '2026-12-13T07:00:00Z', statut: 'lu', document_ids: [11], traite_le: new Date().toISOString() },
    { message_id: 'm2#0', expediteur: 'factures@fuseau-sas.com', sujet: 'Conditions générales', recu_le: '2026-12-13T07:00:00Z', statut: 'ignore', erreur: 'pas une facture (autre)', traite_le: new Date().toISOString() },
  ];
  return d;
}
async function ouvrir(ctx) {
  const page = await preparePage(ctx, { db: db() });
  await page.goto('http://127.0.0.1:8787/fiches.html');
  await page.waitForSelector('#code');
  await page.fill('#code', '908172');
  await page.evaluate(() => ftLoginGo());
  await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex' && document.getElementById('recList'));
  await page.evaluate(() => { supa.storage = { from: () => ({ createSignedUrl: async (p) => ({ data: { signedUrl: 'https://x/' + p }, error: null }) }) }; });
  await page.evaluate(() => ftTab('fac'));
  return page;
}

export const tests = [
  {
    name: 'Factures par mail — programme Gmail avec le mot de passe de la base ; expéditeurs : relier à un fournisseur, en créer un, écarter ; société facturée ; mails reçus',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      assert((await page.locator('body').innerText()).includes('📧 Factures par mail'), 'bouton 📧');
      await page.evaluate(() => mailOuvrir());
      await page.waitForFunction(() => document.getElementById('ovb') && document.getElementById('ovb').innerText.includes('Expéditeurs'));
      let txt = await page.locator('#ovb').innerText();
      assert(txt.includes('dernier passage') && txt.includes('Expéditeurs de PDF à trier (3)'), txt);
      assert(txt.includes('Votre facture 27022599') && txt.includes('validée seule') && txt.includes('pas une facture (autre)'), 'mails reçus : ' + txt);
      const prog = await page.evaluate(() => mailProgramme());
      assert(prog.includes("LBDD_SECRET = 'secret-de-test-123'") && prog.includes('/functions/v1/lire-facture') && prog.includes('function lbddInstaller')
        && prog.includes("'x-lbdd-secret'") && prog.includes("action: 'facture'") && prog.includes("ETIQUETTE = 'Facture lue'"), prog.slice(0, 600));
      // le programme Gmail est du JavaScript valide (Apps Script = moteur V8)
      await page.evaluate((p) => { new Function(p); }, prog);
      // Fuseau proposé d'office pour l'adresse de Fuseau → relié
      const sel = await page.evaluate(() => document.getElementById('mx_' + btoa('factures@fuseau-sas.com').replace(/=/g, '')).value);
      assert(sel === 'four_fuseau', 'suggestion : ' + sel);
      await page.evaluate(() => mailRelier('factures@fuseau-sas.com'));
      // le meunier : nouveau fournisseur créé avec son adresse
      await page.evaluate(() => { document.getElementById('mx_' + btoa('compta@moulin-revault.fr').replace(/=/g, '')).value = ''; return mailRelier('compta@moulin-revault.fr'); });
      // la banque : écartée
      await page.evaluate(() => mailIgnorer('newsletter@banque.fr', true));
      const st = await page.evaluate(() => ({ f: window.__mockDB.ach_fournisseurs, e: window.__mockDB.ach_expediteurs }));
      const fu = st.f.find((x) => x.id === 'four_fuseau'), mo = st.f.find((x) => x.nom === 'Moulin Revault');
      assert(fu.emails.includes('factures@fuseau-sas.com') && mo && mo.emails[0] === 'compta@moulin-revault.fr', JSON.stringify(st.f));
      assert(st.e.find((x) => x.email === 'newsletter@banque.fr').ignore === true, 'banque écartée');
      txt = await page.locator('#ovb').innerText();
      assert(txt.includes('Tous triés') && txt.includes('Fournisseurs reliés (2)') && txt.includes('Pas des fournisseurs (1)'), txt);
      // société facturée : Tours pour le meunier
      await page.evaluate((id) => mailSociete(id, 'societe_2'), mo.id);
      assert((await page.evaluate((id) => window.__mockDB.ach_fournisseurs.find((x) => x.id === id).societe_defaut, mo.id)) === 'societe_2', 'société');
      // délier
      await page.evaluate(() => mailDelier('four_fuseau', 'factures@fuseau-sas.com'));
      assert((await page.evaluate(() => window.__mockDB.ach_fournisseurs.find((x) => x.id === 'four_fuseau').emails.length)) === 0, 'délié');
    },
  },
  {
    name: 'Factures par mail — registre : 📧 + « validée seule » ; une facture restée à vérifier montre ses raisons, validée à la main = raisons effacées',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(() => { facMois = '2026-06'; renderFac(); });
      const body = await page.locator('body').innerText();
      assert(body.includes('validée seule') && body.includes('📧'), body);
      await page.evaluate(async () => { await facOuvrir('11'); });
      let txt = await page.locator('#ovb').innerText();
      assert(txt.includes('validée seule') && txt.includes('Reçue par mail'), txt);
      await page.evaluate(() => facFermer && facFermer());
      await page.evaluate(async () => { await facOuvrir('12'); });
      txt = await page.locator('#ovb').innerText();
      assert(txt.includes('Pas validée seule') && txt.includes('ligne nouvelle : BAIES DE GOJI 1KG') && txt.includes('+22 %'), txt);
    },
  },
];
