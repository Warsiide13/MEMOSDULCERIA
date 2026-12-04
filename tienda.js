(() => {
  const byId = (id) => document.getElementById(id);
  const pageSize = 24;
  const storageKey = 'dulce-antojo-carrito';
  const number = new Intl.NumberFormat('es-MX');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
  const recommendedSkus = ['1164', '562', '553', '1038'];
  const galleries = window.fotosProductos || {};
  const photoNames = new Map([
    // Pulparindo y Mazapán: galería de la tienda oficial de Dulces de la Rosa.
    ['562', 'pulparindo'],
    ['553', 'mazapan'],
    // Pelón Mini 18 pzas. y Ferrero T16: imágenes de sus fichas en Walmart México.
    ['1164', 'pelon-mini'],
    ['1038', 'ferrero-t16'],
  ]);
  const photoViews = [
    ['frente', 'Frente'],
    ['etiqueta', 'Etiqueta'],
    ['contenido', 'Contenido'],
  ];
  const occasionSkus = new Map([
    ['pinata', new Set(['6550', '1164', '562', '841', '2040', '62', '97', '119', '9477', '9347', '475', '1144'])],
    ['mesa', new Set(['1038', '553', '562', '1453', '1464', '3300', '3301', '3738', '4090', '10044', '5143', '1384'])],
  ]);

  const filters = byId('shop-filters');
  const categoryShortcuts = byId('category-shortcuts');
  const search = byId('product-search');
  const category = byId('product-category');
  const status = byId('shop-status');
  const grid = byId('product-grid');
  const recommendedGrid = byId('recommended-grid');
  const occasionFilters = byId('occasion-filters');
  const occasionButtons = occasionFilters.querySelectorAll('button');
  const pagination = byId('shop-pages');
  const previous = byId('prev-page');
  const next = byId('next-page');
  const cart = byId('cart');
  const cartItems = byId('cart-items');
  const cartCount = byId('cart-count');
  const openCart = byId('open-cart');
  const pickupForm = byId('pickup-form');
  const productDialog = byId('product-dialog');
  const detailAdd = byId('detail-add');
  const detailPhoto = byId('detail-photo');
  const detailGallery = byId('detail-gallery');
  const photoDialog = byId('photo-dialog');
  const photoViewport = byId('photo-viewport');
  const photoZoom = byId('photo-zoom');
  const zoomedPhoto = byId('zoomed-photo');

  let products = [];
  let productsById = new Map();
  let quantities = new Map();
  let page = 1;
  let occasion = '';
  let cartCountAnimation;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function imageFor(product, detailView = false, photo) {
    const frame = element('div', 'product-photo');
    if (Number(product.id) % 4 === 2) frame.classList.add('has-snow');
    const missing = element('span', 'photo-placeholder', 'Sin foto');
    const source = photo?.src || product.image;
    missing.hidden = Boolean(source);
    frame.append(missing);
    if (source) {
      const image = document.createElement('img');
      image.alt = detailView ? (photo ? `${product.name} · ${photo.label}` : product.name) : '';
      if (!detailView) image.loading = 'lazy';
      image.decoding = 'async';
      let fallback = detailView && photo && photo === product.photos[0] && product.image !== source ? product.image : null;
      image.addEventListener('error', () => {
        if (fallback) {
          image.src = fallback;
          fallback = null;
          return;
        }
        image.remove();
        missing.hidden = false;
      });
      if (detailView) {
        const openPhoto = element('button', 'detail-photo-trigger');
        openPhoto.append(element('span', '', 'Ampliar foto'));
        openPhoto.type = 'button';
        openPhoto.hidden = true;
        openPhoto.setAttribute('aria-haspopup', 'dialog');
        openPhoto.setAttribute('aria-controls', 'photo-dialog');
        openPhoto.addEventListener('click', () => openProductPhoto(product, image));
        image.addEventListener('load', () => {
          openPhoto.hidden = false;
        }, { once: true });
        frame.append(openPhoto);
      }
      image.src = source;
      frame.append(image);
    }
    const decoration = element('span', 'product-season-decoration');
    decoration.setAttribute('aria-hidden', 'true');
    frame.append(decoration);
    return frame;
  }

  function labelAddButton(button, product, label = 'Agregar') {
    const quantity = quantities.get(product.id) || 0;
    button.textContent = quantity ? `${label} (${quantity})` : label;
    const count = quantity ? `, ${quantity} en el carrito` : '';
    button.setAttribute('aria-label', `${label}: ${product.name}${count}`);
  }

  function formatGrams(value, approximate = false) {
    return value > 0 ? `${number.format(value)} g${approximate ? ' aprox.' : ''}` : '';
  }

  function productCard(product, showCarton = false) {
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
    const pieces = product.piecesPerPackage;
    const measurements = [
      pieces > 0 ? `${number.format(pieces)} ${pieces === 1 ? 'pieza' : 'piezas'}` : '',
      formatGrams(product.netWeightGrams, product.weightApproximate),
      product.netVolumeMl > 0 ? `${number.format(product.netVolumeMl)} ml` : '',
    ].filter(Boolean);
    if (measurements.length) detail.append(element('p', 'product-measurements', measurements.join(' · ')));

    const purchase = element('div', 'product-purchase');
    const unit = showCarton ? `${number.format(product.cartonContent)} paquetes por cartón` : product.unit;
    if (unit) purchase.append(element('p', 'product-unit', unit));
    const add = element('button', 'button button-small add-product');
    add.type = 'button';
    add.dataset.product = product.id;
    labelAddButton(add, product);
    purchase.append(add);
    info.append(detail, purchase);
    card.append(imageFor(product), info);
    return card;
  }

  function setupRecommendedCarousel() {
    const section = byId('recommended');
    const controls = byId('recommended-controls');
    const play = byId('recommended-play');
    const hover = window.matchMedia('(hover: hover)');
    const cards = [...recommendedGrid.children];
    let playing = !reducedMotion.matches;
    let timer;
    let transition;

    function move(direction) {
      const max = recommendedGrid.scrollWidth - recommendedGrid.clientWidth;
      const current = recommendedGrid.scrollLeft;
      const start = cards[0].offsetLeft;
      const positions = cards.map((card) => Math.min(card.offsetLeft - start, max));
      const next = direction > 0
        ? positions.find((position) => position > current + 2) ?? 0
        : positions.findLast((position) => position < current - 2) ?? max;
      recommendedGrid.scrollTo({ left: next, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      transition?.cancel();
      if (!reducedMotion.matches) {
        transition = recommendedGrid.animate([
          { opacity: 1 },
          { opacity: .65, offset: .22 },
          { opacity: 1 },
        ], { duration: 520, easing: 'ease-out' });
      }
    }

    function restartTimer() {
      window.clearInterval(timer);
      if (!playing || controls.hidden) return;
      timer = window.setInterval(() => {
        const { top, bottom } = recommendedGrid.getBoundingClientRect();
        if (document.hidden || top >= window.innerHeight || bottom <= 0 || productDialog.open || cart.open) return;
        if ((hover.matches && section.matches(':hover')) || recommendedGrid.contains(document.activeElement)) return;
        move(1);
      }, 4500);
    }

    function setPlaying(value) {
      playing = value;
      play.textContent = playing ? 'Pausar' : 'Reproducir';
      restartTimer();
    }

    function updateControls() {
      const hidden = recommendedGrid.scrollWidth - recommendedGrid.clientWidth < 2;
      if (hidden === controls.hidden) return;
      controls.hidden = hidden;
      restartTimer();
    }

    byId('recommended-prev').addEventListener('click', () => { move(-1); restartTimer(); });
    byId('recommended-next').addEventListener('click', () => { move(1); restartTimer(); });
    play.addEventListener('click', () => setPlaying(!playing));
    recommendedGrid.addEventListener('pointerdown', restartTimer);
    reducedMotion.addEventListener('change', (event) => {
      if (event.matches) transition?.cancel();
      setPlaying(!event.matches);
    });
    setPlaying(playing);
    updateControls();
    new ResizeObserver(updateControls).observe(recommendedGrid);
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
    renderDetailGallery(product);
    byId('detail-category').textContent = product.category;
    byId('detail-title').textContent = product.name;
    setDetailValue('detail-presentation', 'detail-unit', product.unit);
    const hasMeasurements = product.piecesPerPackage || product.netWeightGrams || product.gramsPerPiece || product.declaredWeightGrams || product.netVolumeMl;
    setDetailValue('detail-package', 'detail-package-content', !hasMeasurements && product.packageContent > 0 ? number.format(product.packageContent) : '');
    setDetailValue('detail-pieces', 'detail-piece-count', product.piecesPerPackage > 0 ? number.format(product.piecesPerPackage) : '');
    setDetailValue('detail-net-weight', 'detail-weight-grams', formatGrams(product.netWeightGrams, product.weightApproximate));
    setDetailValue('detail-piece-weight', 'detail-piece-grams', formatGrams(product.gramsPerPiece, product.weightApproximate));
    setDetailValue('detail-declared-weight', 'detail-declared-grams', formatGrams(product.declaredWeightGrams, product.weightApproximate));
    setDetailValue('detail-volume', 'detail-volume-ml', product.netVolumeMl > 0 ? `${number.format(product.netVolumeMl)} ml` : '');
    setDetailValue('detail-carton', 'detail-carton-content', product.cartonContent > 0 ? number.format(product.cartonContent) : '');
    setDetailValue('detail-code', 'detail-sku', product.sku);
    byId('detail-cart-status').textContent = '';
    detailAdd.dataset.product = id;
    labelAddButton(detailAdd, product, 'Agregar al carrito');
    productDialog.showModal();
  }

  function renderDetailGallery(product) {
    const photos = product.photos;
    detailPhoto.replaceChildren(imageFor(product, true, photos[0]));
    detailGallery.hidden = photos.length < 2;
    detailGallery.replaceChildren(...photos.map((photo, index) => {
      const button = element('button', 'detail-thumbnail');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(index === 0));
      button.setAttribute('aria-controls', 'detail-photo');
      const thumbnail = document.createElement('img');
      thumbnail.alt = '';
      thumbnail.decoding = 'async';
      thumbnail.addEventListener('error', () => { thumbnail.hidden = true; }, { once: true });
      thumbnail.src = photo.thumb || photo.src;
      button.append(thumbnail, element('span', '', photo.label));
      button.addEventListener('click', () => {
        const previous = detailGallery.querySelector('[aria-pressed="true"]');
        if (previous === button) return;
        previous.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        detailPhoto.replaceChildren(imageFor(product, true, photo));
      });
      return button;
    }));
  }

  function openProductPhoto(product, image) {
    byId('photo-title').textContent = product.name;
    zoomedPhoto.alt = image.alt;
    zoomedPhoto.src = image.currentSrc || image.src;
    setPhotoZoom(false);
    photoDialog.showModal();
  }

  function setPhotoZoom(zoomed) {
    photoViewport.classList.toggle('is-zoomed', zoomed);
    photoZoom.textContent = zoomed ? 'Alejar' : 'Acercar 2×';
    if (zoomed) {
      photoViewport.scrollLeft = (photoViewport.scrollWidth - photoViewport.clientWidth) / 2;
      photoViewport.scrollTop = (photoViewport.scrollHeight - photoViewport.clientHeight) / 2;
    }
  }

  function setDetailValue(row, value, text) {
    byId(row).hidden = !text;
    byId(value).textContent = text || '';
  }

  function renderCatalog() {
    const query = normalize(search.value).trim();
    const words = query.split(/\s+/).filter(Boolean);
    const selectedSkus = occasionSkus.get(occasion);
    const showCarton = occasion === 'caja';
    const matches = products.filter((product) => (
      (!category.value || product.category === category.value) &&
      (!selectedSkus || selectedSkus.has(product.sku)) &&
      (!showCarton || product.cartonContent > 1) &&
      words.every((word) => product.searchText.includes(word))
    ));
    if (query) matches.sort((a, b) => Number(normalize(b.sku) === query) - Number(normalize(a.sku) === query));
    const pageCount = Math.ceil(matches.length / pageSize);
    const start = (page - 1) * pageSize;
    const end = Math.min(start + pageSize, matches.length);
    grid.replaceChildren(...matches.slice(start, end).map((product) => productCard(product, showCarton)));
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
    if (product.unit) details.append(element('p', '', product.unit));

    const actions = element('div', 'cart-actions');
    const stepper = element('div', 'quantity-stepper');
    stepper.append(
      cartButton('−', `Quitar una unidad de ${product.name}`, '-1', id),
      element('span', '', String(quantity)),
      cartButton('+', `Agregar una unidad de ${product.name}`, '1', id),
    );
    actions.append(stepper, cartButton('Quitar', `Quitar ${product.name} del carrito`, 'remove', id));
    row.append(imageFor(product), details, actions);
    return row;
  }

  function renderCart() {
    const count = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
    if (cartCount.textContent !== String(count)) {
      cartCount.textContent = count;
      cartCountAnimation?.cancel();
      if (!reducedMotion.matches) {
        cartCountAnimation = cartCount.animate([
          { scale: 1 },
          { scale: 1.28, offset: .4 },
          { scale: 1 },
        ], { duration: 320, easing: 'ease-out' });
      }
    }
    openCart.setAttribute('aria-label', `Carrito, ${count} ${count === 1 ? 'producto' : 'productos'}`);
    for (const button of document.querySelectorAll('.product-grid button[data-product]')) {
      labelAddButton(button, productsById.get(button.dataset.product));
    }
    if (productDialog.open) {
      labelAddButton(detailAdd, productsById.get(detailAdd.dataset.product), 'Agregar al carrito');
    }
    if (!cart.open) return;
    cartItems.replaceChildren(...[...quantities].map(cartRow));
    byId('cart-empty').hidden = count > 0;
    byId('cart-summary').hidden = count === 0;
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
    const lines = ['Hola, quiero hacer un pedido en Memo’s Dulcería.', '', 'Pedido para recolección', `Nombre: ${name}`, ''];
    for (const [id, quantity] of quantities) {
      const product = productsById.get(id);
      const unit = product.unit ? ` (${product.unit})` : '';
      lines.push(`- ${quantity} × ${product.name}${unit}`);
    }
    if (notes) lines.push('', `Notas: ${notes}`);
    return lines.join('\n');
  }

  function resetPage() {
    page = 1;
    renderCatalog();
  }

  function selectOccasion(value) {
    occasion = value;
    for (const button of occasionButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.occasion === occasion));
    }
    resetPage();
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
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  function handleProductClick(event) {
    const add = event.target.closest('button[data-product]');
    if (add) changeCart(add.dataset.product, '1');
    const detail = event.target.closest('button[data-detail]');
    if (detail) openProductDetail(detail.dataset.detail);
  }
  grid.addEventListener('click', handleProductClick);
  recommendedGrid.addEventListener('click', handleProductClick);
  occasionFilters.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-occasion]');
    if (button) selectOccasion(button.dataset.occasion);
  });
  detailAdd.addEventListener('click', () => {
    const id = detailAdd.dataset.product;
    changeCart(id, '1');
    byId('detail-cart-status').textContent = `Cantidad en el carrito: ${quantities.get(id)}.`;
  });
  photoZoom.addEventListener('click', () => setPhotoZoom(!photoViewport.classList.contains('is-zoomed')));
  photoDialog.addEventListener('close', () => {
    if (productDialog.open) productDialog.querySelector('.detail-photo-trigger')?.focus();
  });

  categoryShortcuts.addEventListener('click', (event) => {
    const link = event.target.closest('.category');
    if (!link || !products.length) return;
    search.value = link.dataset.search || '';
    category.value = link.dataset.category || '';
    selectOccasion('');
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
      products = data.filter((product) => product.available === true).map((product) => {
        const sku = String(product.sku ?? '');
        const photoName = photoNames.get(sku);
        const localPhotos = photoName ? photoViews.map(([view, label]) => ({
          src: `assets/productos/${photoName}-${view}.jpg`,
          label,
        })) : [];
        return {
          ...product,
          id: String(product.id),
          sku,
          image: localPhotos[0]?.src || product.image,
          photos: galleries[String(product.id)]?.photos || localPhotos,
          searchText: normalize(`${product.name} ${product.sourceName ?? ''} ${product.category} ${product.brand ?? ''} ${sku}`),
        };
      });
      productsById = new Map(products.map((product) => [product.id, product]));
      const categories = [...new Set(products.map((product) => product.category))];
      categories.sort((a, b) => a.localeCompare(b, 'es-MX'));
      category.append(...categories.map((label) => new Option(label, label)));
      categoryShortcuts.append(...categories.map(categoryShortcut));
      quantities = readCart();
      const productsBySku = new Map(products.map((product) => [product.sku, product]));
      const recommended = recommendedSkus.map((sku) => productsBySku.get(sku)).filter(Boolean);
      recommendedGrid.replaceChildren(...recommended.map((product) => productCard(product)));
      byId('recommended').hidden = !recommended.length;
      if (recommended.length > 1) setupRecommendedCarousel();
      occasionFilters.hidden = false;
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
