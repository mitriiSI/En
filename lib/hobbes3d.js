(function () {
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;
  function register(name, options) {
    HubWidgets.register(name, function (box) { HubScene3d(box, options); });
  }
  function person(c, x, z, color, info) {
    var T = c.THREE;
    var body = c.mesh(new T.CylinderGeometry(.28, .42, 1.15, 16), color, info);
    body.position.set(x, .62, z);
    var head = c.mesh(new T.SphereGeometry(.28, 16, 12), '#dfc09e', info);
    head.position.set(x, 1.48, z);
    return body;
  }
  register('hobbes-nature3d', {
    title: '1. Недоверие и общее правило', lead: 'Два человека и один общий ресурс. Выберите положение и прочитайте объяснение.',
    height: 330, radius: 9.2, theta: .12, phi: .86, targetY: .8, autorotate: false,
    build: function (c) {
      c.ground(7);
      var left = person(c, -3, 0, '#72a9e3', 'Первый человек хочет сохранить себя и получить доступ к ресурсу.');
      var right = person(c, 3, 0, '#6bc5ae', 'Второй тоже хочет безопасности и не знает намерений первого.');
      var well = c.box3(1.15, .55, 1.15, '#cf9d5a', [0, .3, 0], 'Общий ресурс: притязания могут столкнуться, даже если никто заранее не желает конфликта.');
      var judge = c.box3(1.5, 1.45, .6, '#d6bd72', [0, .75, -2.35], 'Общая власть обеспечивает решение споров и действует как гарант правила.');
      c.label('Первый', [-3, 2.0, 0], .52, '#d8e9ff');
      c.label('Ресурс', [0, 1.05, 0], .52, '#fff0d3');
      c.label('Второй', [3, 2.0, 0], .52, '#d8fff2');
      c.label('Общая власть', [0, 2, -2.35], .48, '#fff0c4');
      judge.visible = false;
      c.state = { left: left, right: right, well: well, judge: judge };
    },
    chips: [
      { t: 'Нет общей власти', on: function (c) { c.state.judge.visible = false; c.pick(c.state.left); c.say('Каждый решает сам, как защищаться. Взаимное недоверие делает даже мирное соглашение ненадёжным.'); } },
      { t: 'Общий ресурс', on: function (c) { c.state.judge.visible = false; c.pick(c.state.well); c.say('Оба могут считать один и тот же ресурс необходимым для себя. Это создаёт почву для соперничества.'); } },
      { t: 'Общее правило', on: function (c) { c.state.judge.visible = true; c.pick(c.state.judge); c.say('Общая власть устанавливает правило и обеспечивает его исполнение. Это схема рассуждения, не историческая реконструкция.'); } }
    ]
  });
  register('hobbes-contract3d', {
    title: '2. Договор и представительство', lead: 'Люди заключают соглашение друг с другом и уполномочивают общего представителя.',
    height: 330, radius: 9.5, theta: .2, phi: .88, targetY: .9, autorotate: false,
    build: function (c) {
      c.ground(7); var T = c.THREE;
      var people = [-2.7, 0, 2.7].map(function (x) { return person(c, x, 1.2, '#77a9db', 'Участник соглашения: признаёт действия общего представителя в пределах конструкции Гоббса.'); });
      var sovereign = person(c, 0, -2.1, '#e0b65f', 'Суверен — один человек или собрание, наделённые верховной властью для обеспечения безопасности.');
      c.label('Люди', [0, 2.1, 1.2], .56, '#e0edff');
      c.label('Суверен', [0, 2.15, -2.1], .56, '#fff0c9');
      var covenant = c.link([-2.7, .35, 1.2], [2.7, .35, 1.2], '#7eb3e9', .07);
      var mandates = [-2.7, 0, 2.7].map(function (x) { return c.link([x, .38, 1.2], [0, .38, -2.1], '#deb864', .045); });
      c.state = { people: people, sovereign: sovereign, covenant: covenant, mandates: mandates };
    },
    chips: [
      { t: 'Договор людей', on: function (c) { c.state.covenant.visible = true; c.state.mandates.forEach(function (x) { x.visible = false; }); c.pick(c.state.people[1]); c.say('Каждый договаривается с каждым. Это не обязательно описание исторического референдума.'); } },
      { t: 'Уполномочивание', on: function (c) { c.state.covenant.visible = true; c.state.mandates.forEach(function (x) { x.visible = true; }); c.pick(c.state.sovereign); c.say('Участники признают общего представителя, который получает полномочия принимать общие решения.'); } },
      { t: 'Цель власти', on: function (c) { c.state.mandates.forEach(function (x) { x.visible = true; }); c.pick(c.state.sovereign); c.say('Задача суверена — безопасность и гражданский мир. Право человека защищать свою жизнь не исчезает.'); } }
    ]
  });
  register('hobbes-authority3d', {
    title: '3. Власть и религиозные предписания', lead: 'Сравните конкурирующие притязания и гражданское решение в модели Гоббса.',
    height: 330, radius: 9.2, theta: .15, phi: .88, targetY: .8, autorotate: false,
    build: function (c) {
      c.ground(7);
      var citizen = person(c, 0, 1.6, '#77a9db', 'Человек может столкнуться с разными предписаниями о своём поведении.');
      var state = c.box3(1.8, 1.45, 1, '#d8b260', [-2.7, .75, -1.3], 'Гражданская власть устанавливает обязательный порядок.');
      var church = c.box3(1.8, 1.45, 1, '#b39bcd', [2.7, .75, -1.3], 'Церковная власть может давать религиозные предписания.');
      var l1 = c.link([-2.7, .4, -1.3], [0, .4, 1.6], '#e0b960', .055);
      var l2 = c.link([2.7, .4, -1.3], [0, .4, 1.6], '#b69ed0', .055);
      c.label('Государство', [-2.7, 1.9, -1.3], .48, '#fff1cb');
      c.label('Церковь', [2.7, 1.9, -1.3], .48, '#f2e4ff');
      c.label('Человек', [0, 2.15, 1.6], .48, '#e1eeff');
      c.state = { citizen: citizen, state: state, church: church, l1: l1, l2: l2 };
    },
    chips: [
      { t: 'Конфликт', on: function (c) { c.state.l1.visible = true; c.state.l2.visible = true; c.pick(c.state.citizen); c.say('Гоббс опасается противоречивых обязательных указаний двух независимых высших властей.'); } },
      { t: 'Решение Гоббса', on: function (c) { c.state.l1.visible = true; c.state.l2.visible = false; c.pick(c.state.state); c.say('Гоббс отводит суверену последнее слово в гражданском порядке и церковном управлении. Это поднимает вопрос о свободе совести.'); } },
      { t: 'Вопрос для сравнения', on: function (c) { c.state.l1.visible = true; c.state.l2.visible = true; c.pick(c.state.church); c.say('Современные модели отношений государства и религии различаются; схему Гоббса нельзя автоматически считать современной свободой вероисповедания.'); } }
    ]
  });
}());

