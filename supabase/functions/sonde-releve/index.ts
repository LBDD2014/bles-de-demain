// Edge Function : sonde-releve (v20.385, 14/12/2026) — 🧼 Hygiène, étape 3 : sondes connectées
// Deux façons d'appeler (réglage « Verify JWT » : OFF, chaque appel porte sa propre clé) :
//  1. Un boîtier Shelly (programme copié depuis BackOffice → 🧼 Hygiène → Réglages), toutes les 5 minutes :
//     { site, cle, boitier, mesures: [{ id: 100, t: 3.2 }, …] } ; cle = hy_config 'sonde_cle_<site>'.
//     → hy_sondes (dernière mesure), hors_depuis, relevé « sonde » du matin (dès 7h) et du soir (dès 18h) dans hy_releves.
//  2. La veille (pg_cron toutes les 5 minutes, en-tête x-lbdd-secret = hy_config 'veille_secret') :
//     hors norme depuis plus de N minutes → alerte ntfy ; sonde muette → alerte ntfy (une par site) ; retour à la normale.
// Les alertes partent sur l'appli ntfy (sujet hy_config 'ntfy_topic', serveur ntfy.sh, gratuit, sans compte).

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SITES: Record<string, string> = { local: "Le Local", veigne: "Veigné", tours: "Tours", "saint-avertin": "St-Avertin" };
const sb = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const db = sb();
    const cfg = await config(db);
    const body = await req.json().catch(() => ({}));
    const secret = req.headers.get("x-lbdd-secret");
    if (secret) {
      if (!cfg.veille_secret || secret !== cfg.veille_secret) return json({ error: "refusé" }, 403);
      return json(await veille(db, cfg));
    }
    const site = String(body.site || "");
    if (!SITES[site] || !body.cle || body.cle !== cfg["sonde_cle_" + site]) return json({ error: "clé du site refusée" }, 403);
    return json(await releve(db, site, String(body.boitier || ""), body.mesures || []));
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

async function config(db: any): Promise<Record<string, string>> {
  const r = await db.from("hy_config").select("cle,valeur");
  if (r.error) throw new Error("hy_config : " + r.error.message);
  const o: Record<string, string> = {};
  (r.data || []).forEach((x: any) => { o[x.cle] = x.valeur; });
  return o;
}
function hors(a: any, t: number) { return (a.t_min != null && t < +a.t_min) || (a.t_max != null && t > +a.t_max); }
function paris(d: Date) { // { h, jour } à l'heure de Paris
  const p = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(d);
  const g = (k: string) => (p.find((x) => x.type === k) || { value: "" }).value;
  return { h: +g("hour") % 24, jour: g("year") + "-" + g("month") + "-" + g("day") };
}
function hm(iso: string | Date) { return new Date(iso).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).replace(":", "h"); }
function temp(t: any) { const x = +t; return (x > 0 ? "+" : x < 0 ? "−" : "") + String(Math.abs(Math.round(x * 10) / 10)).replace(".", ",") + " °C"; }
function limite(a: any) {
  if (a.t_min != null && a.t_max != null) return "entre " + temp(a.t_min) + " et " + temp(a.t_max);
  return a.t_max != null ? temp(a.t_max) + " maximum" : a.t_min != null ? temp(a.t_min) + " minimum" : "pas de limite";
}

// ------------------------------------------------------------------ 1. mesures d'un boîtier
async function releve(db: any, site: string, boitier: string, mesures: any[]) {
  if (!boitier) return { error: "boîtier inconnu" };
  const now = new Date(), P = paris(now);
  const apps = ((await db.from("hy_appareils").select("*").eq("site", site).eq("sonde_boitier", boitier).eq("actif", true)).data || []);
  const anciens = ((await db.from("hy_sondes").select("*").eq("boitier", boitier)).data || []);
  let n = 0;
  for (const m of mesures.slice(0, 10)) {
    const capteur = parseInt(m.id, 10), t = +m.t;
    if (!isFinite(capteur) || m.t == null || !isFinite(t) || t < -60 || t > 80) continue;
    const a = apps.find((x: any) => +x.sonde_capteur === capteur);
    const av = anciens.find((x: any) => +x.capteur === capteur);
    const h = a ? hors(a, t) : false;
    const row = { boitier, capteur, site, temp: t, vu_le: now.toISOString(), hors_depuis: h ? (av && av.hors_depuis) || now.toISOString() : null };
    const r = await db.from("hy_sondes").upsert(row, { onConflict: "boitier,capteur" });
    if (r.error) throw new Error("hy_sondes : " + r.error.message);
    n++;
    // registre : un relevé « sonde » le matin (dès 7h, avant 14h) et le soir (dès 18h)
    if (a && ((P.h >= 7 && P.h < 14) || P.h >= 18)) {
      const soir = P.h >= 18;
      const deja = ((await db.from("hy_releves").select("id,pris_le").eq("appareil_id", a.id).eq("source", "sonde").gte("pris_le", new Date(now.getTime() - 20 * 3600e3).toISOString())).data || [])
        .some((x: any) => { const q = paris(new Date(x.pris_le)); return q.jour === P.jour && (q.h >= 14) === soir; });
      if (!deja) await db.from("hy_releves").insert({ site, appareil_id: a.id, temp: t, source: "sonde", par: "📡 sonde", pris_le: now.toISOString(), hors_norme: h });
    }
  }
  return { ok: true, n };
}

// ------------------------------------------------------------------ 2. veille (toutes les 5 minutes)
async function veille(db: any, cfg: Record<string, string>) {
  const now = Date.now();
  const delai = (+cfg.alerte_delai_min || 30) * 60e3, muet = (+cfg.muette_delai_min || 30) * 60e3;
  const apps = ((await db.from("hy_appareils").select("*").not("sonde_boitier", "is", null).eq("actif", true)).data || []);
  if (!apps.length) return { ok: true, rien: true };
  const sondes = ((await db.from("hy_sondes").select("*")).data || []);
  const ouvertes = ((await db.from("hy_alertes").select("*").is("fin", null)).data || []);
  const envois: { site: string; titre: string; texte: string; prio: number; tags: string[] }[] = [];
  const muettes: Record<string, string[]> = {}, revenues: Record<string, string[]> = {};
  for (const a of apps) {
    const s = sondes.find((x: any) => x.boitier === a.sonde_boitier && +x.capteur === +a.sonde_capteur);
    const al = (type: string) => ouvertes.find((x: any) => x.appareil_id === a.id && x.type === type);
    const vu = s && s.vu_le ? new Date(s.vu_le).getTime() : 0;
    // sonde muette (coupure de courant, d'internet, boîtier débranché)
    const aM = al("muette");
    if (!vu || now - vu > muet) {
      if (!aM) {
        await db.from("hy_alertes").insert({ site: a.site, appareil_id: a.id, type: "muette", debut: new Date(vu || now).toISOString(), notifie_le: new Date().toISOString() });
        (muettes[a.site] = muettes[a.site] || []).push(a.nom + (vu ? " (dernière mesure " + hm(new Date(vu)) + (s.temp != null ? ", " + temp(s.temp) : "") + ")" : ""));
      }
      continue; // pas de mesure fraîche : on ne juge pas la température
    }
    if (aM) {
      await db.from("hy_alertes").update({ fin: new Date().toISOString() }).eq("id", aM.id);
      (revenues[a.site] = revenues[a.site] || []).push(a.nom + " " + temp(s.temp));
    }
    // hors norme depuis plus du délai
    const aH = al("hors"), t = +s.temp;
    if (s.hors_depuis && now - new Date(s.hors_depuis).getTime() >= delai) {
      if (!aH) {
        await db.from("hy_alertes").insert({ site: a.site, appareil_id: a.id, type: "hors", debut: s.hors_depuis, temp: t, temp_extreme: t, notifie_le: new Date().toISOString() });
        const min = Math.round((now - new Date(s.hors_depuis).getTime()) / 60e3);
        envois.push({ site: a.site, prio: 5, tags: ["rotating_light"], titre: SITES[a.site] + " · " + a.nom + " à " + temp(t),
          texte: "Hors norme depuis " + (min >= 90 ? Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0") : min + " min") + " (depuis " + hm(s.hors_depuis) + "). Limite : " + limite(a) + "." });
      } else {
        const pire = a.t_max != null && t > +a.t_max ? Math.max(t, +aH.temp_extreme) : Math.min(t, +aH.temp_extreme);
        if (pire !== +aH.temp_extreme) await db.from("hy_alertes").update({ temp_extreme: pire }).eq("id", aH.id);
      }
    } else if (!s.hors_depuis && aH) {
      await db.from("hy_alertes").update({ fin: new Date().toISOString() }).eq("id", aH.id);
      envois.push({ site: a.site, prio: 3, tags: ["white_check_mark"], titre: SITES[a.site] + " · " + a.nom + " revenu à " + temp(t),
        texte: "Alerte de " + hm(aH.debut) + " terminée (pire mesure " + temp(aH.temp_extreme) + "). Pensez à noter ce qui a été fait dans 🧼 Hygiène." });
    }
  }
  Object.keys(muettes).forEach((site) => envois.push({ site, prio: 5, tags: ["satellite_antenna"], titre: SITES[site] + " · sonde" + (muettes[site].length > 1 ? "s" : "") + " muette" + (muettes[site].length > 1 ? "s" : ""),
    texte: "Plus de mesure depuis " + Math.round(muet / 60e3) + " min : " + muettes[site].join(", ") + ". Coupure de courant ou d'internet ? Allez vérifier les frigos." }));
  Object.keys(revenues).forEach((site) => envois.push({ site, prio: 3, tags: ["white_check_mark"], titre: SITES[site] + " · les sondes répondent à nouveau", texte: revenues[site].join(", ") + "." }));
  for (const e of envois) await ntfy(cfg.ntfy_topic, e.titre, e.texte, e.prio, e.tags);
  return { ok: true, envois: envois.length };
}

async function ntfy(topic: string, title: string, message: string, priority: number, tags: string[]) {
  if (!topic) return;
  try {
    await fetch("https://ntfy.sh/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic, title, message, priority, tags }) });
  } catch (_) { /* une alerte qui ne part pas repartira au prochain épisode */ }
}
