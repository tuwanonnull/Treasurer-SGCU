import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../../web/', import.meta.url));

// Build-time fragments share their entrypoint's lexical scope. Do not load them
// as browser scripts: declarations and listener setup must keep their order.
export function readScriptSource(file, { root = webRoot } = {}) {
  const rootPath = fs.realpathSync(root);
  function read(target, stack) {
    const resolved = fs.realpathSync(target);
    if (!resolved.startsWith(rootPath + path.sep)) {
      throw new Error(`Source include escapes root: ${target}`);
    }
    if (stack.includes(resolved)) {
      throw new Error(`Circular source include: ${[...stack, resolved].join(' -> ')}`);
    }
    return fs.readFileSync(resolved, 'utf8').replace(
      /^[\t ]*\/\* @include ([^\s]+) \*\/(?:\r?\n|$)/gm,
      (_, relative) => read(path.resolve(path.dirname(resolved), relative), [...stack, resolved])
    );
  }
  return read(file instanceof URL ? fileURLToPath(file) : file, []);
}

// Validate each source before flattening: an unclosed media block can otherwise
// capture every stylesheet appended after it, silently breaking desktop styles.
function validateCssBlocks(source, filename) {
  const blocks = [];
  let quote = "";
  let comment = false;
  let line = 1;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "\n") line++;
    if (comment) {
      if (char === "*" && source[i + 1] === "/") { comment = false; i++; }
      continue;
    }
    if (char === "\\") { i++; continue; }
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && source[i + 1] === "*") { comment = true; i++; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === "{") blocks.push(line);
    if (char === "}" && blocks.pop() === undefined) {
      throw new Error(`Unexpected CSS closing brace: ${filename}:${line}`);
    }
  }
  if (comment || quote || blocks.length) {
    throw new Error(`Unclosed CSS ${comment ? "comment" : quote ? "string" : "block"}: ${filename}:${blocks.at(-1) || line}`);
  }
}

// Flatten local imports in place, including nested entrypoints such as
// operations.css. Never reorder rules: later overrides depend on this order.
export function readCssSource(file, { root = webRoot } = {}) {
  const rootPath = fs.realpathSync(root);
  function read(target, stack) {
    const resolved = fs.realpathSync(target);
    if (!resolved.startsWith(rootPath + path.sep)) {
      throw new Error(`CSS import escapes root: ${target}`);
    }
    if (stack.includes(resolved)) throw new Error(`Circular CSS import: ${resolved}`);
    const source = fs.readFileSync(resolved, 'utf8');
    validateCssBlocks(source, resolved);
    return source.replace(
      /^@import\s+url\(["'](\.\/[^"']+?\.css)(?:\?[^"']*)?["']\);\r?\n?/gm,
      (_, relative) => read(path.resolve(path.dirname(resolved), relative), [...stack, resolved])
    );
  }
  return read(file instanceof URL ? fileURLToPath(file) : file, []);
}
