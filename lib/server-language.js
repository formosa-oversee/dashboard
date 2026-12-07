// The pages renderer can render different routes concurrently in the same process.
const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const scope = globalThis[Symbol.for('formosa.locale')] ??= new AsyncLocalStorage();
const dictionaries = new Map();

export function dictionary(code) {
  if (!dictionaries.has(code)) {
    const json = fs.readFileSync(path.join(process.cwd(), 'public', 'locales', code + '.json'), 'utf8');
    const hash = createHash('sha256').update(json).digest('hex').slice(0, 16);
    dictionaries.set(code, { messages: JSON.parse(json), src: '/locale-runtime/' + code + '.' + hash + '.js' });
  }
  return dictionaries.get(code);
}

export const inLanguage = (state, render) => scope.run(state, render);
