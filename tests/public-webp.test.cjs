'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('node:module').createRequire(require.resolve('../backend/package.json'))('sharp');

// Invitation Studio has an independent deployment. The storefront-only
// release archive intentionally excludes the separate invitations package.
for (const name of ['frontend', 'invitations']) {
  const root = path.join(__dirname, '..', name, 'public');
  if (name === 'invitations' && !fs.existsSync(path.dirname(root))) continue;
  test(name + ' public images and video posters are decodable in their declared formats', async () => {
    const files = fs.readdirSync(root, { recursive: true });
    const images = files.filter(file => /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp)$/i.test(file));
    assert.ok(images.length);
    for (const file of images) {
      // Existing video posters are JPEGs. Product photography stays WebP.
      const poster = name === 'frontend' && /^(?:car-frames|films\/[a-z0-9-]+|demos\/(?:chalisa-in-hand-v1|stl-print-v1))\.jpg$/.test(file);
      // Legacy STL close-ups and the animated assembly guide have fixed file formats.
      const detail = name === 'frontend' && /^demos\/chalisa-(?:model|slides)-v1\.jpg$/.test(file);
      const motion = name === 'frontend' && file==='demos/pocket5-snap/assembly.gif';
      if (poster) assert.ok(fs.existsSync(path.join(root, file.replace(/\.jpg$/, '.mp4'))), file);
      else if (!detail && !motion) assert.match(file, /\.webp$/i);
      const image = sharp(path.join(root, file));
      assert.equal((await image.metadata()).format, motion ? 'gif' : (poster || detail) ? 'jpeg' : 'webp', file);
      await image.resize(8, 8).raw().toBuffer();
    }
    if (name === 'invitations') {
      const css = fs.readFileSync(path.join(root, 'landing.css'), 'utf8');
      assert.match(css, /url\(flourish\.webp\)/);
      assert.ok(images.includes('flourish.webp'));
    }
  });
}
