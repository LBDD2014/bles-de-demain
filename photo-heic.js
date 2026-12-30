// v20.459 — Photos lisibles partout (Phil, 30/12/2026 : photo d'iPhone refusée depuis un PC Windows)
// Une photo → JPEG de 2400 px au plus. Une photo d'iPhone (HEIC) que l'appareil ne sait pas ouvrir est convertie ici
// (heic-to.js, 3 Mo, chargé seulement à ce moment-là). Un PDF passe tel quel. Une image illisible = erreur claire,
// jamais envoyée à la lecture. Chargé par index-cloud-test.html et fiches.html.
async function photoEntete(file) { return new Uint8Array(await file.slice(0, 16).arrayBuffer()); }
function photoTexte(o, a, b) { return String.fromCharCode.apply(null, o.slice(a, b)); }
function photoEstHeicOctets(o) { return photoTexte(o, 4, 8) === 'ftyp' && /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(photoTexte(o, 8, 12)); }
function photoDessiner(blob, max, q) {
  return new Promise(function(ok, ko) {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = function() {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(function(b) { if (b) ok(b); else ko(new Error('photo illisible')); }, 'image/jpeg', q);
    };
    img.onerror = function() { URL.revokeObjectURL(url); ko(new Error('photo illisible')); };
    img.src = url;
  });
}
let _photoHeicCharge = null;
function photoHeicCharger() {
  if (window.HeicTo) return Promise.resolve();
  if (!_photoHeicCharge) _photoHeicCharge = new Promise(function(ok, ko) {
    const s = document.createElement('script'); s.src = 'heic-to.js?v=1.6.7'; s.onload = ok;
    s.onerror = function() { _photoHeicCharge = null; s.remove(); ko(new Error('photo d\'iPhone pas convertie : vérifie la connexion internet et recommence')); };
    document.head.appendChild(s);
  });
  return _photoHeicCharge;
}
async function photoReduire(file, max, q) {
  max = max || 2400; q = q || 0.85;
  const o = await photoEntete(file);
  if (photoTexte(o, 0, 4) === '%PDF' || file.type === 'application/pdf') return file.type === 'application/pdf' ? file : new Blob([file], { type: 'application/pdf' });
  try { return await photoDessiner(file, max, q); } catch (e) {}   // Safari ouvre le HEIC tout seul
  if (!photoEstHeicOctets(o)) throw new Error('ce fichier n\'est pas une photo lisible (JPEG, PNG, photo d\'iPhone ou PDF)');
  await photoHeicCharger();
  let jpg;
  try { jpg = await window.HeicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }); }
  catch (e) { throw new Error('photo d\'iPhone impossible à convertir : fais une capture d\'écran de la photo et envoie-la'); }
  return photoDessiner(jpg, max, q);
}
