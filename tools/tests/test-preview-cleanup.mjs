import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {cleanup, siteDigest} from '../preview/site-cache.mjs';

test('preview cleanup keeps active, modified, linked and unrelated files and three newest sites', async t => {
  const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'sgcu-preview-')));
  t.after(() => rm(temp, {recursive: true, force: true}));
  const base = path.join(temp, 'site-previews');
  const name = i => 'site-170000000000' + i + '-0123456789abcdef';
  const site = i => path.join(base, name(i), 'web');
  for (let i = 0; i < 7; i++) {
    await mkdir(site(i), {recursive: true});
    await writeFile(path.join(site(i), 'index.html'), 'site');
    const marker = {name: name(i), kind: 'sgcu-site-preview-v1', pid: i === 1 ? process.pid : 2147483647,
      digest: await siteDigest(site(i))};
    await writeFile(path.join(base, name(i), 'preview.json'), JSON.stringify(marker));
  }
  await writeFile(path.join(site(2), 'index.html'), 'edited');
  await symlink(temp, path.join(site(3), 'link'));
  await mkdir(path.join(base, 'pages-1700000000000'));
  await symlink(base, path.join(temp, 'alias'));
  await assert.rejects(cleanup({base: path.join(temp, 'alias'), apply: true}), /Symlink/);
  const before = await readdir(base);
  assert.deepEqual((await cleanup({base})).eligible, [name(0)]);
  assert.deepEqual(await readdir(base), before);
  assert.deepEqual((await cleanup({base, apply: true})).removed, [name(0)]);
  assert.deepEqual((await readdir(base)).sort(), before.filter(n => n !== name(0)).sort());
  assert.equal(await readFile(path.join(site(2), 'index.html'), 'utf8'), 'edited');
  assert.deepEqual((await cleanup({base})).eligible, []);
});
