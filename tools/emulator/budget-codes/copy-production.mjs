// Production access in this script is GET-only, field-masked and allowlisted.
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { ROOT, LOCAL, masks, dataOf, yearOf, parseCsv, csvText } from './shared.mjs';
const project = JSON.parse(await fs.readFile(path.join(ROOT,'.firebaserc'),'utf8')).projects.default;
if (project !== 'departmentwebsite-5aec1' || process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) throw Error('Unexpected source environment');
const require = createRequire(path.join(ROOT,'functions/package.json'));
const cli = require(path.join(process.env.FIREBASE_TOOLS_DIR || path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools'),'lib/auth.js'));
const account = cli.getProjectDefaultAccount(ROOT);
if (!account?.tokens?.refresh_token) throw Error('Firebase CLI sign-in required');
const collections = {};
try {
  for (const [collection, mask] of Object.entries(masks)) {
    const documents = []; let pageToken = '';
    do {
      const token = await cli.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
      const url = new URL(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${collection}`);
      url.searchParams.set('pageSize','300');
      mask.forEach(field => url.searchParams.append('mask.fieldPaths',field));
      if (pageToken) url.searchParams.set('pageToken',pageToken);
      const response = await fetch(url, { method:'GET', headers:{ Authorization:`Bearer ${token.access_token}` }, signal:AbortSignal.timeout(30000) });
      if (!response.ok) throw Error(`Read ${collection}: HTTP ${response.status}`);
      const result = await response.json();
      for (const document of result.documents || []) {
        const fields = Object.fromEntries(Object.entries(document.fields || {}).filter(([key]) => mask.includes(key)));
        // Round metadata can contain nested author fields; retain only budget settings.
        if (fields.budgetActiveRounds?.arrayValue?.values) {
          const allowed = new Set(['id','year','roundNo','label','deadline','deadlineTime','budgetCeiling','budgetGroupCeilings','status']);
          for (const round of fields.budgetActiveRounds.arrayValue.values) {
            round.mapValue.fields = Object.fromEntries(Object.entries(round.mapValue.fields || {}).filter(([key]) => allowed.has(key)));
          }
        }
        documents.push({ id:document.name.split('/').at(-1), fields });
      }
      pageToken = result.nextPageToken || '';
    } while (pageToken);
    collections[collection] = documents;
    console.log(`${collection}: ${documents.length} copied (read-only)`);
  }
  const config = vm.runInNewContext((await fs.readFile(path.join(ROOT,'web/js/core/app.config.js'),'utf8'))+'\nSGCU_APP_CONFIG', {});
  const fetchSheet = async url => {
    if (new URL(url).hostname !== 'docs.google.com') throw Error('Unexpected sheet host');
    const response = await fetch(url, { method:'GET', signal:AbortSignal.timeout(30000) });
    if (!response.ok) throw Error(`Sheet read: HTTP ${response.status}`);
    return response.text();
  };
  const sourceRows = parseCsv(await fetchSheet(config.sheets.projectSources));
  const years = [...new Set(collections.budgetApprovalRequests.map(doc => yearOf(dataOf(doc).budgetRoundYear)).filter(year => /^25\d{2}$/.test(year)))];
  const sheets = {};
  for (const year of years) {
    const source = sourceRows.slice(3).find(row => yearOf(row[0]) === year && row[1]);
    if (!source) { console.log(`No Project Status source for year ${year}`); continue; }
    let text = await fetchSheet(source[1]);
    let rows;
    if (/\/pubhtml(?:$|[/?#])/i.test(source[1])) {
      const tabs = [...text.matchAll(/items\.push\(\{name:\s*"((?:\\.|[^"\\])*)",\s*pageUrl:\s*"((?:\\.|[^"\\])*)",\s*gid:\s*"([^"]+)"/g)].map(m => ({ name:JSON.parse(`"${m[1]}"`), url:JSON.parse(`"${m[2]}"`) }));
      const tab = tabs.find(tab => tab.name.trim() === 'ตารางสถานะ') || tabs[0];
      if (tab) text = await fetchSheet(new URL(tab.url,source[1]).href);
      rows = JSON.parse(execFileSync('python3',[path.join(ROOT,'tools/emulator/budget-codes/parse-sheet.py')],{input:text,encoding:'utf8',maxBuffer:20*1024*1024}));
    } else rows = parseCsv(text);
    const codeIndex = rows[1]?.findIndex(cell => /รหัส.*โครงการ|project.*code|^code$/i.test(cell));
    if (codeIndex == null || codeIndex < 0) throw Error(`Cannot verify Project Status code column for ${year}`);
    const codes = rows.slice(2).map(row => [row[codeIndex] || '', '', '', '', row[4] || '']);
    sheets[year] = csvText([['สำเนารหัสจากสถานะโครงการ'],['Project Code','','','','องค์กร'],...codes]);
    console.log(`Project Status ${year}: ${codes.length} rows (codes and organizations only)`);
  }
  const snapshot = { version:1, sourceProject:project, copiedAt:new Date().toISOString(), productionWrites:0, collections, sheets };
  await fs.mkdir(LOCAL,{recursive:true,mode:0o700});
  const file = path.join(LOCAL,`snapshot-${Date.now()}.json`);
  await fs.writeFile(file,JSON.stringify(snapshot),{mode:0o600});
  await fs.writeFile(path.join(LOCAL,'snapshot.json'),JSON.stringify(snapshot),{mode:0o600});
  console.log(JSON.stringify({file, productionWrites:0, years, sheets:Object.keys(sheets)}));
} catch (error) {
  console.error(/^(Read |Sheet read:|Cannot verify|Unexpected)/.test(error.message) ? error.message : 'Copy unavailable; check Firebase sign-in, sheet availability and network. No production writes were performed.');
  process.exitCode=1;
}
