/* ==========================================================================
   CraveSphere Payment & Order Confirmation Logic
   ========================================================================== */

let selectedMethod = 'UPI';
let checkoutPromo = localStorage.getItem('cravesphere_promo') || '';
let confirmedOrder = null;

document.addEventListener('DOMContentLoaded', () => {
  CraveApp.initShell('payment');

  const cart = CraveApp.getCart();
  const token = CraveApp.getToken();
  const gate = document.getElementById('payment-gate');
  const workspace = document.getElementById('checkout-workspace');

  if (!token) {
    workspace.style.display = 'none';
    gate.style.display = 'block';
    gate.innerHTML = `
      <div class="panel" style="max-width:560px;margin:20px auto;text-align:center;">
        <div style="font-size:2.5rem;margin-bottom:10px;">🔐</div>
        <h2 style="justify-content:center;">Sign In Required to Checkout</h2>
        <p style="color:var(--text-secondary);margin-bottom:20px;">
          Every order and payment is linked to your MySQL customer record. Log in or register to confirm your order.
        </p>
        <div style="display:flex;gap:12px;justify-content:center;">
          <a href="login.html?next=payment.html" class="btn btn-primary">Login →</a>
          <a href="register.html?next=payment.html" class="btn btn-secondary">Register</a>
        </div>
      </div>
    `;
    return;
  }

  if (cart.length === 0) {
    workspace.style.display = 'none';
    gate.style.display = 'block';
    gate.innerHTML = `
      <div class="panel" style="max-width:560px;margin:20px auto;text-align:center;">
        <div style="font-size:2.5rem;margin-bottom:10px;">🛒</div>
        <h2 style="justify-content:center;">Your Basket Is Empty</h2>
        <p style="color:var(--text-secondary);margin-bottom:20px;">Add delicious dishes from our menu before proceeding to payment.</p>
        <a href="order.html" class="btn btn-primary">Browse Menu →</a>
      </div>
    `;
    return;
  }

  hydrateCustomerAddress();
  initMethodTabs();
  initVirtualCardPreview();
  bindCheckoutActions();
  renderCheckoutSummary();
});

function hydrateCustomerAddress() {
  const user = CraveApp.getUser();
  if (user) {
    const addr = [user.address, user.city, user.pincode].filter(Boolean).join(', ');
    document.getElementById('pay-address').value = addr;
    document.getElementById('card-holder-input').value = user.full_name || 'Aniket Kumar';
    document.getElementById('card-preview-name').textContent = (user.full_name || 'ANIKET KUMAR').toUpperCase();
  }
}

function initMethodTabs() {
  document.querySelectorAll('#payment-method-tabs .method-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      selectedMethod = tab.dataset.method;
      document.querySelectorAll('#payment-method-tabs .method-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.method-pane').forEach((p) => p.classList.remove('active'));
      document.getElementById(`pane-${selectedMethod}`)?.classList.add('active');
    });
  });
}

function initVirtualCardPreview() {
  const card3d = document.getElementById('virtual-card-3d');
  const numIn = document.getElementById('card-number-input');
  const nameIn = document.getElementById('card-holder-input');
  const expIn = document.getElementById('card-exp-input');
  const cvvIn = document.getElementById('card-cvv-input');

  numIn?.addEventListener('input', () => {
    const digits = numIn.value.replace(/\D/g, '').slice(0, 16);
    numIn.value = digits.replace(/(.{4})/g, '$1 ').trim();
    const last4 = digits.slice(-4) || '4242';
    document.getElementById('card-preview-num').textContent = `•••• •••• •••• ${last4}`;
  });

  nameIn?.addEventListener('input', () => {
    document.getElementById('card-preview-name').textContent = (nameIn.value || 'CARDHOLDER').toUpperCase();
  });

  expIn?.addEventListener('input', () => {
    document.getElementById('card-preview-exp').textContent = expIn.value || 'MM/YY';
  });

  cvvIn?.addEventListener('focus', () => card3d?.classList.add('flipped'));
  cvvIn?.addEventListener('blur', () => card3d?.classList.remove('flipped'));
  cvvIn?.addEventListener('input', () => {
    document.getElementById('card-preview-cvv').textContent = `CVV: ${cvvIn.value || '•••'}`;
  });
}

async function renderCheckoutSummary() {
  const cart = CraveApp.getCart();
  const listEl = document.getElementById('pay-items-list');
  listEl.innerHTML = cart
    .map(
      (i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.88rem;">
        <span>${i.name} × ${i.quantity}</span>
        <span style="font-family:var(--font-mono);">${CraveApp.formatMoney(i.price * i.quantity)}</span>
      </div>
    `
    )
    .join('');

  const promoIn = document.getElementById('pay-promo-input');
  if (checkoutPromo && promoIn && !promoIn.value) {
    promoIn.value = checkoutPromo;
  }

  const subtotal = CraveApp.getCartSubtotal();
  if (checkoutPromo) {
    try {
      const res = await CraveApp.apiFetch('/promo/validate', {
        method: 'POST',
        body: JSON.stringify({ subtotal, promo_code: checkoutPromo }),
      });
      paintTotals(res.totals);
      return;
    } catch {
      checkoutPromo = '';
    }
  }

  const deliveryFee = subtotal >= 499 ? 0 : 39;
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  paintTotals({
    subtotal,
    discount_amount: 0,
    tax_amount: tax,
    delivery_fee: deliveryFee,
    total_amount: subtotal + tax + deliveryFee,
  });
}

function paintTotals(t) {
  document.getElementById('pay-subtotal').textContent = CraveApp.formatMoney(t.subtotal);
  document.getElementById('pay-discount').textContent = `-${CraveApp.formatMoney(t.discount_amount)}`;
  document.getElementById('pay-tax').textContent = CraveApp.formatMoney(t.tax_amount);
  document.getElementById('pay-delivery').textContent = t.delivery_fee === 0 ? 'FREE' : CraveApp.formatMoney(t.delivery_fee);
  document.getElementById('pay-total').textContent = CraveApp.formatMoney(t.total_amount);
  const btn = document.getElementById('confirm-pay-btn');
  if (btn) btn.textContent = `Confirm Order & Pay ${CraveApp.formatMoney(t.total_amount)} →`;
}

function bindCheckoutActions() {
  document.getElementById('pay-apply-promo')?.addEventListener('click', () => {
    checkoutPromo = document.getElementById('pay-promo-input').value.trim().toUpperCase();
    localStorage.setItem('cravesphere_promo', checkoutPromo);
    renderCheckoutSummary();
  });

  document.getElementById('confirm-pay-btn')?.addEventListener('click', submitOrderAndPay);
}

async function submitOrderAndPay() {
  const alertBox = document.getElementById('pay-alert');
  const btn = document.getElementById('confirm-pay-btn');
  alertBox.classList.remove('show');

  const delivery_address = document.getElementById('pay-address').value.trim();
  const delivery_instructions = document.getElementById('pay-instructions').value.trim();
  const cart = CraveApp.getCart();

  if (delivery_address.length < 5) {
    alertBox.textContent = 'Please enter a valid delivery address.';
    alertBox.className = 'alert-banner error show';
    return;
  }

  let payment_details = {};
  if (selectedMethod === 'UPI') {
    payment_details = { upi_id: document.getElementById('upi-id-input').value.trim() || 'user@upi' };
  } else if (selectedMethod === 'CARD') {
    payment_details = {
      card_holder: document.getElementById('card-holder-input').value.trim(),
      card_number: document.getElementById('card-number-input').value.trim(),
    };
  } else if (selectedMethod === 'NETBANKING') {
    payment_details = { bank_name: document.getElementById('netbank-select').value };
  }

  btn.disabled = true;
  btn.textContent = 'Recording Order in MySQL...';

  try {
    const res = await CraveApp.apiFetch('/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: cart.map((c) => ({ item_id: c.item_id, quantity: c.quantity })),
        delivery_address,
        delivery_instructions,
        promo_code: checkoutPromo || null,
        payment_method: selectedMethod,
        payment_details,
      }),
    });

    confirmedOrder = res.order;
    CraveApp.clearCart();
    CraveApp.showToast('Order & payment saved to MySQL!', 'success');
    renderConfirmationReceipt(confirmedOrder);
  } catch (err) {
    alertBox.textContent = err.message;
    alertBox.className = 'alert-banner error show';
    btn.disabled = false;
    renderCheckoutSummary();
  }
}

function renderConfirmationReceipt(order) {
  document.getElementById('checkout-workspace').style.display = 'none';
  const box = document.getElementById('order-confirmation-view');
  box.style.display = 'block';

  const stages = ['PLACED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  const currentIdx = stages.indexOf(order.order_status);

  box.innerHTML = `
    <div class="receipt-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:14px;padding-bottom:20px;border-bottom:1px solid var(--border);">
        <div>
          <span class="pill pill-green">✓ ORDER CONFIRMED IN MYSQL</span>
          <h2 style="font-family:var(--font-display);font-size:2rem;margin-top:10px;">Thank You for Your Order!</h2>
          <p style="color:var(--text-secondary);font-size:0.9rem;">Estimated arrival in <strong>${order.estimated_delivery_mins} mins</strong></p>
        </div>
        <div style="text-align:right;font-family:var(--font-mono);font-size:0.85rem;">
          <div>Order #: <strong style="color:var(--gold);">${order.order_number}</strong></div>
          <div>Txn Ref: <strong>${order.payment.transaction_ref}</strong></div>
          <div>Payment: <span class="pill ${order.payment.payment_status === 'SUCCESS' ? 'pill-green' : 'pill-gold'}">${order.payment.payment_status}</span></div>
        </div>
      </div>

      <div class="tracker-steps">
        <div class="tracker-step ${currentIdx >= 0 ? 'done' : ''}">📝<br>Order Placed</div>
        <div class="tracker-step ${currentIdx >= 1 ? 'done' : ''}">👨‍🍳<br>Preparing</div>
        <div class="tracker-step ${currentIdx >= 2 ? 'done' : ''}">🛵<br>Out for Delivery</div>
        <div class="tracker-step ${currentIdx >= 3 ? 'done' : ''}">🎉<br>Delivered</div>
      </div>

      <div style="margin:20px 0;padding:16px;border-radius:var(--radius-md);background:rgba(255,255,255,0.03);border:1px solid var(--border);">
        <div style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:4px;">Delivering To:</div>
        <div style="font-weight:700;">${order.delivery_address}</div>
        <div style="font-size:0.84rem;color:var(--text-secondary);margin-top:6px;">Method: ${order.payment.payment_details_masked}</div>
      </div>

      <h4 style="margin-bottom:10px;">Itemized Receipt</h4>
      <div style="display:flex;flex-direction:column;gap:8px;padding-bottom:16px;border-bottom:1px solid var(--border);">
        ${order.items
          .map(
            (item) => `
            <div style="display:flex;justify-content:space-between;font-size:0.9rem;">
              <span>${item.item_name} × ${item.quantity}</span>
              <span style="font-family:var(--font-mono);">${CraveApp.formatMoney(item.line_total)}</span>
            </div>
          `
          )
          .join('')}
      </div>

      <div style="padding-top:14px;display:flex;flex-direction:column;gap:6px;font-size:0.9rem;">
        <div style="display:flex;justify-content:space-between;color:var(--text-secondary);"><span>Subtotal</span><span>${CraveApp.formatMoney(order.subtotal)}</span></div>
        <div style="display:flex;justify-content:space-between;color:var(--veg);"><span>Discount</span><span>-${CraveApp.formatMoney(order.discount_amount)}</span></div>
        <div style="display:flex;justify-content:space-between;color:var(--text-secondary);"><span>GST (5%)</span><span>${CraveApp.formatMoney(order.tax_amount)}</span></div>
        <div style="display:flex;justify-content:space-between;color:var(--text-secondary);"><span>Delivery Fee</span><span>${order.delivery_fee === 0 ? 'FREE' : CraveApp.formatMoney(order.delivery_fee)}</span></div>
        <div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.15rem;padding-top:8px;border-top:1px solid var(--border-strong);">
          <span>Amount Paid</span><span style="color:var(--gold);font-family:var(--font-mono);">${CraveApp.formatMoney(order.total_amount)}</span>
        </div>
      </div>

      <div class="no-print" style="display:flex;gap:12px;flex-wrap:wrap;margin-top:24px;">
        <button type="button" class="btn btn-secondary btn-sm" id="simulate-stage-btn" ${currentIdx >= 3 ? 'disabled' : ''}>
          ⚡ Simulate Next Delivery Stage
        </button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="window.print()">🖨️ Print Invoice</button>
        <a href="orders.html" class="btn btn-primary btn-sm">View All My Orders →</a>
      </div>
    </div>
  `;

  document.getElementById('simulate-stage-btn')?.addEventListener('click', async () => {
    try {
      const updated = await CraveApp.apiFetch(`/orders/${order.order_id}/advance`, { method: 'POST' });
      order.order_status = updated.order_status;
      if (updated.order_status === 'DELIVERED' && order.payment.payment_method === 'COD') {
        order.payment.payment_status = 'SUCCESS';
      }
      CraveApp.showToast(`Order status updated to ${updated.order_status}`, 'success');
      renderConfirmationReceipt(order);
    } catch (err) {
      CraveApp.showToast(err.message, 'error');
    }
  });
}
