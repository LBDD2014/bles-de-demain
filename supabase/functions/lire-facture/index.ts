// Edge Function : lire-facture (v20.379 → v20.384, 13-14/12/2026 ; v20.384 : lot et date limite lus par article)
// Trois façons d'appeler :
//  1. Depuis l'écran 🧾 Factures (session BackOffice / maître vérifiée, sinon 403) : lit une facture (photo ou PDF)
//     et renvoie en-tête + lignes ; rien n'est écrit, Phil vérifie et valide à l'écran.
//  2. Depuis le programme Gmail de Phil (v20.380, en-tête x-lbdd-secret = ach_config.mail_secret) : reçoit les factures
//     des fournisseurs reconnus par leur adresse, les range, les lit et les VALIDE SEULES si tout va bien
//     (lignes déjà apprises, total juste, pas d'écart > 15 %) ; sinon « à vérifier » avec les raisons (motifs).
//  3. (v20.381) Depuis la tablette d'une boutique (local, veigne, tours, saint-avertin) avec { bon: true } : lit un BON DE
//     LIVRAISON photographié à la réception (lignes + quantités livrées), rien n'est écrit ici.
//  4. (v20.417) Depuis n'importe quelle tablette de l'équipe avec { carnet: true } : lit la PAGE DU CARNET des commandes
//     clients d'un marché (client : produits + BC / PTC / (T) tranché) et rapproche chaque produit de la liste du marché
//     envoyée par l'app ; rien n'est écrit ici, l'équipe vérifie et valide à l'écran.
// La clé Anthropic vient du secret ANTHROPIC_API_KEY : jamais exposée au front. Réglage « Verify JWT » : OFF.

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODEL = "claude-opus-5-5";

// 14/12 : l'API limite à 16 champs « peut être vide » ; les textes sont donc toujours des chaînes ("" = absent, remis à null après lecture)
const str = { type: "string" };
const nb = { type: ["number", "null"] };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["type_document", "fournisseur", "client", "livraison", "bons_livraison", "numero", "date", "total_ht", "total_tva", "total_ttc", "lignes", "remarques"],
  properties: {
    type_document: { type: "string", enum: ["facture", "avoir", "bon_livraison", "autre"] },
    fournisseur: str,
    client: str,
    livraison: str,
    bons_livraison: { type: "array", items: { type: "string" } },
    numero: str,
    date: str,
    total_ht: nb,
    total_tva: nb,
    total_ttc: nb,
    remarques: str,
    lignes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ref", "libelle", "qte", "unite_facture", "prix_unitaire_ht", "montant_ht", "tva_pct",
          "ingredient_id", "contenance", "contenance_unite", "ignore", "confiance", "lot", "dlc"],
        properties: {
          ref: str,
          libelle: str,
          qte: nb,
          unite_facture: str,
          prix_unitaire_ht: nb,
          montant_ht: nb,
          tva_pct: nb,
          ingredient_id: str,
          contenance: nb,
          contenance_unite: { type: "string", enum: ["kg", "g", "L", "cl", "pièce", ""] },
          ignore: { type: "boolean" },
          confiance: { type: "string", enum: ["haute", "moyenne", "basse"] },
          lot: str,
          dlc: str,
        },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // 0. Le programme Gmail (mot de passe partagé, comparé à celui de la base)
    const secret = req.headers.get("x-lbdd-secret");
    if (secret) {
      const sb = admin();
      const c = await sb.from("ach_config").select("valeur").eq("cle", "mail_secret").maybeSingle();
      if (!c.data?.valeur || c.data.valeur !== secret) return json({ error: "Mot de passe du programme Gmail refusé" }, 403);
      return await modeMail(await req.json(), sb);
    }
    // 1. Qui appelle ? Une session BackOffice / maître, ou une boutique pour un bon de livraison.
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!);
    const u = jwt ? await sb.auth.getUser(jwt) : null;
    const compte = String(u?.data?.user?.email || "").split("@")[0];
    const body = await req.json();
    const boutique = ["local", "veigne", "tours", "saint-avertin"].includes(compte);
    if (body && body.carnet === true) { // v20.417 — carnet des commandes du marché : tout compte de l'équipe
      if (!["local", "veigne", "tours", "saint-avertin", "marche", "livreur", "backoffice", "master"].includes(compte)) return json({ error: "Connecte la tablette avec le code de l'équipe pour lire le carnet" }, 403);
      if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "Clé API manquante côté serveur (secret ANTHROPIC_API_KEY)" }, 500);
      if (!body.fichier) return json({ error: "Aucune photo reçue" }, 400);
      const c = await lectureCarnet(String(body.fichier), String(body.mimeType || "image/jpeg"), body.produits || [], String(body.marche || ""), String(body.date || ""));
      return c.erreur ? json({ error: c.erreur }, c.status || 422) : json({ ok: true, lecture: c.lecture, modele: c.modele, usage: c.usage });
    }
    if (compte !== "backoffice" && compte !== "master" && !(boutique && body && body.bon === true)) return json({ error: "Réservé au BackOffice" }, 403);

    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "Clé API manquante côté serveur (secret ANTHROPIC_API_KEY)" }, 500);
    const { fichier, mimeType, matieres, fournisseurs } = body;
    if (!fichier) return json({ error: "Aucun fichier reçu" }, 400);
    const r = await lecture(String(fichier), String(mimeType || "image/jpeg"), matieres || [], fournisseurs || [], body.bon === true);
    return r.erreur ? json({ error: r.erreur }, r.status || 422) : json({ ok: true, lecture: r.lecture, modele: r.modele, usage: r.usage });
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

async function lecture(data: string, mimeType: string, matieres: any[], fournisseurs: any[], bon = false): Promise<any> {
  const catalogue = matieres
    .map((m: any) => `- id="${m.id}" · ${m.nom}${m.unite ? ` (${m.unite})` : ""}${m.code ? ` · code fournisseur="${m.code}"` : ""}`)
    .join("\n");
  const prompt = (bon ? `C'EST UN BON DE LIVRAISON, photographié à la réception de la marchandise : les quantités livrées comptent avant tout, les prix sont souvent absents (null). Numéro = numéro du bon de livraison. type_document = "bon_livraison" (ou "facture" si c'est en réalité une facture).

` : "") + `Tu lis une facture de fournisseur pour une boulangerie-pâtisserie artisanale française (Les Blés de Demain).
Le but : connaître le prix d'achat de chaque matière première, pour calculer le coût des recettes.

En-tête : type de document, nom du fournisseur, nom du client facturé, lieu de livraison (nom et ville de l'adresse de livraison si elle diffère de la facturation, sinon null), numéros des bons de livraison repris sur la facture (liste, vide s'il n'y en a pas), numéro, date (AAAA-MM-JJ).
Totaux HT / TVA / TTC = ceux de CETTE facture (« total de la facture », « net à payer »), jamais le cumul ou le relevé d'autres factures imprimé en bas de page.

Une entrée dans "lignes" par ligne d'article de la facture, dans l'ordre :
- ref : code article du fournisseur s'il y en a un ; libelle : le libellé tel qu'écrit.
- qte : quantité facturée ; unite_facture : l'unité de cette quantité telle qu'écrite (colis, sac, carton, kg, L, pièce…).
- prix_unitaire_ht : prix HT d'UNE unité facturée, remises de ligne déduites. Règle : qte × prix_unitaire_ht = montant_ht. Si la facture donne le prix à la bouteille ou à la pièce alors que la quantité est en packs ou en colis (colonne conditionnement : « pack 24 », « COND' 24 »), prends prix_unitaire_ht = montant_ht ÷ qte. Dans le doute, montant_ht ÷ qte.
- montant_ht : montant HT de la ligne ; tva_pct : taux de TVA de la ligne (5.5, 10, 20…).
- contenance + contenance_unite : ce que contient UNE unité facturée, dans l'unité de la matière. « Farine T65 sac 25 kg », 2 sacs : contenance 25, kg. « Beurre 10 × 1 kg », 1 colis : contenance 10, kg. « Œufs plateau de 30 » : 30, pièce. Facturé au kg : contenance 1, kg. Une colonne conditionnement (« COND' ») avec un tarif au kilo ou au litre donne la contenance : « MELANGE 5 GRAINES 25KG », COND' 25, 1 sac, tarif 2,204 €/kilo, montant 55,10 → qte 1, prix_unitaire_ht 55,10, contenance 25, kg ; « COULE D'OEUF 10L BIB », COND' 10, quantité 4, 3,40 €/litre, montant 136 → qte 4, prix_unitaire_ht 34, contenance 10, L. Seulement si c'est écrit ou évident d'après le libellé, sinon null.
- ingredient_id : l'id de la matière du catalogue ci-dessous qui correspond, si tu en es sûr, sinon null. Un même produit sous une autre marque ou un autre conditionnement correspond quand même (« Beurre doux 82 % plaque 2 kg » = Beurre).
- ignore : true pour ce qui n'est pas un article acheté : frais de port, consignes et déconsignes, éco-participation, taxe sucre et autres taxes, remise globale. Une taxe imprimée sous un article (« Taxe : taxe sucre … ») est une ligne à part avec son montant, ignore true, libellé « Taxe sucre – » + l'article.
- lot : numéro de lot de l'article s'il est imprimé (« Lot : 24312 », « L. A1234 »), sinon null ; dlc : sa date limite (DLC, DDM, DLUO, « à consommer jusqu'au », « à consommer de préférence avant ») au format AAAA-MM-JJ, sinon null. Plusieurs lots pour un même article : lot = les numéros séparés par « / », dlc = la plus proche.
Ne sont PAS des lignes : les mentions de lot, DDM, DLC, DLUO (reportées dans lot / dlc de l'article concerné), « Qte= », la composition détaillée d'un article (« MILLET 25% »), les horaires de livraison, les titres de bon de livraison ou de commande, « rupture », « montant de commande », les sous-totaux, le relevé des factures précédentes.
- confiance : "basse" quand la ligne est mal lisible ou que tu as dû deviner un chiffre.

N'invente rien : un chiffre illisible vaut null ; un texte absent ou illisible vaut "" (chaîne vide), jamais null. Ne recopie pas deux fois une ligne présente sur deux pages.
Dans "remarques", une phrase courte si quelque chose cloche (page coupée, totaux qui ne tombent pas juste, plusieurs factures sur le même document), sinon "" (vide).

Fournisseurs déjà connus : ${fournisseurs.map((f: any) => f.nom).join(", ") || "(aucun)"}.
CATALOGUE des matières :
${catalogue || "(vide : ingredient_id à null partout)"}`;

  const doc = mimeType === "application/pdf"
    ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
    : { type: "image" as const, source: { type: "base64" as const, media_type: mimeType as "image/jpeg", data } };

  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: [doc, { type: "text", text: prompt }] }],
  } as any);
  const msg: any = await stream.finalMessage();

  if (msg.stop_reason === "refusal") return { erreur: "Lecture refusée par l'IA. Saisis cette facture à la main.", status: 422 };
  if (msg.stop_reason === "max_tokens") return { erreur: "Facture trop longue pour une seule lecture : envoie-la en plusieurs morceaux (pages).", status: 422 };
  const txt = (msg.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  try { return { lecture: videsEnNull(JSON.parse(txt)), modele: msg.model, usage: msg.usage }; }
  catch { return { erreur: "Lecture impossible (réponse illisible)", status: 502 }; }
}

// ===================== v20.417 — carnet des commandes d'un marché =====================
const SCHEMA_CARNET = {
  type: "object",
  additionalProperties: false,
  required: ["date_lue", "clients", "remarques"],
  properties: {
    date_lue: str,
    remarques: str,
    clients: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["client", "lignes"],
        properties: {
          client: str,
          lignes: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["texte", "produit_id", "qte", "tranche", "cuisson", "note", "confiance"],
              properties: {
                texte: str,
                produit_id: str,
                qte: nb,
                tranche: { type: "boolean" },
                cuisson: { type: "string", enum: ["bc", "ptc", ""] },
                note: str,
                confiance: { type: "string", enum: ["haute", "moyenne", "basse"] },
              },
            },
          },
        },
      },
    },
  },
};

async function lectureCarnet(data: string, mimeType: string, produits: any[], marche: string, date: string): Promise<any> {
  const catalogue = produits.map((p: any) => `- id="${p.id}" · ${p.nom}${p.note ? ` (${p.note})` : ""}`).join("\n");
  const prompt = `Tu lis la photo d'une page de carnet : les commandes que les clients d'un marché ont passées la semaine d'avant, pour une boulangerie artisanale française (Les Blés de Demain). Marché : ${marche || "?"}, jour : ${date || "?"}.
Chaque ligne du carnet = un client (nom souligné ou suivi de « : »), puis ce qu'il commande. Une ligne peut contenir plusieurs produits séparés par « + ».

Pour chaque client, une entrée dans "clients" : client = le nom tel qu'écrit (« Le Fortier », « J-F », « Michel »).
Pour chaque produit commandé par ce client, une entrée dans "lignes" :
- texte : ce qui est écrit pour ce produit, recopié (« 3 blés anciens BC », « 7 T. de fruité »).
- qte : le nombre de pièces (le chiffre devant le produit). « 1 kg d'intégral », « 700 g intégral » = 1 pièce (le poids dit quelle fiche choisir). « 7 T. de fruité », « 7 cm de fruité » = 1 morceau : qte 1, note « 7 tranches » ou « 7 cm ».
- produit_id : l'id du produit de la liste ci-dessous qui correspond. Le poids choisit la fiche : « Mathis 1 kg » ≠ « Mathis 1,5 kg », « intégral 700 g » = la fiche Intégral 700 g. Abréviations courantes : « Kho » = Khorasan, « Bag. » ou « Bag » = baguette, « p. raisins » = pain aux raisins, « épeautres » sans plus de précision = baguettes épeautre, « petit épeautre » = la fiche Petit Épeautre (500 g). Si aucun produit ne correspond sûrement : "" (vide), l'équipe choisira.
- tranche : true si c'est à trancher : « (T) », « tranché », « tranchés ».
- cuisson : "bc" = « BC » (bien cuit), "ptc" = « PTC » (pas trop cuit), sinon "".
- note : précision à garder pour l'équipe (« 7 cm », « entier », « 7 tranches », un poids sans fiche exacte), sinon "".
- confiance : "basse" si le mot est mal lisible ou si tu as dû deviner le produit ou la quantité.
Les traits de surligneur ou les ratures ne changent rien : recopie la commande. N'invente rien ; un texte absent vaut "".
date_lue = la date écrite en haut de la page au format AAAA-MM-JJ, sinon "". Dans "remarques", une phrase courte si quelque chose cloche, sinon "".

PRODUITS du marché :
${catalogue || "(liste vide : produit_id vide partout)"}`;

  const doc = mimeType === "application/pdf"
    ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
    : { type: "image" as const, source: { type: "base64" as const, media_type: mimeType as "image/jpeg", data } };
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA_CARNET } },
    messages: [{ role: "user", content: [doc, { type: "text", text: prompt }] }],
  } as any);
  const msg: any = await stream.finalMessage();
  if (msg.stop_reason === "refusal") return { erreur: "Lecture refusée. Tape les commandes à la main.", status: 422 };
  if (msg.stop_reason === "max_tokens") return { erreur: "Page trop longue : prends-la en deux photos.", status: 422 };
  const txt = (msg.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  try { return { lecture: videsEnNull(JSON.parse(txt)), modele: msg.model, usage: msg.usage }; }
  catch { return { erreur: "Lecture impossible (réponse illisible)", status: 502 }; }
}

// les textes vides ("") redeviennent null : l'écran et la suite du code attendent null pour « absent »
function videsEnNull(o: any): any {
  if (Array.isArray(o)) return o.map(videsEnNull);
  if (o && typeof o === "object") { const r: any = {}; for (const k of Object.keys(o)) r[k] = k === "bons_livraison" ? o[k] : videsEnNull(o[k]); return r; }
  return typeof o === "string" && o.trim() === "" ? null : o;
}

// ===================== v20.380 — factures reçues par mail (programme Gmail de Phil) =====================
const ECART_MAX = 15; // % : au-delà, la facture reste « à vérifier »
function admin() { return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!); }
// mêmes règles que l'écran (fiches.html : norm, facCle) pour retrouver ce qui a été appris
function norm(s: any) {
  return String(s ?? "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "'").trim();
}
function cleArt(l: any) { const r = norm(l.ref).replace(/\s+/g, ""); return r ? "ref:" + r : "lib:" + norm(l.libelle).replace(/[^a-z0-9]+/g, " ").trim(); }
function unite(u: any) {
  u = String(u || "").toLowerCase().trim(); if (!u) return null;
  if (/^pi[eè]ce/.test(u) || u === "pc" || u === "u") return "pièce";
  if (u === "l" || u === "litre" || u === "litres") return "L";
  return ["kg", "g", "L", "cl", "pièce"].includes(u) ? u : null;
}
function enKg(q: number, u: string) { const x = +q; if (!isFinite(x)) return null;
  switch (String(u || "kg").toLowerCase()) { case "kg": case "l": return x; case "g": return x / 1000; case "cl": return x / 100; default: return null; } }
function parUnite(r: any) { // { kg, piece } comme FTC.prixUnitaire
  const p = +r.prix, q = +r.qte || 1; if (!isFinite(p)) return null;
  if (String(r.unite) === "pièce") { const g = +r.poids_piece_g; return { piece: p / q, kg: g > 0 ? p / (q * g / 1000) : null }; }
  const k = enKg(q, r.unite); return { kg: k ? p / k : null, piece: null };
}
function dateOk(s: any) { s = String(s || "").trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/); if (!m) return null;
  return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2); }
async function tout(sb: any, table: string, sel: string, mod?: (q: any) => any) {
  let out: any[] = [], from = 0;
  for (;;) { let q = sb.from(table).select(sel); if (mod) q = mod(q); const r = await q.range(from, from + 999);
    if (r.error) throw new Error(table + " : " + r.error.message); out = out.concat(r.data || []); if ((r.data || []).length < 1000) break; from += 1000; }
  return out;
}

async function modeMail(b: any, sb: any) {
  const maint = new Date().toISOString();
  await sb.from("ach_config").upsert({ cle: "mail_dernier", valeur: maint, maj_le: maint });
  if (b.action === "config") { // les adresses des fournisseurs : seuls leurs mails sont envoyés
    const f = await tout(sb, "ach_fournisseurs", "emails,actif");
    const emails = [...new Set(f.filter((x) => x.actif !== false).flatMap((x) => x.emails || []).map((e: string) => e.toLowerCase().trim()))];
    return json({ ok: true, emails });
  }
  if (b.action === "expediteurs") { // relevé des expéditeurs de PDF : Phil coche les fournisseurs dans l'app
    const rows = (b.liste || []).filter((x: any) => x && x.email).slice(0, 500).map((x: any) => ({
      email: String(x.email).toLowerCase().trim(), nom: x.nom || null, nb: +x.nb || 0, dernier: x.dernier || null, maj_le: maint }));
    if (rows.length) { const r = await sb.from("ach_expediteurs").upsert(rows, { onConflict: "email" }); if (r.error) return json({ error: r.error.message }, 500); }
    return json({ ok: true, n: rows.length });
  }
  if (b.action === "connus") { // ce qui a déjà été reçu : le programme n'envoie que le reste
    const ids = (b.ids || []).map(String).slice(0, 500);
    const r = ids.length ? await sb.from("ach_mails").select("message_id").in("message_id", ids) : { data: [] };
    return json({ ok: true, connus: (r.data || []).map((x: any) => x.message_id) });
  }
  if (b.action === "facture") return await recevoir(b, sb);
  return json({ error: "action inconnue" }, 400);
}

// une pièce jointe d'un mail = un appel (message_id « <id Gmail>#<n° de la pièce> ») : la lecture tient dans le temps imparti
async function recevoir(b: any, sb: any) {
  const mid = String(b.message_id || ""); if (!mid) return json({ error: "message_id manquant" }, 400);
  const exp = String(b.expediteur || "").toLowerCase().trim();
  const base = { message_id: mid, expediteur: exp, sujet: b.sujet || null, recu_le: b.date || null };
  const deja = await sb.from("ach_mails").select("message_id").eq("message_id", mid).maybeSingle();
  if (deja.data) return json({ ok: true, deja: true });
  const fours = await tout(sb, "ach_fournisseurs", "*");
  const four = fours.find((f) => f.actif !== false && (f.emails || []).map((e: string) => e.toLowerCase().trim()).includes(exp));
  const p = b.piece || {};
  if (!four || !p.data || !/pdf|image\//i.test(p.mime || "")) {
    await sb.from("ach_mails").insert({ ...base, statut: "ignore", erreur: !four ? "expéditeur pas relié à un fournisseur" : "pas de PDF ni de photo" });
    return json({ ok: true, ignore: true });
  }
  const ins = await sb.from("ach_mails").insert({ ...base, statut: "en_cours" });
  if (ins.error) return json({ ok: true, deja: true }); // reçu en même temps par un autre passage
  const travail = traiter(mid, four, p, sb).catch(async (e) => {
    await sb.from("ach_mails").update({ statut: "erreur", erreur: String(e?.message || e), traite_le: new Date().toISOString() }).eq("message_id", mid);
  });
  // la lecture continue après la réponse (le programme Gmail n'attend pas une minute par facture)
  // @ts-ignore EdgeRuntime est fourni par Supabase
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(travail); else await travail;
  return json({ ok: true, recu: true });
}

async function traiter(mid: string, four: any, p: any, sb: any) {
  const soc = four.societe_defaut || "societe_1";
  const mime = /pdf/i.test(p.mime) ? "application/pdf" : String(p.mime);
  const path = `${soc}/${new Date().toISOString().slice(0, 7)}/mail_${mid.replace(/[^A-Za-z0-9_-]/g, "_")}.${mime === "application/pdf" ? "pdf" : "jpg"}`;
  const bytes = Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0));
  const up = await sb.storage.from("achats").upload(path, bytes, { contentType: mime, upsert: true });
  if (up.error) throw new Error("stockage : " + up.error.message);
  const mats = (await tout(sb, "fab_ingredients", "id,nom,unite,code_fournisseur,actif")).filter((m) => m.actif !== false);
  const r = await lecture(p.data, mime, mats.map((m) => ({ id: m.id, nom: m.nom, unite: m.unite, code: m.code_fournisseur })), [{ nom: four.nom }]);
  const fin = async (statut: string, erreur: string | null, ids: any[] = []) =>
    await sb.from("ach_mails").update({ statut, erreur, document_ids: ids.length ? ids : null, traite_le: new Date().toISOString() }).eq("message_id", mid);
  const docBase = { type: "facture", societe: soc, fournisseur_id: four.id, fichier: path, fichier_type: mime, saisi_par: "mail", source: "mail" };
  if (r.erreur) { // gardée, à saisir à la main
    const d = await sb.from("ach_documents").insert({ ...docBase, lecture: { erreur: r.erreur }, statut: "a_verifier", motifs: ["lecture impossible : " + r.erreur] }).select("id").single();
    await fin("erreur", r.erreur, d.data ? [d.data.id] : []); return;
  }
  const lec = r.lecture;
  if (lec.type_document === "bon_livraison" || lec.type_document === "autre") { // conditions de vente, bon de livraison… : pas une facture
    await sb.storage.from("achats").remove([path]); await fin("ignore", "pas une facture (" + lec.type_document + ")"); return;
  }
  const numero = lec.numero || null;
  if (numero) { // le fournisseur renvoie parfois la même facture
    const exist = await tout(sb, "ach_documents", "id,numero", (q) => q.eq("fournisseur_id", four.id));
    const dbl = exist.find((x) => norm(x.numero) === norm(numero));
    if (dbl) { await sb.storage.from("achats").remove([path]); await fin("ignore", "facture n° " + numero + " déjà enregistrée", [dbl.id]); return; }
  }
  const ids = new Set(mats.map((m) => m.id));
  const arts = await tout(sb, "ach_articles", "*", (q) => q.eq("fournisseur_id", four.id));
  const lignes = (lec.lignes || []).map((x: any, i: number) => {
    const l: any = { ordre: i, ref: x.ref || null, libelle: x.libelle || null, qte: x.qte, unite_facture: x.unite_facture || null,
      prix_unitaire_ht: x.prix_unitaire_ht, montant_ht: x.montant_ht, tva_pct: x.tva_pct,
      ingredient_id: x.ingredient_id && ids.has(x.ingredient_id) ? x.ingredient_id : null,
      contenance: x.contenance, contenance_unite: unite(x.contenance_unite), ignore: !!x.ignore };
    if (l.prix_unitaire_ht == null && l.montant_ht != null && +l.qte > 0) l.prix_unitaire_ht = +l.montant_ht / +l.qte;
    const a = arts.find((y) => y.cle === cleArt(l));
    if (a) { l.ingredient_id = a.ingredient_id || null; l.ignore = !!a.ignore; if (a.contenance != null) { l.contenance = a.contenance; l.contenance_unite = a.contenance_unite; } }
    return { l, appris: !!a, confiance: x.confiance };
  });
  // ----- tout va bien ? -----
  const motifs: string[] = [];
  const date = dateOk(lec.date);
  if (lec.type_document === "avoir") motifs.push("c'est un avoir : à regarder");
  if (!date) motifs.push("date pas lue");
  if (!numero) motifs.push("n° de facture pas lu");
  const somme = lignes.reduce((s: number, x: any) => s + (+x.l.montant_ht || 0), 0);
  if (lec.total_ht == null) motifs.push("total HT pas lu");
  else if (Math.abs(somme - +lec.total_ht) > 0.05) motifs.push("les lignes font " + somme.toFixed(2) + " € HT, la facture " + (+lec.total_ht).toFixed(2) + " €");
  if (!lignes.length) motifs.push("aucune ligne lue");
  const matIds = [...new Set(lignes.map((x: any) => x.l.ingredient_id).filter(Boolean))];
  const prixT = matIds.length ? await tout(sb, "ft_prix_achat", "*", (q) => q.eq("societe", soc).in("ingredient_id", matIds)) : [];
  const nouveaux: any[] = [];
  for (const x of lignes) {
    const l = x.l, nom = l.libelle || l.ref || "ligne";
    if (l.ignore && !x.appris) continue; // port, taxe, consigne vus par l'IA : pas de prix, compté dans le total
    if (!x.appris) { motifs.push("ligne nouvelle : " + nom); continue; }
    if (l.ignore || !l.ingredient_id) continue; // apprise comme « pas une matière suivie »
    if (x.confiance === "basse") motifs.push("ligne mal lue : " + nom);
    const pu = l.prix_unitaire_ht == null ? null : +l.prix_unitaire_ht;
    if (pu == null || !isFinite(pu) || !(+l.contenance > 0)) { motifs.push("prix pas calculable : " + nom); continue; }
    const row = { prix: Math.round(pu * 10000) / 10000, qte: +l.contenance, unite: l.contenance_unite || "kg" };
    let cur: any = null;
    prixT.filter((y) => y.ingredient_id === l.ingredient_id).forEach((y) => {
      if (!cur || String(y.date_effet) > String(cur.date_effet) || (String(y.date_effet) === String(cur.date_effet) && (+y.id || 0) >= (+cur.id || 0))) cur = y; });
    if (cur && Math.abs(+cur.prix - row.prix) < 0.005 && Math.abs(+cur.qte - row.qte) < 1e-9 && cur.unite === row.unite) continue; // prix inchangé
    const u = parUnite(row), uc = cur ? parUnite(cur) : null;
    let ecart: number | null = null;
    if (u && uc) { if (u.kg != null && uc.kg) ecart = (u.kg / uc.kg - 1) * 100; else if (u.piece != null && uc.piece) ecart = (u.piece / uc.piece - 1) * 100; }
    if (ecart != null && Math.abs(ecart) > ECART_MAX) motifs.push(nom + " : " + (ecart > 0 ? "+" : "") + Math.round(ecart) + " %");
    nouveaux.push({ ...row, poids_piece_g: row.unite === "pièce" && cur && cur.unite === "pièce" ? cur.poids_piece_g : null,
      societe: soc, ingredient_id: l.ingredient_id, fournisseur: four.nom, date_effet: date, saisi_par: "mail · facture" + (numero ? " " + numero : "") });
  }
  // v20.381 — un bon de cette facture pointé en boutique avec un manquant / un abîmé : jamais validée seule (avoir à demander)
  const nums = (lec.bons_livraison || []).map((n: any) => norm(n).replace(/\s+/g, "")).filter(Boolean);
  if (nums.length) {
    const bons = (await tout(sb, "ach_documents", "id,numero,fournisseur_id", (q) => q.eq("type", "bon_livraison")))
      .filter((b) => (!b.fournisseur_id || b.fournisseur_id === four.id) && nums.includes(norm(b.numero).replace(/\s+/g, "")));
    if (bons.length) {
      const lb = await tout(sb, "ach_lignes", "document_id,libelle,etat", (q) => q.in("document_id", bons.map((b) => b.id)));
      lb.filter((l) => l.etat === "manquant" || l.etat === "abime").forEach((l) => {
        const b = bons.find((x) => x.id === l.document_id);
        motifs.push("bon " + (b && b.numero) + " : " + (l.libelle || "ligne") + (l.etat === "abime" ? " abîmé" : " manquant") + " → avoir à demander");
      });
    }
  }
  const ok = motifs.length === 0, maint = new Date().toISOString();
  const d = await sb.from("ach_documents").insert({ ...docBase, fournisseur_nom: lec.fournisseur || null, numero, date_doc: date,
    total_ht: lec.total_ht, total_tva: lec.total_tva, total_ttc: lec.total_ttc, lecture: { ...lec, modele: r.modele },
    note: lec.remarques || null, statut: ok ? "valide" : "a_verifier", auto_valide: ok, motifs: ok ? null : motifs.slice(0, 12),
    valide_le: ok ? maint : null, valide_par: ok ? "auto" : null }).select("id").single();
  if (d.error) throw new Error("facture : " + d.error.message);
  const rl = await sb.from("ach_lignes").insert(lignes.map((x: any) => ({ ...x.l, document_id: d.data.id })));
  if (rl.error) throw new Error("lignes : " + rl.error.message);
  if (ok && nouveaux.length) { const rp = await sb.from("ft_prix_achat").insert(nouveaux); if (rp.error) throw new Error("prix : " + rp.error.message); }
  await fin("lu", null, [d.data.id]);
}

function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
}
