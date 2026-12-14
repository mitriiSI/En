(function () {
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;

  HubWidgets.add('eco-knowledge-sharing-3d', function (box) {
    let machine, newInstructions, originalInstructions;
    function moveMachine(context) {
      machine.position.x = 2.45;
      context.pick(machine.children[0]);
      context.say('Станок теперь в цехе Б. А потерял эту возможность производства, потому что станок нельзя использовать сразу в двух местах.');
    }
    function shareInstructions(context) {
      newInstructions.visible = true;
      newInstructions.layers.enable(0);
      context.pick(newInstructions);
      context.say('Оба цеха одновременно пользуются инструкцией. Чтобы действительно произвести товар, каждому нужны оборудование и рабочее время.');
    }
    function reset(context) {
      machine.position.x = -2.45;
      newInstructions.visible = false;
      newInstructions.layers.disable(0);
      context.pick(originalInstructions);
      context.say('Станок и инструкция находятся в цехе А. Выбери действие и проверь, что остаётся у А.');
      context.setView(0.18, 1, 9.2, 0.9);
    }

    HubScene3d(box, {
      title: 'Модель 1. Один станок, две инструкции',
      lead: 'Учебная схема двух цехов. Оранжевый станок можно переместить, синим показаны плоские листы инструкции. Проверь, что будет доступно каждому цеху после передачи.',
      height: 325, radius: 9.2, targetY: 0.9, autorotate: false,
      hint: 'Предскажи, потеряет ли первый цех ресурс после каждого действия.',
      chips: [
        { t: 'Перевезти станок', on: moveMachine },
        { t: 'Поделиться инструкцией', on: shareInstructions },
        { t: 'Сбросить', on: reset }
      ],
      build: function (c) {
        c.box3(3.35, 0.16, 3.2, '#4b5e78', [-2.45, 0, 0], '<b>Цех А.</b> Изначально здесь находятся станок и инструкция.');
        c.box3(3.35, 0.16, 3.2, '#4b5e78', [2.45, 0, 0], '<b>Цех Б.</b> Может получить станок или копию инструкции.');
        c.label('Цех А', [-2.45, 2.3, 0], 0.55);
        c.label('Цех Б', [2.45, 2.3, 0], 0.55);

        const machineInfo = '<b>Станок.</b> Одна физическая машина. При переносе она исчезает с площадки прежнего цеха.';
        machine = new c.THREE.Group();
        c.root.add(machine);
        machine.position.x = -2.45;
        const base = c.box3(1.6, 0.32, 0.8, '#d58a45', [0, 0.24, -0.5], machineInfo);
        const column = c.box3(0.32, 1.18, 0.68, '#eba65b', [-0.55, 0.85, -0.5], machineInfo);
        const head = c.box3(1.1, 0.24, 0.66, '#eba65b', [-0.17, 1.34, -0.5], machineInfo);
        machine.add(base, column, head);

        originalInstructions = c.box3(1.45, 0.12, 0.9, '#77b9f1', [-2.45, 0.17, 0.85], '<b>Инструкция в цехе А.</b> После передачи копии исходные сведения сохраняются здесь.');
        newInstructions = c.box3(1.45, 0.12, 0.9, '#77b9f1', [2.45, 0.17, 0.85], '<b>Копия в цехе Б.</b> Цех Б получил сведения, которыми цех А всё ещё может пользоваться.');
        newInstructions.visible = false;
        newInstructions.layers.disable(0);
      }
    });
  });

  HubWidgets.add('eco-knowledge-cost-3d', function (box) {
    box.className = 'wg';
    box.innerHTML = `
      <div class="wg-h"><b>Модель 2. Почему копия дешевле первой версии</b></div>
      <p class="wg-lead">Учебная схема. Создание курса стоит 60 000 ₽, доставка каждой копии стоит 10 ₽. Передвинь ползунок и сравни средние издержки с предельными.</p>
      <label>Тираж <output class="eco-copies">100</output> копий
        <input aria-label="Тираж курса в копиях" style="display:block;width:100%;margin:12px 0" type="range" min="100" max="1000" step="50" value="100">
      </label>
      <svg viewBox="0 0 410 230" width="100%" style="max-width:620px;display:block;margin:auto" role="img" aria-label="Средние издержки с увеличением тиража снижаются, а предельные остаются постоянными">
        <g fill="none" stroke="currentColor" stroke-opacity=".6"><path d="M65 30V180H378"/></g>
        <g fill="currentColor" font-size="13" font-family="inherit">
          <text x="12" y="17">₽ на копию</text><text x="23" y="45">700</text><text x="42" y="185">0</text>
          <text x="65" y="199" text-anchor="middle">100</text><text x="378" y="199" text-anchor="middle">1000</text>
          <text x="220" y="222" text-anchor="middle">Тираж, копий</text>
        </g>
        <path class="eco-average" fill="none" stroke="#79c2fb" stroke-width="3"/>
        <path class="eco-marginal" fill="none" stroke="#f2a35d" stroke-width="3" stroke-dasharray="5 5"/>
        <circle class="eco-marker" r="5" fill="#79c2fb" stroke="currentColor" stroke-width="1.5"/>
      </svg>
      <p class="wg-lead">Сплошная голубая линия — средние издержки. Пунктирная оранжевая — предельные.</p>
      <div class="wg-out" role="status" aria-live="polite"></div>`;

    const slider = box.querySelector('input');
    const quantity = box.querySelector('.eco-copies');
    const marker = box.querySelector('.eco-marker');
    const result = box.querySelector('.wg-out');
    const fixed = 60000;
    const marginal = 10;
    const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
    const x = copies => 65 + (copies - 100) / 900 * 313;
    const y = cost => 180 - cost / 750 * 150;
    const average = copies => fixed / copies + marginal;
    const points = Array.from({ length: 46 }, (_, index) => {
      const copies = 100 + 20 * index;
      return `${x(copies).toFixed(1)} ${y(average(copies)).toFixed(1)}`;
    });

    box.querySelector('.eco-average').setAttribute('d', `M${points.join(' L')}`);
    box.querySelector('.eco-marginal').setAttribute('d', `M65 ${y(marginal)} H378`);

    function update() {
      const copies = slider.valueAsNumber;
      quantity.textContent = number.format(copies);
      marker.setAttribute('cx', x(copies));
      marker.setAttribute('cy', y(average(copies)));
      result.textContent = `Общие издержки ${number.format(fixed + marginal * copies)} ₽. ` +
        `Средние ${number.format(average(copies))} ₽ за копию. ` +
        `Следующая копия добавит ${marginal} ₽ к общим издержкам.`;
    }

    slider.addEventListener('input', update);
    update();
  });
})();
