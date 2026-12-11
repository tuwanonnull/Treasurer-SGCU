import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const configIndex = args.indexOf('--config');
if (!['emulators:start', 'emulators:exec'].includes(args[0]) || configIndex < 0 || !args[configIndex + 1]) {
  throw new Error('Usage: node tools/emulator/run-firebase.mjs emulators:start|emulators:exec ... --config config/firebase/...json');
}

// Firebase resolves project files relative to --config. Keep that base at the
// repository root while storing the maintained configs in category folders.
const config = JSON.parse(await readFile(path.resolve(root, args[configIndex + 1]), 'utf8'));
const temporaryConfig = path.join(root, `.firebase-emulator-${randomUUID()}.json`);
try {
  await writeFile(temporaryConfig, JSON.stringify(config), { flag: 'wx' });
  args[configIndex + 1] = temporaryConfig;
  const child = spawn('firebase', args, { cwd: root, stdio: 'inherit' });
  const forwardInterrupt = () => child.kill('SIGINT');
  const forwardTermination = () => child.kill('SIGTERM');
  process.on('SIGINT', forwardInterrupt);
  process.on('SIGTERM', forwardTermination);
  try {
    process.exitCode = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 130 : 143)));
    });
  } finally {
    process.off('SIGINT', forwardInterrupt);
    process.off('SIGTERM', forwardTermination);
  }
} finally {
  await rm(temporaryConfig, { force: true });
}
