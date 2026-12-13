import {createHash} from 'node:crypto';
import {lstat, readFile, readdir, realpath, rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const cache = fileURLToPath(new URL('../../.local/site-previews', import.meta.url));

// Include the paths so additions, renames and edited files all prevent deletion.
export async function siteDigest(root) {
  const hash = createHash('sha256');
  async function visit(relative) {
    const file = path.join(root, relative);
    const info = await lstat(file);
    hash.update(JSON.stringify(relative));
    if (info.isDirectory()) {
      hash.update('dir');
      for (const name of (await readdir(file)).sort()) await visit(path.join(relative, name));
    } else if (info.isFile()) {
      hash.update(createHash('sha256').update(await readFile(file)).digest());
    } else throw Error('Unexpected preview entry');
  }
  await visit('');
  return hash.digest('hex');
}

function running(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code !== 'ESRCH'; }
}

export async function cleanup({base = cache, apply = false} = {}) {
  const result = {removed: [], eligible: [], protected: []};
  const actual = await realpath(base).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!actual) return result;
  if (actual !== path.resolve(base)) throw Error('Symlink preview directory refused');
  const sites = (await readdir(base)).filter(name => /^site-\d{13}-[a-f0-9]{16}$/.test(name)).sort().reverse();
  let kept = 0;
  for (const name of sites) {
    const dir = path.join(base, name);
    let meta;
    try {
      if (!(await lstat(dir)).isDirectory()) throw Error();
      if ((await readdir(dir)).sort().join('|') !== 'preview.json|web') throw Error();
      const marker = path.join(dir, 'preview.json');
      if (!(await lstat(marker)).isFile()) throw Error();
      meta = JSON.parse(await readFile(marker, 'utf8'));
      if (meta.kind !== 'sgcu-site-preview-v1' || meta.name !== name ||
          !Number.isSafeInteger(meta.pid) || meta.pid <= 0 || !/^[a-f0-9]{64}$/.test(meta.digest)) throw Error();
      if (kept < 3) { kept++; continue; }
      if (running(meta.pid) || await siteDigest(path.join(dir, 'web')) !== meta.digest) throw Error();
    } catch {
      result.protected.push(name);
      continue;
    }
    result.eligible.push(name);
    if (apply) {
      await rm(dir, {recursive: true, force: true});
      result.removed.push(name);
    }
  }
  return result;
}
