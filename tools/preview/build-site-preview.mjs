import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir, realpath, readFile, rename, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {publishingPolicy} from '../migrations/release-candidate.mjs';
import {verifyRelease} from '../migrations/verify-release-candidate.mjs';
import {cache, cleanup, siteDigest} from './site-cache.mjs';

export async function buildSitePreview() {
  const cwd = fileURLToPath(new URL('../../', import.meta.url));
  const policy = publishingPolicy(JSON.parse(await readFile(path.join(cwd, 'deployment/migration-stage.json'), 'utf8')));
  const id = Date.now() + '-' + randomBytes(8).toString('hex');
  const label = 'preview-' + id;
  const name = 'site-' + id;
  const dir = path.join(cache, name);
  const web = path.join(dir, 'web');
  const workspace = path.join(cache, label);
  const candidate = path.join(workspace, 'candidate');
  await mkdir(cache, {recursive: true, mode: 0o700});
  if (await realpath(cache) !== cache) throw Error('Symlink preview directory refused');
  await mkdir(workspace, {mode: 0o700});
  try {
    const result = JSON.parse(execFileSync(process.execPath,
      ['tools/migrations/build-release-candidate.mjs', label, '--preview'], {cwd, encoding: 'utf8'}));
    if (result.output !== candidate) throw Error('Unexpected preview output');
    await verifyRelease(candidate, result.releaseDigest, {checkSource: true});
    await mkdir(dir, {mode: 0o700});
    try {
      await rename(path.join(candidate, 'sites', policy.stage), web);
      const marker = {kind: 'sgcu-site-preview-v1', name, pid: process.pid, stage: policy.stage,
        releaseDigest: result.releaseDigest, digest: await siteDigest(web)};
      await writeFile(path.join(dir, 'preview.json'), JSON.stringify(marker), {flag: 'wx', mode: 0o600});
    } catch (error) {
      await rm(dir, {recursive: true, force: true});
      throw error;
    }
  } finally {
    await rm(workspace, {recursive: true, force: true});
  }
  await cleanup({apply: true});
  return web;
}
