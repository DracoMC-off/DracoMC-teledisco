'use strict';
// Préchargeur d’icônes et de miniatures.
// Ce qui ralentit un dossier n’est pas la liste des fichiers (elle est instantanée) : c’est Windows qui ouvre chaque
// fichier pour dessiner la miniature (photos, vidéos, PDF, Office) ou extraire l’icône du .exe.
// Ici, un processus séparé, en priorité basse, demande à Windows lui-même de générer ces miniatures
// et icônes de toute l’unité, un fichier à la fois. Il est gardé dans son cache (thumbcache/iconcache), qui
// survit aux redémarrages — ainsi, à l’ouverture d’un dossier, les icônes apparaissent déjà prêtes.
// IMPORTANT : fonctionne dans un autre processus (PowerShell), car ce processus sert l’unité.
const { spawn } = require('child_process');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');

const EXT = /\.(jpe?g|png|gif|webp|bmp|heic|tiff?|mp4|mkv|mov|avi|wmv|webm|m4v|3gp|mp3|m4a|flac|wma|pdf|docx|xlsx|pptx|exe|epub|psd|svg)$/i;
const LOTE = 40;
const SEM_RESPOSTA = 3 * 60 * 1000; // fichier bloqué : passe au suivant
const VALIDADE = 30 * 24 * 3600 * 1000; // refait après 30 jours (Windows a pu nettoyer son cache)

// Uniquement ASCII (PowerShell 5.1 lit un .ps1 sans BOM comme de l’ANSI).
const SCRIPT = String.raw`param([string]$Lista)
$ErrorActionPreference = 'Continue'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class XtdMini {
  [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int cx; public int cy; }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm); }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, [MarshalAs(UnmanagedType.Interface)] out object ppv);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
  static int Un(IShellItemImageFactory f, int tam, int flags) {
    IntPtr h; SIZE s = new SIZE(); s.cx = tam; s.cy = tam;
    int hr = f.GetImage(s, flags, out h);
    if (hr == 0 && h != IntPtr.Zero) DeleteObject(h);
    return hr;
  }
  public static int Gerar(string p) {
    object le = null;
    try {
      SHCreateItemFromParsingName(p, IntPtr.Zero, new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), out le);
      IShellItemImageFactory f = (IShellItemImageFactory)le;
      if (Un(f, 256, 0x18) == 0 && Un(f, 96, 0x18) == 0) return 1;
      int hr = Un(f, 256, 0);
      Un(f, 96, 0);
      Un(f, 32, 0);
      return hr == 0 ? 2 : hr;
    } catch (Exception et) { return Marshal.GetHRForException(et); }
    finally { if (le != null) Marshal.ReleaseComObject(le); }
  }
}
"@
$arqs = [IO.File]::ReadAllLines($Lista, [Text.Encoding]::UTF8)
for ($i = 0; $i -lt $arqs.Length; $i++) {
  [Console]::Out.WriteLine("A $i")
  [Console]::Out.Flush()
  $r = [XtdMini]::Gerar($arqs[$i])
  [Console]::Out.WriteLine("R $i $r")
  [Console]::Out.Flush()
}
[Console]::Out.WriteLine("FIN")
`;

const chave = (n) => `${n.path}|${n.mtime}|${n.size}`;

class Miniaturas {
  /**
   * @param {object} le
   * @param {string} le.dir     dossier de données
   * @param {object} le.index   IndexStore
   * @param {()=>string|null} le.lettre  lettre montée (null = arrêter)
   */
  constructor({ dir, index, letra, log, onChange, powershell }) {
    this.dir = dir;
    this.index = index;
    this.letra = letra;
    this.log = log || (() => {});
    this.onChange = onChange || (() => {});
    this.ps = powershell || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    this.arqFeitos = path.join(dir, 'miniaturas.json');
    this.feitos = new Map();
    try { for (const [k, t] of Object.entries(JSON.parse(fs.readFileSync(this.arqFeitos, 'utf8')))) if (Date.now() - t < VALIDADE) this.feitos.set(k, t); } catch {}
    this.prioridade = [];
    this.ativo = false;
    this.proc = null;
    this.atual = null;
    this._info = { feitos: 0, total: 0 };
  }

  iniciar(atraso = 45000) {
    if (this.ativo) return;
    this.ativo = true;
    clearTimeout(this._t1);
    this._t1 = setTimeout(() => this._ciclo(), atraso);
    this._t = setInterval(() => this._ciclo(), 10 * 60 * 1000); // fichiers nouveaux
  }

  parar() {
    this.ativo = false;
    clearTimeout(this._t1); clearTimeout(this._t2); clearInterval(this._t);
    this._matar();
    this._salvar();
    this.onChange();
  }

  _matar() {
    const p = this.proc;
    this.proc = null;
    if (p && p.pid) { try { p.kill(); } catch {} spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => {}); }
  }

  /** Dossier ouvert maintenant : ses fichiers passent en premier. */
  priorizar(arquivos) {
    if (!this.ativo) return;
    const novos = arquivos.filter((n) => n.type === 'file' && EXT.test(n.path) && !this.feitos.has(chave(n))).map((n) => n.path);
    if (!novos.length) return;
    const ja = new Set(novos);
    this.prioridade = novos.concat(this.prioridade.filter((p) => !ja.has(p))).slice(0, 500);
    if (!this.proc) { clearTimeout(this._t1); this._t1 = setTimeout(() => this._ciclo(), 3000); }
  }

  _candidatos() {
    const todos = [];
    for (const n of this.index.nodes.values()) if (n.type === 'file' && n.size > 0 && EXT.test(n.path)) todos.push(n);
    const pend = todos.filter((n) => !this.feitos.has(chave(n)));
    this._info = { feitos: todos.length - pend.length, total: todos.length };
    const porPath = new Map(pend.map((n) => [n.path, n]));
    const lote = [];
    for (const p of this.prioridade) { const n = porPath.get(p); if (n) { lote.push(n); porPath.delete(p); } if (lote.length >= LOTE) break; }
    this.prioridade = this.prioridade.filter((p) => porPath.has(p));
    if (lote.length < LOTE) {
      const resto = [...porPath.values()].sort((a, b) => (b.mtime || 0) - (a.mtime || 0)); // les plus récents d’abord
      lote.push(...resto.slice(0, LOTE - lote.length));
    }
    return lote;
  }

  async _ciclo() {
    if (!this.ativo || this.proc) return;
    const L = this.letra();
    if (!L) return;
    const lote = this._candidatos();
    this.onChange();
    if (!lote.length) return;
    const lista = path.join(this.dir, 'miniaturas-lista.txt');
    const script = path.join(this.dir, 'miniaturas.ps1');
    try {
      await fsp.writeFile(script, SCRIPT, 'ascii');
      await fsp.writeFile(lista, lote.map((n) => `${L}:` + n.path.replace(/\//g, '\\')).join('\r\n'), 'utf8');
    } catch (e) { this.log('Miniatures : impossible de préparer :', e.message); return; }

    const proc = spawn(this.ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Lista', lista], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    this.proc = proc;
    try { os.setPriority(proc.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    let buf = '', ultimo = Date.now(), atual = -1;
    const marcar = (i) => { const n = lote[i]; if (n) { this.feitos.set(chave(n), Date.now()); this._info.feitos++; } };
    proc.stdout.on('data', (d) => {
      ultimo = Date.now();
      buf += d.toString();
      let k;
      while ((k = buf.indexOf('\n')) >= 0) {
        const linha = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
        let m;
        if ((m = /^A (\d+)/.exec(linha))) { atual = Number(m[1]); this.atual = lote[atual] && lote[atual].path; }
        else if ((m = /^R (\d+)/.exec(linha))) { marcar(Number(m[1])); this.onChange(); }
      }
    });
    let acordar = null;
    const vigia = setInterval(() => {
      if (Date.now() - ultimo <= SEM_RESPOSTA) return;
      clearInterval(vigia);
      const i = Math.max(atual, 0);
      this.log('Miniatures : fichier trop lent, ignoré :', (lote[i] && lote[i].path) || '?');
      marcar(i);
      this._matar();
      // un processus bloqué dans une lecture de l’unité peut mettre du temps à quitter : continue après 30 s
      setTimeout(() => acordar && acordar(), 30000);
    }, 10000);
    proc.on('error', () => {});
    await new Promise((r) => { acordar = r; proc.on('exit', r); });
    clearInterval(vigia);
    if (this.proc === proc) this.proc = null;
    this.atual = null;
    this._salvar();
    this.onChange();
    if (this.ativo && this.letra()) { clearTimeout(this._t2); this._t2 = setTimeout(() => this._ciclo(), 1500); }
  }

  _salvar() {
    try { fs.writeFileSync(this.arqFeitos, JSON.stringify(Object.fromEntries(this.feitos))); } catch {}
  }

  info() { return { ativo: this.ativo, rodando: !!this.proc, feitos: this._info.feitos, total: this._info.total, atual: this.atual }; }
}

module.exports = { Miniaturas, EXT_MINIATURA: EXT };
