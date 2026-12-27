import { store, sb, loadAll, fmt, $, $$, toast, CONFIG, setGeminiKey } from './core.js?v=106';
import { dashboard, attendance, employees, sites, requests, reports, payroll, assistant, settings } from './views.js?v=106';

const VIEWS = { dashboard, attendance, employees, sites, requests, reports, payroll, assistant, settings };

/* ---------------- login ---------------- */
function initLogin() {
  const form = $('#login-form');
  const err = $('#login-error');
  const btn = $('#login-btn');
  $('#pw-toggle').onclick = () => {
    const p = $('#password');
    p.type = p.type === 'password' ? 'text' : 'password';
    $('#pw-toggle').textContent = p.type === 'password' ? 'إظهار' : 'إخفاء';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    err.hidden = true; btn.disabled = true; btn.textContent = 'بندخل…';
    try {
      await sb.signIn($('#email').value.trim(), $('#password').value);
      await boot();
    } catch (ex) {
      err.textContent = friendly(ex.message);
      err.hidden = false;
    } finally { btn.disabled = false; btn.textContent = 'دخول'; }
  };
  $('#demo-btn').onclick = async () => {
    store.demo = true;
    try { await boot(); } catch (ex) { toast('تعذر تشغيل النسخة التجريبية', true); }
  };
}

function friendly(msg) {
  const m = String(msg || '');
  if (/invalid login credentials|invalid_grant|Invalid login/i.test(m)) return 'البريد أو كلمة المرور غلط. جرب تاني أو استخدم «نسيت كلمة المرور» من التطبيق.';
  if (/email not confirmed/i.test(m)) return 'الحساب محتاج تأكيد الإيميل الأول.';
  if (/rate limit|too many/i.test(m)) return 'محاولات كتير — استنى شوية وجرب تاني.';
  return m || 'تعذر تسجيل الدخول';
}

/* ---------------- boot ---------------- */
async function boot() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#ver-label').textContent = 'إصدار ' + CONFIG.VERSION;
  $('#demo-banner').hidden = !store.demo;
  try {
    await loadAll();
  } catch (e) {
    if (e.message === 'NO_COMPANY') {
      $('#view').innerHTML = `<div class="card"><div class="card-h"><h3>الحساب مش مربوط بشركة</h3></div>
        <p class="muted" style="font-size:14px;line-height:1.9">الحساب ده موجود بس مش تابع لشركة على حضوري.
        افتح تطبيق حضوري على الموبايل وأنشئ شركة أو انضم بكود الشركة، وبعدها ارجع هنا.</p>
        <button class="btn btn-ghost btn-sm" style="margin-top:12px" onclick="localStorage.removeItem('hodory_console_session');location.reload()">تسجيل الخروج</button></div>`;
      return;
    }
    throw e;
  }
  const u = store.session?.user;
  $('#side-company').textContent = store.demo ? 'نسخة تجريبية' : (store.company?.name || '');
  $('#user-initial').textContent = (u?.email || 'م')[0].toUpperCase();
  $('#user-chip').title = u?.email || 'نسخة تجريبية';
  if (!location.hash) location.hash = '#/dashboard';
  render();
  startClock();
  startAutoRefresh();
}

/* ---------------- router ---------------- */
function currentView() {
  const key = (location.hash || '#/dashboard').replace('#/', '').split('?')[0];
  return VIEWS[key] ? key : 'dashboard';
}

function render() {
  const key = currentView();
  const v = VIEWS[key];
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === key));
  $('#page-title').textContent = v.title;
  $('#page-sub').textContent = typeof v.sub === 'function' ? v.sub() : (v.sub || '');
  const view = $('#view');
  try {
    view.innerHTML = v.html();
    v.mount && v.mount(view);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><p>حصل خطأ في عرض الصفحة: ${String(e.message)}</p></div>`;
  }
  const pending = store.requests.filter(r => (r.status || 'pending') === 'pending').length;
  const badge = $('#nav-req-badge');
  badge.hidden = !pending; badge.textContent = pending;
  $('#sidebar').classList.remove('open');
}

/* ---------------- clock + refresh ---------------- */
function startClock() {
  const tick = () => { const d = new Date(); $('#clock').textContent = fmt.timeSec(d); };
  tick(); clearInterval(startClock._t); startClock._t = setInterval(tick, 1000);
}

function startAutoRefresh() {
  clearInterval(startAutoRefresh._t);
  startAutoRefresh._t = setInterval(async () => {
    if (document.hidden) return;
    try { await loadAll(); render(); } catch (_) {}
  }, 60000);
}

async function refreshNow(silent) {
  try {
    await loadAll(); render();
    if (!silent) toast('تم تحديث البيانات');
  } catch (e) { if (!silent) toast('تعذر التحديث: ' + e.message, true); }
}

/* ---------------- wire shell ---------------- */
function initShell() {
  $$('.nav-item').forEach(b => b.onclick = () => { location.hash = '#/' + b.dataset.view; });
  window.addEventListener('hashchange', render);
  $('#refresh-btn').onclick = () => refreshNow(false);
  $('#menu-btn').onclick = () => $('#sidebar').classList.toggle('open');
  $('#logout-btn').onclick = async () => {
    await sb.signOut();
    store.demo = false;
    location.hash = '';
    location.reload();
  };
  document.addEventListener('rerender', render);
  document.addEventListener('data-changed', () => refreshNow(true));
}

/* ---------------- start ---------------- */
initLogin();
initShell();
if (sb.restore()) {
  boot().catch(async () => {
    await sb.signOut();
    $('#login').hidden = false; $('#app').hidden = true;
  });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
