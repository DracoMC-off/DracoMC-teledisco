'use strict';
// Dossiers = canaux privés, avec un faux Telegram et le vrai serveur de l’unité (HTTP/WebDAV).
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { IndexStore } = require('../src/index-store');
const { DriveServer } = require('../src/webdav');
const { Pastas } = require('../src/pastas');
const { mesclarIndices } = require('../src/sync');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tdpastas-'));
const agora = () => Math.floor(Date.now() / 1000);

class FakeTG {
  constructor() { this.canais = new Map(); this.prox = 100; this.main = { msgs: new Map(), n: 1 }; this.apagadas = []; this.chamadasCriar = 0; }
  _box(ref) { return ref ? this.canais.get(String(ref.id)) : this.main; }
  novoCanal(t) { const id = String(this.prox++); this.canais.set(id, { id, hash: 'h' + id, title: t, msgs: new Map(), n: 1 }); return { type: 'channel', id, hash: 'h' + id }; }
  postar(ref, nome, dados, legenda, date) { const b = this._box(ref); const id = b.n++; b.msgs.set(id, { id, date: date || agora(), message: legenda || '', info: { name: nome, size: dados.length, mime: '' }, data: dados }); return id; }
  async criarCanal(t) { this.chamadasCriar++; await new Promise((r) => setTimeout(r, 20)); return this.novoCanal(t); }
  async renomearCanal(ref, t) { this.canais.get(ref.id).title = t; }
  async uploadFile(local, name, caption, onP, ref) { const d = fs.readFileSync(local); return { msgId: this.postar(ref, name, d, caption), size: d.length }; }
  novoEnvio({ nome, ref }) { const ch = []; return { escrever: async (b) => { ch.push(Buffer.from(b)); }, concluir: async (caption) => { const d = Buffer.concat(ch); return { msgId: this.postar(ref, nome, d, caption), size: d.length }; }, cancelar() {} }; }
  async deleteMessages(ids, ref) { const b = this._box(ref); ids.forEach((i) => { b.msgs.delete(i); this.apagadas.push((ref ? ref.id : 'tdc') + ':' + i); }); }
  async encaminhar(de, ids, para) { const s = this._box(de), d = this._box(para); return ids.map((i) => { const m = s.msgs.get(i); if (!m) return null; const id = d.n++; d.msgs.set(id, { ...m, id }); return id; }); }
  async mensagensExistem(ref, ids) { const b = this._box(ref); return ids.map((i) => b.msgs.has(i)); }
  async canalExiste(ref) { return this.canais.has(String(ref.id)); }
  async meusCanais() { return [...this.canais.values()].map((c) => ({ id: c.id, hash: c.hash, title: c.title })); }
  async *varrerCanal(ref, minId) { const b = this._box(ref); for (const m of [...b.msgs.values()].reverse()) if (m.id > minId) yield { msg: m, info: m.info }; }
  async *readRange(pt, s, e) { const m = this._box(pt.chat || null).msgs.get(pt.msgId); if (!m) throw Object.assign(new Error('disparu'), { code: 'ENOENT' }); yield m.data.subarray(s, e + 1); }
}

function req(port, method, p, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, method, path: p.split('/').map(encodeURIComponent).join('/'), headers: { Authorization: 'Bearer t', ...headers } }, (res) => {
      const ch = []; res.on('data', (c) => ch.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(ch) }));
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}

(async () => {
  const tg = new FakeTG();
  const index = new IndexStore(path.join(tmp, 'i.json'));
  let srv;
  const engine = { index, tg, log: () => {}, apagarOrfas: (p) => srv._deleteOrphans(p) };
  const pa = new Pastas(engine);
  pa._agendar = () => {}; // dans le test, appelons processarPendentes à la main
  srv = new DriveServer({ index, storage: tg, tmpDir: path.join(tmp, 't'), token: 't', log: () => {},
    ganchos: { canalPara: (p) => pa.canalPara(p), aoCriarPasta: (p) => pa.aoCriarPasta(p), aoMover: (a, b, c) => pa.aoMover(a, b, c), antesDeApagar: (p) => pa.antesDeApagar(p) } });
  const port = await srv.listen(0);
  const url = (p) => p;

  // 1) nouveau dossier dans l’unité -> canal privé ; les fichiers vont dans le canal du dossier
  assert.strictEqual((await req(port, 'MKCOL', url('/Fotos'))).status, 201);
  const [r1, r2] = await Promise.all([req(port, 'PUT', '/Fotos/la.jpg', Buffer.from('AAAA')), req(port, 'PUT', '/Fotos/b.jpg', Buffer.from('BB'))]);
  assert.strictEqual(r1.status, 201); assert.strictEqual(r2.status, 201);
  await pa.processarPendentes();
  assert.strictEqual(tg.chamadasCriar, 1, 'un seul canal par dossier, même avec des envois simultanés');
  const canalFotos = [...tg.canais.values()][0];
  assert.strictEqual(canalFotos.title, 'Fotos');
  assert.strictEqual(canalFotos.msgs.size, 2, 'fichiers gardés dans le canal du dossier');
  assert.strictEqual(index.get('/Fotos/la.jpg').parts[0].chat.id, canalFotos.id);
  await req(port, 'MKCOL', '/Fotos/2024');
  await req(port, 'PUT', '/Fotos/2024/c.txt', Buffer.from('CCC'));
  assert.strictEqual(canalFotos.msgs.size, 3, 'le sous-dossier utilise le canal du dossier parent');
  await req(port, 'PUT', '/solto.txt', Buffer.from('racine'));
  assert.strictEqual(tg.main.msgs.size, 1, 'un fichier à la racine va dans le canal principal');
  assert.strictEqual((await req(port, 'GET', '/Fotos/la.jpg')).body.toString(), 'AAAA');
  console.log('OK : le nouveau dossier devient un canal et garde les fichiers');

  // 2) déplacer un fichier vers un dossier -> transféré vers son canal, supprimé du canal principal
  await req(port, 'MOVE', '/solto.txt', null, { Destination: '/Fotos/solto.txt' });
  await pa.processarPendentes();
  assert.strictEqual(tg.main.msgs.size, 0);
  assert.strictEqual(canalFotos.msgs.size, 4);
  assert.strictEqual((await req(port, 'GET', '/Fotos/solto.txt')).body.toString(), 'racine');
  console.log('OK : le fichier déplacé vers le dossier va dans son canal');

  // 3) renommer le dossier -> renomme le canal
  await req(port, 'MOVE', '/Fotos', null, { Destination: '/Imagens' });
  assert.strictEqual(canalFotos.title, 'Imagens');
  assert.ok(pa.entrada('/Imagens'));
  console.log('OK : renommer le dossier renomme le canal');

  // 4) supprimer un fichier du dossier supprime le message du canal
  await req(port, 'DELETE', '/Imagens/b.jpg');
  assert.strictEqual(canalFotos.msgs.size, 3);
  console.log('OK : supprimer un fichier le supprime dans le canal');

  // 5) un canal créé par le téléphone devient un dossier ; les envois du téléphone apparaissent
  const cel = tg.novoCanal('Mes backup de fotos');
  tg.postar(cel, 'praia.jpg', Buffer.from('PRAIA'));
  const pdfId = tg.postar(cel, 'nota.pdf', Buffer.from('PDF'));
  await pa.detectar(); await pa.importar();
  assert.ok(index.get('/Mes backup de fotos/praia.jpg'), 'le nouveau canal est devenu un dossier');
  assert.strictEqual((await req(port, 'GET', '/Mes backup de fotos/praia.jpg')).body.toString(), 'PRAIA');
  tg.postar(cel, 'après.mp4', Buffer.from('V'));
  await pa.detectar(); await pa.importar();
  assert.ok(index.get('/Mes backup de fotos/après.mp4'), 'un nouvel envoi depuis le téléphone apparaît');
  await pa.importar();
  assert.strictEqual(index.list('/Mes backup de fotos').length, 3, 'sans doublon');
  // les fichiers envoyés par l’unité ne sont pas importés de nouveau
  assert.deepStrictEqual(index.list('/Imagens').map((n) => n.path).sort(), ['/Imagens/2024', '/Imagens/la.jpg', '/Imagens/solto.txt']);
  console.log('OK : le canal créé depuis le téléphone devient un dossier synchronisé');

  // 6) supprimé depuis le téléphone -> disparaît du dossier ; renommé depuis le téléphone -> dossier renommé
  tg.canais.get(cel.id).msgs.delete(pdfId);
  await pa.verificarApagados();
  assert.ok(!index.get('/Mes backup de fotos/nota.pdf'));
  tg.canais.get(cel.id).title = 'Backup Celular';
  await pa.detectar();
  assert.ok(index.get('/Backup Celular/praia.jpg'), 'le dossier a suivi le nom du canal');
  console.log('OK : supprimer et renommer depuis le téléphone se reflète dans l’unité');

  // 7) supprimer tout le dossier : canal et messages restent ; ne revient pas seul ; permet de le restaurer
  const antes = canalFotos.msgs.size;
  await req(port, 'DELETE', '/Imagens');
  assert.strictEqual(canalFotos.msgs.size, antes, 'supprimer le dossier ne supprime pas le canal');
  await pa.detectar(); await pa.importar();
  assert.ok(!index.get('/Imagens'), 'le dossier retiré ne revient pas seul');
  for (const m of canalFotos.msgs.values()) m.date -= 3600; // anciens messages (récupérables)
  pa.reativar(pa.lista().find((x) => x.path === '/Imagens').chave);
  await pa.importar();
  assert.ok(index.get('/Imagens/2024/c.txt'), 'revient dans le même chemin (sous-dossier)');
  assert.ok(index.get('/Imagens/la.jpg') && index.get('/Imagens/solto.txt'));
  console.log('OK : supprimer le dossier préserve le canal et permet de le restaurer');

  // 8) canal supprimé dans Telegram -> le dossier quitte l’unité
  tg.canais.delete(cel.id);
  await pa.detectar();
  assert.ok(!index.get('/Backup Celular'));
  console.log('OK : le canal supprimé dans Telegram disparaît de l’unité');

  // 9) autre ordinateur : les dossiers voyagent dans la fusion
  const base = { rev: 1, nodes: [], meta: {} };
  const local = index.toJSON();
  const r = mesclarIndices(base, { rev: 1, nodes: [], meta: {} }, local);
  assert.ok(Object.values(r.json.meta.pastas).some((e) => e.title === 'Imagens'));
  console.log('OK : les dossiers-canaux vont vers les autres ordinateurs');

  await srv.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('TOUT OK');
  process.exit(0);
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
