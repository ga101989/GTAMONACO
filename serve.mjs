// Serveur local minimal avec requêtes partielles (Range) : node serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { pipeline, Readable } from 'node:stream'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'app'), port = +(process.argv[2] || process.env.PORT || 5178);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
// une requête abandonnée par la page ferme aussi le fichier
const envoie = (f, r) => { if (r.destroyed) return void f.destroy(); pipeline(f, r, () => { }); };
http.createServer((q, r) => {
  let p; try { p = path.normalize(decodeURIComponent(q.url.split('?')[0])); } catch { r.writeHead(400).end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p); if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(f, (e, s) => {
    if (r.destroyed) return;
    // Sans publication locale, ville.js utilise les données de app/data.
    if (e?.code === 'ENOENT' && p === '/ville/version.json') {
      r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return r.end('{}');
    }
    if (e || !s.isFile()) { r.writeHead(404).end('introuvable'); return; }
    const h = { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'Last-Modified': s.mtime.toUTCString(), ETag: `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"` };
    // fichier inchangé depuis la dernière visite : rien à renvoyer
    if (!q.headers.range && q.headers['if-none-match'] === h.ETag) { r.writeHead(304, h).end(); return; }
    // plusieurs extraits à la fois (multipart/byteranges) : zones.js réunit ainsi les morceaux d'un quartier
    const L = /^bytes=(\d+-\d+(\s*,\s*\d+-\d+){1,63})$/.exec(q.headers.range || '')?.[1].split(',').map(x => x.trim().split('-').map(Number));
    if (L && L.every(([a, b]) => a <= b && b < s.size)) {
      const lim = 'extrait' + s.size.toString(36), T = L.map(([a, b]) => `\r\n--${lim}\r\nContent-Type: ${h['Content-Type']}\r\nContent-Range: bytes ${a}-${b}/${s.size}\r\n\r\n`), fin = `\r\n--${lim}--\r\n`;
      r.writeHead(206, { ...h, 'Content-Type': 'multipart/byteranges; boundary=' + lim, 'Content-Length': L.reduce((n, [a, b], i) => n + b - a + 1 + T[i].length, fin.length) });
      return envoie(Readable.from((async function* () { for (let i = 0; i < L.length; i++) { yield Buffer.from(T[i]); yield* fs.createReadStream(f, { start: L[i][0], end: L[i][1] }); } yield Buffer.from(fin); })(), { objectMode: false }), r);
    }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (m) { const a = +m[1], b = Math.min(m[2] ? +m[2] : s.size - 1, s.size - 1); if (a > b) { r.writeHead(416).end(); return; } r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${s.size}`, 'Content-Length': b - a + 1 }); envoie(fs.createReadStream(f, { start: a, end: b }), r); }
    else { r.writeHead(200, { ...h, 'Content-Length': s.size }); envoie(fs.createReadStream(f), r); }
  });
}).listen(port, '127.0.0.1', () => console.log(`Monaco 3D : http://localhost:${port}`));
