'use strict';
// Test de la synchronisation sans Telegram : import organisé par dossiers, sans doublons,
// sans suppression des messages des autres conversations, et fusion de l’index entre 2 ordinateurs.
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { IndexStore } = require('../src/index-store');
const { importarConversas, mesclarIndices, categoria, nomeSeguro } = require('../src/sync');
const { DriveServer } = require('../src/webdav');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tdsync-'));

// faux messages de la conversation « Messages enregistrés »
const msgs = [
  { id: 10, date: 1700000000, info: { name: 'foto_1.jpg', size: 1000, mime: 'image/jpeg', thumb: 'y' } },
  { id: 11, date: 1700000100, info: { name: 'App Legal.apk', size: 5000, mime: 'application/vnd.android.package-archive' } },
  { id: 12, date: 1700000200, info: { name: 'contrato.pdf', size: 300, mime: 'application/pdf' } },
  { id: 13, date: 1700000300, info: null }, // autocollant
  { id: 14, date: 1700000400, info: { name: 'contrato.pdf', size: 301, mime: 'application/pdf' } }, // même nom
  { id: 15, date: 1700000500, info: { name: 'filme:partie 1?.mkv', size: 9000, mime: 'video/x-matroska' } },
];
const tg = {
  async *varrerMidia(ref, minId) { for (const m of msgs) if (m.id > minId) yield { msg: { id: m.id, date: m.date }, info: m.info }; },
};

(async () => {
  // catégories
  assert.strictEqual(categoria('la.EXE'), 'Programmes');
  assert.strictEqual(categoria('x', 'video/mp4'), 'Vidéos');
  assert.strictEqual(categoria('x.rar'), 'Archives');
  assert.strictEqual(categoria('x.qqq'), 'Autres');
  assert.strictEqual(nomeSeguro('la:b?c.'), 'la_b_c');

  const index = new IndexStore(path.join(tmp, 'i.json'));
  const chat = { key: 'self', title: 'Messages Enregistrées', kind: 'salvas', ref: { type: 'self' }, on: true };
  index.meta.sync = { chats: { self: chat } };
  const n1 = await importarConversas(tg, index, [chat]);
  assert.strictEqual(n1, 5, 'devrait importer 5 fichiers');
  const raiz = '/Telegram/Messages Enregistrées';
  assert.ok(index.get(raiz + '/Photos/foto_1.jpg'));
  assert.ok(index.get(raiz + '/Programmes/App Legal.apk'));
  assert.ok(index.get(raiz + '/Documents/contrato.pdf'));
  assert.ok(index.get(raiz + '/Documents/contrato (2).pdf'), 'nom répété devient (2)');
  assert.ok(index.get(raiz + '/Vidéos/filme_partie 1_.mkv'), 'nom invalide sous Windows corrigé');
  assert.strictEqual(chat.lastId, 15);
  const foto = index.get(raiz + '/Photos/foto_1.jpg');
  assert.deepStrictEqual(foto.parts[0], { msgId: 10, size: 1000, chat: { type: 'self' }, thumb: 'y' });
  assert.strictEqual(foto.mtime, 1700000000 * 1000, 'date du fichier = date du message');
  console.log('OK : importe et organise par dossiers');

  // de nouveau : rien de dupliqué ; même en supprimant lastId (parcours complet), reconnaît ce qui est déjà venu
  chat.lastId = 0;
  index.move(raiz + '/Programmes/App Legal.apk', '/App renommé.apk');
  const n2 = await importarConversas(tg, index, [chat]);
  assert.strictEqual(n2, 0, 'ne peut pas dupliquer (même ce qui a été déplacé/renommé)');
  msgs.push({ id: 20, date: 1700001000, info: { name: 'nouveau.zip', size: 10, mime: 'application/zip' } });
  const n3 = await importarConversas(tg, index, [chat]);
  assert.strictEqual(n3, 1);
  assert.ok(index.get(raiz + '/Archives/nouveau.zip'));
  console.log('OK : synchronisation incrémentale sans doublon');

  // supprimer un fichier importé ne supprime pas le message de la conversation d’origine ; dans le canal, oui
  const apagadas = [];
  const srv = new DriveServer({ index, storage: { deleteMessages: async (ids) => apagadas.push(...ids) }, tmpDir: tmp, token: 'x', log: () => {} });
  index.putFile('/mon.txt', { size: 3, parts: [{ msgId: 999, size: 3 }] });
  await srv._deleteOrphans(index.remove(raiz + '/Photos/foto_1.jpg'));
  await srv._deleteOrphans(index.remove('/mon.txt'));
  assert.deepStrictEqual(apagadas, [999], 'seul le message du canal TeleDisco peut être supprimé');
  console.log('OK : supprimer dans l’unité ne supprime pas le message d’origine');

  // fusion entre 2 ordinateurs
  const mk = (nodes, meta) => ({ rev: 1, nodes: [{ path: '/', type: 'dir' }, ...nodes], meta: meta || {} });
  const f = (p, id, mtime = 1) => ({ path: p, type: 'file', size: 1, parts: [{ msgId: id, size: 1 }], mtime });
  const base = mk([f('/la.txt', 1), f('/b.txt', 2), f('/c.txt', 3), { path: '/P', type: 'dir' }]);
  const local = mk([f('/la.txt', 1), f('/c.txt', 33, 5), { path: '/P', type: 'dir' }, f('/P/local.txt', 4)]); // a supprimé b, a modifié c
  const remoto = mk([f('/la.txt', 1), f('/b.txt', 2), f('/c.txt', 3), f('/remoto.txt', 5)], { sync: { chats: { self: { on: true, lastId: 50, at: 2 } } } }); // a supprimé P, a créé distant
  const { json, igualAoRemoto } = mesclarIndices(base, local, remoto);
  const paths = json.nodes.map((n) => n.path).sort();
  assert.deepStrictEqual(paths, ['/P/local.txt', '/la.txt', '/c.txt', '/remoto.txt']);
  assert.strictEqual(json.nodes.find((n) => n.path === '/c.txt').parts[0].msgId, 33, 'modification locale conservée');
  assert.strictEqual(json.meta.sync.chats.self.lastId, 50);
  assert.strictEqual(igualAoRemoto, false);
  const idx2 = new IndexStore(path.join(tmp, 'j.json'));
  idx2.fromJSON(json);
  assert.ok(idx2.get('/P/local.txt'), 'dossier recréé pour le nouveau fichier');
  const r2 = mesclarIndices(remoto, remoto, remoto);
  assert.strictEqual(r2.igualAoRemoto, true);
  console.log('OK : fusion entre ordinateurs');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('TOUT OK');
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
