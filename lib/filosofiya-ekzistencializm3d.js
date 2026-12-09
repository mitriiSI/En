(function () {
  'use strict';
  if (!window.HubWidgets || !window.HubScene3d) return;
  HubWidgets.register('exist-sisyphus', function (box) {
    var objects = {};
    HubScene3d(box, {
      title: 'Модель 1. Сизиф: подъём и возвращение',
      lead: 'Поверни модель, нажми на камень или склон. Кнопки показывают два момента мифа и их смысл в чтении Камю.',
      hint: 'Выбери камень, склон или одну из двух кнопок.',
      radius: 11, targetY: 1.8, autorotate: false,
      build: function (c) {
        var T = c.THREE;
        c.ground(5.5, '#46505d');
        var hill = c.mesh(new T.DodecahedronGeometry(2.8, 1), '#71838a', '<b>Склон.</b> В мифе Сизиф снова и снова поднимает камень. На схеме гора условная, не историческая реконструкция.');
        hill.position.set(0, 1.65, 0); hill.scale.set(1.2, 0.9, 0.95); hill.rotation.z = -0.15;
        var stone = c.mesh(new T.DodecahedronGeometry(0.7, 1), '#dfae65', '<b>Камень.</b> Он скатывается, когда подъём близок к завершению. У Камю повторение становится поводом спросить, как человек относится к своей участи.');
        stone.position.set(2.35, 1.05, 2.3); objects.stone = stone;
        var figure = new T.Group();
        var material = new T.MeshStandardMaterial({color:'#edcf9f', roughness:0.85});
        function part(geometry, x, y, z, rotation) {
          var mesh = new T.Mesh(geometry, material);
          mesh.position.set(x, y, z); mesh.rotation.z = rotation || 0;
          mesh.userData.info = '<b>Сизиф.</b> Камю обсуждает не только повторяющийся подъём, но и осознание своей участи во время возвращения.';
          figure.add(mesh);
        }
        part(new T.SphereGeometry(0.19, 18, 12), 0, 1.3, 0);
        part(new T.CylinderGeometry(0.15, 0.19, 0.65, 12), 0.08, 0.88, 0, -0.3);
        part(new T.CylinderGeometry(0.07, 0.07, 0.54, 10), 0.28, 1.05, 0.08, -0.9);
        part(new T.CylinderGeometry(0.075, 0.075, 0.57, 10), -0.05, 0.32, 0.08, -0.35);
        part(new T.CylinderGeometry(0.075, 0.075, 0.57, 10), 0.23, 0.32, -0.08, 0.28);
        figure.position.set(3.1, 0.1, 2.3); c.root.add(figure); objects.person = figure;
        c.label('вершина', [0, 4.8, 0], 0.45);
        objects.hill = hill;
      },
      chips: [
        {t:'Подъём', small:'повторение', on:function (c) { objects.stone.position.set(0.7, 3.65, 1.6); objects.person.position.set(1.35, 2.7, 1.6); c.say('<b>Подъём.</b> Сизиф толкает камень; тот снова скатится. Этот сюжет сам по себе ещё не говорит, что каждый повторяющийся труд бессмыслен.'); }},
        {t:'Возвращение', small:'осознание', on:function (c) { objects.stone.position.set(2.35, 1.05, 2.3); objects.person.position.set(3.1, 0.1, 2.3); c.say('<b>Возвращение.</b> Камю выделяет момент спуска: Сизиф осознаёт свою участь. Ясность и отношение к положению помогают понять образ бунта.'); }}
      ]
    });
  });
})();
