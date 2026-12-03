(() => {
  const byId = (id) => document.getElementById(id);
  const pageSize = 24;
  const storageKey = 'dulce-antojo-carrito';
  const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const number = new Intl.NumberFormat('es-MX');
  const money = (cents) => currency.format(cents / 100);
  const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/[\p{M}'’]/gu, '');
  const virgoPhotos = 'https://sdvirgo.com/img/productos/';
  const categoryPhotos = new Map([
    ['Botanas', `${virgoPhotos}1341.jpg`],
    ['Caramelos', `${virgoPhotos}1996.jpg`],
    ['Chocolates', 'assets/chocolates.jpg'],
    ['Dulces típicos', 'assets/dulces-mexicanos.jpg'],
    ['Galletas', `${virgoPhotos}7817.jpg`],
    ['Goma de mascar', `${virgoPhotos}155.jpg`],
    ['Grenetina', `${virgoPhotos}2942.jpg`],
    ['Malvaviscos', `${virgoPhotos}509.jpg`],
    ['Otros', `${virgoPhotos}7701.jpg`],
    ['Paletas', `${virgoPhotos}1964.jpg`],
    ['Pulpa', `${virgoPhotos}1164.jpg`],
  ]);

  const filters = byId('shop-filters');
  const categoryShortcuts = byId('category-shortcuts');
  const search = byId('product-search');
  const category = byId('product-category');
  const sort = byId('product-sort');
  const status = byId('shop-status');
  const grid = byId('product-grid');
  const pagination = byId('shop-pages');
  const previous = byId('prev-page');
  const next = byId('next-page');
  const cart = byId('cart');
  const cartItems = byId('cart-items');
  const openCart = byId('open-cart');
  const pickupForm = byId('pickup-form');
  const productDialog = byId('product-dialog');
  const detailAdd = byId('detail-add');

  let products = [];
  let productsById = new Map();
  let quantities = new Map();
  let page = 1;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function imageFor(product) {
    const frame = element('div', 'product-photo');
    const missing = element('span', 'photo-placeholder', 'Sin foto');
    missing.hidden = Boolean(product.image);
    frame.append(missing);
    if (product.image) {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.addEventListener('error', () => {
        image.remove();
        missing.hidden = false;
      }, { once: true });
      image.src = product.image;
      frame.append(image);
    }
    return frame;
  }

  function labelAddButton(button, product, label = 'Agregar') {
    const quantity = quantities.get(product.id) || 0;
    button.textContent = quantity ? `${label} (${quantity})` : label;
    const count = quantity ? `, ${quantity} en el carrito` : '';
    button.setAttribute('aria-label', `${label}: ${product.name}${count}`);
  }

  function productCard(product) {
    const card = element('li', 'product-card');
    const info = element('div', 'product-info');
    const detail = element('div', 'product-detail');
    detail.append(element('p', 'product-category', product.category));
    const name = element('h3', 'product-name');
    const open = element('button', 'product-open', product.name);
    open.type = 'button';
    open.dataset.detail = product.id;
    open.setAttribute('aria-haspopup', 'dialog');
    open.setAttribute('aria-controls', 'product-dialog');
    name.append(open);
    detail.append(name);

    const purchase = element('div', 'product-purchase');
    const price = element('p', 'product-price');
    price.append(element('strong', '', money(product.cents)));
    if (product.unit) price.append(element('span', '', product.unit));
    const add = element('button', 'button button-small add-product');
    add.type = 'button';
    add.dataset.product = product.id;
    labelAddButton(add, product);
    purchase.append(price, add);
    info.append(detail, purchase);
    card.append(imageFor(product), info);
    return card;
  }

  function categoryShortcut(label) {
    const link = element('a', 'category');
    link.href = '#productos';
    link.dataset.category = label;
    const photo = categoryPhotos.get(label) || products.find((product) => product.category === label && product.image)?.image;
    if (photo) {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.src = photo;
      link.append(image);
    }
    link.append(element('span', '', label));
    return link;
  }

  function openProductDetail(id) {
    const product = productsById.get(id);
    byId('detail-photo').replaceChildren(imageFor(product));
    byId('detail-category').textContent = product.category;
    byId('detail-title').textContent = product.name;
    byId('detail-price').textContent = `${money(product.cents)} MXN`;
    setDetailValue('detail-presentation', 'detail-unit', product.unit);
    setDetailValue('detail-package', 'detail-package-content', product.packageContent > 0 ? number.format(product.packageContent) : '');
    setDetailValue('detail-carton', 'detail-carton-content', product.cartonContent > 0 ? number.format(product.cartonContent) : '');
    setDetailValue('detail-code', 'detail-sku', product.sku);
    byId('detail-cart-status').textContent = '';
    detailAdd.dataset.product = id;
    labelAddButton(detailAdd, product, 'Agregar al carrito');
    productDialog.showModal();
  }

  function setDetailValue(row, value, text) {
    byId(row).hidden = !text;
    byId(value).textContent = text || '';
  }

  function renderCatalog() {
    const query = normalize(search.value).trim();
    const words = query.split(/\s+/).filter(Boolean);
    const matches = products.filter((product) => (
      (!category.value || product.category === category.value) &&
      words.every((word) => product.searchText.includes(word))
    ));
    if (sort.value === 'price-asc') matches.sort((a, b) => a.cents - b.cents);
    else if (sort.value === 'price-desc') matches.sort((a, b) => b.cents - a.cents);
    else if (query) matches.sort((a, b) => Number(normalize(b.sku) === query) - Number(normalize(a.sku) === query));
    const pageCount = Math.ceil(matches.length / pageSize);
    const start = (page - 1) * pageSize;
    const end = Math.min(start + pageSize, matches.length);
    grid.replaceChildren(...matches.slice(start, end).map(productCard));
    status.textContent = matches.length
      ? `Mostrando ${number.format(start + 1)}–${number.format(end)} de ${number.format(matches.length)} productos`
      : 'No encontramos productos con esos filtros.';
    pagination.hidden = pageCount <= 1;
    byId('page-number').textContent = `Página ${page} de ${pageCount}`;
    previous.disabled = page === 1;
    next.disabled = page >= pageCount;
  }

  function readCart() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return new Map(Object.entries(saved).filter(([id, quantity]) => (
        productsById.has(id) && Number.isSafeInteger(quantity) && quantity > 0
      )));
    } catch {
      return new Map();
    }
  }

  function cartButton(label, name, change, id) {
    const button = element('button', 'quantity-button', label);
    button.type = 'button';
    button.setAttribute('aria-label', name);
    button.dataset.change = change;
    button.dataset.product = id;
    return button;
  }

  function cartRow([id, quantity]) {
    const product = productsById.get(id);
    const row = element('li', 'cart-row');
    const details = element('div', 'cart-detail');
    details.append(element('h3', '', product.name));
    const unit = product.unit ? ` por ${product.unit.toLowerCase()}` : '';
    details.append(element('p', '', `${money(product.cents)}${unit}`));

    const actions = element('div', 'cart-actions');
    const stepper = element('div', 'quantity-stepper');
    stepper.append(
      cartButton('−', `Quitar una unidad de ${product.name}`, '-1', id),
      element('span', '', String(quantity)),
      cartButton('+', `Agregar una unidad de ${product.name}`, '1', id),
    );
    actions.append(stepper, cartButton('Quitar', `Quitar ${product.name} del carrito`, 'remove', id));
    row.append(imageFor(product), details, actions, element('strong', 'cart-line-total', money(product.cents * quantity)));
    return row;
  }

  function subtotal() {
    let cents = 0;
    for (const [id, quantity] of quantities) cents += productsById.get(id).cents * quantity;
    return cents;
  }

  function renderCart() {
    const count = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
    byId('cart-count').textContent = count;
    openCart.setAttribute('aria-label', `Carrito, ${count} ${count === 1 ? 'producto' : 'productos'}`);
    for (const button of grid.querySelectorAll('button[data-product]')) {
      labelAddButton(button, productsById.get(button.dataset.product));
    }
    if (productDialog.open) {
      labelAddButton(detailAdd, productsById.get(detailAdd.dataset.product), 'Agregar al carrito');
    }
    if (!cart.open) return;
    cartItems.replaceChildren(...[...quantities].map(cartRow));
    byId('cart-empty').hidden = count > 0;
    byId('cart-summary').hidden = count === 0;
    byId('cart-total').textContent = `${money(subtotal())} MXN`;
  }

  function changeCart(id, change) {
    const product = productsById.get(id);
    if (!product) return;
    const quantity = change === 'remove' ? 0 : Math.max(0, (quantities.get(id) || 0) + Number(change));
    if (quantity === 0) quantities.delete(id);
    else quantities.set(id, quantity);
    try {
      localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(quantities)));
    } catch {
      // The cart still works during this visit if browser storage is unavailable.
    }
    renderCart();
    if (!cart.open) byId('cart-status').textContent = `${product.name}. ${quantity} en el carrito.`;
  }

  function whatsappOrderMessage(name, notes) {
    const lines = ['Hola, quiero hacer un pedido en Dulce Antojo.', '', 'Pedido para recolección', `Nombre: ${name}`, ''];
    for (const [id, quantity] of quantities) {
      const product = productsById.get(id);
      const unit = product.unit ? ` por ${product.unit.toLowerCase()}` : '';
      lines.push(`- ${product.name}`);
      lines.push(`  ${quantity} × ${money(product.cents)}${unit} = ${money(product.cents * quantity)} MXN`);
    }
    lines.push('', `*Total del pedido: ${money(subtotal())} MXN*`);
    if (notes) lines.push('', `Notas: ${notes}`);
    return lines.join('\n');
  }

  function resetPage() {
    page = 1;
    renderCatalog();
  }

  function changePage(direction) {
    page += direction;
    renderCatalog();
    byId('shop-title').focus();
  }

  openCart.addEventListener('click', () => {
    cart.showModal();
    renderCart();
  });
  cartItems.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-change]');
    if (!button) return;
    const { product, change } = button.dataset;
    const index = [...cartItems.children].indexOf(button.closest('li'));
    changeCart(product, change);
    const replacement = [...cartItems.querySelectorAll('button[data-change]')].find(({ dataset }) => (
      dataset.product === product && dataset.change === change
    ));
    const nextRow = cartItems.children[index] || cartItems.lastElementChild;
    (replacement || nextRow?.querySelector('button') || cart.querySelector('.cart-close')).focus();
  });
  pickupForm.addEventListener('submit', (event) => {
    if (!quantities.size) {
      event.preventDefault();
      return;
    }
    const name = byId('pickup-name').value.trim();
    const notes = byId('pickup-notes').value.trim();
    byId('whatsapp-message').value = whatsappOrderMessage(name, notes);
  });
  filters.addEventListener('submit', (event) => event.preventDefault());
  search.addEventListener('input', resetPage);
  category.addEventListener('change', resetPage);
  sort.addEventListener('change', resetPage);
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  grid.addEventListener('click', (event) => {
    const add = event.target.closest('button[data-product]');
    if (add) changeCart(add.dataset.product, '1');
    const detail = event.target.closest('button[data-detail]');
    if (detail) openProductDetail(detail.dataset.detail);
  });
  detailAdd.addEventListener('click', () => {
    const id = detailAdd.dataset.product;
    changeCart(id, '1');
    byId('detail-cart-status').textContent = `Cantidad en el carrito: ${quantities.get(id)}.`;
  });

  categoryShortcuts.addEventListener('click', (event) => {
    const link = event.target.closest('.category');
    if (!link || !products.length) return;
    search.value = link.dataset.search || '';
    category.value = link.dataset.category || '';
    resetPage();
  });
  window.addEventListener('storage', (event) => {
    if ((event.key === storageKey || event.key === null) && products.length) {
      quantities = readCart();
      renderCart();
    }
  });

  async function readCatalogData() {
    if (window.location.protocol === 'file:') {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './catalogo-local.js';
        script.addEventListener('load', resolve, { once: true });
        script.addEventListener('error', () => reject(new Error('No se pudo abrir catalogo-local.js')), { once: true });
        document.head.append(script);
      });
      return window.catalogoLocal;
    }

    const response = await fetch('./catalogo.txt');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return JSON.parse((await response.text()).replace(/^\uFEFF/, ''));
  }

  async function loadCatalog() {
    status.textContent = 'Cargando productos…';
    try {
      const data = await readCatalogData();
      products = data.filter((product) => product.available === true).map((product) => ({
        ...product,
        id: String(product.id),
        sku: String(product.sku ?? ''),
        cents: Math.round(product.price * 100),
        searchText: normalize(`${product.name} ${product.category} ${product.brand ?? ''} ${product.sku ?? ''}`),
      }));
      productsById = new Map(products.map((product) => [product.id, product]));
      const categories = [...new Set(products.map((product) => product.category))];
      categories.sort((a, b) => a.localeCompare(b, 'es-MX'));
      category.append(...categories.map((label) => new Option(label, label)));
      categoryShortcuts.append(...categories.map(categoryShortcut));
      quantities = readCart();
      filters.hidden = false;
      renderCart();
      renderCatalog();
    } catch (error) {
      status.textContent = 'No pudimos cargar el catálogo. Recarga la página para volver a intentarlo.';
      console.error('Error al cargar el catálogo', error);
    }
  }

  loadCatalog();
})();
