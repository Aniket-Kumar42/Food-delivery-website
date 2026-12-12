/* ==========================================================================
   CraveSphere Home Page Interactions
   ========================================================================== */

let allMenuItems = [];
let activeCategory = 'All';

const JOURNEY_DATA = [
  {
    badge: 'STAGE 1 OF 4 • ORDER SELECTION',
    title: 'Real-Time Menu & Cart Sync',
    desc: 'Every dish price and availability flag is fetched live from MySQL `menu_items`, ensuring zero stale prices or cart mismatches.',
    fill: '12%',
    sql: 'SQL: SELECT * FROM menu_items WHERE is_available = TRUE;',
  },
  {
    badge: 'STAGE 2 OF 4 • SECURE CHECKOUT',
    title: 'Atomic Order & Payment Transaction',
    desc: 'Confirming payment triggers a single MySQL ACID transaction inserting into `orders`, `order_items`, and `payments` simultaneously.',
    fill: '42%',
    sql: 'SQL: BEGIN; INSERT INTO orders ...; INSERT INTO payments ...; COMMIT;',
  },
  {
    badge: 'STAGE 3 OF 4 • KITCHEN PREP',
    title: 'Fresh Flame Preparation',
    desc: 'Orders enter the kitchen display queue with estimated prep durations calculated from the selected dishes.',
    fill: '72%',
    sql: "SQL: UPDATE orders SET order_status = 'PREPARING' WHERE order_id = ?;",
  },
  {
    badge: 'STAGE 4 OF 4 • DOORSTEP DELIVERY',
    title: 'Delivered & Receipt Archived',
    desc: 'Customers can track live stages, mark COD payments settled upon delivery, and print itemized GST invoices.',
    fill: '100%',
    sql: "SQL: SELECT o.*, p.transaction_ref FROM orders o JOIN payments p ...;",
  },
];

document.addEventListener('DOMContentLoaded', () => {
  CraveApp.initShell('home');
  initHeroTilt();
  initJourneySimulator();
  initPromoCopyButtons();
  loadHomeMenu();
  initHeroSearch();

  window.addEventListener('cart:updated', () => renderHomeMenuGrid());
});

function initHeroTilt() {
  const card = document.getElementById('hero-tilt-card');
  if (!card) return;
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 8}deg) scale(1.01)`;
  });
  card.addEventListener('mouseleave', () => {
    card.style.transform = 'rotateY(0deg) rotateX(0deg) scale(1)';
  });
}

async function loadHomeMenu() {
  const warn = document.getElementById('home-db-warning');
  try {
    const data = await CraveApp.apiFetch('/menu');
    allMenuItems = data.items || [];
    if (warn) warn.classList.remove('show');
    renderHomeMenuGrid();
  } catch (err) {
    if (warn) {
      warn.textContent = `Could not load menu from MySQL (${err.message}). Make sure MySQL is running and run: python database/setup_db.py`;
      warn.classList.add('show');
    }
  }

  document.querySelectorAll('#home-category-strip .cat-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#home-category-strip .cat-card').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeCategory = btn.dataset.category;
      renderHomeMenuGrid();
    });
  });
}

function renderHomeMenuGrid() {
  const grid = document.getElementById('home-menu-grid');
  if (!grid) return;

  const filtered = activeCategory === 'All'
    ? allMenuItems.slice(0, 6)
    : allMenuItems.filter((item) => item.category === activeCategory);

  if (filtered.length === 0) {
    grid.innerHTML = `<p style="color:var(--text-secondary);">No dishes loaded yet.</p>`;
    return;
  }

  grid.innerHTML = filtered.map((item) => CraveApp.renderDishCard(item)).join('');

  grid.querySelectorAll('[data-add-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = allMenuItems.find((i) => Number(i.item_id) === Number(btn.dataset.addId));
      if (item) CraveApp.addToCart(item, 1);
    });
  });

  grid.querySelectorAll('[data-preview-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const item = allMenuItems.find((i) => Number(i.item_id) === Number(el.dataset.previewId));
      if (item) openDishModal(item);
    });
  });
}

function initHeroSearch() {
  const input = document.getElementById('hero-search-input');
  const box = document.getElementById('hero-search-results');
  if (!input || !box) return;

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q || allMenuItems.length === 0) {
      box.classList.remove('open');
      box.innerHTML = '';
      return;
    }

    const matches = allMenuItems
      .filter((i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q))
      .slice(0, 5);

    if (matches.length === 0) {
      box.innerHTML = `<div style="padding:14px 16px;color:var(--text-secondary);font-size:0.88rem;">No matching dishes found.</div>`;
    } else {
      box.innerHTML = matches
        .map(
          (m) => `
          <div class="search-result-row" data-search-item="${m.item_id}">
            <img src="${m.image_url}" alt="${m.name}">
            <div style="flex:1;">
              <div style="font-weight:700;font-size:0.92rem;">${m.name}</div>
              <div style="font-size:0.78rem;color:var(--text-secondary);">${m.category} • ★ ${Number(m.rating).toFixed(1)}</div>
            </div>
            <span style="font-family:var(--font-mono);font-weight:700;color:var(--gold);">${CraveApp.formatMoney(m.price)}</span>
          </div>
        `
        )
        .join('');

      box.querySelectorAll('[data-search-item]').forEach((row) => {
        row.addEventListener('click', () => {
          const item = allMenuItems.find((i) => Number(i.item_id) === Number(row.dataset.searchItem));
          if (item) {
            box.classList.remove('open');
            openDishModal(item);
          }
        });
      });
    }
    box.classList.add('open');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.hero-search-wrap')) {
      box.classList.remove('open');
    }
  });
}

function openDishModal(item) {
  const backdrop = document.getElementById('dish-modal-backdrop');
  const content = document.getElementById('dish-modal-content');
  if (!backdrop || !content) return;

  content.innerHTML = `
    <div style="position:relative;">
      <img src="${item.image_url}" alt="${item.name}" style="width:100%;max-height:310px;object-fit:cover;">
      <button type="button" id="close-dish-modal" class="btn btn-secondary btn-sm" style="position:absolute;top:14px;right:14px;background:rgba(12,11,10,0.85);">✕ Close</button>
    </div>
    <div style="padding:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;">
        <span class="pill pill-accent">${item.category}</span>
        <span class="diet-badge ${item.is_veg ? '' : 'nonveg'}"></span>
      </div>
      <h2 style="font-family:var(--font-display);font-size:1.7rem;margin-bottom:10px;">${item.name}</h2>
      <p style="color:var(--text-secondary);margin-bottom:18px;">${item.description}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:22px;">
        <span class="pill pill-gold">★ ${Number(item.rating).toFixed(1)} Rating</span>
        <span class="pill">⏱ ${item.prep_time_mins} mins prep</span>
        <span class="pill">🌶 ${item.spice_level}</span>
        <span class="pill">🔥 ${item.calories} kcal</span>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding-top:16px;border-top:1px solid var(--border);">
        <span style="font-family:var(--font-mono);font-size:1.45rem;font-weight:700;">${CraveApp.formatMoney(item.price)}</span>
        <button type="button" class="btn btn-primary" id="modal-add-btn">+ Add to Basket</button>
      </div>
    </div>
  `;

  backdrop.classList.add('open');
  document.getElementById('close-dish-modal')?.addEventListener('click', () => backdrop.classList.remove('open'));
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.remove('open');
  });
  document.getElementById('modal-add-btn')?.addEventListener('click', () => {
    CraveApp.addToCart(item, 1);
    backdrop.classList.remove('open');
  });
}

function initJourneySimulator() {
  const steps = document.querySelectorAll('#journey-steps .journey-step');
  steps.forEach((step) => {
    step.addEventListener('click', () => {
      const idx = Number(step.dataset.step);
      const data = JOURNEY_DATA[idx];
      steps.forEach((s) => s.classList.remove('active'));
      step.classList.add('active');

      document.getElementById('journey-badge').textContent = data.badge;
      document.getElementById('journey-title').textContent = data.title;
      document.getElementById('journey-desc').textContent = data.desc;
      document.getElementById('journey-fill').style.width = data.fill;
      document.getElementById('journey-sql-hint').textContent = data.sql;

      document.querySelectorAll('.route-node').forEach((node) => {
        node.classList.toggle('done', Number(node.dataset.node) <= idx);
      });
    });
  });
}

function initPromoCopyButtons() {
  document.querySelectorAll('[data-copy-promo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.copyPromo;
      localStorage.setItem('cravesphere_promo', code);
      if (navigator.clipboard) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      CraveApp.showToast(`Promo code ${code} saved for checkout!`, 'success');
    });
  });
}
