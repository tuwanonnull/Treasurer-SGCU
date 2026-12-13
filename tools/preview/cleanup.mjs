import {cleanup, cache} from './site-cache.mjs';

const args = process.argv.slice(2);
if (args.length && args.join(' ') !== '--apply') throw Error('Expected --apply or no arguments');
const apply = args.length === 1;
console.log(JSON.stringify({cache, apply, ...await cleanup({apply})}, null, 2));
