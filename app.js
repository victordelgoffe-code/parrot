'use strict';
// Parrot : prof d'anglais perso. Tout tourne dans le téléphone, 0 serveur.
// Les résultats partent dans un dépôt GitHub privé ; Claude les lit et renouvelle le contenu.

const VERSION = '1.0';
const CLE = 'parrot-v1';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const melanger = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hasard = a => a[Math.floor(Math.random() * a.length)];
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

const IC = {
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  son: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  micro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  retour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>'
};

/* ---------- dates ---------- */
const z2 = n => String(n).padStart(2, '0');
const today = (d = new Date()) => `${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}`;
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };
const ecart = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

/* ---------- état (dans le téléphone) ---------- */
function defaut() {
  return {
    cartes: {}, comp: {}, diag: { parties: [], res: {} }, prio: [], hist: [], file: [],
    reglages: { prenom: '', depot: '', token: '', vitesse: 0.95, voix: '', oral: true }
  };
}
function charger() {
  try { const s = JSON.parse(localStorage.getItem(CLE)); if (s) { const d = defaut(); return { ...d, ...s, reglages: { ...d.reglages, ...s.reglages } }; } } catch (e) { }
  return defaut();
}
let S = charger();
const sauver = () => localStorage.setItem(CLE, JSON.stringify(S));

/* ---------- contenu ---------- */
let C, ITEMS = {}, GRAM = {};
function remplir(q, a) {
  return q.replace(/\s*\([^)]*\)/g, '').replace('___', a).replace(/\s+([?.!,])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
function indexer() {
  for (const [id, th, fr, en, lvl] of C.items)
    ITEMS[id] = { id, th, fr, en: en.split('|'), lvl, k: th === 'verbes' ? 'verbe' : C.phrases.includes(th) ? 'phrase' : 'mot' };
  for (const [id, pt, q, a, lvl, fr] of C.grammaire) {
    const ans = a.split('|');
    GRAM[id] = { id, pt, q, a: ans, lvl, fr, full: remplir(q, ans[0]) };
  }
}
const affEN = it => it.k === 'verbe' ? it.en[0].split(' ').join(' · ') : it.en[0];
const sonEN = it => it.k === 'verbe' ? it.en[0].split(' ').join(', ') : it.en[0].replace(/…/g, '');
const phraseComplete = s => /[.?!]$/.test(s) && !/…/.test(s);

/* ---------- comparaison des réponses ---------- */
function norm(s) {
  s = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘`´]/g, "'");
  s = s.replace(/\bcan't\b/g, 'can not').replace(/\bcannot\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would')
    .replace(/\b(it|that|what|he|she|there|here|who|where|how)'s\b/g, '$1 is').replace(/\blet's\b/g, 'let us');
  return s.replace(/&/g, ' and ').replace(/[^a-z0-9' ]+/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
}
function lev(a, b) {
  if (a === b) return 0;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
const sansArticle = s => s.replace(/^(to|a|an|the) /, '');
function variantes(alts) {
  const out = new Set();
  for (const a of alts) { const n = norm(a); out.add(n); out.add(sansArticle(n)); }
  return [...out];
}
function verifier(rep, alts, tolerance) {
  const r = norm(rep); if (!r) return { ok: false };
  const vs = variantes(alts);
  if (vs.includes(r) || vs.includes(sansArticle(r))) return { ok: true, exact: true };
  if (tolerance) for (const v of vs) {
    const lim = v.length < 5 ? 0 : v.length <= 10 ? 1 : Math.max(2, Math.floor(v.length * 0.08));
    if (lev(r, v) <= lim || lev(sansArticle(r), v) <= lim) return { ok: true, exact: false };
  }
  return { ok: false };
}
const ressemblance = (a, b) => { a = norm(a); b = norm(b); const m = Math.max(a.length, b.length, 1); return 1 - lev(a, b) / m; };

// Mots de la phrase attendue manquants ou faux, surlignés
function diffHTML(att, rep) {
  const mots = att.split(/\s+/), tok = [], prop = [];
  mots.forEach((w, k) => norm(w).split(' ').filter(Boolean).forEach(t => { tok.push(t); prop.push(k); }));
  const b = norm(rep).split(' ').filter(Boolean), n = tok.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = tok[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const bon = new Set(); let i = 0, j = 0;
  while (i < n && j < m) { if (tok[i] === b[j]) { bon.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  const faux = new Set(); tok.forEach((_, k) => { if (!bon.has(k)) faux.add(prop[k]); });
  return mots.map((w, k) => faux.has(k) ? `<mark>${esc(w)}</mark>` : esc(w)).join(' ');
}

/* ---------- voix (lecture et écoute) ---------- */
const TTS = {
  voix: null, liste: [],
  init() {
    if (!('speechSynthesis' in window)) return;
    const choisir = () => {
      TTS.liste = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
      TTS.voix = TTS.liste.find(v => v.name === S.reglages.voix) || TTS.liste.find(v => /en[-_]GB/i.test(v.lang)) || TTS.liste[0] || null;
    };
    choisir(); speechSynthesis.onvoiceschanged = choisir;
  },
  dire(t, lent) {
    if (!('speechSynthesis' in window) || !t) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = TTS.voix ? TTS.voix.lang : 'en-GB'; if (TTS.voix) u.voice = TTS.voix;
    u.rate = lent ? 0.62 : S.reglages.vitesse;
    speechSynthesis.speak(u);
  }
};
function ecouterVoix() {
  return new Promise((ok, non) => {
    const r = new SR(); r.lang = 'en-GB'; r.interimResults = false; r.maxAlternatives = 5;
    let fini = false;
    r.onresult = e => { fini = true; ok([...e.results[0]].map(a => a.transcript)); };
    r.onerror = e => { fini = true; non(e.error); };
    r.onend = () => { if (!fini) ok([]); };
    r.start();
  });
}

/* ---------- révision espacée ---------- */
const INTERVALLES = [0, 1, 2, 4, 7, 15, 30, 60];
function majCarte(id, res) {
  const c = S.cartes[id] || (S.cartes[id] = { b: 0, d: today(), n: 0, r: 0 });
  c.n++;
  if (res >= 1) { c.b = Math.min(c.b + 1, 7); c.r++; c.d = addDays(INTERVALLES[c.b]); }
  else if (res > 0) { c.b = Math.max(c.b, 1); c.d = addDays(1); }
  else { c.b = 1; c.d = addDays(1); }
}
const nbMaitrises = () => Object.values(S.cartes).filter(c => c.b >= 4).length;

/* ---------- compétences ---------- */
function competence(e) {
  if (e.t === 'dictee' || e.t === 'comprendre') return 'co';
  if (e.t === 'dire' || e.t === 'repete') return 'oral';
  if (GRAM[e.id]) return 'gram:' + GRAM[e.id].pt;
  if (ITEMS[e.id]) return 'voc:' + ITEMS[e.id].th;
  return 'autre';
}
function pousserComp(sk, v) { const a = S.comp[sk] || (S.comp[sk] = []); a.push(v); if (a.length > 30) a.shift(); }
function pct(sk) { const a = S.comp[sk]; return a && a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
function libelle(sk) {
  if (sk === 'co') return 'Compréhension orale';
  if (sk === 'oral') return 'Expression orale';
  const [g, k] = sk.split(':');
  return g === 'gram' ? C.points[k] : 'Vocabulaire · ' + C.themes[k][0];
}

/* ---------- construction des séances ---------- */
function phrasesAudio(tout) {
  const p = [];
  for (const g of Object.values(GRAM)) if (!/[.?!] \S/.test(g.full) && (tout || S.cartes[g.id])) p.push({ id: g.id, texte: g.full, fr: g.fr, lvl: g.lvl, grp: g.pt });
  for (const it of Object.values(ITEMS)) if (it.k === 'phrase' && phraseComplete(it.en[0]) && (tout || S.cartes[it.id])) p.push({ id: it.id, texte: it.en[0], fr: it.fr, lvl: it.lvl, grp: it.th });
  return p;
}
const exDicteeDe = p => ({ t: 'dictee', id: p.id, texte: p.texte, fr: p.fr });
function exComprendreDe(p, pool) {
  const autres = pool.filter(x => x.fr !== p.fr).sort((a, b) => Math.abs(a.texte.length - p.texte.length) - Math.abs(b.texte.length - p.texte.length)).slice(0, 8);
  return { t: 'comprendre', id: p.id, texte: p.texte, fr: p.fr, choix: melanger([p.fr, ...melanger(autres).slice(0, 3).map(x => x.fr)]) };
}
function poolEcoute() {
  let pool = phrasesAudio(false);
  if (pool.length < 12) pool = pool.concat(melanger(phrasesAudio(true).filter(p => p.lvl <= 2 && !pool.some(q => q.id === p.id))).slice(0, 20 - pool.length));
  return pool;
}
const ordrePossible = g => { const n = g.full.split(' ').length; return n >= 4 && n <= 11 && !/[.?!] \S/.test(g.full); };

function exoRevision(id) {
  const g = GRAM[id];
  if (g) return ordrePossible(g) && Math.random() < 0.4 ? { t: 'ordre', id } : { t: 'trou', id };
  const it = ITEMS[id];
  if (it.k === 'verbe') return { t: 'verbe', id };
  if (it.k === 'phrase' && oralActif() && phraseComplete(it.en[0]) && Math.random() < 0.3) return { t: 'dire', id };
  return { t: 'ecrire', id };
}
const oralActif = () => S.reglages.oral && !!SR;

function choisirNouveaux(n) {
  const libre = id => !S.cartes[id];
  S.prio = S.prio.filter(id => libre(id) && ITEMS[id]);
  const res = S.prio.slice(0, n);
  const jour = Math.floor(Date.now() / 864e5);
  const fun = jour % 3 === 2;
  const lycee = Object.keys(C.themes).filter(t => C.themes[t][1] === 'lycee');
  const funT = Object.keys(C.themes).filter(t => C.themes[t][1] === 'fun');
  const rot = lycee.map((_, k) => lycee[(k + jour) % lycee.length]);
  const suivantDe = th => Object.values(ITEMS).filter(x => x.th === th && libre(x.id) && !res.includes(x.id)).sort((a, b) => a.lvl - b.lvl || a.id.localeCompare(b.id))[0];
  let k = 0, garde = 0;
  while (res.length < n && garde++ < 60) {
    const th = fun && res.length < Math.ceil(n / 2) ? funT[k % funT.length] : rot[k % rot.length];
    const c = suivantDe(th); if (c) res.push(c.id); k++;
  }
  return res;
}
function choisirGrammaire(n) {
  const pts = Object.keys(C.points).sort((a, b) => (pct('gram:' + a) ?? 0.5) - (pct('gram:' + b) ?? 0.5));
  const res = [];
  for (const pt of pts) {
    if (res.length >= n) break;
    const g = Object.values(GRAM).filter(x => x.pt === pt && !S.cartes[x.id]).sort((a, b) => a.lvl - b.lvl)[0];
    if (g) res.push(g.id);
  }
  return res;
}
function construireSeance() {
  const t = today();
  const dus = Object.entries(S.cartes).filter(([id, c]) => c.d <= t && (ITEMS[id] || GRAM[id]))
    .sort((a, b) => a[1].d.localeCompare(b[1].d) || a[1].b - b[1].b).map(([id]) => id);
  const rev = dus.slice(0, 10).map(exoRevision);
  const nouveaux = choisirNouveaux(dus.length > 20 ? 2 : dus.length > 10 ? 4 : 6);
  const ex = rev.splice(0, 4);
  // nouveau mot, puis on teste le précédent : le test arrive un peu après la découverte
  nouveaux.forEach((id, k) => {
    ex.push({ t: 'decouverte', id });
    if (k > 0) ex.push({ t: ITEMS[nouveaux[k - 1]].k === 'verbe' ? 'verbe' : 'ecrire', id: nouveaux[k - 1] });
    if (rev.length) ex.push(rev.shift());
  });
  if (nouveaux.length) { const d = nouveaux[nouveaux.length - 1]; ex.push({ t: ITEMS[d].k === 'verbe' ? 'verbe' : 'ecrire', id: d }); }
  ex.push(...rev);
  choisirGrammaire(dus.length > 15 ? 1 : 2).forEach(id => ex.push({ t: 'trou', id, nouveau: true }));
  const pool = poolEcoute(), choisis = melanger(pool);
  choisis.slice(0, 3).forEach(p => ex.push(exDicteeDe(p)));
  choisis.slice(3, 5).forEach(p => ex.push(exComprendreDe(p, pool)));
  if (oralActif()) {
    const dire = melanger(Object.values(ITEMS).filter(it => it.k === 'phrase' && S.cartes[it.id] && phraseComplete(it.en[0]))).slice(0, 2);
    dire.forEach(it => ex.push({ t: 'dire', id: it.id }));
    choisis.slice(5, 8 - dire.length).forEach(p => ex.push({ t: 'repete', id: p.id, texte: p.texte, fr: p.fr }));
  }
  return ex;
}

/* ---------- diagnostic ---------- */
const DIAG = [
  {
    nom: 'Grammaire', desc: '20 phrases à compléter', min: 6, faire() {
      const ex = [];
      for (const pt of Object.keys(C.points)) {
        const g = Object.values(GRAM).filter(x => x.pt === pt);
        const a = hasard(g.filter(x => x.lvl <= 2));
        const b = hasard(g.filter(x => x.lvl >= 2 && x !== a)) || hasard(g.filter(x => x !== a));
        ex.push({ t: 'trou', id: a.id }, { t: 'trou', id: b.id });
      }
      return melanger(ex);
    }
  },
  {
    nom: 'Vocabulaire', desc: '24 mots et expressions à écrire', min: 8, faire() {
      const ex = [], pris = id => ex.some(e => e.id === id);
      for (const th of Object.keys(C.themes)) {
        const it = Object.values(ITEMS).filter(x => x.th === th);
        for (const l of [1, 2, 3]) {
          const p = it.filter(x => x.lvl === l && !pris(x.id));
          const c = hasard(p.length ? p : it.filter(x => !pris(x.id)));
          if (c) ex.push({ t: c.k === 'verbe' ? 'verbe' : 'ecrire', id: c.id });
        }
      }
      return melanger(ex);
    }
  },
  {
    nom: 'Écoute', desc: '6 dictées et 6 phrases à comprendre', min: 7, faire() {
      const pool = phrasesAudio(true), ex = [];
      for (const l of [1, 2, 3]) melanger(pool.filter(p => p.lvl === l)).slice(0, 2).forEach(p => ex.push(exDicteeDe(p)));
      melanger(pool).filter(p => !ex.some(e => e.texte === p.texte)).slice(0, 6).forEach(p => ex.push(exComprendreDe(p, pool)));
      return ex;
    }
  },
  {
    nom: 'Oral', desc: 'Répéter et répondre à voix haute (à faire quand tu peux parler)', min: 5, faire() {
      const phrases = Object.values(ITEMS).filter(it => it.k === 'phrase' && phraseComplete(it.en[0]) && it.lvl <= 2);
      if (!SR) return melanger(phrases).slice(0, 6).map(it => ({ t: 'ecrire', id: it.id }));
      const pool = phrasesAudio(true).filter(p => GRAM[p.id]);
      const rep = [1, 2, 2, 3].map(l => hasard(pool.filter(p => p.lvl === l)));
      return [...rep.map(p => ({ t: 'repete', id: p.id, texte: p.texte, fr: p.fr })), ...melanger(phrases).slice(0, 4).map(it => ({ t: 'dire', id: it.id }))];
    }
  }
];
function diagCarte(id, res) {
  if (res >= 1) { if (!S.cartes[id]) S.cartes[id] = { b: 2, d: addDays(3), n: 1, r: 1 }; }
  else if (ITEMS[id] && !S.prio.includes(id)) S.prio.push(id);
}

/* ---------- déroulé d'une séance ---------- */
let R = null;
function lancer(mode, exos, partie) {
  R = { mode, partie, exos, i: 0, rep: [], debut: Date.now(), vus: new Set(), ok: 0, total: 0, maitrisesAvant: nbMaitrises(), rates: [] };
  if (location.hash !== '#seance') history.pushState(null, '', '#seance');
  afficherExo();
}
function afficherExo() {
  if (R.i >= R.exos.length) return finir(false);
  const e = R.exos[R.i]; R.t0 = Date.now();
  ({ decouverte: exDecouverte, ecrire: exEcrire, verbe: exEcrire, trou: exTrou, ordre: exOrdre, dictee: exDictee, comprendre: exComprendre, dire: exDire, repete: exDire })[e.t](e);
}
const suivant = () => { R.i++; afficherExo(); };

function cadre(contenu, { bouton = 'Vérifier', desactive = false } = {}) {
  const p = Math.round(R.i / R.exos.length * 100);
  app.innerHTML = `<header class="barre"><button class="icone-btn" id="quitter" aria-label="Quitter">${IC.x}</button><div class="prog"><i style="width:${p}%"></i></div></header>
  <main class="exo">${contenu}</main>
  <footer class="pied" id="pied"><div class="retour" id="retour"></div><button class="btn" id="valider" ${desactive ? 'disabled' : ''}>${bouton}</button></footer>`;
  $('#quitter').onclick = quitter;
}
const BRAVO = ['Bien joué !', 'Parfait !', 'Excellent !', 'Nickel !', 'Exactement !', 'Yes !'];
function retour(res, html, { son, apres } = {}) {
  $('#pied').className = 'pied ' + (res >= 1 ? 'ok' : res > 0 ? 'moyen' : 'ko');
  $('#retour').innerHTML = `<div class="titre">${res >= 1 ? hasard(BRAVO) : res > 0 ? 'Presque !' : 'Pas tout à fait'}</div>${html || ''}`;
  const b = $('#valider'); b.disabled = false; b.textContent = 'Continuer'; b.onclick = apres || suivant;
  if (son) TTS.dire(son);
}
const AVEC_SRS = ['ecrire', 'verbe', 'trou', 'ordre', 'dire'];
function noter(e, res, rep, att) {
  const cle = e.t + ':' + e.id, premier = !R.vus.has(cle);
  R.vus.add(cle);
  if (premier) {
    R.total++; R.ok += res; pousserComp(competence(e), res);
    if (AVEC_SRS.includes(e.t)) R.mode === 'diag' ? diagCarte(e.id, res) : majCarte(e.id, res);
    if (res < 1 && AVEC_SRS.includes(e.t)) R.rates.push(e);
    if (res < 1 && R.mode === 'seance' && AVEC_SRS.includes(e.t)) R.exos.push({ ...e, reprise: true });
  }
  R.rep.push({ id: e.id || null, ex: e.t, ok: res, rep: String(rep ?? '').slice(0, 200), att: String(att ?? '').slice(0, 200), ms: Date.now() - R.t0, ...(premier ? {} : { reprise: 1 }) });
  sauver();
}
const champ = (ph, cls = 'saisie') => `<input class="${cls}" id="rep" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${esc(ph)}">`;
const boutonsSon = () => `<div class="sons"><button class="son" id="s1">${IC.son}<span>Écouter</span></button><button class="son lent" id="s2">${IC.son}<span>Lent</span></button></div>`;
function brancherSon(t) { $('#s1').onclick = () => TTS.dire(t); $('#s2').onclick = () => TTS.dire(t, true); }
const img = (n, cls = '') => `<img class="masc ${cls}" src="img/${n}.webp" alt="" draggable="false">`;
const etiquette = (txt, e) => `<div class="eyebrow">${txt}${e.reprise ? ' · <span class="reprise">à revoir</span>' : ''}</div>`;

function exDecouverte(e) {
  const it = ITEMS[e.id];
  cadre(`<div class="eyebrow neuf">Nouveau · ${esc(C.themes[it.th][0])}</div>
    <div class="decouverte"><p class="fr">${esc(it.fr)}</p><p class="en">${esc(affEN(it))}</p>
    ${it.en.length > 1 && it.k !== 'verbe' ? `<p class="mute petit" style="margin:-8px 0 14px">Aussi : ${it.en.slice(1, 3).map(esc).join(' · ')}</p>` : ''}
    ${boutonsSon()}</div>
    <p class="astuce">${it.k === 'phrase' ? 'Dis-la une fois à voix haute (ou dans ta tête) : ça aide à la ressortir.' : 'Écoute-le bien : tu vas devoir l’écrire juste après.'}</p>`, { bouton: 'Je retiens' });
  const t = sonEN(it); brancherSon(t); TTS.dire(t);
  $('#valider').onclick = () => { R.rep.push({ id: e.id, ex: 'decouverte' }); suivant(); };
}

function indice(s) { return s.split(' ').map(w => w[0] + '_'.repeat(Math.max(0, w.length - 1))).join('  '); }
function exEcrire(e) {
  const it = ITEMS[e.id], verbe = it.k === 'verbe';
  cadre(`${etiquette(verbe ? 'Verbe irrégulier · les 3 formes' : 'Écris en anglais', e)}
    <p class="consigne">${esc(it.fr)}</p>${champ(verbe ? 'ex : go went gone' : 'Ta réponse en anglais')}
    <div class="aides"><button class="lien-btn" id="indice">Indice</button><button class="lien-btn" id="passe">Je ne sais pas</button></div>`);
  const inp = $('#rep'); inp.focus(); let aide = false;
  $('#indice').onclick = () => { aide = true; inp.placeholder = indice(it.en[0]); inp.focus(); };
  $('#passe').onclick = () => verif(true);
  $('#valider').onclick = () => verif(false);
  function verif(abandon) {
    if (!abandon && !inp.value.trim()) return inp.focus();
    const v = abandon ? { ok: false } : verifier(inp.value, it.en, true);
    const att = affEN(it), res = v.ok ? (aide ? 0.5 : 1) : 0;
    noter(e, res, abandon ? '' : inp.value, att);
    inp.disabled = true; $('.aides').remove();
    if (v.ok) {
      const autres = verbe ? [] : it.en.filter(x => !variantes([x]).includes(norm(inp.value)) && !variantes([x]).includes(sansArticle(norm(inp.value))));
      retour(res, `${v.exact ? '' : `<p>Attention à l’orthographe : <b>${esc(att)}</b></p>`}${aide ? '<p class="petit">Avec indice : il reviendra demain.</p>' : ''}${autres.length && autres.length < it.en.length ? `<p class="petit">Autre façon : ${esc(autres[0])}</p>` : ''}`, { son: sonEN(it) });
    } else recopier(it, inp);
  }
}
function recopier(it, inp) {
  const att = affEN(it);
  retour(0, `<p>Réponse : <b>${esc(att)}</b></p><p class="petit">Recopie-la pour l’ancrer. <button class="lien-btn" id="sauter">Passer</button></p>`, { son: sonEN(it) });
  inp.disabled = false; inp.value = ''; inp.placeholder = att; inp.classList.add('recopie'); inp.focus();
  const b = $('#valider'); b.textContent = 'Valider';
  b.onclick = () => {
    if (verifier(inp.value, it.en, true).ok) suivant();
    else { inp.classList.remove('secoue'); void inp.offsetWidth; inp.classList.add('secoue'); inp.focus(); }
  };
  $('#sauter').onclick = suivant;
}

function exTrou(e) {
  const g = GRAM[e.id], [avant, apres] = g.q.split('___');
  cadre(`${etiquette((e.nouveau ? 'Nouveau · ' : '') + 'Grammaire · ' + esc(C.points[g.pt]), e)}
    <p class="phrase-trou">${esc(avant)}${champ('', 'trou').replace('<input', `<input size="${Math.max(5, g.a[0].length + 1)}"`)}${esc(apres)}</p>
    <p class="trad">${esc(g.fr)}</p>
    <div class="aides"><button class="lien-btn" id="regle">Rappel de la règle</button><button class="lien-btn" id="passe">Je ne sais pas</button></div>
    <p class="trad" id="txt-regle" hidden style="margin-top:8px">${esc(C.regles[g.pt])}</p>`);
  const inp = $('#rep'); inp.focus();
  $('#regle').onclick = () => { $('#txt-regle').hidden = !$('#txt-regle').hidden; inp.focus(); };
  $('#passe').onclick = () => verif(true);
  $('#valider').onclick = () => verif(false);
  function verif(abandon) {
    if (!abandon && !inp.value.trim()) return inp.focus();
    const ok = !abandon && verifier(inp.value, g.a, false).ok;
    noter(e, ok ? 1 : 0, abandon ? '' : inp.value, g.a[0]);
    inp.disabled = true; $('.aides').remove();
    if (ok) retour(1, g.a.length > 1 ? `<p class="petit">Aussi possible : ${g.a.filter(a => norm(a) !== norm(inp.value)).slice(0, 2).map(esc).join(' · ')}</p>` : '', { son: g.full });
    else retour(0, `<p>Réponse : <b>${esc(g.a[0])}</b></p><p class="petit">${esc(g.full)}</p><details><summary>La règle</summary><p>${esc(C.regles[g.pt])}</p></details>`, { son: g.full });
  }
}

function exOrdre(e) {
  const g = GRAM[e.id], ponct = (g.full.match(/[.?!]$/) || [''])[0];
  const mots = g.full.replace(/[.?!]$/, '').split(' ');
  if (mots[0] !== 'I') mots[0] = mots[0].toLowerCase();
  let banque = melanger(mots.map(m => ({ m, pris: false })));
  if (banque.map(t => t.m).join(' ') === mots.join(' ')) banque.reverse();
  const choisis = [];
  cadre(`${etiquette('Remets dans l’ordre', e)}<p class="consigne">${esc(g.fr)}</p><div class="ligne-rep" id="ligne"></div><div class="banque" id="banque"></div>`, { desactive: true });
  function rendre() {
    $('#ligne').innerHTML = choisis.map((t, k) => `<button class="tuile" data-k="${k}">${esc(t.m)}</button>`).join('') || '<span class="mute">Touche les mots dans le bon ordre</span>';
    $('#banque').innerHTML = banque.map((t, k) => `<button class="tuile ${t.pris ? 'prise' : ''}" data-b="${k}" ${t.pris ? 'disabled' : ''}>${esc(t.m)}</button>`).join('');
    $('#ligne').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const [t] = choisis.splice(+b.dataset.k, 1); t.pris = false; rendre(); });
    $('#banque').querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const t = banque[+b.dataset.b]; t.pris = true; choisis.push(t); TTS.dire(t.m); rendre(); });
    $('#valider').disabled = choisis.length !== mots.length;
  }
  rendre();
  $('#valider').onclick = () => {
    const rep = choisis.map(t => t.m).join(' ') + ponct, ok = norm(rep) === norm(g.full);
    noter(e, ok ? 1 : 0, rep, g.full);
    $('#ligne').querySelectorAll('button').forEach(b => b.disabled = true); $('#banque').innerHTML = '';
    retour(ok ? 1 : 0, ok ? '' : `<p>Réponse : <b>${esc(g.full)}</b></p>`, { son: g.full });
  };
}

function exDictee(e) {
  cadre(`${img('ecoute', 'petite')}${etiquette('Dictée', e)}<p class="consigne">Écoute et écris ce que tu entends.</p>${boutonsSon()}${champ('Ce que tu entends')}
    <div class="aides"><span></span><button class="lien-btn" id="passe">Je n’ai pas compris</button></div>`);
  brancherSon(e.texte); setTimeout(() => TTS.dire(e.texte), 350);
  const inp = $('#rep');
  $('#passe').onclick = () => verif(true);
  $('#valider').onclick = () => verif(false);
  function verif(abandon) {
    if (!abandon && !inp.value.trim()) return inp.focus();
    const r = abandon ? 0 : ressemblance(inp.value, e.texte), res = r >= 0.95 ? 1 : r >= 0.8 ? 0.5 : 0;
    noter(e, res, abandon ? '' : inp.value, e.texte);
    inp.disabled = true; $('.aides').remove();
    retour(res, `<p><b>${res >= 1 ? esc(e.texte) : diffHTML(e.texte, abandon ? '' : inp.value)}</b></p><p class="petit">${esc(e.fr)}</p>`, { son: res < 1 ? e.texte : null });
  }
}

function exComprendre(e) {
  cadre(`${img('ecoute', 'petite')}${etiquette('Compréhension', e)}<p class="consigne">Que veut dire cette phrase ?</p>${boutonsSon()}
    <div class="choix">${e.choix.map((c, k) => `<button data-c="${k}">${esc(c)}</button>`).join('')}</div>`, { desactive: true });
  brancherSon(e.texte); setTimeout(() => TTS.dire(e.texte), 350);
  document.querySelectorAll('.choix button').forEach(b => b.onclick = () => {
    const c = e.choix[+b.dataset.c], ok = c === e.fr;
    noter(e, ok ? 1 : 0, c, e.fr);
    document.querySelectorAll('.choix button').forEach(x => { x.disabled = true; if (e.choix[+x.dataset.c] === e.fr) x.classList.add('bon'); });
    if (!ok) b.classList.add('faux');
    retour(ok ? 1 : 0, `<p><b>${esc(e.texte)}</b></p>`);
  });
}

function sansOralPourLaSeance() {
  R.exos = R.exos.map((x, k) => k < R.i ? x : x.t === 'dire' ? { t: 'ecrire', id: x.id } : x).filter((x, k) => k <= R.i || x.t !== 'repete');
}
function exDire(e) {
  const repete = e.t === 'repete', it = ITEMS[e.id];
  const cibles = repete ? [e.texte] : it.en.filter(phraseComplete).concat(it.en.filter(x => !phraseComplete(x)));
  cadre(`${img('parle', 'petite')}${etiquette(repete ? 'Répète à voix haute' : 'Dis-le en anglais', e)}
    <p class="consigne">${esc(repete ? e.texte : it.fr)}</p>${repete ? boutonsSon() : ''}
    <button class="micro" id="micro">${IC.micro}<span>Appuie et parle</span></button><p class="entendu" id="entendu"></p>
    <div class="aides"><button class="lien-btn" id="ecrit">Je ne peux pas parler</button><button class="lien-btn" id="passe">${repete ? 'Passer' : 'Je ne sais pas'}</button></div>`, { desactive: true, bouton: 'Parle d’abord' });
  if (repete) { brancherSon(e.texte); setTimeout(() => TTS.dire(e.texte), 350); }
  let essais = 0;
  const fin = (res, entendu) => {
    noter(e, res, entendu, cibles[0]);
    $('#micro').disabled = true; $('.aides').remove();
    retour(res, res >= 1 ? `<p>« ${esc(entendu)} »</p>` : `<p>Attendu : <b>${esc(cibles[0])}</b></p>${entendu ? `<p class="petit">Entendu : « ${esc(entendu)} »</p>` : ''}`, { son: res < 1 ? cibles[0] : null });
  };
  $('#ecrit').onclick = () => {
    sansOralPourLaSeance();
    if (repete) suivant(); else afficherExo();
  };
  $('#passe').onclick = () => repete ? suivant() : fin(0, '');
  $('#micro').onclick = async () => {
    const m = $('#micro'); if (m.classList.contains('actif')) return;
    if (window.speechSynthesis) speechSynthesis.cancel();
    m.classList.add('actif'); m.querySelector('span').textContent = 'Je t’écoute…';
    try {
      const alts = await ecouterVoix();
      m.classList.remove('actif'); m.querySelector('span').textContent = 'Appuie et parle';
      if (!alts.length) { $('#entendu').textContent = 'Je n’ai rien entendu. Réessaie, un peu plus fort.'; return; }
      let meilleur = 0, entendu = alts[0];
      for (const a of alts) for (const c of cibles) { const s = ressemblance(a, c); if (s > meilleur) { meilleur = s; entendu = a; } }
      if (meilleur >= 0.85) return fin(essais === 0 ? 1 : 0.5, entendu);
      essais++;
      if (essais >= 2) return fin(0, entendu);
      $('#entendu').innerHTML = `Entendu : « ${esc(entendu)} ». Réessaie !`;
    } catch (err) {
      m.classList.remove('actif'); m.querySelector('span').textContent = 'Appuie et parle';
      $('#entendu').textContent = err === 'not-allowed' ? 'Autorise le micro pour Parrot (réglages du téléphone).'
        : err === 'network' ? 'La reconnaissance vocale a besoin de réseau. Touche « Je ne peux pas parler ».'
          : err === 'no-speech' ? 'Je n’ai rien entendu. Réessaie.' : 'Le micro n’a pas marché (' + err + ').';
    }
  };
}

/* ---------- fin de séance ---------- */
function paquet(partiel) {
  const d = new Date(R.debut);
  const pcts = {}; for (const k of Object.keys(S.comp)) pcts[k] = +pct(k).toFixed(2);
  return {
    app: 'parrot', version: VERSION, type: R.mode, partie: R.mode === 'diag' ? DIAG[R.partie].nom : null, partiel: !!partiel,
    date: today(d), fichier: `${today(d)}_${z2(d.getHours())}${z2(d.getMinutes())}${z2(d.getSeconds())}_${R.mode}.json`,
    debut: d.toISOString(), duree_s: Math.round((Date.now() - R.debut) / 1000),
    score: { ok: +R.ok.toFixed(1), total: R.total }, reponses: R.rep, competences: pcts,
    etat: { cartes: S.cartes, comp: S.comp, diag: S.diag, prio: S.prio, hist: S.hist.slice(-150) }
  };
}
function enregistrer(partiel) {
  const duree = Math.round((Date.now() - R.debut) / 1000);
  S.hist.push({ date: today(), type: R.mode, partie: R.partie ?? null, ok: +R.ok.toFixed(1), total: R.total, duree, ...(partiel ? { partiel: 1 } : {}) });
  if (S.hist.length > 400) S.hist.shift();
  S.file.push(paquet(partiel)); sauver();
  return vider();
}
function quitter() {
  if (R.total < 3) { if (!confirm('Arrêter la séance ?')) return; R = null; return history.length > 1 ? history.back() : accueil(); }
  if (!confirm('Arrêter la séance ? Ce que tu as déjà fait est gardé.')) return;
  enregistrer(true); R = null; history.back();
}
function finir() {
  const diag = R.mode === 'diag';
  if (diag) { if (!S.diag.parties.includes(R.partie)) S.diag.parties.push(R.partie); S.diag.res[DIAG[R.partie].nom] = R.total ? +(R.ok / R.total).toFixed(2) : null; }
  R.fini = true;
  const envoi = enregistrer(false);
  const score = R.total ? R.ok / R.total : 1, m = nbMaitrises(), diagFini = diag && S.diag.parties.length >= 4;
  const palier = diagFini || (!diag && Math.floor(m / 25) > Math.floor(R.maitrisesAvant / 25));
  const masc = palier ? 'palier' : score >= 0.7 ? 'succes' : 'encouragement';
  const titre = diagFini ? 'Diagnostic terminé !' : diag ? `Partie « ${DIAG[R.partie].nom} » faite` : palier ? `${Math.floor(m / 25) * 25} mots maîtrisés !` : score >= 0.7 ? 'Séance terminée !' : 'Séance terminée, on continue';
  const sous = diagFini ? 'Voici ta carte de départ. Les séances vont viser tes points faibles.' : diag ? `Prochaine partie : ${DIAG[S.diag.parties.length]?.nom || ''}.` : score >= 0.7 ? 'Les mots ratés reviennent demain.' : 'C’est normal au début : ce que tu as raté revient demain, et ça rentre comme ça.';
  const rates = [...new Map(R.rates.map(e => [e.id, e])).values()].slice(0, 8);
  app.innerHTML = `<div class="fin ${palier ? 'palier' : ''}">${img(masc)}<h1>${titre}</h1><p class="mute" style="margin-top:6px">${sous}</p>
    <div class="tuiles"><div><b>${Math.round(score * 100)} %</b><small>réussite</small></div><div><b>${Math.max(1, Math.round((Date.now() - R.debut) / 60000))} min</b><small>durée</small></div><div><b>${m}</b><small>maîtrisés</small></div></div>
    ${diagFini ? `<div class="carte" style="text-align:left"><h3 style="margin-top:0">Tes priorités</h3>${priorites()}</div>` : ''}
    ${rates.length ? `<div class="revoir"><h3>À revoir</h3><ul>${rates.map(e => { const it = ITEMS[e.id], g = GRAM[e.id]; return `<li><span>${esc(it ? it.fr : g.fr)}</span><span>${esc(it ? affEN(it) : g.full)}</span></li>`; }).join('')}</ul></div>` : ''}
    <p class="sync" id="etat-envoi">${S.reglages.token ? 'Envoi des résultats…' : 'Résultats gardés dans le téléphone (envoi pas configuré).'}</p>
    <button class="btn" id="fini" style="margin-top:14px">Terminer</button></div>`;
  $('#fini').onclick = () => { R = null; history.back(); };
  envoi.then(ok => { const el = $('#etat-envoi'); if (el && S.reglages.token) el.textContent = ok ? 'Résultats envoyés ✓' : 'Pas de réseau : envoi à la prochaine ouverture.'; });
}

/* ---------- envoi vers GitHub (dépôt privé) ---------- */
function b64(s) { const o = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < o.length; i += 0x8000) b += String.fromCharCode.apply(null, o.subarray(i, i + 0x8000)); return btoa(b); }
function deb64(s) { const b = atob(s.replace(/\s/g, '')); return new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))); }
const entetes = () => ({ Authorization: 'Bearer ' + S.reglages.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
const api = chemin => `https://api.github.com/repos/${S.reglages.depot}/${chemin}`;
let envoiEnCours = null;
function vider() {
  if (envoiEnCours) return envoiEnCours;
  envoiEnCours = (async () => {
    if (!S.reglages.token || !navigator.onLine) return false;
    while (S.file.length) {
      const p = S.file[0];
      try {
        const r = await fetch(api('contents/seances/' + p.fichier), { method: 'PUT', headers: entetes(), body: JSON.stringify({ message: `Parrot : ${p.type}${p.partie ? ' ' + p.partie : ''} du ${p.date}`, content: b64(JSON.stringify(p)) }) });
        if (!r.ok && r.status !== 422) return false; // 422 : déjà envoyé
      } catch (e) { return false; }
      S.file.shift(); sauver();
    }
    return true;
  })().finally(() => { envoiEnCours = null; });
  return envoiEnCours;
}
async function recupererDepuisGitHub() {
  const r = await fetch(api('contents/seances'), { headers: entetes() });
  if (!r.ok) throw new Error('liste ' + r.status);
  const fichiers = (await r.json()).filter(f => f.name.endsWith('.json')).sort((a, b) => a.name.localeCompare(b.name));
  if (!fichiers.length) throw new Error('aucune séance sur GitHub');
  const f = await fetch(fichiers[fichiers.length - 1].url, { headers: entetes() });
  const p = JSON.parse(deb64((await f.json()).content));
  Object.assign(S, p.etat); sauver();
  return fichiers.length;
}

/* ---------- écrans ---------- */
function frise() {
  const jours = new Set(S.hist.map(h => h.date)); let h = '<div class="frise">';
  for (let k = 13; k >= 0; k--) { const d = addDays(-k); h += `<span class="${jours.has(d) ? 'plein' : ''} ${k === 0 ? 'auj' : ''}"><i></i><b>${'DLMMJVS'[new Date(d + 'T12:00').getDay()]}</b></span>`; }
  return h + '</div>';
}
function accueil() {
  R = null;
  const t = today(), derniere = S.hist.length ? S.hist[S.hist.length - 1].date : null;
  const absent = derniere ? ecart(derniere, t) : 0;
  const fait = S.hist.some(h => h.date === t && h.type === 'seance');
  const n = S.diag.parties.length, diagFini = n >= 4, prochaine = [0, 1, 2, 3].find(k => !S.diag.parties.includes(k));
  const h = new Date().getHours(), salut = h < 12 ? 'Good morning' : h < 18 ? 'Hello' : 'Good evening';
  let masc = 'accueil', sous;
  if (absent >= 3) { masc = 'endormi'; sous = `Ça fait ${absent} jours. On reprend en douceur ?`; }
  else if (!S.hist.length) sous = 'On commence par voir où tu en es : 4 petites parties.';
  else if (fait) sous = 'Séance du jour faite. Bien joué.';
  else if (!diagFini) sous = 'On finit le diagnostic ?';
  else sous = 'Ta séance t’attend : 15 minutes.';
  const dus = Object.entries(S.cartes).filter(([id, c]) => c.d <= t && (ITEMS[id] || GRAM[id])).length;
  const carte = !diagFini
    ? `<div class="carte"><div class="eyebrow">Diagnostic · partie ${n + 1} sur 4</div><h2>${DIAG[prochaine].nom}</h2><p class="mute">${DIAG[prochaine].desc}. Environ ${DIAG[prochaine].min} min.</p>
       <div class="etapes">${DIAG.map((_, k) => `<i class="${S.diag.parties.includes(k) ? 'fait' : k === prochaine ? 'encours' : ''}"></i>`).join('')}</div><button class="btn" id="go">Commencer</button></div>`
    : `<div class="carte"><div class="eyebrow">${fait ? 'Encore un peu ?' : 'Séance du jour'}</div><h2>${fait ? 'Une séance bonus' : '15 minutes d’anglais'}</h2>
       <p class="mute">${dus} révision${dus > 1 ? 's' : ''} · nouveaux mots · grammaire · écoute${oralActif() ? ' · oral' : ''}</p><button class="btn" id="go">${fait ? 'C’est reparti' : 'Commencer'}</button></div>`;
  app.innerHTML = `<header class="haut"><span class="logo">Parrot</span><a class="icone-btn" href="#reglages" aria-label="Réglages">${IC.reglages}</a></header>
    <section class="hero">${img(masc, 'hero-img')}<div><h1>${salut}${S.reglages.prenom ? ', ' + esc(S.reglages.prenom) : ''} !</h1><p>${sous}</p></div></section>
    ${carte}
    <label class="interrupteur"><input type="checkbox" id="oral" ${S.reglages.oral ? 'checked' : ''} ${SR ? '' : 'disabled'}><span></span><div><b>Oral dans les séances</b><small>${SR ? 'Décoche quand tu ne peux pas parler à voix haute.' : 'Reconnaissance vocale indisponible sur ce navigateur.'}</small></div></label>
    <a class="carte lien" href="#progres"><div><div class="eyebrow">Tes 14 derniers jours · progrès</div>${frise()}</div><span class="chev">›</span></a>
    ${S.file.length ? `<p class="sync">${S.file.length} séance${S.file.length > 1 ? 's' : ''} en attente d’envoi${S.reglages.token ? '' : ' · <a href="#reglages">configurer l’envoi</a>'}</p>` : ''}`;
  $('#go').onclick = () => diagFini ? lancer('seance', construireSeance()) : lancer('diag', DIAG[prochaine].faire(), prochaine);
  $('#oral').onchange = ev => { S.reglages.oral = ev.target.checked; sauver(); accueil(); };
}
function couleur(p) { return p == null ? 'var(--line)' : p >= 0.75 ? 'var(--ok)' : p >= 0.5 ? 'var(--moy)' : 'var(--ko)'; }
function barres(cles) {
  return `<div class="barres">${cles.map(k => { const p = pct(k); return `<div class="l"><span>${esc(libelle(k))}</span><em>${p == null ? '–' : Math.round(p * 100) + ' %'}</em><div class="j"><i style="width:${p == null ? 0 : Math.max(4, p * 100)}%;background:${couleur(p)}"></i></div></div>`; }).join('')}</div>`;
}
function priorites() {
  const cles = Object.keys(S.comp).filter(k => k !== 'autre' && S.comp[k].length >= 2).sort((a, b) => pct(a) - pct(b)).slice(0, 3);
  if (!cles.length) return '<p class="mute">Pas encore assez de réponses.</p>';
  return `<ul class="priorites">${cles.map(k => `<li><b>${esc(libelle(k))} · ${Math.round(pct(k) * 100)} %</b>${k.startsWith('gram:') ? `<span class="mute petit">${esc(C.regles[k.slice(5)])}</span>` : ''}</li>`).join('')}</ul>`;
}
function progres() {
  const tous = Object.keys(ITEMS).length + Object.keys(GRAM).length, vus = Object.values(S.cartes);
  const m = vus.filter(c => c.b >= 4).length;
  const gram = Object.keys(C.points).map(p => 'gram:' + p);
  const voc = Object.keys(C.themes).map(t => 'voc:' + t);
  app.innerHTML = `<div class="page-titre"><a class="icone-btn" href="#" aria-label="Retour">${IC.retour}</a><h1>Tes progrès</h1></div>
    <div class="tuiles" style="margin-top:4px"><div><b>${m}</b><small>maîtrisés</small></div><div><b>${vus.length - m}</b><small>en cours</small></div><div><b>${tous - vus.length}</b><small>à découvrir</small></div></div>
    <div class="carte"><div class="eyebrow">14 derniers jours</div>${frise()}<p class="mute petit" style="margin-top:10px">${S.hist.filter(h => ecart(h.date, today()) < 7).length} séance(s) cette semaine · ${S.hist.length} au total</p></div>
    <div class="carte"><h3 style="margin-top:0">Tes priorités</h3>${priorites()}</div>
    <div class="carte"><h3 style="margin-top:0">Écoute et oral</h3>${barres(['co', 'oral'])}</div>
    <div class="carte"><h3 style="margin-top:0">Grammaire</h3>${barres(gram)}</div>
    <div class="carte"><h3 style="margin-top:0">Vocabulaire</h3>${barres(voc)}</div>
    <div class="carte regles"><h3 style="margin-top:0">Les règles de grammaire</h3>${Object.keys(C.points).map(p => `<details><summary>${esc(C.points[p])}</summary><p>${esc(C.regles[p])}</p></details>`).join('')}</div>`;
}
function reglages() {
  const r = S.reglages;
  app.innerHTML = `<div class="page-titre"><a class="icone-btn" href="#" aria-label="Retour">${IC.retour}</a><h1>Réglages</h1></div>
    <div class="carte"><h3 style="margin-top:0">Toi</h3><label class="champ"><span>Ton prénom (pour l’accueil)</span><input id="prenom" value="${esc(r.prenom)}" autocomplete="off"></label></div>
    <div class="carte"><h3 style="margin-top:0">Envoi des résultats</h3>
      <p class="mute petit" style="margin-bottom:12px">Après chaque séance, Parrot envoie tes réponses dans ton dépôt GitHub privé. Jarvis les lit pour adapter tes leçons.</p>
      <label class="champ"><span>Dépôt</span><input id="depot" value="${esc(r.depot)}" autocapitalize="off" spellcheck="false" placeholder="compte/anglais-data"></label>
      <label class="champ"><span>Jeton GitHub (limité à ce dépôt)</span><input id="token" type="password" value="${esc(r.token)}" autocomplete="off" placeholder="github_pat_…"></label>
      <button class="btn" id="tester">Enregistrer et tester</button><p class="etat" id="etat"></p>
      <button class="btn sec" id="recup">Récupérer ma progression depuis GitHub</button></div>
    <div class="carte"><h3 style="margin-top:0">Voix anglaise</h3>
      <label class="champ"><span>Voix</span><select id="voix">${TTS.liste.length ? TTS.liste.map(v => `<option ${TTS.voix && v.name === TTS.voix.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('') : '<option>Voix par défaut</option>'}</select></label>
      <label class="champ"><span>Vitesse normale : <b id="vv">${r.vitesse}</b></span><input id="vitesse" type="range" min="0.7" max="1.15" step="0.05" value="${r.vitesse}"></label>
      <button class="btn sec" id="essai">Écouter un essai</button></div>
    <div class="carte"><h3 style="margin-top:0">L’appli</h3>
      <p class="mute petit">Version ${VERSION} · ${Object.keys(ITEMS).length} mots et expressions · ${Object.keys(GRAM).length} phrases de grammaire</p>
      <button class="btn sec" id="maj" style="margin-top:12px">Chercher une mise à jour</button>
      <button class="btn danger" id="raz">Tout remettre à zéro</button></div>`;
  const etat = (t, bon) => { const e = $('#etat'); e.textContent = t; e.className = 'etat ' + (bon ? 'bon' : 'mauvais'); };
  $('#tester').onclick = async () => {
    r.depot = $('#depot').value.trim(); r.token = $('#token').value.trim(); sauver();
    if (!r.token || !r.depot) return etat('Remplis le dépôt et le jeton.', false);
    etat('Test…', true);
    try {
      const x = await fetch(`https://api.github.com/repos/${r.depot}`, { headers: entetes() });
      if (!x.ok) return etat(x.status === 401 ? 'Jeton refusé (401). Vérifie-le.' : x.status === 404 ? 'Dépôt introuvable ou jeton sans accès (404).' : 'Erreur ' + x.status, false);
      const j = await x.json();
      if (!j.permissions || !j.permissions.push) return etat('Le jeton peut lire mais pas écrire : il faut « Contents : Read and write ».', false);
      const ok = await vider();
      etat(`Connecté à ${j.full_name} ✓${S.file.length ? '' : ok ? ' Tout est envoyé.' : ''}`, true);
    } catch (e) { etat('Pas de réseau.', false); }
  };
  $('#recup').onclick = async () => {
    if (!S.reglages.token) return etat('Configure d’abord le jeton.', false);
    if (!confirm('Remplacer la progression de ce téléphone par la dernière envoyée sur GitHub ?')) return;
    try { const n = await recupererDepuisGitHub(); etat(`Progression récupérée (${n} séances sur GitHub) ✓`, true); }
    catch (e) { etat('Échec : ' + e.message, false); }
  };
  $('#prenom').onchange = ev => { r.prenom = ev.target.value.trim(); sauver(); };
  $('#voix').onchange = ev => { r.voix = ev.target.value; sauver(); TTS.voix = TTS.liste.find(v => v.name === r.voix) || TTS.voix; };
  $('#vitesse').oninput = ev => { r.vitesse = +ev.target.value; $('#vv').textContent = r.vitesse; sauver(); };
  $('#essai').onclick = () => TTS.dire(`Hello${r.prenom ? ' ' + r.prenom : ''}! Ready for your English session?`);
  $('#maj').onclick = async () => {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
    location.reload();
  };
  $('#raz').onclick = () => {
    if (!confirm('Tout effacer sur ce téléphone ? (Ce qui est déjà sur GitHub reste.)')) return;
    if (!confirm('Vraiment ? Ta progression locale sera perdue.')) return;
    const garde = { depot: r.depot, token: r.token }; S = defaut(); Object.assign(S.reglages, garde); sauver(); location.hash = '';
  };
}

function router() {
  const h = location.hash;
  if (h === '#seance') { if (!R) { history.replaceState(null, '', location.pathname); accueil(); } return; }
  if (R) { if (!R.fini && R.total >= 3) enregistrer(true); R = null; }
  if (h === '#progres') progres();
  else if (h === '#reglages') reglages();
  else accueil();
  window.scrollTo(0, 0);
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const b = $('#valider'); if (b && !b.disabled && R) { e.preventDefault(); b.click(); }
});
window.addEventListener('hashchange', router);
window.addEventListener('online', () => vider());

(async function demarrer() {
  try { C = await (await fetch('contenu.json')).json(); }
  catch (e) { app.innerHTML = '<p class="vide">Impossible de charger les leçons.<br>Ouvre Parrot une fois avec du réseau.</p>'; return; }
  indexer(); TTS.init(); router(); vider();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
