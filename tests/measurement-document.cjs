// Minimal browser fixture. Tests can delay frame load to reproduce races.
module.exports = function measurementDocument(host, load = frame => frame.onload(), remove = () => {}) {
  return {
    createElement: () => ({ contentWindow: host, remove, setAttribute() {}, style: {} }),
    body: { appendChild(frame) {
      Object.assign(host.document, { URL:frame.src, documentElement:{ id:'snera-measurement' }, referrer:'' });
      load(frame);
    } },
  };
};
