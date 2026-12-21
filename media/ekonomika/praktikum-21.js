(function () {
  'use strict';
  const main = document.querySelector('main');
  const focus = document.getElementById(location.hash.slice(1));
  const mount = section => {
    HubWidgets.mountAll(section);
    if (section === focus) section.scrollIntoView();
  };
  if (!('IntersectionObserver' in window)) {
    mount(main);
  } else {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        mount(entry.target);
      });
    }, {rootMargin:'250px'});
    main.querySelectorAll('section').forEach(section => {
      section.style.minHeight = '580px';
      if (section === focus) mount(section);
      else observer.observe(section);
    });
  }
})();
