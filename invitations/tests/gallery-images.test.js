const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('wedding gallery cards each display the corresponding portrait without CSS backgrounds', () => {
  const page = fs.readFileSync(path.join(__dirname, '../public/weddings.html'), 'utf8');
  const buttons = [...page.matchAll(/<button\b[^>]*data-do=["']?demo\b[^>]*>([\s\S]*?)<\/button>/g)];
  const ids = buttons.map(([button, content]) => {
    const id = button.match(/data-id="([^"]+)"/)[1];
    assert.match(button, /aria-label="Preview [^"]+"/);
    const portrait = content.match(/<img\b[^>]*src="([^"]+)"/);
    assert.ok(portrait, 'Missing portrait for ' + id);
    assert.equal(portrait[1], '/wedding-websites/' + id + '.webp');
    const store = path.join(__dirname, '../../frontend/public');
    if (fs.existsSync(store)) {
      assert.ok(fs.statSync(path.join(store, portrait[1])).size > 0, 'Empty portrait for ' + id);
    }
    return id;
  });
  assert.deepEqual(ids.sort(), ['desert-rose', 'lotus-morning', 'noor', 'royal', 'salt-and-silk']);
});
