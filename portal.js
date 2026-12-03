const icons = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  orders: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zM9 11h6m-6 4h6"/>',
  inventory: '<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4m-9 4v10M7.5 5l9 4"/>',
  sales: '<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  customers: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2"/>',
  store: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
  bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zm5 3h4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

const orders = [
  ['CA-1042', 'Mariana Torres', '28 nov 2026', '$1,290', 'Por preparar'],
  ['CA-1041', 'Diego Méndez', '27 nov 2026', '$2,280', 'En tránsito'],
  ['CA-1040', 'Lucía Herrera', '26 nov 2026', '$1,190', 'Entregado'],
  ['CA-1039', 'Andrea Ruiz', '24 nov 2026', '$1,090', 'Entregado'],
  ['CA-1038', 'Sofía Vargas', '22 nov 2026', '$2,480', 'Entregado']
];

const modules = [
  {
    id: 'pedidos', name: 'Pedidos', icon: 'orders', color: 'blue',
    description: 'Consulta el estado de los pedidos.',
    columns: ['Pedido', 'Cliente', 'Fecha', 'Total (MXN)', 'Estado'],
    rows: orders, statusColumn: 4, filter: 'Pedido, cliente o estado'
  },
  {
    id: 'inventario', name: 'Inventario', icon: 'inventory', color: '',
    description: 'Revisa las existencias de la colección.',
    columns: ['Producto', 'Familia', 'Presentación', 'Unidades', 'Estado'],
    rows: [
      ['Ámbar Nocturno', 'Amaderada', '50 ml', '42', 'Disponible'],
      ['Rosa de Humo', 'Floral', '50 ml', '6', 'Stock bajo'],
      ['Jardín Cítrico', 'Cítrica', '50 ml', '31', 'Disponible']
    ],
    statusColumn: 4, filter: 'Producto, familia o estado'
  },
  {
    id: 'ventas', name: 'Ventas', icon: 'sales', color: 'gold',
    description: 'Consulta los importes y pedidos por periodo.',
    columns: ['Periodo', 'Pedidos', 'Importe (MXN)'],
    rows: [
      ['Noviembre 2026', '24', '$28,460'],
      ['Octubre 2026', '21', '$25,410'],
      ['Septiembre 2026', '19', '$22,360']
    ],
    filter: 'Periodo o importe'
  },
  {
    id: 'clientes', name: 'Clientes', icon: 'customers', color: 'purple',
    description: 'Explora el directorio y la actividad de compra.',
    columns: ['Cliente', 'Ubicación', 'Último pedido'],
    rows: [
      ['Mariana Torres', 'Ciudad de México', 'CA-1042'],
      ['Diego Méndez', 'Guadalajara', 'CA-1041'],
      ['Lucía Herrera', 'Monterrey', 'CA-1040'],
      ['Andrea Ruiz', 'Puebla', 'CA-1039'],
      ['Sofía Vargas', 'Mérida', 'CA-1038']
    ],
    filter: 'Cliente, ubicación o pedido'
  }
];

const metrics = [
  { label: 'Ventas del mes', value: '$28,460', note: '+12% frente a octubre', icon: 'sales', color: '', positive: true },
  { label: 'Pedidos', value: '24', note: '+3 frente a octubre', icon: 'orders', color: 'blue', positive: true },
  { label: 'Por preparar', value: '1', note: 'Pedido CA-1042', icon: 'clock', color: 'gold' },
  { label: 'Stock bajo', value: '1', note: 'Rosa de Humo', icon: 'inventory', color: 'purple' }
];
const statusStyles = { 'Por preparar': 'pending', 'Stock bajo': 'pending', 'En tránsito': 'transit' };
const navigation = document.querySelector('#navigation');
const home = document.querySelector('#home');
const moduleView = document.querySelector('#module');
const locationLabel = document.querySelector('#location');
const searchDialog = document.querySelector('#search-dialog');
const notificationsDialog = document.querySelector('#notifications-dialog');
const appSearch = document.querySelector('#app-search');
const searchResults = document.querySelector('#search-results');

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}

function renderTable(target, definition, rows) {
  if (!rows.length) {
    target.innerHTML = '<p class="empty">No se encontraron resultados.</p>';
    return;
  }

  const headers = definition.columns.map(column => `<th scope="col">${column}</th>`).join('');
  const body = rows.map(([first, ...cells]) => {
    const details = cells.map((value, index) => {
      if (index + 1 === definition.statusColumn) {
        return `<td><span class="status ${statusStyles[value] || ''}">${value}</span></td>`;
      }
      return `<td>${value}</td>`;
    }).join('');
    return `<tr><th scope="row">${first}</th>${details}</tr>`;
  }).join('');

  target.innerHTML = `<div class="table-scroll" tabindex="0" role="region" aria-label="${definition.name}"><table>
    <caption class="sr-only">${definition.name}</caption>
    <thead><tr>${headers}</tr></thead><tbody>${body}</tbody>
  </table></div>`;
}

function renderRoute() {
  const route = window.location.hash.slice(1);
  const selected = modules.find(item => item.id === route);
  const page = selected?.name || 'Vista general';
  const activeRoute = selected?.id || 'inicio';
  home.hidden = Boolean(selected);
  moduleView.hidden = !selected;
  locationLabel.textContent = page;
  document.title = `${page} · Casa Ámbar`;

  navigation.querySelectorAll('a').forEach(link => {
    if (link.hash === `#${activeRoute}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  if (!selected) return;

  moduleView.innerHTML = `
    <a href="#inicio" class="back-link">Volver a vista general</a>
    <div class="module-intro"><h1>${selected.name}</h1><p>${selected.description}</p></div>
    <section class="panel" aria-label="${selected.name}">
      <div class="panel-heading module-filter">
        <label for="module-search">Filtrar ${selected.name.toLowerCase()}</label>
        <input type="search" id="module-search" placeholder="${selected.filter}">
      </div>
      <p class="sr-only" id="module-status" role="status"></p>
      <div id="module-table"></div>
    </section>`;

  const table = moduleView.querySelector('#module-table');
  const status = moduleView.querySelector('#module-status');
  const filter = moduleView.querySelector('#module-search');
  renderTable(table, selected, selected.rows);
  filter.addEventListener('input', () => {
    const query = normalize(filter.value);
    const matches = selected.rows.filter(row => row.some(value => normalize(value).includes(query)));
    renderTable(table, selected, matches);
    status.textContent = matches.length === 1 ? '1 resultado' : `${matches.length} resultados`;
  });
}

function renderSearch() {
  const query = normalize(appSearch.value);
  const matches = modules.filter(item => normalize(`${item.name} ${item.description}`).includes(query));
  searchResults.innerHTML = matches.length
    ? matches.map(item => `<a href="#${item.id}"><span data-icon>${icon(item.icon)}</span>${item.name}</a>`).join('')
    : '<p class="empty" role="status">No se encontraron aplicaciones.</p>';
}

document.querySelectorAll('[data-icon]').forEach(element => {
  element.innerHTML = icon(element.dataset.icon);
});

navigation.innerHTML = [{ id: 'inicio', name: 'Vista general', icon: 'home' }, ...modules]
  .map(item => `<a href="#${item.id}"><span data-icon>${icon(item.icon)}</span>${item.name}</a>`).join('');

document.querySelector('#metrics').innerHTML = metrics.map(item => `
  <article class="metric">
    <div class="metric-head"><span>${item.label}</span><span class="icon-box ${item.color}" data-icon>${icon(item.icon)}</span></div>
    <strong>${item.value}</strong><p${item.positive ? ' class="positive"' : ''}>${item.note}</p>
  </article>`).join('');

document.querySelector('#applications').innerHTML = modules.map(item => `
  <a href="#${item.id}" class="app-card">
    <span class="icon-box ${item.color}" data-icon>${icon(item.icon)}</span>
    <div><strong>${item.name}</strong><p>${item.description}</p></div>
  </a>`).join('');

renderTable(document.querySelector('#recent-orders'), modules[0], orders.slice(0, 3));
renderRoute();
const main = document.querySelector('main');
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
window.addEventListener('hashchange', () => {
  renderRoute();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

function openSearch() {
  appSearch.value = '';
  renderSearch();
  searchDialog.showModal();
}

appSearch.addEventListener('input', renderSearch);
document.querySelector('#open-search').addEventListener('click', openSearch);
document.querySelector('#open-notifications').addEventListener('click', () => notificationsDialog.showModal());
document.addEventListener('keydown', event => {
  const typing = event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]');
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !typing && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    openSearch();
  }
});
[searchDialog, notificationsDialog].forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')) dialog.close();
  });
});
