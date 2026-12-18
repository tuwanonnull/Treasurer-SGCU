import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = path.resolve(fileURLToPath(new URL('../../web/', import.meta.url)));
const sourcePath = path.join(root, 'js/features/staff/app.staff-access.parts/representative-roster.js.inc');
const mime = { '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
async function version() {
  const cssFiles = (await readdir(path.join(root, 'css'), { recursive: true })).filter(f => f.endsWith('.css')).sort();
  const hash = createHash('sha256');
  for (const file of [sourcePath, path.join(root, 'partials/staff-approval.html'), new URL('./representative-preview.html', import.meta.url), new URL('./representative-preview.js', import.meta.url), path.join(root, 'js/core/app.helpers.js'), path.join(root, 'js/core/app.student-id.js'), ...cssFiles.map(f => path.join(root, 'css', f))]) hash.update(await readFile(file));
  return hash.digest('hex');
}
http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/version') { res.end(await version()); return; }
    if (url.pathname === '/') {
      const partial = await readFile(path.join(root, 'partials/staff-approval.html'), 'utf8');
      const start = partial.lastIndexOf('<div', partial.indexOf('id="staffApprovalDetailModal"'));
      const end = partial.indexOf('<div id="staffBulkDeleteConfirmModal"', start);
      const html = await readFile(new URL('./representative-preview.html', import.meta.url), 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(html.replace('<!-- MODAL -->', partial.slice(start, end))); return;
    }
    if (url.pathname === '/renderer.js') {
      const source = await readFile(sourcePath, 'utf8');
      const start = source.indexOf('  const openOrgRepresentativeOrganizationModal =');
      if (start < 0) throw new Error('Production renderer missing');
      const fixture = await readFile(new URL('./representative-preview.js', import.meta.url), 'utf8');
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      const helpers = await readFile(path.join(root, 'js/core/app.helpers.js'), 'utf8');
      const emptyState = helpers.slice(helpers.indexOf('function renderListEmptyState('), helpers.indexOf('function parseBudget('));
      res.end(fixture.replace('// SHARED_EMPTY_STATE', emptyState).replace('// PRODUCTION_RENDERERS', source.slice(start))); return;
    }
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep) || !(url.pathname === '/js/core/app.student-id.js' || ['/css/', '/fonts/'].some(prefix => url.pathname.startsWith(prefix)))) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch (error) { console.error(error.message); res.writeHead(500); res.end('Preview unavailable'); }
}).listen(Number(process.env.PORT || 4314), '127.0.0.1', () => console.log(`Representative preview: http://127.0.0.1:${process.env.PORT || 4314}`));
