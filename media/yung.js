(() => {
  'use strict';
  const article = document.getElementById('lecture');
  const review = document.getElementById('review');
  const exam = document.getElementById('exam');
  const start = document.getElementById('start');
  const page = 'media/yung.html';
  const stateKey = 'mitii.yung.cards.v1';

  function get(url, format) {
    return fetch(url).then(response => {
      if (!response.ok) throw new Error(String(response.status));
      return response[format]();
    });
  }

  function drawLecture(text) {
    article.innerHTML = DOMPurify.sanitize(marked.parse(text)
      .replace(/<p>\s*@@graph:([a-z0-9_-]+)@@\s*<\/p>/g, '<div class="wg-slot" data-w="$1"></div>'));
    article.querySelector('[data-yung-full]')?.remove();
    article.setAttribute('aria-busy', 'false');
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Оглавление');
    const heading = document.createElement('strong');
    heading.textContent = 'Оглавление';
    const list = document.createElement('ol');
    article.querySelectorAll('h2').forEach((section, index) => {
      section.id = 'razdel-' + (index + 1);
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = page + '#' + section.id;
      link.textContent = section.textContent.replace(/^\d+\.\s*/, '');
      item.append(link);
      list.append(item);
    });
    nav.append(heading, list);
    article.querySelector('h1')?.after(nav);
    HubWidgets.mountAll(article);
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  function createReview(cards) {
    let restored = {};
    try { restored = JSON.parse(localStorage.getItem(stateKey)) || {}; } catch {}
    const valid = value => Number.isInteger(value) && value >= 0 && value < cards.length;
    const status = new Map(Array.isArray(restored.status)
      ? restored.status.filter(row => Array.isArray(row) && valid(row[0]) && ['known', 'again'].includes(row[1])) : []);
    let index = valid(restored.index) ? restored.index : 0;
    let filter = restored.filter === 'again' ? 'again' : 'all';
    let open = false;

    function save() {
      try { localStorage.setItem(stateKey, JSON.stringify({ index, filter, status: [...status] })); } catch {}
    }

    function button(label, action) {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = label;
      control.addEventListener('click', action);
      return control;
    }

    function paragraph(value, className) {
      const element = document.createElement('p');
      element.className = className;
      element.textContent = value;
      return element;
    }

    function draw() {
      const difficult = [...status].filter(([, state]) => state === 'again').map(([key]) => key).sort((a, b) => a - b);
      const pool = filter === 'again' ? difficult : cards.map((_, key) => key);
      if (pool.length && !pool.includes(index)) index = pool[0];
      save();
      const known = [...status.values()].filter(state => state === 'known').length;
      const progress = paragraph('Изучено ' + known + ' из ' + cards.length, 'card-progress');
      progress.setAttribute('aria-live', 'polite');
      const controls = document.createElement('div');
      controls.className = 'card-actions';
      controls.append(button(filter === 'again' ? 'Все карточки' : 'Трудные · ' + difficult.length,
        () => { filter = filter === 'all' ? 'again' : 'all'; open = false; draw(); }));
      if (!pool.length) {
        review.replaceChildren(progress, paragraph('Пока нет карточек на повторение.', 'card-question'), controls);
        return;
      }
      const item = cards[index];
      const position = pool.indexOf(index);
      function move(delta) {
        index = pool[(position + delta + pool.length) % pool.length];
        open = false;
        draw();
      }
      controls.append(button('Показать ответ', () => { open = !open; draw(); }),
        button('Знаю', () => { status.set(index, 'known'); move(1); }),
        button('Повторить позже', () => { status.set(index, 'again'); move(1); }),
        button('Следующая', () => move(1)));
      const answer = paragraph(item.a, 'card-answer');
      answer.hidden = !open;
      controls.children[1].textContent = open ? 'Скрыть ответ' : 'Показать ответ';
      controls.children[1].setAttribute('aria-expanded', String(open));
      review.replaceChildren(progress, paragraph(item.q, 'card-question'), answer, controls);
    }
    draw();
  }

  get('content/filosofiya-yung.md', 'text').then(drawLecture).catch(() => {
    article.textContent = 'Не удалось загрузить конспект. Обновите страницу.';
    article.setAttribute('aria-busy', 'false');
  });
  get('data/tests/filosofiya-yung.json', 'json').then(data => {
    createReview(data.cards);
    start.disabled = false;
    start.addEventListener('click', () => {
      HubTests.run(exam, data.questions.filter(question => question.t === 'yung'),
        { title: 'Карл Густав Юнг', key: 'filosofiya/yung' });
      start.hidden = true;
    });
  }).catch(() => { review.textContent = 'Не удалось загрузить карточки и тест.'; });
})();
