const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('home paints campaign before React while retaining the snapshot and custom banner fallback', () => {
  const src = fs.readFileSync(path.resolve(__dirname,'../frontend/scripts/prerender.js'),'utf8');
  const context = {fs,path,BUILD:__dirname};
  vm.runInNewContext(src.slice(src.indexOf('const LOADER'),src.indexOf('function prepareShell'))+
    src.slice(src.indexOf('function firstHome'),src.indexOf('function inject(')),context);
  const input = '<div id="root"><div id="boot-loader">loading</div><div id="seo-snapshot">products</div></div>';
  const home = banner => context.firstHome(input,'<script>'+JSON.stringify({banner})+'</script>',{pages:[]});
  assert.match(home('/snera-banner.webp'),/snera-be-you.webp[\s\S]*seo-snapshot/);
  assert.doesNotMatch(home(null),/boot-loader/);
  assert.equal(home('/other.webp'),input);
});
