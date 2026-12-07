// Derived only on the server from validated annual positions. Clients cannot edit this field.
export function deriveAnnualServiceYears(positions = [], pages = []) {
  const years = positions.flatMap(position => {
    if (position.active === false || position.revoked === true || position.revokedAt) return [];
    const match = /^SGCU(\d{2})\.10\.(\d{2})\.(\d{2})-\d+$/.exec(position.code || position.positionCode || '');
    const year = String(position.academicYear || (match ? '25' + match[1] : ''));
    if (!/^25\d{2}$/.test(year) || (match && year !== '25' + match[1])) return [];
    const head = (match?.[2] === '00' && match?.[3] === '01') || ['หัวหน้าสตาฟ', 'เหรัญญิก'].includes(position.name);
    const allowed = Array.isArray(position.allowedPages) && position.allowedPages.some(page => pages.includes(page));
    return head || allowed ? [year] : [];
  });
  return [...new Set(years)].sort();
}

export function deriveBorrowAcademicYears(positions = []) {
  return deriveAnnualServiceYears(positions, ['borrow-assets-staff', 'borrow-assets', 'ยืม-คืนพัสดุ']);
}
export function deriveBudgetAcademicYears(positions = []) {
  return deriveAnnualServiceYears(positions, ['budget-approval-staff']);
}
