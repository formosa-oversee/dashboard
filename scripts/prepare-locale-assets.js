// Pages load one shared, content-versioned dictionary before Next hydrates.
// The static HTML can be read even when JavaScript is disabled.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

module.exports = function prepareLocaleAssets() {
  const root = path.join(__dirname, '..', 'public');
  const output = path.join(root, 'locale-runtime');
  fs.mkdirSync(output, { recursive: true });
  const assets = new Set();
  for (const entry of fs.readdirSync(path.join(root, 'locales')).filter(file => file.endsWith('.json'))) {
    const code = path.basename(entry, '.json');
    const json = fs.readFileSync(path.join(root, 'locales', entry), 'utf8');
    const hash = createHash('sha256').update(json).digest('hex').slice(0, 16);
    const name = code + '.' + hash + '.js';
    assets.add(name);
    const file = path.join(output, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, 'window.__FORMOSA_DICTIONARY__=' + json + ';\n');
  }
  for (const old of fs.readdirSync(output)) {
    if (!assets.has(old) && /^[a-z]{2}\.[a-f0-9]{16}\.js$/.test(old)) fs.unlinkSync(path.join(output, old));
  }
};
