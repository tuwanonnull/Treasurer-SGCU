(() => {
  function updateNavigation() {
    const filename=location.pathname.split('/').pop();
    for(const link of document.querySelectorAll('.ds-test-nav a')) {
      const target=new URL(link.href);
      const matches=target.pathname.split('/').pop()===filename;
      if(matches) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    }
    const nav=document.querySelector('.ds-test-nav');
    const active=nav?.querySelector('[aria-current="page"]');
    if(active && nav.scrollWidth>nav.clientWidth) {
      nav.scrollLeft += active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.offsetWidth)/2;
    }
  }
  window.addEventListener('hashchange',updateNavigation);
  document.addEventListener('design-system-view-change',updateNavigation);
  updateNavigation();
})();
