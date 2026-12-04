(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const sections = document.querySelectorAll('[data-reveal]');
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.remove('reveal-pending');
      observer.unobserve(target);
    }
  });

  for (const section of sections) {
    if (!section.hidden && section.getBoundingClientRect().top < document.documentElement.clientHeight) continue;
    observer.observe(section);
    section.classList.add('reveal-pending');
  }

  reducedMotion.addEventListener('change', (event) => {
    if (!event.matches) return;
    observer.disconnect();
    for (const section of sections) section.classList.remove('reveal-pending');
  });
})();
