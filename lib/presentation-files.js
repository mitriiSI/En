/* Files added by the owner are kept on the server, not in this browser. */
(function () {
  'use strict';
  var API = '/api/presentations/files', LIMIT = 100 * 1024 * 1024;
  var dialog;

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function errorMessage(response) {
    return response.json().catch(function () { return {}; }).then(function (value) {
      throw new Error(value.error || 'Не удалось выполнить действие. Попробуй ещё раз.');
    });
  }
  function getJson(url, options) {
    return fetch(url, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, options || {})).then(function (response) {
      if (!response.ok) return errorMessage(response);
      return response.json();
    });
  }
  function csrf() {
    return getJson('/api/me').then(function (user) {
      if (!user.csrf) throw new Error('Войди на сайт и повтори действие.');
      return user.csrf;
    });
  }
  function bytes(size) {
    if (size < 1024) return size + ' Б';
    if (size < 1024 * 1024) return (size / 1024).toFixed(0) + ' КБ';
    return (size / (1024 * 1024)).toFixed(1).replace('.', ',') + ' МБ';
  }
  function externalFiles(parent) {
    return parent && Array.isArray(parent.items) ? parent.items.filter(function (item) { return item.type === 'file' && item.url; }) : [];
  }
  function build(scope, existing) {
    var box = element('section', 'pf-manager');
    var head = element('div', 'pf-head');
    var title = element('h2', 'pf-title', scope === null ? 'Файлы презентаций' : 'Файлы');
    var button = element('button', 'ib primary pf-add', 'Загрузить файлы');
    button.type = 'button';
    var picker = element('input', 'pf-picker');
    picker.type = 'file'; picker.multiple = true; picker.hidden = true;
    var hint = element('p', 'pf-hint', 'PPTX и другие файлы · до 100 МБ каждый');
    var status = element('p', 'pf-status');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    var list = element('div', 'pf-list');
    head.append(title, button, picker); box.append(head, hint, status, list);
    button.addEventListener('click', function () { picker.click(); });

    function addRow(name, url, size, id, filename, presentationTitle) {
      var row = element('div', 'pf-row');
      var link = element('a', 'pf-download');
      link.href = url; link.download = filename || name;
      link.append(element('span', 'pf-file-name', name), element('span', 'pf-file-meta', (presentationTitle ? presentationTitle + ' · ' : '') + (size == null ? 'Скачать' : bytes(size) + ' · Скачать')));
      row.append(link);
      if (id) {
        var remove = element('button', 'pf-remove', 'Удалить');
        remove.type = 'button'; remove.setAttribute('aria-label', 'Удалить файл ' + name);
        remove.addEventListener('click', function () {
          if (!window.confirm('Удалить файл «' + name + '»?')) return;
          remove.disabled = true; status.textContent = 'Удаляю…';
          csrf().then(function (token) {
            return getJson(API + '/' + encodeURIComponent(id), { method: 'DELETE', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: '{}' });
          }).then(function () { status.textContent = 'Файл удалён.'; return refresh(); })
            .catch(function (error) { status.textContent = error.message; remove.disabled = false; });
        });
        row.append(remove);
      }
      list.append(row);
    }
    function refresh() {
      var query = scope === null ? '' : '?presentation=' + encodeURIComponent(scope);
      var catalog = scope === null ? getJson('data/sections.json').catch(function () { return {}; }) : Promise.resolve({});
      return Promise.all([getJson(API + query), catalog]).then(function (results) {
        var data = results[0], labels = {};
        (results[1].sections || []).forEach(function (section) {
          if (section.id === 'presentations') (section.items || []).forEach(function (item) { labels[item.id] = item.title; });
        });
        list.replaceChildren();
        (existing || []).forEach(function (item) { addRow(item.title, item.url, null, null, item.filename); });
        data.files.forEach(function (item) {
          addRow(item.name, API + '/' + encodeURIComponent(item.id), item.size, item.id, null,
            scope === null && item.presentation ? (labels[item.presentation] || 'Презентация') : '');
        });
        if (!data.files.length && !(existing || []).length) list.append(element('p', 'pf-empty', 'Пока нет файлов.'));
      }).catch(function (error) { status.textContent = error.message; });
    }
    picker.addEventListener('change', function () {
      var files = Array.prototype.slice.call(picker.files || []); picker.value = '';
      if (!files.length) return;
      button.disabled = true;
      var failures = [], done = 0;
      csrf().then(function (token) {
        return files.reduce(function (chain, file, index) {
          return chain.then(function () {
            status.textContent = 'Загружаю ' + (index + 1) + ' из ' + files.length + ': ' + file.name;
            if (file.size > LIMIT) { failures.push(file.name + ': больше 100 МБ'); return; }
            var headers = { 'Content-Type': 'application/octet-stream', 'X-CSRF-Token': token,
              'X-File-Name': encodeURIComponent(file.name) };
            if (scope) headers['X-Presentation-Id'] = scope;
            return getJson(API, { method: 'POST', headers: headers, body: file }).then(function () { done++; })
              .catch(function (error) { failures.push(file.name + ': ' + error.message); });
          });
        }, Promise.resolve());
      }).then(function () {
        status.textContent = failures.length ? (done ? 'Загружено: ' + done + '. ' : '') + failures.join('; ') : 'Загружено файлов: ' + done + '.';
        return refresh();
      }).catch(function (error) { status.textContent = error.message; })
        .finally(function () { button.disabled = false; });
    });
    refresh();
    return box;
  }
  function open(scope, parent) {
    if (!dialog) {
      dialog = element('dialog', 'pf-dialog');
      document.body.append(dialog);
      dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
    }
    dialog.replaceChildren();
    var close = element('button', 'pf-close', 'Закрыть'); close.type = 'button';
    close.addEventListener('click', function () { dialog.close(); });
    dialog.append(close, build(scope, externalFiles(parent)));
    dialog.showModal();
  }
  function view(route, item, parent) {
    if (dialog && dialog.open) dialog.close();
    if (!route || route.sid !== 'presentations') return;
    if (route.v === 'sub' && (!route.gid || route.gid === 'pages')) {
      var page = document.querySelector('#view .page');
      if (page) page.insertBefore(build(null, []), page.firstChild);
    } else if (route.v === 'item' && item && item.type !== 'file') {
      var scope = item.parent || item.id;
      var button = element('button', 'ib pf-open', 'Файлы'); button.type = 'button';
      button.setAttribute('aria-label', 'Файлы презентации');
      button.addEventListener('click', function () { open(scope, item.type === 'folder' ? item : parent); });
      var actions = document.querySelector('#acts'); if (actions) actions.prepend(button);
    }
  }
  window.MitiiPresentationFiles = { view: view };
})();
