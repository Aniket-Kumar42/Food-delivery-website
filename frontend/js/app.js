/* ==========================================================================
   CraveSphere Core Client State: Auth, Cart, API Fetch, Drawer, Toasts
   ========================================================================== */

const API_BASE = window.location.protocol === 'file:'
  ? 'http://127.0.0.1:5050/api'
  : '/api';

const CART_KEY = 'cravesphere_cart';
const TOKEN_KEY = 'cravesphere_token';
const USER_KEY = 'cravesphere_user';
const PROMO_KEY = 'cravesphere_promo';

const CraveApp = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  },

  getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  setAuth(token, customer) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(customer));
    this.renderNavAuth();
  },

  logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.showToast('Signed out cleanly.', 'info');
    this.renderNavAuth();
    if (['payment.html', 'orders.html'].some((p) => window.location.pathname.includes(p))) {
      window.location.href = 'login.html';
    }
  },

  async apiFetch(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    const token = this.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && token) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        this.renderNavAuth();
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  },

  // ------------------------------------------------------------------------
  // Cart Management
  // ------------------------------------------------------------------------
  getCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    this.updateCartUI();
    window.dispatchEvent(new CustomEvent('cart:updated', { detail: cart }));
  },

  addToCart(item, qty = 1) {
    const cart = this.getCart();
    const existing = cart.find((c) => Number(c.item_id) === Number(item.item_id));
    if (existing) {
      existing.quantity = Math.min(25, existing.quantity + qty);
    } else {
      cart.push({
        item_id: Number(item.item_id),
        name: item.name,
        price: Number(item.price),
        image_url: item.image_url,
        is_veg: Boolean(item.is_veg),
        category: item.category,
        quantity: qty,
      });
    }
    this.saveCart(cart);
    this.showToast(`Added "${item.name}" to your cart`, 'success');
  },

  updateItemQty(itemId, delta) {
    let cart = this.getCart();
    const idx = cart.findIndex((c) => Number(c.item_id) === Number(itemId));
    if (idx === -1) return;
    cart[idx].quantity += delta;
    if (cart[idx].quantity <= 0) {
      cart.splice(idx, 1);
    }
    this.saveCart(cart);
  },

  clearCart() {
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem(PROMO_KEY);
    this.updateCartUI();
    window.dispatchEvent(new CustomEvent('cart:updated', { detail: [] }));
  },

  getCartCount() {
    return this.getCart().reduce((sum, item) => sum + item.quantity, 0);
  },

  getCartSubtotal() {
    return this.getCart().reduce((sum, item) => sum + item.price * item.quantity, 0);
  },

  formatMoney(amount) {
    return `₹${Number(amount || 0).toFixed(2).replace(/\.00$/, '')}`;
  },

  // ------------------------------------------------------------------------
  // Navbar, Cart Drawer & Health Status
  // ------------------------------------------------------------------------
  initShell(activePage) {
    this.injectNavbar(activePage);
    this.injectCartDrawer();
    this.injectFooter();
    this.ensureToastContainer();
    this.renderNavAuth();
    this.updateCartUI();
    this.checkBackendHealth();
  },

  injectNavbar(activePage) {
    const mount = document.getElementById('navbar-mount');
    if (!mount) return;
    mount.innerHTML = `
      <header class="navbar">
        <div class="container nav-inner">
          <a href="index.html" class="brand">
            <span class="brand-mark">🔥</span>
            <span>Crave<span class="highlight">Sphere</span></span>
          </a>

          <nav class="nav-links" id="main-nav-links">
            <a href="index.html" class="nav-link ${activePage === 'home' ? 'active' : ''}">Home</a>
            <a href="order.html" class="nav-link ${activePage === 'order' ? 'active' : ''}">Menu &amp; Order</a>
            <a href="payment.html" class="nav-link ${activePage === 'payment' ? 'active' : ''}">Checkout</a>
            <a href="orders.html" class="nav-link ${activePage === 'orders' ? 'active' : ''}">My Orders</a>
          </nav>

          <div class="nav-actions">
            <div class="db-pill" id="db-status-pill" title="Checking Flask + MySQL connection...">
              <span class="db-dot"></span>
              <span id="db-status-text">Checking MySQL...</span>
            </div>
            <button class="cart-btn" id="open-cart-drawer-btn" type="button">
              <span>🛒</span>
              <span class="cart-badge" id="nav-cart-count">0</span>
            </button>
            <div id="nav-auth-slot"></div>
            <button class="mobile-menu-btn" id="mobile-menu-toggle" type="button" aria-label="Toggle menu">☰</button>
          </div>
        </div>
      </header>
    `;

    document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => {
      document.getElementById('main-nav-links')?.classList.toggle('open');
    });

    document.getElementById('open-cart-drawer-btn')?.addEventListener('click', () => {
      this.openCartDrawer();
    });
  },

  renderNavAuth() {
    const slot = document.getElementById('nav-auth-slot');
    if (!slot) return;
    const user = this.getUser();
    if (user) {
      const initial = (user.full_name || 'U').trim().charAt(0).toUpperCase();
      const firstName = (user.full_name || 'Guest').split(' ')[0];
      slot.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <a href="orders.html" class="user-chip" title="${user.email}">
            <span class="user-avatar">${initial}</span>
            <span>${firstName}</span>
          </a>
          <button class="btn btn-ghost btn-sm" id="nav-logout-btn" type="button">Logout</button>
        </div>
      `;
      document.getElementById('nav-logout-btn')?.addEventListener('click', () => this.logout());
    } else {
      slot.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <a href="login.html" class="btn btn-secondary btn-sm">Login</a>
          <a href="register.html" class="btn btn-primary btn-sm">Register</a>
        </div>
      `;
    }
  },

  injectCartDrawer() {
    if (document.getElementById('global-cart-drawer')) return;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <div class="drawer-backdrop" id="cart-drawer-backdrop"></div>
      <aside class="cart-drawer" id="global-cart-drawer" aria-label="Shopping Cart">
        <div class="drawer-header">
          <div>
            <h3 style="font-size:1.15rem;">Your Food Basket</h3>
            <p style="font-size:0.8rem;color:var(--text-secondary);" id="drawer-item-summary">0 items</p>
          </div>
          <button class="btn btn-ghost btn-sm" id="close-cart-drawer-btn" type="button">✕</button>
        </div>
        <div class="drawer-body" id="drawer-cart-items"></div>
        <div class="drawer-footer">
          <div style="display:flex;justify-content:space-between;margin-bottom:14px;font-weight:700;">
            <span>Subtotal</span>
            <span style="font-family:var(--font-mono);color:var(--gold);" id="drawer-subtotal">₹0</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:10px;">
            <a href="order.html" class="btn btn-secondary btn-sm">Edit Menu</a>
            <a href="payment.html" class="btn btn-primary btn-sm" id="drawer-checkout-btn">Checkout →</a>
          </div>
        </div>
      </aside>
    `;
    document.body.appendChild(wrapper);

    document.getElementById('close-cart-drawer-btn')?.addEventListener('click', () => this.closeCartDrawer());
    document.getElementById('cart-drawer-backdrop')?.addEventListener('click', () => this.closeCartDrawer());
  },

  openCartDrawer() {
    this.updateCartUI();
    document.getElementById('cart-drawer-backdrop')?.classList.add('open');
    document.getElementById('global-cart-drawer')?.classList.add('open');
  },

  closeCartDrawer() {
    document.getElementById('cart-drawer-backdrop')?.classList.remove('open');
    document.getElementById('global-cart-drawer')?.classList.remove('open');
  },

  updateCartUI() {
    const cart = this.getCart();
    const count = this.getCartCount();
    const subtotal = this.getCartSubtotal();

    const badge = document.getElementById('nav-cart-count');
    if (badge) badge.textContent = String(count);

    const summary = document.getElementById('drawer-item-summary');
    if (summary) summary.textContent = `${count} item${count === 1 ? '' : 's'} selected`;

    const subEl = document.getElementById('drawer-subtotal');
    if (subEl) subEl.textContent = this.formatMoney(subtotal);

    const listEl = document.getElementById('drawer-cart-items');
    if (!listEl) return;

    if (cart.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:42px 16px;color:var(--text-secondary);">
          <div style="font-size:2.6rem;margin-bottom:10px;">🍽️</div>
          <p style="font-weight:700;color:var(--text-primary);margin-bottom:6px;">Your basket is empty</p>
          <p style="font-size:0.86rem;margin-bottom:18px;">Add gourmet biryani, wood-fired pizza, or smash burgers to get started.</p>
          <a href="order.html" class="btn btn-primary btn-sm">Explore Full Menu</a>
        </div>
      `;
      return;
    }

    listEl.innerHTML = cart
      .map(
        (item) => `
        <div class="cart-item-row">
          <img src="${item.image_url}" alt="${item.name}">
          <div class="cart-item-info">
            <h4>${item.name}</h4>
            <p>${this.formatMoney(item.price)} × ${item.quantity} = ${this.formatMoney(item.price * item.quantity)}</p>
          </div>
          <div class="qty-stepper">
            <button type="button" onclick="CraveApp.updateItemQty(${item.item_id}, -1)">−</button>
            <span>${item.quantity}</span>
            <button type="button" onclick="CraveApp.updateItemQty(${item.item_id}, 1)">+</button>
          </div>
        </div>
      `
      )
      .join('');
  },

  injectFooter() {
    const mount = document.getElementById('footer-mount');
    if (!mount) return;
    mount.innerHTML = `
      <footer class="footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <div class="brand" style="margin-bottom:12px;">
                <span class="brand-mark">🔥</span>
                <span>Crave<span class="highlight">Sphere</span></span>
              </div>
              <p style="color:var(--text-secondary);font-size:0.9rem;max-width:340px;">
                Final Year CSE Major Project — Full-stack food ordering &amp; delivery platform built with pure HTML5, CSS3, Vanilla JavaScript, Python Flask, and MySQL.
              </p>
            </div>
            <div>
              <h4>Navigation</h4>
              <ul>
                <li><a href="index.html">Home Showcase</a></li>
                <li><a href="order.html">Order Menu</a></li>
                <li><a href="payment.html">Payment Checkout</a></li>
                <li><a href="orders.html">Order History</a></li>
              </ul>
            </div>
            <div>
              <h4>Account</h4>
              <ul>
                <li><a href="login.html">Customer Login</a></li>
                <li><a href="register.html">Create Account</a></li>
                <li><a href="order.html?category=Indian%20Royal">Indian Royal</a></li>
                <li><a href="order.html?category=Wood-Fired%20Pizza">Wood-Fired Pizza</a></li>
              </ul>
            </div>
            <div>
              <h4>Promo Codes</h4>
              <ul>
                <li><span class="pill pill-accent">WELCOME20 — 20% Off</span></li>
                <li><span class="pill pill-gold">FINALYEAR50 — 50% Off</span></li>
                <li><span class="pill pill-green">FREEDEL — Free Delivery</span></li>
              </ul>
            </div>
          </div>
          <div class="footer-bottom">
            <span>© 2026 CraveSphere • B.E./B.Tech CSE Final Year Project</span>
            <span>Stack: HTML5 • CSS3 • Vanilla JS • Python Flask • MySQL 3NF</span>
          </div>
        </div>
      </footer>
    `;
  },

  async checkBackendHealth() {
    const pill = document.getElementById('db-status-pill');
    const txt = document.getElementById('db-status-text');
    if (!pill || !txt) return;
    try {
      const data = await this.apiFetch('/health');
      pill.classList.add('connected');
      pill.classList.remove('disconnected');
      txt.textContent = `MySQL Online (${data.menu_items_count || 0} dishes)`;
      pill.title = `Connected to ${data.database} (${data.mysql_version})`;
    } catch (err) {
      pill.classList.add('disconnected');
      pill.classList.remove('connected');
      txt.textContent = 'MySQL Offline';
      pill.title = err.message || 'Start MySQL server and run database/setup_db.py';
    }
  },

  ensureToastContainer() {
    if (!document.getElementById('toast-container')) {
      const el = document.createElement('div');
      el.id = 'toast-container';
      el.className = 'toast-container';
      document.body.appendChild(el);
    }
  },

  showToast(message, type = 'info') {
    this.ensureToastContainer();
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = type === 'success' ? '✅' : type === 'error' ? '⚠️' : '🔥';
    toast.innerHTML = `<span>${icon}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = '0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  },

  renderDishCard(item) {
    const cart = this.getCart();
    const inCart = cart.find((c) => Number(c.item_id) === Number(item.item_id));
    const dietClass = item.is_veg ? '' : 'nonveg';

    const actionHtml = inCart
      ? `<div class="qty-stepper">
           <button type="button" onclick="CraveApp.updateItemQty(${item.item_id}, -1)">−</button>
           <span>${inCart.quantity}</span>
           <button type="button" onclick="CraveApp.updateItemQty(${item.item_id}, 1)">+</button>
         </div>`
      : `<button class="btn btn-primary btn-sm" type="button" data-add-id="${item.item_id}">+ Add to Cart</button>`;

    return `
      <article class="dish-card" data-item-id="${item.item_id}">
        <div class="dish-img-wrap" data-preview-id="${item.item_id}">
          <img src="${item.image_url}" alt="${item.name}" loading="lazy">
          <div class="dish-overlay-top">
            <span class="dish-rating">★ ${Number(item.rating).toFixed(1)}</span>
            <span class="dish-prep">⏱ ${item.prep_time_mins} min</span>
          </div>
        </div>
        <div class="dish-body">
          <div class="dish-title-row">
            <h3 class="dish-title">${item.name}</h3>
            <span class="diet-badge ${dietClass}" title="${item.is_veg ? 'Pure Veg' : 'Non-Veg'}"></span>
          </div>
          <p class="dish-desc">${item.description}</p>
          <div class="dish-meta">
            <span class="pill">${item.category}</span>
            <span class="pill pill-accent">${item.spice_level}</span>
            <span class="pill">${item.calories} kcal</span>
          </div>
          <div class="dish-footer">
            <span class="dish-price">${this.formatMoney(item.price)}</span>
            ${actionHtml}
          </div>
        </div>
      </article>
    `;
  },
};

window.CraveApp = CraveApp;
