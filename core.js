// ===== Hodory Golopal Console — core =====
export const CONFIG = {
  SUPABASE_URL: 'https://ewhalzrayidokghwlzlz.supabase.co',
  SUPABASE_KEY: 'sb_publishable_Q8uPcQXme4GmEiJAhoibNQ_uqf0sxsm',
  VERSION: '1.0.4',
  STORE: 'zecom8783-coder.github.io'
};

const LS = {
  session: 'hodory_console_session',
  gemini: 'hodory_console_gemini_key',
  demo: 'hodory_console_demo'
};

export const store = {
  session: null,
  demo: false,
  company: null,
  member: null,
  sites: [],
  workers: [],
  punches: [],
  requests: [],
  shifts: [],
  activity: [],
  loadedAt: null,
  geminiKey: localStorage.getItem(LS.gemini) || ''
};

export function setGeminiKey(k) {
  store.geminiKey = k || '';
  if (k) localStorage.setItem(LS.gemini, k); else localStorage.removeItem(LS.gemini);
}

/* ---------------- Supabase client ---------------- */
const authHeaders = () => ({
  'apikey': CONFIG.SUPABASE_KEY,
  'Authorization': 'Bearer ' + (store.session?.access_token || CONFIG.SUPABASE_KEY),
  'Content-Type': 'application/json'
});

export const sb = {
  async signIn(email, password) {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'apikey': CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'تعذر تسجيل الدخول');
    const session = {
      access_token: j.access_token, refresh_token: j.refresh_token,
      expires_at: Date.now() + (j.expires_in || 3600) * 1000,
      user: j.user
    };
    store.session = session;
    localStorage.setItem(LS.session, JSON.stringify(session));
    return session;
  },

  async refresh() {
    if (!store.session?.refresh_token) throw new Error('انتهت الجلسة');
    const r = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'apikey': CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: store.session.refresh_token })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('انتهت الجلسة، سجّل الدخول من جديد');
    store.session = {
      access_token: j.access_token, refresh_token: j.refresh_token,
      expires_at: Date.now() + (j.expires_in || 3600) * 1000,
      user: j.user || store.session.user
    };
    localStorage.setItem(LS.session, JSON.stringify(store.session));
    return store.session;
  },

  async signOut() {
    try {
      await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: authHeaders() });
    } catch (_) {}
    store.session = null;
    localStorage.removeItem(LS.session);
  },

  restore() {
    try {
      const s = JSON.parse(localStorage.getItem(LS.session) || 'null');
      if (s?.access_token) { store.session = s; return true; }
    } catch (_) {}
    return false;
  },

  async rest(path, { method = 'GET', body, prefer } = {}, retry = true) {
    if (store.demo) throw new Error('demo');
    if (store.session && store.session.expires_at && Date.now() > store.session.expires_at - 60000) {
      try { await sb.refresh(); } catch (_) {}
    }
    const headers = authHeaders();
    if (prefer) headers['Prefer'] = prefer;
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, {
      method, headers, body: body ? JSON.stringify(body) : undefined
    });
    if (r.status === 401 && retry) {
      try { await sb.refresh(); return sb.rest(path, { method, body, prefer }, false); }
      catch (e) { throw new Error('انتهت الجلسة، سجل الدخول من جديد'); }
    }
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!r.ok) {
      const msg = data?.message || data?.hint || 'خطأ في الاتصال بالخادم';
      const err = new Error(msg); err.status = r.status; err.detail = data; throw err;
    }
    return data;
  },

  async rpc(fn, args) {
    return sb.rest('rpc/' + fn, { method: 'POST', body: args });
  }
};

/* ---------------- load everything ---------------- */
export async function loadAll() {
  if (store.demo) { const { demoData } = await import('./demo.js'); demoData(store); store.loadedAt = new Date(); return; }
  const uid = store.session.user.id;
  const mem = await sb.rest(`members?select=company_id,role,worker_id,hr_admin,partner,companies(id,name,join_code,prefs,ai_enabled)&user_id=eq.${uid}&limit=1`);
  if (!mem || !mem.length) throw new Error('NO_COMPANY');
  store.member = mem[0];
  store.company = mem[0].companies;
  const cid = store.company.id;
  const [sites, workers, requests, shifts] = await Promise.all([
    sb.rest(`sites?select=*&company_id=eq.${cid}&deleted=eq.false&limit=500`),
    sb.rest(`workers?select=*&company_id=eq.${cid}&deleted=eq.false&limit=2000`),
    sb.rest(`requests?select=*&company_id=eq.${cid}&order=created_at.desc&limit=1000`),
    sb.rest(`shifts?select=*&company_id=eq.${cid}&deleted=eq.false&limit=2000`).catch(() => [])
  ]);
  const since = new Date(Date.now() - 75 * 864e5).toISOString();
  const punches = await sb.rest(`punches?select=*&company_id=eq.${cid}&ts=gte.${since}&order=ts.desc&limit=5000`);
  store.sites = sites || [];
  store.workers = workers || [];
  store.requests = requests || [];
  store.shifts = shifts || [];
  store.punches = punches || [];
  store.activity = [];
  store.loadedAt = new Date();
}

/* ---------------- formatting ---------------- */
const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const AR_DAYS = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

export const fmt = {
  pad: n => String(n).padStart(2, '0'),
  dateKey(d) { const x = new Date(d); return `${x.getFullYear()}-${fmt.pad(x.getMonth() + 1)}-${fmt.pad(x.getDate())}`; },
  time(d) { const x = new Date(d); return `${fmt.pad(x.getHours())}:${fmt.pad(x.getMinutes())}`; },
  timeSec(d) { const x = new Date(d); return `${fmt.pad(x.getHours())}:${fmt.pad(x.getMinutes())}:${fmt.pad(x.getSeconds())}`; },
  dayMonth(d) { const x = new Date(d); return `${x.getDate()} ${AR_MONTHS[x.getMonth()]}`; },
  fullDate(d) { const x = new Date(d); return `${AR_DAYS[x.getDay()]} ${x.getDate()} ${AR_MONTHS[x.getMonth()]} ${x.getFullYear()}`; },
  monthLabel(ym) { const [y, m] = ym.split('-'); return `${AR_MONTHS[+m - 1]} ${y}`; },
  weekday(d) { return AR_DAYS[new Date(d).getDay()]; },
  dur(mins) {
    if (mins == null || isNaN(mins)) return '—';
    const m = Math.max(0, Math.round(mins));
    const h = Math.floor(m / 60), mm = m % 60;
    return h ? `${h}س ${fmt.pad(mm)}د` : `${mm}د`;
  },
  hours(mins) { return (Math.round((mins / 60) * 10) / 10).toFixed(1); },
  money(n, plus) {
    if (n == null || isNaN(n)) return '—';
    const v = Math.round(n);
    const neg = v < 0;
    const sign = neg ? '\u2212' : (plus && v > 0 ? '+' : '');
    const body = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(Math.abs(v)) + ' ج';
    return `<span class="mny${neg ? ' neg' : ''}"><i>${sign}</i><bdi dir="ltr">${body}</bdi></span>`;
  },
  num(n) { return new Intl.NumberFormat('ar-EG').format(n ?? 0); },
  initials(name) { const p = (name || '؟').trim().split(/\s+/); return (p[0]?.[0] || '؟') + (p[1]?.[0] || ''); }
};

export const REQ_KIND = {
  leave: 'إجازة', annual: 'إجازة سنوية', casual: 'إجازة عارضة', sick: 'إجازة مرضية',
  permission: 'إذن', mission: 'مأمورية', overtime: 'وقت إضافي', wfh: 'شغل من البيت',
  advance: 'سلفة', advance_request: 'سلفة', salary: 'مرتب', other: 'طلب'
};
export const REQ_STATUS = {
  pending: { t: 'معلّق', c: 'warn' }, accepted: { t: 'مقبول', c: 'ok' },
  approved: { t: 'مقبول', c: 'ok' }, rejected: { t: 'مرفوض', c: 'bad' },
  refused: { t: 'مرفوض', c: 'bad' }, declined: { t: 'مرفوض', c: 'bad' }
};

/* ---------------- helpers ---------------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg, isErr = false, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast' + (isErr ? ' err' : ''); t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}

export function modal({ title, body, footer, width }) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-back"><div class="modal" ${width ? `style="max-width:${width}px"` : ''}>
    <header><h3>${esc(title)}</h3><button data-close aria-label="إغلاق">×</button></header>
    <div class="body">${body}</div>
    ${footer ? `<footer>${footer}</footer>` : ''}
  </div></div>`;
  const back = root.firstElementChild;
  const close = () => { root.innerHTML = ''; };
  back.addEventListener('click', e => { if (e.target === back) close(); });
  root.querySelector('[data-close]').onclick = close;
  return { root, close };
}

export function drawer({ title, subtitle, body }) {
  const root = $('#drawer-root');
  root.innerHTML = `<div class="modal-back" style="display:block"><div class="drawer">
    <header><div><h3 style="font-size:16px;font-weight:800">${esc(title)}</h3>
      ${subtitle ? `<p class="small muted" style="margin-top:2px">${esc(subtitle)}</p>` : ''}</div>
      <button data-close aria-label="إغلاق">×</button></header>
    <div class="body">${body}</div></div></div>`;
  const back = root.firstElementChild;
  const close = () => { root.innerHTML = ''; };
  back.addEventListener('click', e => { if (e.target === back) close(); });
  root.querySelector('[data-close]').onclick = close;
  return { root, close };
}

/* ---------------- punch analysis ---------------- */
export function workerName(id) {
  const w = store.workers.find(x => x.id === id);
  return w ? w.name : 'موظف محذوف';
}
export function workerById(id) { return store.workers.find(x => x.id === id); }
export function siteName(id) {
  if (!id) return '—';
  const s = store.sites.find(x => x.id === id);
  return s ? s.name : '—';
}

// Build sessions: [{worker_id, day, inTs, outTs, site_id, mins, lateMin}]
export function buildSessions(punches = store.punches) {
  const byKey = new Map();
  for (const p of punches) {
    const d = new Date(p.ts);
    const day = fmt.dateKey(d);
    const key = p.worker_id + '|' + day;
    if (!byKey.has(key)) byKey.set(key, { worker_id: p.worker_id, day, punches: [] });
    byKey.get(key).punches.push(p);
  }
  const out = [];
  for (const { worker_id, day, punches: list } of byKey.values()) {
    list.sort((a, b) => new Date(a.ts) - new Date(b.ts));
    let open = null;
    for (const p of list) {
      if (p.type === 'in' || p.type === 'checkin') {
        if (open) { out.push(makeSession(worker_id, day, open, null)); }
        open = p;
      } else {
        out.push(makeSession(worker_id, day, open, p));
        open = null;
      }
    }
    if (open) out.push(makeSession(worker_id, day, open, null));
  }
  return out.sort((a, b) => new Date(b.inTs || b.outTs) - new Date(a.inTs || a.outTs));
}
function makeSession(worker_id, day, inP, outP) {
  const inTs = inP?.ts || null, outTs = outP?.ts || null;
  const mins = inTs && outTs ? Math.round((new Date(outTs) - new Date(inTs)) / 60000) : null;
  return {
    worker_id, day, inTs, outTs, mins,
    site_id: inP?.site_id || outP?.site_id || null,
    open: !!inTs && !outTs
  };
}

export function shiftFor(workerId, siteId) {
  // worker-specific shift wins, else site shift fields
  const w = store.shifts.find(s => s.worker_id === workerId);
  if (w) return { start: w.starts_at, end: w.ends_at, grace: w.grace_minutes || 0 };
  const s = store.sites.find(x => x.id === siteId);
  if (s?.shift_start) return { start: s.shift_start, end: s.shift_end, grace: s.shift_grace || 0 };
  return { start: '09:00', end: '17:00', grace: 15 };
}
export function lateMinutes(session) {
  if (!session.inTs) return 0;
  const sh = shiftFor(session.worker_id, session.site_id);
  const [h, m] = String(sh.start).split(':').map(Number);
  const d = new Date(session.inTs);
  const start = new Date(d); start.setHours(h, m, 0, 0);
  const diff = Math.round((d - start) / 60000) - (sh.grace || 0);
  return diff > 0 ? diff : 0;
}

export function monthKey(d = new Date()) { return `${d.getFullYear()}-${fmt.pad(d.getMonth() + 1)}`; }
export function daysInMonth(ym) { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); }
export function isWeekend(d) { const w = new Date(d).getDay(); return w === 5 || w === 6; } // الجمعة والسبت
