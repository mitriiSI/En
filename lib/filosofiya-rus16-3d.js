(function(){
'use strict';
if(!window.HubWidgets||!window.HubScene3d)return;
function toggle(m,on){m.visible=on;if(on)delete m.raycast;else m.raycast=function(){}}
const gold='#ffb453',blue='#6ccaff',slate='#526e78',cream='#eee6d4';
function lazy(id,make){
 HubWidgets.add(id,function(box){
  const show=()=>HubScene3d(box,make());
  if(!window.IntersectionObserver)return show();
  box.style.minHeight='355px';
  const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();show()}},{rootMargin:'280px'});
  io.observe(box);
 });
}
function road(c,a,b,color,msg,r=.046){return c.link(a,b,color,r,msg)}
function flag(c,x,z,col,title,msg){
 c.link([x,.11,z],[x,1.05,z],cream,.027,msg);
 const f=c.box3(.45,.29,.05,col,[x+.22,.89,z],msg);
 c.label(title,[x,1.43,z],.41);return f;
}
lazy('rm16-river',()=>{
 let crossing,route,far,near,bridge;
 function show(c,on){
  bridge.forEach(x=>toggle(x,on));toggle(near,on);route.forEach(x=>toggle(x,!on));
  c.pick(on?near:far);
  c.say(on?'Путь сократился до <b>200 м</b>. Новый мост убрал два участка по 300 м. Сами дома не перемещались.':'До моста 300 м, поперёк реки 200 м и по другому берегу 300 м. Итого <b>800 м</b>. Расстояние между входами по прямой — 200 м.');
 }
 return {title:'Модель 1. Два берега и один мост',lead:'Условный план. Золотая линия — доступная дорога. До дальнего моста 300 м вдоль каждого берега. Ширина реки 200 м. Предскажи длину пути после постройки второго моста.',height:320,radius:7.7,targetY:.32,theta:.03,phi:.67,autorotate:false,hint:'Нажми на мост или на дом. Переключи переправу и сравни длины маршрутов.',
 build(c){
 const T=c.THREE;
 c.box3(5.5,.16,2, '#347da6',[0,-.17,0],'Река разделяет дома. Видимость другого берега не говорит, где его можно достичь.');
 const msg='Дома стоят друг напротив друга. Положение входов фиксировано, меняется только дорога.';
 for(const i of [-1,1]){
 c.box3(5.5,.26,1.33,slate,[0,-.115,i*1.665],msg);
 c.box3(.68,.56,.64,cream,[-1.5,.3,i*1.43],msg);
 const roof=c.mesh(new T.ConeGeometry(.61,.39,4),i===1?gold:blue,msg);roof.rotation.y=Math.PI/4;roof.position.set(-1.5,.765,i*1.43);
 c.box3(.21,.36,.04,'#324355',[-1.5,.2,i*1.43+.335],msg);
 c.label(i===1?'Дом А':'Дом Б',[-1.5,1.27,i*1.43],.38);
 for(let j=0;j<4;j++){const h=.5+.09*(j%3);const pine=c.mesh(new T.ConeGeometry(.2,h,8),'#95b9a4','Деревья показывают направление берега. По дороге вдоль него до моста 300 м.');pine.position.set(-.42+j*.56,h/2,i*1.94)}
 }
 function span(x){const m='Переправа соединяет два берега поперёк русла. Длина пролёта 200 м в обоих вариантах.';
 const g=[c.box3(.44,.12,2.1,cream,[x,.07,0],m)];
 for(const i of [-1,1]){g.push(c.box3(.035,.13,2.1,slate,[x+.21*i,.17,0],m));g.push(c.box3(.33,.25,.13,slate,[x,-.06,i*.74],m))}return g}
 span(1.5);bridge=span(-1.5);bridge.forEach(x=>toggle(x,false));
 const detour='Обход по двум берегам даёт 600 м. Переправа добавляет ещё 200 м.';
 const a=[-1.5,.19,-1],b=[1.5,.19,-1],d=[1.5,.19,1],e=[-1.5,.19,1];
 far=road(c,b,d,gold,detour);route=[road(c,a,b,gold,detour),far,road(c,d,e,gold,detour)];
 near=road(c,a,e,gold,'При прямой переправе вся дорога совпадает с шириной реки.');toggle(near,false);
 c.label('200 м',[1.53,.61,0],.38);
 },onPick(obj,c){if(!obj.visible)c.say('Выбери видимую переправу или дом на берегу.')},
 chips:[{t:'Через дальний мост',on:c=>show(c,false)},{t:'Построить мост',on:c=>show(c,true)},{t:'Вид сверху',on:c=>{c.setView(0,.16,7.8,.22);c.say('В плане видно, какие участки идут вдоль берега, а какие пересекают реку.')}},{t:'Сначала',on:c=>{show(c,false);c.setView(.03,.67,7.7,.32)}}]};
});
HubWidgets.add('rm16-reading',box=>{
 box.className='wg';
 box.innerHTML='<div class="wg-h"><span class="wg-badge">Разбор</span><b>2. Почему Обломов остаётся дома?</b></div><p class="wg-lead">Выбери трактовку. Какая деталь поддерживает её и чего она не объясняет?</p><div class="wg-chips"></div><div class="wg-out" aria-live="polite">Волков уходит по делам. Обломов переворачивается на спину.</div>';
 const opts=[['Привычка к покою','Герой радуется возможности остаться лежать. Это поддерживает версию о привязанности к покою, но оставляет без ответа вопрос, почему он жалеет занятого Волкова.'],['Протест против суеты','Герой спрашивает, что остаётся от человека, разрывающегося между визитами. Это направленная критика. Из неё ещё не следует, что весь день на диване оправдан.'],['Сопоставить доводы','Можно осмысленно отвергать суету и одновременно избегать усилия. Чтобы различить мотивы, спроси, что герой сделает, если ему предложить дело, которое он сам считает нужным.']];
 opts.forEach(([label,txt])=>{let b=document.createElement('button');b.className='wg-chip';b.textContent=label;b.setAttribute('aria-pressed','false');b.onclick=()=>{box.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b))});box.querySelector('.wg-out').textContent=txt};box.querySelector('.wg-chips').appendChild(b)});
});
lazy('rm16-paths',()=>{
 let common,split;
 function state(c,two){
 common.forEach(m=>toggle(m,!two));split.forEach(m=>toggle(m,two));
 c.say(two?'У путников <b>разные цели</b>. Синий идёт к перевалу, золотой к озеру. Положение на одной тропе не измеряет успех на другой. Это аналогия к возражению Данилевского.':'На общей тропе золотой путник ближе к перевалу. Сравнение имеет смысл, пока у обоих одна цель и один маршрут.');
 }
 return{title:'Модель 3. Кто ушёл дальше?',lead:'Учебная аналогия. Цвета различают двух путников. Сначала оба идут к перевалу. Измени цель золотого путника и проверь, осталось ли прежнее сравнение осмысленным.',height:310,radius:8.1,targetY:.84,theta:.06,phi:1.04,autorotate:false,hint:'Нажми на путника или флаг. Модель сравнивает условия задачи, без ранжирования реальных культур.',
 build(c){const T=c.THREE;common=[];split=[];
 c.ground(2.94,slate);
 const pass='Общая вершина задаёт единую мерку. Её выбор и нужно обосновать при сравнении разных обществ.';
 const lake='У озера другая цель. Сравнивать длины путей ещё можно, но отставание от чужой цели теряет смысл.';
 for(const [x,z,r,h] of [[-1.15,-1.16,1.24,1.79],[-1.96,-.54,.8,1.14],[-.35,-1.85,.89,1.36]]){
  const hill=c.mesh(new T.ConeGeometry(r,h,8),'#91aab6',pass,{flatShading:true});hill.position.set(x,h/2,z);
 }
 const pond=c.mesh(new T.CylinderGeometry(.76,.76,.06,36),'#2d8ab4',lake);pond.position.set(1.65,.04,-1.08);pond.scale.z=.75;
 const pts=[[0,.1,2.25],[-.64,.12,1.55],[-1.12,.18,.55],[-1.17,.71,-.25],[-1.15,1.84,-1.16]];
 for(let i=1;i<pts.length;i++)road(c,pts[i-1],pts[i],blue,pass,.056);
 const q=[pts[0],[1,.1,1.48],[1.67,.1,.76],[1.67,.1,-.46]];
 for(let i=1;i<q.length;i++)split.push(road(c,q[i-1],q[i],gold,lake,.056));
 flag(c,-1.14,-1.13,cream,'Перевал',pass).position.y+=1.67;
 const pole=c.link([-1.14,1.79,-1.13],[-1.14,2.72,-1.13],cream,.028,pass);
 const label=c.root.children.filter(x=>x.isSprite).pop();label.position.set(-1.14,2.99,-1.13);
 let start=c.root.children.length;flag(c,1.7,-1,gold,'Озеро',lake);split.push(...c.root.children.slice(start));
 function walker(p,color,msg,group){let [x,y,z]=p;
 let body=c.mesh(new T.CylinderGeometry(.092,.16,.34,12),color,msg);body.position.set(x,y+.19,z);
 let head=c.mesh(new T.SphereGeometry(.119,16,12),cream,msg);head.position.set(x,y+.49,z);if(group)group.push(body,head)}
 walker(pts[1],blue,'Синий путник направляется к перевалу в обоих случаях.');
 walker(pts[3],gold,'Золотой путник уже на подъёме. На общей тропе ему осталось меньше.',common);
 walker(q[2],gold,'Этот путник идёт к озеру. До перевала ему далеко, но он и не собирается туда.',split);
 split.forEach(x=>toggle(x,false));
 },chips:[{t:'Одна цель',on:c=>state(c,false)},{t:'Разные цели',on:c=>state(c,true)},{t:'Вернуть вид',on:c=>{c.setView(.06,1.04,8.1,.84);state(c,false)}}]};
});
})();
