// Demo data — clearly labelled sample company, never mixed with real data.
export function demoData(store) {
  const cid = 'demo-company';
  store.company = { id: cid, name: 'شركة النور للمقاولات (تجريبي)', join_code: '4821', prefs: {}, ai_enabled: true };
  store.member = { role: 'owner', company_id: cid };
  const sites = [
    { id: 's1', name: 'موقع التجمع الخامس', lat: 30.0086, lon: 31.4913, radius: 150, strict: true, shift_start: '08:00', shift_end: '17:00', shift_grace: 15 },
    { id: 's2', name: 'موقع 6 أكتوبر', lat: 29.9697, lon: 30.9443, radius: 200, strict: true, shift_start: '08:30', shift_end: '17:30', shift_grace: 20 },
    { id: 's3', name: 'المخزن الرئيسي - العبور', lat: 30.2139, lon: 31.4717, radius: 120, strict: false, shift_start: '09:00', shift_end: '18:00', shift_grace: 15 }
  ];
  const names = ['أحمد محمود سيد','محمد عبد الرحمن','خالد إبراهيم','مصطفى كامل','عمرو حسن','يوسف الشريف',
    'إسلام طارق','محمود عبد الله','كريم فؤاد','سيد علي','هشام رمضان','وليد سمير',
    'أيمن جابر','طارق منصور','شريف عادل','حاتم صلاح','نادر فتحي','سامح رشاد'];
  const workers = names.map((n, i) => ({
    id: 'w' + (i + 1), company_id: cid, name: n, code: String(1001 + i),
    phone: '010' + (20000000 + i * 137).toString().slice(0, 8),
    trade: ['نجار','حداد','عامل','مشرف','كهربائي','سباك'][i % 6],
    site_id: sites[i % 3].id, monthly_wage: [7000, 8500, 6000, 12000, 9000][i % 5],
    rate: 0, active: true, deleted: false
  }));
  const punches = [];
  const now = new Date();
  let pid = 1;
  for (let back = 12; back >= 0; back--) {
    const day = new Date(now); day.setDate(day.getDate() - back);
    const wd = day.getDay();
    if (wd === 5) continue; // الجمعة
    workers.forEach((w, i) => {
      if (Math.random() < 0.12) return; // غياب
      const site = sites.find(s => s.id === w.site_id) || sites[0];
      const [sh, sm] = site.shift_start.split(':').map(Number);
      const late = Math.random() < 0.28 ? Math.floor(Math.random() * 45) : Math.floor(Math.random() * 8);
      const inAt = new Date(day); inAt.setHours(sh, sm + late, Math.floor(Math.random() * 50), 0);
      const outAt = new Date(inAt); outAt.setMinutes(outAt.getMinutes() + 480 + Math.floor(Math.random() * 90));
      if (back === 0 && i > 8) {
        punches.push({ id: 'p' + pid++, company_id: cid, worker_id: w.id, site_id: w.site_id, type: 'in', ts: inAt.toISOString(), lat: site.lat, lon: site.lon, accuracy: 12, flags: [], photo: null });
        return;
      }
      punches.push({ id: 'p' + pid++, company_id: cid, worker_id: w.id, site_id: w.site_id, type: 'in', ts: inAt.toISOString(), lat: site.lat, lon: site.lon, accuracy: 12, flags: [], photo: null });
      punches.push({ id: 'p' + pid++, company_id: cid, worker_id: w.id, site_id: w.site_id, type: 'out', ts: outAt.toISOString(), lat: site.lat, lon: site.lon, accuracy: 12, flags: [], photo: null });
    });
  }
  const requests = [
    { id: 'r1', company_id: cid, worker_id: 'w1', kind: 'leave', subtype: 'annual', from_day: fmtDay(1), to_day: fmtDay(3), reason: 'سفر للأسرة', status: 'pending', created_at: new Date().toISOString() },
    { id: 'r2', company_id: cid, worker_id: 'w4', kind: 'permission', from_day: fmtDay(0), to_day: fmtDay(0), start_time: '12:00', end_time: '15:00', reason: 'موعد في المستشفى', status: 'pending', created_at: new Date().toISOString() },
    { id: 'r3', company_id: cid, worker_id: 'w7', kind: 'advance', reason: 'سلفة 2000 جنيه', status: 'pending', created_at: new Date().toISOString() },
    { id: 'r4', company_id: cid, worker_id: 'w2', kind: 'overtime', from_day: fmtDay(-1), to_day: fmtDay(-1), reason: 'صبة خرسانة', status: 'accepted', decided_at: new Date().toISOString(), created_at: new Date().toISOString() },
    { id: 'r5', company_id: cid, worker_id: 'w9', kind: 'leave', subtype: 'sick', from_day: fmtDay(-4), to_day: fmtDay(-3), reason: 'إجازة مرضية بتقرير', status: 'rejected', created_at: new Date().toISOString() }
  ];
  store.sites = sites; store.workers = workers; store.punches = punches;
  store.requests = requests; store.shifts = []; store.activity = [];
  function fmtDay(offset) {
    const d = new Date(); d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  }
}
