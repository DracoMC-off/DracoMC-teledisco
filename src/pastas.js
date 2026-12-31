'use strict';
// Dossiers = canaux privés.
//  - Chaque dossier créé à la racine de l’unité (sauf \Telegram) reçoit un canal privé du même nom ;
//    les fichiers de ce dossier (et de ses sous-dossiers) vont dans ce canal.
//  - Chaque canal privé vous appartenant (même créé depuis le téléphone) devient un dossier dans l’unité ; ce qui est
//    envoyé dans le canal apparaît dans le dossier, et ce qui est supprimé dans le canal disparaît du dossier.
//  - Renommer le dossier renomme le canal (et vice-versa).
//  - Supprimer tout le dossier le retire seulement de l’unité : le canal et les fichiers restent dans Telegram
//    (protection contre la perte). Permet de le restaurer dans l’onglet Synchroniser.
// Tout reste dans l’index (meta.pastas), ainsi les autres ordinateurs le reçoivent aussi.
const path = require('path');
const { keyOf, parentOf, baseOf, norm } = require('./index-store');
const { nomeSeguro, chaveDaParte, PASTA_RAIZ } = require('./sync');

const ESPERA_LEGENDA = 10 * 60 * 1000; // fichiers envoyés par l’unité d’un autre PC : attend que son index arrive
const tag = (pt) => chaveDaParte(pt) || 'tdc:' + pt.msgId;

class Pastas {
  /** @param {import('./engine').Engine} engine */
  constructor(engine) {
    this.e = engine;
    this.pendentes = new Set();
    this._criando = new Map();
    this._timer = null;
  }

  get index() { return this.e.index; }
  get tg() { return this.e.tg; }
  log(...a) { this.e.log(...a); }

  mapa() { const m = this.index.meta; if (!m.pastas || typeof m.pastas !== 'object') m.pastas = {}; return m.pastas; }

  /** Dossier racine qui contient p ("/Photos/2024/a.jpg" -> "/Photos") ; null pour la racine et pour \Telegram. */
  topo(p) {
    const n = norm(p);
    const seg = n.split('/')[1];
    if (!seg) return null;
    const t = '/' + seg;
    if (keyOf(t) === keyOf(PASTA_RAIZ)) return null;
    return t;
  }

  entrada(top) { return top ? this.mapa()[keyOf(top)] || null : null; }
  porCanal(id) { return Object.values(this.mapa()).find((x) => x.ref && String(x.ref.id) === String(id)) || null; }

  /** Canal où enregistrer un nouveau fichier dans p (null = canal principal TeleDisco). Crée le canal si nécessaire. */
  async canalPara(p) {
    const top = this.topo(p);
    if (!top || norm(p) === top) return null;
    const node = this.index.get(top);
    if (!node || node.type !== 'dir') return null;
    const e = this.entrada(top);
    if (e && !e.off) return e.ref;
    return (await this._criar(top)).ref;
  }

  _criar(top) {
    const k = keyOf(top);
    if (this._criando.has(k)) return this._criando.get(k);
    const pr = (async () => {
      const antiga = this.mapa()[k];
      if (antiga && antiga.off) { // dossier revenu : réutilise l’ancien canal
        antiga.off = false; antiga.at = Date.now(); antiga.lastId = 0;
        this.index.changed();
        this.log(`Dossier « ${baseOf(top)} » réactivé sur le canal « ${antiga.title} ».`);
        return antiga;
      }
      const titulo = baseOf(top);
      const ref = await this.tg.criarCanal(titulo);
      const e = { path: top, title: titulo, ref, lastId: 0, at: Date.now() };
      this.mapa()[k] = e;
      this.index.changed();
      this.log(`Canal privé « ${titulo} » créé pour le dossier ${top}.`);
      return e;
    })().finally(() => this._criando.delete(k));
    this._criando.set(k, pr);
    return pr;
  }

  // ---------- hooks de l’unité (WebDAV) ----------
  aoCriarPasta(p) { const t = this.topo(p); if (t) { this.pendentes.add(t); this._agendar(); } }

  aoMover(from, to, copia) {
    const deTop = this.topo(from), paraTop = this.topo(to);
    const e = this.entrada(deTop);
    if (!copia && e && norm(from) === deTop) {
      if (paraTop && norm(to) === paraTop) { // dossier racine renommé -> renomme le canal
        delete this.mapa()[keyOf(deTop)];
        e.path = paraTop; e.title = baseOf(paraTop); e.at = Date.now();
        this.mapa()[keyOf(paraTop)] = e;
        this.index.changed();
        if (!e.off) this.tg.renomearCanal(e.ref, e.title).then(() => this.log(`Canal renommé en « ${e.title} ».`)).catch((x) => this.log('Impossible de renommer le canal :', x.errorMessage || x.message));
        return;
      }
      // le dossier a quitté la racine : le canal reste conservé (désactivé)
      e.off = true; e.at = Date.now(); this.index.changed();
    }
    if (paraTop) { this.pendentes.add(paraTop); this._agendar(); }
  }

  /** Avant de supprimer p. Renvoie true si les messages ne doivent pas être supprimés (dossier-canal entier). */
  antesDeApagar(p) {
    const top = this.topo(p);
    const e = this.entrada(top);
    if (!e || norm(p) !== top || e.off) return false;
    e.off = true; e.at = Date.now();
    this.index.changed();
    this.log(`Dossier « ${baseOf(top)} » retiré de l’unité. Le canal « ${e.title} » et les fichiers restent dans Telegram (restauration possible dans l’onglet Synchroniser).`);
    return true;
  }

  _agendar() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.processarPendentes().catch((x) => this.log('Dossiers:', x.errorMessage || x.message)), 8000);
  }

  /** Crée les canaux des nouveaux dossiers et déplace vers le bon canal les fichiers qui ont changé de dossier. */
  async processarPendentes() {
    const lista = [...this.pendentes];
    this.pendentes.clear();
    for (const top of lista) {
      const node = this.index.get(top);
      if (!node || node.type !== 'dir') continue;
      const e = this.entrada(top);
      const ref = e && !e.off ? e.ref : (await this._criar(top)).ref;
      await this.realocar(top, ref);
    }
  }

  /** Les fichiers du dossier qui sont dans un autre canal sont transférés vers le canal du dossier (sans renvoi). */
  async realocar(top, ref) {
    const grupos = new Map(); // origine -> [{node, i}]
    const walk = (k) => {
      for (const ck of this.index.children.get(k) || []) {
        const n = this.index.nodes.get(ck);
        if (!n) continue;
        if (n.type === 'dir') { walk(ck); continue; }
        (n.parts || []).forEach((pt, i) => {
          if (pt.chat && pt.chat.type === 'channel' && String(pt.chat.id) === String(ref.id)) return;
          const og = pt.chat ? JSON.stringify(pt.chat) : 'tdc';
          if (!grupos.has(og)) grupos.set(og, []);
          grupos.get(og).push({ n, i });
        });
      }
    };
    walk(keyOf(top));
    let movidos = 0;
    for (const [og, itens] of grupos) {
      const de = og === 'tdc' ? null : JSON.parse(og);
      for (let a = 0; a < itens.length; a += 100) {
        const lote = itens.slice(a, a + 100);
        let novos;
        try { novos = await this.tg.encaminhar(de, lote.map((x) => x.n.parts[x.i].msgId), ref); }
        catch (x) { this.log('Impossible de transférer les fichiers vers le canal du dossier :', x.errorMessage || x.message); continue; }
        const antigos = [];
        lote.forEach((x, j) => {
          if (!novos[j]) return;
          const velho = x.n.parts[x.i];
          antigos.push(velho);
          x.n.parts[x.i] = { ...velho, msgId: novos[j], chat: ref, dono: true };
          movidos++;
        });
        this.index.changed();
        await this.e.apagarOrfas(antigos);
      }
    }
    if (movidos) this.log(`${movidos} fichier(s) gardé(s) dans le canal du dossier ${top}.`);
  }

  // ---------- canaux créés depuis le téléphone ----------
  /** Recherche les canaux privés vous appartenant : les nouveaux deviennent des dossiers, les renommés renomment le dossier, les supprimés disparaissent de l’unité. */
  async detectar() {
    const canais = await this.tg.meusCanais();
    const chats = this.index.meta.sync?.chats || {};
    const vistos = new Set();
    for (const c of canais) {
      vistos.add(String(c.id));
      const e = this.porCanal(c.id);
      if (e) {
        if (e.off || c.title === e.title) continue;
        const novo = '/' + nomeSeguro(c.title, 'Canal');
        if (keyOf(novo) !== keyOf(e.path) && !this.index.get(novo) && this.index.get(e.path)) {
          this.index.move(e.path, novo);
          delete this.mapa()[keyOf(e.path)];
          this.mapa()[keyOf(novo)] = e;
          this.log(`Canal renommé dans Telegram : le dossier ${e.path} devient ${novo}.`);
          e.path = novo;
        }
        e.title = c.title; e.at = Date.now();
        this.index.changed();
        continue;
      }
      if (chats['c' + c.id] && chats['c' + c.id].on) continue; // déjà importé par l’onglet Synchroniser (\Telegram)
      let p = '/' + nomeSeguro(c.title, 'Canal');
      const existente = this.index.get(p);
      if (existente && existente.type !== 'dir') continue;
      const ocupada = this.entrada(p);
      if (ocupada && !ocupada.off) { p = p + ' (canal)'; if (this.index.get(p) || this.entrada(p)) continue; }
      this.index.mkdirp(p, true);
      this.mapa()[keyOf(p)] = { path: this.index.get(p).path, title: c.title, ref: { type: 'channel', id: String(c.id), hash: String(c.hash) }, lastId: 0, at: Date.now() };
      this.index.changed();
      this.log(`Canal privé « ${c.title} » trouvé : devenu le dossier ${p} dans l’unité.`);
    }
    // canaux supprimés dans Telegram
    for (const e of Object.values(this.mapa())) {
      if (e.off || vistos.has(String(e.ref.id))) continue;
      if (await this.tg.canalExiste(e.ref)) continue;
      e.off = true; e.apagado = true; e.at = Date.now();
      if (this.index.get(e.path)) this.index.remove(e.path);
      this.index.changed();
      this.log(`Le canal « ${e.title} » a été supprimé dans Telegram : le dossier ${e.path} a quitté l’unité.`);
    }
  }

  /** Importe dans les dossiers ce qui a été envoyé directement dans nos canaux (par le téléphone, par exemple). */
  async importar() {
    const conhecidas = new Set();
    for (const n of this.index.nodes.values()) if (n.type === 'file') for (const pt of n.parts || []) conhecidas.add(tag(pt));
    let total = 0;
    for (const e of Object.values(this.mapa())) {
      if (e.off) continue;
      if (!this.index.get(e.path)) this.index.mkdirp(e.path, true);
      const ck = 'c' + e.ref.id;
      let maior = e.lastId || 0, novos = 0, menorAdiado = Infinity;
      for await (const { msg, info } of this.tg.varrerCanal(e.ref, e.lastId || 0)) {
        maior = Math.max(maior, msg.id);
        if (!info || conhecidas.has(ck + ':' + msg.id)) continue;
        const legenda = String(msg.message || '');
        let destino = `${e.path}/${nomeSeguro(info.name, 'fichier_' + msg.id)}`;
        if (legenda.startsWith('🔒 ')) continue; // fichier chiffré envoyé par l’unité : seul l’index connaît son nom
        if (legenda.startsWith('📁 ')) {
          // envoyé par l’unité (peut-être depuis un autre PC) : attend son index puis récupère le chemin d’origine
          if (/\(parte \d+(\/\d+)?\)$/.test(legenda)) continue;
          if (Date.now() - msg.date * 1000 < ESPERA_LEGENDA) { menorAdiado = Math.min(menorAdiado, msg.id); continue; }
          const orig = norm(legenda.slice(2).trim());
          const rel = orig.split('/').slice(2).join('/');
          if (rel) destino = `${e.path}/${rel.split('/').map((s) => nomeSeguro(s)).join('/')}`;
        }
        const dir = parentOf(destino);
        const dn = this.index.get(dir);
        if (dn && dn.type !== 'dir') continue;
        this.index.mkdirp(dir, true);
        let p = destino;
        if (this.index.get(p)) { const ext = path.posix.extname(p); const b = p.slice(0, p.length - ext.length); for (let i = 2; this.index.get(p); i++) p = `${b} (${i})${ext}`; }
        const parte = { msgId: msg.id, size: info.size, chat: e.ref, dono: true };
        if (info.thumb) parte.thumb = info.thumb;
        this.index.putFile(p, { size: info.size, parts: [parte], mtime: (msg.date || 0) * 1000 || Date.now() });
        conhecidas.add(ck + ':' + msg.id);
        novos++; total++;
      }
      if (menorAdiado !== Infinity) maior = Math.max(e.lastId || 0, Math.min(maior, menorAdiado - 1));
      if (maior !== e.lastId) { e.lastId = maior; this.index.changed(); }
      if (novos) this.log(`Canal « ${e.title} » : ${novos} nouveau(x) fichier(s) dans le dossier ${e.path}.`);
    }
    return total;
  }

  /** Les fichiers supprimés directement dans le canal (depuis le téléphone) disparaissent du dossier. */
  async verificarApagados() {
    for (const e of Object.values(this.mapa())) {
      if (e.off) continue;
      const itens = [];
      const walk = (k) => {
        for (const ck of this.index.children.get(k) || []) {
          const n = this.index.nodes.get(ck);
          if (!n) continue;
          if (n.type === 'dir') walk(ck);
          else for (const pt of n.parts || []) if (pt.chat && String(pt.chat.id) === String(e.ref.id)) itens.push({ n, id: pt.msgId });
        }
      };
      walk(keyOf(e.path));
      const sumiram = new Set();
      for (let a = 0; a < itens.length; a += 100) {
        const lote = itens.slice(a, a + 100);
        const existe = await this.tg.mensagensExistem(e.ref, lote.map((x) => x.id));
        lote.forEach((x, j) => { if (!existe[j]) sumiram.add(x.n.path); });
      }
      for (const p of sumiram) {
        if (!this.index.get(p)) continue;
        const restos = this.index.remove(p);
        await this.e.apagarOrfas(restos.filter((pt) => !(pt.chat && String(pt.chat.id) === String(e.ref.id))));
      }
      if (sumiram.size) this.log(`Canal « ${e.title} » : ${sumiram.size} fichier(s) supprimé(s) dans Telegram ont quitté le dossier.`);
    }
  }

  /** Restaure un dossier qui a été retiré de l’unité. */
  reativar(chave) {
    const e = this.mapa()[chave];
    if (!e) throw new Error('Dossier introuvable.');
    if (e.apagado) throw new Error('Ce canal a été supprimé dans Telegram.');
    let p = e.path;
    if (this.index.get(p) && this.entrada(p) !== e) throw new Error(`Un autre dossier existe déjà à ${p}. Renommez-le d’abord.`);
    e.off = false; e.lastId = 0; e.at = Date.now();
    this.index.mkdirp(p, true);
    this.index.changed();
    return e;
  }

  lista() {
    return Object.entries(this.mapa()).map(([k, e]) => {
      let arquivos = 0;
      if (!e.off) for (const n of this.index.nodes.values()) if (n.type === 'file' && keyOf(n.path).startsWith(k + '/')) arquivos++;
      return { chave: k, path: e.path, title: e.title, off: !!e.off, apagado: !!e.apagado, arquivos };
    }).sort((a, b) => a.path.localeCompare(b.path, 'fr-FR'));
  }
}

module.exports = { Pastas, tag };
