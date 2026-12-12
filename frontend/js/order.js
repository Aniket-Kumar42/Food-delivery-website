/* ==========================================================================
   CraveSphere Order & Menu Explorer Logic
   ========================================================================== */

let menuCache = [];
let filterState = {
  category: 'All',
  veg: 'all',
  sort: 'popular',
  search: '',
};
let appliedPromo = localStorage.getItem('cravesphere_promo') || '';
let currentDiscount = 0;
let currentDeliveryFee = 39;

document.addEventListener('DOMContentLoaded', () => {
  CraveApp.initShell('order');

  const urlCat = new URLSearchParams(window.location.search).get('category');
  if (urlCat) {
    filterState.category = urlCat;
    document.querySelectorAll('#order-cat-pills .cat-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.cat === urlCat);
    });
  }

  bindFilterEvents();
  bindCartControls();
  fetchMenu();

  window.addEventListener('cart:updated', () => {
    renderMenuGrid();
    refreshSidebarCart();
  });
});

function bindFilterEvents() {
  const searchInput = document.getElementById('menu-search-input');
  let debounceTimer;
  searchInput?.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      filterState.search = searchInput.value.trim();
      fetchMenu();
    }, 200);
  });

  document.querySelectorAll('#diet-toggle-group .diet-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#diet-toggle-group .diet-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      filterState.veg = btn.dataset.veg;
      fetchMenu();
    });
  });

  document.getElementById('menu-sort-select')?.addEventListener('change', (e) => {
    filterState.sort = e.target.value;
    fetchMenu();
  });

  document.querySelectorAll('#order-cat-pills .cat-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#order-cat-pills .cat-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      filterState.category = pill.dataset.cat;
      fetchMenu();
    });
  });
}

async function fetchMenu() {
  const alertBox = document.getElementById('order-db-alert');
  const params = new URLSearchParams();
  if (filterState.category !== 'All') params.set('category', filterState.category);
  if (filterState.veg !== 'all') params.set('veg', filterState.veg);
  if (filterState.search) params.set('search', filterState.search);
  params.set('sort', filterState.sort);

  try {
    const data = await CraveApp.apiFetch(`/menu?${params.toString()}`);
    menuCache = data.items || [];
    alertBox?.classList.remove('show');
    renderMenuGrid();
    refreshSidebarCart();
  } catch (err) {
    if (alertBox) {
      alertBox.textContent = `Unable to reach MySQL menu (${err.message}). Start MySQL and run database/setup_db.py.`;
      alertBox.classList.add('show');
    }
  }
}

function renderMenuGrid() {
  const grid = document.getElementById('order-menu-grid');
  const countEl = document.getElementById('menu-result-count');
  if (!grid) return;

  if (countEl) {
    countEl.textContent = `Showing ${menuCache.length} dish${menuCache.length === 1 ? '' : 'es'}`;
  }

  if (menuCache.length === 0) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:48px;background:var(--bg-secondary);border-radius:var(--radius-lg);border:1px solid var(--border);">
        <div style="font-size:2.4rem;margin-bottom:8px;">🍲</div>
        <h3>No matching dishes found</h3>
        <p style="color:var(--text-secondary);font-size:0.9rem;margin-top:6px;">Try clearing your search or switching dietary filters.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = menuCache.map((item) => CraveApp.renderDishCard(item)).join('');

  grid.querySelectorAll('[data-add-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = menuCache.find((i) => Number(i.item_id) === Number(btn.dataset.addId));
      if (item) CraveApp.addToCart(item, 1);
    });
  });

  grid.querySelectorAll('[data-preview-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const item = menuCache.find((i) => Number(i.item_id) === Number(el.dataset.previewId));
      if (item) openOrderDishModal(item);
    });
  });
}

function openOrderDishModal(item) {
  const backdrop = document.getElementById('order-modal-backdrop');
  const content = document.getElementById('order-modal-content');
  if (!backdrop || !content) return;

  content.innerHTML = `
    <div style="position:relative;">
      <img src="${item.image_url}" alt="${item.name}" style="width:100%;max-height:300px;object-fit:cover;">
      <button type="button" id="close-order-modal" class="btn btn-secondary btn-sm" style="position:absolute;top:14px;right:14px;background:rgba(12,11,10,0.85);">✕ Close</button>
    </div>
    <div style="padding:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <span class="pill pill-accent">${item.category}</span>
        <span class="diet-badge ${item.is_veg ? '' : 'nonveg'}"></span>
      </div>
      <h2 style="font-family:var(--font-display);font-size:1.7rem;margin-bottom:10px;">${item.name}</h2>
      <p style="color:var(--text-secondary);margin-bottom:18px;">${item.description}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;">
        <span class="pill pill-gold">★ ${Number(item.rating).toFixed(1)}</span>
        <span class="pill">⏱ ${item.prep_time_mins} min</span>
        <span class="pill">🌶 ${item.spice_level}</span>
        <span class="pill">🔥 ${item.calories} kcal</span>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding-top:16px;border-top:1px solid var(--border);">
        <span style="font-family:var(--font-mono);font-size:1.4rem;font-weight:700;">${CraveApp.formatMoney(item.price)}</span>
        <button type="button" class="btn btn-primary" id="order-modal-add">+ Add to Cart</button>
      </div>
    </div>
  `;

  backdrop.classList.add('open');
  document.getElementById('close-order-modal')?.addEventListener('click', () => backdrop.classList.remove('open'));
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.remove('open');
  });
  document.getElementById('order-modal-add')?.addEventListener('click', () => {
    CraveApp.addToCart(item, 1);
    backdrop.classList.remove('open');
  });
}

function bindCartControls() {
  document.getElementById('clear-cart-btn')?.addEventListener('click', () => {
    CraveApp.clearCart();
    appliedPromo = '';
    document.getElementById('promo-input').value = '';
    document.getElementById('promo-feedback').textContent = '';
    CraveApp.showToast('Cart cleared.', 'info');
  });

  const promoInput = document.getElementById('promo-input');
  if (appliedPromo && promoInput) {
    promoInput.value = appliedPromo;
  }

  document.getElementById('apply-promo-btn')?.addEventListener('click', () => {
    applyPromoCode(promoInput.value.trim());
  });

  document.querySelectorAll('[data-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      promoInput.value = chip.dataset.chip;
      applyPromoCode(chip.dataset.chip);
    });
  });

  document.getElementById('proceed-payment-btn')?.addEventListener('click', () => {
    if (CraveApp.getCart().length === 0) {
      CraveApp.showToast('Please add at least one dish before checkout.', 'error');
      return;
    }
    if (!CraveApp.getToken()) {
      CraveApp.showToast('Please log in to confirm your order.', 'info');
      window.location.href = 'login.html?next=payment.html';
      return;
    }
    window.location.href = 'payment.html';
  });
}

async function applyPromoCode(code) {
  const feedback = document.getElementById('promo-feedback');
  const subtotal = CraveApp.getCartSubtotal();
  if (!code) {
    appliedPromo = '';
    localStorage.removeItem('cravesphere_promo');
    currentDiscount = 0;
    if (feedback) feedback.textContent = '';
    refreshSidebarCart();
    return;
  }

  try {
    const res = await CraveApp.apiFetch('/promo/validate', {
      method: 'POST',
      body: JSON.stringify({ subtotal, promo_code: code }),
    });
    appliedPromo = code.toUpperCase();
    localStorage.setItem('cravesphere_promo', appliedPromo);
    currentDiscount = res.totals.discount_amount;
    currentDeliveryFee = res.totals.delivery_fee;
    if (feedback) {
      feedback.style.color = '#34d399';
      feedback.textContent = res.message;
    }
    renderTotalsOnly(res.totals);
  } catch (err) {
    appliedPromo = '';
    localStorage.removeItem('cravesphere_promo');
    currentDiscount = 0;
    if (feedback) {
      feedback.style.color = '#fca5a5';
      feedback.textContent = err.message;
    }
    refreshSidebarCart();
  }
}

async function refreshSidebarCart() {
  const cart = CraveApp.getCart();
  const listEl = document.getElementById('sidebar-cart-items');
  const subtotal = CraveApp.getCartSubtotal();

  // Free delivery progress bar
  const fill = document.getElementById('free-del-fill');
  const delText = document.getElementById('free-del-text');
  const pct = Math.min(100, (subtotal / 499) * 100);
  if (fill) fill.style.width = `${pct}%`;
  if (delText) {
    delText.textContent = subtotal >= 499
      ? '🎉 You unlocked FREE express delivery!'
      : `Add ${CraveApp.formatMoney(499 - subtotal)} more for FREE delivery`;
  }

  if (listEl) {
    if (cart.length === 0) {
      listEl.innerHTML = `<p style="color:var(--text-secondary);font-size:0.86rem;padding:18px 0;text-align:center;">No dishes added yet. Click "+ Add to Cart" on any dish.</p>`;
    } else {
      listEl.innerHTML = cart
        .map(
          (item) => `
          <div class="cart-item-row">
            <img src="${item.image_url}" alt="${item.name}">
            <div class="cart-item-info">
              <h4>${item.name}</h4>
              <p>${CraveApp.formatMoney(item.price)} × ${item.quantity}</p>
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
    }
  }

  if (appliedPromo && subtotal > 0) {
    try {
      const res = await CraveApp.apiFetch('/promo/validate', {
        method: 'POST',
        body: JSON.stringify({ subtotal, promo_code: appliedPromo }),
      });
      renderTotalsOnly(res.totals);
      return;
    } catch {
      currentDiscount = 0;
    }
  }

  const deliveryFee = subtotal === 0 ? 0 : subtotal >= 499 ? 0 : 39;
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const total = subtotal + tax + deliveryFee;

  renderTotalsOnly({
    subtotal,
    discount_amount: 0,
    tax_amount: tax,
    delivery_fee: deliveryFee,
    total_amount: total,
  });
}

function renderTotalsOnly(t) {
  document.getElementById('bill-subtotal').textContent = CraveApp.formatMoney(t.subtotal);
  document.getElementById('bill-discount').textContent = `-${CraveApp.formatMoney(t.discount_amount)}`;
  document.getElementById('bill-tax').textContent = CraveApp.formatMoney(t.tax_amount);
  document.getElementById('bill-delivery').textContent = t.delivery_fee === 0 && t.subtotal > 0 ? 'FREE' : CraveApp.formatMoney(t.delivery_fee);
  document.getElementById('bill-total').textContent = CraveApp.formatMoney(t.total_amount);
}
