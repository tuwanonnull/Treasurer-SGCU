// Keep the same cache policy while avoiding repeated evaluation of overlapping
// content, organization and explicit-cache matches during a single write.
export function optimizeCacheRules(source) {
  let rules = source;
  const pattern = /    match \/system\/cache\/entries\/\{([^}]+)\} \{([\s\S]*?)\n    \}/g;
  const blocks = [...rules.matchAll(pattern)];
  if (blocks.length !== 3) throw Error('Expected three grouped cache policy blocks');
  const marker = 'exists(/databases/$(database)/documents/system/migrations/layout/cache)';
  const expression = (block, write) => {
    const clauses = [...block[2].matchAll(/allow ([a-z, ]+): if ([\s\S]*?);/g)];
    const clause = clauses.find(m => write ? /write|create/.test(m[1]) : m[1].includes('read'));
    if (!clause) throw Error('Missing cache policy clause');
    return clause[2].replace(new RegExp('\\b' + block[1] + '\\b', 'g'), 'cacheId');
  };
  const active = blocks.at(-1);
  if (!active[2].includes(marker) || blocks.slice(0, -1).some(b => !b[2].includes('!' + marker))) {
    throw Error('Unexpected cache marker guards');
  }
  const policy = write => `${marker} ? (${expression(active, write)}) : (${blocks.slice(0, -1).map(b => '(' + expression(b, write) + ')').join(' || ')})`;
  const combined = `    match /system/cache/entries/{cacheId} {\n      allow read: if ${policy(false)};\n      allow write: if ${policy(true)};\n    }`;
  let added = false;
  rules = rules.replace(pattern, () => {
    if (added) return '';
    added = true;
    return combined;
  });
  // exists() and get() consume separate document-access calls. A missing
  // snapshot is null, so one get() preserves the optional-marker behavior.
  for (const [name, cohort] of [['contentPaused', 'content'], ['organizationPaused', 'organizations']]) {
    const before = `    function ${name}() {\n      let p = /databases/$(database)/documents/system/migrations/layout/${cohort};\n      return exists(p) && get(p).data.get('writesPaused', false);\n    }`;
    if (!rules.includes(before)) throw Error('Unexpected pause policy: ' + name);
    rules = rules.replace(before, `    function ${name}() {\n      let marker = get(/databases/$(database)/documents/system/migrations/layout/${cohort});\n      return marker != null && marker.data.get('writesPaused', false);\n    }`);
  }
  return rules;
}
