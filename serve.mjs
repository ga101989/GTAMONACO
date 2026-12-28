// Serveur local minimal avec requêtes partielles (Range) : node serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'app'), port = +(process.argv[2] || process.env.PORT || 5178);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
http.createServer((q, r) => {
  let p; try { p = path.normalize(decodeURIComponent(q.url.split('?')[0])); } catch { r.writeHead(400).end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p); if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(f, (e, s) => {
    // Sans publication locale, ville.js utilise les données de app/data.
    if (e?.code === 'ENOENT' && p === '/ville/version.json') {
      r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return r.end('{}');
    }
    if (e || !s.isFile()) { r.writeHead(404).end('introuvable'); return; }
    const h = { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'Last-Modified': s.mtime.toUTCString() };
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (m) { const a = +m[1], b = Math.min(m[2] ? +m[2] : s.size - 1, s.size - 1); if (a > b) { r.writeHead(416).end(); return; } r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${s.size}`, 'Content-Length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(r); }
    else { r.writeHead(200, { ...h, 'Content-Length': s.size }); fs.createReadStream(f).pipe(r); }
  });
}).listen(port, '127.0.0.1', () => console.log(`Monaco 3D : http://localhost:${port}`));
