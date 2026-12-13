// Edge Function : lire-facture (v20.379, 13/12/2026)
// Lit une FACTURE fournisseur (photo ou PDF) et renvoie en-tête + lignes structurées.
// Réservée aux comptes BackOffice / maître (session vérifiée ici, sinon 403).
// La clé Anthropic vient du secret ANTHROPIC_API_KEY (déjà réglé pour rapid-worker) : jamais exposée au front.
// Rien n'est écrit en base ici : l'écran 🧾 Factures montre la lecture, Phil corrige et valide.

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODEL = "claude-opus-5-5";

const str = { type: ["string", "null"] };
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
          "ingredient_id", "contenance", "contenance_unite", "ignore", "confiance"],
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
          contenance_unite: { type: ["string", "null"], enum: ["kg", "g", "L", "cl", "pièce", null] },
          ignore: { type: "boolean" },
          confiance: { type: "string", enum: ["haute", "moyenne", "basse"] },
        },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // 1. Qui appelle ? Seulement une session BackOffice / maître.
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!);
    const u = jwt ? await sb.auth.getUser(jwt) : null;
    const compte = String(u?.data?.user?.email || "").split("@")[0];
    if (compte !== "backoffice" && compte !== "master") return json({ error: "Réservé au BackOffice" }, 403);

    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "Clé API manquante côté serveur (secret ANTHROPIC_API_KEY)" }, 500);
    const body = await req.json();
    const { fichier, mimeType, matieres, fournisseurs } = body;
    if (!fichier) return json({ error: "Aucun fichier reçu" }, 400);
    return await lireFacture(String(fichier), String(mimeType || "image/jpeg"), matieres || [], fournisseurs || []);
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

async function lireFacture(data: string, mimeType: string, matieres: any[], fournisseurs: any[]) {
  const catalogue = matieres
    .map((m: any) => `- id="${m.id}" · ${m.nom}${m.unite ? ` (${m.unite})` : ""}${m.code ? ` · code fournisseur="${m.code}"` : ""}`)
    .join("\n");
  const prompt = `Tu lis une facture de fournisseur pour une boulangerie-pâtisserie artisanale française (Les Blés de Demain).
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
Ne sont PAS des lignes : les mentions de lot, DDM, DLC, DLUO, « Qte= », la composition détaillée d'un article (« MILLET 25% »), les horaires de livraison, les titres de bon de livraison ou de commande, « rupture », « montant de commande », les sous-totaux, le relevé des factures précédentes.
- confiance : "basse" quand la ligne est mal lisible ou que tu as dû deviner un chiffre.

N'invente rien : un chiffre illisible vaut null. Ne recopie pas deux fois une ligne présente sur deux pages.
Dans "remarques", une phrase courte si quelque chose cloche (page coupée, totaux qui ne tombent pas juste, plusieurs factures sur le même document), sinon null.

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

  if (msg.stop_reason === "refusal") return json({ error: "Lecture refusée par l'IA. Saisis cette facture à la main." }, 422);
  if (msg.stop_reason === "max_tokens") return json({ error: "Facture trop longue pour une seule lecture : envoie-la en plusieurs morceaux (pages)." }, 422);
  const txt = (msg.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  let out: any;
  try { out = JSON.parse(txt); } catch { return json({ error: "Lecture impossible (réponse illisible)" }, 502); }
  return json({ ok: true, lecture: out, modele: msg.model, usage: msg.usage });
}

function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
}
