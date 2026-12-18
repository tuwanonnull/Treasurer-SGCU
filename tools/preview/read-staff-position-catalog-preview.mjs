import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {readScriptSource} from '../lib/source-includes.mjs';

export async function readPositionPreviewData() {
  const [source, json] = await Promise.all([
    readScriptSource(new URL('../../web/js/features/staff/app.staff-access.js', import.meta.url)),
    readFile(new URL('../../.local/staff-position-preview/catalog.json', import.meta.url), 'utf8')
  ]);
  const match = source.match(/const STAFF_PAGE_OPTIONS = (\[[\s\S]*?\n  \]);/);
  if (!match) throw new Error('Missing page catalog');
  const pages = vm.runInNewContext(match[1], {}, { timeout: 1000 });
  const snapshot = JSON.parse(json);
  return { ...snapshot, pages };
}
