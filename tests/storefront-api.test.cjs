'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const deps = require('node:module').createRequire(require.resolve('../frontend/package.json'));
const { JSDOM } = deps('jsdom');

test('admin tokens are restricted to admin screens and the configured API', async () => {
  const { window } = new JSDOM('', { url: 'https://shop.example.invalid/' });
  const { code } = deps('@babel/core').transformFileSync(require.resolve('../frontend/src/utils/api.js'), {
    configFile: false, babelrc: false, plugins: [deps.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  const exports = {};
  const processMock = { env: { REACT_APP_API_URL: 'https://api.example.invalid/api' } };
  new Function('exports', 'require', 'window', 'localStorage', 'process', code)(
    exports, deps, window, window.localStorage, processMock);
  const api = exports.default;
  api.defaults.adapter = async config => ({ status: 200, data: config.headers.Authorization });
  window.localStorage.setItem('snera_admin_token', 'test');
  try {
    assert.equal((await api.get('/products')).data, undefined);
    window.history.pushState({}, '', '/admin/mail');
    assert.equal((await api.get('/auth/verify')).data, 'Bearer test');
    assert.equal((await api.get('/admin/mail/status')).data, 'Bearer test');
    assert.equal((await api.get('https://other.example.invalid/api/')).data, undefined);
    assert.equal((await api.get('https://api.example.invalid/other')).data, undefined);
    window.history.pushState({}, '', '/shop');
    assert.equal((await api.get('/collections')).data, undefined);
  } finally {
    window.close();
  }
});
