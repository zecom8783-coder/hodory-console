import { store, sb, fmt, esc, $, $$, toast, modal, drawer, workerName, workerById, siteName,
  buildSessions, lateMinutes, shiftFor, monthKey, daysInMonth, isWeekend, REQ_KIND, REQ_STATUS, CONFIG, setGeminiKey } from './core.js?v=108';

const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
const dt = s => s ? String(s).split('-').reverse().join('/') : '—';
const pill = (t, c) => `<span class="pill ${c}">${esc(t)}</span>`;
const avatar = (n) => `<span class="avatar">${esc(fmt.initials(n))}</span>`;

function emptyState(msg, icon = '📭') {
  return `<div class="empty"><div style="font-size:30px;margin-bottom:8px">${icon}</div>${esc(msg)}</div>`;
}

function csvDownload(filename, rows) {
  const csv = rows.map(r => r.map(c => {
    const s = String(c ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* =====================================================================
   DASHBOARD
   ===================================================================== */
export const dashboard = {
  title: 'الرئيسية', sub: () => 'الحضور لحظة بلحظة على كل مواقعك',
  html() {
    const today = fmt.dateKey(new Date());
    const sessions = buildSessions().filter(s => s.day === today);
    const open = sessions.filter(s => s.open);
    const done = sessions.filter(s => !s.open && s.outTs);
    const late = sessions.filter(s => lateMinutes(s) > 0);
    const active = store.workers.filter(w => w.active !== false && !w.deleted);
    const seen = new Set(sessions.map(s => s.worker_id));
    const absent = isWeekend(new Date()) ? 0 : active.filter(w => !seen.has(w.id)).length;
    const pending = store.requests.filter(r => (r.status || 'pending') === 'pending');

    // 7-day chart
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = fmt.dateKey(d);
      const cnt = new Set(store.punches.filter(p => fmt.dateKey(p.ts) === key).map(p => p.worker_id)).size;
      days.push({ d, key, cnt });
    }
    const max = Math.max(1, ...days.map(x => x.cnt));

    // per site
    const perSite = store.sites.map(s => ({
      s, now: open.filter(o => o.site_id === s.id).length,
      today: new Set(sessions.filter(x => x.site_id === s.id).map(x => x.worker_id)).size,
      staff: active.filter(w => w.site_id === s.id).length
    })).sort((a, b) => b.now - a.now);

    const openRows = open.sort((a, b) => new Date(a.inTs) - new Date(b.inTs)).map(s => {
      const w = workerById(s.worker_id);
      const mins = Math.round((Date.now() - new Date(s.inTs)) / 60000);
      return `<tr>
        <td><div class="name-cell">${avatar(w?.name)}<div><div>${esc(w?.name || '—')}</div>
          <div class="small muted">كود ${esc(w?.code || '—')} · ${esc(w?.trade || '')}</div></div></div></td>
        <td>${esc(siteName(s.site_id))}</td>
        <td class="num">${fmt.time(s.inTs)}</td>
        <td class="num">${fmt.dur(mins)}</td>
        <td>${lateMinutes(s) > 0 ? pill('متأخر ' + lateMinutes(s) + 'د', 'warn') : pill('في الموعد', 'ok')}</td>
      </tr>`;
    }).join('');

    return `
    <div class="kpis">
      <div class="kpi green"><span class="lbl">حاضرون الآن</span><span class="val">${fmt.num(open.length)}</span>
        <span class="foot">من ${fmt.num(active.length)} موظف نشط</span></div>
      <div class="kpi blue"><span class="lbl">انصرفوا اليوم</span><span class="val">${fmt.num(done.length)}</span>
        <span class="foot">${fmt.num(new Set(done.map(d => d.worker_id)).size)} موظف سجّل انصراف</span></div>
      <div class="kpi amber"><span class="lbl">متأخرون اليوم</span><span class="val">${fmt.num(late.length)}</span>
        <span class="foot">${late.length ? 'أقصى تأخير ' + Math.max(...late.map(lateMinutes)) + ' دقيقة' : 'لا يوجد تأخير'}</span></div>
      <div class="kpi"><span class="lbl">غياب اليوم</span><span class="val">${fmt.num(absent)}</span>
        <span class="foot">${isWeekend(new Date()) ? 'يوم راحة' : 'لم يسجّل حضور'}</span></div>
      <div class="kpi amber"><span class="lbl">طلبات معلّقة</span><span class="val">${fmt.num(pending.length)}</span>
        <span class="foot">تحتاج قرارك</span></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h3>الموجودون الآن</h3><span class="sub">${fmt.num(open.length)} موظف</span>
          <span class="spacer"></span><span class="small muted">آخر تحديث ${store.loadedAt ? fmt.time(store.loadedAt) : '—'}</span></div>
        ${open.length ? `<div class="table-wrap"><table><thead><tr>
          <th>الموظف</th><th>الموقع</th><th>الحضور</th><th>المدة</th><th>الحالة</th>
        </tr></thead><tbody>${openRows}</tbody></table></div>` : emptyState('لا يوجد أحد سجّل حضوره الآن', '🕒')}
      </div>

      <div class="card">
        <div class="card-h"><h3>الحضور آخر ٧ أيام</h3></div>
        <div class="chart">
          ${days.map(x => `<div class="bar"><b>${x.cnt || ''}</b>
            <i style="height:${Math.max(4, (x.cnt / max) * 118)}px"></i>
            <span>${fmt.weekday(x.d).slice(0, 3)}</span></div>`).join('')}
        </div>
        <div class="legend"><span>عدد الموظفين الذين سجّلوا حضورهم في اليوم</span></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h3>الطلبات المعلّقة</h3><span class="spacer"></span>
          <button class="btn btn-ghost btn-sm" data-go="requests">كل الطلبات</button></div>
        ${pending.length ? `<div class="table-wrap"><table><thead><tr>
          <th>الموظف</th><th>النوع</th><th>التاريخ</th><th></th></tr></thead><tbody>
          ${pending.slice(0, 6).map(r => {
            const w = workerById(r.worker_id);
            return `<tr><td>${esc(w?.name || '—')}</td><td>${esc(REQ_KIND[r.kind] || r.kind || 'طلب')}</td>
              <td class="num small">${dt(r.from_day)}</td>
              <td class="row-actions"><button class="btn btn-ok btn-sm" data-approve="${r.id}">قبول</button>
              <button class="btn btn-bad btn-sm" data-reject="${r.id}">رفض</button></td></tr>`;
          }).join('')}
        </tbody></table></div>` : emptyState('مفيش طلبات مستنية قرارك', '✅')}
      </div>

      <div class="card">
        <div class="card-h"><h3>الحضور بالمواقع</h3></div>
        ${perSite.length ? `<div class="table-wrap"><table><thead><tr>
          <th>الموقع</th><th class="num">الآن</th><th class="num">اليوم</th><th class="num">الموظفون</th></tr></thead><tbody>
          ${perSite.map(x => `<tr><td>${esc(x.s.name)}</td><td class="num">${fmt.num(x.now)}</td>
            <td class="num">${fmt.num(x.today)}</td><td class="num">${fmt.num(x.staff)}</td></tr>`).join('')}
        </tbody></table></div>` : emptyState('لسه مفيش مواقع مضافة', '📍')}
      </div>
    </div>`;
  },
  mount(root) {
    $$('[data-go]', root).forEach(b => b.onclick = () => { location.hash = '#/' + b.dataset.go; });
    $$('[data-approve]', root).forEach(b => b.onclick = () => decide(b.dataset.approve, 'approved'));
    $$('[data-reject]', root).forEach(b => b.onclick = () => decide(b.dataset.reject, 'rejected'));
  }
};

async function decide(id, status) {
  const r = store.requests.find(x => x.id === id);
  if (!r) return;
  const w = workerById(r.worker_id);
  const label = status === 'approved' ? 'قبول' : 'رفض';
  const m = modal({
    title: label + ' الطلب',
    body: `<p>${label} طلب <b>${esc(REQ_KIND[r.kind] || 'طلب')}</b> للموظف <b>${esc(w?.name || '—')}</b>؟</p>
      ${r.from_day ? `<p class="small muted">من ${dt(r.from_day)}${r.to_day && r.to_day !== r.from_day ? ' إلى ' + dt(r.to_day) : ''}</p>` : ''}`,
    footer: `<button class="btn btn-ghost" data-c>إلغاء</button><button class="btn ${status === 'approved' ? 'btn-ok' : 'btn-bad'}" data-ok>${label}</button>`
  });
  m.root.querySelector('[data-c]').onclick = m.close;
  m.root.querySelector('[data-ok]').onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      if (!store.demo) {
        await sb.rest(`requests?id=eq.${id}`, {
          method: 'PATCH',
          body: { status, decided_at: new Date().toISOString(), decided_by: store.session?.user?.id || null }
        });
      }
      r.status = status; r.decided_at = new Date().toISOString();
      m.close(); toast('تم ' + label + ' الطلب');
      document.dispatchEvent(new CustomEvent('data-changed'));
    } catch (e) { ev.target.disabled = false; toast('تعذر حفظ القرار: ' + e.message, true); }
  };
}

/* =====================================================================
   ATTENDANCE
   ===================================================================== */
export const attendance = {
  title: 'الحضور والانصراف', sub: () => 'سجل الحضور والانصراف بالأيام والمواقع',
  state: { day: fmt.dateKey(new Date()), site: '', q: '' },
  html() {
    const st = attendance.state;
    const sessions = buildSessions().filter(s => s.day === st.day)
      .filter(s => !st.site || s.site_id === st.site)
      .filter(s => !st.q || workerName(s.worker_id).includes(st.q) || (workerById(s.worker_id)?.code || '').includes(st.q));
    const rows = sessions.map(s => {
      const w = workerById(s.worker_id);
      const lm = lateMinutes(s);
      return `<tr>
        <td><div class="name-cell">${avatar(w?.name)}<div><div>${esc(w?.name || '—')}</div>
          <div class="small muted">كود ${esc(w?.code || '—')}</div></div></div></td>
        <td>${esc(siteName(s.site_id))}</td>
        <td class="num">${s.inTs ? fmt.time(s.inTs) : '—'}</td>
        <td class="num">${s.outTs ? fmt.time(s.outTs) : '—'}</td>
        <td class="num">${s.mins != null ? fmt.dur(s.mins) : (s.open ? fmt.dur(Math.round((Date.now() - new Date(s.inTs)) / 60000)) + ' (مفتوح)' : '—')}</td>
        <td>${lm > 0 ? pill('متأخر ' + lm + 'د', 'warn') : (s.inTs ? pill('في الموعد', 'ok') : pill('—', 'mute'))}</td>
        <td>${s.open ? pill('لم ينصرف', 'info') : (s.outTs ? pill('انصرف', 'mute') : pill('ناقص', 'bad'))}</td>
      </tr>`;
    }).join('');

    const totalMin = sessions.reduce((a, s) => a + (s.mins || 0), 0);
    return `
    <div class="card">
      <div class="filters no-print">
        <div class="f"><label>اليوم</label><input type="date" id="f-day" value="${st.day}"></div>
        <div class="f"><label>الموقع</label><select id="f-site"><option value="">كل المواقع</option>
          ${store.sites.map(s => `<option value="${s.id}" ${st.site === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div class="f" style="flex:1;min-width:200px"><label>بحث بالاسم أو الكود</label><input id="f-q" value="${esc(st.q)}" placeholder="اكتب اسم أو كود الموظف"></div>
        <button class="btn btn-ghost btn-sm" id="btn-csv">تصدير CSV</button>
        <button class="btn btn-ghost btn-sm" id="btn-print">طباعة</button>
      </div>
      <div class="mini-stat" style="margin-top:14px">
        <div><b>${fmt.num(sessions.length)}</b>سجل حضور</div>
        <div><b>${fmt.num(sessions.filter(s => s.open).length)}</b>لم ينصرف</div>
        <div><b>${fmt.num(sessions.filter(s => lateMinutes(s) > 0).length)}</b>متأخر</div>
        <div><b>${fmt.hours(totalMin)}</b>ساعة عمل مسجّلة</div>
      </div>
      <div class="table-wrap" style="margin-top:14px">
        ${sessions.length ? `<table><thead><tr><th>الموظف</th><th>الموقع</th><th>الحضور</th><th>الانصراف</th><th>المدة</th><th>التأخير</th><th>الحالة</th></tr></thead>
          <tbody>${rows}</tbody></table>` : emptyState('مفيش سجلات حضور في اليوم ده', '📅')}
      </div>
    </div>`;
  },
  mount(root) {
    const st = attendance.state;
    const rerender = () => document.dispatchEvent(new CustomEvent('rerender'));
    $('#f-day', root).onchange = e => { st.day = e.target.value; rerender(); };
    $('#f-site', root).onchange = e => { st.site = e.target.value; rerender(); };
    let t; $('#f-q', root).oninput = e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value.trim(); rerender(); }, 250); };
    $('#btn-csv', root).onclick = () => {
      const rows = [['الموظف', 'الكود', 'الموقع', 'التاريخ', 'الحضور', 'الانصراف', 'المدة (دقيقة)', 'تأخير (دقيقة)']];
      buildSessions().filter(s => s.day === st.day).forEach(s => {
        const w = workerById(s.worker_id);
        rows.push([w?.name || '', w?.code || '', siteName(s.site_id), s.day,
          s.inTs ? fmt.time(s.inTs) : '', s.outTs ? fmt.time(s.outTs) : '', s.mins ?? '', lateMinutes(s)]);
      });
      csvDownload(`hodory-attendance-${st.day}.csv`, rows);
      toast('تم تصدير الملف');
    };
    $('#btn-print', root).onclick = () => window.print();
  }
};

/* =====================================================================
   EMPLOYEES
   ===================================================================== */
export const employees = {
  title: 'الموظفون', sub: () => 'بيانات الموظفين وملخص كل واحد',
  state: { q: '', site: '' },
  html() {
    const st = employees.state;
    const list = store.workers.filter(w => w.active !== false && !w.deleted)
      .filter(w => !st.site || w.site_id === st.site)
      .filter(w => !st.q || (w.name || '').includes(st.q) || (w.code || '').includes(st.q) || (w.phone || '').includes(st.q));
    const today = fmt.dateKey(new Date());
    const sessionsToday = new Map();
    buildSessions().filter(s => s.day === today).forEach(s => sessionsToday.set(s.worker_id, s));

    return `
    <div class="card">
      <div class="filters no-print">
        <div class="f" style="flex:1;min-width:220px"><label>بحث</label><input id="e-q" value="${esc(st.q)}" placeholder="اسم، كود، أو رقم موبايل"></div>
        <div class="f"><label>الموقع</label><select id="e-site"><option value="">كل المواقع</option>
          ${store.sites.map(s => `<option value="${s.id}" ${st.site === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <button class="btn btn-primary btn-sm" id="e-add">+ إضافة موظف</button>
      </div>
      <div class="table-wrap" style="margin-top:14px">
        ${list.length ? `<table><thead><tr><th>الموظف</th><th>الكود</th><th>الموقع</th><th>الوظيفة</th><th class="num">الأجر الشهري</th><th>حالة اليوم</th><th></th></tr></thead>
        <tbody>${list.map(w => {
          const s = sessionsToday.get(w.id);
          const status = !s ? pill('لم يحضر', 'mute') : s.open ? pill('حاضر الآن', 'ok') : pill('انصرف ' + fmt.time(s.outTs), 'info');
          return `<tr data-w="${w.id}" style="cursor:pointer">
            <td><div class="name-cell">${avatar(w.name)}<div><div>${esc(w.name)}</div>
              <div class="small muted">${esc(w.phone || '')}</div></div></div></td>
            <td class="num">${esc(w.code || '—')}</td>
            <td>${esc(siteName(w.site_id))}</td>
            <td>${esc(w.trade || '—')}</td>
            <td class="num">${w.monthly_wage ? fmt.money(w.monthly_wage) : '—'}</td>
            <td>${status}</td>
            <td class="row-actions"><button class="btn btn-ghost btn-sm" data-open="${w.id}">تفاصيل</button></td>
          </tr>`;
        }).join('')}</tbody></table>` : emptyState('مفيش موظفين مطابقين', '👥')}
      </div>
      <p class="small muted" style="margin-top:10px">${fmt.num(list.length)} موظف</p>
    </div>`;
  },
  mount(root) {
    const st = employees.state, rerender = () => document.dispatchEvent(new CustomEvent('rerender'));
    $('#e-site', root).onchange = e => { st.site = e.target.value; rerender(); };
    let t; $('#e-q', root).oninput = e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value.trim(); rerender(); }, 250); };
    $('#e-add', root).onclick = addEmployee;
    $$('[data-open]', root).forEach(b => b.onclick = (e) => { e.stopPropagation(); openWorker(b.dataset.open); });
    $$('tr[data-w]', root).forEach(tr => tr.onclick = () => openWorker(tr.dataset.w));
  }
};

function openWorker(id) {
  const w = workerById(id); if (!w) return;
  const ym = monthKey();
  const sessions = buildSessions().filter(s => s.worker_id === id && s.day.startsWith(ym));
  const days = new Set(sessions.map(s => s.day)).size;
  const mins = sessions.reduce((a, s) => a + (s.mins || 0), 0);
  const lateDays = sessions.filter(s => lateMinutes(s) > 0).length;
  const reqs = store.requests.filter(r => r.worker_id === id).slice(0, 6);
  const recent = sessions.slice(0, 10);

  const body = `
    <div class="kpis" style="grid-template-columns:repeat(2,1fr);gap:10px">
      <div class="kpi"><span class="lbl">أيام الحضور (${fmt.monthLabel(ym)})</span><span class="val">${fmt.num(days)}</span></div>
      <div class="kpi blue"><span class="lbl">ساعات العمل</span><span class="val">${fmt.hours(mins)}</span></div>
      <div class="kpi amber"><span class="lbl">أيام تأخير</span><span class="val">${fmt.num(lateDays)}</span></div>
      <div class="kpi"><span class="lbl">الأجر الشهري</span><span class="val" style="font-size:22px">${w.monthly_wage ? fmt.money(w.monthly_wage) : '—'}</span></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="card-h" style="margin-bottom:10px"><h3 style="font-size:14px">البيانات</h3></div>
      <div class="small" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;color:var(--txt-2)">
        <div>الكود: <b>${esc(w.code || '—')}</b></div>
        <div>الموبايل: <b>${esc(w.phone || '—')}</b></div>
        <div>الموقع: <b>${esc(siteName(w.site_id))}</b></div>
        <div>الوظيفة: <b>${esc(w.trade || '—')}</b></div>
      </div>
    </div>
    <div class="card" style="padding:14px">
      <div class="card-h" style="margin-bottom:10px"><h3 style="font-size:14px">آخر أيام الحضور</h3></div>
      ${recent.length ? `<table><thead><tr><th>اليوم</th><th>حضور</th><th>انصراف</th><th>المدة</th></tr></thead><tbody>
        ${recent.map(s => `<tr><td class="small">${dt(s.day)}</td><td class="num">${s.inTs ? fmt.time(s.inTs) : '—'}</td>
          <td class="num">${s.outTs ? fmt.time(s.outTs) : '—'}</td><td class="num">${s.mins != null ? fmt.dur(s.mins) : '—'}</td></tr>`).join('')}
      </tbody></table>` : emptyState('مفيش سجلات لسه', '📅')}
    </div>
    <div class="card" style="padding:14px">
      <div class="card-h" style="margin-bottom:10px"><h3 style="font-size:14px">الطلبات</h3></div>
      ${reqs.length ? `<table><thead><tr><th>النوع</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>
        ${reqs.map(r => { const s = REQ_STATUS[r.status || 'pending'] || { t: r.status, c: 'mute' };
          return `<tr><td>${esc(REQ_KIND[r.kind] || r.kind || 'طلب')}</td><td class="small">${dt(r.from_day)}</td>
            <td>${pill(s.t, s.c)}</td></tr>`; }).join('')}
      </tbody></table>` : emptyState('مفيش طلبات', '📝')}
    </div>`;
  const d = drawer({ title: w.name, subtitle: `كود ${w.code || '—'} · ${siteName(w.site_id)}`,
    body: `<div style="display:flex;gap:8px;margin-bottom:12px">
      <button class="btn btn-primary btn-sm" data-edit>تعديل البيانات</button>
      <button class="btn btn-ghost btn-sm" data-payslip-w>قسيمة راتب الشهر</button></div>` + body });
  d.root.querySelector('[data-edit]').onclick = () => { d.close(); editWorker(id); };
  d.root.querySelector('[data-payslip-w]').onclick = () => { d.close(); payslipFor(id); };
}

function addEmployee() { workerForm(null); }
function editWorker(id) { workerForm(workerById(id)); }

function workerForm(w) {
  const isEdit = !!w;
  const m = modal({
    title: isEdit ? 'تعديل بيانات الموظف' : 'إضافة موظف',
    body: `
      <div class="form-row"><label>الاسم</label><input id="n-name" value="${esc(w?.name || '')}" placeholder="اسم الموظف بالكامل"></div>
      <div class="form-2">
        <div class="form-row"><label>الكود</label><input id="n-code" value="${esc(w?.code || '')}" placeholder="1001" inputmode="numeric"></div>
        <div class="form-row"><label>الموبايل</label><input id="n-phone" value="${esc(w?.phone || '')}" placeholder="01xxxxxxxxx" inputmode="tel"></div>
      </div>
      <div class="form-2">
        <div class="form-row"><label>الموقع</label><select id="n-site"><option value="">بدون موقع</option>
          ${store.sites.map(s => `<option value="${s.id}" ${w?.site_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div class="form-row"><label>الوظيفة</label><input id="n-trade" value="${esc(w?.trade || '')}" placeholder="نجار / حداد / مشرف"></div>
      </div>
      <div class="form-row"><label>الأجر الشهري (جنيه)</label><input id="n-wage" type="number" inputmode="numeric" value="${w?.monthly_wage ?? ''}" placeholder="8000"></div>
      ${isEdit ? `<label class="small" style="display:flex;align-items:center;gap:8px;margin-top:6px">
        <input type="checkbox" id="n-active" ${w.active !== false ? 'checked' : ''}> الموظف على رأس العمل</label>` : ''}
      <p class="small muted">${isEdit ? 'أي تعديل هنا بيتحفظ على السيرفر فورًا وبيوصل لتطبيق الموظف.' : 'هياخد كود دخول في التطبيق على نفس رقم الموبايل ده.'}</p>`,
    footer: `<button class="btn btn-ghost" data-c>إلغاء</button><button class="btn btn-primary" data-ok>${isEdit ? 'حفظ التعديل' : 'حفظ'}</button>`
  });
  m.root.querySelector('[data-c]').onclick = m.close;
  m.root.querySelector('[data-ok]').onclick = async (ev) => {
    const name = $('#n-name', m.root).value.trim();
    const code = $('#n-code', m.root).value.trim();
    if (!name) return toast('اكتب اسم الموظف', true);
    if (!code) return toast('اكتب كود الموظف', true);
    const body = {
      name, code,
      phone: $('#n-phone', m.root).value.trim() || null,
      site_id: $('#n-site', m.root).value || null,
      trade: $('#n-trade', m.root).value.trim() || null,
      monthly_wage: Number($('#n-wage', m.root).value) || 0
    };
    if (isEdit) { const a = $('#n-active', m.root); if (a) body.active = a.checked; }
    else { body.company_id = store.company.id; body.active = true; body.deleted = false; }
    ev.target.disabled = true;
    try {
      if (store.demo) {
        if (isEdit) { Object.assign(w, body); }
        else store.workers.push({ id: 'w' + Date.now(), ...body });
      } else if (isEdit) {
        const rows = await sb.rest('workers?id=eq.' + w.id, { method: 'PATCH', body, prefer: 'return=representation' });
        Object.assign(w, rows[0] || body);
      } else {
        const rows = await sb.rest('workers', { method: 'POST', body, prefer: 'return=representation' });
        store.workers.push(rows[0]);
      }
      m.close(); toast(isEdit ? 'تم حفظ تعديلات الموظف' : 'تمت إضافة الموظف');
      document.dispatchEvent(new CustomEvent('data-changed'));
    } catch (e) { ev.target.disabled = false; toast('تعذر الحفظ: ' + e.message, true); }
  };
}

/* =====================================================================
   SITES
   ===================================================================== */
export const sites = {
  title: 'المواقع', sub: () => 'مواقع العمل ونطاق البصمة لكل موقع',
  html() {
    const today = fmt.dateKey(new Date());
    const todaySessions = buildSessions().filter(s => s.day === today);
    return `
    <div class="card">
      <div class="card-h"><h3>مواقع العمل</h3><span class="sub">${fmt.num(store.sites.length)} موقع</span>
        <span class="spacer"></span><button class="btn btn-primary btn-sm no-print" id="s-add">+ إضافة موقع</button></div>
      ${store.sites.length ? `<div class="grid-3">
        ${store.sites.map(s => {
          const staff = store.workers.filter(w => w.site_id === s.id && w.active !== false && !w.deleted).length;
          const todayN = new Set(todaySessions.filter(x => x.site_id === s.id).map(x => x.worker_id)).size;
          return `<div class="site-card">
            <div class="row"><h4>${esc(s.name)}</h4>${s.strict ? pill('بصمة داخل النطاق', 'ok') : pill('مرن', 'mute')}</div>
            <div class="meta">
              <span>نطاق ${fmt.num(s.radius || 0)} متر</span>
              ${s.shift_start ? `<span>شيفت ${esc(s.shift_start)} — ${esc(s.shift_end || '')}</span>` : ''}
            </div>
            <div class="mini-stat">
              <div><b>${fmt.num(todayN)}</b>حضروا اليوم</div>
              <div><b>${fmt.num(staff)}</b>موظف بالموقع</div>
            </div>
            <div class="row" style="margin-top:auto;gap:8px">
              ${s.lat && s.lon ? `<a class="small" target="_blank" rel="noopener"
                 href="https://www.google.com/maps?q=${s.lat},${s.lon}">افتح على الخريطة ↗</a>` : '<span class="small muted">بدون إحداثيات</span>'}
              <span class="spacer"></span>
              <button class="btn btn-ghost btn-sm no-print" data-edit-site="${s.id}">تعديل</button>
            </div>
          </div>`;
        }).join('')}
      </div>` : emptyState('لسه مفيش مواقع — أضف أول موقع عشان الموظفين يبصموا', '📍')}
    </div>`;
  },
  mount(root) {
    const b = $('#s-add', root); if (b) b.onclick = addSite;
    $$('[data-edit-site]', root).forEach(x => x.onclick = () => editSite(x.dataset.editSite));
  }
};

function addSite() { siteForm(null); }
function editSite(id) { siteForm(store.sites.find(x => x.id === id)); }

function siteForm(s0) {
  const isEdit = !!s0;
  const m = modal({
    title: isEdit ? 'تعديل الموقع' : 'إضافة موقع',
    body: `
      <div class="form-row"><label>اسم الموقع</label><input id="s-name" value="${esc(s0?.name || '')}" placeholder="مثال: موقع التجمع الخامس"></div>
      <div class="form-2">
        <div class="form-row"><label>خط العرض (lat)</label><input id="s-lat" value="${s0?.lat ?? ''}" inputmode="decimal" placeholder="30.0086"></div>
        <div class="form-row"><label>خط الطول (lon)</label><input id="s-lon" value="${s0?.lon ?? ''}" inputmode="decimal" placeholder="31.4913"></div>
      </div>
      <button class="btn btn-ghost btn-sm" id="s-loc" type="button">استخدم موقعي الحالي</button>
      <div class="form-2">
        <div class="form-row"><label>نطاق البصمة (متر)</label><input id="s-radius" type="number" value="${s0?.radius ?? 150}"></div>
        <div class="form-row"><label>سماحية التأخير (دقيقة)</label><input id="s-grace" type="number" value="${s0?.shift_grace ?? 15}"></div>
      </div>
      <div class="form-2">
        <div class="form-row"><label>بداية الشيفت</label><input id="s-start" type="time" value="${esc(s0?.shift_start || '09:00')}"></div>
        <div class="form-row"><label>نهاية الشيفت</label><input id="s-end" type="time" value="${esc(s0?.shift_end || '17:00')}"></div>
      </div>
      <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:6px">
        <input type="checkbox" id="s-strict" ${s0?.strict === false ? '' : 'checked'}> امنع البصمة بره النطاق</label>
      <p class="small muted">${isEdit ? 'التعديل بيوصل للموظفين على طول: النطاق والشيفت بيتحسبوا على البصمات الجديدة.' : 'الموظف مايقدرش يبصم بره النطاق ده في التطبيق.'}</p>`,
    footer: `<button class="btn btn-ghost" data-c>إلغاء</button><button class="btn btn-primary" data-ok>${isEdit ? 'حفظ التعديل' : 'حفظ الموقع'}</button>`
  });
  m.root.querySelector('[data-c]').onclick = m.close;
  m.root.querySelector('#s-loc').onclick = () => {
    if (!navigator.geolocation) return toast('المتصفح لا يدعم تحديد الموقع', true);
    toast('بنحدد موقعك…');
    navigator.geolocation.getCurrentPosition(p => {
      $('#s-lat', m.root).value = p.coords.latitude.toFixed(6);
      $('#s-lon', m.root).value = p.coords.longitude.toFixed(6);
      toast('تم تحديد الموقع');
    }, e => toast('تعذر تحديد الموقع: ' + e.message, true), { enableHighAccuracy: true, timeout: 15000 });
  };
  m.root.querySelector('[data-ok]').onclick = async (ev) => {
    const name = $('#s-name', m.root).value.trim();
    if (!name) return toast('اكتب اسم الموقع', true);
    const body = {
      name,
      lat: Number($('#s-lat', m.root).value) || null,
      lon: Number($('#s-lon', m.root).value) || null,
      radius: Number($('#s-radius', m.root).value) || 150,
      shift_start: $('#s-start', m.root).value || null,
      shift_end: $('#s-end', m.root).value || null,
      shift_grace: Number($('#s-grace', m.root).value) || 0,
      strict: $('#s-strict', m.root).checked
    };
    ev.target.disabled = true;
    try {
      if (store.demo) {
        if (isEdit) Object.assign(s0, body);
        else store.sites.push({ id: 's' + Date.now(), ...body, deleted: false });
      } else if (isEdit) {
        const rows = await sb.rest('sites?id=eq.' + s0.id, { method: 'PATCH', body, prefer: 'return=representation' });
        Object.assign(s0, rows[0] || body);
      } else {
        const rows = await sb.rest('sites', { method: 'POST', body: { ...body, company_id: store.company.id, deleted: false }, prefer: 'return=representation' });
        store.sites.push(rows[0]);
      }
      m.close(); toast(isEdit ? 'تم حفظ تعديلات الموقع' : 'تمت إضافة الموقع');
      document.dispatchEvent(new CustomEvent('data-changed'));
    } catch (e) { ev.target.disabled = false; toast('تعذر الحفظ: ' + e.message, true); }
  };
}

/* =====================================================================
   REQUESTS
   ===================================================================== */
export const requests = {
  title: 'الطلبات', sub: () => 'الإجازات والأذونات والسلف — قرارك في مكان واحد',
  state: { tab: 'pending' },
  html() {
    const st = requests.state;
    const all = store.requests.slice().sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    const match = r => {
      const s = r.status || 'pending';
      if (st.tab === 'pending') return s === 'pending';
      if (st.tab === 'accepted') return s === 'accepted' || s === 'approved';
      if (st.tab === 'rejected') return s === 'rejected' || s === 'refused' || s === 'declined';
      return true;
    };
    const list = all.filter(match);
    const count = t => all.filter(r => {
      const s = r.status || 'pending';
      if (t === 'pending') return s === 'pending';
      if (t === 'accepted') return s === 'accepted' || s === 'approved';
      if (t === 'rejected') return s === 'rejected' || s === 'refused' || s === 'declined';
      return true;
    }).length;

    return `
    <div class="card">
      <div class="tabs no-print">
        ${[['pending', 'معلّقة'], ['accepted', 'مقبولة'], ['rejected', 'مرفوضة'], ['all', 'الكل']]
          .map(([k, t]) => `<button data-tab="${k}" class="${st.tab === k ? 'active' : ''}">${t} (${fmt.num(count(k))})</button>`).join('')}
      </div>
      <div class="table-wrap" style="margin-top:14px">
        ${list.length ? `<table><thead><tr><th>الموظف</th><th>النوع</th><th>المدة</th><th>السبب</th><th>الحالة</th><th></th></tr></thead><tbody>
          ${list.map(r => {
            const w = workerById(r.worker_id);
            const s = REQ_STATUS[r.status || 'pending'] || { t: r.status || '—', c: 'mute' };
            const period = r.from_day
              ? (r.to_day && r.to_day !== r.from_day ? `${dt(r.from_day)} ← ${dt(r.to_day)}` : dt(r.from_day))
              : (r.start_time ? `${esc(r.start_time)} — ${esc(r.end_time || '')}` : '—');
            const pending = (r.status || 'pending') === 'pending';
            return `<tr>
              <td><div class="name-cell">${avatar(w?.name)}<div><div>${esc(w?.name || '—')}</div>
                <div class="small muted">${esc(siteName(w?.site_id))}</div></div></div></td>
              <td>${esc(REQ_KIND[r.kind] || r.kind || 'طلب')}${r.subtype ? `<div class="small muted">${esc(REQ_KIND[r.subtype] || r.subtype)}</div>` : ''}</td>
              <td class="num small">${period}</td>
              <td class="small">${esc(r.reason || '—')}</td>
              <td>${pill(s.t, s.c)}</td>
              <td class="row-actions">${pending ? `
                <button class="btn btn-ok btn-sm" data-approve="${r.id}">قبول</button>
                <button class="btn btn-bad btn-sm" data-reject="${r.id}">رفض</button>` : ''}</td>
            </tr>`;
          }).join('')}
        </tbody></table>` : emptyState('مفيش طلبات في القسم ده', '📝')}
      </div>
    </div>`;
  },
  mount(root) {
    $$('[data-tab]', root).forEach(b => b.onclick = () => { requests.state.tab = b.dataset.tab; document.dispatchEvent(new CustomEvent('rerender')); });
    $$('[data-approve]', root).forEach(b => b.onclick = () => decide(b.dataset.approve, 'approved'));
    $$('[data-reject]', root).forEach(b => b.onclick = () => decide(b.dataset.reject, 'rejected'));
  }
};

/* =====================================================================
   REPORTS
   ===================================================================== */
export const reports = {
  title: 'التقارير', sub: () => 'ملخص شهري لكل موظف — جاهز للطباعة والتصدير',
  state: { ym: monthKey() },
  data(ym) {
    const workers = store.workers.filter(w => w.active !== false && !w.deleted);
    const sessions = buildSessions().filter(s => s.day.startsWith(ym));
    const acceptedLeave = store.requests.filter(r => (r.status === 'accepted' || r.status === 'approved') && (r.kind === 'leave' || r.kind === 'annual' || r.kind === 'casual' || r.kind === 'sick'));
    const [y, mo] = ym.split('-').map(Number);
    const total = daysInMonth(ym);
    let workDays = 0;
    for (let d = 1; d <= total; d++) { if (!isWeekend(new Date(y, mo - 1, d))) workDays++; }
    return workers.map(w => {
      const ws = sessions.filter(s => s.worker_id === w.id);
      const days = new Set(ws.map(s => s.day)).size;
      const mins = ws.reduce((a, s) => a + (s.mins || 0), 0);
      const lateDays = ws.filter(s => lateMinutes(s) > 0).length;
      const lateMin = ws.reduce((a, s) => a + lateMinutes(s), 0);
      let leaveDays = 0;
      acceptedLeave.filter(r => r.worker_id === w.id).forEach(r => {
        if (!r.from_day) return;
        const a = new Date(r.from_day), b = new Date(r.to_day || r.from_day);
        for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
          if (fmt.dateKey(d).startsWith(ym) && !isWeekend(d)) leaveDays++;
        }
      });
      const absent = Math.max(0, workDays - days - leaveDays);
      return { w, days, mins, lateDays, lateMin, leaveDays, absent, workDays };
    }).sort((a, b) => b.days - a.days);
  },
  html() {
    const ym = reports.state.ym;
    const rows = reports.data(ym);
    const totMins = rows.reduce((a, r) => a + r.mins, 0);
    return `
    <div class="card">
      <div class="filters no-print">
        <div class="f"><label>الشهر</label><input type="month" id="r-ym" value="${ym}"></div>
        <button class="btn btn-ghost btn-sm" id="r-csv">تصدير CSV</button>
        <button class="btn btn-ghost btn-sm" id="r-print">طباعة / PDF</button>
      </div>
      <div class="card-h" style="margin-top:16px">
        <h3>${esc(store.company?.name || '')}</h3><span class="sub">تقرير حضور ${esc(fmt.monthLabel(ym))}</span>
      </div>
      <div class="mini-stat" style="margin-bottom:12px">
        <div><b>${fmt.num(rows.length)}</b>موظف</div>
        <div><b>${fmt.num(rows.reduce((a, r) => a + r.days, 0))}</b>يوم حضور</div>
        <div><b>${fmt.hours(totMins)}</b>ساعة عمل</div>
        <div><b>${fmt.num(rows.reduce((a, r) => a + r.absent, 0))}</b>يوم غياب</div>
      </div>
      <div class="table-wrap">
        ${rows.length ? `<table><thead><tr>
          <th>الموظف</th><th>الموقع</th><th class="num">أيام حضور</th><th class="num">ساعات</th>
          <th class="num">أيام تأخير</th><th class="num">دقائق تأخير</th><th class="num">إجازات</th><th class="num">غياب</th>
        </tr></thead><tbody>
          ${rows.map(r => `<tr>
            <td><div class="name-cell">${avatar(r.w.name)}<div>${esc(r.w.name)}<div class="small muted">كود ${esc(r.w.code || '—')}</div></div></div></td>
            <td class="small">${esc(siteName(r.w.site_id))}</td>
            <td class="num">${fmt.num(r.days)}</td>
            <td class="num">${fmt.hours(r.mins)}</td>
            <td class="num">${fmt.num(r.lateDays)}</td>
            <td class="num">${fmt.num(r.lateMin)}</td>
            <td class="num">${fmt.num(r.leaveDays)}</td>
            <td class="num">${r.absent ? `<span style="color:#ffa9b3">${fmt.num(r.absent)}</span>` : '0'}</td>
          </tr>`).join('')}
        </tbody></table>` : emptyState('مفيش بيانات في الشهر ده', '📊')}
      </div>
      <p class="small muted" style="margin-top:10px">أيام العمل المحسوبة في الشهر: ${fmt.num(rows[0]?.workDays ?? 0)} يوم (الجمعة والسبت راحة).</p>
    </div>`;
  },
  mount(root) {
    $('#r-ym', root).onchange = e => { reports.state.ym = e.target.value || monthKey(); document.dispatchEvent(new CustomEvent('rerender')); };
    $('#r-csv', root).onclick = () => {
      const ym = reports.state.ym;
      const rows = [['الموظف', 'الكود', 'الموقع', 'أيام حضور', 'ساعات العمل', 'أيام تأخير', 'دقائق تأخير', 'إجازات', 'غياب']];
      reports.data(ym).forEach(r => rows.push([r.w.name, r.w.code || '', siteName(r.w.site_id), r.days,
        fmt.hours(r.mins), r.lateDays, r.lateMin, r.leaveDays, r.absent]));
      csvDownload(`hodory-report-${ym}.csv`, rows); toast('تم تصدير التقرير');
    };
    $('#r-print', root).onclick = () => window.print();
  }
};

/* =====================================================================
   PAYROLL
   ===================================================================== */
export const PAYROLL_DEFAULT = {
  basis: 'calendar30',
  insuranceOn: 'basic',
  insurance: 11,
  ownerInsurance: 18.75,
  tax: true,
  lateDeduction: true,
  overtime: 1.5,
  restDay: 2
};
export function numFromText(v) {
  const map = { '\u0660': '0', '\u0661': '1', '\u0662': '2', '\u0663': '3', '\u0664': '4', '\u0665': '5', '\u0666': '6', '\u0667': '7', '\u0668': '8', '\u0669': '9',
    '\u06F0': '0', '\u06F1': '1', '\u06F2': '2', '\u06F3': '3', '\u06F4': '4', '\u06F5': '5', '\u06F6': '6', '\u06F7': '7', '\u06F8': '8', '\u06F9': '9' };
  const s = String(v == null ? '' : v).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, d => map[d] || d);
  const cleaned = s.replace(/[^0-9.\-\u2212]/g, '').replace(/\u2212/g, '-');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return isNaN(n) ? null : n;
}

export function payrollAdj(ym) {
  const all = store.company?.prefs?.payrollAdj || {};
  return all[ym || payroll.state.ym] || {};
}

async function savePayrollAdj(ym, workerId, value) {
  const all = { ...(store.company?.prefs?.payrollAdj || {}) };
  const month = { ...(all[ym] || {}) };
  if (value == null || value === '' || isNaN(value)) delete month[workerId];
  else month[workerId] = Number(value);
  if (Object.keys(month).length) all[ym] = month; else delete all[ym];
  const prefs = { ...(store.company?.prefs || {}), payrollAdj: all };
  if (!store.demo) {
    await sb.rest('companies?id=eq.' + store.company.id, { method: 'PATCH', body: { prefs }, prefer: 'return=representation' });
  }
  store.company = { ...(store.company || {}), prefs };
}

export function payrollRules() {
  const p = store.company?.prefs?.payroll;
  return { ...PAYROLL_DEFAULT, ...(p || {}) };
}
async function savePayrollRules(rules) {
  const prefs = { ...(store.company?.prefs || {}), payroll: rules };
  if (!store.demo) {
    await sb.rest('companies?id=eq.' + store.company.id, { method: 'PATCH', body: { prefs }, prefer: 'return=representation' });
  }
  store.company = { ...(store.company || {}), prefs };
}

export const payroll = {
  title: 'المرتبات', sub: () => 'حساب المرتب حسب الحضور — بقواعد تقدر تظبطها على كشفك',
  state: { ym: monthKey(), match: null },
  calc(ym) {
    const rules = payrollRules();
    const rows = reports.data(ym);
    return rows.map(r => {
      const wage = Number(r.w.monthly_wage) || 0;
      const baseDays = rules.basis === 'workdays' ? (r.workDays || 26) : 30;
      const dayRate = wage / baseDays;
      const minuteRate = dayRate / 8 / 60;
      const absenceDed = dayRate * r.absent;
      const lateDed = rules.lateDeduction ? minuteRate * r.lateMin : 0;
      const gross = Math.max(0, wage - absenceDed - lateDed);
      const insuranceBase = rules.insuranceOn === 'gross' ? gross : wage;
      const insurance = Math.round(insuranceBase * (Number(rules.insurance) || 0) / 100);
      const taxable = Math.max(0, gross - insurance);
      const tax = rules.tax ? Math.round(egyptTax(taxable * 12) / 12) : 0;
      const net = Math.max(0, gross - insurance - tax);
      const ownerCost = gross + Math.round(insuranceBase * (Number(rules.ownerInsurance) || 0) / 100);
      const adj = payrollAdj(ym)[r.w.id];
      const hasAdj = adj != null && adj !== '' && !isNaN(adj);
      return { ...r, wage, dayRate, absenceDed, lateDed, gross, insurance, tax, computedNet: net, net: hasAdj ? Number(adj) : net, adjusted: hasAdj, ownerCost };
    });
  },
  html() {
    const ym = payroll.state.ym;
    const rules = payrollRules();
    const rows = payroll.calc(ym);
    const total = rows.reduce((a, r) => a + r.net, 0);
    const match = payroll.state.match;
    return `
    <div class="card">
      <div class="filters no-print">
        <div class="f"><label>الشهر</label><input type="month" id="p-ym" value="${ym}"></div>
        <button class="btn btn-ghost btn-sm" id="p-rules">قواعد الحساب</button>
        <button class="btn btn-ghost btn-sm" id="p-match">طابق كشفك (CSV)</button>
        <button class="btn btn-ghost btn-sm" id="p-csv">تصدير CSV</button>
        <button class="btn btn-ghost btn-sm" id="p-print">طباعة كشف المرتبات</button>
      </div>
      <p class="small muted" style="margin:10px 0 0">
        القواعد الحالية: ${rules.basis === 'workdays' ? 'أيام العمل الفعلية' : '٣٠ يوم'} ·
        تأمينات الموظف ${fmt.num(rules.insurance)}٪ ${rules.insuranceOn === 'gross' ? '(على الإجمالي)' : '(على الأساسي)'} ·
        ${rules.tax ? 'ضريبة كسب عمل' : 'بدون ضريبة'} ·
        ${rules.lateDeduction ? 'خصم تأخير' : 'بدون خصم تأخير'}
      </p>
      <div class="card-h" style="margin-top:16px"><h3>كشف مرتبات ${esc(fmt.monthLabel(ym))}</h3>
        <span class="sub">${esc(store.company?.name || '')}</span></div>
      <div class="table-wrap">
        ${rows.length ? `<table><thead><tr>
          <th>الموظف</th><th class="num">الأجر</th><th class="num">غياب</th><th class="num">تأخير</th>
          <th class="num">تأمينات ${fmt.num(rules.insurance)}٪</th><th class="num">ضريبة</th><th class="num">الصافي</th><th></th>
        </tr></thead><tbody>
          ${rows.map((r, i) => `<tr>
            <td><div class="name-cell">${avatar(r.w.name)}<div>${esc(r.w.name)}<div class="small muted">${esc(r.w.trade || '')}${r.w.code ? ' · ' + esc(r.w.code) : ''}</div></div></div></td>
            <td class="num">${fmt.money(r.wage)}</td>
            <td class="num" style="color:#ffa9b3">${r.absenceDed ? fmt.money(-r.absenceDed) : '—'}</td>
            <td class="num" style="color:#ffa9b3">${r.lateDed ? fmt.money(-r.lateDed) : '—'}</td>
            <td class="num">${r.insurance ? fmt.money(-r.insurance) : '—'}</td>
            <td class="num">${r.tax ? fmt.money(-r.tax) : '—'}</td>
            <td class="num"><b>${fmt.money(r.net)}</b>${r.adjusted ? ' <span class="small muted">معدّل</span>' : ''}</td>
            <td class="row-actions no-print"><button class="btn btn-ghost btn-sm" data-payslip="${i}">قسيمة</button></td>
          </tr>`).join('')}
        </tbody></table>` : emptyState('مفيش موظفين بأجور مسجّلة', '💰')}
      </div>
      <div class="mini-stat" style="margin-top:14px">
        <div><b>${fmt.money(total)}</b>إجمالي الصافي المستحق</div>
        <div><b>${fmt.money(rows.reduce((a, r) => a + r.ownerCost, 0))}</b>تكلفة الشركة التقديرية</div>
      </div>
      ${match ? `<div class="card" style="margin-top:16px;padding:14px">
        <div class="card-h" style="margin-bottom:8px"><h3 style="font-size:14px">مطابقة كشفك — ${esc(match.file)}</h3>
          <span class="spacer"></span><button class="btn btn-ghost btn-sm no-print" id="p-match-clear">إلغاء المطابقة</button></div>
        <div class="mini-stat" style="margin-bottom:10px">
          <div><b>${fmt.num(match.matched)}</b>صف متطابق</div>
          <div><b>${fmt.num(match.unmatched)}</b>صف مش لاقيينه</div>
          <div><b>${fmt.money(match.totalDiff)}</b>فرق الصافي</div>
        </div>
        <div class="table-wrap"><table><thead><tr><th>الاسم في كشفك</th><th>الموظف عندنا</th>
          <th class="num">الصافي في كشفك</th><th class="num">الصافي عندنا</th><th class="num">الفرق</th></tr></thead><tbody>
          ${match.rows.map(x => `<tr>
            <td class="small">${esc(x.his)}</td>
            <td class="small">${esc(x.ours || '—')}</td>
            <td class="num">${x.hisNet == null ? '—' : fmt.money(x.hisNet)}</td>
            <td class="num">${x.wid ? `<input class="adj-in" data-adj="${x.wid}" value="${x.oursNet == null ? '' : fmt.num(x.oursNet)}" inputmode="numeric" style="width:104px;text-align:center" title="عدّل الصافي عندنا لو الرقم مش مطابق">` : (x.oursNet == null ? '—' : fmt.money(x.oursNet))}</td>
            <td class="num"><b>${x.diff == null ? '—' : fmt.money(x.diff, true)}</b></td>
          </tr>`).join('')}</tbody></table></div>
      </div>` : ''}
      <p class="small muted" style="margin-top:10px">الحساب مبني على الحضور المسجّل والقواعد اللي فوق. راجع الأرقام على كشفك قبل الصرف.</p>
    </div>`;
  },
  mount(root) {
    $('#p-ym', root).onchange = e => { payroll.state.ym = e.target.value || monthKey(); payroll.state.match = null; document.dispatchEvent(new CustomEvent('rerender')); };
    $('#p-rules', root).onclick = payrollRulesModal;
    $('#p-match', root).onclick = payrollMatchModal;
    const mc = $('#p-match-clear', root); if (mc) mc.onclick = () => { payroll.state.match = null; document.dispatchEvent(new CustomEvent('rerender')); };
    $$('[data-adj]', root).forEach(inp => inp.onchange = async () => {
      const wid = inp.dataset.adj;
      inp.disabled = true;
      try {
        await savePayrollAdj(payroll.state.ym, wid, numFromText(inp.value));
        const src = payroll.state.match && payroll.state.match.text;
        if (src) payroll.state.match = reconcileCsv(src, payroll.state.match.file, payroll.state.ym);
        document.dispatchEvent(new CustomEvent('rerender'));
        toast('تم تعديل الصافي وحفظه');
      } catch (e) { inp.disabled = false; toast('تعذر الحفظ: ' + e.message, true); }
    });
    $('#p-csv', root).onclick = () => {
      const ym = payroll.state.ym;
      const rows = [['الموظف', 'الكود', 'الأجر الشهري', 'أيام حضور', 'أيام غياب', 'خصم غياب', 'خصم تأخير', 'تأمينات', 'ضريبة', 'الصافي']];
      payroll.calc(ym).forEach(r => rows.push([r.w.name, r.w.code || '', r.wage, r.days, r.absent,
        Math.round(r.absenceDed), Math.round(r.lateDed), Math.round(r.insurance), Math.round(r.tax), Math.round(r.net)]));
      csvDownload(`hodory-payroll-${ym}.csv`, rows); toast('تم تصدير كشف المرتبات');
    };
    $('#p-print', root).onclick = () => window.print();
    $$('[data-payslip]', root).forEach(b => b.onclick = () => {
      const r = payroll.calc(payroll.state.ym)[+b.dataset.payslip];
      const m = modal({
        title: 'قسيمة راتب — ' + r.w.name,
        body: `<div style="font-size:14px;line-height:2">
          <div style="display:flex;justify-content:space-between"><span>الشهر</span><b>${esc(fmt.monthLabel(payroll.state.ym))}</b></div>
          <div style="display:flex;justify-content:space-between"><span>الأجر الشهري</span><b>${fmt.money(r.wage)}</b></div>
          <div style="display:flex;justify-content:space-between"><span>أيام الحضور</span><b>${fmt.num(r.days)}</b></div>
          <div style="display:flex;justify-content:space-between"><span>أيام الغياب</span><b>${fmt.num(r.absent)}</b></div>
          <div style="display:flex;justify-content:space-between"><span>خصم الغياب</span><b>${r.absenceDed ? fmt.money(-r.absenceDed) : '—'}</b></div>
          <div style="display:flex;justify-content:space-between"><span>خصم التأخير</span><b>${r.lateDed ? fmt.money(-r.lateDed) : '—'}</b></div>
          <div style="display:flex;justify-content:space-between"><span>تأمينات اجتماعية</span><b>${r.insurance ? fmt.money(-r.insurance) : '—'}</b></div>
          <div style="display:flex;justify-content:space-between"><span>ضريبة كسب عمل</span><b>${r.tax ? fmt.money(-r.tax) : '—'}</b></div>
          <hr style="border-color:var(--line)">
          <div style="display:flex;justify-content:space-between;font-size:17px"><span>الصافي</span><b>${fmt.money(r.net)}</b></div>
        </div>`,
        footer: `<button class="btn btn-ghost" data-c>إغلاق</button><button class="btn btn-primary" data-p>طباعة</button>`
      });
      m.root.querySelector('[data-c]').onclick = m.close;
      m.root.querySelector('[data-p]').onclick = () => { m.close(); printPayslip(r, payroll.state.ym); };
    });
  }
};

function payrollRulesModal() {
  const r = payrollRules();
  const m = modal({
    title: 'قواعد حساب المرتب',
    body: `
      <div class="form-2">
        <div class="form-row"><label>أساس اليوم</label><select id="q-basis">
          <option value="calendar30" ${r.basis === 'calendar30' ? 'selected' : ''}>الأجر ÷ ٣٠</option>
          <option value="workdays" ${r.basis === 'workdays' ? 'selected' : ''}>الأجر ÷ أيام العمل الفعلية</option>
        </select></div>
        <div class="form-row"><label>التأمينات تُحسب على</label><select id="q-on">
          <option value="basic" ${r.insuranceOn === 'basic' ? 'selected' : ''}>الأجر الأساسي</option>
          <option value="gross" ${r.insuranceOn === 'gross' ? 'selected' : ''}>بعد الخصومات</option>
        </select></div>
      </div>
      <div class="form-2">
        <div class="form-row"><label>تأمينات الموظف ٪</label><input id="q-ins" type="number" step="0.25" value="${r.insurance}"></div>
        <div class="form-row"><label>حصة الشركة ٪ (للتكلفة فقط)</label><input id="q-owner" type="number" step="0.25" value="${r.ownerInsurance}"></div>
      </div>
      <div class="form-2">
        <div class="form-row"><label>مضاعف الإضافي</label><input id="q-ot" type="number" step="0.25" value="${r.overtime}"></div>
        <div class="form-row"><label>مضاعف يوم الراحة</label><input id="q-rest" type="number" step="0.25" value="${r.restDay}"></div>
      </div>
      <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:4px">
        <input type="checkbox" id="q-tax" ${r.tax ? 'checked' : ''}> احسب ضريبة كسب العمل</label>
      <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:6px">
        <input type="checkbox" id="q-late" ${r.lateDeduction ? 'checked' : ''}> اخصم التأخير</label>
      <p class="small muted">القواعد بتتحفظ على شركتك، والكشف والقسيمة بيتحسبوا عليها.</p>`,
    footer: `<button class="btn btn-ghost" data-c>إلغاء</button><button class="btn btn-primary" data-ok>حفظ القواعد</button>`
  });
  m.root.querySelector('[data-c]').onclick = m.close;
  m.root.querySelector('[data-ok]').onclick = async (ev) => {
    const rules = {
      basis: $('#q-basis', m.root).value,
      insuranceOn: $('#q-on', m.root).value,
      insurance: Number($('#q-ins', m.root).value) || 0,
      ownerInsurance: Number($('#q-owner', m.root).value) || 0,
      overtime: Number($('#q-ot', m.root).value) || 1.5,
      restDay: Number($('#q-rest', m.root).value) || 2,
      tax: $('#q-tax', m.root).checked,
      lateDeduction: $('#q-late', m.root).checked
    };
    ev.target.disabled = true;
    try {
      await savePayrollRules(rules);
      m.close(); toast('تم حفظ قواعد الحساب');
      document.dispatchEvent(new CustomEvent('rerender'));
    } catch (e) { ev.target.disabled = false; toast('تعذر الحفظ: ' + e.message, true); }
  };
}

function payrollMatchModal() {
  const m = modal({
    title: 'طابق كشف مرتباتك مع حساب اللوحة',
    body: `
      <p class="small muted" style="margin-top:0">ارفع كشف الشهر اللي بتدفعه فعلاً كـ CSV من إكسل،
      أو الصق الجدول زي ما هو من الشيت (اسم أو كود + الصافي). اللوحة تقارن صف بصف.</p>
      <div class="form-row"><label>ملف الكشف (CSV)</label><input type="file" id="q-file" accept=".csv,text/csv"></div>
      <div class="form-row" style="margin-top:10px"><label>أو الصق الجدول هنا</label>
        <textarea id="q-paste" rows="7" placeholder="الاسم&#9;الصافي&#10;أحمد محمود سيد&#9;2945&#10;محمد عبد الرحمن&#9;4067" style="width:100%;font-size:13px"></textarea></div>
      <p class="small muted">لو مفيش عناوين أعمدة، بيفترض إن العمود الأول اسم والتاني صافي. أي أعمدة زيادة بتتجاهل.</p>`,
    footer: `<button class="btn btn-ghost" data-c>إلغاء</button><button class="btn btn-primary" data-paste>طابق الجدول الملصوق</button>`
  });
  m.root.querySelector('[data-c]').onclick = m.close;
  m.root.querySelector('[data-paste]').onclick = (ev) => {
    const txt = (m.root.querySelector('#q-paste').value || '').trim();
    if (!txt) return toast('الصق الجدول الأول', true);
    try {
      const result = reconcileCsv(txt, 'جدول ملصوق', payroll.state.ym);
      payroll.state.match = result;
      m.close();
      document.dispatchEvent(new CustomEvent('rerender'));
      toast('تمت المطابقة: ' + result.matched + ' صف');
    } catch (ex) { toast('تعذر قراءة الجدول: ' + ex.message, true); }
  };
  m.root.querySelector('#q-file').onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const result = reconcileCsv(String(rd.result || ''), f.name, payroll.state.ym);
        payroll.state.match = result;
        m.close();
        document.dispatchEvent(new CustomEvent('rerender'));
        toast('تمت المطابقة: ' + result.matched + ' صف');
      } catch (ex) { toast('تعذر قراءة الملف: ' + ex.message, true); }
    };
    rd.readAsText(f, 'utf-8');
  };
}

function reconcileCsv(text, filename, ym) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) throw new Error('الملف فاضي');
  const cnt = ch => (lines[0].match(new RegExp('\\' + ch, 'g')) || []).length;
  const sep = cnt('\t') >= Math.max(cnt(';'), cnt(',')) && cnt('\t') ? '\t' : (cnt(';') > cnt(',') ? ';' : ',');
  const head = lines[0].split(sep).map(h => h.replace(/^"|"$/g, '').trim());
  let nameIdx = head.findIndex(h => /اسم|name|موظف|employee/i.test(h));
  let netIdx = head.findIndex(h => /صافي|net|مستحق|إجمالي|total/i.test(h));
  const hasHeader = nameIdx >= 0 && netIdx >= 0;
  if (!hasHeader) { nameIdx = 0; netIdx = 1; }
  const ours = payroll.calc(ym);
  const norm = s => String(s || '').replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
  const rows = []; let matched = 0, totalDiff = 0;
  for (const line of (hasHeader ? lines.slice(1) : lines)) {
    const cells = line.split(sep).map(c => c.replace(/^"|"$/g, '').trim());
    const his = cells[nameIdx] || '';
    const hisNet = numFromText(cells[netIdx]);
    if (!his) continue;
    const hit = ours.find(o => norm(o.w.name) === norm(his) || (o.w.code && norm(o.w.code) === norm(his)));
    if (hit) { matched++; totalDiff += (hisNet || 0) - hit.net; }
    rows.push({ his, wid: hit ? hit.w.id : null, ours: hit ? hit.w.name : null, hisNet, oursNet: hit ? Math.round(hit.net) : null, diff: hit ? Math.round((hisNet || 0) - hit.net) : null });
  }
  return { file: filename, text, matched, unmatched: rows.length - matched, totalDiff: Math.round(totalDiff), rows };
}

function payslipFor(workerId, ym = payroll.state.ym) {
  const row = payroll.calc(ym).find(r => r.w.id === workerId);
  if (!row) return toast('مفيش بيانات راتب للموظف ده في الشهر ده', true);
  printPayslip(row, ym);
}

function printPayslip(r, ym) {
  const area = document.getElementById('print-area');
  const rules = payrollRules();
  const line = (k, v, strong) => `<tr><td>${esc(k)}</td><td class="num" style="${strong ? 'font-weight:800' : ''}">${v}</td></tr>`;
  const demoMark = store.demo
    ? '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none"><span style="transform:rotate(-24deg);font-size:64px;font-weight:900;color:rgba(163,22,42,.12);letter-spacing:4px">نسخة تجريبية</span></div>'
    : '';
  area.innerHTML = `
    <div class="ps" style="position:relative">${demoMark}
      <div class="ps-head">
        <div><div class="ps-co">${esc(store.company?.name || 'حضوري')}</div>
          <div class="ps-sub">قسيمة راتب — ${esc(fmt.monthLabel(ym))}</div></div>
        <div class="ps-logo">حضوري</div>
      </div>
      <table class="ps-info"><tbody>
        <tr><td>الموظف: <b>${esc(r.w.name)}</b></td><td>الكود: <b>${esc(r.w.code || '—')}</b></td></tr>
        <tr><td>الوظيفة: <b>${esc(r.w.trade || '—')}</b></td><td>الموقع: <b>${esc(siteName(r.w.site_id))}</b></td></tr>
      </tbody></table>
      <div class="ps-cols">
        <table class="ps-tab"><thead><tr><th colspan="2">المستحقات</th></tr></thead><tbody>
          ${line('الأجر الشهري', fmt.money(r.wage))}
          ${line('أيام الحضور', fmt.num(r.days))}
          ${line('أيام الإجازة', fmt.num(r.leaveDays))}
        </tbody></table>
        <table class="ps-tab"><thead><tr><th colspan="2">الاستقطاعات</th></tr></thead><tbody>
          ${line('خصم الغياب (' + fmt.num(r.absent) + ' يوم)', r.absenceDed ? fmt.money(-r.absenceDed) : '—')}
          ${line('خصم التأخير', r.lateDed ? fmt.money(-r.lateDed) : '—')}
          ${line('تأمينات اجتماعية ' + fmt.num(rules.insurance) + '٪', r.insurance ? fmt.money(-r.insurance) : '—')}
          ${line('ضريبة كسب عمل', r.tax ? fmt.money(-r.tax) : '—')}
        </tbody></table>
      </div>
      <table class="ps-tab ps-net"><tbody>${line('الصافي المستحق', fmt.money(r.net), true)}</tbody></table>
      <p class="ps-note">الحساب على الحضور المسجّل وقواعد الشركة: ${rules.basis === 'workdays' ? 'الأجر ÷ أيام العمل الفعلية' : 'الأجر ÷ ٣٠ يوم'}، والتأخير بأجر الدقيقة${rules.tax ? '، وضريبة كسب العمل' : ''}. راجع الأرقام قبل الصرف.</p>
      <div class="ps-sign"><div>توقيع الموظف</div><div>توقيع الإدارة</div></div>
      <div class="ps-foot">صدر من لوحة تحكم حضوري · ${esc(fmt.fullDate(new Date()))}</div>
    </div>`;
  window.addEventListener('afterprint', () => { area.innerHTML = ''; }, { once: true });
  window.print();
}

function egyptTax(annual) {
  const brackets = [[40000, 0], [55000, 0.10], [70000, 0.15], [200000, 0.20], [400000, 0.225], [1200000, 0.25], [Infinity, 0.275]];
  let prev = 0, tax = 0;
  for (const [cap, rate] of brackets) {
    if (annual > prev) tax += (Math.min(annual, cap) - prev) * rate;
    prev = cap;
    if (annual <= cap) break;
  }
  return tax;
}

/* =====================================================================
   ASSISTANT
   ===================================================================== */
const chatLog = [];
export const assistant = {
  title: 'المساعد الذكي', sub: () => 'اسأل عن حضور شركتك، الموظفين، الإجازات، أو قانون العمل',
  html() {
    if (!store.geminiKey) {
      return `<div class="card" style="max-width:640px">
        <div class="card-h"><h3>شغّل المساعد الذكي</h3></div>
        <p style="font-size:14px;line-height:1.9;color:var(--txt-2)">
          المساعد بيشتغل بمفتاح Gemini بتاعك، وبيتقفل على جهازك (مش بيتبعت لأي حد).
          هاته من <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>
          والصقه هنا، وهيبقى جاهز يسأل عن بيانات شركتك.</p>
        <div class="form-row" style="margin-top:14px"><label>مفتاح Gemini</label>
          <input id="ai-key" placeholder="AIza..." autocomplete="off"></div>
        <button class="btn btn-primary" id="ai-save" style="margin-top:12px">حفظ وتشغيل</button>
      </div>`;
    }
    return `<div class="card" style="display:flex;flex-direction:column;min-height:0">
      <div class="card-h"><h3>مساعد حضوري</h3><span class="sub">بيجاوب من بيانات شركتك</span>
        <span class="spacer"></span><button class="btn btn-ghost btn-sm" id="ai-reset">محادثة جديدة</button></div>
      <div class="chat">
        <div class="chat-log" id="chat-log">
          ${chatLog.length ? chatLog.map(m => `<div class="msg ${m.role === 'user' ? 'me' : 'bot'}">${esc(m.text)}</div>`).join('')
            : `<div class="msg bot">أهلاً 👋 أنا مساعد حضوري. اسألني مثلاً: مين حاضر النهارده؟ مين اتأخر؟ كام يوم إجازة متبقي لمحمد؟ ولا إيه رأيك في غياب موقع أكتوبر الشهر ده.</div>`}
        </div>
        <div class="chips">
          ${['مين حاضر النهارده؟', 'مين أكتر ناس بتتأخر؟', 'ملخص حضور الشهر', 'كام طلب مستني قرار؟']
            .map(q => `<button data-chip="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>
        <div class="chat-input">
          <input id="chat-in" placeholder="اكتب سؤالك…" autocomplete="off">
          <button class="btn btn-primary" id="chat-send">إرسال</button>
        </div>
      </div>
    </div>`;
  },
  mount(root) {
    if (!store.geminiKey) {
      $('#ai-save', root).onclick = () => {
        const v = $('#ai-key', root).value.trim();
        if (!v) return toast('الصق المفتاح الأول', true);
        setGeminiKey(v); toast('تم حفظ المفتاح'); document.dispatchEvent(new CustomEvent('rerender'));
      };
      return;
    }
    const log = $('#chat-log', root);
    const input = $('#chat-in', root);
    const send = async (text) => {
      if (!text) return;
      chatLog.push({ role: 'user', text });
      log.insertAdjacentHTML('beforeend', `<div class="msg me">${esc(text)}</div>`);
      input.value = '';
      log.scrollTop = log.scrollHeight;
      const thinking = el(`<div class="msg bot">بفكر…</div>`);
      log.appendChild(thinking); log.scrollTop = log.scrollHeight;
      try {
        const answer = await askGemini(text);
        thinking.textContent = answer;
        chatLog.push({ role: 'assistant', text: answer });
      } catch (e) {
        thinking.textContent = 'حصل خطأ: ' + e.message;
      }
      log.scrollTop = log.scrollHeight;
    };
    $('#chat-send', root).onclick = () => send(input.value.trim());
    input.onkeydown = e => { if (e.key === 'Enter') send(input.value.trim()); };
    $$('[data-chip]', root).forEach(b => b.onclick = () => send(b.dataset.chip));
    $('#ai-reset', root).onclick = () => { chatLog.length = 0; document.dispatchEvent(new CustomEvent('rerender')); };
  }
};

function companySnapshot() {
  const today = fmt.dateKey(new Date());
  const sessions = buildSessions().filter(s => s.day === today);
  const active = store.workers.filter(w => w.active !== false && !w.deleted);
  const open = sessions.filter(s => s.open);
  const pending = store.requests.filter(r => (r.status || 'pending') === 'pending');
  const late = sessions.filter(s => lateMinutes(s) > 0);
  const rep = reports.data(monthKey());
  return [
    `الشركة: ${store.company?.name || '—'} (كود الدخول ${store.company?.join_code || '—'})`,
    `الموظفون النشطون: ${active.length} — المواقع: ${store.sites.length}`,
    `اليوم ${today}: حاضرون الآن ${open.length}، سجّلوا حضور اليوم ${new Set(sessions.map(s => s.worker_id)).size}، متأخرون ${late.length}`,
    `الموجودون الآن: ${open.slice(0, 20).map(s => workerName(s.worker_id) + ' (' + siteName(s.site_id) + ')' ).join('، ') || 'لا أحد'}`,
    `طلبات معلّقة: ${pending.length} — ${pending.slice(0, 8).map(r => workerName(r.worker_id) + ': ' + (REQ_KIND[r.kind] || r.kind)).join('، ')}`,
    `ملخص الشهر الحالي (${monthKey()}): ` + rep.slice(0, 15).map(r => `${r.w.name}: حضور ${r.days} يوم، تأخير ${r.lateDays} يوم، غياب ${r.absent}`).join(' | '),
    `المواقع: ` + store.sites.map(s => `${s.name} (نطاق ${s.radius}م، شيفت ${s.shift_start || '—'}–${s.shift_end || '—'})`).join(' | ')
  ].join('\n');
}

async function askGemini(text) {
  const sys = `أنت "مساعد حضوري"، مساعد موارد بشرية مصري داخل لوحة تحكم شركة.
اتكلم عربي مصري بسيط ومهني، وباختصار. استخدم الأرقام من البيانات المرفقة فقط، ولو الرقم مش موجود قول إنه مش متاح في البيانات.
متخترعش أرقام ولا أسماء. لو السؤال عن قانون العمل المصري، جاوب بشكل عام ووضح إنه استرشادي.
بيانات الشركة الآن:
${companySnapshot()}`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(store.geminiKey)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sys }] },
      contents: [...chatLog.slice(-8).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] }))],
      generationConfig: { temperature: 0.3, maxOutputTokens: 900 }
    })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || 'الخدمة مش متاحة، راجع المفتاح');
  const parts = j?.candidates?.[0]?.content?.parts || [];
  const out = parts.map(p => p.text).filter(Boolean).join('\n').trim();
  if (!out) throw new Error('مفيش رد من الموديل');
  return out;
}

/* =====================================================================
   SETTINGS
   ===================================================================== */
export const settings = {
  title: 'الإعدادات', sub: () => 'بيانات الشركة والمفتاح والنسخ الاحتياطي',
  html() {
    const c = store.company || {};
    const u = store.session?.user || {};
    return `
    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h3>الشركة</h3></div>
        <div style="display:grid;gap:10px;font-size:14px">
          <div style="display:flex;justify-content:space-between"><span class="muted">الاسم</span><b>${esc(c.name || '—')}</b></div>
          <div style="display:flex;justify-content:space-between"><span class="muted">كود الدخول للموظفين</span>
            <b class="mono" style="letter-spacing:2px">${esc(c.join_code || '—')}</b></div>
          <div style="display:flex;justify-content:space-between"><span class="muted">صلاحيتك</span><b>${esc(store.member?.role || '—')}</b></div>
          <div style="display:flex;justify-content:space-between"><span class="muted">الحساب</span><b>${esc(u.email || '—')}</b></div>
          <div style="display:flex;justify-content:space-between"><span class="muted">آخر مزامنة</span><b>${store.loadedAt ? fmt.timeSec(store.loadedAt) : '—'}</b></div>
        </div>
        <p class="small muted" style="margin-top:12px">كود الدخول ده اللي بتديه للموظفين عشان يسجلوا في التطبيق.</p>
      </div>

      <div class="card">
        <div class="card-h"><h3>المساعد الذكي</h3></div>
        <div class="form-row"><label>مفتاح Gemini</label>
          <input id="set-key" value="${store.geminiKey ? '••••••••••••••••' : ''}" placeholder="الصق المفتاح هنا">
        </div>
        <button class="btn btn-primary btn-sm" id="set-key-save" style="margin-top:10px;width:fit-content">حفظ المفتاح</button>
        <p class="small muted" style="margin-top:10px">المفتاح بيتخزن على جهازك بس. هاته من
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h3>النسخ الاحتياطي</h3></div>
        <p class="small muted">نزّل نسخة من البيانات المعروضة دلوقتي (موظفين، مواقع، حضور، طلبات) كملف JSON.</p>
        <button class="btn btn-ghost btn-sm" id="set-export" style="margin-top:10px">تنزيل نسخة JSON</button>
      </div>
      <div class="card">
        <div class="card-h"><h3>عن البرنامج</h3></div>
        <div style="font-size:13.5px;line-height:2;color:var(--txt-2)">
          <div>حضوري جلوبال — لوحة التحكم على الويب · إصدار ${CONFIG.VERSION}</div>
          <div>محمد ماجد · مالك ومطوّر حضوري جلوبال</div>
          <div><a href="https://zecom8783-coder.github.io/zeko-site/apps/hodory/" target="_blank" rel="noopener">صفحة البرنامج</a></div>
        </div>
      </div>
    </div>`;
  },
  mount(root) {
    $('#set-key-save', root).onclick = () => {
      const v = $('#set-key', root).value.trim();
      if (!v || v.startsWith('•')) return toast('الصق مفتاح جديد', true);
      setGeminiKey(v); toast('تم حفظ المفتاح');
    };
    $('#set-export', root).onclick = () => {
      const data = {
        exported_at: new Date().toISOString(), company: store.company,
        sites: store.sites, workers: store.workers, requests: store.requests,
        punches_last_75d: store.punches.length
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `hodory-backup-${fmt.dateKey(new Date())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      toast('تم تنزيل النسخة');
    };
  }
};
