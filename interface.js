const filters = document.querySelector('.filters');

if (filters) {
  const buttons = [...filters.querySelectorAll('[data-filter]')];
  const products = [...document.querySelectorAll('[data-family]')];
  const status = document.querySelector('#catalog-status');

  filters.addEventListener('click', (event) => {
    const selected = event.target.closest('[data-filter]');
    if (!selected || selected.getAttribute('aria-pressed') === 'true') return;

    for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected));

    let count = 0;
    for (const product of products) {
      const matches = selected.dataset.filter === 'all' || product.dataset.family === selected.dataset.filter;
      product.toggleAttribute('data-enter', product.hidden && matches);
      product.hidden = !matches;
      if (matches) count++;
    }

    status.textContent = count === 1 ? '1 fragancia visible.' : `${count} fragancias visibles.`;
  });

  filters.hidden = false;
}

const login = document.querySelector('.login-form');

if (login) {
  const password = login.querySelector('#password');
  const toggle = login.querySelector('.password-toggle');
  const status = login.querySelector('.form-status');

  function showPassword(visible) {
    password.type = visible ? 'text' : 'password';
    const action = visible ? 'Ocultar' : 'Mostrar';
    toggle.textContent = action;
    toggle.setAttribute('aria-label', `${action} contraseña`);
  }

  toggle.addEventListener('click', () => showPassword(password.type === 'password'));
  login.addEventListener('input', () => { status.textContent = ''; });
  login.addEventListener('submit', (event) => {
    event.preventDefault();
    password.value = '';
    showPassword(false);
    status.textContent = 'Prueba completada. Estás en el acceso de demostración.';
  });
  toggle.hidden = false;
}
