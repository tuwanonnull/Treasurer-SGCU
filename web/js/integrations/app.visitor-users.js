export function setupVisitorUsers({ auth }, target = window) {
  target.sgcuVisitorUsers = {
    async read(filters = {}, signal) {
      const user = auth.currentUser;
      if (!user) throw Error('กรุณาเข้าสู่ระบบก่อนดูรายชื่อบัญชี');
      const endpoint = target.SGCU_APP_CONFIG?.authDirectory?.apiUrl;
      if (!endpoint) throw Error('ยังไม่ได้ตั้งค่าระบบรายชื่อบัญชี');
      const token = await user.getIdToken();
      const response = await (globalThis.sgcuMigrationFetch || fetch)(endpoint, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(filters)
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(body.error || 'ยังเชื่อมต่อระบบรายชื่อบัญชีไม่ได้ กรุณาลองอีกครั้ง');
      if (!Array.isArray(body.rows)) throw Error('ข้อมูลรายชื่อบัญชีไม่ถูกต้อง');
      return body;
    }
  };
}
