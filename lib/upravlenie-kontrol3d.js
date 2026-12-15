(function () {
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;
  HubWidgets.add('tu8-stock', function (box) {
    let patch, sheet;
    function inspect(c) {
      c.setView(2.94, 1.17, 9.9, 1.06);
      c.say('В ближнем к тебе ряду пять коробок. С обратной стороны видно место, пустовавшее за передней стопкой. Всего 6 + 5 = 11. Можно ли уже назвать причину?');
    }
    function reconcile(c) {
      c.setView(0.52, 0.53, 10.2, 0.85);
      c.pick(sheet);
      c.say('В накладной 12, на поддоне 11. Разница −1. Сверяем номер партии и время. В журнале перемещений есть передача одной коробки на осмотр. Учёт склада ещё не обновили.');
    }
    function restart(c) {
      c.setView(0, 1.54, 9.9, 1.12);
      c.say('С этой стороны видно шесть коробок. В накладной указано 12. Предскажи, сколько окажется в заднем ряду, затем поверни поддон.');
    }
    HubScene3d(box, {
      title:'Модель 1. Что скрыто за первым рядом',
      lead:'Учебный пример. На поддоне два ряда по три места, в высоту помещается две коробки. Голубым показаны коробки, справа лежит накладная. Янтарная метка указывает место для проверки.',
      height:310, theta:0, phi:1.54, radius:9.9, targetY:1.12, autorotate:false,
      hint:'В накладной 12 коробок. Хватает ли вида спереди, чтобы подтвердить остаток?',
      chips:[{t:'Осмотреть сзади',on:inspect},{t:'Сверить документы',on:reconcile},{t:'Вид спереди',on:restart}],
      build(c) {
        for (const x of [-1.4,0,1.4]) c.box3(.36,.17,2.38,'#947051',[x,.08,0],'Опоры поддона. В подсчёт входят только коробки.');
        for (let i=-2;i<=2;i++) c.box3(3.9,.12,.43,'#bc946d',[0,.23,i*.485],'Поддон одной партии. Проверь оба ряда.');
        for (const z of [.57,-.57]) for (const x of [-1.2,0,1.2]) for (const h of [0,1]) {
          if(z<0 && x===0 && h) continue;
          const note = (z>0?'Передний':'Задний')+' ряд, '+(h?'верхний':'нижний')+' ярус. Одна коробка.';
          c.box3(1.13,.84,1.06,'#6d9fc6',[x,.72+h*.87,z],note);
          c.box3(.17,.85,1.07,'#aacbdf',[x,.72+h*.87,z],note);
        }
        patch=c.box3(.85,.02,.78,'#dd9b45',[0,1.16,-.57],'Сверху пусто. Здесь только одна коробка. Где вторая? Проверь журнал перемещений.');
        sheet=c.box3(1.06,1.44,.07,'#ece8dc',[2.7,1.02,0],'Накладная фиксирует поступление 12 коробок. Она не доказывает, что все они на месте сейчас.');
        for (let y of [.65,.88,1.11]) c.box3(.7,.035,.02,'#40516a',[2.7,y,.04],sheet.userData.info);
        c.label('12 шт.',[2.7,2.11,0],.46);
      }
    });
  });
  HubWidgets.add('tu8-limit', function (box) {
    box.className='wg';
    box.innerHTML=`<div class="wg-h"><b>Модель 2. Когда пора вмешаться</b></div>
      <p class="wg-lead">Учебные данные. За смену поступило 100 заявок. Служба стремится ответить на 95 из них вовремя. Допуск действует только для решения о внеплановой проверке.</p>
      <label>Успели в срок, шт. <output></output><input type="range" min="80" max="100" value="91" style="display:block;width:100%;margin:12px 0"></label>
      <label>Допустимое отставание, п. п. <output></output><input type="range" min="0" max="8" value="2" style="display:block;width:100%;margin:12px 0"></label>
      <svg viewBox="0 0 340 96" width="100%" role="img" aria-label="Доля ответов в срок, от 80 до 100 процентов">
       <rect x="20" y="28" width="300" height="22" rx="4" fill="currentColor" opacity=".09"/>
       <rect class="zone" y="28" height="22" fill="#409a87" opacity=".4"/>
       <path d="M245 5V58" stroke="currentColor" stroke-dasharray="4 3" stroke-width="2"/>
       <circle cy="39" r="7" stroke="currentColor" stroke-width="1.5" fill="#e1a34d"/>
       <g fill="currentColor" font-size="12" text-anchor="middle"><text x="20" y="70">80</text><text x="95" y="70">85</text><text x="170" y="70">90</text><text x="245" y="70">95</text><text x="320" y="70">100</text><text x="170" y="91">Ответы в срок, %</text></g>
      </svg><p class="wg-lead">Пунктир — цель. Круг — факт. Заливка — область без внеплановой проверки.</p>
      <div class="wg-out" role="status"></div>
      <div class="wg-chips"><button type="button" class="wg-chip">Усилить смену</button><button type="button" class="wg-chip">Расширить допуск</button><button type="button" class="wg-chip">Сначала</button></div>`;
    const [fact,gap]=box.querySelectorAll('input'),[a,b]=box.querySelectorAll('output');
    const zone=box.querySelector('.zone'), dot=box.querySelector('circle');
    function show(note='') {
      const n=+fact.value, d=+gap.value, limit=95-d;
      a.value=n; b.value=d;
      zone.setAttribute('x',20+(limit-80)*15);
      zone.setAttribute('width',(100-limit)*15);
      dot.setAttribute('cx',20+(n-80)*15);
      box.querySelector('.wg-out').textContent=note+'Факт '+n+' %. Отклонение от цели '+(n>95?'+':'')+(n-95)+' п. п. Порог '+limit+' %. '+(n>=95?'Цель достигнута. Проверь качество ответов.':n>=limit?'Цель пока не достигнута. Остаёмся в пределах допуска и наблюдаем следующую смену.':'Нужна проверка причин. Сопоставь поток заявок, численность смены и сбои в системе.');
    }
    fact.oninput=gap.oninput=()=>show();
    const [staff,widen,reset]=box.querySelectorAll('button');
    staff.onclick=()=>{fact.value=96;gap.value=2;show('По условию в новой смене успели ещё на пять заявок больше, чем в исходной. ')};
    widen.onclick=()=>{fact.value=91;gap.value=4;show('От исходного случая отличается лишь допуск. Клиенты получили столько же своевременных ответов. ')};
    reset.onclick=()=>{fact.value=91;gap.value=2;show()};
    show();
  });
})();
