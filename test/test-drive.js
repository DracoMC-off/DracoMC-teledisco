'use strict';
// Test de bout en bout SANS Telegram : stockage factice dans un dossier local,
// vrai serveur WebDAV et vrai montage avec rclone + WinFsp.
// Utilisation : node test/test-drive.js
const fs = require('fs');
const fsp = fs.promises; // dans l’unité montée, utilise TOUJOURS async : le même processus sert les fichiers
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { IndexStore } = require('../src/index-store');
const { DriveServer } = require('../src/webdav');
const { Mounter, freeLetters } = require('../src/mount');

class FakeStorage {
  constructor(dir) { this.dir = dir; this.n = 1; this.uploads = 0; this.deleted = []; fs.mkdirSync(dir, { recursive: true }); }
  async uploadFile(local, name, caption, onP) { const id = this.n++; fs.copyFileSync(local, path.join(this.dir, String(id))); this.uploads++; onP && onP(1); return { msgId: id, size: fs.statSync(local).size }; }
  novoEnvio() { const ch = []; return { escrever: async (b) => { ch.push(Buffer.from(b)); }, concluir: async () => { const id = this.n++; const d = Buffer.concat(ch); fs.writeFileSync(path.join(this.dir, String(id)), d); this.uploads++; return { msgId: id, size: d.length }; }, cancelar() {} }; }
  async deleteMessages(ids) { for (const id of ids) { fs.rmSync(path.join(this.dir, String(id)), { force: true }); this.deleted.push(id); } }
  async *readRange(pt, s, e) { const id = typeof pt === 'object' ? pt.msgId : pt; const fd = fs.openSync(path.join(this.dir, String(id)), 'r'); try { let pos = s; while (pos <= e) { const len = Math.min(1 << 20, e - pos + 1); const b = Buffer.alloc(len); const r = fs.readSync(fd, b, 0, len, pos); if (!r) break; yield b.subarray(0, r); pos += r; } } finally { fs.closeSync(fd); } }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');

(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'teledisco-test-'));
  const index = new IndexStore(path.join(base, 'indice.json'));
  const storage = new FakeStorage(path.join(base, 'fake-telegram'));
  const token = 'tok' + Date.now();
  const server = new DriveServer({ index, storage, tmpDir: path.join(base, 'temp'), token, log: console.log });
  const port = await server.listen(0);
  console.log('serveur sur le port', port);

  // 1) tests HTTP directs
  const H = { Authorization: `Bearer ${token}` };
  let r = await fetch(`http://127.0.0.1:${port}/`, { method: 'PROPFIND', headers: { ...H, Depth: '1' } });
  assert.strictEqual(r.status, 207);
  r = await fetch(`http://127.0.0.1:${port}/`, { method: 'PROPFIND' });
  assert.strictEqual(r.status, 401, 'sans jeton doit refuser');
  r = await fetch(`http://127.0.0.1:${port}/Dossier%20A`, { method: 'MKCOL', headers: H });
  assert.strictEqual(r.status, 201);
  const data = crypto.randomBytes(3 * 1024 * 1024 + 123);
  r = await fetch(`http://127.0.0.1:${port}/Dossier%20A/fichier%20%C3%A7.bin`, { method: 'PUT', headers: H, body: data });
  assert.strictEqual(r.status, 201);
  r = await fetch(`http://127.0.0.1:${port}/Dossier%20A/fichier%20%C3%A7.bin`, { headers: { ...H, Range: 'bytes=1048570-2097160' } });
  assert.strictEqual(r.status, 206);
  const part = Buffer.from(await r.arrayBuffer());
  assert.ok(part.equals(data.subarray(1048570, 2097161)), 'plage incorrecte');
  r = await fetch(`http://127.0.0.1:${port}/Dossier%20A/fichier%20%C3%A7.bin`, { method: 'MOVE', headers: { ...H, Destination: `http://127.0.0.1:${port}/Dossier%20A/renomeado.bin` } });
  assert.strictEqual(r.status, 201);
  assert.ok(index.get('/Dossier A/renomeado.bin') && !index.get('/Dossier A/fichier ç.bin'));
  assert.strictEqual(storage.uploads, 1, 'déplacer ne doit pas renvoyer');
  console.log('OK : HTTP (PROPFIND, MKCOL, PUT, Range, MOVE, token)');

  // 2) montage réel
  const letter = (await freeLetters()).reverse()[0];
  const mounter = new Mounter({ rclonePath: path.join(__dirname, '..', 'vendor', 'rclone.exe'), cacheDir: path.join(base, 'cache'), log: (...a) => console.log(...a) });
  const m = await mounter.mount({ letter, port, token, label: 'TeleDiscoTeste', cacheSizeGB: 1 });
  console.log('monté', m);
  try {
    const root = `${letter}:\\`;
    const ls = await fsp.readdir(root);
    assert.deepStrictEqual(ls, ['Dossier A']);
    const got = await fsp.readFile(path.join(root, 'Dossier A', 'renomeado.bin'));
    assert.strictEqual(sha(got), sha(data), 'lecture par l’unité différente');
    console.log('OK : lecture par l’unité', letter);

    await fsp.mkdir(path.join(root, 'Nouveau Dossier', 'Sub'), { recursive: true });
    const big = crypto.randomBytes(12 * 1024 * 1024);
    await fsp.writeFile(path.join(root, 'Nouveau Dossier', 'Sub', 'grand.dat'), big);
    await fsp.writeFile(path.join(root, 'nota.txt'), 'bonjour TeleDisco');
    await fsp.rename(path.join(root, 'nota.txt'), path.join(root, 'Nouveau Dossier', 'nota-movida.txt'));
    // attend que le write-back de rclone envoie
    for (let i = 0; i < 60; i++) {
      const n = index.get('/Nouveau Dossier/Sub/grand.dat');
      const t = index.get('/Nouveau Dossier/nota-movida.txt');
      if (n && n.size === big.length && t && t.size > 0 && !index.get('/nota.txt')) break;
      await sleep(500);
    }
    const n = index.get('/Nouveau Dossier/Sub/grand.dat');
    assert.ok(n && n.size === big.length, 'grand fichier non arrivé dans l’index');
    const chunks = [];
    for (const p of n.parts) for await (const b of storage.readRange(p, 0, p.size - 1)) chunks.push(b);
    assert.strictEqual(sha(Buffer.concat(chunks)), sha(big), 'contenu envoyé différent');
    assert.ok(index.get('/Nouveau Dossier/nota-movida.txt'), 'renommer entre dossiers a échoué');
    console.log('OK : écriture, dossiers et déplacement par l’unité');

    await fsp.rm(path.join(root, 'Nouveau Dossier'), { recursive: true, force: true });
    for (let i = 0; i < 40 && index.get('/Nouveau Dossier'); i++) await sleep(500);
    assert.ok(!index.get('/Nouveau Dossier'), 'supprimer le dossier a échoué');
    console.log('OK : suppression du dossier ; messages supprimés :', storage.deleted.length);
    assert.ok(!fs.existsSync(path.join(base, 'temp')), 'l’envoi direct ne doit pas créer de dossier temporaire');
    const cacheBytes = fs.existsSync(path.join(base, 'cache')) ? fs.readdirSync(path.join(base, 'cache'), { recursive: true }).map((f) => { try { const st = fs.statSync(path.join(base, 'cache', f)); return st.isFile() ? st.size : 0; } catch { return 0; } }).reduce((a, b) => a + b, 0) : 0;
    assert.strictEqual(cacheBytes, 0, 'le mode direct ne doit pas garder de cache sur le disque');
    console.log('OK : rien d’enregistré sur le disque local (sans temp ni cache)');
  } finally {
    await mounter.unmount();
    await server.close();
  }
  console.log('\nTOUS LES TESTS SONT PASSÉS');
  process.exit(0);
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
