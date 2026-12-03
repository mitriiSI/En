/* Модели лекции о Юнге от 02.12.2026. */
(function () {
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;

  const blue = '#568de8';
  const amber = '#e9a24c';
  const gray = '#7e89a4';
  const navy = '#193b63';
  let threeRequest;

  function show(box, options) {
    function mount() {
      if (!box.isConnected) return;
      box.style.minHeight = '';
      HubScene3d(box, options);
    }
    if (window.THREE) {
      mount();
      return;
    }
    if (!threeRequest) {
      threeRequest = new Promise(resolve => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.149.0/three.min.js';
        script.integrity = 'sha384-RRHfJ6w1mTlKUBMYT/hvnRiOzEB/vyRV3DrQOseb6oYfvaZSfdd0byS4bHps0k2R';
        script.crossOrigin = 'anonymous';
        script.onload = resolve;
        // HubScene3d loads the local copy if the CDN is unavailable.
        script.onerror = resolve;
        document.head.appendChild(script);
      });
    }
    threeRequest.then(mount);
  }

  function register(name, options) {
    HubWidgets.register(name, function (box) {
      if (!window.IntersectionObserver) return show(box, options);
      box.style.minHeight = '430px';
      const observer = new IntersectionObserver(function (entries) {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        show(box, options);
      }, { rootMargin: '140px' });
      observer.observe(box);
    });
  }

  function figure(context, position, color, info, size) {
    const T = context.THREE;
    const person = new T.Group();
    const head = context.mesh(new T.SphereGeometry(.24, 16, 12), color, info);
    const shoulders = context.mesh(new T.CylinderGeometry(.31, .23, .62, 16), color, info);
    const foot = context.mesh(new T.CylinderGeometry(.27, .33, .18, 16), color, info);
    head.position.y = .93;
    shoulders.position.y = .45;
    foot.position.y = .08;
    person.add(head, shoulders, foot);
    person.scale.setScalar(size);
    person.position.set(...position);
    context.root.add(person);
    return person;
  }

  register('jung-persona-shadow3d', {
    title: 'Модель 1. Персона и тень',
    lead: 'Синий — публичная роль, оранжевый — непризнанная сторона, серый — наблюдатели. Сцена условная.',
    hint: 'На семинаре студент выглядит уверенным и соглашается. Переключите ракурс, чтобы проверить, что можно понять по его поведению.',
    height: 330, radius: 8.6, phi: 1.12, theta: .32, targetY: .75, autorotate: false,
    build(context) {
      const T = context.THREE;
      context.ground(3.3, navy);
      figure(context, [0, 0, 0], blue, 'Персона — уверенный вид и готовность поддержать группу.', 1.35);
      [-1.25, 0, 1.25].forEach(x => figure(context, [x, 0, 2.0], gray, 'Аудитория наблюдает за поведением студента.', .66));
      const panel = context.mesh(new T.CylinderGeometry(.68, .68, .09, 32), blue, 'Публичная роль. По ней можно судить о подаче человека.');
      panel.rotation.x = Math.PI / 2;
      panel.position.set(0, .85, .42);
      const shadow = figure(context, [0, 0, -1.65], amber, 'Непризнанное раздражение — пример содержания тени.', .96);
      const shadowLabel = context.label('Непризнанное\nраздражение', [0, 1.51, -1.77], .35);
      const connection = context.link([0, .25, -1.25], [0, .25, -.25], amber, .055, 'Признанное переживание можно выразить осознанно.');
      context.label('Персона', [0, 1.9, .23], .36);
      context.label('Аудитория', [0, .95, 2.43], .35);
      context.parts = { shadow, shadowLabel, connection };
      shadow.visible = shadowLabel.visible = connection.visible = false;
    },
    chips: [
      { t: 'Со стороны аудитории', on(context) {
        const { shadow, shadowLabel, connection } = context.parts;
        shadow.visible = shadowLabel.visible = connection.visible = false;
        context.setView(.22, 1.18, 8.4, .77);
        context.say('Аудитория видит, что студент соглашается. По одному согласию нельзя узнать, испытывает ли он раздражение.');
      } },
      { t: 'Непризнанное чувство', on(context) {
        const { shadow, shadowLabel, connection } = context.parts;
        shadow.visible = shadowLabel.visible = true;
        connection.visible = false;
        context.setView(2.42, 1.15, 8.2, .75);
        context.say('Если студент отказывается признавать своё раздражение, его можно разобрать как содержание тени.');
      } },
      { t: 'Признать раздражение', on(context) {
        const { shadow, shadowLabel, connection } = context.parts;
        shadow.visible = shadowLabel.visible = connection.visible = true;
        context.setView(1.33, 1.1, 8.2, .72);
        context.say('Студент замечает своё раздражение. Теперь он может решить, как выразить несогласие.');
      } }
    ]
  });

  register('jung-circus3d', {
    title: 'Модель 2. Поворот сюжета в «Цирке»',
    lead: 'Оранжевый — импресарио, синий — зрители, светлая отметка — ребёнок. Расстановка условная.',
    hint: 'Поменяйте эпизод. Светлая отметка показывает, у кого ребёнок, линия — куда направлено действие.',
    height: 340, radius: 9.5, phi: .86, theta: -.32, targetY: .44, autorotate: false,
    build(context) {
      const T = context.THREE;
      const arena = context.mesh(new T.CylinderGeometry(3.25, 3.25, .22, 64), navy);
      arena.position.y = -.12;
      const ring = context.mesh(new T.TorusGeometry(2.1, .055, 9, 64), gray, 'Граница манежа. Вокруг располагаются зрители.');
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = .045;
      const row = context.mesh(new T.TorusGeometry(2.65, .12, 12, 64), '#355477');
      row.rotation.x = -Math.PI / 2;
      for (let index = 0; index < 14; index++) {
        const angle = index * Math.PI * 2 / 14;
        figure(context, [2.67 * Math.sin(angle), .06, 2.67 * Math.cos(angle)], blue,
          'Зрители могут принять ребёнка или поддержать попытку унижения.', .58);
      }
      figure(context, [0, 0, -.62], amber, 'Импресарио рассчитывает, что зрители осудят Марион.', 1.12);
      context.label('Импресарио', [0, 1.57, -.81], .35);
      context.label('Зрители', [-1.4, 1.15, 1.93], .34);
      const child = context.mesh(new T.SphereGeometry(.19, 16, 12), '#ffe4ad', 'Маркер ребёнка показывает участника сцены, вокруг которого меняется реакция зала.');
      child.position.set(.5, .82, -.4);
      const line = context.link([.57, .81, -.12], [0, .51, 2.3], amber, .07, 'Направление публичного жеста от манежа к зрителям.');
      const received = context.link([.57, .81, -.12], [1.24, .65, 2.1], blue, .07, 'Ребёнка принимают и передают по рядам.');
      received.visible = false;
      context.parts = { child, line, received };
    },
    chips: [
      { t: 'Попытка унизить', on(context) {
        const { child, line, received } = context.parts;
        child.position.set(.5, .82, -.4);
        line.visible = true;
        received.visible = false;
        context.setView(-.32, .86, 9.5, .44);
        context.say('Импресарио выносит ребёнка на манеж и ждёт осуждения Марион.');
      } },
      { t: 'Ответ зрителей', on(context) {
        const { child, line, received } = context.parts;
        child.position.set(1.24, .7, 2.1);
        line.visible = false;
        received.visible = true;
        context.setView(.66, .91, 8.9, .55);
        context.say('Зрители принимают ребёнка и поют колыбельную. Попытка унижения оборачивается сценой принятия.');
      } }
    ]
  });
})();
