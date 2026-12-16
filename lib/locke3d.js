(function(){
'use strict';
if(!window.HubWidgets || !window.HubScene3d) return;
const blue='#75afe5', ivory='#ecddc6', gold='#edaa56', wood='#9c6443', green='#55857d';
function shape(c,g,p,color,info){
 const m=c.mesh(g,color,info);m.position.set(...p);return m;
}
function mount(id,title,lead,build,steps){
 HubWidgets.register(id,function(box){
 const start=()=>HubScene3d(box,{title,lead,height:340,radius:8,theta:.09,phi:1.04,targetY:1.1,autorotate:false,
 build(c){build(c);c.choose(0);},
 chips:steps.map((t,i)=>({t,on(c){c.choose(i);}})).concat([{t:'Исходный вид',on(c){c.setView(.09,1.04,8,1.1,0,0);c.choose(0);}}])
 });
 if(!window.IntersectionObserver){start();return;}
 const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();start();}},{rootMargin:'280px'});
 observer.observe(box);
 });
}
mount('locke-judge3d','1. Кто решит спор о возмещении?','Две чаши показывают оценки сторон. Оранжевые диски — условные единицы ущерба. Нажмите на чашу или смените порядок разрешения спора.',c=>{
 const T=c.THREE;
 c.ground(3.35);
 const rule='Общая мера. Заранее известное правило позволяет обосновать сумму возмещения независимо от положения сторон.';
 const judge='Судья не участвует в споре. Он проверяет доводы обеих сторон по общему правилу.';
 shape(c,new T.CylinderGeometry(.42,.7,.25,32),[0,.13,0],ivory,rule);
 shape(c,new T.CylinderGeometry(.12,.19,2.1,20),[0,1.29,0],ivory,judge);
 shape(c,new T.SphereGeometry(.24,24,16),[0,2.38,0],gold,judge);
 const bar=c.box3(4.05,.12,.14,ivory,[0,2.38,0],rule);
 const sides=[-1,1].map((s,i)=>{
 const info=i?'Вторая сторона признаёт утрату одной вещи. Признание части ущерба не решает спор о размере возмещения.':'Потерпевший требует пять единиц. Личная заинтересованность может завысить его оценку.';
 const g=new T.Group(); c.root.add(g);const add=m=>{g.add(m);return m;};
 add(shape(c,new T.CylinderGeometry(.77,.53,.2,32),[0,-1.62,0],blue,info));
 for(let k=0;k<3;k++)add(c.link([0,0,0],[.73*Math.sin(2.094*k),-1.54,.73*Math.cos(2.094*k)],ivory,.024,info));
 const discs=Array.from({length:5},(_,k)=>add(shape(c,new T.CylinderGeometry(.38,.38,.115,28),[0,-1.45+k*.124,0],gold,info)));
 const label=add(c.label(i?'Ответчик':'Заявитель',[0,.48,0],.49));
 return {g,discs,s,label};
 });
 const texts=['Заявитель требует пять единиц, ответчик признаёт одну. Оба заинтересованы в результате. Есть требование возместить вред, но стороны по-разному определяют его размер.','Стороны согласились считать только утраченные вещи. Одна из пяти уже возвращена. Сколько вещей действительно передавалось? Само правило не устанавливает факты.','Судья проверил расписку на три вещи и возврат одной. Обе чаши показывают решение о двух единицах. Это расчёт по доказательствам, не среднее между требованиями.','Две единицы присуждены, но ещё не возвращены. Исполнение решения требует отдельного полномочия. Синие чаши показывают согласованную меру, а не факт выплаты.'];
 c.choose=i=>{
 const a=[.185,.14,0,0][i];bar.rotation.z=a;
 sides.forEach(({g,discs,s},j)=>{g.position.set(s*1.94*Math.cos(a),2.38+s*1.94*Math.sin(a),0);
 discs.forEach((m,k)=>{m.visible=k<[[5,1],[4,1],[2,2],[2,2]][i][j];m.material.color.set(i===3?blue:gold);m.userData.info=i>1?'Две невозвращённые вещи установлены по расписке. Решение и его исполнение — разные этапы.':'Спорная оценка. Подсчитайте диски на обеих чашах.';});});
 c.say(texts[i]);
 };
},['Своя оценка','Общее правило','Разбор судьёй','Исполнение']);
mount('locke-fruit3d','2. Когда яблоко становится моим?','Плоды на дереве доступны всем. Переключите действия сборщика. Синим отмечена корзина, тёмным — испорченные плоды.',c=>{
 const T=c.THREE;c.ground(3.4);
 const tree='В примере Локка дерево растёт на общей земле. Сбор плода сам по себе не даёт титула на весь сад.';
 const basket='Корзина обозначает собранные плоды. Труд отделяет их от общего запаса.';
 shape(c,new T.CylinderGeometry(.14,.28,2.1,12),[-1.42,1.05,0],wood,tree);
 for(const x of [-2.2,-1.42,-.64]){
 c.link([-1.42,.9,0],[x,1.99,0],wood,.1,tree);
 shape(c,new T.DodecahedronGeometry(.94,1),[x,x===-1.42?2.45:1.93,0],green,tree);}
 shape(c,new T.CylinderGeometry(.91,.67,.62,28),[1.53,.32,.5],blue,basket);
 const ring=shape(c,new T.TorusGeometry(.91,.066,8,36),[1.53,.64,.5],ivory,basket);ring.rotation.x=Math.PI/2;
 c.label('Общее',[-1.43,3.7,0],.49);c.label('Собрано',[1.55,1.89,.5],.49);
 const fruits=Array.from({length:8},(_,k)=>shape(c,new T.SphereGeometry(.205,20,16),[0,0,0],gold,tree));
 const desc=['Пока плоды висят, у сборщика нет особого права на конкретное яблоко. Исходное условие — общий ресурс.','Собраны три плода для еды. По § 28 труд по сбору уже отделил яблоки от общего запаса. Другим осталось достаточно столь же хороших плодов по условию примера.','Собраны все восемь плодов, пять испортились. В § 31 Локк ставит предел присвоению через полезное употребление. Затраченный труд не оправдывает порчу.','Пять лишних яблок вовремя обменяли на орехи. Корзина хранит три яблока и орехи. Порчи удалось избежать. Достаточность остатка для других — отдельный вопрос (§ 46).'];
 c.choose=i=>{const n=[0,3,8,8][i];fruits.forEach((m,k)=>{
 const picked=k<n,excess=k>=3&&picked;
 if(picked)m.position.set(1.53+(k%3-1)*.43,.81+Math.floor(k/3)*.29,.94-.35*Math.floor(k/3));
 else m.position.set(-2.51+.7*(k%4),1.82+Math.floor(k/4)*.64,.86);
 m.scale.setScalar(excess&&i===3?.62:1);
 m.material.color.set(excess?(i===2?'#553c38':ivory):gold);
 m.userData.info=excess?(i===2?'Плод пропал впустую. Ограничение касается допустимого объёма присвоения.':'Орехи хранятся дольше. Обмен предполагает согласие другого участника.'):picked?basket:tree;
 });c.say(desc[i]);};
},['До сбора','Собрать три','Дать пропасть','Обменять']);
})();
