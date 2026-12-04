(() => {
  const calendar = { 2: 'amor', 4: 'ninez', 9: 'independencia', 10: 'halloween', 11: 'muertos', 12: 'navidad' };
  const themes = {
    amor: ['Día del Amor y la Amistad', 'Detalles que', 'endulzan.', 'Arma un detalle con chocolates, gomitas y los dulces favoritos de tu persona especial.'],
    ninez: ['Día del Niño', 'Una fiesta llena', 'de dulces.', 'Llena las bolsitas y la piñata con los sabores que hacen sonreír a los peques.'],
    halloween: ['Halloween', 'Dulce', 'o travesura.', 'Prepara la noche de disfraces con paletas, chocolates y gomitas para repartir.'],
    muertos: ['Día de Muertos', 'Dulces para', 'la ofrenda.', 'Elige dulces tradicionales para tu altar y comparte los sabores que te traen buenos recuerdos.'],
    navidad: ['Navidad en Memo’s', 'Una Navidad', 'más dulce.', 'Arma tus aguinaldos, llena la piñata de la posada o comparte un regalo de dulces y chocolates.'],
    independencia: ['Independencia de México', '¡Viva México!', 'Celebremos.', 'Viste tu mesa de fiesta con dulces y colores patrios.'],
  };
  const root = document.documentElement;
  const month = new Intl.DateTimeFormat('es-MX', { month: 'numeric', timeZone: 'America/Mexico_City' });
  const copy = ['season-label', 'season-title', 'season-accent', 'season-intro'].map((id) => document.getElementById(id));
  const defaultCopy = copy.map((node) => node.textContent);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const defaultThemeColor = themeColor.content;
  const effectsLayer = document.getElementById('season-effects');
  const effectsButton = document.getElementById('season-effects-button');
  const effects = {
    navidad: { name: 'snow', create: createChristmasEffects },
    halloween: { name: 'bats', create: createBats },
    independencia: { name: 'fireworks', create: createFireworks },
  };
  const pausedEffects = new Set();

  function createChristmasEffects() {
    const decorations = document.createDocumentFragment();
    for (let index = 0; index < 38; index++) {
      const flake = document.createElement('i');
      flake.style.setProperty('--flake-x', `${(index * 37 + 5) % 99}%`);
      flake.style.setProperty('--flake-size', `${3 + (index % 5)}px`);
      flake.style.setProperty('--flake-time', `${8 + (index % 8)}s`);
      flake.style.setProperty('--flake-delay', `${-(index * 1.43)}s`);
      decorations.append(flake);
    }
    const sleigh = document.createElement('span');
    sleigh.className = 'season-sleigh';
    decorations.append(sleigh);
    return decorations;
  }

  function createBats() {
    const bats = document.createDocumentFragment();
    [12, 28, 46, 67, 83].forEach((height, index) => {
      const bat = document.createElement('i');
      bat.style.setProperty('--bat-y', `${height}%`);
      bat.style.setProperty('--bat-size', `${32 + (index % 3) * 8}px`);
      bat.style.setProperty('--bat-time', `${22 + index * 5}s`);
      bat.style.setProperty('--bat-delay', `${-4 - index * 4}s`);
      bats.append(bat);
    });
    return bats;
  }

  function createFireworks() {
    const fireworks = document.createDocumentFragment();
    const colors = ['#23ac68', '#fffdf4', '#eb4657'];
    const positions = [[76, 24], [23, 34], [81, 67], [29, 73], [53, 39]];

    positions.forEach(([x, y], index) => {
      const burst = document.createElement('span');
      burst.className = 'season-firework';
      burst.style.setProperty('--burst-x', `${x}%`);
      burst.style.setProperty('--burst-y', `${y}%`);
      burst.style.setProperty('--burst-delay', `${index * 2.4}s`);
      for (let spark = 0; spark < 24; spark++) {
        const particle = document.createElement('i');
        particle.style.setProperty('--spark-angle', `${spark * 15}deg`);
        particle.style.setProperty('--spark-distance', spark % 2 ? '.7' : '1');
        particle.style.color = colors[(spark + index) % colors.length];
        burst.append(particle);
      }
      fireworks.append(burst);
    });
    return fireworks;
  }

  function updateEffectButton(effect) {
    const paused = pausedEffects.has(effect.name);
    effectsLayer.classList.toggle('is-paused', paused);
    effectsButton.textContent = paused ? 'Reanudar efectos' : 'Pausar efectos';
  }

  function updateTheme() {
    const theme = calendar[month.format(new Date())] ?? '';
    if ((root.dataset.season || '') === theme) return;

    if (theme) root.dataset.season = theme;
    else delete root.dataset.season;
    const nextCopy = themes[theme] || defaultCopy;
    copy.forEach((node, index) => { node.textContent = nextCopy[index]; });
    themeColor.content = theme ? getComputedStyle(root).getPropertyValue('--paper').trim() : defaultThemeColor;

    const effect = effects[theme];
    effectsLayer.hidden = !effect;
    effectsButton.hidden = !effect;
    if (effect) {
      effectsLayer.dataset.effect = effect.name;
      effectsLayer.replaceChildren(effect.create());
      updateEffectButton(effect);
    } else {
      delete effectsLayer.dataset.effect;
      effectsLayer.replaceChildren();
    }
  }

  effectsButton.addEventListener('click', () => {
    const effect = effects[root.dataset.season];
    if (pausedEffects.has(effect.name)) pausedEffects.delete(effect.name);
    else pausedEffects.add(effect.name);
    updateEffectButton(effect);
  });

  updateTheme();
  window.setInterval(updateTheme, 60_000);
  window.addEventListener('pageshow', updateTheme);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateTheme();
  });
})();

