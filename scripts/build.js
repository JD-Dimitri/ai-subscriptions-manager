'use strict';
/* Produit dist/index.html autonome (core.js inliné) pour une diffusion en fichier unique. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tags = html.match(/<script src="src\/[a-z]+\.js"><\/script>/g) || [];
if (!tags.includes('<script src="src/core.js"></script>') || !tags.includes('<script src="src/auth.js"></script>')) {
  console.error('Balises core.js / auth.js introuvables'); process.exit(1);
}
let out = html.replace(tags[0], () => '<script>window.__INLINE__=true;</script>\n' + tags[0]);
for (const tag of tags) {
  const file = tag.match(/src="([^"]+)"/)[1];
  const code = fs.readFileSync(path.join(root, file), 'utf8');
  out = out.replace(tag, () => '<script>\n' + code + '\n</script>');
}
out = out
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(root, 'icon.svg'), 'utf8').trim()) + '">');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), out);
console.log('dist/index.html', (out.length / 1024).toFixed(1) + ' Ko');
