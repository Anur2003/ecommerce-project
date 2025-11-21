// src/js/app.js (type=module)
const API_URL = 'https://fakestoreapi.com/products';

/* ------------------ DOM refs ------------------ */
const dom = {
  productsGrid: document.getElementById('productsGrid'),
  categorySelect: document.getElementById('categorySelect'),
  sortSelect: document.getElementById('sortSelect'),
  searchInput: document.getElementById('searchInput'),
  minPriceInput: document.getElementById('minPrice'),
  maxPriceInput: document.getElementById('maxPrice'),
  cartBtn: document.getElementById('cartBtn'),
  cartCount: document.getElementById('cart-count'),
  cartSidebar: document.getElementById('cartSidebar'),
  closeCartBtn: document.getElementById('closeCartBtn'),
  cartItemsContainer: document.getElementById('cartItems'),
  cartTotal: document.getElementById('cartTotal'),
  checkoutBtn: document.getElementById('checkoutBtn'),
  // modal elements (product details)
  productModal: document.getElementById('productModal'),
  modalOverlay: document.getElementById('modalOverlay'),
  modalCloseBtn: document.getElementById('modalCloseBtn'),
  modalImage: document.getElementById('modalImage'),
  modalTitle: document.getElementById('modalTitle'),
  modalDesc: document.getElementById('modalDesc'),
  modalPrice: document.getElementById('modalPrice'),
  modalRating: document.getElementById('modalRating'),
  modalAddBtn: document.getElementById('modalAddBtn'),
  // loading / hint
  loadingHint: document.getElementById('loadingHint'),
};

/* Checkout DOM (separate because it's optional) */
const checkoutDom = {
  checkoutModal: document.getElementById('checkoutModal'),
  checkoutOverlay: document.getElementById('checkoutOverlay'),
  checkoutCloseBtn: document.getElementById('checkoutCloseBtn'),
  checkoutForm: document.getElementById('checkoutForm'),
  custName: document.getElementById('custName'),
  custEmail: document.getElementById('custEmail'),
  custPhone: document.getElementById('custPhone'),
  custAddress: document.getElementById('custAddress'),
  checkoutTotal: document.getElementById('checkoutTotal'),
  checkoutPlaceBtn: document.getElementById('checkoutPlaceBtn'),
  checkoutSummaryBtn: document.getElementById('checkoutSummaryBtn'),
  checkoutErrors: document.getElementById('checkoutErrors'),
  receiptFrame: document.getElementById('receiptFrame'),
};

let products = [];
let filtered = [];
let cart = loadCartFromLocal();

/* ------------------ Initialization ------------------ */
async function init() {
  try {
    attachUIHandlers();
    attachModalHandlers();
    attachCheckoutHandlers();
    showSkeletons(8);
    showLoadingHint();
    await fetchProducts();
    populateCategories();
    renderProducts(products);
    updateCartUI();
    console.log('App initialized successfully');
  } catch (err) {
    console.error('Initialization failed:', err);
  } finally {
    hideLoadingHint();
  }
}

/* ------------------ UI handlers ------------------ */
function attachUIHandlers() {
  if (dom.searchInput) dom.searchInput.addEventListener('input', debounce(onSearch, 300));
  if (dom.categorySelect) dom.categorySelect.addEventListener('change', onFilterChange);
  if (dom.sortSelect) dom.sortSelect.addEventListener('change', onFilterChange);

  if (dom.minPriceInput) dom.minPriceInput.addEventListener('input', debounce(onFilterChange, 300));
  if (dom.maxPriceInput) dom.maxPriceInput.addEventListener('input', debounce(onFilterChange, 300));

  if (dom.cartBtn) dom.cartBtn.addEventListener('click', () => toggleCart(true));
  if (dom.closeCartBtn) dom.closeCartBtn.addEventListener('click', () => toggleCart(false));
  if (dom.checkoutBtn) dom.checkoutBtn.addEventListener('click', openCheckoutModal);
}

/* ------------------ Fetching ------------------ */
async function fetchProducts() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    products = await res.json();
    filtered = Array.isArray(products) ? [...products] : [];
    console.info(`Fetched ${filtered.length} products`);
  } catch (e) {
    console.error('Failed to fetch products', e);
    products = [];
    filtered = [];
    if (dom.productsGrid) dom.productsGrid.innerHTML = `<p>Failed to load products. Check your network or try again later.</p>`;
  } finally {
    hideSkeletons();
  }
}

/* ------------------ Categories ------------------ */
function populateCategories() {
  if (!dom.categorySelect) return;
  dom.categorySelect.innerHTML = '<option value="">All categories</option>';
  const cats = Array.from(new Set(products.map(p => p.category)));
  cats.forEach(cat => {
    const count = products.filter(p => p.category === cat).length;
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = `${capitalize(cat)} (${count})`;
    dom.categorySelect.appendChild(opt);
  });
}

/* ------------------ Render products ------------------ */
function renderProducts(list) {
  if (!dom.productsGrid) return;
  dom.productsGrid.innerHTML = '';

  if (!Array.isArray(list) || !list.length) {
    dom.productsGrid.innerHTML = '<p>No products found.</p>';
    return;
  }

  list.forEach(p => {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.innerHTML = `
      <img class="product-image" src="${p.image}" alt="${escapeHtml(p.title)}" loading="lazy" />
      <div class="product-title">${shorten(p.title, 80)}</div>
      <div class="product-price">$${Number(p.price).toFixed(2)}</div>
      <div class="product-actions">
        <button class="btn btn-outline details-btn" data-id="${p.id}">Details</button>
        <button class="btn add-btn" data-id="${p.id}">Add to cart</button>
      </div>
    `;
    const addBtn = card.querySelector('.add-btn');
    if (addBtn) addBtn.addEventListener('click', () => addToCart(p.id));
    dom.productsGrid.appendChild(card);
  });
}

/* ------------------ Filtering & search ------------------ */
function onSearch() { applyFilters(); }
function onFilterChange() { applyFilters(); }

function applyFilters() {
  const q = (dom.searchInput?.value || '').trim().toLowerCase();
  const cat = dom.categorySelect?.value || '';
  const sort = dom.sortSelect?.value || '';
  const min = parseFloat(dom.minPriceInput?.value) || 0;
  const maxRaw = dom.maxPriceInput?.value;
  const max = maxRaw ? parseFloat(maxRaw) : Infinity;

  filtered = products.filter(p => {
    const matchesQ = !q || (p.title && p.title.toLowerCase().includes(q)) || (p.description && p.description.toLowerCase().includes(q));
    const matchesCat = !cat || p.category === cat;
    const matchesPrice = (!min || p.price >= min) && (isFinite(max) ? p.price <= max : true);
    return matchesQ && matchesCat && matchesPrice;
  });

  if (sort === 'price-asc') filtered.sort((a,b) => a.price - b.price);
  else if (sort === 'price-desc') filtered.sort((a,b) => b.price - a.price);

  renderProducts(filtered);
}

/* ------------------ Cart logic ------------------ */
function addToCart(productId) {
  const id = Number(productId);
  if (!id) return;
  const item = cart.find(i => i.id === id);
  if (item) item.qty += 1;
  else {
    const p = products.find(x => Number(x.id) === id);
    if (!p) return;
    cart.push({ id, title: p.title, price: p.price, image: p.image, qty: 1 });
  }
  saveCartToLocal();
  updateCartUI();
  if (dom.cartBtn && dom.cartBtn.animate) {
    dom.cartBtn.animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 180 });
  }
}

function updateCartUI() {
  if (!dom.cartCount || !dom.cartItemsContainer || !dom.cartTotal) return;
  const count = cart.reduce((s,i) => s + i.qty, 0);
  dom.cartCount.textContent = count;
  dom.cartItemsContainer.innerHTML = '';
  if (!cart.length) {
    dom.cartItemsContainer.innerHTML = '<p>Your cart is empty.</p>';
  } else {
    cart.forEach(ci => {
      const el = document.createElement('div');
      el.className = 'cart-item';
      el.innerHTML = `
        <img src="${ci.image}" alt="${escapeHtml(ci.title)}" />
        <div style="flex:1">
          <div style="font-weight:600; font-size:0.95rem;">${shorten(ci.title, 60)}</div>
          <div class="qty">
            <button class="btn btn-outline" data-action="dec" data-id="${ci.id}">-</button>
            <div style="padding:0 0.5rem;">${ci.qty}</div>
            <button class="btn btn-outline" data-action="inc" data-id="${ci.id}">+</button>
          </div>
        </div>
        <div style="text-align:right; min-width:60px;">
          <div style="font-weight:700;">$${(ci.price * ci.qty).toFixed(2)}</div>
          <button class="btn btn-outline" data-action="remove" data-id="${ci.id}">Remove</button>
        </div>
      `;
      dom.cartItemsContainer.appendChild(el);
    });

    // attach handlers
    dom.cartItemsContainer.querySelectorAll('button').forEach(btn => {
      const action = btn.getAttribute('data-action');
      const id = parseInt(btn.getAttribute('data-id'), 10);
      if (action === 'inc') btn.addEventListener('click', () => changeQty(id, +1));
      if (action === 'dec') btn.addEventListener('click', () => changeQty(id, -1));
      if (action === 'remove') btn.addEventListener('click', () => removeFromCart(id));
    });
  }

  const total = cart.reduce((s,i) => s + i.price * i.qty, 0);
  dom.cartTotal.textContent = total.toFixed(2);
}

function changeQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) removeFromCart(id);
  else { saveCartToLocal(); updateCartUI(); }
}

function removeFromCart(id) {
  cart = cart.filter(i => i.id !== id);
  saveCartToLocal();
  updateCartUI();
}

function toggleCart(open) {
  if (!dom.cartSidebar) return;
  if (open) {
    dom.cartSidebar.classList.add('open');
    dom.cartSidebar.setAttribute('aria-hidden', 'false');
  } else {
    dom.cartSidebar.classList.remove('open');
    dom.cartSidebar.setAttribute('aria-hidden', 'true');
  }
}

/* ------------------ Checkout (mock) ------------------ */
function attachCheckoutHandlers() {
  // open checkout when clicking checkout button (in sidebar)
  if (dom.checkoutBtn) dom.checkoutBtn.addEventListener('click', openCheckoutModal);

  if (checkoutDom.checkoutCloseBtn) checkoutDom.checkoutCloseBtn.addEventListener('click', closeCheckoutModal);
  if (checkoutDom.checkoutOverlay) checkoutDom.checkoutOverlay.addEventListener('click', closeCheckoutModal);

  if (checkoutDom.checkoutPlaceBtn) checkoutDom.checkoutPlaceBtn.addEventListener('click', onPlaceOrder);
  if (checkoutDom.checkoutSummaryBtn) checkoutDom.checkoutSummaryBtn.addEventListener('click', showOrderSummary);
}

function openCheckoutModal() {
  if (!checkoutDom.checkoutModal) return;
  if (!cart.length) { alert('Cart is empty. Add items first.'); return; }
  if (checkoutDom.checkoutTotal) checkoutDom.checkoutTotal.textContent = cart.reduce((s,i)=>s + i.price * i.qty, 0).toFixed(2);
  checkoutDom.checkoutModal.classList.add('open');
  checkoutDom.checkoutModal.setAttribute('aria-hidden', 'false');

  if (checkoutDom.custName) checkoutDom.custName.value = '';
  if (checkoutDom.custEmail) checkoutDom.custEmail.value = '';
  if (checkoutDom.custPhone) checkoutDom.custPhone.value = '';
  if (checkoutDom.custAddress) checkoutDom.custAddress.value = '';
  if (checkoutDom.checkoutErrors) { checkoutDom.checkoutErrors.style.display = 'none'; checkoutDom.checkoutErrors.textContent = ''; }
}

function closeCheckoutModal() {
  if (!checkoutDom.checkoutModal) return;
  checkoutDom.checkoutModal.classList.remove('open');
  checkoutDom.checkoutModal.setAttribute('aria-hidden', 'true');
}

function validateCheckout() {
  const name = checkoutDom.custName?.value?.trim() || '';
  const email = checkoutDom.custEmail?.value?.trim() || '';
  const phone = checkoutDom.custPhone?.value?.trim() || '';
  const address = checkoutDom.custAddress?.value?.trim() || '';

  const errors = [];
  if (!name) errors.push('Name is required.');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) errors.push('Valid email is required.');
  if (!phone || !/^\d{7,15}$/.test(phone)) errors.push('Phone number must be 7–15 digits.');
  if (!address) errors.push('Address is required.');

  return { ok: errors.length === 0, errors, data: { name, email, phone, address } };
}

function onPlaceOrder() {
  const res = validateCheckout();
  if (!res.ok) {
    if (checkoutDom.checkoutErrors) {
      checkoutDom.checkoutErrors.style.display = 'block';
      checkoutDom.checkoutErrors.innerHTML = res.errors.join('<br/>');
    } else {
      alert(res.errors.join('\n'));
    }
    return;
  }

  const order = {
    id: 'MOCK-' + Date.now(),
    date: new Date().toLocaleString(),
    customer: res.data,
    items: cart.map(i => ({ title: i.title, qty: i.qty, price: i.price, subtotal: (i.price * i.qty).toFixed(2) })),
    total: cart.reduce((s,i)=>s + i.price * i.qty, 0).toFixed(2),
  };

  generateReceiptAndPrint(order);

  cart = [];
  saveCartToLocal();
  updateCartUI();
  closeCheckoutModal();
  alert(`Order placed (mock). Order id: ${order.id}`);
}

function showOrderSummary() {
  const total = cart.reduce((s,i)=>s + i.price * i.qty, 0).toFixed(2);
  const lines = cart.map(i => `${i.qty} × ${shorten(i.title,40)} — $${(i.price * i.qty).toFixed(2)}`);
  alert(`Order Summary:\n\n${lines.join('\n')}\n\nTotal: $${total}`);
}

function generateReceiptAndPrint(order) {
  if (!checkoutDom.receiptFrame) return;
  const html = `
    <html>
    <head>
      <title>Receipt ${order.id}</title>
      <style>
        body { font-family: Arial, Helvetica, sans-serif; padding:20px; color:#111; }
        h2 { margin-bottom:0.2rem; }
        .meta { margin-bottom: 1rem; color:#555; font-size:0.9rem; }
        table { width:100%; border-collapse:collapse; margin-top: 0.6rem; }
        th, td { padding:8px 6px; border-bottom:1px solid #eee; text-align:left; }
        tfoot td { font-weight:700; }
      </style>
    </head>
    <body>
      <h2>Mock Store — Receipt</h2>
      <div class="meta">Order: ${order.id} — ${order.date}</div>
      <div><strong>Customer:</strong> ${escapeHtml(order.customer.name)} — ${escapeHtml(order.customer.email)}</div>
      <div style="margin-bottom:8px;"><strong>Address:</strong> ${escapeHtml(order.customer.address)}</div>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${order.items.map(it => `<tr><td>${escapeHtml(it.title)}</td><td>${it.qty}</td><td>$${it.price}</td><td>$${it.subtotal}</td></tr>`).join('')}
        </tbody>
        <tfoot><tr><td colspan="3">Total</td><td>$${order.total}</td></tr></tfoot>
      </table>
      <div style="margin-top:12px; color:#444;">This is a mock receipt for demo purposes.</div>
    </body>
    </html>
  `;

  const iframe = checkoutDom.receiptFrame;
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow.focus();
  iframe.contentWindow.print();
}

/* ------------------ Modal (product details) ------------------ */
function attachModalHandlers() {
  document.addEventListener('click', (e) => {
    const det = e.target.closest && e.target.closest('.details-btn');
    if (det) {
      const id = parseInt(det.getAttribute('data-id'), 10);
      openProductModal(id);
    }
  });

  if (dom.modalCloseBtn) dom.modalCloseBtn.addEventListener('click', closeProductModal);
  if (dom.modalOverlay) dom.modalOverlay.addEventListener('click', closeProductModal);
  if (dom.modalAddBtn) dom.modalAddBtn.addEventListener('click', () => {
    const currentId = parseInt(dom.modalAddBtn.getAttribute('data-id'), 10);
    if (currentId) addToCart(currentId);
    closeProductModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dom.productModal && dom.productModal.classList.contains('open')) closeProductModal();
  });
}

function openProductModal(productId) {
  const p = products.find(x => Number(x.id) === Number(productId));
  if (!p || !dom.productModal) return;
  if (dom.modalImage) { dom.modalImage.src = p.image; dom.modalImage.alt = p.title; }
  if (dom.modalTitle) dom.modalTitle.textContent = p.title;
  if (dom.modalDesc) dom.modalDesc.textContent = p.description;
  if (dom.modalPrice) dom.modalPrice.textContent = Number(p.price).toFixed(2);
  if (dom.modalRating) dom.modalRating.textContent = `Rating: ${p.rating?.rate ?? 'N/A'} (${p.rating?.count ?? 0} reviews)`;
  if (dom.modalAddBtn) dom.modalAddBtn.setAttribute('data-id', productId);

  dom.productModal.classList.add('open');
  dom.productModal.setAttribute('aria-hidden', 'false');
  if (dom.modalCloseBtn) dom.modalCloseBtn.focus();
}

function closeProductModal() {
  if (!dom.productModal) return;
  dom.productModal.classList.remove('open');
  dom.productModal.setAttribute('aria-hidden', 'true');
  if (dom.modalImage) dom.modalImage.src = '';
}

/* ------------------ UX helpers ------------------ */
function debounce(fn, wait = 300) {
  let t;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

function createSkeletonCard() {
  const s = document.createElement('div');
  s.className = 'skeleton';
  s.innerHTML = `
    <div class="s-img"></div>
    <div class="s-title"></div>
    <div class="s-line"></div>
  `;
  return s;
}

function showSkeletons(count = 8) {
  if (!dom.productsGrid) return;
  dom.productsGrid.innerHTML = '';
  for (let i = 0; i < count; i++) dom.productsGrid.appendChild(createSkeletonCard());
}

function hideSkeletons() {
  if (!dom.productsGrid) return;
  dom.productsGrid.innerHTML = '';
}

function showLoadingHint() {
  if (dom.loadingHint) {
    dom.loadingHint.setAttribute('aria-hidden', 'false');
    dom.loadingHint.innerHTML = '<span class="spinner" aria-hidden="true"></span> Loading products…';
  }
}
function hideLoadingHint() {
  if (dom.loadingHint) { dom.loadingHint.setAttribute('aria-hidden', 'true'); dom.loadingHint.textContent = ''; }
}

/* ------------------ Persistence + small helpers ------------------ */
function saveCartToLocal() {
  try { localStorage.setItem('my_ecom_cart', JSON.stringify(cart)); } catch(e) { console.warn('Could not save cart', e); }
}

function loadCartFromLocal() {
  try {
    const raw = localStorage.getItem('my_ecom_cart');
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function capitalize(s='') { return (s && String(s).charAt(0).toUpperCase() + String(s).slice(1)) || ''; }
function shorten(s='', n=60) { return s && s.length > n ? s.slice(0,n-1) + '…' : s || ''; }
function escapeHtml(s='') { return String(s).replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); }

/* ------------------ Kickoff ------------------ */
init();
