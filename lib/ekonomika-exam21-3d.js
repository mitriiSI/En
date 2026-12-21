(function(){
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;
  const blue='#74c5ff', gold='#ffa952', mint='#5fceb2';
  const num=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
  function chart(box, title, lead, axisX, axisY, maxX, maxY, control, legend, update){
    box.className='wg';
    box.innerHTML='<div class="wg-h"><b>'+title+'</b></div><p class="wg-lead">'+lead+'</p>'+
      '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">'+control+'</div>'+
      '<svg viewBox="0 0 400 267" width="100%" style="max-width:620px;display:block;margin:auto" role="img" aria-label="'+title+'"></svg>'+
      '<p class="wg-lead">'+legend+'</p><div class="wg-out" role="status" aria-live="polite"></div>';
    const svg=box.querySelector('svg'), msg=box.querySelector('.wg-out');
    const X=x=>44+x*324/maxX, Y=y=>221-y*187/maxY;
    function draw(){
      let s='';
      function path(pts,color,dash='',width=2.7){
        s+='<polyline points="'+pts.map(([x,y])=>X(x)+','+Y(y)).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>';
      }
      function label(x,y,t,col='currentColor',anchor='middle'){
        s+='<text x="'+x+'" y="'+y+'" font-size="13" fill="'+col+'" text-anchor="'+anchor+'">'+t+'</text>';
      }
      function dot(x,y,col,tag,dy=-10){
        s+='<circle cx="'+X(x)+'" cy="'+Y(y)+'" r="5" stroke="currentColor" fill="'+col+'"/>';
        label(X(x)+(x>.81*maxX?-12:11),Y(y)+dy,tag,col,x>.81*maxX?'end':'start');
      }
      label(10,18,axisY,'currentColor','start');label(208,261,axisX);
      for(let i=0;i<=4;i++){
        const x=i*maxX/4,y=i*maxY/4;
        path([[x,0],[x,maxY]],'currentColor','1 5',.7);
        path([[0,y],[maxX,y]],'currentColor','1 5',.7);
        label(X(x),240,num(x));label(37,Y(y)+4,num(y),'currentColor','end');
      }
      path([[0,maxY],[0,0],[maxX,0]],'currentColor','',1.3);
      msg.textContent=update({path,label,dot,X,Y});
      svg.innerHTML=s;
      svg.setAttribute('aria-label',title+'. '+msg.textContent);
    }
    const slider=box.querySelector('input'), buttons=box.querySelectorAll('button');
    slider.oninput=draw;
    buttons.forEach(b=>b.classList.toggle('on',b.getAttribute('aria-pressed')==='true'));
    buttons.forEach(b=>b.onclick=()=>{
      if(b.dataset.value)slider.value=b.dataset.value;
      if(b.dataset.mode)buttons.forEach(x=>{if(x.dataset.mode){x.setAttribute('aria-pressed',String(x===b));x.classList.toggle('on',x===b)}});
      draw();
    });
    draw();
  }
  const range=(name,min,max,value,step)=>'<label style="flex:1 1 190px">'+name+' <output></output><input type="range" style="display:block;width:100%;margin:12px 0" aria-label="'+name+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
  const btn=(name,attrs)=>'<button type="button" class="wg-chip" '+attrs+'>'+name+'</button>';
  HubWidgets.add('eco21-frontier',box=>{
    chart(box,'Модель 1. Дворы или остановки','Учебная схема одной смены. Граница задана уравнением Y = 16 − X²/4. Выбери число дворов и сравни полный выпуск с простоем.','Дворы за смену, шт.','Остановки за смену, шт.',8,16,
      range('План дворов',0,8,4,2)+btn('Полная загрузка','data-mode="all" aria-pressed="true"')+btn('Простой','data-mode="idle" aria-pressed="false"'),
      'Голубая дуга показывает достижимую границу. Точка A — выбранный план. Пунктир ведёт к плану Б при переводе бригады на два дополнительных двора.',
      ({path,dot})=>{
        const x=+box.querySelector('input').value, y=16-x*x/4;
        const idle=box.querySelector('[data-mode=idle]').getAttribute('aria-pressed')==='true';
        box.querySelector('output').value=x;
        path(Array.from({length:81},(_,i)=>[i/10,16-i*i/400]),blue);
        if(idle){
          const a=Math.max(0,y-3),b=y===0?6:x;
          path([[b,a],[b,16-b*b/4]],gold,'4 4');dot(b,a,gold,'А');
          return 'Простой. Фактически очищено дворов — '+b+', остановок — '+a+'. Без потери дворов можно добавить ещё '+(16-b*b/4-a)+' остановок.'+(x===8?' Чтобы показать простой у правого края, сняли два двора с плана.':'');
        }
        dot(x,y,blue,'А');
        if(x===8)return 'Все силы направлены на 8 дворов. Чтобы очистить хотя бы одну остановку, придётся сократить число дворов.';
        const next=16-(x+2)**2/4;
        path([[x,y],[x+2,y],[x+2,next]],gold,'4 4');dot(x+2,next,gold,'Б',15);
        return 'А — '+x+' дворов и '+y+' остановок. Б — '+(x+2)+' дворов и '+next+' остановок. Цена двух дополнительных дворов в этом плане — '+(y-next)+' ост. Сравни её при другом исходном выпуске.';
      });
  });
  HubWidgets.add('eco21-production',box=>{
    let marker;
    function select(c,k,l){
      marker.position.set(k*.54-2.7,Math.sqrt(k*l)*.39,2.7-l*.54);
      c.pick(marker);
      c.say('K = '+k+' машино-ч, L = '+l+' человеко-ч. Выпуск '+num(Math.sqrt(k*l))+' ед. Затраты '+num(600*k+400*l)+' ₽. '+
        (k===l?'По сравнению с А добавили 5 машино-часов, труд тот же. Выпуск вырос с 6 до 9.':k===4?'Труд дешевле техники. Этот план экономит 1 000 ₽ по сравнению с планом Б.':'Выпуск тот же, что в А, но за замену труда техникой платим дополнительно 1 000 ₽.'));
    }
    HubScene3d(box,{
      title:'Модель 2. Замещение труда капиталом',height:355,radius:11.25,targetY:1.32,theta:.29,phi:1.12,autorotate:false,
      lead:'Учебная поверхность Q = √(KL). Голубая сетка показывает выпуск при K и L от 1 до 9 часов. Оранжевая линия соединяет сочетания с выпуском 6. Поверни модель, сравни высоту точки и стоимость планов.',
      hint:'Выбери план А или Б. Машино-час стоит 600 ₽, человеко-час — 400 ₽.',
      chips:[{t:'А · 4 и 9',on:c=>select(c,4,9)},{t:'Б · 9 и 4',on:c=>select(c,9,4)},{t:'Оба по 9',on:c=>select(c,9,9)},{t:'Сбросить вид',on:c=>{c.setView(.29,1.12,11.25,1.32);select(c,4,9)}}],
      build(c){
        const T=c.THREE,pt=(k,l)=>[k*.54-2.7,Math.sqrt(k*l)*.39,2.7-l*.54];
        const positions=[],indices=[];
        for(let l=0;l<=32;l++)for(let k=0;k<=32;k++){
          positions.push(...pt(1+k/4,1+l/4));
          const i=l*33+k;
          if(k<32&&l<32)indices.push(i,i+1,i+33,i+1,i+34,i+33);
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
        const surface=c.mesh(g,'#3989bf','Высота равна выпуску. Увеличение одного фактора при неизменном другом поднимает выпуск, но прибавки уменьшаются.',{side:T.DoubleSide,transparent:true,opacity:.64,depthWrite:false});
        surface.receiveShadow=false;
        for(let i=1;i<=9;i++)for(let j=1;j<9;j++){
          c.link(pt(i,j),pt(i,j+1),blue,.012,surface.userData.info);
          c.link(pt(j,i),pt(j+1,i),blue,.012,surface.userData.info);
        }
        for(let i=0;i<40;i++){
          const a=4+i/8,b=a+1/8;
          c.link(pt(a,36/a),pt(b,36/b),gold,.048,'Изокванта. На ней K × L = 36. Если K возрастает с 4 до 9, то для того же выпуска L можно уменьшить с 9 до 4.');
        }
        const base=[-2.7,0,2.7];
        for(const [end,tag,pos,info] of [
          [[2.55,0,2.7],'K · машино-ч',[1.4,.17,2.7],'Капитал измерен временем работы техники. Перемещение вправо означает больше машино-часов.'],
          [[-2.7,0,-2.55],'L · человеко-ч',[-3.4,.16,-1.7],'Труд измерен в человеко-часах. Движение вдоль оси в глубину увеличивает затраты труда.'],
          [[-2.7,3.8,2.7],'Q · ед.',[-2.7,4,2.7],'Высота показывает выпуск в условных единицах за смену.']]){
          c.link(base,end,'#9bacc3',.023,info);c.label(tag,pos,.41);
        }
        marker=c.mesh(new T.SphereGeometry(.15,24,16),'#fff2a1','Выбранное сочетание факторов. Сравни его высоту с оранжевой линией выпуска в шесть единиц.');
        marker.position.set(...pt(4,9));
      }
    });
  });
  HubWidgets.add('eco21-ice',box=>{
    chart(box,'Модель 3. Мороженое зимой','Учебная схема. Сначала оставь цену равной 60 ₽ и переключи сезон. Затем поменяй только цену. Сравни желаемый объём покупок при заданной цене с равновесным объёмом.',
      'Порции за день, шт.','Цена порции, ₽',120,120,
      range('Цена порции',10,80,60,5)+btn('Лето','data-mode="summer" aria-pressed="true"')+btn('Зима','data-mode="winter" aria-pressed="false"')+btn('Цена 60 ₽','data-value="60"'),
      'D — спрос в выбранный сезон, пунктир D₀ — летний ориентир зимой. S — предложение. E — равновесие. A — сколько хотят купить при заданной цене.',
      ({path,dot,label,X,Y})=>{
        const p=+box.querySelector('input').value,winter=box.querySelector('[data-mode=winter]').getAttribute('aria-pressed')==='true';
        const k=winter?80:120,q=k-p,e=k/2;
        box.querySelector('output').value=p+' ₽';
        if(winter){path([[0,120],[120,0]],blue,'4 5',1.5);label(X(107),Y(18),'D₀',blue)}
        path([[0,k],[k,0]],blue);path([[0,0],[120,120]],mint);
        label(X(12),Y(k-12)-8,'D',blue);label(X(109),Y(109)-8,'S',mint);
        path([[0,p],[q,p],[q,0]],gold,'4 3',1.7);dot(e,e,mint,'E',17);
        if(p!==e)dot(q,p,gold,'А');
        return (winter?'Зимой спрос сдвинулся влево. ':'Летняя кривая спроса. ')+'При цене '+p+' ₽ хотят купить '+q+' порций, предлагают '+p+'. '+(q===p?'А совпадает с E. ':q<p?'Избыток — '+(p-q)+' порций. ':'Дефицит — '+(q-p)+' порций. ')+'Равновесие при '+e+' ₽ и '+e+' порциях. Изменение цены вдоль D сохраняет эту точку равновесия.';
      });
  });
  HubWidgets.add('eco21-cost',box=>{
    chart(box,'Модель 4. Как выбрать мощность','Учебная схема трёх цехов. Передвинь выпуск и выбери цех с наименьшими средними издержками. При долгосрочном выборе можно менять мощность.',
      'Выпуск за смену, ед.','Средние издержки, ₽/ед.',12,80,
      range('Выпуск',1,12,4,1)+btn('Малый','data-mode="0" aria-pressed="true"')+btn('Средний','data-mode="1" aria-pressed="false"')+btn('Большой','data-mode="2" aria-pressed="false"'),
      'М, С, Б — три доступные мощности. Оранжевая нижняя граница показывает минимум при каждом выпуске. Дополнительные мощности сгладили бы переходы.',
      ({path,dot,X,Y,label})=>{
        const q=+box.querySelector('input').value,choice=+box.querySelector('[aria-pressed=true]').dataset.mode;
        const costs=x=>[24+.65*(x-3)**2,19+.8*(x-6)**2,23+.65*(x-10)**2];
        const points=Array.from({length:221},(_,i)=>1+i/20);
        box.querySelector('output').value=q;
        [blue,mint,'#c39aff'].forEach((col,i)=>{
          path(points.map(x=>[x,costs(x)[i]]),col,i===0?'5 3':i===1?'':'2 4');
          const a=[11,2,1.6][i];label(X(a),Y(costs(a)[i])-9,['М','С','Б'][i],col);
        });
        path(points.map(x=>[x,Math.min(...costs(x))]),gold,'',3.4);
        const c=costs(q),min=Math.min(...c),delta=c[choice]-min;
        path([[q,0],[q,c[choice]]],gold,'3 4',1.2);dot(q,c[choice],gold,'А');
        return 'При Q = '+q+' затраты на единицу (М, С, Б) — '+c.map(num).join(' / ')+' ₽. '+(delta<.001?'Выбран самый дешёвый план.':'Дешевле '+['малый','средний','большой'][c.indexOf(min)]+' цех. Переплата за смену — '+num(delta*q)+' ₽.');
      });
  });
})();
