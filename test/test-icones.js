'use strict';
// Icônes/miniatures : lecture « paresseuse », région des icônes du .exe et préchargeur de Windows.
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { TelegramStorage, regiaoIconesPE } = require('../src/telegram');
const { Miniaturas } = require('../src/miniaturas');

const MB = 1024 * 1024;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tdicones-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'regedit.exe');

(async () => {
  // ---------- lecture : ouvrir le début d’un fichier ne télécharge pas 16 Mo ----------
  const tg = new TelegramStorage({ apiId: 1, apiHash: 'a'.repeat(32), session: '' });
  let pedidos = [], simult = 0, maxSimult = 0;
  tg._getChunk = async (part, o) => { pedidos.push(o); simult++; maxSimult = Math.max(maxSimult, simult); await sleep(30); simult--; return Buffer.alloc(MB, 1); };
  const part = { msgId: 1, size: 64 * MB };
  for await (const b of tg.readRange(part, 0, 16 * MB - 1)) { assert.ok(b.length); break; } // Windows a lu le début puis fermé
  await sleep(100);
  assert.ok(pedidos.length <= 2, `la miniature a téléchargé ${pedidos.length} blocs (attendu <= 2)`);
  pedidos = []; maxSimult = 0;
  let total = 0;
  for await (const b of tg.readRange(part, 0, 16 * MB - 1)) total += b.length;
  assert.strictEqual(total, 16 * MB);
  assert.strictEqual(maxSimult, 4, 'la lecture continue (copie) accélère à 4 en parallèle');
  console.log('OK : lire le début télécharge 1-2 blocs ; la copie continue à 4 en parallèle');

  // ---------- région des icônes d’un vrai .exe ----------
  const exe = fs.readFileSync(EXE);
  const r = regiaoIconesPE(exe.subarray(0, MB));
  assert.ok(r && r.inicio > 0 && r.inicio + r.tam <= exe.length, 'a trouvé la section de ressources du .exe');
  assert.strictEqual(regiaoIconesPE(Buffer.from('pas un exe')), null);
  console.log(`OK : icônes du regedit.exe dans ${r.inicio}..${r.inicio + r.tam} (${exe.length} octets)`);

  // gros .exe (icônes à la fin) : à l’ouverture du dossier, recherche le début ET le bloc des icônes ; ensuite vient du disque
  const ELECTRON = path.join(__dirname, '..', 'node_modules', 'electron', 'dist', 'electron.exe');
  const fd = fs.openSync(ELECTRON, 'r');
  const tamGrande = fs.fstatSync(fd).size;
  const lerArq = (o, n) => { const b = Buffer.alloc(Math.min(n, tamGrande - o)); fs.readSync(fd, b, 0, b.length, o); return b; };
  const grande = { subarray: (s, e) => lerArq(s, e - s) };
  const pe = regiaoIconesPE(lerArq(0, MB));
  assert.ok(pe.inicio > 100 * MB, 'dans electron.exe, les icônes se trouvent à la fin');
  const dir = path.join(tmp, 'previas');
  const falso = () => {
    const t = new TelegramStorage({ apiId: 1, apiHash: 'a'.repeat(32), session: '', cacheDir: dir });
    t._aquecerMensagens = async () => {};
    t._getChunk = async (pt, o) => { baixados.push(o); return lerArq(o, MB); };
    return t;
  };
  let baixados = [];
  const pexe = { msgId: 7, size: tamGrande, chat: { type: 'self' } };
  const t1 = falso();
  t1.preaquecer([{ path: '/Programmes/app.exe', parts: [pexe] }]);
  for (let i = 0; i < 100 && (t1._trabalhando || t1._filaPrev.length); i++) await sleep(20);
  await sleep(100);
  const esperado = [0];
  for (let o = Math.floor(pe.inicio / MB) * MB; o < pe.inicio + pe.tam; o += MB) if (o > 0) esperado.push(o);
  assert.deepStrictEqual([...new Set(baixados)].sort((a, b) => a - b), esperado);
  const t2 = falso(); baixados = [];
  const ler = async (s, e) => { const out = []; for await (const b of t2.readRange(pexe, s, e)) out.push(b); return Buffer.concat(out); };
  assert.ok((await ler(0, 4095)).equals(grande.subarray(0, 4096)));
  assert.ok((await ler(pe.inicio, pe.inicio + 999)).equals(grande.subarray(pe.inicio, pe.inicio + 1000)));
  assert.deepStrictEqual(baixados, [], 'l’en-tête et les icônes viennent du cache sur le disque');
  console.log('OK : .exe — début et bloc des icônes préchargés et gardés');

  // ---------- préchargeur de Windows (thumbcache/iconcache) ----------
  const pasta = path.join(tmp, 'unidade');
  fs.mkdirSync(pasta);
  const foto = path.join(process.env.SystemRoot, 'Web', 'Wallpaper', 'Windows', 'img0.jpg');
  const arqs = [];
  if (fs.existsSync(foto)) { fs.copyFileSync(foto, path.join(pasta, 'foto.jpg')); arqs.push('foto.jpg'); }
  fs.copyFileSync(EXE, path.join(pasta, 'programme.exe')); arqs.push('programme.exe');
  fs.writeFileSync(path.join(pasta, 'nota.txt'), 'x'); // pas besoin de miniature
  const raiz = pasta.slice(2).replace(/\\/g, '/'); // sans "C:"
  const nodes = new Map();
  for (const a of [...arqs, 'nota.txt']) nodes.set(a, { type: 'file', path: `${raiz}/${a}`, size: 10, mtime: 1 });
  const m = new Miniaturas({ dir: tmp, index: { nodes }, letra: () => pasta[0] });
  m.iniciar(0);
  for (let i = 0; i < 900 && (m.info().feitos < arqs.length); i++) await sleep(100);
  const inf = m.info();
  m.parar();
  assert.strictEqual(inf.total, arqs.length, 'seuls les fichiers avec icône/miniature sont comptés');
  assert.strictEqual(inf.feitos, arqs.length, 'icônes/miniatures générées');
  const m2 = new Miniaturas({ dir: tmp, index: { nodes }, letra: () => pasta[0] });
  assert.strictEqual(m2._candidatos().length, 0, 'ne refait pas après redémarrage');
  console.log(`OK : le préchargeur a généré ${inf.feitos} icônes/miniatures via Windows`);

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('TOUT OK');
  process.exit(0);
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
