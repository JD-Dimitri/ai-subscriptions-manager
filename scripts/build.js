'use strict';
/* Produit dist/index.html autonome (core.js inliné) pour une diffusion en fichier unique. */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(root, 'src/core.js'), 'utf8');
const tag = '<script src="src/core.js"></script>';
if (!html.includes(tag)) { console.error('Balise core.js introuvable'); process.exit(1); }
const out = html
  .replace(tag, () => '<script>window.__INLINE__=true;</script>\n<script>\n' + core + '\n</script>')
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(root, 'icon.svg'), 'utf8').trim()) + '">');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), out);
console.log('dist/index.html', (out.length / 1024).toFixed(1) + ' Ko');
