import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
export const LOCAL = path.join(ROOT, '.local/budget-code-test');
export const PROJECT = 'demo-budget-codes';
export const PORTS = { web: 4193, firestore: 8193, auth: 9193, hub: 4493, logging: 4593 };
export const ORIGIN = `http://127.0.0.1:${PORTS.web}`;
export const masks = {
  budgetApprovalRequests: ['requestType','budgetRoundYear','budgetRoundNo','budgetRoundId','organizationId','organizationCatalogId','baseOrganizationId','baseOrgId','rootOrganizationId','organizationName','organizationType','organizationCode','projectName','prepStartDate','operationEndDate','estimatedExpense','approvedAmount','status','projectCodeGenerated','createdAt'],
  budgetApprovalSettings: ['budgetRequestDeadline','budgetRequestDeadlineTime','budgetRoundYear','budgetRoundNo','currentBudgetRoundId','budgetCeiling','budgetGroupCeilings','budgetActiveRounds','academicYear','prefix','lastSequence','code','requestId'],
  organizationCatalog: ['name','group','code','status','academicYear','year','nameByAcademicYear','codeByAcademicYear','organizationId','organizationCatalogId','baseOrganizationId','baseOrgId','rootOrganizationId','legacyOrganizationId','documentRunCode','runCode']
};
export function decode(value) {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k,v]) => [k,decode(v)]));
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  throw new Error('Unsupported snapshot field');
}
export function encode(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k,v]) => [k,encode(v)])) } };
}
export const fieldsOf = data => Object.fromEntries(Object.entries(data).map(([k,v]) => [k,encode(v)]));
export const dataOf = doc => Object.fromEntries(Object.entries(doc.fields || {}).map(([k,v]) => [k,decode(v)]));
export const yearOf = value => Number(value) < 100 ? String(Number(value) + 2500) : String(value);
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') { if (quoted && text[i+1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && text[i+1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  if (quoted) throw new Error('Invalid CSV: unterminated quote');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export const csvText = rows => rows.map(row => row.map(value => '"' + String(value ?? '').replaceAll('"','""') + '"').join(',')).join('\n');
export async function emulatorRequest(pathname, { method = 'GET', body } = {}) {
  const response = await fetch(`http://127.0.0.1:${PORTS.firestore}${pathname}`, { method, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!response.ok) throw new Error(`Emulator ${method}: HTTP ${response.status}`);
  return response.status === 204 ? {} : response.json();
}
export const documentsPath = `/v1/projects/${PROJECT}/databases/(default)/documents`;
