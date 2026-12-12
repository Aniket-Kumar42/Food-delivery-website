/* ==========================================================================
   CraveSphere Auth Logic (Login & Register)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  CraveApp.initShell('auth');
  initPasswordToggles();
  initPasswordStrength();
  initRegisterForm();
  initLoginForm();
});

function getNextTarget() {
  const params = new URLSearchParams(window.location.search);
  return params.get('next') || 'order.html';
}

function showAuthAlert(msg, type = 'error') {
  const el = document.getElementById('auth-alert');
  if (!el) return;
  el.textContent = msg;
  el.className = `alert-banner ${type} show`;
}

function initPasswordToggles() {
  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.togglePw);
      if (!target) return;
      const isHidden = target.type === 'password';
      target.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? 'Hide' : 'Show';
    });
  });
}

function initPasswordStrength() {
  const input = document.getElementById('reg-password');
  const bar = document.getElementById('pw-strength-fill');
  if (!input || !bar) return;

  input.addEventListener('input', () => {
    const val = input.value;
    let score = 0;
    if (val.length >= 6) score += 30;
    if (/[A-Z]/.test(val)) score += 25;
    if (/[0-9]/.test(val)) score += 25;
    if (/[^A-Za-z0-9]/.test(val)) score += 20;

    bar.style.width = `${score}%`;
    bar.style.background =
      score < 40 ? '#ef4444' : score < 75 ? '#ffb020' : '#10b981';
  });
}

function initRegisterForm() {
  const form = document.getElementById('register-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('register-submit-btn');

    const full_name = document.getElementById('reg-name').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const address = document.getElementById('reg-address').value.trim();
    const city = document.getElementById('reg-city').value.trim();
    const pincode = document.getElementById('reg-pincode').value.trim();
    const password = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-confirm').value;

    if (password !== confirm) {
      showAuthAlert('Passwords do not match.');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Creating MySQL Account...';

    try {
      const data = await CraveApp.apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ full_name, phone, email, address, city, pincode, password }),
      });
      CraveApp.setAuth(data.token, data.customer);
      showAuthAlert('Account created! Redirecting...', 'success');
      CraveApp.showToast(`Welcome, ${data.customer.full_name}!`, 'success');
      setTimeout(() => {
        window.location.href = getNextTarget();
      }, 650);
    } catch (err) {
      showAuthAlert(err.message);
      btn.disabled = false;
      btn.textContent = 'Register & Continue →';
    }
  });
}

function initLoginForm() {
  const form = document.getElementById('login-form');
  if (!form) return;

  document.getElementById('fill-demo-btn')?.addEventListener('click', () => {
    document.getElementById('login-email').value = 'demo@cravesphere.com';
    document.getElementById('login-password').value = 'Demo@123';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-submit-btn');
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    btn.disabled = true;
    btn.textContent = 'Verifying Credentials...';

    try {
      const data = await CraveApp.apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      CraveApp.setAuth(data.token, data.customer);
      showAuthAlert('Signed in! Redirecting...', 'success');
      CraveApp.showToast(`Welcome back, ${data.customer.full_name}!`, 'success');
      setTimeout(() => {
        window.location.href = getNextTarget();
      }, 550);
    } catch (err) {
      showAuthAlert(err.message);
      btn.disabled = false;
      btn.textContent = 'Sign In to CraveSphere →';
    }
  });
}
