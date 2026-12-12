// Historical display data only. This never grants permission to a service.
const requesterSnapshots = (() => {
  const text = value => typeof value === 'string' ? value.trim() : '';
  const types = ['student', 'affairs', 'temporary', 'admin'];
  const label = (type, snapshot = null) => type === 'student' && snapshot?.isAlumni === true
    ? 'นิสิตเก่า'
    : ({student:'นิสิต', affairs:'บุคลากร', temporary:'ผู้ใช้งานชั่วคราว', admin:'แอดมิน'})[type] || '';
  const currentType = (profile = {}, user = {}) => {
    const email = text(user.email).toLowerCase();
    if (window.sgcuSystemAdminAccess?.isAdmin(email)) return 'admin';
    if (window.sgcuAuth?.getTemporaryAuthAccess?.(email)) return 'temporary';
    if (['admin', 'personal'].includes(profile.profileType)) {
      if (/^\d{10}@(?:[^@]+\.)?chula\.ac\.th$/.test(email)) return 'student';
      return /^[^@]+@chula\.ac\.th$/.test(email) ? 'affairs' : 'temporary';
    }
    return types.includes(profile.profileType) ? profile.profileType : 'student';
  };
  const read = value => {
    if (!value || value.version !== 1 || !types.includes(value.profileType)) return null;
    const result = {version:1, profileType:value.profileType};
    for (const key of ['uid','email','firstName','lastName','nickname','phone','lineId']) {
      if (Object.hasOwn(value, key)) result[key] = text(value[key]);
    }
    if (value.profileType === 'student') {
      // Older snapshots keep their original label; never infer from today's account.
      if (typeof value.isAlumni === 'boolean') result.isAlumni = value.isAlumni;
      for (const key of ['studentId','faculty','year']) if (Object.hasOwn(value,key)) result[key] = text(value[key]);
    }
    return result;
  };
  const build = (profile, user, {publicBooking = false} = {}) => {
    const result = {version:1, profileType:currentType(profile,user), email:text(user.email).toLowerCase()};
    if (result.profileType === 'student') result.isAlumni = /^\d{10}@alumni\.chula\.ac\.th$/.test(result.email);
    for (const key of ['firstName','lastName','phone','lineId']) result[key] = text(profile[key]);
    // Meeting documents are publicly readable: do not add private academic fields or UID.
    if (!publicBooking) {
      result.uid = text(user.uid);
      result.nickname = text(profile.nickname);
      if (result.profileType === 'student') for (const key of ['studentId','faculty','year']) result[key] = text(profile[key]);
    }
    return result;
  };
  const bookingData = (data = {}) => {
    const requesterSnapshot = read(data.requesterSnapshot);
    if (!requesterSnapshot) return data;
    return {...data, requesterSnapshot,
      requester:[requesterSnapshot.firstName, requesterSnapshot.lastName].filter(Boolean).join(' '),
      requesterProfileType:requesterSnapshot.profileType, requesterEmail:requesterSnapshot.email,
      contactPhone:requesterSnapshot.phone, contactInfo:requesterSnapshot.lineId};
  };
  return {read, build, currentType, label, bookingData};
})();
