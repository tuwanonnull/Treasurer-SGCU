import fs from 'node:fs/promises';
import path from 'node:path';
import { LOCAL } from './shared.mjs';
const dir=path.join(LOCAL,'vendor'); await fs.mkdir(dir,{recursive:true,mode:0o700});
const assets={
  'firebase-app.js':'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js',
  'firebase-auth.js':'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js',
  'firebase-firestore.js':'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js',
  'chart.js':'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js',
  'papa.js':'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js'
};
for(const [name,url] of Object.entries(assets)) {
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error(`Vendor download failed: ${name}`);
  const code=(await response.text()).replaceAll('https://www.gstatic.com/firebasejs/10.12.2/','/vendor/');
  await fs.writeFile(path.join(dir,name),code,{mode:0o600});
  console.log(`Prepared ${name}`);
}
