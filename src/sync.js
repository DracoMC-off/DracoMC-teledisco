'use strict';
// Synchronisation:
//  1) importe dans l’unité les fichiers déjà présents dans Telegram (Messages enregistrés, groupes, canaux),
//     organisés dans \Telegram\<conversation>\<Photos|Vidéos|...>. Rien n’est renvoyé : l’unité pointe seulement
//     vers le message d’origine. Supprimer dans l’unité ne supprime pas le message d’origine.
//  2) fusionne l’index entre ordinateurs (fusion à 3 voies : base, local, distant).
const path = require('path');
const { keyOf } = require('./index-store');

const PASTA_RAIZ = '/Telegram';

const CATEGORIAS = [
  ['Photos', /^(jpe?g|png|gif|webp|bmp|heic|heif|tiff?|svg|ico|raw|cr2|nef|dng|psd)$/],
  ['Vidéos', /^(mp4|mkv|avi|mov|wmv|flv|webm|m4v|3gp|ts|mts|m2ts|mpe?g|vob)$/],
  ['Musiques', /^(mp3|wav|flac|aac|ogg|oga|opus|m4a|wma|aiff?|mid|midi)$/],
  ['Documents', /^(pdf|docx?|xlsx?|xlsm|pptx?|txt|rtf|odt|ods|odp|csv|epub|mobi|azw3?|md|json|xml|html?|srt|ass)$/],
  ['Programmes', /^(exe|msi|msix|appx|apk|apks|xapk|apkm|aab|dmg|pkg|deb|rpm|appimage|bat|cmd|ps1|jar|sh|reg)$/],
  ['Archives', /^(zip|rar|7z|tar|gz|tgz|bz2|xz|zst|iso|img|cab)$/],
];

function categoria(nome, mime) {
  const ext = path.extname(nome || '').slice(1).toLowerCase();
  for (const [cat, re] of CATEGORIAS) if (re.test(ext)) return cat;
  const m = String(mime || '');
  if (m.startsWith('image/')) return 'Photos';
  if (m.startsWith('video/')) return 'Vidéos';
  if (m.startsWith('audio/')) return 'Musiques';
  if (/pdf|msword|officedocument|text\//.test(m)) return 'Documents';
  if (/android\.package|msdownload|x-msi/.test(m)) return 'Programmes';
  if (/zip|rar|7z|compressed|tar/.test(m)) return 'Archives';
  return 'Autres';
}

/** Nom valide dans Windows. */
function nomeSeguro(s, padrao) {
  let n = String(s || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n = '_' + n;
  if (!n) n = padrao || 'sans nom';
  if (n.length > 150) { const ext = path.extname(n).slice(0, 12); n = n.slice(0, 150 - ext.length) + ext; }
  return n;
}

const chaveDoRef = (ref) => (ref.type === 'self' ? 'self' : (ref.type === 'channel' ? 'c' : ref.type === 'chat' ? 'g' : 'u') + ref.id);
const chaveDaParte = (pt) => (pt.chat ? chaveDoRef(pt.chat) + ':' + pt.msgId : null);

/** Chemin livre: "photo.jpg", "photo (2).jpg", ... */
function caminhoLivre(index, p) {
  if (!index.get(p)) return p;
  const ext = path.posix.extname(p);
  const base = p.slice(0, p.length - ext.length);
  for (let i = 2; ; i++) { const c = `${base} (${i})${ext}`; if (!index.get(c)) return c; }
}

/**
 * Importe les nouveaux fichiers des conversations sélectionnées.
 * @param tg TelegramStorage   @param index IndexStore   @param conversations liste de meta.sync.chats sélectionnées
 */
async function importarConversas(tg, index, conversations, { log, progresso, cancelado } = {}) {
  const conhecidas = new Set();
  for (const n of index.nodes.values()) if (n.type === 'file') for (const pt of n.parts || []) { const k = chaveDaParte(pt); if (k) conhecidas.add(k); }
  let total = 0;
  for (const c of conversations) {
    if (cancelado && cancelado()) break;
    const pasta = `${PASTA_RAIZ}/${nomeSeguro(c.title, 'Conversation')}`;
    const ck = chaveDoRef(c.ref);
    let maior = c.lastId || 0, novos = 0, vistos = 0;
    if (progresso) progresso({ conversa: c.title, novos: 0, vistos: 0 });
    for await (const { msg, info } of tg.varrerMidia(c.ref, c.lastId || 0)) {
      if (cancelado && cancelado()) break;
      vistos++;
      maior = Math.max(maior, msg.id);
      if (!info || conhecidas.has(ck + ':' + msg.id)) continue;
      const dir = `${pasta}/${categoria(info.name, info.mime)}`;
      index.mkdirp(dir, true);
      const p = caminhoLivre(index, `${dir}/${nomeSeguro(info.name, 'fichier_' + msg.id)}`);
      const partie = { msgId: msg.id, size: info.size, chat: c.ref };
      if (info.thumb) partie.thumb = info.thumb;
      index.putFile(p, { size: info.size, parts: [partie], mtime: (msg.date || 0) * 1000 || Date.now() });
      conhecidas.add(ck + ':' + msg.id);
      novos++; total++;
      if (progresso && novos % 10 === 0) progresso({ conversa: c.title, novos, vistos });
    }
    c.lastId = maior;
    c.sinc = Date.now();
    index.changed();
    if (log) log(`Synchronisation : ${c.title} -> ${novos} nouveau(x) fichier(s).`);
  }
  return total;
}

// ---------- fusion entre ordinateurs ----------
const assinatura = (n) => (!n ? null : n.type === 'dir' ? 'd' : JSON.stringify([n.size, n.parts, n.mtime]));

function mesclarMeta(base, local, remoto) {
  const out = { ...(remoto || {}), ...(local || {}) };
  const cb = base?.sync?.chats || {}, cl = local?.sync?.chats || {}, cr = remoto?.sync?.chats || {};
  const chats = {};
  for (const k of new Set([...Object.keys(cl), ...Object.keys(cr)])) {
    const l = cl[k], r = cr[k];
    let esc = !l ? r : !r ? l : (l.at || 0) >= (r.at || 0) ? l : r;
    esc = { ...esc, lastId: Math.max(l?.lastId || 0, r?.lastId || 0, cb[k]?.lastId || 0) };
    chats[k] = esc;
  }
  out.sync = { ...(remoto?.sync || {}), ...(local?.sync || {}), chats };
  // clé de chiffrement : la plus récente gagne (changement de mot de passe fait sur un autre PC)
  if (local?.cifra || remoto?.cifra) out.cifra = (local?.cifra?.at || 0) >= (remoto?.cifra?.at || 0) ? (local?.cifra || remoto.cifra) : remoto.cifra;
  // dossiers = canaux : regroupe par canal (la plus récente gagne ; lastId = le plus grand)
  const porCanal = new Map();
  for (const lado of [base?.pastas, remoto?.pastas, local?.pastas]) {
    for (const et of Object.values(lado || {})) {
      if (!et || !et.ref) continue;
      const id = String(et.ref.id);
      const atual = porCanal.get(id);
      const lastId = Math.max(atual?.lastId || 0, et.lastId || 0);
      porCanal.set(id, !atual || (et.at || 0) >= (atual.at || 0) ? { ...et, lastId } : { ...atual, lastId });
    }
  }
  const ids = new Set([...Object.values(local?.pastas || {}), ...Object.values(remoto?.pastas || {})].filter((e) => e && e.ref).map((e) => String(e.ref.id)));
  out.pastas = {};
  for (const id of ids) { const e = porCanal.get(id); out.pastas[keyOf(e.path)] = e; }
  return out;
}

/** Fusion à 3 voies des index (JSON de IndexStore.toJSON). Renvoie {json, igualAoRemoto}. */
function mesclarIndices(base, local, remoto) {
  const mapa = (j) => new Map((j?.nodes || []).filter((n) => n.path !== '/').map((n) => [keyOf(n.path), n]));
  const B = mapa(base), L = mapa(local), R = mapa(remoto);
  const out = new Map();
  for (const k of new Set([...L.keys(), ...R.keys()])) {
    const b = B.get(k), l = L.get(k), r = R.get(k);
    const sb = assinatura(b), sl = assinatura(l), sr = assinatura(r);
    let pega = null;
    if (l && r) pega = sl === sr ? l : sl === sb ? r : sr === sb ? l : ((r.mtime || 0) > (l.mtime || 0) ? r : l);
    else if (l) pega = b && sl === sb ? null : l;       // supprimé sur l’autre ordinateur
    else pega = b && sr === sb ? null : r;              // supprimé sur cet ordinateur
    if (pega) out.set(k, pega);
  }
  const meta = mesclarMeta(base?.meta, local?.meta, remoto?.meta);
  const nodes = [...out.values()];
  let igual = nodes.length === R.size && nodes.every((n) => assinatura(R.get(keyOf(n.path))) === assinatura(n));
  if (igual) igual = JSON.stringify(meta.sync?.chats || {}) === JSON.stringify(remoto?.meta?.sync?.chats || {}) && JSON.stringify(meta.pastas || {}) === JSON.stringify(remoto?.meta?.pastas || {}) && JSON.stringify(meta.cifra || null) === JSON.stringify(remoto?.meta?.cifra || null);
  return {
    json: { app: 'dracommc-teledisco', version: 1, rev: Math.max(local?.rev || 0, remoto?.rev || 0) + (igual ? 0 : 1), nodes, meta },
    igualAoRemoto: igual,
  };
}

module.exports = { importarConversas, mesclarIndices, categoria, nomeSeguro, chaveDoRef, chaveDaParte, PASTA_RAIZ };