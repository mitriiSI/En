(function () {
  'use strict';
  if (!window.HubScene3d || !window.HubWidgets || !window.TU3) return;

  const levels = [
    { name: 'Стратегия', color: '#5989ff', text: 'Вуз устанавливает целевой срок ответа на типовой запрос — один рабочий день.' },
    { name: 'Тактика', color: '#64c9ea', text: 'Деканат перераспределяет нагрузку и выделяет время на обработку очереди.' },
    { name: 'Операции', color: '#ffac62', text: 'Администратор назначает дежурных, а они обрабатывают запросы по графику.' }
  ];
  const roles = [
    { name: 'R · Исполнитель', color: '#5989ff', text: 'Оператор пишет текст шаблона.' },
    { name: 'A · Ответственный', color: '#ffac62', text: 'Руководитель согласовывает итоговую версию и отвечает за результат.' },
    { name: 'C · Консультант', color: '#c4a4fd', text: 'Методист проверяет формулировки до утверждения.' },
    { name: 'I · Информируемый', color: '#64c9ea', text: 'Служба поддержки получает утверждённый шаблон.' }
  ];

  function controls(items) {
    return items.map((item, index) => ({
      t: item.name, on(c) {
        c.state.active = index;
        c.say('<b>' + item.name + '</b> · ' + item.text);
      }
    }));
  }

  function focus(c, parts) {
    c.onFrame(() => parts.forEach((part, index) => {
      const active = c.state.active === index;
      part.material.emissive.copy(part.material.color);
      part.material.emissiveIntensity = active ? 0.62 : 0.10;
      const scale = active ? 1.15 : 1;
      part.scale.setScalar(part.scale.x + (scale - part.scale.x) * 0.14);
    }));
  }

  HubWidgets.register('tu-dec-plan', box => HubScene3d(box, {
    title: 'От стратегии к графику',
    lead: 'Цель вуза → решение деканата → работа дежурных.',
    height: 310, radius: 11, theta: 0.44, phi: 1.12, targetY: 2.25, autorotate: false,
    hint: 'Выбери уровень, чтобы увидеть его решение.',
    chips: controls(levels),
    build(c) {
      c.state = { active: -1 };
      c.ground(6);
      const positions = [[-2.6, 3.8, -0.65], [0, 2.35, 0], [2.6, 0.9, 0.65]];
      const parts = levels.map((item, index) => {
        const [x,y,z] = positions[index];
        const node = c.mesh(new c.THREE.CylinderGeometry(0.9, 1.05, 0.43, 36), item.color, item.text);
        node.position.set(x,y,z);
        c.label(item.name, [x, y + 0.67, z], 0.40, item.color);
        return node;
      });
      [[0, 1], [1, 2]].forEach(([a, b]) => {
        const [x,y,z] = positions[a];
        const [x2,y2,z2] = positions[b];
        TU3.arrow(c, [x+0.8,y-0.18,z], [x2-0.80,y2+0.22,z2], '#adc0ee', 'Следующий уровень конкретизирует решение.', 0.07);
      });
      focus(c, parts);
    }
  }));

  HubWidgets.register('tu-dec-raci', box => HubScene3d(box, {
    title: 'Роли в подготовке шаблона',
    lead: 'Четыре роли показывают, кто участвует в одной задаче и в каком качестве.',
    height: 310, radius: 11, theta: 0.34, phi: 0.97, targetY: 1, autorotate: false,
    hint: 'Выбери роль или нажми на цветную отметку.',
    chips: controls(roles),
    build(c) {
      c.state = { active: -1 };
      c.ground(6);
      const center = c.mesh(new c.THREE.CylinderGeometry(1.05, 1.22, 0.52, 48), '#526588', 'Задача: подготовить шаблон ответа.');
      center.position.y = 0.6;
      c.label('Шаблон ответа', [0,1.3,0], 0.40, '#e8eefc');
      const points = [[-2.4,0.65,1.35], [2.4,0.65,1.35], [-2.4,0.65,-1.35], [2.4,0.65,-1.35]];
      const parts = roles.map((item, index) => {
        const [x,y,z] = points[index];
        const node = c.mesh(new c.THREE.TorusGeometry(0.46, 0.19, 12, 30), item.color, item.text);
        node.position.set(x,y,z);
        node.rotation.x = Math.PI / 2;
        c.label(item.name.slice(0, 1), [x, y + 0.56, z], 0.46, item.color);
        TU3.link(c, [x*0.72,y,z*0.72], [x*0.39,y,z*0.39], item.color, 0.06, item.text);
        return node;
      });
      focus(c, parts);
    }
  }));
})();

HubWidgets.mountAll(document.querySelector('main'));
