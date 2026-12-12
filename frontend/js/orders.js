/* ==========================================================================
   CraveSphere Customer Order History & Live Status Tracker
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  CraveApp.initShell('orders');
  loadOrders();
});

async function loadOrders() {
  const container = document.getElementById('orders-container');
  if (!container) return;

  if (!CraveApp.getToken()) {
    container.innerHTML = `
      <div style="background:var(--bg-secondary);border:1px solid var(--border-strong);border-radius:var(--radius-lg);padding:38px;text-align:center;">
        <h3 style="margin-bottom:8px;">Sign In to View Your Orders</h3>
        <p style="color:var(--text-secondary);margin-bottom:18px;">Your past orders and payment transactions are stored in your MySQL customer account.</p>
        <a href="login.html?next=orders.html" class="btn btn-primary">Login →</a>
      </div>
    `;
    return;
  }

  try {
    const data = await CraveApp.apiFetch('/orders');
    const orders = data.orders || [];

    if (orders.length === 0) {
      container.innerHTML = `
        <div style="background:var(--bg-secondary);border:1px solid var(--border-strong);border-radius:var(--radius-lg);padding:42px;text-align:center;">
          <div style="font-size:2.4rem;margin-bottom:8px;">📦</div>
          <h3>No orders placed yet</h3>
          <p style="color:var(--text-secondary);margin:8px 0 18px;">Explore our freshly prepared menu and place your first order.</p>
          <a href="order.html" class="btn btn-primary">Explore Menu →</a>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map((order) => renderOrderCard(order)).join('');

    container.querySelectorAll('[data-advance-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await CraveApp.apiFetch(`/orders/${btn.dataset.advanceId}/advance`, { method: 'POST' });
          CraveApp.showToast(`Order moved to ${res.order_status}`, 'success');
          loadOrders();
        } catch (err) {
          CraveApp.showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="alert-banner error show">${err.message}</div>`;
  }
}

function renderOrderCard(o) {
  const statusPill = o.order_status === 'DELIVERED' ? 'pill-green' : 'pill-gold';
  const payPill = o.payment_status === 'SUCCESS' ? 'pill-green' : 'pill-accent';
  const dateStr = new Date(o.created_at).toLocaleString();

  return `
    <article style="background:var(--bg-secondary);border:1px solid var(--border-strong);border-radius:var(--radius-lg);padding:24px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--border);">
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="font-family:var(--font-mono);font-size:1.05rem;color:var(--gold);">${o.order_number}</strong>
            <span class="pill ${statusPill}">${o.order_status}</span>
            <span class="pill ${payPill}">Payment: ${o.payment_status}</span>
          </div>
          <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:6px;">
            Placed on ${dateStr} • Txn: <span style="font-family:var(--font-mono);">${o.transaction_ref || 'N/A'}</span>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-family:var(--font-mono);font-size:1.25rem;font-weight:800;">${CraveApp.formatMoney(o.total_amount)}</div>
          <div style="font-size:0.8rem;color:var(--text-secondary);">${o.payment_details_masked || o.payment_method}</div>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:12px;padding:16px 0;">
        ${(o.items || [])
          .map(
            (i) => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:12px;background:var(--bg-card);border:1px solid var(--border);">
              ${i.image_url ? `<img src="${i.image_url}" alt="${i.item_name}" style="width:42px;height:42px;border-radius:8px;object-fit:cover;">` : ''}
              <div>
                <div style="font-size:0.88rem;font-weight:700;">${i.item_name}</div>
                <div style="font-size:0.78rem;color:var(--text-secondary);font-family:var(--font-mono);">Qty ${i.quantity} • ${CraveApp.formatMoney(i.line_total)}</div>
              </div>
            </div>
          `
          )
          .join('')}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding-top:12px;border-top:1px solid var(--border);">
        <span style="font-size:0.84rem;color:var(--text-secondary);">📍 ${o.delivery_address}</span>
        ${
          o.order_status !== 'DELIVERED'
            ? `<button type="button" class="btn btn-secondary btn-sm" data-advance-id="${o.order_id}">⚡ Advance Delivery Stage</button>`
            : `<span style="color:#34d399;font-size:0.84rem;font-weight:700;">✓ Completed</span>`
        }
      </div>
    </article>
  `;
}
