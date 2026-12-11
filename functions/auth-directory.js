const PAGE_KEYS = ['allowedPages', 'allowedPageIds', 'allowedStaffPages', 'staffPages', 'pages', 'pageAccess', 'pagePermissions'];
const HEAD_EMAILS = new Set(['tuwanon.kimchiang@gmail.com', 'treasurer.sgcu68@gmail.com']);
export function canReadAuthDirectory(email, profile, catalog = [], { systemAdmin = false, initialized = false } = {}) {
  if (systemAdmin || (!initialized && HEAD_EMAILS.has(email))) return true;
  if (!profile || profile.active === false || profile.disabled === true) return false;
  const head = value => String(value.role || '').split(',').some(role => role.trim() === '0') ||
    [value.positionCodeYY, value.divisionCodeYY, ...(value.divisionCodesYY || [])].includes('00') ||
    ['เหรัญญิก', 'เลขานุการฝ่ายเหรัญญิก'].includes(value.position);
  if (head(profile)) return true;
  const grants = value => value && PAGE_KEYS.some(key => Array.isArray(value[key]) && value[key].includes('visitor-stats-staff'));
  return grants(profile) || (profile.positions || []).some(position => {
    const name = String(position.name || position.position || '').trim().toLowerCase();
    const yy = String(position.yy || position.positionCodeYY || position.divisionCodeYY || '').padStart(2, '0');
    const zz = String(position.zz || position.positionCodeZZ || position.levelCodeZZ || '').padStart(2, '0');
    const entry = catalog.find(row => name && String(row.name || '').trim().toLowerCase() === name) ||
      catalog.find(row => String(row.divisionCodeYY).padStart(2,'0') === yy && String(row.levelCodeZZ).padStart(2,'0') === zz);
    if (entry) return grants(entry);
    return grants(position) || grants(position.permissions) || grants(position.access);
  });
}
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
export function authDirectoryRow(user) {
  return {
    uid: user.uid, email: user.email || '', displayName: user.displayName || '', phoneNumber: user.phoneNumber || '',
    providers: [...new Set((user.providerData || []).map(provider => provider.providerId))],
    createdAt: user.metadata?.creationTime || null, lastSignInAt: user.metadata?.lastSignInTime || null,
    disabled: !!user.disabled, emailVerified: !!user.emailVerified
  };
}
export async function readAuthDirectory(header, input, { auth, getProfile, getCatalog = async () => [], getAccess = async () => null, getSystemAccess = async () => ({ initialized: false, active: false }), now = Date.now() }) {
  if (!/^Bearer [^\s]+$/.test(header || '')) fail(401, 'กรุณาเข้าสู่ระบบใหม่');
  let token, caller;
  try { token = await auth.verifyIdToken(header.slice(7), true); caller = await auth.getUser(token.uid); }
  catch { fail(401, 'กรุณาเข้าสู่ระบบใหม่'); }
  if (caller.disabled || !caller.emailVerified || caller.email?.toLowerCase() !== token.email?.toLowerCase()) fail(403, 'ไม่มีสิทธิ์ดูรายชื่อบัญชี');
  const email = caller.email.toLowerCase();
  const systemAccess = await getSystemAccess(caller.uid, email);
  if (!systemAccess.active && !/^[^@]+@(?:[^@]+\.)?chula\.ac\.th$/.test(email) && email !== 'tuwanon.kimchiang@gmail.com') {
    const access = await getAccess(email);
    const millis = value => value?.toMillis?.() ?? Date.parse(value);
    if (!access || access.active !== true || (access.status && access.status !== 'approved') ||
        access.email !== email || !(millis(access.startsAt) <= now && now < millis(access.endsAt))) fail(403, 'สิทธิ์เข้าใช้งานบัญชีนี้หมดอายุหรือยังไม่ได้รับอนุมัติ');
  }
  if (!canReadAuthDirectory(caller.email.toLowerCase(), await getProfile(caller.email.toLowerCase()), await getCatalog(), { systemAdmin: systemAccess.active, initialized: systemAccess.initialized })) fail(403, 'ไม่มีสิทธิ์ข้อมูลระบบ');
  const { search = '', provider = 'all', status = 'all', cursor = null, pageSize = 50, dateField = 'lastSignInAt', startDate = '', endDate = '' } = input || {};
  if (typeof search !== 'string' || search.length > 160 || !['all','google.com','password','phone','anonymous'].includes(provider) ||
      !['all','active','disabled'].includes(status) || (cursor !== null && (typeof cursor !== 'string' || cursor.length > 4096))) fail(400, 'ตัวกรองไม่ถูกต้อง');
  const validDate = value => typeof value === 'string' && (!value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value));
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50 || !['lastSignInAt','createdAt'].includes(dateField) ||
      !validDate(startDate) || !validDate(endDate) || (startDate && endDate && startDate > endDate)) fail(400, 'ช่วงวันที่ไม่ถูกต้อง');
  const from = startDate ? Date.parse(`${startDate}T00:00:00+07:00`) : -Infinity;
  const until = endDate ? Date.parse(`${endDate}T00:00:00+07:00`) + 86400000 : Infinity;
  const needle = search.trim().toLowerCase();
  let next = cursor || undefined, rows = [], scanned = 0;
  // Bound each search request; continue from the opaque Auth cursor without skipping accounts.
  for (let batch = 0; batch < 10; batch++) {
    let result;
    try { result = await auth.listUsers(pageSize - rows.length, next); }
    catch (error) { if (error.code === 'auth/invalid-page-token') fail(400, 'รายการเปลี่ยนแปลง กรุณารีเฟรช'); throw error; }
    scanned += result.users.length;
    rows.push(...result.users.map(authDirectoryRow).filter(row =>
      (!needle || [row.email,row.uid,row.phoneNumber,row.displayName].some(value => value.toLowerCase().includes(needle))) &&
      (provider === 'all' || (provider === 'anonymous' ? !row.providers.length : row.providers.includes(provider))) &&
      (status === 'all' || row.disabled === (status === 'disabled')) &&
      ((!startDate && !endDate) || (Date.parse(row[dateField]) >= from && Date.parse(row[dateField]) < until))));
    next = result.pageToken;
    if (rows.length === pageSize || !next) break;
  }
  return { rows, cursor: next || null, more: !!next, scanned };
}
