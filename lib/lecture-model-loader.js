/* Загружает только явно перечисленные модули для виджетов лекций. */
(function () {
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;
  var widgets = window.HubWidgets, mount = widgets.mountAll;
  var registry, loads = Object.create(null);
  function readRegistry() {
    if (!registry) registry = fetch('data/tests/lecture-model-modules.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('module registry unavailable'); return r.json(); })
      .then(function (doc) {
        if (!doc || !Array.isArray(doc.modules)) throw new Error('invalid module registry');
        var names = Object.create(null);
        doc.modules.forEach(function (entry) {
          if (!entry || Object.keys(entry).sort().join(',') !== 'src,widgets' ||
              typeof entry.src !== 'string' || !/^lib\/[a-z0-9_-]*3d[a-z0-9_-]*\.js$/.test(entry.src) ||
              /\/(?:scene3d|widgets3d)\.js$/.test(entry.src) ||
              !Array.isArray(entry.widgets) || !entry.widgets.length) throw new Error('invalid module entry');
          entry.widgets.forEach(function (name) {
            if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,99}$/.test(name) || names[name]) throw new Error('invalid widget entry');
            names[name] = entry.src;
          });
        });
        return names;
      }).catch(function (error) { registry = null; throw error; });
    return registry;
  }
  function load(src) {
    if (!loads[src]) loads[src] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = function () { script.remove(); delete loads[src]; reject(new Error('module unavailable')); };
      document.head.appendChild(script);
    });
    return loads[src];
  }
  widgets.mountAll = function (root) {
    var result = mount.call(this, root);
    var slots = Array.prototype.slice.call(root.querySelectorAll('.wg-slot[data-w]'));
    if (!slots.length) return result;
    readRegistry().then(function (names) {
      var needed = Object.create(null);
      slots.forEach(function (slot) {
        var src = names[slot.getAttribute('data-w')];
        if (src) needed[src] = true;
      });
      return Promise.all(Object.keys(needed).map(load));
    }).then(function () { if (root.isConnected) mount.call(widgets, root); })
      .catch(function (error) { console.warn('Lecture models:', error.message); });
    return result;
  };
})();
