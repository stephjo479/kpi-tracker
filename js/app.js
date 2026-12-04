/* =========================================================
   KPI TRACKER — aplikasi utama
   ========================================================= */
(function () {
  'use strict';
  // pengaman: bila js/i18n.js belum termuat (cache lama), aplikasi tetap jalan dalam Bahasa Indonesia
  var I18N = window.I18N || { LANGS: [['id', 'Indonesia', 'ID']], lang: function () { return 'id'; }, locale: function () { return 'id-ID'; }, tr: function (s) { return s; }, set: function () { }, start: function () { } };

  /* ---------------- STATE ---------------- */
  var S = {
    token: Store.get('token'),
    user: Store.getJSON('user'),
    data: Store.getJSON('cache_data'),
    yt: Store.getJSON('cache_yt'),
    hist: {},
    vidByCh: {},
    publicInfo: Store.getJSON('cache_public'),
    form: null,
    editId: null,
    dirty: false,
    kpi: { period: 'auto', from: '', to: '', division: 'ALL' },
    rep: { who: null, range: 'last7' },
    ch: { division: 'ALL', q: '', sort: 'views', mine: false },
    vid: { sort: 'new', kind: 'ALL' },
    adminTab: 'employees',
    update: null,
    installEvt: null,
    loading: false,
    syncing: false
  };

  /* ---------------- UTIL ---------------- */
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var NF = new Intl.NumberFormat(I18N.locale(), { maximumFractionDigits: 1 });
  var NC = new Intl.NumberFormat(I18N.locale(), { notation: 'compact', maximumFractionDigits: 1 });
  function fmtN(n) { return n == null || !isFinite(n) ? '—' : NF.format(n); }
  function fmtC(n) { return n == null || !isFinite(n) ? '—' : Math.abs(n) < 10000 ? NF.format(n) : NC.format(n); }
  function fmtPct(x) { return x == null || !isFinite(x) ? '—' : Math.round(x * 100) + '%'; }
  function signed(n, compact) { if (n == null) return '—'; return (n > 0 ? '+' : '') + (compact ? fmtC(n) : fmtN(n)); }
  function fmtDate(d, opt) {
    if (!d) return '';
    var p = d.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(I18N.locale(), Object.assign({ timeZone: 'UTC', day: 'numeric', month: 'short' }, opt || {}));
  }
  function fmtDay(d) { return fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function relTime(ts) {
    if (!ts) return 'belum pernah';
    var s = (Date.now() - new Date(ts).getTime()) / 1000;
    if (s < 60) return 'baru saja';
    if (s < 3600) return Math.floor(s / 60) + ' menit lalu';
    if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
    if (s < 86400 * 30) return Math.floor(s / 86400) + ' hari lalu';
    return new Date(ts).toLocaleDateString(I18N.locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function dur(sec) { sec = sec || 0; var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); }
  function initials(name) {
    var n = String(name || '?').replace(/^@/, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
    var parts = n.split(/\s+/);
    return ((parts[0] || '?')[0] + (parts[1] ? parts[1][0] : (parts[0] || '').slice(1, 2))).toUpperCase();
  }
  function cap(s) { return String(s || '').toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }); }

  var DIV = {
    DEV: { label: 'Channel Development', short: 'Development', color: '--dev' },
    STAFF: { label: 'Staff Channel / Internal Production', short: 'Staff / Internal', color: '--staff' },
    CLIENT: { label: 'Client Channel', short: 'Client', color: '--client' },
    OTHER: { label: 'Lainnya', short: 'Lainnya', color: '--other' }
  };
  function divBadge(d) { d = DIV[d] ? d : 'OTHER'; return '<span class="badge div-' + d + '">' + esc(DIV[d].short) + '</span>'; }

  /* Jabatan: BOSS / MANAGER / STAFF (kolom POSITION di sheet EMPLOYEES) */
  var POS = { BOSS: 'Bos', MANAGER: 'Manager', STAFF: 'Staff' };
  function posOf(x) { var p = String((x && x.position) || '').toUpperCase(); return POS[p] ? p : 'STAFF'; }
  function posBadge(x) {
    var p = posOf(x);
    if (p === 'STAFF') return '<span class="badge st-none">Staff</span>';
    return '<span class="badge pos-' + p + '">' + icon(p === 'BOSS' ? 'crown' : 'admin') + POS[p] + '</span>';
  }
  function roleLabel(u) {
    if (!u) return '';
    var p = posOf(u);
    if (p !== 'STAFF') return POS[p] + (u.role === 'ADMIN' ? ' · Admin' : u.role === 'VIEWER' ? ' · Lihat semua' : '');
    return u.role === 'ADMIN' ? 'Staff · Admin' : u.role === 'VIEWER' ? 'Pimpinan' : 'Staff';
  }
  function leaders(pos) { return D().employees.filter(function (e) { return e.active && posOf(e) === pos; }); }
  function managerNames() {
    var m = S.data ? leaders('MANAGER').map(function (e) { return e.name; }) : ((S.publicInfo && S.publicInfo.managers) || []);
    return m.map(cap).join(' / ');
  }

  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    report: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM9 11h6M9 15h4"/>',
    kpi: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    yt: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
    admin: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    trend: '<path d="m23 6-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
    wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    logo: '<path d="M5 19v-6M11 19V5M17 19v-9"/><path d="M3 21h18"/>',
    sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    subs: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    crown: '<path d="M3 18h18M4 18 3 7l5 4 4-7 4 7 5-4-1 11"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2 1-1.2 1.9M12 17h.01"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="9" rx="2"/><path d="M7 14h10v7H7z"/>'
  };
  function icon(n, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }

  function statusBadge(g) {
    var ic = g.status === 'good' ? 'check' : g.status === 'none' ? '' : 'alert';
    return '<span class="badge st-' + g.status + '">' + (ic ? icon(ic) : '') + esc(g.label) + '</span>';
  }
  function barClass(p) { return p == null ? '' : p >= 0.9 ? 'good' : p >= 0.6 ? 'warning' : 'critical'; }
  function bar(p, thin) { var w = p == null ? 0 : Math.max(0, Math.min(1, p)) * 100; return '<div class="bar ' + (thin ? 'thin ' : '') + barClass(p) + '"><span style="width:' + w + '%"></span></div>'; }

  /* ---------------- TOAST & MODAL ---------------- */
  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' error' : '');
    // 1.16.2: panduan — kesalahan yang dikenali diberi petunjuk + tombol menuju langkah yang benar
    var hp = type === 'error' && S.token ? errHelp(msg) : null, life = type === 'error' ? (hp ? 12000 : 4200) : 2600;
    if (hp) {
      el.className += ' has-help';
      var m1 = document.createElement('div'); m1.textContent = msg; el.appendChild(m1);
      var m2 = document.createElement('div'); m2.className = 'toast-hint'; m2.textContent = hp.hint; el.appendChild(m2);
      if (hp.id) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.setAttribute('data-act', 'help'); b.setAttribute('data-id', hp.id); b.textContent = 'Lihat caranya'; el.appendChild(b); }
    } else el.textContent = msg;
    $('#toast-host').appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, life);
    setTimeout(function () { el.remove(); }, life + 400);
  }
  var modalClose = null;
  function openModal(o) {
    closeModal();
    var host = $('#modal-host');
    host.innerHTML = '<div class="modal-backdrop"><div class="modal ' + (o.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2 class="ellipsis">' + o.title + '</h2><button class="btn ghost icon" data-act="modal-close" aria-label="Tutup">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' + o.body + '</div>' + (o.foot ? '<div class="modal-foot">' + o.foot + '</div>' : '') + '</div></div>';
    var bd = $('.modal-backdrop', host);
    bd.addEventListener('mousedown', function (e) { if (e.target === bd) closeModal(); });
    modalClose = o.onClose || null;
    if (o.mount) o.mount($('.modal', host));
    var f = $('input:not([type=hidden]):not([readonly]),select,textarea', host);
    if (f && window.innerWidth > 700) setTimeout(function () { f.focus(); }, 50);
  }
  function closeModal() {
    var host = $('#modal-host');
    if (host && host.innerHTML) { host.innerHTML = ''; if (modalClose) { var f = modalClose; modalClose = null; f(); } }
  }
  function confirmBox(title, msg, okLabel, danger) {
    return new Promise(function (resolve) {
      var done = false;
      openModal({
        title: esc(title), body: '<p class="text-2">' + msg + '</p>',
        foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn ' + (danger ? 'danger' : '') + '" id="confirm-ok">' + esc(okLabel || 'Ya') + '</button>',
        mount: function (m) { $('#confirm-ok', m).onclick = function () { done = true; closeModal(); resolve(true); }; },
        onClose: function () { if (!done) resolve(false); }
      });
    });
  }

  /* ---------------- DATA HELPERS ---------------- */
  function D() { return S.data || { channels: [], employees: [], reports: [], config: {} }; }
  function cfg() { return D().config || {}; }
  function isAdmin() { return !!S.user && S.user.role === 'ADMIN'; }
  /** VIEWER = pimpinan (Mr. Kim): lihat semua KPI & absensi, tanpa gaji & tanpa edit. */
  function isViewer() { return !!S.user && S.user.role === 'VIEWER'; }
  function seeAll() { return isAdmin() || isViewer() || /^true$/i.test(String(cfg().EMPLOYEE_SEE_ALL)); }
  var tzFmt = {};
  function dateInTz(date) {
    var tz = cfg().TIMEZONE || 'Asia/Jakarta';
    try {
      if (!tzFmt[tz]) tzFmt[tz] = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
      return tzFmt[tz].format(date);
    } catch (e) { return date.toISOString().slice(0, 10); }
  }
  function today() { return dateInTz(new Date()); }
  function myChannels() { var me = S.user && S.user.name; return D().channels.filter(function (c) { return c.employees.indexOf(me) >= 0; }); }
  function channelByKey(k) { return D().channels.filter(function (c) { return c.key === k; })[0]; }
  function ytOf(c) { return c && S.yt && S.yt.channels ? S.yt.channels[c.key] : null; }
  function chTitle(c) { var y = ytOf(c); return (y && y.title) || c.name; }
  function indexYT() {
    S.vidByCh = {};
    ((S.yt && S.yt.videos) || []).forEach(function (v) { (S.vidByCh[v.ch] = S.vidByCh[v.ch] || []).push(v); });
  }
  function videosOf(c) { var y = ytOf(c); return y && y.id ? (S.vidByCh[y.id] || []) : []; }
  function minSec(c) { return (Number(c && c.minDuration) || 0) * 60; }
  function videoValid(c, v) { return !minSec(c) || (v.d || 0) >= minSec(c); }
  function uploadsIn(c, from, to) {
    return videosOf(c).filter(function (v) { var d = dateInTz(new Date(v.p)); return d >= from && d <= to && videoValid(c, v); }).length;
  }
  function kpiRange(from, to) {
    var d = D();
    return KPI.compute({ channels: d.channels, reports: d.reports, employees: d.employees, attendance: d.attendance, permissions: d.permissions, projects: d.projects, progressLog: d.progressLog, tasks: d.tasks || [], taskLog: d.taskLog || [], channelStats: d.channelStats || {}, from: from, to: to, today: today(), config: d.config });
  }
  function kpiPeriod(kind) { var r = KPI.periodRange(kind, today()); return kpiRange(r.from, r.to); }
  /* ---- 1.15: penilaian per periode gajian tiap orang (EVAL_BASIS = PAYDAY) ---- */
  function payDaysMap() { var m = D().payDays; if (m) return m; var o = {}; if (D().payDay && S.user) o[S.user.name] = D().payDay; return o; }
  function payBasis() { return String(cfg().EVAL_BASIS || 'MONTH').toUpperCase() !== 'MONTH' && Object.keys(payDaysMap()).length > 0; }
  /** KPI per periode gajian: offset 0 = berjalan, -1 = lalu; ym = paksa bulan gajian. Tanpa tanggal gajian → bulan kalender. */
  function kpiPay(offset, ym) {
    var d = D(), t = today(), r = ym ? { from: ym + '-01', to: KPI.monthEnd(ym + '-01') } : KPI.periodRange(offset ? 'lastmonth' : 'month', t);
    return KPI.computeGroups({ channels: d.channels, reports: d.reports, employees: d.employees, attendance: d.attendance, permissions: d.permissions, projects: d.projects, progressLog: d.progressLog, tasks: d.tasks || [], taskLog: d.taskLog || [], channelStats: d.channelStats || {}, from: r.from, to: r.to, today: t, config: d.config },
      KPI.payRanges(payDaysMap(), t, offset || 0, ym));
  }
  function kpiEval() { return payBasis() ? kpiPay(0) : kpiPeriod('month'); }
  function evalWord() { return payBasis() ? 'Periode gajian ini' : 'Bulan ini'; }
  /* ---- 1.8: pembagian tugas di dalam channel (siapa mengerjakan apa) ---- */
  function membersOf(c) { return c ? KPI.channelMembers(c) : []; }
  function memberOf(c, name) { return membersOf(c).filter(function (m) { return m.name === name; })[0] || null; }
  /** Orang ini dinilai dari progres proyek (bukan jumlah video) di channel c? */
  function isProgFor(c, name) { var m = memberOf(c, name); return m ? m.mode === 'PROGRESS' : !!c && c.kpiMode === 'PROGRESS'; }
  function countMembers(c) { return membersOf(c).filter(function (m) { return m.mode === 'COUNT'; }); }
  function progMembers(c) { return membersOf(c).filter(function (m) { return m.mode === 'PROGRESS'; }); }
  /** Jumlah output di laporan. Laporan anggota ber-mode progres tidak dihitung sebagai output. name = hanya orang itu. */
  function channelActual(key, from, to, name) {
    var prog = {};
    progMembers(channelByKey(key)).forEach(function (m) { prog[m.name] = 1; });
    return D().reports.filter(function (r) { return r.channel === key && r.date >= from && r.date <= to && !prog[r.employee] && r.review !== 'REVISI' && (!name || r.employee === name); })
      .reduce(function (s, r) { return s + (Number(r.qty) || 0); }, 0);
  }
  /** Target output hari ini = jumlah target anggota mode jumlah (atau target satu orang bila name diisi). */
  function channelTargetToday(c, name) {
    var t = today(), k = KPI.normalizeConfig(cfg());
    if (!c || !(name ? isWorkFor(name, t) : KPI.isWorkday(t, k))) return 0;
    return countMembers(c).filter(function (m) { return !name || m.name === name; })
      .reduce(function (s, m) { return s + KPI.dailyTarget(m.target, t, k); }, 0);
  }
  function periodWord() { var p = String(cfg().TARGET_PERIOD || 'DAILY').toUpperCase(); return p === 'WEEKLY' ? 'minggu' : p === 'MONTHLY' ? 'bulan' : 'hari'; }
  /** Chip "Ava · Shorts" */
  function memberChip(m, me) {
    return '<span class="badge mem-chip' + (m.mode === 'PROGRESS' ? ' prog' : '') + (me && m.name === me ? ' me' : '') + '">' + icon(m.mode === 'PROGRESS' ? 'trend' : 'video') +
      '<span>' + esc(cap(m.name)) + '</span>' + (m.label ? '<span class="mem-label">' + esc(m.label) + '</span>' : '') + '</span>';
  }
  function memberChips(c) {
    var me = S.user && S.user.name, list = membersOf(c);
    return list.length ? '<div class="mem-chips">' + list.map(function (m) { return memberChip(m, me); }).join('') + '</div>' : '<span class="xs muted">Belum ada yang memegang channel ini.</span>';
  }
  function channelProjects(c) { return projectsAll().filter(function (p) { return p.channel === c.key; }); }
  /** Ringkasan proyek aktif channel: { n, avg } */
  function projSummary(list) {
    var act = list.filter(function (p) { return p.status === 'ACTIVE'; });
    return { n: act.length, avg: act.length ? act.reduce(function (s, p) { return s + (Number(p.progress) || 0); }, 0) / act.length : null };
  }
  function avatar(c, cls) {
    var y = ytOf(c);
    var d = c.division || 'OTHER';
    if (y && y.thumb) return '<div class="avatar ' + (cls || '') + '"><img src="' + esc(y.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></div>';
    return '<div class="avatar div-' + d + ' ' + (cls || '') + '">' + esc(initials(chTitle(c))) + '</div>';
  }
  function personAvatar(name, cls) { return '<div class="avatar ' + (cls || '') + '">' + esc(initials(name)) + '</div>'; }
  function parseMoney(s) { var m = String(s || '').match(/\d[\d.,]*/); if (!m) return 0; return Number(m[0].replace(/[.,](?=\d{3}(\D|$))/g, '').replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '')) || 0; }
  function nextPayday(s) {
    var m = String(s || '').match(/(\d{1,2})/);
    if (!m) return null;
    var day = Math.min(31, Math.max(1, +m[1]));
    var t = today(), y = +t.slice(0, 4), mo = +t.slice(5, 7);
    function mk(yy, mm) { var last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return yy + '-' + String(mm).padStart(2, '0') + '-' + String(Math.min(day, last)).padStart(2, '0'); }
    var d = mk(y, mo);
    if (d < t) d = mo === 12 ? mk(y + 1, 1) : mk(y, mo + 1);
    return d;
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }

  /* ---- 1.8: draf isian (tidak hilang bila aplikasi tertutup, baterai habis, atau sinyal putus) ---- */
  function draftKey(kind) { return 'draft_' + kind + '_' + ((S.user && S.user.name) || '-'); }
  function draftGet(kind) {
    var d = Store.getJSON(draftKey(kind));
    if (!d || !S.user || d.user !== S.user.name) return null;
    if (Date.now() - (d.savedAt || 0) > 3 * 864e5) { draftClear(kind); return null; }
    return d;
  }
  function draftSet(kind, data) { if (!S.user) return; data.user = S.user.name; data.savedAt = Date.now(); Store.setJSON(draftKey(kind), data); }
  function draftClear(kind) { Store.set(draftKey(kind), null); }
  function saveRepDraft() {
    var f = S.form; if (!f || S.editId) return;
    draftSet('rep', { form: { employee: f.employee, channel: f.channel, date: f.date, task: f.task, qty: f.qty, links: f.links, notes: f.notes, genOn: f.genOn, gen: f.gen, genFor: f.genFor, edit: f.edit, editPct: f.editPct } });
  }

  /* ---------------- LOADING ---------------- */
  function handleErr(e) {
    if (e && e.code === 'AUTH') { logout(true); toast(e.message, 'error'); return; }
    toast((e && e.message) || 'Terjadi kesalahan.', 'error');
  }
  function canRerender() {
    if ($('#modal-host').innerHTML) return false;
    if (S.dirty && (route().name === 'report' || route().name === 'attendance')) return false;
    if (document.querySelector('.comic-backdrop')) return false;
    var a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return false;
    return true;
  }
  /** Nilai CONFIG yang terlanjur diubah Google Sheets jadi jam/tanggal ("Sat Dec 30 1899 09:00:00 …") → "09:00" / "2026-10-12". */
  function normCfg(o) {
    if (!o) return o;
    ['WORK_START', 'WORK_END', 'FOOTAGE_MAX_TIME'].forEach(function (k) {
      if (o[k] == null || o[k] === '') return;
      var m = String(o[k]).match(/(\d{1,2})[:.](\d{2})/);
      if (m) o[k] = ('0' + m[1]).slice(-2) + ':' + m[2];
    });
    ['ATTENDANCE_START', 'GO_LIVE_DATE'].forEach(function (k) {
      var v = o[k]; if (v == null || v === '') return;
      v = String(v);
      if (/^\d{4}-\d{2}-\d{2}/.test(v)) { o[k] = v.slice(0, 10); return; }
      var t = Date.parse(v.replace(/\s*\(.*\)\s*$/, ''));
      o[k] = isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: o.TIMEZONE || 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)) : '';
    });
    ['OFFICE_LAT', 'OFFICE_LNG'].forEach(function (k) { if (o[k] != null) o[k] = String(o[k]).trim().replace(',', '.'); });
    return o;
  }
  function normData(d) { if (d) { normCfg(d.config); if (d.admin) normCfg(d.admin.configRaw); dropTrialData(d); } return d; }
  /** Tanggal go-live bila sudah berjalan (hari ini >= GO_LIVE_DATE); '' selama masa uji coba. */
  function goLiveCut(c, t) {
    var g = String((c && c.GO_LIVE_DATE) || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(g) && t && t >= g ? g : '';
  }
  /** 1.9.1: data sebelum tanggal go-live = uji coba → tidak ditampilkan & tidak dihitung di mana pun. */
  function dropTrialData(d) {
    var tz = (d.config && d.config.TIMEZONE) || 'Asia/Jakarta', t = d.today;
    if (!t) { try { t = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { t = new Date().toISOString().slice(0, 10); } }
    var g = goLiveCut(d.config, t);
    if (!g) return;
    ['reports', 'attendance', 'progressLog', 'taskLog', 'alerts'].forEach(function (k) {
      if (Array.isArray(d[k])) d[k] = d[k].filter(function (x) { return String((x && x.date) || '') >= g; });
    });
    if (Array.isArray(d.permissions)) d.permissions = d.permissions.filter(function (p) { return String((p && (p.to || p.from)) || '') >= g; });
    ['projects', 'tasks'].forEach(function (k) {
      if (Array.isArray(d[k])) d[k] = d[k].filter(function (x) { return x && (x.status === 'ACTIVE' || !x.end || x.end >= g); });
    });
  }
  normData(S.data);

  function loadData(silent) {
    if (!S.token) return Promise.resolve();
    if (!silent) S.loading = true;
    return API.call('getData').then(function (d) {
      S.data = normData(d); S.user = d.user; S.loading = false;
      if (adoptUserLang(d.user)) { Store.setJSON('user', d.user); Store.setJSON('cache_data', d); return; }
      syncClock(d.serverTime);
      Store.setJSON('user', d.user); Store.setJSON('cache_data', d);
      try { maybeNotifyPayroll(); } catch (e) { }
      setTimeout(function () { try { maybeAskAlerts(); } catch (e) { } }, 700);
      if (!silent || canRerender()) render();
    }).catch(function (e) { S.loading = false; if (!silent || e.code === 'AUTH') handleErr(e); });
  }
  function loadYT(silent) {
    if (!S.token) return Promise.resolve();
    return API.call('getYouTube').then(function (y) {
      S.yt = y; S.hist = {}; Store.setJSON('cache_yt', y); indexYT();
      if (!silent || canRerender()) render();
    }).catch(function (e) { if (!silent) handleErr(e); });
  }
  function loadHistory(channelId) {
    if (!channelId || S.hist[channelId]) return;
    S.hist[channelId] = 'loading';
    API.call('getHistory', { channelId: channelId, days: 30 }).then(function (h) {
      S.hist[channelId] = h;
      if (canRerender()) render();
    }).catch(function (e) { S.hist[channelId] = null; handleErr(e); });
  }

  /* ---------------- AUTH ---------------- */
  function logout(silent) {
    // keluar manual → draf dibuang; sesi habis (silent) → draf disimpan agar bisa dikirim setelah login lagi
    if (!silent && S.user) { draftClear('rep'); draftClear('co'); }
    ['token', 'user', 'cache_data', 'cache_yt'].forEach(function (k) { Store.set(k, null); });
    S.token = null; S.user = null; S.data = null; S.yt = null; S.form = null; S.editId = null;
    closeModal();
    location.hash = '';
    render();
    if (!silent) toast('Kamu sudah keluar.');
  }

  /* ---------------- THEME ---------------- */
  function theme() { return Store.get('theme') || 'system'; }
  function setTheme(t) {
    Store.set('theme', t);
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    applyLook();
    render();
  }
  function effectiveDark() { var t = theme(); return t === 'dark' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  /** 1.11: gaya tampilan (skin). Terang/Gelap tetap berlaku di setiap gaya. */
  var SKINS = [
    ['classic', 'Klasik', 'Tampilan bawaan: cerah & ceria'],
    ['sky', 'Langit', 'Langit biru & awan ala anime'],
    ['manga', 'Manga', 'Komik: garis tinta tebal & halftone'],
    ['minimal', 'Minimalis', 'Bersih, tenang, tanpa hiasan']
  ];
  function skin() { var k = Store.get('skin'); return SKINS.some(function (x) { return x[0] === k; }) ? k : 'classic'; }
  function applyLook() {
    var el = document.documentElement, k = skin();
    if (k === 'classic') el.removeAttribute('data-skin'); else el.setAttribute('data-skin', k);
    el.setAttribute('data-mode', effectiveDark() ? 'dark' : 'light');
    var bg = getComputedStyle(el).getPropertyValue('--bar').trim() || getComputedStyle(el).getPropertyValue('--bg').trim();
    $$('meta[name="theme-color"]').forEach(function (m) { if (bg) { m.removeAttribute('media'); m.setAttribute('content', bg); } });
  }
  function setSkin(k) { Store.set('skin', k === 'classic' ? null : k); applyLook(); render(); }
  function skinPicker() {
    var cur = skin();
    return '<div class="skin-grid">' + SKINS.map(function (x) {
      return '<button type="button" class="skin-card' + (cur === x[0] ? ' active' : '') + '" data-act="skin" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' +
        '<span class="skin-prev skin-prev-' + x[0] + '" aria-hidden="true"><i></i><b></b><u></u></span>' +
        '<span class="skin-name">' + x[1] + '</span><span class="skin-desc">' + x[2] + '</span></button>';
    }).join('') + '</div>';
  }
  function heroRing() { return { color: getCss('--hero-ring') || (effectiveDark() ? getCss('--accent') : '#ffffff'), track: getCss('--hero-ring-track') || (effectiveDark() ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.25)') }; }

  /* ---------------- UPDATER ---------------- */
  var Updater = {
    reg: null, waiting: null,
    init: function () {
      if (!('serviceWorker' in navigator) || /[?&]nosw/.test(location.search)) return;
      var self = this, refreshing = false;
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        self.reg = reg;
        if (reg.waiting && navigator.serviceWorker.controller) self.found(reg.waiting);
        reg.addEventListener('updatefound', function () {
          var w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', function () {
            if (w.state === 'installed' && navigator.serviceWorker.controller) self.found(w);
          });
        });
        setInterval(function () { reg.update().catch(function () { }); }, 30 * 60 * 1000);
      }).catch(function () { });
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (refreshing) return; refreshing = true; location.reload();
      });
    },
    found: function (worker) {
      this.waiting = worker;
      fetch('version.js?nocache=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (txt) {
        S.update = parseVersion(txt);
      }).catch(function () { S.update = { v: 'baru', notes: [] }; }).then(function () { renderUpdateSlot(); });
    },
    apply: function () {
      if (this.waiting) { this.waiting.postMessage('SKIP_WAITING'); toast('Memasang pembaruan…'); setTimeout(function () { location.reload(); }, 4000); }
      else location.reload();
    },
    check: function () {
      var self = this;
      if (!this.reg) return Promise.resolve('nosw');
      return this.reg.update().then(function () {
        return new Promise(function (res) { setTimeout(function () { res(self.waiting || self.reg.waiting || self.reg.installing ? 'found' : 'latest'); }, 1500); });
      });
    }
  };
  function parseVersion(txt) {
    var v = (txt.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/) || [])[1] || '?';
    var date = (txt.match(/APP_RELEASE_DATE\s*=\s*['"]([^'"]+)['"]/) || [])[1] || '';
    var block = (txt.match(/APP_RELEASE_NOTES\s*=\s*\[([\s\S]*?)\];/) || [])[1] || '';
    var notes = [], re = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g, m;
    while ((m = re.exec(block))) notes.push((m[1] != null ? m[1] : m[2]).replace(/\\(.)/g, '$1'));
    return { v: v, date: date, notes: notes };
  }
  function updateBanner() {
    if (!S.update) return '';
    return '<div class="update-banner">' + icon('download') + '<div class="grow"><div>Versi baru <b>' + esc(S.update.v) + '</b> tersedia</div>' +
      (S.update.notes.length ? '<div class="xs" style="opacity:.85">' + esc(S.update.notes[0]) + (S.update.notes.length > 1 ? ' (+' + (S.update.notes.length - 1) + ' lainnya)' : '') + '</div>' : '') +
      '</div><button class="btn sm" data-act="apply-update">Perbarui sekarang</button></div>';
  }
  function renderUpdateSlot() { var s = $('#update-slot'); if (s) s.innerHTML = updateBanner(); else render(); }

  /* ---------------- ROUTER ---------------- */
  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    var name = parts[0] || 'home';
    var arg = parts.slice(1).join('/');
    try { arg = decodeURIComponent(arg); } catch (e) { }
    if (name === 'admin' && !isAdmin() && !isViewer()) name = 'home';
    return { name: name, arg: arg };
  }
  function go(path) { location.hash = '#/' + path; }

  var NAV = [
    { id: 'home', label: 'Beranda', icon: 'home' },
    { id: 'attendance', label: 'Absensi', icon: 'clock' },
    { id: 'report', label: 'Laporan', icon: 'report' },
    { id: 'kpi', label: 'KPI', icon: 'kpi' },
    { id: 'rapor', label: 'Rapor', icon: 'print' },
    { id: 'channels', label: 'Channel', icon: 'yt' },
    { id: 'team', label: 'Struktur Tim', icon: 'users' },
    { id: 'admin', label: 'Admin', icon: 'admin', admin: true },
    { id: 'help', label: 'Panduan', icon: 'help' },
    { id: 'settings', label: 'Pengaturan', icon: 'settings' }
  ];

  /* ---------------- RENDER ROOT ---------------- */
  var mounts = [];
  function onMount(fn) { mounts.push(fn); }

  /** 1.8: kesalahan tampilan tidak boleh membuat layar putih — tampilkan kartu pemulihan. */
  function render() {
    var app = $('#app');
    try { renderPage(app); }
    catch (err) {
      console.error(err);
      mounts = [];
      var box = '<div class="card mt"><div class="empty">' + icon('alert') + '<div class="bold">Terjadi kesalahan tampilan</div>' +
        '<div class="xs">Data kamu aman. Tekan "Muat ulang"; bila masih muncul, kabari admin.</div>' +
        '<div class="row wrap mt-sm" style="justify-content:center"><button class="btn sm" data-act="hard-reload">' + icon('refresh') + 'Muat ulang</button>' +
        (S.token ? '<a class="btn ghost sm" href="#/home">' + icon('home') + 'Ke beranda</a>' : '') + '</div>' +
        '<div class="xs muted mt-sm" translate="no">' + esc(String((err && err.message) || err).slice(0, 160)) + '</div></div></div>';
      try { app.innerHTML = S.token ? shellView(route().name, box) : box; } catch (e2) { app.innerHTML = '<div style="padding:16px">' + box + '</div>'; }
    }
  }
  function renderPage(app) {
    mounts = [];
    if (!S.token) { app.innerHTML = loginView(); runMounts(); return; }
    var r = route();
    var page = '';
    if (!S.data) page = loadingView();
    else if (r.name === 'report') page = reportView();
    else if (r.name === 'kpi') page = kpiView();
    else if (r.name === 'channels') page = channelsView();
    else if (r.name === 'channel') page = channelDetailView(r.arg);
    else if (r.name === 'admin') page = adminView();
    else if (r.name === 'team') page = teamView();
    else if (r.name === 'attendance') page = attendanceView();
    else if (r.name === 'settings') page = settingsView();
    else if (r.name === 'rapor') page = raporView();
    else if (r.name === 'help') page = helpView();
    else page = homeView();
    var active = r.name === 'channel' ? 'channels' : r.name;
    var y = window.scrollY;
    var same = app.dataset.route === location.hash;
    app.innerHTML = shellView(active, page);
    app.dataset.route = location.hash;
    if (same) window.scrollTo(0, y);
    runMounts();
  }
  function runMounts() { var m = mounts; mounts = []; m.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }

  function shellView(active, page) {
    var u = S.user || {};
    var company = cfg().COMPANY_NAME || (S.publicInfo && S.publicInfo.company) || 'KPI Tracker';
    var navItems = NAV.filter(function (n) { return !n.admin || isAdmin() || isViewer(); });
    var side = '<aside class="sidebar"><div class="brand"><div class="brand-logo">' + icon('logo') + '</div><div class="col"><div class="brand-name">' + esc(company) + '</div><div class="brand-sub">KPI & Channel Tracker</div></div></div>' +
      navItems.map(function (n) { return '<a class="nav-item ' + (active === n.id ? 'active' : '') + '" href="#/' + n.id + '">' + icon(n.icon) + (n.id === 'admin' && !isAdmin() ? 'Data' : n.label) + (n.id === 'admin' && (activeReminder() || (isAdmin() && pendingChReqs().length)) ? '<span class="nav-dot" title="Ada yang perlu ditinjau"></span>' : '') + (n.id === 'attendance' && attEnabled() && ((isAdmin() && pendingPerms().length) || ((isAdmin() || isViewer()) && openAlertsCount())) ? '<span class="nav-dot" title="Ada yang perlu ditinjau"></span>' : '') + '</a>'; }).join('') +
      '<div class="nav-spacer"></div>' +
      (isStandalone() ? '' : '<div class="mb">' + installButton('block sm', 'Pasang di PC') + '</div>') +
      (API.isDemo() ? '<div class="notice warn xs mb">Mode demo — data fiktif</div>' : '') +
      '<div class="user-card">' + personAvatar(u.name) + '<div class="col grow"><div class="bold ellipsis">' + esc(cap(u.name)) + '</div><div class="xs muted">' + esc(roleLabel(u)) + '</div></div>' +
      '<button class="btn ghost icon sm" data-act="cycle-theme" title="Ganti tema">' + icon(effectiveDark() ? 'moon' : 'sun') + '</button></div>' +
      '<div class="side-lang">' + langSeg(true) + '</div></aside>';
    var bottomIds = isAdmin() ? ['home', 'attendance', 'report', 'kpi', 'admin'] : isViewer() ? ['home', 'attendance', 'kpi', 'channels', 'admin'] : ['home', 'attendance', 'report', 'kpi', 'settings'];
    var bottom = '<nav class="bottom-nav">' + bottomIds.map(function (id) {
      var n = NAV.filter(function (x) { return x.id === id; })[0];
      return '<a class="nav-item ' + (active === id ? 'active' : '') + '" href="#/' + id + '">' + icon(n.icon) + (id === 'settings' ? 'Akun' : id === 'admin' && !isAdmin() ? 'Data' : n.label) + (id === 'admin' && (activeReminder() || (isAdmin() && pendingChReqs().length)) ? '<span class="nav-dot"></span>' : '') + (id === 'attendance' && attEnabled() && ((isAdmin() && pendingPerms().length) || ((isAdmin() || isViewer()) && openAlertsCount())) ? '<span class="nav-dot"></span>' : '') + '</a>';
    }).join('') + '</nav>';
    var top = '<header class="topbar"><div class="brand-logo" style="width:32px;height:32px;border-radius:10px">' + icon('logo') + '</div><div class="grow bold ellipsis">' + esc(company) + '</div>' +
      '<a class="btn ghost icon sm" href="#/channels" aria-label="Channel YouTube" title="Channel YouTube">' + icon('yt') + '</a>' +
      '<a class="btn ghost icon sm' + (active === 'team' ? ' active' : '') + '" href="#/team" aria-label="Struktur tim" title="Struktur tim">' + icon('users') + '</a>' +
      '<a class="btn ghost icon sm' + (active === 'help' ? ' active' : '') + '" href="#/help" aria-label="Panduan" title="Panduan">' + icon('help') + '</a>' +
      '<button class="btn ghost icon sm" data-act="cycle-theme" aria-label="Ganti tema">' + icon(effectiveDark() ? 'moon' : 'sun') + '</button>' +
      '<a href="#/settings" aria-label="Akun">' + personAvatar(u.name, 'sm') + '</a></header>';
    return '<div class="shell">' + side + '<div class="main">' + top + '<main class="content"><div id="update-slot">' + updateBanner() + '</div><div id="net-slot">' + netBanner() + '</div>' + trialBanner() + page + '</main></div>' + bottom + '</div>';
  }
  /** 1.8: penanda offline. */
  function netBanner() {
    if (navigator.onLine !== false || API.isDemo()) return '';
    return '<div class="notice warn small mb">' + icon('alert').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' <b>Kamu sedang offline.</b> <span>Data yang tampil mungkin bukan yang terbaru. Isian tidak hilang — kirim lagi setelah internet tersambung.</span></div>';
  }
  function renderNetSlot() { var s = $('#net-slot'); if (s) s.innerHTML = netBanner(); }

  function loadingView() {
    return '<div class="grid grid-4">' + [1, 2, 3, 4].map(function () { return '<div class="card"><div class="skeleton" style="height:16px;width:50%"></div><div class="skeleton mt-sm" style="height:30px;width:70%"></div></div>'; }).join('') +
      '</div><div class="card mt"><div class="skeleton" style="height:220px"></div></div>';
  }

  function pageHead(title, sub, actions) {
    return '<div class="page-head"><div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (actions ? '<div class="row wrap">' + actions + '</div>' : '') + '</div>';
  }

  /* =========================================================
     LOGIN
     ========================================================= */
  function loginView() {
    var demo = API.isDemo();
    var hasServer = !!API.url();
    var info = S.publicInfo;
    var body;
    if (!hasServer && !demo) {
      body = '<h2 class="center">Hubungkan server</h2><p class="center muted small mt-sm mb">Aplikasi belum terhubung ke Google Spreadsheet. Admin: tempel URL Web App (berakhiran <span class="kbd">/exec</span>).</p>' +
        '<form data-form="server"><div class="field"><label>URL Web App</label><input class="input" name="url" placeholder="https://script.google.com/macros/s/…/exec" required></div>' +
        '<button class="btn block">Simpan & lanjut</button></form>' +
        '<div class="divider"></div><button class="btn ghost block" data-act="demo-on">' + icon('eye') + 'Coba mode demo</button>';
    } else {
      var names = (info && info.employees) || [];
      body = '<h2 class="center">Masuk</h2><p class="center muted small mt-sm mb">' + esc((info && info.company) || 'KPI & Channel Tracker') + '</p>' +
        '<form data-form="login">' +
        '<div class="field"><label>Nama</label>' + (names.length
          ? '<select class="input" name="name" required><option value="">Pilih namamu…</option>' + names.map(function (n) { return '<option' + (n === Store.get('lastName') ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>'
          : (S._infoFailed || info)
            ? '<input class="input" name="name" placeholder="Ketik namamu" autocomplete="username" autocapitalize="characters" value="' + esc(Store.get('lastName') || '') + '" required>' +
              '<div class="hint">Tulis nama seperti yang terdaftar di kantor. Cukup sekali — perangkat ini akan mengingatnya.</div>'
            : '<select class="input" name="name" required disabled><option value="">Memuat…</option></select>') + '</div>' +
        '<div class="field"><label>PIN</label><div class="pin-wrap"><input class="input pin" id="pin-input" name="pin" type="password" inputmode="numeric" maxlength="12" autocomplete="current-password" required placeholder="••••">' +
        '<button type="button" class="pin-eye" data-act="toggle-pin" aria-label="Tampilkan PIN" title="Tampilkan / sembunyikan PIN">' + icon('eye') + '</button></div></div>' +
        '<div id="login-error" class="notice warn small mb hidden" role="alert"></div>' +
        '<button class="btn block" id="login-btn">Masuk</button></form>' +
        (demo ? '<div class="notice warn mt small">Mode demo (data fiktif). Coba <b>OWNER / 1234</b> (admin), <b>PAK BOS / 9999</b> (pimpinan) atau <b>RINA / 1111</b> (karyawan).</div>' +
          '<button class="btn ghost block mt-sm" data-act="demo-off">Keluar dari mode demo</button>' :
          '<p class="xs muted center mt">PIN diberikan oleh manager. Lupa PIN? Hubungi ' + (managerNames() ? 'Manager: <b>' + esc(managerNames()) + '</b>' : 'manager') + '.</p>');
    }
    onMount(function () {
      if ((hasServer || demo) && !S._infoLoading && !S._infoTried) {
        S._infoLoading = true; S._infoTried = true; // sekali per pembukaan halaman (tidak mengulang terus saat offline)
        API.call('publicInfo').then(function (i) {
          var changed = JSON.stringify(i) !== JSON.stringify(S.publicInfo);
          S.publicInfo = i; Store.setJSON('cache_public', i);
          S._infoLoading = false; S._infoFailed = false;
          if (changed && !S.token) render();
        }).catch(function (e) { S._infoLoading = false; S._infoFailed = true; if (!S.token) render(); toast(e.message, 'error'); });
      }
    });
    return '<div class="login-wrap"><div class="card login-card"><div class="login-logo">' + icon('logo') + '</div>' + body +
      (isStandalone() ? '' : '<div class="mt-sm">' + installButton('block sm', isDesktop() ? 'Pasang aplikasi di PC ini' : 'Pasang aplikasi di perangkat ini') + '</div>') +
      '<div class="row between mt"><span class="xs muted">v' + esc(APP_VERSION) + '</span>' +
      '<div class="seg">' + themeSeg() + '</div></div>' +
      '<div class="login-lang">' + langSeg(false) + '</div></div></div>';
  }
  function themeSeg() {
    var t = theme();
    return [['light', 'sun', 'Terang'], ['dark', 'moon', 'Gelap'], ['system', 'monitor', 'Sistem']].map(function (x) {
      return '<button class="' + (t === x[0] ? 'active' : '') + '" data-act="theme" data-v="' + x[0] + '" title="' + x[2] + '" aria-label="' + x[2] + '"><span class="row" style="gap:6px">' + icon(x[1]).replace('<svg ', '<svg width="15" height="15" ') + '<span class="theme-label">' + x[2] + '</span></span></button>';
    }).join('');
  }

  /* =========================================================
     HOME
     ========================================================= */
  function greet() {
    var h = +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: cfg().TIMEZONE || 'Asia/Jakarta' }).format(new Date());
    return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
  }

  function ytTotals(chs) {
    var t = { views: 0, dViews: 0, subs: 0, dSubs: 0, tracked: 0, hasDelta: false };
    var seen = {};
    chs.forEach(function (c) {
      var y = ytOf(c);
      if (!y || y.status !== 'OK' || seen[y.id]) return;
      seen[y.id] = 1; t.tracked++;
      t.views += y.views; t.subs += y.subs;
      if (y.dViews != null) { t.dViews += y.dViews; t.hasDelta = true; }
      if (y.dSubs != null) t.dSubs += y.dSubs;
    });
    return t;
  }

  function statTile(label, value, delta, ic, deltaLabel) {
    var dcls = delta == null ? 'muted' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'muted';
    return '<div class="card stat"><div class="label"><span class="stat-icon">' + icon(ic) + '</span>' + label + '</div><div class="value num">' + value + '</div>' +
      '<div class="delta ' + dcls + '">' + (delta == null ? (deltaLabel || '&nbsp;') : signed(delta, true) + ' ' + (deltaLabel || 'vs kemarin')) + '</div></div>';
  }

  function topVideos(chs, n) {
    var list = [];
    chs.forEach(function (c) { videosOf(c).forEach(function (v) { list.push({ v: v, c: c }); }); });
    var seen = {};
    list = list.filter(function (x) { if (seen[x.v.id]) return false; seen[x.v.id] = 1; return true; });
    list.sort(function (a, b) { return (b.v.dv || 0) - (a.v.dv || 0) || b.v.v - a.v.v; });
    return list.slice(0, n);
  }
  function videoRow(x, showCh) {
    var v = x.v;
    return '<a class="list-item clickable" href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">' +
      (v.th ? '<img class="video-thumb" src="' + esc(v.th) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<div class="video-thumb" style="display:grid;place-items:center;color:var(--muted)">' + icon('video').replace('<svg ', '<svg width="22" height="22" ') + '</div>') +
      '<div class="col grow"><div class="video-title">' + esc(v.t) + '</div><div class="xs muted ellipsis">' + (showCh ? esc(chTitle(x.c)) + ' · ' : '') + relTime(v.p) + '</div></div>' +
      '<div class="col right nowrap"><div class="bold num">' + fmtC(v.v) + '</div><div class="xs ' + (v.dv > 0 ? 'up' : 'muted') + ' num">' + (v.dv == null ? 'views' : signed(v.dv, true)) + '</div></div></a>';
  }

  function homeView() {
    return isAdmin() || isViewer() ? homeAdmin() : homeEmployee();
  }

  function homeEmployee() {
    var u = S.user, t = today(), kcfg = KPI.normalizeConfig(cfg());
    var mine = myChannels();
    var todayK = kpiRange(t, t).list.filter(function (e) { return e.name === u.name; })[0];
    var monthK = kpiEval().list.filter(function (e) { return e.name === u.name; })[0];
    var reportedToday = D().reports.some(function (r) { return r.employee === u.name && r.date === t; });
    var workday = isWorkFor(u.name, t);
    var score = monthK ? monthK.score : null;
    var yt = ytTotals(mine);
    var uploadsToday = mine.reduce(function (s, c) { return s + uploadsIn(c, t, t); }, 0);

    var hero = '<div class="hero"><div class="hero-grid"><div class="ring-wrap">' + Charts.ring(score == null ? 0 : score / 100, { size: 132, stroke: 12, color: heroRing().color, track: heroRing().track }) +
      '<div class="ring-label"><div class="v num">' + (score == null ? '—' : score) + '</div><div class="l">Skor KPI</div></div></div>' +
      '<div><div class="sub small">' + esc(fmtDay(t)) + '</div><h1 style="margin:4px 0 2px">' + greet() + ', ' + esc(cap(u.name)) + '</h1>' +
      '<div class="sub">' + (monthK ? evalWord() + ': ' + esc(monthK.grade.label) + ' · ' + fmtN(monthK.actual) + unitPct(monthK) + ' dari ' + fmtN(monthK.target) + unitPct(monthK) + ' target' : 'Belum ada channel yang ditugaskan.') + '</div>' +
      '<div class="hero-stats"><div class="hero-stat"><div class="v num">' + (todayK ? fmtN(todayK.actual) + unitPct(todayK) + '/' + fmtN(todayK.target) + unitPct(todayK) : '—') + '</div><div class="l">Output hari ini</div></div>' +
      '<div class="hero-stat"><div class="v num">' + fmtPct(monthK && monthK.discipline) + '</div><div class="l">Disiplin lapor</div></div>' +
      '<div class="hero-stat"><div class="v num">' + mine.length + '</div><div class="l">Channel</div></div></div>' +
      '<div class="row wrap mt">' + (reportedToday
        ? '<a class="btn on-hero" href="#/report">' + icon('check') + 'Sudah lapor hari ini · Tambah lagi</a>'
        : '<a class="btn on-hero" href="#/report">' + icon('plus') + (workday ? 'Isi laporan hari ini' : 'Isi laporan') + '</a>') + '</div>' +
      '</div></div></div>';

    var tiles = '<div class="grid grid-4 mt">' +
      statTile('Total views', fmtC(yt.views), yt.hasDelta ? yt.dViews : null, 'eye') +
      statTile('Views ' + ytWin(), yt.hasDelta ? signed(yt.dViews, true) : '—', null, 'trend', yt.hasDelta ? 'semua channel saya' : 'menunggu data') +
      statTile('Subscriber', fmtC(yt.subs), yt.hasDelta ? yt.dSubs : null, 'subs') +
      statTile('Upload hari ini', fmtN(uploadsToday), null, 'video', 'terdeteksi di YouTube') + '</div>';

    var chList = mine.length ? mine.map(function (c) {
      var y = ytOf(c), mm = memberOf(c, u.name), prog = isProgFor(c, u.name), line;
      if (prog) {
        var ps = projSummary(channelProjects(c).filter(function (p) { return p.employee === u.name; }));
        line = '<div class="row small" style="gap:8px"><div class="grow">' + bar(ps.avg == null ? null : ps.avg / 100, true) + '</div><span class="nowrap text-2">' + (ps.n ? ps.n + ' proyek aktif · rata-rata ' + Math.round(ps.avg) + '%' : 'Belum ada proyek aktif') + '</span></div>';
      } else {
        var target = channelTargetToday(c, u.name), actual = channelActual(c.key, t, t, u.name);
        line = '<div class="row small" style="gap:8px"><div class="grow">' + bar(target ? actual / target : null, true) + '</div><span class="num nowrap text-2">' + fmtN(actual) + '/' + fmtN(target) + '</span></div>';
      }
      return '<a class="list-item clickable" href="#/channel/' + encodeURIComponent(c.key) + '" style="color:inherit;text-decoration:none">' + avatar(c) +
        '<div class="col grow"><div class="row"><span class="bold ellipsis">' + esc(chTitle(c)) + '</span>' + divBadge(c.division) + (mm && mm.label ? '<span class="badge st-none">' + esc(mm.label) + '</span>' : '') + '</div>' +
        line + milestoneLine(c) + '</div>' +
        '<div class="col right nowrap"><div class="bold num">' + (y && y.status === 'OK' ? fmtC(y.views) : '—') + '</div><div class="xs num ' + (y && y.dViews > 0 ? 'up' : 'muted') + '">' + (y && y.dViews != null ? signed(y.dViews, true) : 'views') + '</div></div></a>';
    }).join('') : '<div class="empty">' + icon('yt') + '<div>Kamu belum terdaftar di channel manapun.</div></div>';

    var tv = topVideos(mine, 5);
    var myReports = D().reports.filter(function (r) { return r.employee === u.name; }).sort(sortReports).slice(0, 5);

    return swapBanner() + revBanner() + presenceCard() + reportReminder(todayK) + hero + consistencyCard(u.name, monthK) + myTasksCard() + tiles +
      '<div class="grid grid-main mt"><div class="card"><div class="card-head"><h2>Channel saya hari ini</h2><div class="row">' + chgButton('ghost sm', 'Perbarui daftar') + '<a class="small" href="#/channels">Lihat semua</a></div></div>' + myChReqNotice() + '<div class="list">' + chList + '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Video naik (24 jam)</h2></div><div class="list">' + (tv.length ? tv.map(function (x) { return videoRow(x, true); }).join('') : emptyYT()) + '</div></div></div>' +
      '<div class="card mt"><div class="card-head"><h2>Laporan terakhir</h2><a class="small" href="#/report">Buka laporan</a></div>' + reportList(myReports, false) + '</div>' +
      teamStrip() + installHint();
  }

  /* ---- 1.12: konsistensi harian, streak & pengingat lapor ---- */
  function consOf(e) { return e && e.consist && (e.consist.days || Object.keys(e.consist.map || {}).length) ? e.consist : null; }
  function consLine(e) { var c = consOf(e); return c && c.days ? c.hit + ' dari ' + c.days + ' hari capai target' : ''; }
  function consistencyCard(name, monthK) {
    var k = kpiPeriod('last30').list.filter(function (e) { return e.name === name; })[0];
    var c = consOf(k), m = consOf(monthK);
    if (!c) return '';
    var days = Object.keys(c.map).sort().slice(-14);
    var dots = days.map(function (d) {
      var st = c.map[d], lbl = st === 'HIT' ? 'capai target' : st === 'MISS' ? 'tidak capai target' : 'hari ini, belum capai target';
      return '<span class="cons-dot ' + st.toLowerCase() + '" title="' + esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })) + ' · ' + lbl + '"></span>';
    }).join('');
    var w = KPI.normalizeConfig(cfg()).weightConsistency;
    return '<div class="card mt cons-card"><div class="row wrap between" style="gap:14px">' +
      '<div class="row" style="gap:14px"><div class="cons-streak' + (c.streak ? ' on' : '') + '"><div class="v num">' + c.streak + '</div><div class="l">hari</div></div>' +
      '<div class="col"><div class="bold">' + (c.streak ? 'Streak capai target' : 'Belum ada streak') + '</div>' +
      '<div class="small text-2">' + (m && m.days ? evalWord() + ': ' + consLine(monthK) + ' (' + fmtPct(monthK.consistency) + ')' : 'Capai target hari ini untuk memulai streak.') + '</div>' +
      '<div class="xs muted">' + (c.best > c.streak ? 'Rekor 30 hari terakhir: ' + c.best + ' hari berturut-turut. ' : '') + (w > 0 ? 'Konsistensi masuk skor KPI (bobot ' + w + '%).' : '') + '</div></div></div>' +
      '<div class="cons-dots" role="img" aria-label="' + days.length + ' hari bertarget terakhir">' + dots + '</div></div></div>';
  }
  function reminderOn() { var v = String(cfg().REPORT_REMINDER_ENABLED == null ? 'TRUE' : cfg().REPORT_REMINDER_ENABLED).trim(); return v === '' || /^(true|ya|yes|1)$/i.test(v); }
  function reminderHour() { var h = parseInt(cfg().REPORT_REMINDER_HOUR, 10); return h >= 0 && h <= 23 ? h : 16; }
  /** Banner + notifikasi perangkat untuk karyawan yang belum lapor / belum capai target sesudah jam pengingat. */
  function reportReminder(todayK) {
    if (!reminderOn() || !todayK || !todayK.workdays || nowMin() < reminderHour() * 60) return '';
    var msg, sub = 'Hari yang capai target menjaga streak & konsistensimu.';
    if (!todayK.reportedDays) msg = 'Kamu belum mengisi laporan hari ini.';
    else if (!todayK.unit && todayK.target > 0 && todayK.actual + 1e-9 < todayK.target) msg = 'Output hari ini baru ' + fmtN(todayK.actual) + ' dari ' + fmtN(todayK.target) + '.';
    else return '';
    try {
      var key = 'notified_report_' + S.user.name + '_' + today();
      if (notifSupported() && Notification.permission === 'granted' && !Store.get(key)) { Store.set(key, '1'); showDeviceNotification('⏰ ' + msg, sub, 'report-' + today(), './index.html#/report'); }
    } catch (e) { }
    return '<a class="remind-banner" href="#/report">' + icon('bell') + '<div class="grow"><b>' + esc(msg) + '</b><div class="small">' + sub + '</div></div><span class="btn sm">Isi laporan</span></a>';
  }
  function notifCard() {
    if (!notifSupported() || !reminderOn() || !iMustAttend()) return '';
    var p = Notification.permission;
    return '<div class="card"><h2 class="mb">Pengingat lapor</h2><p class="small text-2 mb">Sesudah jam ' + hm(reminderHour() * 60) + ', aplikasi mengingatkan bila kamu belum lapor atau belum capai target hari itu. Notifikasi muncul saat aplikasi terbuka atau terpasang di perangkat ini.</p>' +
      (p === 'granted' ? '<span class="badge st-good">' + icon('check') + 'Notifikasi aktif di perangkat ini</span>'
        : p === 'denied' ? '<div class="notice warn small">Notifikasi diblokir di browser ini. Izinkan lewat ikon gembok di kolom alamat, lalu muat ulang.</div>'
          : '<button class="btn ghost" data-act="notif-report">' + icon('bell') + 'Aktifkan notifikasi</button>') + '</div>';
  }

  /* ---- 1.16: video yang dibuat seseorang (dari link di laporannya, atau semua video channel yang ia pegang sendirian) ---- */
  function vidId(l) { var m = String(l || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/); return m ? m[1] : ''; }
  function videosBy(name, from, to) {
    var byId = {}, chOf = {}, seen = {}, out = [];
    D().channels.forEach(function (c) { videosOf(c).forEach(function (v) { byId[v.id] = v; chOf[v.id] = c; }); });
    D().reports.forEach(function (r) {
      if (r.employee !== name || r.date < from || r.date > to || r.review === 'REVISI') return;
      String(r.links || '').split(/\s+/).forEach(function (l) { var id = vidId(l); if (id && byId[id] && !seen[id]) { seen[id] = 1; out.push({ v: byId[id], c: chOf[id] }); } });
    });
    D().channels.forEach(function (c) {
      var mem = membersOf(c);
      if (mem.length !== 1 || mem[0].name !== name) return;
      videosOf(c).forEach(function (v) { var d = dateInTz(new Date(v.p)); if (d >= from && d <= to && !seen[v.id]) { seen[v.id] = 1; out.push({ v: v, c: c }); } });
    });
    out.sort(function (a, b) { return (b.v.v || 0) - (a.v.v || 0); });
    return { list: out, n: out.length, views: out.reduce(function (s2, x) { return s2 + (Number(x.v.v) || 0); }, 0) };
  }
  function videosByHtml(name, from, to) {
    var vb = videosBy(name, from, to);
    return '<h3 class="mt mb">Hasil video ' + esc(cap(name)) + '</h3>' + (vb.n
      ? '<div class="small text-2 mb"><b>' + vb.n + ' video</b> terbit pada periode ini · total <b>' + fmtC(vb.views) + ' views</b>' + (vb.n > 5 ? ' · 5 teratas:' : '') + '</div><div class="list">' + vb.list.slice(0, 5).map(function (x) { return videoRow(x, true); }).join('') + '</div>'
      : '<div class="muted small">Belum ada video yang bisa dikaitkan dengan orang ini pada periode ini. Video tercatat atas nama pembuatnya bila link YouTube-nya ditempel di laporan, atau bila ia satu-satunya pemegang channel itu.</div>');
  }

  function ytWin() { var h = S.yt && S.yt.windowHours; return h && h < 23 ? h + ' jam' : '24 jam'; }
  function trialBanner() {
    var g = cfg().GO_LIVE_DATE;
    if (!g || !S.data || today() >= g) return '';
    return '<div class="notice mb small">🧪 <b>Masa uji coba</b>: semua fitur sudah bisa dicoba. Penilaian KPI & absensi <b>resmi mulai ' + esc(fmtDate(g, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</b>. Data sebelum itu tidak dihitung.</div>';
  }
  function openAlertsCount() { if (!watchOn()) return 0; return (D().alerts || []).filter(function (a) { return a.status === 'OPEN' || (a.status === 'ANSWERED' && a.answerType === 'MASALAH'); }).length; }
  function emptyYT() {
    return '<div class="empty">' + icon('yt') + '<div>Belum ada data YouTube.</div><div class="xs">Data views diperbarui otomatis setiap ' + esc(cfg().YT_SYNC_HOURS || 3) + ' jam.</div></div>';
  }

  function homeAdmin() {
    var t = today(), kcfg = KPI.normalizeConfig(cfg());
    var d = D();
    var todayK = kpiRange(t, t), monthK = kpiEval();
    var staff = d.employees.filter(function (e) { return e.active && e.role !== 'ADMIN' && !KPI.isLeader(e); });
    var assigned = staff.filter(function (e) { return d.channels.some(function (c) { return c.employees.indexOf(e.name) >= 0; }) || tasksOf(e.name).length > 0; });
    var reported = {};
    d.reports.forEach(function (r) { if (r.date === t) reported[r.employee] = 1; });
    (d.taskLog || []).forEach(function (l) { if (l.date === t) reported[l.employee] = 1; });
    var notYet = assigned.filter(function (e) { return !reported[e.name]; });
    var yt = ytTotals(d.channels);
    var workday = KPI.isWorkday(t, kcfg);
    var tAch = todayK.summary.achievement;

    var hero = '<div class="hero"><div class="hero-grid"><div class="ring-wrap">' + Charts.ring(tAch == null ? 0 : Math.min(1, tAch), { size: 132, stroke: 12, color: heroRing().color, track: heroRing().track }) +
      '<div class="ring-label"><div class="v num">' + (tAch == null ? '—' : Math.round(tAch * 100) + '%') + '</div><div class="l">Output tim hari ini</div></div></div>' +
      '<div><div class="sub small">' + esc(fmtDay(t)) + (workday ? '' : ' · hari libur') + '</div><h1 style="margin:4px 0 2px">' + greet() + ', ' + esc(cap(S.user.name)) + '</h1>' +
      '<div class="sub">Ringkasan tim secara real-time dari laporan harian.</div>' +
      '<div class="hero-stats"><div class="hero-stat"><div class="v num">' + (assigned.length - notYet.length) + '/' + assigned.length + '</div><div class="l">Sudah lapor</div></div>' +
      '<div class="hero-stat"><div class="v num">' + (monthK.summary.avgScore == null ? '—' : monthK.summary.avgScore) + '</div><div class="l">Rata-rata KPI bulan ini</div></div>' +
      '<div class="hero-stat"><div class="v num">' + fmtN(todayK.summary.actual) + '/' + fmtN(todayK.summary.target) + '</div><div class="l">Output hari ini</div></div></div>' +
      '</div></div></div>';

    var tiles = '<div class="grid grid-4 mt">' +
      statTile('Total views', fmtC(yt.views), yt.hasDelta ? yt.dViews : null, 'eye') +
      statTile('Subscriber', fmtC(yt.subs), yt.hasDelta ? yt.dSubs : null, 'subs') +
      statTile('Channel dipantau', yt.tracked + '<span class="muted" style="font-size:16px"> / ' + d.channels.length + '</span>', null, 'yt', 'punya link YouTube') +
      statTile('Upload hari ini', fmtN(d.channels.reduce(function (s, c) { return s + uploadsIn(c, t, t); }, 0)), null, 'video', 'terdeteksi di YouTube') + '</div>';

    // KPI per divisi
    var divs = ['DEV', 'STAFF', 'CLIENT'].map(function (k) {
      var l = monthK.list.filter(function (e) { return e.divisions.indexOf(k) >= 0 && e.score != null; });
      var avg = l.length ? Math.round(l.reduce(function (s, e) { return s + e.score; }, 0) / l.length) : null;
      var tt = 0, aa = 0;
      monthK.list.forEach(function (e) { e.channels.forEach(function (c) { if (c.division === k) { tt += c.target; aa += c.actual; } }); });
      return '<div class="list-item"><span class="chip" style="cursor:default"><span class="dot" style="background:var(' + DIV[k].color + ')"></span>' + esc(DIV[k].label) + '</span><div class="grow"></div>' +
        '<div class="col right" style="min-width:140px"><div class="row" style="justify-content:flex-end"><span class="bold num">' + (avg == null ? '—' : avg) + '</span><span class="xs muted">skor · ' + l.length + ' org</span></div>' + bar(tt ? aa / tt : null, true) + '<div class="xs muted num">' + fmtN(aa) + ' / ' + fmtN(tt) + ' output</div></div></div>';
    }).join('');

    var notYetHtml = !workday ? '<div class="empty">' + icon('calendar') + '<div>Hari ini bukan hari kerja.</div></div>' :
      notYet.length ? '<div class="chips">' + notYet.map(function (e) { return '<span class="chip" style="cursor:default">' + personAvatar(e.name, 'sm').replace('avatar sm', 'avatar sm" style="width:20px;height:20px;font-size:9px') + esc(cap(e.name)) + '</span>'; }).join('') + '</div>'
        : '<div class="empty">' + icon('check') + '<div>Semua karyawan sudah melapor hari ini.</div></div>';

    var top = monthK.list.filter(function (e) { return e.score != null; }).slice(0, 5).map(function (e, i) {
      return '<div class="list-item"><span class="bold muted num" style="width:18px">' + (i + 1) + '</span>' + personAvatar(e.name) + '<div class="col grow"><div class="bold">' + esc(cap(e.name)) + '</div><div class="xs muted">' + fmtPct(e.achievement) + ' output · ' + fmtPct(e.discipline) + ' disiplin</div></div>' +
        '<div class="grade st-' + e.grade.status + '">' + e.score + '</div></div>';
    }).join('') || '<div class="empty">Belum ada data KPI.</div>';

    // jadwal gaji (admin)
    var rd = reminderDays();
    var payHtml = payrollBatches(3).map(function (b) {
      var soon = b.daysLeft <= rd;
      var nG = b.items.filter(function (x) { return x.category !== 'BIAYA'; }).length, nB = b.items.length - nG;
      return '<div class="list-item"><div class="stat-icon"' + (soon ? ' style="background:var(--warning-soft);color:var(--warning-text)"' : '') + '>' + icon(soon ? 'bell' : 'calendar') + '</div><div class="col grow"><div class="bold">' + esc(fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'long' })) + '</div>' +
        '<div class="xs muted">' + nG + ' gaji' + (nB ? ' + ' + nB + ' biaya' : '') + ' · ' + (b.daysLeft === 0 ? 'hari ini' : b.daysLeft + ' hari lagi') + '</div></div><div class="bold num">Rp ' + fmtN(b.total) + '</div></div>';
    }).join('') || '<div class="empty">Belum ada data gaji.</div>';

    var tv = topVideos(d.channels, 6);
    return reminderBanner() + chReqBanner() + swapBanner() + presenceCard() + hero + tiles + attTodayCard() +
      '<div class="grid grid-main mt"><div class="card"><div class="card-head"><h2>Belum lapor hari ini</h2><span class="sub">' + notYet.length + ' orang</span></div>' + notYetHtml +
      '<div class="divider"></div><div class="card-head" style="margin-bottom:4px"><h2>KPI per divisi</h2><span class="sub">bulan ini</span></div><div class="list">' + divs + '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Top performer</h2><a class="small" href="#/kpi">Lihat KPI</a></div><div class="list">' + top + '</div></div></div>' +
      '<div class="grid grid-main mt"><div class="card"><div class="card-head"><h2>Video naik (24 jam)</h2><a class="small" href="#/channels">Semua channel</a></div><div class="list">' + (tv.length ? tv.map(function (x) { return videoRow(x, true); }).join('') : emptyYT()) + '</div></div>' +
      (isAdmin() || isViewer() ? '<div class="card"><div class="card-head"><h2 class="row">' + icon('lock').replace('<svg ', '<svg width="16" height="16" ') + 'Jadwal gajian</h2><a class="small" href="#/admin" data-act="admin-tab" data-v="payroll">Detail</a></div><div class="list">' + payHtml + '</div><div class="xs muted mt-sm">Hanya terlihat oleh admin.</div></div>'
        : '<div class="card"><div class="card-head"><h2>Struktur & divisi</h2><a class="small" href="#/team">Lihat</a></div><div class="small text-2">Lihat siapa memegang channel apa di halaman Struktur Tim.</div></div>') + '</div>' +
      teamStrip() + installHint();
  }

  /* =========================================================
     STRUKTUR TIM
     ========================================================= */
  function teamStrip() {
    var boss = leaders('BOSS'), mgr = leaders('MANAGER');
    if (!boss.length && !mgr.length) return '';
    return '<div class="card mt row wrap" style="gap:14px"><div class="stat-icon">' + icon('users') + '</div><div class="col grow">' +
      '<div class="bold">Struktur tim</div><div class="small text-2">' +
      (boss.length ? 'Bos: <b>' + esc(boss.map(function (e) { return cap(e.name); }).join(', ')) + '</b>' : '') + (boss.length && mgr.length ? ' · ' : '') +
      (mgr.length ? 'Manager: <b>' + esc(mgr.map(function (e) { return cap(e.name); }).join(', ')) + '</b>' : '') + '</div></div>' +
      '<a class="btn ghost sm" href="#/team">Lihat struktur tim ' + icon('chev') + '</a></div>';
  }

  function teamView() {
    var d = D(), company = cfg().COMPANY_NAME || 'Tim';
    var boss = leaders('BOSS'), mgr = leaders('MANAGER');
    var leaderSet = {};
    boss.concat(mgr).forEach(function (e) { leaderSet[e.name] = posOf(e); });
    var me = S.user && S.user.name;
    var MGR_DESC = 'Mengelola target, channel, PIN, koreksi laporan & penggajian.';
    function person(e, big) {
      var p = posOf(e);
      return '<div class="card row" style="gap:14px;align-items:center">' +
        '<div class="avatar ' + (big ? 'lg ' : '') + 'pos-' + p + '">' + (p === 'BOSS' ? icon('crown').replace('<svg ', '<svg width="24" height="24" ') : esc(initials(e.name))) + '</div>' +
        '<div class="col grow"><div class="row wrap" style="gap:8px"><span class="bold" style="font-size:16px">' + esc(cap(e.name)) + '</span>' + posBadge(e) + (e.name === me ? '<span class="xs muted">(kamu)</span>' : '') + '</div>' +
        '<div class="xs muted">' + (p === 'BOSS' ? 'Pimpinan tertinggi ' + esc(company) + '.' : MGR_DESC) + '</div></div></div>';
    }
    var top = (boss.length ? '<div class="xs muted bold mb" style="text-transform:uppercase;letter-spacing:.05em">Bos</div><div class="grid grid-2 mb">' + boss.map(function (e) { return person(e, true); }).join('') + '</div>' : '') +
      (mgr.length ? '<div class="xs muted bold mb" style="text-transform:uppercase;letter-spacing:.05em">Manager</div><div class="grid grid-2">' + mgr.map(function (e) { return person(e, true); }).join('') + '</div>' : '');
    var contact = mgr.length ? '<div class="notice mt">' + icon('alert').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') +
      ' Lupa PIN, ganti target, channel baru, atau koreksi laporan lebih dari ' + esc(cfg().BACKDATE_DAYS || 3) + ' hari → hubungi Manager: <b>' + esc(mgr.map(function (e) { return cap(e.name); }).join(' atau ')) + '</b>.</div>' : '';

    var assigned = {};
    var divCards = ['DEV', 'STAFF', 'CLIENT'].map(function (k) {
      var chs = d.channels.filter(function (c) { return c.division === k; });
      var members = {}, order = [];
      chs.forEach(function (c) {
        c.employees.forEach(function (n) {
          assigned[n] = true;
          if (!members[n]) { members[n] = []; order.push(n); }
          members[n].push(c);
        });
      });
      order.sort(function (a, b) { return (leaderSet[a] ? 1 : 0) - (leaderSet[b] ? 1 : 0) || a.localeCompare(b); });
      var rows = order.map(function (n) {
        var list = members[n];
        return '<div class="list-item" style="align-items:flex-start">' + personAvatar(n, 'sm') + '<div class="col grow">' +
          '<div class="row wrap" style="gap:6px"><span class="bold">' + esc(cap(n)) + '</span>' + (leaderSet[n] ? posBadge({ position: leaderSet[n] }) : '') + (n === me ? '<span class="xs muted">(kamu)</span>' : '') + '</div>' +
          '<div class="xs text-2">' + list.length + ' channel: ' + list.map(function (c) { var mm = memberOf(c, n); return '<a href="#/channel/' + encodeURIComponent(c.key) + '">' + esc(chTitle(c)) + '</a>' + (mm && mm.label ? ' <span class="mem-label-inline">(' + esc(mm.label) + ')</span>' : ''); }).join(', ') + '</div></div></div>';
      }).join('') || '<div class="empty">Belum ada anggota.</div>';
      var staffCount = order.filter(function (n) { return !leaderSet[n]; }).length;
      return '<div class="card"><div class="card-head"><h2 class="row"><span class="dot" style="width:10px;height:10px;border-radius:50%;display:inline-block;background:var(' + DIV[k].color + ')"></span>' + esc(DIV[k].label) + '</h2>' +
        '<span class="sub">' + staffCount + ' staff · ' + chs.length + ' channel</span></div><div class="list">' + rows + '</div></div>';
    }).join('');

    var idle = d.employees.filter(function (e) { return e.active && !leaderSet[e.name] && e.role !== 'ADMIN' && !assigned[e.name]; });
    var idleCard = idle.length ? '<div class="card mt"><div class="card-head"><h2>Belum memegang channel</h2><span class="sub">' + idle.length + ' orang</span></div><div class="chips">' +
      idle.map(function (e) { return '<span class="chip" style="cursor:default">' + esc(cap(e.name)) + '</span>'; }).join('') + '</div></div>' : '';

    return pageHead('Struktur tim', 'Siapa mengerjakan apa di <b>' + esc(company) + '</b>, supaya tidak ada miskomunikasi.') +
      top + contact + '<h2 class="mt mb" style="margin-top:28px">Divisi & channel</h2><div class="grid grid-3">' + divCards + '</div>' + teamTasksCard() + idleCard;
  }

  function isStandalone() {
    return !!((window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches)) || navigator.standalone);
  }
  function platform() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    if (/Windows/i.test(ua)) return 'windows';
    if (/Macintosh/i.test(ua)) return 'mac';
    return 'other';
  }
  function isDesktop() { var p = platform(); return p === 'windows' || p === 'mac' || p === 'other'; }
  function browserName() {
    var ua = navigator.userAgent || '';
    if (/Edg\//.test(ua)) return 'edge';
    if (/Firefox\//.test(ua)) return 'firefox';
    if (/Chrome\//.test(ua)) return 'chrome';
    if (/Safari\//.test(ua)) return 'safari';
    return 'other';
  }
  function installGuide() {
    var p = platform(), b = browserName();
    var steps = {
      pc: '<li><b>Google Chrome</b>: klik ikon <b>Install</b> (gambar monitor dengan panah ke bawah) di ujung kanan kolom alamat. Atau menu <b>⋮ → Cast, save, and share → Install page as app</b>.</li>' +
        '<li><b>Microsoft Edge</b>: menu <b>⋯ → Apps → Install this site as an app</b>.</li>' +
        '<li>Setelah terpasang, aplikasi muncul di <b>Start Menu</b> dan bisa di-<b>pin ke taskbar</b> (klik kanan ikon → Pin to taskbar).</li>' +
        (b === 'firefox' || b === 'safari' ? '<li class="down">Browser ini belum mendukung pemasangan aplikasi. Buka link ini di Chrome atau Edge.</li>' : ''),
      mac: '<li><b>Chrome</b>: ikon <b>Install</b> di kolom alamat, atau menu <b>⋮ → Cast, save, and share → Install page as app</b>.</li>' +
        '<li><b>Safari</b> (macOS Sonoma ke atas): menu <b>File → Add to Dock</b>.</li>',
      android: '<li><b>Chrome</b>: menu <b>⋮ → Install app</b> / <b>Tambahkan ke layar utama</b>.</li>',
      ios: '<li><b>Safari</b>: tombol <b>Share</b> (kotak dengan panah ke atas) → <b>Add to Home Screen</b> → <b>Add</b>.</li>'
    };
    var key = p === 'windows' || p === 'other' ? 'pc' : p;
    return '<ol class="small text-2" style="margin:0;padding-left:20px;line-height:1.8">' + steps[key] + '</ol>';
  }
  function openInstallGuide() {
    openModal({
      title: isDesktop() ? 'Pasang aplikasi di PC / laptop' : 'Pasang aplikasi di HP',
      body: installGuide() + '<div class="notice mt small">Aplikasi yang terpasang terbuka di jendela sendiri (tanpa tab browser) dan otomatis menawarkan pembaruan saat ada versi baru.</div>',
      foot: '<button class="btn" data-act="modal-close">Mengerti</button>'
    });
  }
  function installButton(cls, label) {
    if (isStandalone()) return '';
    return '<button class="btn ghost ' + (cls || '') + '" data-act="install">' + icon('download') + esc(label || 'Pasang aplikasi') + '</button>';
  }

  function installHint() {
    if (!S.installEvt || Store.get('hideInstall')) return '';
    return '<div class="card mt row wrap"><div class="stat-icon">' + icon('download') + '</div><div class="col grow"><div class="bold">Pasang aplikasi di perangkat ini</div><div class="xs muted">Buka lebih cepat dari layar utama & dapat notifikasi update.</div></div>' +
      '<button class="btn ghost sm" data-act="hide-install">Nanti</button><button class="btn sm" data-act="install">Pasang</button></div>';
  }

  function getCss(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

  /* =========================================================
     REPORTS
     ========================================================= */
  var TASKS = ['PRODUCTION', 'PLAYLIST', 'UPLOAD', 'EDITING', 'THUMBNAIL', 'SCRIPT', 'RISET', 'LAINNYA'];
  function sortReports(a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || '').localeCompare(a.ts || ''); }
  function canEdit(r) {
    if (isAdmin()) return true;
    if (r.review === 'REVISI' && r.employee === S.user.name) return true; // diminta revisi → boleh diperbaiki kapan pun
    var back = Number(cfg().BACKDATE_DAYS) || 3;
    return r.employee === S.user.name && r.date >= KPI.addDays(today(), -back);
  }

  function defaultForm() {
    var mine = myChannels();
    var emp = isAdmin() ? '' : S.user.name;
    var f = { employee: emp, channel: mine.length === 1 ? mine[0].key : '', date: today(), task: '', qty: 1, links: '', notes: '', genOn: false, gen: 1, genFor: 'HARI_INI', edit: 0, editPct: '' };
    // 1.8: pulihkan draf laporan yang belum terkirim (aplikasi tertutup / sinyal putus)
    var dr = draftGet('rep');
    if (dr && dr.form && (String(dr.form.links || '').trim() || String(dr.form.notes || '').trim() || Number(dr.form.qty) > 1 || dr.form.genOn || Number(dr.form.edit) > 0)) {
      ['employee', 'channel', 'date', 'task', 'qty', 'links', 'notes', 'genOn', 'gen', 'genFor', 'edit', 'editPct'].forEach(function (k) { if (dr.form[k] != null) f[k] = dr.form[k]; });
      var back = Number(cfg().BACKDATE_DAYS) || 3;
      if (!isAdmin() && (!f.date || f.date < KPI.addDays(today(), -back) || f.date > today())) f.date = today();
      if (f.channel && !channelByKey(f.channel)) f.channel = '';
      if (!isAdmin()) f.employee = S.user.name;
      f._draft = true;
    }
    return f;
  }
  /** Target (per TARGET_PERIOD) satu orang di channel; bila bukan anggota mode jumlah → target total channel. */
  function memberTarget(c, name) {
    var cm = countMembers(c), own = cm.filter(function (m) { return m.name === name; });
    return (own.length ? own : cm).reduce(function (s, m) { return s + (m.target || 0); }, 0);
  }

  function reportForm() {
    var f = S.form || (S.form = defaultForm());
    var d = D(), admin = isAdmin();
    var emp = admin ? f.employee : S.user.name;
    var back = Number(cfg().BACKDATE_DAYS) || 3;
    var empChannels = d.channels.filter(function (c) { return c.employees.indexOf(emp) >= 0; });
    var others = admin ? d.channels.filter(function (c) { return empChannels.indexOf(c) < 0; }) : [];
    var editing = !!S.editId;
    function opt(c) {
      var prog = c.employees.indexOf(emp) >= 0 && isProgFor(c, emp);
      return '<option value="' + esc(c.key) + '"' + (f.channel === c.key ? ' selected' : '') + '>' + esc(chTitle(c)) + (chTitle(c) !== c.name ? ' (' + esc(c.name) + ')' : '') + ' · ' + (prog ? 'progres proyek' : 'target ' + fmtN(memberTarget(c, emp))) + '</option>';
    }
    var chOptions = '<option value="">Pilih channel…</option>';
    ['DEV', 'STAFF', 'CLIENT', 'OTHER'].forEach(function (k) {
      var l = empChannels.filter(function (c) { return c.division === k; });
      if (l.length) chOptions += '<optgroup label="' + esc(DIV[k].label) + '">' + l.map(opt).join('') + '</optgroup>';
    });
    if (others.length) chOptions += '<optgroup label="Channel lain">' + others.map(opt).join('') + '</optgroup>';
    var selCh = channelByKey(f.channel);
    var empOptions = admin ? '<div class="field"><label>Karyawan</label><select class="input" data-f="employee" required><option value="">Pilih karyawan…</option>' +
      d.employees.filter(function (e) { return e.active && e.login !== false; }).map(function (e) { return '<option' + (f.employee === e.name ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') + '</select></div>' : '';
    var noChannel = !admin && !empChannels.length;
    var progHere = !!selCh && !!emp && selCh.employees.indexOf(emp) >= 0 && isProgFor(selCh, emp);
    var progNote = progHere ? '<div class="notice small mt-sm">' + icon('trend').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' ' +
      (emp === S.user.name ? '<span>Di channel ini kamu dinilai dari progres proyek, bukan jumlah video. Update progres di kartu "Proyek video" (di atas). Laporan ini tetap dihitung untuk disiplin laporan.</span>'
        : '<span>' + esc(cap(emp)) + ' dinilai dari progres proyek di channel ini — laporan jumlah tidak dihitung sebagai output.</span>') + '</div>' : '';
    return '<div class="card"><div class="card-head"><h2>' + (editing ? 'Ubah laporan' : 'Isi laporan') + '</h2>' + (editing ? '<span class="badge st-warning">' + icon('edit') + 'Mode edit</span>' : '') + '</div>' +
      (f._draft && !editing && !noChannel ? '<div class="notice small mb row wrap" style="gap:8px"><span class="grow">📝 Draf laporan yang belum terkirim dipulihkan.</span><button type="button" class="btn ghost sm" data-act="discard-rep-draft">' + icon('trash') + 'Buang draf</button></div>' : '') +
      (noChannel ? (tasksOf(S.user.name).length ? '<div class="notice">Kamu tidak memegang channel. Laporkan progres tugas khususmu di kartu "Tugas khusus" di atas, atau saat presensi pulang.</div>' : '<div class="notice warn">Kamu belum terdaftar di channel manapun. Hubungi admin.</div>') :
        '<form data-form="report">' + empOptions +
        '<div class="form-row"><div class="field"><label>Tanggal</label><input class="input" type="date" data-f="date" value="' + esc(f.date) + '" max="' + today() + '"' + (admin ? '' : ' min="' + KPI.addDays(today(), -back) + '"') + ' required></div>' +
        '<div class="field"><label>Jenis tugas</label><input class="input" data-f="task" list="task-list" value="' + esc(f.task) + '" placeholder="' + esc(selCh ? selCh.indicator : 'PRODUCTION') + '"><datalist id="task-list">' + TASKS.map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist></div></div>' +
        '<div class="field"><label>Channel</label><select class="input" data-f="channel" required>' + chOptions + '</select>' +
        (selCh && !progHere ? '<div class="hint">Target ' + esc(String(cfg().TARGET_PERIOD || 'DAILY').toLowerCase() === 'daily' ? 'harian' : String(cfg().TARGET_PERIOD).toLowerCase()) + ': <b>' + fmtN(memberTarget(selCh, emp)) + '</b> · sudah dilaporkan tanggal ini: <b>' + fmtN(channelActual(selCh.key, f.date, f.date, emp || null)) + '</b>' + (selCh.minDuration ? ' · <b>durasi minimal ' + fmtN(selCh.minDuration) + ' menit per video</b>' : '') + (isShorts(selCh) ? ' · <b>Fase Shorts: publish maksimal ' + fmtN(shortsMax()) + ' Shorts per hari di channel ini</b>' : '') + (selCh.notes ? ' · ' + esc(selCh.notes) : '') + '</div>' : '') + progNote + '</div>' +
        '<div class="field"><label>Jumlah selesai <span class="muted">(dihitung KPI)</span></label><div class="stepper"><button type="button" data-act="qty" data-v="-1" aria-label="Kurangi">−</button><input type="number" inputmode="decimal" min="0" step="1" data-f="qty" value="' + esc(f.qty) + '" required><button type="button" data-act="qty" data-v="1" aria-label="Tambah">+</button></div></div>' +
        (progHere || !detailOn() ? '' : repDetailBox(f)) +
        '<div class="field"><label>Link video / hasil kerja</label><textarea class="input" data-f="links" rows="3" placeholder="Satu link per baris (YouTube / Google Drive)">' + esc(f.links) + '</textarea></div>' +
        '<div class="field"><label>Catatan <span class="muted">(opsional)</span></label><textarea class="input" data-f="notes" rows="2" placeholder="Kendala, info tambahan…">' + esc(f.notes) + '</textarea></div>' +
        '<div class="row"><button class="btn grow" id="report-submit">' + icon(editing ? 'check' : 'plus') + (editing ? 'Simpan perubahan' : 'Kirim laporan') + '</button>' +
        (editing ? '<button type="button" class="btn ghost" data-act="cancel-edit">Batal</button>' : '') + '</div></form>') + '</div>';
  }

  /* ---- 1.16.2: panduan — langkah yang benar untuk update, laporan, dan daftar channel ---- */
  var HELP = [{"id":"update","icon":"download","title":"Memperbarui aplikasi","steps":["Buka aplikasi KPI Tracker seperti biasa.","Kalau muncul banner \"Versi baru tersedia\" di bagian atas, tekan \"Perbarui sekarang\".","Kalau banner tidak muncul, buka Pengaturan lalu tekan \"Cek pembaruan\".","Tunggu sampai halaman memuat ulang sendiri. Jangan ditutup dulu.","Buka Pengaturan dan cocokkan angka \"Versi terpasang\" dengan versi yang diumumkan manager."],"wrong":[["Versinya masih yang lama setelah diperbarui","Tutup aplikasinya sampai benar-benar keluar, buka lagi, lalu ulangi \"Cek pembaruan\"."],["Muncul pesan bahwa server belum versi terbaru","Ini bukan salahmu. Server sedang diperbarui manager. Tunggu beberapa menit lalu coba lagi."],["\"Cek pembaruan\" bilang sudah versi terbaru padahal belum","Pastikan internet tersambung, tunggu 1 menit, lalu tekan lagi."]]},{"id":"checkout","icon":"clock","title":"Lapor lewat presensi pulang (cara utama)","steps":["Buka menu Absensi, lalu tekan \"Presensi pulang & laporan\".","Pilih progres untuk setiap pekerjaan di daftar to-do.","Isi \"Jumlah selesai\" di tiap pekerjaan. Angka ini otomatis masuk ke \"Output untuk KPI\".","Periksa bagian \"Output untuk KPI\": setiap channel harus terisi. Belum ada yang selesai? Isi 0.","Tempel link video (YouTube atau Google Drive) di kolom link.","Tekan tombol kirim di bagian bawah. Selesai, laporan hari ini sudah masuk."],"wrong":[["Menulis jumlah di teks to-do, misalnya \"Edit 18 video\"","Angka di teks tidak dihitung. Isi angkanya di kolom \"Jumlah selesai\"."],["Sudah presensi pulang lalu mengisi lagi di menu Laporan","Jangan, nanti terhitung dua kali. Menu Laporan hanya untuk yang terlewat."],["Mengisi jumlah to-do, bukan jumlah video","Yang diisi adalah jumlah video yang selesai hari itu."]]},{"id":"report","icon":"report","title":"Laporan tambahan atau susulan","steps":["Buka menu Laporan.","Pilih tanggal. Bisa mundur beberapa hari; lebih dari itu hubungi manager.","Pilih channel yang dikerjakan.","Isi \"Jumlah selesai\" dengan jumlah video yang selesai.","Tempel link video, satu link per baris.","Tekan \"Kirim laporan\"."],"wrong":[["Salah angka setelah terkirim","Tekan ikon pensil di daftar Riwayat lalu perbaiki. Jangan membuat laporan baru."],["Laporan terkirim dua kali","Hapus salah satunya dengan ikon tempat sampah di daftar Riwayat."],["Channel yang dikerjakan tidak ada di pilihan","Channel itu belum ada di daftarmu. Tambahkan dulu lewat Beranda, tombol \"Perbarui daftar\"."],["Tanggalnya sudah terlalu lama dan ditolak","Minta manager mengisikannya untukmu."]]},{"id":"channel","icon":"yt","title":"Memperbarui daftar channel","steps":["Buka Beranda, lalu tekan \"Perbarui daftar\" di kartu \"Channel saya hari ini\".","Channel baru: tempel link channel YouTube di kotak \"Channel baru\". Boleh banyak sekaligus, satu link per baris.","Channel yang sudah tidak dipegang: ubah pilihannya dari \"Masih jalan\" menjadi alasannya.","Tekan \"Kirim usulan\".","Tunggu persetujuan manager. Selama menunggu, tulisan \"Menunggu persetujuan\" tampil di daftar."],"wrong":[["Menempel link video, bukan link channel","Yang ditempel harus link channel, contohnya https://youtube.com/@namachannel"],["Mengajukan channel yang sama berkali-kali","Cukup sekali. Kalau masih \"Menunggu persetujuan\", jangan diajukan lagi."],["Channel baru belum muncul di pilihan laporan","Channel baru muncul setelah disetujui manager. Ingatkan manager kalau mendesak."]]},{"id":"absen","icon":"calendar","title":"Presensi, izin, dan lupa absen","steps":["Presensi masuk: buka Absensi, ambil foto, tulis to-do hari ini, lalu kirim.","Mau cari footage dulu? Isi \"Izin cari footage\" SEBELUM presensi masuk.","Terlambat atau tidak masuk: buka Absensi, bagian Izin, pilih jenisnya dan tulis alasannya.","Lupa presensi padahal hadir: kabari manager di hari yang sama supaya diisikan."],"wrong":[["Baru bilang lupa presensi beberapa hari kemudian","Kabari di hari yang sama. Lupa absen yang melewati batas dikenai denda."],["Mengisi izin cari footage setelah presensi masuk","Izin itu hanya berlaku bila diisi sebelum presensi masuk."]]}];
  function helpTopic(id) { return HELP.filter(function (h) { return h.id === id; })[0] || HELP[0]; }
  function helpBody(h) {
    return '<h3 class="mb">Langkah-langkahnya</h3><ol class="help-steps">' + h.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<h3 class="mt mb">Yang sering salah</h3><div class="help-wrong">' + h.wrong.map(function (w) { return '<div class="help-w"><div class="bold small">' + esc(w[0]) + '</div><div class="small text-2">' + esc(w[1]) + '</div></div>'; }).join('') + '</div>';
  }
  function helpBtn(id, label) { return '<button type="button" class="btn ghost sm" data-act="help" data-id="' + id + '">' + icon('help') + (label || 'Cara mengisi') + '</button>'; }
  /** Panduan dibuka di lapisan sendiri supaya form / modal yang sedang diisi tidak tertutup dan isinya tidak hilang. */
  function openHelp(id) {
    var h = helpTopic(id), host = document.getElementById('help-host');
    if (!host) { host = document.createElement('div'); host.id = 'help-host'; document.body.appendChild(host); }
    host.innerHTML = '<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2 class="ellipsis">' + esc(h.title) + '</h2><button class="btn ghost icon" data-act="help-close" aria-label="Tutup">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' + helpBody(h) + '<p class="xs muted mt">Masih bingung? Kirim tangkapan layar halaman yang membuatmu bingung ke manager.</p></div>' +
      '<div class="modal-foot"><a class="btn ghost" href="#/help" data-act="help-all">Semua panduan</a><button class="btn" data-act="help-close">Mengerti</button></div></div></div>';
    var bd = host.firstChild;
    bd.addEventListener('mousedown', function (e) { if (e.target === bd) closeHelp(); });
  }
  function closeHelp() { var host = document.getElementById('help-host'); if (host) host.innerHTML = ''; }
  function helpView() {
    return pageHead('Panduan penggunaan', 'Langkah yang benar untuk hal-hal yang paling sering ditanyakan. Baca di sini dulu sebelum bertanya ke manager.') +
      '<div class="col" style="gap:12px;max-width:820px">' + HELP.map(function (h) {
        return '<details class="card help-card"' + (route().arg === h.id ? ' open' : '') + '><summary><span class="stat-icon">' + icon(h.icon) + '</span><span class="bold grow">' + esc(h.title) + '</span>' + icon('chev') + '</summary><div class="mt">' + helpBody(h) + '</div></details>';
      }).join('') + '<p class="small muted">Masih bingung? Kirim tangkapan layar halaman yang membuatmu bingung ke manager.</p></div>';
  }
  /** Pesan kesalahan → panduan yang relevan. Dipakai toast(): karyawan langsung diberi tahu langkah yang benar. */
  var HELP_ERR = [
    ['update', /belum versi|masih versi|belum diperbarui|Cek pembaruan/i, 'Aplikasimu perlu diperbarui, atau server sedang diperbarui.'],
    ['checkout', /Output untuk KPI|Isi progres|Progres ".*" belum dipilih|Laporan akhir|belum presensi masuk|Isi minimal 1 pekerjaan/i, 'Ada isian presensi pulang yang belum lengkap.'],
    ['channel', /link channel|Bukan link|sudah ada di daftar|Maksimal 15 channel|Tidak ada perubahan baru|Pilih minimal 1 channel/i, 'Ada yang belum sesuai di daftar channel.'],
    ['report', /hari ke belakang|hari tidak bisa diubah|tidak terdaftar di channel|tanggal yang akan datang|Jumlah (output )?tidak valid|Pilih channel|Isi jumlah lebih dari 0/i, 'Ada isian laporan yang belum sesuai.'],
    ['', /number of (columns|rows)|Exception|TypeError|ReferenceError|is not a function|Cannot read|Service (error|invoked)|Respons server tidak valid/i, 'Ini kendala di server, bukan salah pengisianmu. Kirim tangkapan layar pesan ini ke manager.']
  ];
  function errHelp(msg) {
    msg = String(msg || '');
    for (var i = 0; i < HELP_ERR.length; i++) if (HELP_ERR[i][1].test(msg)) return { id: HELP_ERR[i][0], hint: HELP_ERR[i][2] };
    return null;
  }

  /* ---- 1.16: pemeriksaan laporan oleh manager ---- */
  function reviewOn() { return cfg().REPORT_REVIEW_ENABLED == null ? true : cfgOn('REPORT_REVIEW_ENABLED', false); }
  function reviewBadge(r) {
    if (!reviewOn()) return '';
    return r.review === 'REVISI' ? '<div class="notice warn small" style="margin-top:6px"><b>Perlu revisi' + (r.reviewedBy ? ' (' + esc(cap(r.reviewedBy)) + ')' : '') + ':</b> <span translate="no">' + esc(r.reviewNote || '') + '</span><div class="xs">Belum dihitung KPI sampai diperbaiki.</div></div>'
      : r.review === 'OK' ? '<div><span class="badge st-good">' + icon('check') + 'Sudah diperiksa' + (r.reviewedBy ? ' · ' + esc(cap(r.reviewedBy)) : '') + '</span></div>' : '';
  }
  function myRevisions() { return S.user && reviewOn() ? D().reports.filter(function (r) { return r.employee === S.user.name && r.review === 'REVISI'; }) : []; }
  function revBanner() {
    var n = myRevisions().length;
    return n ? '<a class="remind-banner" href="#/report" data-act="rep-show-rev">' + icon('alert') + '<div class="grow"><b>' + n + ' laporanmu diminta revisi</b><div class="small">Output laporan itu belum dihitung KPI sampai kamu memperbaikinya.</div></div><span class="btn sm">Perbaiki</span></a>' : '';
  }
  function reviewControls(list) {
    if (!isAdmin() || !reviewOn()) return '';
    var st = S.rep, unrev = list.filter(function (r) { return !r.review; }).length, rev = list.filter(function (r) { return r.review === 'REVISI'; }).length;
    return '<div class="row wrap mt-sm" style="gap:8px"><div class="seg">' + [['', 'Semua'], ['none', 'Belum diperiksa (' + unrev + ')'], ['rev', 'Perlu revisi (' + rev + ')']].map(function (x) {
      return '<button class="' + ((st.rev || '') === x[0] && !st.sample ? 'active' : '') + '" data-act="rep-rev" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (st.sample ? '<span class="badge st-footage">Sampel acak ' + st.sample.length + ' laporan</span><button class="btn ghost sm" data-act="rep-sample-clear">Tampilkan semua</button>'
        : '<button class="btn ghost sm" data-act="rep-sample"' + (unrev ? '' : ' disabled') + '>' + icon('refresh') + 'Ambil 5 sampel acak</button>') + '</div>' +
      '<p class="xs muted mt-sm">Buka link-nya, lalu tekan ✓ bila sesuai atau ↩ bila perlu direvisi. Laporan yang diminta revisi tidak dihitung KPI sampai diperbaiki karyawannya.</p>';
  }
  function reportList(list, showEmp) {
    if (!list.length) return '<div class="empty">' + icon('report') + '<div>Belum ada laporan.</div></div>';
    var byDate = {};
    list.forEach(function (r) { (byDate[r.date] = byDate[r.date] || []).push(r); });
    return Object.keys(byDate).sort().reverse().map(function (date) {
      var items = byDate[date];
      var total = items.reduce(function (s, r) { return s + (Number(r.qty) || 0); }, 0);
      return '<div class="mt-sm"><div class="row between xs muted bold" style="text-transform:uppercase;letter-spacing:.04em;padding:6px 0"><span>' + esc(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })) + '</span><span>' + fmtN(total) + ' output</span></div>' +
        '<div class="list">' + items.map(function (r) {
          var c = channelByKey(r.channel);
          var links = String(r.links || '').split(/\s+/).filter(function (x) { return /^https?:\/\//.test(x); });
          return '<div class="list-item top" style="align-items:flex-start">' + (c ? avatar(c, 'sm') : personAvatar(r.channel, 'sm')) +
            '<div class="col grow"><div class="row wrap" style="gap:6px"><span class="bold ellipsis">' + esc(c ? chTitle(c) : r.channel) + '</span>' + divBadge(c ? c.division : r.division) + '<span class="badge st-none">' + esc(r.task || 'PRODUCTION') + '</span></div>' +
            (showEmp ? '<div class="xs muted">oleh <b>' + esc(cap(r.employee)) + '</b>' + (r.updatedBy && r.updatedBy !== r.employee ? ' · diubah ' + esc(cap(r.updatedBy)) : '') + '</div>' : '') +
            (r.notes ? '<div class="small text-2" translate="' + (r.notes === 'Laporan presensi pulang' ? 'yes' : 'no') + '">' + esc(r.notes) + '</div>' : '') +
            workDetailBadges(r) + reviewBadge(r) +
            (links.length ? '<div class="link-list">' + links.slice(0, 3).map(function (l) { return '<a href="' + esc(l) + '" target="_blank" rel="noopener">' + esc(l.replace(/^https?:\/\/(www\.)?/, '')) + '</a>'; }).join('') + (links.length > 3 ? '<span class="xs muted">+' + (links.length - 3) + ' link lainnya</span>' : '') + '</div>' : '') +
            '</div><div class="col right"><div class="bold num" style="font-size:18px">' + fmtN(r.qty) + '</div>' + (r.gen > 0 || r.edit > 0 ? '<div class="xs muted">selesai</div>' : '') +
            (isAdmin() && reviewOn() ? '<div class="row" style="gap:2px"><button class="btn ghost icon sm" data-act="rev-ok" data-id="' + esc(r.id) + '" title="Sesuai (sudah diperiksa)" aria-label="Sesuai, sudah diperiksa"' + (r.review === 'OK' ? ' disabled' : '') + '>' + icon('check').replace('<svg ', '<svg width="15" height="15" ') + '</button><button class="btn ghost icon sm" data-act="rev-revise" data-id="' + esc(r.id) + '" title="Minta revisi" aria-label="Minta revisi">' + icon('refresh').replace('<svg ', '<svg width="15" height="15" ') + '</button></div>' : '') +
            (canEdit(r) ? '<div class="row" style="gap:2px"><button class="btn ghost icon sm" data-act="edit-report" data-id="' + esc(r.id) + '" aria-label="Ubah">' + icon('edit').replace('<svg ', '<svg width="15" height="15" ') + '</button><button class="btn ghost icon sm" data-act="del-report" data-id="' + esc(r.id) + '" aria-label="Hapus">' + icon('trash').replace('<svg ', '<svg width="15" height="15" ') + '</button></div>' : '') +
            '</div></div>';
        }).join('') + '</div></div>';
    }).join('');
  }

  function reportView() {
    var all = seeAll();
    var who = S.rep.who || (isAdmin() ? 'ALL' : 'ME');
    var range = KPI.periodRange(S.rep.range, today());
    var list = D().reports.filter(function (r) {
      if (r.date < range.from || r.date > range.to) return false;
      if (who === 'ME') return r.employee === S.user.name;
      if (who === 'ALL') return true;
      return r.employee === who;
    }).sort(sortReports);
    var listAll = list;
    if (isAdmin()) {
      if (S.rep.sample) list = list.filter(function (r) { return S.rep.sample.indexOf(r.id) >= 0; });
      else if (S.rep.rev === 'none') list = list.filter(function (r) { return !r.review; });
      else if (S.rep.rev === 'rev') list = list.filter(function (r) { return r.review === 'REVISI'; });
    } else if (S.rep.rev === 'rev') list = D().reports.filter(function (r) { return r.employee === S.user.name && r.review === 'REVISI'; }).sort(sortReports);
    var whoOpts = [['ME', 'Laporan saya']];
    if (all) { whoOpts.push(['ALL', 'Semua karyawan']); D().employees.forEach(function (e) { if (e.name !== S.user.name) whoOpts.push([e.name, cap(e.name)]); }); }
    var filters = '<div class="row wrap">' + (whoOpts.length > 1 ? '<select class="input" style="width:auto" data-change="rep-who">' + whoOpts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (who === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' : '') +
      '<div class="seg">' + [['today', 'Hari ini'], ['last7', '7 hari'], ['month', 'Bulan ini'], ['last30', '30 hari']].map(function (x) { return '<button class="' + (S.rep.range === x[0] ? 'active' : '') + '" data-act="rep-range" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    var total = list.reduce(function (s, r) { return s + (Number(r.qty) || 0); }, 0);
    return pageHead('Laporan harian', 'Laporan utama sekarang diisi saat presensi pulang. Halaman ini untuk riwayat & tambahan bila ada yang terlewat.', helpBtn('report')) + (S.rep.rev === 'rev' ? '' : revBanner()) +
      (attEnabled() && iMustAttend() ? '<div class="notice mb small">' + icon('clock').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' Pagi: presensi masuk + foto + to-do. Sore: presensi pulang + laporan progres & output. Form di bawah hanya untuk output yang terlewat.</div>' : '') + projectsCard() + myTasksCard() +
      '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.25fr)" id="report-grid">' + reportForm() +
      '<div class="card"><div class="card-head"><h2>Riwayat</h2><span class="sub">' + list.length + ' laporan · ' + fmtN(total) + ' output</span></div>' + filters + reviewControls(listAll) + (!isAdmin() && S.rep.rev === 'rev' ? '<div class="row mt-sm"><span class="badge st-warning">Hanya laporan yang perlu direvisi</span><button class="btn ghost sm" data-act="rep-rev" data-v="">Tampilkan semua</button></div>' : '') + '<div class="mt-sm">' + reportList(list, who !== 'ME') + '</div></div></div>' +
      '<style>@media(max-width:900px){#report-grid{grid-template-columns:minmax(0,1fr)!important}}</style>';
  }

  function submitReport(form) {
    var f = S.form;
    var btn = $('#report-submit');
    if (!f.channel) return toast('Pilih channel dulu.', 'error');
    if (isAdmin() && !f.employee) return toast('Pilih karyawan dulu.', 'error');
    var qty = Number(f.qty);
    if (!isFinite(qty) || qty < 0 || qty > 1000) return toast('Jumlah tidak valid.', 'error');
    if (S._sendingReport) return;
    var empR = isAdmin() ? f.employee : S.user.name, chR = channelByKey(f.channel);
    var det = chR && chR.employees.indexOf(empR) >= 0 && isProgFor(chR, empR) ? { gen: 0, genFor: '', edit: 0, editPct: '' } : repDetail(f);
    if (det.error) return toast(det.error, 'error');
    var payload = { id: S.editId, date: f.date, employee: empR, channel: f.channel, task: f.task || (chR || {}).indicator, qty: qty, links: f.links, notes: f.notes, gen: det.gen, genFor: det.genFor, edit: det.edit, editPct: det.editPct };
    S._sendingReport = true;
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Mengirim…'; }
    var action = S.editId ? 'updateReport' : 'submitReport';
    API.call(action, { report: payload }).then(function (res) {
      S._sendingReport = false;
      toast(S.editId ? 'Laporan diperbarui ✓' : 'Laporan terkirim ✓ KPI sudah diperbarui');
      if (!S.editId && res && res.report) D().reports.push(res.report);
      if (S.editId) { var r = D().reports.filter(function (x) { return x.id === S.editId; })[0]; if (r) Object.assign(r, payload, { employee: payload.employee }); }
      draftClear('rep');
      var keep = { employee: f.employee, channel: f.channel, date: f.date };
      S.form = Object.assign(defaultForm(), keep, { qty: 1 });
      S.editId = null; S.dirty = false;
      render();
      loadData(true);
    }).catch(function (e) { S._sendingReport = false; var b2 = $('#report-submit'); if (b2) { b2.disabled = false; b2.innerHTML = icon('refresh') + 'Coba lagi'; } handleErr(e); });
  }

  /* =========================================================
     KPI
     ========================================================= */
  function kpiCurrent() {
    var k = S.kpi, t = today();
    if (k.period === 'auto') k.period = payBasis() ? 'pay' : 'month';
    if (k.period === 'pay' || k.period === 'lastpay') { if (payBasis()) return kpiPay(k.period === 'pay' ? 0 : -1); k.period = 'month'; }
    var r = k.period === 'custom' && k.from && k.to ? { from: k.from, to: k.to } : KPI.periodRange(k.period === 'custom' ? 'month' : k.period, t);
    return kpiRange(r.from, r.to);
  }

  function kpiView() {
    var res = kpiCurrent();
    var k = S.kpi;
    var list = res.list.filter(function (e) { return (k.division === 'ALL' || e.divisions.indexOf(k.division) >= 0) && (seeAll() || e.name === S.user.name); });
    var scored = list.filter(function (e) { return e.score != null; });
    var tT = 0, tA = 0;
    list.forEach(function (e) { tT += e.target; tA += e.actual; });
    var avg = scored.length ? Math.round(scored.reduce(function (s, e) { return s + e.score; }, 0) / scored.length) : null;
    var disc = scored.length ? scored.reduce(function (s, e) { return s + (e.discipline || 0); }, 0) / scored.length : null;
    var periods = (payBasis() ? [['pay', 'Periode gajian ini'], ['lastpay', 'Periode gajian lalu']] : []).concat([['today', 'Hari ini'], ['week', 'Minggu ini'], ['month', 'Bulan ini'], ['lastmonth', 'Bulan lalu'], ['last30', '30 hari'], ['custom', 'Kustom']]);
    var counts = { ALL: res.list.length };
    res.list.forEach(function (e) { e.divisions.forEach(function (d) { counts[d] = (counts[d] || 0) + 1; }); });

    var controls = '<div class="scroll-x"><div class="seg">' + periods.map(function (p) { return '<button class="' + (k.period === p[0] ? 'active' : '') + '" data-act="kpi-period" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div></div>' +
      (k.period === 'custom' ? '<div class="row wrap mt-sm"><input class="input" style="width:auto" type="date" data-change="kpi-from" value="' + esc(res.from) + '"><span class="muted">s/d</span><input class="input" style="width:auto" type="date" data-change="kpi-to" value="' + esc(res.to) + '"></div>' : '') +
      '<div class="chips mt-sm">' + ['ALL', 'DEV', 'STAFF', 'CLIENT'].map(function (d) {
        return '<button class="chip ' + (k.division === d ? 'active' : '') + '" data-act="kpi-div" data-v="' + d + '">' + (d !== 'ALL' ? '<span class="dot" style="background:var(' + DIV[d].color + ')"></span>' : '') + (d === 'ALL' ? 'Semua divisi' : DIV[d].short) + ' <span class="muted">' + (counts[d] || 0) + '</span></button>';
      }).join('') + '</div>';

    var tiles = '<div class="grid grid-4 mt">' +
      '<div class="card stat"><div class="label">' + (seeAll() ? 'Rata-rata skor KPI' : 'Skor KPI saya') + '</div><div class="value num">' + (avg == null ? '—' : avg) + '</div><div class="delta">' + (avg == null ? '&nbsp;' : statusBadge(KPI.grade(avg))) + '</div></div>' +
      '<div class="card stat"><div class="label">Capaian output</div><div class="value num">' + fmtPct(tT ? tA / tT : null) + '</div><div class="delta muted num">' + fmtN(tA) + ' dari ' + fmtN(tT) + '</div></div>' +
      '<div class="card stat"><div class="label">Disiplin laporan</div><div class="value num">' + fmtPct(disc) + '</div><div class="delta muted">rata-rata hari terisi</div></div>' +
      (res.config.weightAttendance > 0 && attEnabled()
        ? '<div class="card stat"><div class="label">Kehadiran rata-rata</div><div class="value num">' + fmtPct((function () { var a = list.filter(function (e) { return e.attendance != null; }); return a.length ? a.reduce(function (s, e) { return s + e.attendance; }, 0) / a.length : null; })()) + '</div><div class="delta muted">' + (res.grouped ? 'tiap orang pada periode gajiannya' : res.summary.workdays + ' hari kerja · ' + esc(fmtDate(res.from)) + ' – ' + esc(fmtDate(res.effTo < res.from ? res.from : res.effTo))) + '</div></div></div>'
        : '<div class="card stat"><div class="label">Hari kerja dihitung</div><div class="value num">' + res.summary.workdays + '</div><div class="delta muted">' + esc(fmtDate(res.from)) + ' – ' + esc(fmtDate(res.effTo < res.from ? res.from : res.effTo)) + '</div></div></div>');

    var me = S.user.name;
    var showAtt = res.config.weightAttendance > 0 && attEnabled();
    var showOut = list.some(function (e) { return e.outcome != null; });
    var showCons = list.some(function (e) { return e.consistency != null; });
    var rows = list.map(function (e, i) {
      return '<tr class="clickable" data-act="kpi-detail" data-name="' + esc(e.name) + '"' + (e.name === me ? ' style="background:var(--accent-soft)"' : '') + '>' +
        '<td class="muted bold num">' + (e.score == null ? '–' : i + 1) + '</td>' +
        '<td><div class="row">' + personAvatar(e.name, 'sm') + '<div class="col"><span class="bold">' + esc(cap(e.name)) + (e.name === me ? ' <span class="xs muted">(kamu)</span>' : '') + '</span><span class="row" style="gap:4px">' + e.divisions.map(divBadge).join('') + '</span>' + (res.grouped && e.from ? '<span class="xs muted nowrap">' + esc(periodTxt({ from: e.from, to: e.to })) + '</span>' : '') + '</div></div></td>' +
        '<td class="num">' + fmtN(e.target) + unitHtml(e) + '</td><td class="num bold">' + fmtN(e.actual) + unitHtml(e) + '</td>' +
        '<td style="min-width:150px"><div class="row" style="gap:8px"><div class="grow">' + bar(e.achievement) + '</div><span class="num small bold" style="width:44px;text-align:right">' + fmtPct(e.achievement) + '</span></div></td>' +
        '<td class="num">' + fmtPct(e.discipline) + '<div class="xs muted">' + e.reportedDays + '/' + e.workdays + ' hari</div></td>' +
        (showAtt ? '<td class="num">' + fmtPct(e.attendance) + '<div class="xs muted">' + (e.att ? (e.att.late ? e.att.late + '× telat' : '') + (e.att.late && e.att.alpa ? ' · ' : '') + (e.att.alpa ? e.att.alpa + '× alpa' : '') || 'aman' : '') + '</div></td>' : '') +
        (showOut ? '<td class="num">' + fmtPct(e.outcome) + '</td>' : '') +
        (showCons ? '<td class="num">' + fmtPct(e.consistency) + (consOf(e) && e.consist.days ? '<div class="xs muted">' + e.consist.hit + '/' + e.consist.days + ' hari' + (e.consist.streak > 1 ? ' · streak ' + e.consist.streak : '') + '</div>' : '') + '</td>' : '') +
        '<td class="num"><span class="bold" style="font-size:18px">' + (e.score == null ? '—' : e.score) + '</span></td>' +
        '<td>' + statusBadge(e.grade) + '</td></tr>';
    }).join('');
    var table = list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Karyawan</th><th class="num">Target</th><th class="num">Aktual</th><th>Capaian</th><th class="num">Disiplin</th>' + (showAtt ? '<th class="num">Kehadiran</th>' : '') + (showOut ? '<th class="num" title="Pertumbuhan views & subscriber dibanding target bulanan channel">Hasil channel</th>' : '') + (showCons ? '<th class="num" title="Hari kerja yang jumlah laporannya mencapai target hari itu ÷ hari bertarget">Konsistensi</th>' : '') + '<th class="num">Skor</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      : '<div class="empty">' + icon('kpi') + '<div>Tidak ada data KPI untuk filter ini.</div></div>';

    var c = res.config;
    var how = '<details class="card mt"><summary class="bold" style="cursor:pointer">Cara menghitung KPI</summary><div class="small text-2 mt-sm" style="line-height:1.7">' +
      '<b>Target periode</b> = target per channel (kolom TARGET, dianggap <b>' + (c.targetPeriod === 'WEEKLY' ? 'per minggu' : c.targetPeriod === 'MONTHLY' ? 'per bulan' : 'per hari') + '</b>) × hari kerja yang sudah berjalan.<br>' +
      '<b>Capaian output</b> = total jumlah di laporan ÷ target periode.<br>' +
      '<b>Disiplin laporan</b> = hari kerja yang ada laporannya ÷ hari kerja yang sudah berjalan.<br>' +
      (showAtt ? '<b>Kehadiran</b> = tepat waktu 100% · terlambat ' + Math.round(c.lateScore * 100) + '% · tanpa keterangan 0%. Izin terlambat yang disetujui = tepat waktu.<br>' +
        '<b>Izin/sakit/cuti yang disetujui</b> tidak dihitung: target output & laporan hari itu dihapus, jadi tidak merugikan.<br>' +
        '<b>Skor KPI</b> = capaian (maks. 100%) × ' + c.weightOutput + '% + disiplin laporan × ' + c.weightDiscipline + '% + kehadiran × ' + c.weightAttendance + '%.<br>'
        : '<b>Skor KPI</b> = capaian (maks. 100%) × ' + c.weightOutput + '% + disiplin × ' + c.weightDiscipline + '%.<br>') +
      (c.weightOutcome > 0 ? '<b>Hasil channel</b> (khusus channel yang diberi target views / subscriber per bulan) = pertumbuhan views & subscriber ÷ target yang dibagi rata per hari, maks. 150% per channel. Masuk ke skor dengan bobot ' + c.weightOutcome + '%.<br>' : '') +
      (c.weightConsistency > 0 ? '<b>Konsistensi harian</b> (khusus pekerjaan yang dinilai dari jumlah per hari) = hari yang capai target ÷ hari bertarget. Hari ini baru dihitung setelah target tercapai atau harinya lewat; hari izin/sakit/cuti tidak dihitung. Masuk ke skor dengan bobot ' + c.weightConsistency + '%.<br>' : '') +
      (payBasis() ? '<b>Periode penilaian</b>: tiap orang dinilai pada periode gajiannya sendiri, dari tanggal gajian bulan lalu sampai sehari sebelum gajian (mis. gajian tgl 10 → 10 s/d 9; tgl 23 → 23 s/d 22). Rumusnya sama untuk semua orang.<br>' : '') +
      'Hari kerja: ' + c.workDays.map(function (d) { return ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'][d - 1]; }).join(', ') + '. Status: ≥90 Sangat baik · ≥75 Baik · ≥60 Cukup · &lt;60 Perlu perhatian.<br>' +
      '<b>Manager & bos tidak masuk peringkat KPI</b>, tetapi channel yang mereka pegang tetap dipantau views-nya.' +
      (isAdmin() ? '<br><span class="muted">Ubah bobot, hari kerja & arti target di Admin → Pengaturan.</span>' : '') + '</div></details>';

    if (!seeAll()) controls = controls.replace(/<div class="chips mt-sm">[\s\S]*$/, '');
    return pageHead(seeAll() ? 'KPI karyawan' : 'KPI saya', seeAll() ? 'Dihitung real-time dari laporan harian. Manager & bos tidak masuk peringkat.' : 'KPI pribadimu, dihitung real-time dari laporan & absensi. KPI rekan kerja bersifat privat.', '<a class="btn ghost" href="#/rapor">' + icon('print') + 'Rapor bulanan (PDF)</a>') + controls + tiles +
      '<div class="card pad-0 mt">' + table + '</div>' + how;
  }

  function kpiDetail(name) {
    var res = kpiCurrent();
    var e = res.list.filter(function (x) { return x.name === name; })[0];
    if (!e) return;
    if (res.grouped && e.from) res = { from: e.from, to: e.to, effTo: e.effTo || res.effTo, list: res.list, config: res.config, summary: res.summary };
    var days = [];
    if (res.from <= res.effTo) KPI.eachDay(res.from, res.effTo, function (d) { days.push(d); });
    if (days.length > 62) days = days.slice(-62);
    var anyOut = e.channels.some(function (c) { return !!c.outcome; });
    var chRows = e.channels.map(function (c) {
      var ch = channelByKey(c.key);
      var up = ch ? uploadsIn(ch, res.from, res.effTo) : 0;
      var u = c.mode === 'PROGRESS' ? ' <span class="xs muted">unit</span>' : c.mode === 'TASK' ? '%' : '';
      return '<tr><td><div class="row">' + (ch ? avatar(ch, 'sm') : '') + '<div class="col"><span class="bold ellipsis" style="max-width:220px">' + esc(ch ? chTitle(ch) : c.name) + '</span>' +
        '<span class="row wrap" style="gap:4px">' + (c.task ? '<span class="badge pos-MANAGER">' + icon('report') + 'Tugas khusus</span>' : divBadge(c.division) + (c.label ? '<span class="badge st-none">' + esc(c.label) + '</span>' : '')) + (c.until ? '<span class="badge st-warning">' + icon('clock') + 's/d ' + esc(fmtDate(c.until)) + '</span>' : '') + (c.mode === 'PROGRESS' ? '<span class="badge pos-MANAGER">' + icon('trend') + 'Progres proyek</span>' : '') + '</span></div></div></td>' +
        '<td class="num">' + fmtN(c.target) + u + '</td><td class="num bold">' + fmtN(c.actual) + u + '</td><td class="num">' + fmtPct(c.achievement) + '</td>' +
        '<td class="num">' + (ch && ytOf(ch) && ytOf(ch).status === 'OK' ? fmtN(up) : '<span class="muted">—</span>') + '</td>' +
        (anyOut ? '<td class="num">' + (c.outcome ? fmtPct(c.outcome.achievement) + (c.outcome.views != null ? '<div class="xs muted">' + signed(c.outcome.views, true) + ' / ' + fmtC(c.outcome.targetViews) + ' views</div>' : '') : '<span class="muted">—</span>') + '</td>' : '') + '</tr>';
    }).join('');
    openModal({
      title: esc(cap(e.name)) + ' · KPI <span class="small muted">' + esc(fmtDate(res.from)) + ' – ' + esc(fmtDate(res.to)) + '</span>', wide: true,
      body: '<div class="grid grid-4">' +
        '<div class="stat"><div class="label">Skor</div><div class="value num">' + (e.score == null ? '—' : e.score) + '</div><div>' + statusBadge(e.grade) + '</div></div>' +
        '<div class="stat"><div class="label">Capaian</div><div class="value num">' + fmtPct(e.achievement) + '</div><div class="xs muted num">' + fmtN(e.actual) + unitPct(e) + ' / ' + fmtN(e.target) + unitPct(e) + '</div></div>' +
        '<div class="stat"><div class="label">Disiplin</div><div class="value num">' + fmtPct(e.discipline) + '</div><div class="xs muted">' + e.reportedDays + ' dari ' + e.workdays + ' hari kerja</div></div>' +
        (e.att ? '<div class="stat"><div class="label">Kehadiran</div><div class="value num">' + fmtPct(e.attendance) + '</div><div class="xs muted">' + e.att.onTime + ' tepat · ' + e.att.late + ' telat · ' + e.att.alpa + ' alpa · denda Rp ' + fmtN(e.att.fines) + '</div></div>'
          : '<div class="stat"><div class="label">Periode</div><div class="bold">' + esc(fmtDate(res.from)) + ' – ' + esc(fmtDate(res.to)) + '</div></div>') + '</div>' +
        (e.excusedDays ? '<div class="notice small mt">' + e.excusedDays + ' hari izin/sakit/cuti yang disetujui tidak dihitung dalam target periode ini.</div>' : '') +
        (e.consistency != null ? '<div class="notice small mt"><span>Konsistensi harian:</span> <b>' + fmtPct(e.consistency) + '</b> <span>— ' + consLine(e) + ' · streak ' + e.consist.streak + ' hari · terpanjang ' + e.consist.best + ' hari.</span></div>' : '') +
        (e.outcome != null ? '<div class="notice small mt">' + icon('trend').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' <span>Hasil channel:</span> <b>' + fmtPct(e.outcome) + '</b> <span>— pertumbuhan views & subscriber dibanding target bulanan.</span></div>' : '') +
        '<div class="card-head mt"><h3>Output harian</h3><div class="legend"><span><i style="background:var(--accent)"></i>Aktual</span><span><i class="dash"></i>Target</span></div></div><div id="kpi-chart"></div>' +
        '<h3 class="mt mb">Per channel</h3><div class="table-wrap"><table class="table"><thead><tr><th>Channel</th><th class="num">Target</th><th class="num">Aktual</th><th class="num">Capaian</th><th class="num" title="Video yang terdeteksi terbit di YouTube pada periode ini (yang memenuhi durasi minimal channel)">Upload YT</th>' + (anyOut ? '<th class="num">Hasil channel</th>' : '') + '</tr></thead><tbody>' + chRows + '</tbody></table></div>' + videosByHtml(e.name, res.from, res.effTo < res.from ? res.from : res.effTo) + workDetailHtml(e.name, res.from, res.effTo < res.from ? res.from : res.effTo),
      mount: function () {
        Charts.bars($('#kpi-chart'), {
          labels: days, values: days.map(function (d) { return e.daily[d] ? e.daily[d].a : 0; }),
          target: days.map(function (d) { return e.daily[d] && e.daily[d].t ? Math.round(e.daily[d].t * 100) / 100 : null; }),
          color: '--accent', name: 'Aktual', targetName: 'Target', height: 200,
          fmtX: function (d) { return fmtDate(d); }, fmtTip: function (d) { return fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }); }, fmtY: function (v) { return fmtN(v); }
        });
      }
    });
  }

  /* =========================================================
     CHANNELS
     ========================================================= */
  function channelsView() {
    var d = D(), st = S.ch, t = today();
    var list = d.channels.slice();
    if (st.mine) list = list.filter(function (c) { return c.employees.indexOf(S.user.name) >= 0; });
    var counts = { ALL: list.length };
    list.forEach(function (c) { counts[c.division] = (counts[c.division] || 0) + 1; });
    if (st.division !== 'ALL') list = list.filter(function (c) { return c.division === st.division; });
    if (st.q) { var q = st.q.toLowerCase(); list = list.filter(function (c) { return (chTitle(c) + ' ' + c.name + ' ' + c.employees.join(' ') + ' ' + membersOf(c).map(function (m) { return m.label; }).join(' ')).toLowerCase().indexOf(q) >= 0; }); }
    function val(c, k) { var y = ytOf(c); if (k === 'name') return chTitle(c).toLowerCase(); if (!y || y.status !== 'OK') return -1; return k === 'views' ? y.views : k === 'growth' ? (y.dViews || 0) : y.subs; }
    list.sort(function (a, b) { if (st.sort === 'name') return val(a, 'name').localeCompare(val(b, 'name')); return val(b, st.sort) - val(a, st.sort); });
    var last = S.yt && S.yt.lastSync;
    var actions = (isAdmin() ? '<button class="btn ghost" data-act="sync-yt"' + (S.syncing ? ' disabled' : '') + '>' + (S.syncing ? '<span class="spinner"></span>' : icon('refresh')) + 'Sinkron sekarang</button>' : '') +
      '<button class="btn ghost" data-act="reload-yt">' + icon('refresh') + 'Muat ulang</button>' + (isAdmin() ? '' : chgButton());
    var controls = '<div class="row wrap between"><div class="chips">' + ['ALL', 'DEV', 'STAFF', 'CLIENT'].map(function (k) {
      return '<button class="chip ' + (st.division === k ? 'active' : '') + '" data-act="ch-div" data-v="' + k + '">' + (k !== 'ALL' ? '<span class="dot" style="background:var(' + DIV[k].color + ')"></span>' : '') + (k === 'ALL' ? 'Semua' : DIV[k].short) + ' <span class="muted">' + (counts[k] || 0) + '</span></button>';
    }).join('') + (isAdmin() ? '' : '<button class="chip ' + (st.mine ? 'active' : '') + '" data-act="ch-mine">Channel saya</button>') + '</div>' +
      '<div class="row wrap"><div style="position:relative"><input class="input" style="width:200px;padding-left:36px" placeholder="Cari channel…" data-change="ch-q" value="' + esc(st.q) + '"><span style="position:absolute;left:11px;top:11px;color:var(--muted)">' + icon('search').replace('<svg ', '<svg width="17" height="17" ') + '</span></div>' +
      '<select class="input" style="width:auto" data-change="ch-sort">' + [['views', 'Urut: Total views'], ['growth', 'Urut: Naik 24 jam'], ['subs', 'Urut: Subscriber'], ['name', 'Urut: Nama']].map(function (o) { return '<option value="' + o[0] + '"' + (st.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>';

    var cards = list.map(function (c) {
      var y = ytOf(c), ok = y && y.status === 'OK';
      return '<a class="card ch-card" href="#/channel/' + encodeURIComponent(c.key) + '" style="color:inherit;text-decoration:none">' +
        '<div class="ch-top">' + avatar(c, 'lg') + '<div class="col grow" style="min-width:0"><div class="bold ellipsis" style="font-size:15px">' + esc(chTitle(c)) + '</div>' +
        '<div class="xs muted ellipsis">' + esc(chTitle(c) !== c.name ? c.name : (y && y.handle) || c.type) + '</div><div class="row" style="gap:6px;margin-top:2px">' + divBadge(c.division) + (c.minDuration ? '<span class="badge st-none">' + icon('clock') + '≥' + fmtN(c.minDuration) + 'm</span>' : '') + '</div></div></div>' +
        memberChips(c) +
        (ok ? '<div class="ch-stats"><div><div class="v num">' + fmtC(y.views) + '</div><div class="l">Views</div></div><div><div class="v num ' + (y.dViews > 0 ? 'up' : '') + '">' + (y.dViews == null ? '—' : signed(y.dViews, true)) + '</div><div class="l">' + ytWin() + '</div></div><div><div class="v num">' + fmtC(y.subs) + '</div><div class="l">Subscriber</div></div></div>'
          : '<div class="notice small">' + icon('alert').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' ' + (y && y.status === 'NOT_FOUND' ? 'Channel tidak ditemukan dari link.' : c.link ? 'Menunggu sinkron YouTube.' : esc(c.linkNote || 'Link channel belum tersedia.')) + '</div>') +
        channelWorkSummary(c, t) + '</a>';
    }).join('');

    return pageHead('Channel YouTube', 'Pantau views setiap channel & video tanpa YouTube Studio. Sinkron otomatis tiap jam · terakhir <b>' + relTime(last) + '</b>' + (S.yt && S.yt.windowHours && S.yt.windowHours < 23 ? ' · pertumbuhan dihitung dari ' + S.yt.windowHours + ' jam terakhir (24 jam penuh tersedia setelah 1 hari)' : ' · angka "' + ytWin() + '" = views yang bertambah dalam 24 jam terakhir') + '.', actions) +
      controls + (list.length ? '<div class="grid grid-3 mt">' + cards + '</div>' : '<div class="card mt"><div class="empty">' + icon('search') + '<div>Tidak ada channel yang cocok.</div></div></div>');
  }

  function channelDetailView(key) {
    var c = channelByKey(key);
    if (!c) return pageHead('Channel tidak ditemukan') + '<a class="btn ghost" href="#/channels">' + icon('back') + 'Kembali</a>';
    var y = ytOf(c), ok = y && y.status === 'OK', t = today();
    var h = ok ? S.hist[y.id] : null;
    if (ok && !h) loadHistory(y.id);

    var head = '<a class="btn ghost sm mb" href="#/channels">' + icon('back') + 'Semua channel</a>' +
      '<div class="card"><div class="row wrap gap-lg"><div class="row grow" style="min-width:240px">' + avatar(c, 'lg') + '<div class="col grow" style="min-width:0"><h1 class="ellipsis" style="font-size:22px">' + esc(chTitle(c)) + '</h1>' +
      '<div class="small muted ellipsis">' + esc(c.name) + (y && y.handle ? ' · ' + esc(y.handle) : '') + '</div><div class="row wrap" style="gap:6px;margin-top:4px">' + divBadge(c.division) +
      membersOf(c).map(function (m) { return memberChip(m, S.user.name); }).join('') +
      (c.minDuration ? '<span class="badge st-warning">' + icon('clock') + 'Min. ' + fmtN(c.minDuration) + ' menit / video</span>' : '') + '</div></div></div>' +
      '<div class="row wrap">' + (c.link ? '<a class="btn ghost" href="' + esc(c.link) + '" target="_blank" rel="noopener">' + icon('ext') + 'Buka di YouTube</a>' : '') +
      (isAdmin() ? '<button class="btn ghost" data-act="edit-channel" data-key="' + esc(c.key) + '">' + icon('edit') + 'Ubah</button>' : '') + '</div></div>' +
      (c.notes ? '<div class="notice mt" translate="no">' + esc(c.notes) + '</div>' : '') + '</div>';

    var tiles = '<div class="grid grid-4 mt">' +
      statTile('Total views', ok ? fmtC(y.views) : '—', ok ? y.dViews : null, 'eye') +
      statTile('Subscriber', ok ? fmtC(y.subs) : '—', ok ? y.dSubs : null, 'subs') +
      statTile('Jumlah video', ok ? fmtN(y.videos) : '—', null, 'video', 'Upload hari ini: ' + (ok ? uploadsIn(c, t, t) : '—')) +
      workTile(c, t) + '</div>';
    var work = milestoneCard(c) + teamCard(c) + channelProjectsCard(c);

    if (!ok) {
      return head + tiles + work + '<div class="card mt"><div class="empty">' + icon('yt') + '<div>' + (c.link ? (y && y.status === 'NOT_FOUND' ? 'Channel tidak ditemukan dari link ini. Periksa link di spreadsheet.' : 'Data YouTube belum tersedia. Tunggu sinkron berikutnya.') : esc(c.linkNote || 'Link channel belum diisi di spreadsheet.')) + '</div></div></div>' + channelReports(c);
    }

    var charts = '<div class="grid grid-2 mt"><div class="card"><div class="card-head"><h2>Views bertambah per hari</h2><span class="sub">30 hari</span></div><div id="ch-gain">' + (h && h !== 'loading' ? '' : '<div class="skeleton" style="height:200px"></div>') + '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Total views</h2><span class="sub">30 hari</span></div><div id="ch-total">' + (h && h !== 'loading' ? '' : '<div class="skeleton" style="height:200px"></div>') + '</div></div></div>';
    if (h && h !== 'loading') {
      onMount(function () {
        var pts = h.channel;
        if (pts.length < 2) {
          $('#ch-gain').innerHTML = '<div class="empty">Grafik muncul setelah data terkumpul minimal 2 hari.</div>';
          $('#ch-total').innerHTML = '<div class="empty">Grafik muncul setelah data terkumpul minimal 2 hari.</div>';
          return;
        }
        var labels = pts.map(function (p) { return p.d; });
        var gains = pts.map(function (p, i) { return i ? Math.max(0, p.views - pts[i - 1].views) : null; });
        Charts.bars($('#ch-gain'), { labels: labels.slice(1), values: gains.slice(1), color: '--accent', name: 'Views baru', height: 210, fmtX: function (d) { return fmtDate(d); }, fmtY: function (v, ax) { return ax ? fmtC(v) : fmtN(v); } });
        Charts.line($('#ch-total'), { labels: labels, series: [{ name: 'Total views', color: '--dev', values: pts.map(function (p) { return p.views; }) }], zero: false, area: true, height: 210, fmtX: function (d) { return fmtDate(d); }, fmtY: function (v, ax) { return ax ? fmtC(v) : fmtN(v); } });
      });
    }

    // daftar video
    var vids = videosOf(c).slice();
    var vs = S.vid;
    if (vs.kind === 'SHORT') vids = vids.filter(function (v) { return v.d && v.d <= 180; });
    if (vs.kind === 'LONG') vids = vids.filter(function (v) { return v.d > 180; });
    vids.sort(function (a, b) { return vs.sort === 'views' ? b.v - a.v : vs.sort === 'growth' ? (b.dv || 0) - (a.dv || 0) : (b.p > a.p ? 1 : -1); });
    var vh = h && h !== 'loading' ? h.videos : {};
    var rows = vids.map(function (v) {
      var series = (vh[v.id] || []).slice(-14).map(function (x) { return x[1]; });
      return '<tr><td><a class="row" href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none;min-width:260px">' +
        (v.th ? '<img class="video-thumb" src="' + esc(v.th) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<div class="video-thumb" style="display:grid;place-items:center;color:var(--muted)">' + icon('video').replace('<svg ', '<svg width="20" height="20" ') + '</div>') +
        '<div class="col"><span class="video-title">' + esc(v.t) + '</span><span class="xs muted">' + relTime(v.p) + ' · ' + (v.d <= 180 ? 'Shorts' : 'Video') + ' ' + dur(v.d) + '</span>' +
        (minSec(c) && !videoValid(c, v) ? '<span class="badge st-critical" style="align-self:flex-start;margin-top:2px">' + icon('alert') + 'Di bawah ' + fmtN(c.minDuration) + ' menit</span>' : '') + '</div></a></td>' +
        '<td class="num bold">' + fmtN(v.v) + '</td><td class="num ' + (v.dv > 0 ? 'up' : 'muted') + '">' + (v.dv == null ? '—' : signed(v.dv)) + '</td>' +
        '<td class="num">' + fmtC(v.l) + '</td><td class="num">' + fmtC(v.c) + '</td><td>' + Charts.spark(series, '--accent', 90, 28) + '</td></tr>';
    }).join('');
    var vidCard = '<div class="card pad-0 mt"><div style="padding:18px 20px 6px"><div class="card-head"><h2>Video (' + vids.length + ')</h2><div class="row wrap">' +
      '<div class="seg">' + [['ALL', 'Semua'], ['SHORT', 'Shorts'], ['LONG', 'Long-form']].map(function (x) { return '<button class="' + (vs.kind === x[0] ? 'active' : '') + '" data-act="vid-kind" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="seg">' + [['new', 'Terbaru'], ['views', 'Views'], ['growth', 'Naik 24j']].map(function (x) { return '<button class="' + (vs.sort === x[0] ? 'active' : '') + '" data-act="vid-sort" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div></div></div>' +
      (vids.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Video</th><th class="num">Views</th><th class="num">' + ytWin() + '</th><th class="num">Likes</th><th class="num">Komentar</th><th>Tren 14 hari</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">Belum ada video.</div>') +
      '<div class="xs muted" style="padding:10px 20px 16px">Memantau ' + esc(cfg().YT_MAX_VIDEOS || 50) + ' video terbaru · pertumbuhan dibanding snapshot ' + esc(S.yt && S.yt.prevDate ? fmtDate(S.yt.prevDate) : 'sebelumnya') + '.</div></div>';

    return head + tiles + work + outcomeCard(c) + charts + vidCard + channelReports(c);
  }

  function channelReports(c) {
    var list = D().reports.filter(function (r) { return r.channel === c.key; }).sort(sortReports).slice(0, 10);
    return '<div class="card mt"><div class="card-head"><h2>Laporan terbaru channel ini</h2></div>' + reportList(list, true) + '</div>';
  }

  /* ---------- 1.8: pekerjaan di dalam channel ---------- */
  /** Anggota mode jumlah yang boleh dilihat capaiannya (staff: hanya dirinya). */
  function visibleCountMembers(c) { var me = S.user && S.user.name; return seeAll() ? countMembers(c) : countMembers(c).filter(function (m) { return m.name === me; }); }
  function visibleProgMembers(c) { var me = S.user && S.user.name; return seeAll() ? progMembers(c) : progMembers(c).filter(function (m) { return m.name === me; }); }
  function namesTxt(list) { return list.map(function (m) { return cap(m.name); }).join(', '); }
  /** Ringkasan di kartu daftar channel: output (mode jumlah) dan/atau proyek (mode progres). */
  function channelWorkSummary(c, t) {
    var cm = visibleCountMembers(c), pm = visibleProgMembers(c), out = '';
    if (cm.length) {
      var target = cm.reduce(function (s, m) { return s + channelTargetToday(c, m.name); }, 0);
      var actual = seeAll() ? channelActual(c.key, t, t) : channelActual(c.key, t, t, S.user.name);
      out += '<div><div class="row between xs muted" style="margin-bottom:4px;gap:8px"><span class="ellipsis">' + (progMembers(c).length ? 'Output hari ini (' + esc(namesTxt(cm)) + ')' : 'Output hari ini') + '</span><span class="num nowrap">' + fmtN(actual) + ' / ' + fmtN(target) + '</span></div>' + bar(target ? actual / target : null, true) + '</div>';
    }
    if (pm.length) {
      var names = {}; pm.forEach(function (m) { names[m.name] = 1; });
      var ps = projSummary(channelProjects(c).filter(function (p) { return names[p.employee]; }));
      out += '<div' + (cm.length ? ' style="margin-top:10px"' : '') + '><div class="row between xs muted" style="margin-bottom:4px;gap:8px"><span class="ellipsis">Progres proyek (' + esc(namesTxt(pm)) + ')</span><span class="num nowrap">' + (ps.n ? Math.round(ps.avg) + '%' : '—') + '</span></div>' + bar(ps.avg == null ? null : ps.avg / 100, true) +
        '<div class="xs muted" style="margin-top:3px">' + (ps.n ? ps.n + ' proyek aktif' : 'Belum ada proyek aktif') + '</div></div>';
    }
    return out;
  }
  /** Tile ke-4 di detail channel. */
  function workTile(c, t) {
    var cm = visibleCountMembers(c), pm = visibleProgMembers(c);
    if (cm.length || !pm.length) {
      var target = cm.reduce(function (s, m) { return s + channelTargetToday(c, m.name); }, 0);
      var actual = seeAll() ? channelActual(c.key, t, t) : channelActual(c.key, t, t, S.user.name);
      return '<div class="card stat"><div class="label"><span class="stat-icon">' + icon('kpi') + '</span>' + (seeAll() ? 'Output hari ini' : 'Output saya hari ini') + '</div><div class="value num">' + fmtN(actual) + '<span class="muted" style="font-size:16px"> / ' + fmtN(target) + '</span></div>' + bar(target ? actual / target : null) + '</div>';
    }
    var names = {}; pm.forEach(function (m) { names[m.name] = 1; });
    var ps = projSummary(channelProjects(c).filter(function (p) { return names[p.employee]; }));
    return '<div class="card stat"><div class="label"><span class="stat-icon">' + icon('trend') + '</span>Proyek aktif</div><div class="value num">' + ps.n + '</div>' + bar(ps.avg == null ? null : ps.avg / 100) +
      '<div class="xs muted mt-sm">' + (ps.n ? 'rata-rata ' + Math.round(ps.avg) + '%' : 'Belum ada proyek aktif') + '</div></div>';
  }
  /** Kartu "Tim & pembagian tugas": siapa mengerjakan apa + capaian hari ini & bulan ini. */
  function teamCard(c) {
    var list = membersOf(c), me = S.user && S.user.name, all = seeAll();
    if (!list.length && !isAdmin() && !(c.pastMembers || []).length) return '';
    var kT = kpiPeriod('today'), kM = kpiEval();
    function rowOf(k, name) { var e = k.list.filter(function (x) { return x.name === name; })[0]; return e ? e.channels.filter(function (x) { return x.key === c.key; })[0] || null : null; }
    var rows = list.map(function (m) {
      var vis = all || m.name === me, td = vis ? rowOf(kT, m.name) : null, mo = vis ? rowOf(kM, m.name) : null;
      var unit = m.mode === 'PROGRESS' ? ' unit' : '';
      var how = m.mode === 'PROGRESS' ? 'Dihitung dari progres proyek (1 unit = 1 hari kerja)' : 'Dihitung dari jumlah video · target ' + fmtN(m.target) + ' / ' + periodWord();
      var stats = vis ? '<div class="team-stats"><div><div class="xs muted">Hari ini</div><b class="num">' + (td ? fmtN(td.actual) + ' / ' + fmtN(td.target) + unit : '—') + '</b></div>' +
        '<div><div class="xs muted">Bulan ini</div><b class="num">' + (mo ? fmtN(mo.actual) + ' / ' + fmtN(mo.target) + unit : '—') + '</b></div>' +
        '<div class="grow team-bar">' + bar(mo ? mo.achievement : null) + '<div class="xs muted num" style="text-align:right">' + fmtPct(mo && mo.achievement) + '</div></div></div>' : '';
      return '<div class="team-row">' + personAvatar(m.name) + '<div class="col grow" style="min-width:0"><div class="row wrap" style="gap:6px"><b>' + esc(cap(m.name)) + '</b>' +
        (m.label ? '<span class="badge mem-chip' + (m.mode === 'PROGRESS' ? ' prog' : '') + '">' + icon(m.mode === 'PROGRESS' ? 'trend' : 'video') + esc(m.label) + '</span>' : '') +
        (m.name === me ? '<span class="xs muted">(kamu)</span>' : '') + '</div><div class="xs muted">' + how + '</div>' +
        (m.notes ? '<div class="xs text-2" translate="no">' + esc(m.notes) + '</div>' : '') + stats + '</div></div>';
    }).join('');
    var hint = !list.length ? '<div class="empty">' + icon('users') + '<div>Belum ada yang memegang channel ini.</div></div>'
      : list.length > 1 && list.some(function (m) { return !m.custom; }) && isAdmin() ? '<div class="notice small mt-sm">Pembagian tugas belum diatur — semua orang memakai cara hitung channel & target dibagi rata. Tekan "Atur pembagian tugas" untuk menentukan jenis video & target tiap orang.</div>' : '';
    return '<div class="card mt"><div class="card-head"><div class="col"><h2 class="row">' + icon('users') + 'Tim & pembagian tugas</h2><span class="sub">Siapa mengerjakan apa di channel ini</span></div>' +
      (isAdmin() ? '<button class="btn ghost sm" data-act="edit-channel" data-key="' + esc(c.key) + '">' + icon('edit') + 'Atur pembagian tugas</button>' : '') + '</div>' +
      '<div class="team-list">' + rows + '</div>' + hint + teamHistory(c) +
      (!all && list.some(function (m) { return m.name !== me; }) ? '<div class="xs muted mt-sm">Capaian rekan kerja bersifat privat.</div>' : '') + '</div>';
  }
  /** 1.10: riwayat pemegang channel (penugasan yang sudah berakhir). */
  function teamHistory(c) {
    var past = (c.pastMembers || []).slice().sort(function (a, b) { return (b.to || '').localeCompare(a.to || ''); }).slice(0, 8);
    if (!past.length) return '';
    return '<div class="xs muted mt-sm"><span>Riwayat tim:</span> <span translate="no">' + past.map(function (p) {
      return esc(cap(p.name)) + (p.label ? ' · ' + esc(p.label) : '') + ' (' + (p.from ? esc(fmtDate(p.from)) : '…') + ' – ' + esc(fmtDate(p.to)) + ')';
    }).join(', ') + '</span></div>';
  }
  /** Kartu "Proyek video channel ini": progres long-form/shorts yang sedang dikerjakan + riwayat. */
  function channelProjectsCard(c) {
    var me = S.user && S.user.name, pm = progMembers(c), mineProg = pm.some(function (m) { return m.name === me; });
    var list = channelProjects(c);
    if (!list.length && !(pm.length && (seeAll() || mineProg))) return '';
    var act = list.filter(function (p) { return p.status === 'ACTIVE'; }).sort(function (a, b) { return (a.deadline || '9') < (b.deadline || '9') ? -1 : 1; });
    var done = list.filter(function (p) { return p.status !== 'ACTIVE'; }).sort(function (a, b) { return (b.end || '').localeCompare(a.end || ''); }).slice(0, 10);
    var canAdd = (isAdmin() && pm.length) || mineProg;
    return '<div class="card mt"><div class="card-head"><div class="col"><h2 class="row">' + icon('video') + 'Proyek video channel ini</h2><span class="sub">' + (pm.length ? 'Dikerjakan oleh ' + esc(namesTxt(pm)) + ' · 1 long-form = ' + esc(cfg().LONGFORM_DAYS || 3) + ' hari kerja' : 'Riwayat proyek') + '</span></div>' +
      (canAdd ? '<button class="btn sm" data-act="project-new" data-ch="' + esc(c.key) + '">' + icon('plus') + 'Proyek baru</button>' : '') + '</div>' +
      (act.length ? act.map(function (p) { return projLine(p, projActions(p), projExtra(p)); }).join('')
        : '<div class="empty">' + icon('video') + '<div>Belum ada proyek aktif.</div>' + (pm.length ? '<div class="xs">Target progres baru berjalan setelah proyek dibuat. Tekan "Proyek baru" setiap ada video yang mulai dikerjakan.</div>' : '') + '</div>') +
      (done.length ? '<details class="mt-sm"><summary class="small bold" style="cursor:pointer">Proyek selesai / dibatalkan (' + done.length + ')</summary><div class="mt-sm">' + done.map(function (p) { return projLine(p, isAdmin() ? projActions(p) : '', projHistory(p)); }).join('') + '</div></details>' : '') +
      (!seeAll() && pm.some(function (m) { return m.name !== me; }) ? '<div class="xs muted mt-sm">Hanya proyekmu yang terlihat.</div>' : '') + '</div>';
  }

  /* =========================================================
     ABSENSI / PRESENSI
     ========================================================= */
  var PERM = {
    TERLAMBAT: { label: 'Izin terlambat' },
    TIDAK_MASUK: { label: 'Izin tidak masuk' },
    SAKIT: { label: 'Sakit' },
    CUTI: { label: 'Cuti' },
    PULANG_AWAL: { label: 'Izin pulang awal' },
    DINAS_LUAR: { label: 'Dinas luar / WFH' },
    CARI_FOOTAGE: { label: 'Izin cari footage' }
  };
  var PERM_STATUS = { PENDING: ['st-warning', 'Menunggu'], APPROVED: ['st-good', 'Disetujui'], REJECTED: ['st-critical', 'Ditolak'] };
  var EXCUSE = ['TIDAK_MASUK', 'SAKIT', 'CUTI'];
  var LATE_QUOTES = ['Jam 9 itu jadwal, bukan saran! 😤', 'Alarm kamu juga perlu di-KPI nih ⏰', 'Kopi boleh telat, kamu jangan! ☕',
    'Macet? Berangkat lebih pagi dong 🚗💨', 'Kasur memang nyaman, tapi target menunggu! 🛏️', 'Dompet kamu bilang: "aduh…" 💸',
    'Ayam aja bangun lebih pagi 🐓', 'Besok coba pasang 3 alarm ya ⏰⏰⏰'];

  function permBadge(st) { var s = PERM_STATUS[st] || PERM_STATUS.PENDING; return '<span class="badge ' + s[0] + '">' + icon(st === 'APPROVED' ? 'check' : st === 'REJECTED' ? 'x' : 'clock') + s[1] + '</span>'; }
  function attCfg() { return KPI.normalizeConfig(cfg()); }
  function attEnabled() { return !!S.data && D().attendance !== undefined && !!cfg().WORK_START; }
  function syncClock(iso) { var t = Date.parse(iso || ''); if (t) S.clockOffset = t - Date.now(); }
  function serverNow() { return new Date(Date.now() + (S.clockOffset || 0)); }
  var tzTimeFmt = {};
  function timeInTz(date) {
    var tz = cfg().TIMEZONE || 'Asia/Jakarta';
    try {
      if (!tzTimeFmt[tz]) tzTimeFmt[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      return tzTimeFmt[tz].format(date).replace(/^24/, '00');
    } catch (e) { return date.toTimeString().slice(0, 8); }
  }
  function tzLabel() { var tz = cfg().TIMEZONE || 'Asia/Jakarta'; return { 'Asia/Jakarta': 'WIB', 'Asia/Pontianak': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' }[tz] || ''; }
  function nowMin() { var t = timeInTz(serverNow()); return (+t.slice(0, 2)) * 60 + (+t.slice(3, 5)); }
  function hm(min) { min = Math.max(0, Math.round(min)); return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
  function durTxt(min) { min = Math.round(min || 0); var h = Math.floor(min / 60), m = min % 60; return (h ? h + ' jam' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' menit' : ''); }
  function t5(s) { return String(s || '').slice(0, 5); }
  function iMustAttend() { return !!S.user && posOf(S.user) !== 'BOSS'; }
  function attOf(name, date) { return (D().attendance || []).filter(function (a) { return a.name === name && a.date === date; })[0] || null; }
  function permsOf(name) { return (D().permissions || []).filter(function (p) { return p.name === name; }); }
  function permFor(name, date, type) { return permsOf(name).filter(function (p) { return p.type === type && p.from <= date && (p.to || p.from) >= date && p.status !== 'REJECTED'; })[0] || null; }
  function excuseFor(name, date) { return permsOf(name).filter(function (p) { return p.status === 'APPROVED' && EXCUSE.indexOf(p.type) >= 0 && p.from <= date && (p.to || p.from) >= date; })[0] || null; }
  /** 1.11: izin cari footage yang berlaku (tidak ditolak) pada tanggal itu. */
  function footageFor(name, date) { return permFor(name, date, 'CARI_FOOTAGE'); }
  function hasFootage(name, date) { var p = footageFor(name, date); return !!p && p.status === 'APPROVED'; }
  /** Status jam masuk memakai aturan mesin KPI (terlambat / izin terlambat / cari footage). */
  function arrivalOf(name, date, rec, c) {
    var one = {}; one[date] = true;
    var pl = permFor(name, date, 'TERLAMBAT');
    return KPI.arrival(rec, c, { footage: hasFootage(name, date) ? one : {}, lateOk: pl && pl.status === 'APPROVED' ? one : {} }, date);
  }
  /* ---- 1.14: ganti hari (izin tidak masuk diganti masuk di hari libur) ---- */
  /** { tanggalPengganti: tanggalIzin } dari izin yang disetujui milik orang itu. */
  function swapOf(name) {
    var o = {};
    permsOf(name).forEach(function (p) { if (p.status === 'APPROVED') KPI.swapDates(p).forEach(function (d) { o[d] = p.from; }); });
    return o;
  }
  function isSwapDay(name, date) { return !!swapOf(name)[date] && !KPI.isWorkday(date, attCfg()); }
  function isWorkFor(name, date, c) { return KPI.isWorkday(date, c || attCfg()) || !!swapOf(name)[date]; }
  function swapBadge(name, date) { return isSwapDay(name, date) ? '<span class="badge st-footage">' + icon('refresh') + 'Hari pengganti</span>' : ''; }
  function nextOffDay(from) { var c = attCfg(), d = KPI.addDays(from, 1); for (var i = 0; i < 14 && KPI.isWorkday(d, c); i++) d = KPI.addDays(d, 1); return d; }
  /** Banner + notifikasi: hari ini / besok / minggu ini saya masuk sebagai hari pengganti. */
  function swapBanner() {
    if (!S.user || !iMustAttend()) return '';
    var me = S.user.name, t = today(), sw = swapOf(me), c = attCfg();
    var days = Object.keys(sw).filter(function (d) { return d >= t && d <= KPI.addDays(t, 7) && !KPI.isWorkday(d, c); }).sort();
    if (!days.length) return '';
    var d = days[0], tmr = KPI.addDays(t, 1), rec = attOf(me, d);
    if (d === t && rec && rec.in) return '';
    var dayTxt = fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }), izinTxt = fmtDate(sw[d], { weekday: 'short', day: 'numeric', month: 'short' });
    var msg = d === t ? 'Hari ini kamu masuk kerja (hari pengganti).' : d === tmr ? 'Besok kamu masuk kerja (hari pengganti).' : 'Kamu masuk kerja sebagai hari pengganti pada ' + dayTxt + '.';
    var sub = (d === t || d === tmr ? dayTxt + ' · ' : '') + 'ganti izin ' + izinTxt + ' · berlaku seperti hari kerja biasa: presensi paling lambat ' + hm(c.workStart) + ' & isi laporan.';
    if (d === t || d === tmr) {
      try {
        var key = 'notified_swap_' + me + '_' + d + '_' + t;
        if (notifSupported() && Notification.permission === 'granted' && !Store.get(key)) { Store.set(key, '1'); showDeviceNotification('🔁 ' + msg, sub, 'swap-' + d, './index.html#/home'); }
      } catch (e) { }
    }
    return '<div class="remind-banner"' + (d === t || d === tmr ? '' : ' style="background:var(--surface-2);color:var(--text-2)"') + '>' + icon('refresh') + '<div class="grow"><b>' + esc(msg) + '</b><div class="small">' + esc(sub) + '</div></div></div>';
  }
  /* ---- 1.16: pengaturan baru (kalender libur, jenis pekerjaan, penyederhanaan) ---- */
  function cfgOn(k, def) { var v = cfg()[k]; return v == null || String(v).trim() === '' ? !!def : /^(true|ya|yes|1)$/i.test(String(v).trim()); }
  /** Backend lama (tanpa pengaturan ini) → tetap tampil seperti dulu. */
  function watchOn() { return cfg().WATCH_ENABLED == null ? true : cfgOn('WATCH_ENABLED', false); }
  function detailOn() { return cfg().REPORT_DETAIL_ENABLED == null ? true : cfgOn('REPORT_DETAIL_ENABLED', false); }
  function holidayName(d) { var h = attCfg().holidays; return (h && h[d]) || ''; }
  function rawCfg() { return (D().admin && D().admin.configRaw) || cfg(); }
  function jobTypes() {
    return String(rawCfg().JOB_TYPES || '').split(/[;\n]+/).map(function (x) {
      var m = x.match(/^\s*(.+?)\s*[:=]\s*([\d.,]+)\s*$/);
      return m ? { name: m[1].trim(), target: Number(m[2].replace(',', '.')) || 0 } : null;
    }).filter(Boolean);
  }
  function jobTypeOf(label) { var l = String(label || '').trim().toUpperCase(); return jobTypes().filter(function (x) { return x.name.toUpperCase() === l; })[0] || null; }
  function jobLabelList() { var out = jobTypes().map(function (x) { return x.name; }); JOB_LABELS.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); return out; }
  function upsertAtt(rec) {
    var list = D().attendance = D().attendance || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === rec.name && list[i].date === rec.date) { list[i] = rec; return; }
    list.push(rec);
  }
  function attPeople() { return D().employees.filter(KPI.mustAttend); }
  function pendingPerms() { return (D().permissions || []).filter(function (p) { return p.status === 'PENDING'; }); }
  function dateRangeTxt(p) { return p.to && p.to !== p.from ? fmtDate(p.from) + ' – ' + fmtDate(p.to, { day: 'numeric', month: 'short', year: 'numeric' }) : fmtDate(p.from, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }

  function dayStatus(name, date) {
    var c = attCfg(), rec = attOf(name, date), ex = excuseFor(name, date), work = isWorkFor(name, date, c);
    if (c.goLive && date < c.goLive && today() >= c.goLive) return { code: 'NA', label: 'Uji coba (tidak dihitung)', cls: 'st-none' };
    if (ex && work) return { code: ex.type, label: PERM[ex.type].label, cls: 'st-none' };
    if (rec && rec.in) {
      if (!work) return { code: 'LIBUR_MASUK', label: 'Masuk hari libur', cls: 'st-none' };
      var ar = arrivalOf(name, date, rec, c);
      if (ar.code === 'FOOTAGE') return { code: 'FOOTAGE', label: 'Cari footage (izin)', cls: 'st-footage' };
      if (ar.code === 'TERLAMBAT_IZIN') return { code: 'TERLAMBAT_IZIN', label: 'Terlambat (izin)', cls: 'st-warning', lateMin: ar.lateMin };
      if (ar.code === 'TERLAMBAT') return { code: 'TERLAMBAT', label: 'Terlambat ' + durTxt(ar.lateMin), cls: 'st-critical', lateMin: ar.lateMin, footage: ar.footage };
      return { code: 'TEPAT', label: 'Tepat waktu', cls: 'st-good' };
    }
    if (!work) return { code: 'LIBUR', label: holidayName(date) ? 'Libur: ' + holidayName(date) : 'Libur', cls: 'st-none' };
    if (c.attendanceStart && date < c.attendanceStart) return { code: 'NA', label: 'Belum berlaku', cls: 'st-none' };
    if (date < today()) return { code: 'ALPA', label: 'Tanpa keterangan', cls: 'st-critical' };
    return { code: 'BELUM', label: 'Belum presensi', cls: 'st-warning' };
  }
  function statusBadgeAtt(s) { return '<span class="badge ' + s.cls + '">' + esc(s.label) + '</span>'; }

  /** Kartu presensi di Beranda & halaman Absensi. */
  function presenceCard() {
    if (!attEnabled() || !iMustAttend()) return '';
    var c = attCfg(), t = today(), me = S.user.name, rec = attOf(me, t), work = isWorkFor(me, t, c), nm = nowMin();
    var ex = excuseFor(me, t), state, btn = '';
    if (rec && rec.in && rec.out) {
      state = '<div class="bold">Presensi hari ini selesai ' + icon('check').replace('<svg ', '<svg width="16" height="16" style="vertical-align:-3px;color:var(--good)" ') + (rec.completion !== '' && rec.completion != null ? ' <span class="badge st-good">Penyelesaian ' + rec.completion + '%</span>' : '') + '</div>' +
        '<div class="small text-2">Masuk ' + t5(rec.in) + ' · Pulang ' + t5(rec.out) + (rec.otMin ? ' · Lembur ' + durTxt(rec.otMin) : '') + '</div>';
    } else if (rec && rec.in) {
      var st = dayStatus(me, t);
      state = '<div class="bold row wrap" style="gap:8px">Masuk ' + t5(rec.in) + ' ' + statusBadgeAtt(st) + '</div><div class="small text-2">Jam pulang ' + hm(c.workEnd) + ' ' + tzLabel() + '. ' + (rec.todoCount ? rec.todoCount + ' to-do hari ini. ' : '') + 'Saat pulang, isi laporan progres.</div>' +
        (rec.todoCount ? '' : '<div class="small down bold">📝 Belum menulis to-do hari ini.</div>');
      btn = (rec.todoCount ? '<button class="btn ghost" data-act="edit-todo">' + icon('edit') + 'Ubah to-do (' + rec.todoCount + ')</button>'
          : '<button class="btn" data-act="edit-todo">' + icon('plus') + 'Tulis to-do hari ini</button>') +
        '<button class="btn' + (rec.todoCount ? '' : ' ghost') + '" data-act="check-out">' + icon('logout') + 'Presensi pulang & laporan</button>';
    } else {
      var fo = work && !ex && hasFootage(me, t);
      var limit = fo ? c.footageMax : c.workStart + c.lateGrace;
      var lateNow = work && !ex && nm > limit;
      state = '<div class="bold row wrap" style="gap:8px">' + (ex ? esc(PERM[ex.type].label) + ' (disetujui)' : 'Belum presensi masuk') + (fo ? ' <span class="badge st-footage">' + icon('video') + 'Izin cari footage</span>' : '') + '</div>' +
        '<div class="small ' + (lateNow ? 'down bold' : 'text-2') + '">' + (!work ? 'Hari libur. Presensi tetap bisa untuk lembur.'
          : lateNow ? (fo ? 'Sudah lewat batas cari footage ' + hm(c.footageMax) + '. Kamu terlambat ' + durTxt(nm - c.footageMax) + '! Ajukan izin terlambat bila ada kendala.' : 'Sudah lewat jam ' + hm(c.workStart) + '. Kamu terlambat ' + durTxt(nm - c.workStart) + '!')
            : fo ? 'Izin cari footage tercatat. Tiba di kantor paling lambat ' + hm(c.footageMax) + ' ' + tzLabel() + '.' : 'Jam masuk ' + hm(c.workStart) + ' ' + tzLabel()) + '</div>';
      btn = '<button class="btn" data-act="check-in">' + icon('eye') + 'Presensi masuk (foto)</button>' +
        (work && !ex && !fo && nm <= c.footageMax ? '<button class="btn ghost" data-act="pf-footage">' + icon('video') + 'Izin cari footage</button>' : '');
    }
    return '<div class="card presence mb' + (!rec && work && nm > (hasFootage(me, t) ? c.footageMax : c.workStart + c.lateGrace) && !ex ? ' presence-late' : '') + '">' +
      '<div class="presence-clock"><div class="xs muted">' + esc(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' })) + '</div><div class="clock num" data-clock>' + timeInTz(serverNow()) + '</div><div class="xs muted">' + tzLabel() + '</div></div>' +
      '<div class="col grow" style="min-width:180px">' + state + '</div><div class="row wrap">' + btn +
      '<a class="btn ghost" href="#/attendance" data-act="att-tab" data-v="perm">' + icon('report') + 'Ajukan izin</a></div></div>';
  }

  function starburst(cx, cy, r1, r2, n) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) { var r = i % 2 ? r2 : r1, a = Math.PI * i / n - Math.PI / 2; pts.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1)); }
    return pts.join(' ');
  }
  /** Popup ala komik saat terlambat. */
  function comicPopup(o) {
    var excused = o.permission === 'APPROVED', pending = o.permission === 'PENDING';
    var q = o.quote || LATE_QUOTES[Math.floor(Math.random() * LATE_QUOTES.length)];
    var host = document.createElement('div');
    host.className = 'comic-backdrop';
    host.setAttribute('role', 'alertdialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-label', excused ? 'Terlambat dengan izin' : 'Terlambat, denda Rp ' + fmtN(o.fine));
    host.innerHTML = '<div class="comic' + (excused ? ' ok' : '') + '">' +
      '<div class="comic-sfx s1">' + (excused ? 'PHEW!' : 'BOOM!') + '</div><div class="comic-sfx s2">' + (excused ? 'AMAN!' : 'KRIIING!') + '</div>' +
      '<div class="comic-burst"><svg viewBox="0 0 200 200" aria-hidden="true"><polygon points="' + starburst(100, 100, 98, 72, 14) + '"/></svg><span>TELAT!</span></div>' +
      '<div class="comic-bubble">' + (excused
        ? '<div class="comic-fine">IZIN<br>DISETUJUI</div><div class="comic-note">Kali ini tanpa denda ✓</div>'
        : '<div class="comic-fine">DENDA<br>Rp ' + fmtN(o.fine) + '</div><div class="comic-note">' + (pending ? 'Izin terlambatmu masih menunggu persetujuan. Denda batal kalau disetujui manager.' : esc(q)) + '</div>') + '</div>' +
      '<div class="comic-sub">Masuk ' + esc(t5(o.inTime)) + ' · terlambat ' + esc(durTxt(o.lateMin)) + '</div>' +
      '<button class="comic-btn" type="button">' + (excused ? 'Oke, lanjut kerja! 💪' : 'Siap, besok lebih pagi! 🙏') + '</button></div>';
    document.body.appendChild(host);
    function onKey(e) { if (e.key === 'Escape') close(); }
    function close() { document.removeEventListener('keydown', onKey); host.classList.add('out'); setTimeout(function () { host.remove(); if (o.onClose) o.onClose(); }, 220); }
    host.querySelector('.comic-btn').onclick = close;
    host.addEventListener('click', function (e) { if (e.target === host) close(); });
    document.addEventListener('keydown', onKey);
    setTimeout(function () { var b = host.querySelector('.comic-btn'); if (b) b.focus(); }, 60);
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 160]); } catch (e) { }
  }

  /* ---------- Presensi masuk: foto kamera langsung + to-do ---------- */
  function progressLabel(p) { return p >= 100 ? 'Selesai' : p >= 90 ? 'Revisi' : 'On progress ' + p + '%'; }
  function progressBar(p) {
    var cls = p >= 100 ? 'good' : p >= 90 ? 'warning' : '';
    return '<div class="bar thin ' + cls + '"><span style="width:' + Math.max(0, Math.min(100, p || 0)) + '%"></span></div>';
  }
  function stopCamera() {
    if (S.ci && S.ci.stream) { try { S.ci.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { } S.ci.stream = null; }
  }
  function startCamera(m) {
    var video = $('#ci-video', m), msg = $('#ci-msg', m);
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg.innerHTML = 'Perangkat/browser ini tidak mendukung kamera. Presensi lewat HP (Chrome/Safari terbaru).';
      return;
    }
    msg.textContent = 'Menyalakan kamera…'; msg.classList.remove('hidden');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: S.ci.facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }).then(function (stream) {
      if (!S.ci || !document.body.contains(video)) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      S.ci.stream = stream;
      video.srcObject = stream;
      video.classList.toggle('mirror', S.ci.facing === 'user');
      msg.classList.add('hidden');
      $('#ci-snap', m).disabled = false;
    }).catch(function (err) {
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      var none = err && (err.name === 'NotFoundError' || err.name === 'OverconstrainedError');
      var busy = err && (err.name === 'NotReadableError' || err.name === 'AbortError' || err.name === 'TrackStartError');
      msg.innerHTML = denied ? '<b>Akses kamera ditolak.</b><br>Izinkan kamera: klik ikon 🔒 di sebelah alamat web → Kamera → Izinkan, lalu tekan "Coba lagi".' +
          (isDesktop() ? '' : '<br><span class="xs">Di HP: Pengaturan → Aplikasi → Chrome (atau Safari) → Izin → Kamera → Izinkan.</span>')
        : none ? '<b>Kamera tidak ditemukan.</b><br>Gunakan HP atau laptop yang punya kamera untuk presensi.'
          : busy ? '<b>Kamera sedang dipakai aplikasi lain.</b><br>Tutup aplikasi lain yang memakai kamera (Zoom, WhatsApp, kamera), lalu tekan "Coba lagi".'
            : 'Kamera tidak bisa dibuka (' + esc(err && err.message || 'error') + ').';
      msg.classList.remove('hidden');
      $('#ci-retry', m).classList.remove('hidden');
    });
  }
  function snapPhoto(m) {
    var video = $('#ci-video', m);
    if (!video.videoWidth) return toast('Kamera belum siap.', 'error');
    var max = 960, w = video.videoWidth, h = video.videoHeight, s = Math.min(1, max / Math.max(w, h));
    var cv = document.createElement('canvas');
    cv.width = Math.round(w * s); cv.height = Math.round(h * s);
    var ctx = cv.getContext('2d');
    ctx.drawImage(video, 0, 0, cv.width, cv.height); // disimpan tidak dicerminkan agar tulisan terbaca normal
    var stamp = cap(S.user.name) + ' · ' + fmtDate(today(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + timeInTz(serverNow()) + ' ' + tzLabel();
    var fs = Math.max(14, Math.round(cv.width / 36));
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, cv.height - fs * 2, cv.width, fs * 2);
    ctx.fillStyle = '#fff'; ctx.font = '600 ' + fs + 'px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText(stamp, fs * 0.6, cv.height - fs);
    var url = cv.toDataURL('image/jpeg', 0.78);
    S.ci.photo = { mime: 'image/jpeg', data: url.split(',')[1], preview: url };
    stopCamera();
    var img = $('#ci-shot', m);
    img.src = url; img.classList.remove('hidden');
    video.classList.add('hidden');
    $('#ci-snap', m).classList.add('hidden'); $('#ci-flip', m).classList.add('hidden');
    $('#ci-retake', m).classList.remove('hidden');
    updateCiSubmit(m);
  }
  function renderTodoEditor(m) {
    var mine = myChannels();
    var box = $('#ci-todo', m);
    box.innerHTML = S.ci.todo.map(function (t, i) {
      return '<div class="todo-row"><span class="todo-num">' + (i + 1) + '</span><div class="col grow" style="gap:6px">' +
        '<input class="input" data-ti="' + i + '" value="' + esc(t.text) + '" placeholder="Misal: render 5 video data comparison" maxlength="200">' +
        (mine.length ? '<select class="input" data-tc="' + i + '"><option value="">Channel (opsional)</option>' + mine.map(function (c) { return '<option value="' + esc(c.key) + '"' + (t.channel === c.key ? ' selected' : '') + '>' + esc(chTitle(c)) + '</option>'; }).join('') + '</select>' : '') +
        '</div>' + (S.ci.todo.length > 1 ? '<button type="button" class="btn ghost icon sm" data-tr="' + i + '" aria-label="Hapus">' + icon('x') + '</button>' : '') + '</div>';
    }).join('');
    $$('[data-ti]', box).forEach(function (el) { el.oninput = function () { S.ci.todo[+el.dataset.ti].text = el.value; updateCiSubmit(m); }; });
    $$('[data-tc]', box).forEach(function (el) { el.onchange = function () { S.ci.todo[+el.dataset.tc].channel = el.value; }; });
    $$('[data-tr]', box).forEach(function (el) { el.onclick = function () { S.ci.todo.splice(+el.dataset.tr, 1); renderTodoEditor(m); updateCiSubmit(m); }; });
  }
  function ciTodoClean() { return S.ci.todo.map(function (t) { return { text: String(t.text || '').trim(), channel: t.channel || '' }; }).filter(function (t) { return t.text.length >= 2; }); }
  function updateCiSubmit(m) {
    var b = $('#ci-submit', m); if (!b) return;
    var okPhoto = !!S.ci.photo, okTodo = true;
    var g = geoCfgC(), ev = geoEval(S.ci.geo), geoBusy = g.active && S.ci.geoState === 'loading', okGeo = !g.active || (ev.ok && !geoBusy);
    b.disabled = !(okPhoto && okTodo && okGeo);
    $('#ci-hint', m).textContent = !okPhoto ? 'Ambil foto dulu.' : !okTodo ? 'Tulis minimal 1 to-do.' : geoBusy ? 'Menunggu lokasi…' : !okGeo ? (ev.state === 'out' ? 'Di luar area kantor.' : 'Lokasi belum didapat.') : 'Siap dikirim.';
  }
  function checkInFlow() {
    S.ci = { todo: [], photo: null, facing: S.ciFacing || 'user', stream: null, geo: null, geoState: 'idle', geoErr: 0 };
    var c = attCfg(), nm = nowMin(), work = isWorkFor(S.user.name, today(), c);
    var fo = work && hasFootage(S.user.name, today());
    var lateNow = work && nm > (fo ? c.footageMax : c.workStart + c.lateGrace);
    openModal({
      title: 'Presensi masuk', wide: true,
      body: (lateNow ? '<div class="notice warn small mb">' + (fo ? 'Sudah lewat batas cari footage ' + hm(c.footageMax) + ' ' + tzLabel() + '. Presensi sekarang akan tercatat' : 'Sudah lewat jam ' + hm(c.workStart) + ' ' + tzLabel() + '. Presensi sekarang akan tercatat') + ' <b>terlambat</b>.</div>'
        : fo && nm > c.workStart + c.lateGrace ? '<div class="notice small mb">' + icon('video').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + '<span>Izin cari footage aktif: presensi sebelum ' + hm(c.footageMax) + ' ' + tzLabel() + ' tidak dihitung terlambat.</span></div>' : '') +
        '<div class="ci-single"><div><div class="ci-cam"><video id="ci-video" autoplay playsinline muted></video><img id="ci-shot" class="hidden" alt="Foto presensi"><div class="ci-msg" id="ci-msg">Menyalakan kamera…</div></div>' +
        '<div class="row wrap mt-sm"><button type="button" class="btn" id="ci-snap" disabled>' + icon('eye') + 'Ambil foto</button>' +
        '<button type="button" class="btn ghost hidden" id="ci-retake">' + icon('refresh') + 'Ulangi foto</button>' +
        '<button type="button" class="btn ghost" id="ci-flip">' + icon('refresh') + 'Ganti kamera</button>' +
        '<button type="button" class="btn ghost hidden" id="ci-retry">Coba lagi</button></div>' +
        '<div id="ci-geo" class="ci-geo hidden"></div>' +
        '<div class="xs muted mt-sm">' + icon('lock').replace('<svg ', '<svg width="12" height="12" style="vertical-align:-1px" ') + ' Foto wajib diambil langsung dari kamera (tidak bisa dari galeri) sebagai bukti kedatangan. Hanya admin yang bisa melihat foto ini.</div></div>' +
        '</div>',
      foot: '<span class="xs muted grow" id="ci-hint">Ambil foto dulu.</span><button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="ci-submit" disabled>' + icon('check') + 'Kirim presensi</button>',
      onClose: function () { stopCamera(); S.ci = null; },
      mount: function (m) {
        startCamera(m);
        getCiGeo(m);
        $('#ci-snap', m).onclick = function () { snapPhoto(m); };
        $('#ci-retake', m).onclick = function () {
          S.ci.photo = null;
          $('#ci-shot', m).classList.add('hidden'); $('#ci-video', m).classList.remove('hidden');
          this.classList.add('hidden'); $('#ci-snap', m).classList.remove('hidden'); $('#ci-flip', m).classList.remove('hidden');
          $('#ci-snap', m).disabled = true;
          startCamera(m); updateCiSubmit(m);
        };
        $('#ci-flip', m).onclick = function () { S.ci.facing = S.ciFacing = S.ci.facing === 'user' ? 'environment' : 'user'; $('#ci-snap', m).disabled = true; startCamera(m); };
        $('#ci-retry', m).onclick = function () { this.classList.add('hidden'); startCamera(m); };
        $('#ci-submit', m).onclick = function () {
          var btn = this;
          if (!S.ci.photo) return toast('Ambil foto dulu.', 'error');
          if (!geoEval(S.ci.geo).ok) return toast('Presensi masuk hanya bisa di kantor.', 'error');
          btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Mengirim…';
          API.call('checkIn', { photo: { mime: S.ci.photo.mime, data: S.ci.photo.data }, geo: S.ci.geo || null }).then(function (r) {
            upsertAtt(r.record); syncClock(r.serverTime); closeModal(); render();
            if (r.already) return toast('Kamu sudah presensi masuk jam ' + t5(r.record.in) + '.');
            var askTodo = function () { if (!(r.record.todoCount || (r.record.todo || []).length)) setTimeout(todoModal, 300); };
            if (r.late) comicPopup({ lateMin: r.lateMin, inTime: r.record.in, fine: r.fine || attCfg().lateFine, permission: r.latePermission, onClose: askTodo,
              quote: r.footageMissed ? 'Izin cari footage hanya berlaku sampai jam ' + (r.footageMax || hm(attCfg().footageMax)) + '. Kalau ada kendala di luar kendali, ajukan izin terlambat.' : '' });
            else { askTodo(); toast(r.footage ? 'Presensi masuk ' + t5(r.record.in) + ' · Izin cari footage ✓ (tidak dihitung terlambat)' : r.workday ? 'Presensi masuk ' + t5(r.record.in) + ' · Tepat waktu 👍' : 'Presensi masuk ' + t5(r.record.in) + ' (hari libur)'); }
            if (r.geo && r.geo.status === 'OUT') setTimeout(function () { toast('Tercatat di luar area kantor (±' + fmtDist(r.geo.dist || 0) + ').', 'error'); }, 900);
          }).catch(function (e) { btn.disabled = false; btn.innerHTML = icon('check') + 'Kirim presensi'; handleErr(e); });
        };
      }
    });
  }

  /* ---------- To-do hari ini (ditulis sesudah presensi masuk) ---------- */
  function todoModal() {
    var rec = attOf(S.user.name, today());
    if (!rec || !rec.in) return toast('Presensi masuk dulu, baru tulis to-do hari ini.', 'error');
    if (rec.out) return toast('Kamu sudah presensi pulang. To-do hari ini tidak bisa diubah lagi.', 'error');
    var cur = (rec.todo || []).map(function (t) { return { text: t.text, channel: t.channel || '' }; });
    S.ci = { todo: cur.length ? cur : [{ text: '', channel: '' }, { text: '', channel: '' }] };
    openModal({
      title: '📝 To-do hari ini',
      body: '<div class="small text-2 mb">Tulis pekerjaan yang akan kamu kerjakan hari ini. Bisa ditambah atau diubah kapan saja sampai presensi pulang. Saat pulang, kamu mengisi progres setiap pekerjaan ini.</div>' +
        '<div id="ci-todo"></div><button type="button" class="btn ghost sm mt-sm" id="ci-add">' + icon('plus') + 'Tambah pekerjaan</button>',
      foot: '<button class="btn ghost" data-act="modal-close">Nanti</button><button class="btn" id="td-ok">' + icon('check') + 'Simpan to-do</button>',
      onClose: function () { S.ci = null; },
      mount: function (m) {
        renderTodoEditor(m);
        $('#ci-add', m).onclick = function () { S.ci.todo.push({ text: '', channel: '' }); renderTodoEditor(m); var l = $$('[data-ti]', m); if (l.length) l[l.length - 1].focus(); };
        $('#td-ok', m).onclick = function () {
          var b = this, todo = ciTodoClean();
          if (!todo.length) return toast('Tulis minimal 1 to-do.', 'error');
          b.disabled = true;
          API.call('saveTodo', { todo: todo }).then(function (r) {
            upsertAtt(r.record); closeModal(); toast('To-do tersimpan ✓ (' + todo.length + ' pekerjaan)'); render();
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }

  /* ---------- Presensi pulang: laporan akhir ---------- */
  function progressControl(kind, i, p) {
    var mode = p == null ? '' : p >= 100 ? 'done' : p >= 90 ? 'rev' : 'prog';
    return '<div class="prog-ctl"><div class="seg">' +
      '<button type="button" class="' + (mode === 'done' ? 'active' : '') + '" data-pk="' + kind + '" data-pi="' + i + '" data-pv="100">✓ Selesai 100%</button>' +
      '<button type="button" class="' + (mode === 'rev' ? 'active' : '') + '" data-pk="' + kind + '" data-pi="' + i + '" data-pv="90">↺ Revisi 90%</button>' +
      '<button type="button" class="' + (mode === 'prog' ? 'active' : '') + '" data-pk="' + kind + '" data-pi="' + i + '" data-pv="50">◔ On progress</button></div>' +
      (mode === 'prog' ? '<div class="row" style="gap:10px;margin-top:8px"><input type="range" min="10" max="80" step="10" value="' + p + '" data-pr="' + kind + '" data-pi="' + i + '" class="grow" aria-label="Persentase progres"><b class="num" style="width:44px;text-align:right">' + p + '%</b></div>' : '') +
      (p != null ? '<div style="margin-top:8px">' + progressBar(p) + '</div>' : '<div class="xs down" style="margin-top:6px">Pilih status progres.</div>') + '</div>';
  }
  function renderReportEditor(m) {
    var co = S.co, box = $('#co-tasks', m);
    // 1.16: tiap pekerjaan boleh diberi "jumlah selesai" + channel; jumlahnya otomatis menjadi Output untuk KPI
    function ochOf(t) { if (t.och !== undefined) return t.och; var has = co.outputs.some(function (o) { return o.channel === t.channel; }); return has ? t.channel : co.outputs.length === 1 ? co.outputs[0].channel : ''; }
    function qtyRow(t, i, kind) {
      if (!co.outputs.length) return '';
      var id = kind + ':' + i, cur = ochOf(t);
      return '<div class="row wrap mt-sm" style="gap:8px"><span class="small text-2">Jumlah selesai</span><input class="input" type="number" min="0" inputmode="numeric" style="width:92px" data-q="' + id + '" value="' + esc(t.qty == null ? '' : t.qty) + '" placeholder="—" aria-label="Jumlah selesai pekerjaan ini">' +
        (co.outputs.length > 1 ? '<select class="input" style="width:auto;max-width:230px" data-qc="' + id + '" aria-label="Masuk ke channel"><option value="">— pilih channel —</option>' + co.outputs.map(function (o) { var ch = channelByKey(o.channel); return '<option value="' + esc(o.channel) + '"' + (cur === o.channel ? ' selected' : '') + '>' + esc(ch ? chTitle(ch) : o.channel) + '</option>'; }).join('') + '</select>'
          : '<span class="xs muted">→ ' + esc(chTitle(channelByKey(co.outputs[0].channel)) || '') + '</span>') + '</div>';
    }
    function syncOut() {
      var all = co.tasks.concat(co.extra);
      co.outputs.forEach(function (o, i) {
        var mine = all.filter(function (t) { return t.qty !== '' && t.qty != null && ochOf(t) === o.channel; });
        if (mine.length) { o.qty = mine.reduce(function (s2, t) { return s2 + (Number(t.qty) || 0); }, 0); o.auto = true; }
        else if (o.auto) { o.qty = ''; o.auto = false; }
        var inp = $('[data-oi="' + i + '"]');
        if (inp && (mine.length || inp.value !== String(o.qty))) inp.value = o.qty;
      });
    }
    function taskOf(id) { var p = id.split(':'); return (p[0] === 'extra' ? co.extra : co.tasks)[+p[1]]; }
    function taskHtml(t, i, kind) {
      return '<div class="task-card">' + (kind === 'extra'
        ? '<div class="row" style="gap:8px"><input class="input grow" data-xt="' + i + '" value="' + esc(t.text) + '" placeholder="Pekerjaan tambahan"><button type="button" class="btn ghost icon sm" data-xr="' + i + '" aria-label="Hapus">' + icon('x') + '</button></div>'
        : '<div class="bold"><span translate="no">' + (i + 1) + '. ' + esc(t.text) + '</span>' + (t.channel && channelByKey(t.channel) ? ' <span class="xs muted">· ' + esc(chTitle(channelByKey(t.channel))) + '</span>' : '') + '</div>') +
        progressControl(kind, i, t.progress) + qtyRow(t, i, kind) +
        '<input class="input mt-sm" data-' + (kind === 'extra' ? 'xn' : 'tn') + '="' + i + '" value="' + esc(t.note) + '" placeholder="Catatan (opsional)' + (t.progress === 90 ? ', misal: bagian yang direvisi' : '') + '"></div>';
    }
    box.innerHTML = (co.tasks.length ? co.tasks.map(function (t, i) { return taskHtml(t, i, 'task'); }).join('') : '<div class="notice small mb">Tidak ada to-do pagi. Tambahkan pekerjaan yang kamu kerjakan hari ini.</div>') +
      co.extra.map(function (t, i) { return taskHtml(t, i, 'extra'); }).join('');
    var all = co.tasks.concat(co.extra).filter(function (t) { return t.progress != null; });
    $('#co-avg', m).textContent = all.length ? 'Rata-rata penyelesaian: ' + Math.round(all.reduce(function (s, t) { return s + t.progress; }, 0) / all.length) + '%' : '';
    $$('[data-pv]', box).forEach(function (b) { b.onclick = function () { var list = b.dataset.pk === 'extra' ? co.extra : co.tasks; list[+b.dataset.pi].progress = +b.dataset.pv; renderReportEditor(m); }; });
    $$('[data-pr]', box).forEach(function (r) { r.oninput = function () { var list = r.dataset.pr === 'extra' ? co.extra : co.tasks; list[+r.dataset.pi].progress = +r.value; r.nextElementSibling.textContent = r.value + '%'; var bar = r.parentNode.nextElementSibling.querySelector('span'); if (bar) bar.style.width = r.value + '%'; }; r.onchange = function () { renderReportEditor(m); }; });
    $$('[data-q]', box).forEach(function (el) { el.oninput = function () { var t = taskOf(el.dataset.q); if (!t) return; t.qty = el.value === '' ? '' : Math.max(0, Number(el.value) || 0); if (t.och === undefined) t.och = ochOf(t); syncOut(); if (S.coSave) S.coSave(); }; });
    $$('[data-qc]', box).forEach(function (el) { el.onchange = function () { var t = taskOf(el.dataset.qc); if (!t) return; t.och = el.value; syncOut(); if (S.coSave) S.coSave(); }; });
    syncOut();
    $$('[data-tn]', box).forEach(function (el) { el.oninput = function () { co.tasks[+el.dataset.tn].note = el.value; }; });
    $$('[data-xn]', box).forEach(function (el) { el.oninput = function () { co.extra[+el.dataset.xn].note = el.value; }; });
    $$('[data-xt]', box).forEach(function (el) { el.oninput = function () { co.extra[+el.dataset.xt].text = el.value; }; });
    $$('[data-xr]', box).forEach(function (el) { el.onclick = function () { co.extra.splice(+el.dataset.xr, 1); renderReportEditor(m); }; });
    if (S.coSave) S.coSave();
  }
  function checkOutFlow() {
    var c = attCfg(), t = today(), work = isWorkFor(S.user.name, t, c), nm = nowMin(), me = S.user.name;
    var rec = attOf(me, t);
    if (!rec) return toast('Kamu belum presensi masuk hari ini.', 'error');
    if (rec.out) return toast('Kamu sudah presensi pulang jam ' + t5(rec.out) + '.');
    var todo = rec.todo || [];
    var mine = myChannels().filter(function (ch) { return !isProgFor(ch, me); });
    S.co = {
      tasks: todo.map(function (x) { return { text: x.text, channel: x.channel || '', progress: null, note: '' }; }),
      extra: todo.length ? [] : [{ text: '', progress: null, note: '' }],
      outputs: mine.map(function (ch) { return { channel: ch.key, qty: '', links: '', gen: 0, genFor: 'HARI_INI', edit: 0, editPct: '' }; }), ot: false, projects: {}, taskUpd: {}
    };
    // 1.8: pulihkan draf presensi pulang (hari yang sama)
    var dr = draftGet('co'), restored = false;
    if (dr && dr.date === t && dr.co) {
      S.co.tasks.forEach(function (x, i) { var y = (dr.co.tasks || [])[i]; if (y && y.text === x.text) { x.progress = y.progress == null ? null : y.progress; x.note = y.note || ''; if (x.progress != null || x.note) restored = true; } });
      var ex = (dr.co.extra || []).filter(function (x) { return String(x.text || '').trim() || x.progress != null; });
      if (ex.length) { S.co.extra = ex.map(function (x) { return { text: x.text || '', progress: x.progress == null ? null : x.progress, note: x.note || '' }; }); restored = true; }
      S.co.outputs.forEach(function (o) { var y = (dr.co.outputs || []).filter(function (z) { return z.channel === o.channel; })[0]; if (y) { o.qty = y.qty === '' || y.qty == null ? '' : Math.max(0, Number(y.qty) || 0); o.links = y.links || ''; o.gen = Math.max(0, Number(y.gen) || 0); o.genFor = y.genFor === 'BESOK' ? 'BESOK' : 'HARI_INI'; o.edit = Math.max(0, Number(y.edit) || 0); o.editPct = y.editPct == null ? '' : y.editPct; if (o.qty || o.links || o.gen || o.edit) restored = true; } });
      Object.keys(dr.co.projects || {}).forEach(function (id) { if (activeProjectsOf(me).some(function (p) { return p.id === id; })) { S.co.projects[id] = dr.co.projects[id]; restored = true; } });
    }
    if (dr && dr.date === t && dr.co) Object.keys(dr.co.taskUpd || {}).forEach(function (id) { if (tasksOf(me).some(function (x) { return x.id === id; })) { S.co.taskUpd[id] = dr.co.taskUpd[id]; restored = true; } });
    function saveCoDraft() { if (S.co) draftSet('co', { date: t, co: { tasks: S.co.tasks, extra: S.co.extra, outputs: S.co.outputs, projects: S.co.projects, taskUpd: S.co.taskUpd } }); }
    S.coSave = saveCoDraft;
    var early = work && nm < c.workEnd, askOt = !work || nm > c.workEnd;
    var otOpts = leaders('MANAGER').map(function (e) { return [e.name, 'Manager ' + cap(e.name)]; })
      .concat(D().employees.filter(function (e) { return e.role === 'ADMIN' && !KPI.isLeader(e) && e.name !== me; }).map(function (e) { return [e.name, 'Admin ' + cap(e.name)]; }))
      .concat(leaders('BOSS').map(function (e) { return [e.name, 'Bos ' + cap(e.name)]; }))
      .concat([['Inisiatif sendiri', 'Inisiatif sendiri'], ['LAINNYA', 'Lainnya…']]);
    var outHtml = mine.length ? '<div class="row between mt mb"><h3>Output untuk KPI</h3>' + helpBtn('checkout') + '</div><div class="xs muted mb"><b>Wajib diisi untuk setiap channel</b>: jumlah yang selesai hari ini. Terisi otomatis dari "Jumlah selesai" di tiap pekerjaan di atas; boleh juga diisi langsung. Hanya angka di sini yang masuk KPI — angka yang ditulis di teks to-do tidak dihitung. Isi 0 jika memang tidak ada yang selesai.</div>' +
      mine.map(function (ch, i) {
        var already = channelActual(ch.key, t, t, me), mm = memberOf(ch, me), o = S.co.outputs[i];
        return '<div class="out-row"><div class="col grow" style="min-width:160px"><span class="bold ellipsis">' + esc(chTitle(ch)) + (mm && mm.label ? ' <span class="badge st-none">' + esc(mm.label) + '</span>' : '') + '</span><span class="xs muted">Target ' + fmtN(channelTargetToday(ch, me)) + (already ? ' · sudah dilaporkan ' + fmtN(already) : '') + (ch.minDuration ? ' · min. ' + ch.minDuration + ' menit/video' : '') + '</span></div>' +
          '<div class="stepper" style="width:140px"><button type="button" data-oq="' + i + '" data-d="-1" aria-label="Kurangi">−</button><input type="number" min="0" inputmode="numeric" data-oi="' + i + '" value="' + esc(o.qty) + '" placeholder="?" aria-label="Jumlah selesai"><button type="button" data-oq="' + i + '" data-d="1" aria-label="Tambah">+</button></div>' +
          '<input class="input" data-ol="' + i + '" value="' + esc(o.links) + '" placeholder="Link video (opsional, pisahkan dengan spasi)" style="flex:1 1 220px">' + (detailOn() ? outDetailHtml(o, i) : '') + '</div>';
      }).join('') : '';
    openModal({
      title: 'Presensi pulang & laporan akhir', wide: true,
      body: (restored ? '<div class="notice small mb">📝 Isian yang belum terkirim tadi dipulihkan.</div>' : '') +
        '<div class="notice small mb">Masuk ' + t5(rec.in) + ' · sekarang ' + hm(nm) + ' ' + tzLabel() + '. Isi progres setiap pekerjaan: <b>Selesai (100%)</b>, <b>Revisi (90%)</b>, atau <b>On progress (10–80%)</b>.</div>' +
        '<div class="row between wrap"><h3>Progres pekerjaan</h3><span class="small bold" id="co-avg"></span></div><div id="co-tasks" class="mt-sm"></div>' +
        '<button type="button" class="btn ghost sm mt-sm" id="co-add">' + icon('plus') + 'Tambah pekerjaan lain</button>' + checkoutProjectsHtml() + checkoutTasksHtml() + outHtml +
        (askOt ? '<h3 class="mt mb">Lembur</h3><div class="seg mb"><button class="active" data-ot="0" type="button">Tidak lembur</button><button data-ot="1" type="button">Ya, saya lembur</button></div>' +
          '<div id="ot-fields" class="hidden"><div class="field"><label>Lembur untuk apa?</label><textarea class="input" id="ot-reason" rows="2" placeholder="Misal: render 5 video, revisi thumbnail klien…"></textarea></div>' +
          '<div class="field"><label>Atas perintah siapa?</label><select class="input" id="ot-by">' + otOpts.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('') + '</select><input class="input mt-sm hidden" id="ot-by-other" placeholder="Tulis nama yang memerintahkan"></div></div>' : '') +
        (early ? '<h3 class="mt mb">Pulang lebih awal</h3><div class="field"><label>Alasan (belum jam ' + hm(c.workEnd) + ')</label><textarea class="input" id="early-note" rows="2" placeholder="Misal: ke dokter, urusan keluarga…"></textarea></div>' : ''),
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="co-submit">' + icon('logout') + 'Kirim laporan & presensi pulang</button>',
      onClose: function () { S.co = null; S.coSave = null; },
      mount: function (m) {
        renderReportEditor(m);
        bindProgressInputs(m, 'co', function (id, v) { S.co.projects[id] = v; });
        // simpan draf setiap ada perubahan (handler elemen jalan dulu, lalu event naik ke modal)
        m.addEventListener('input', function () { if (S.coSave) S.coSave(); });
        m.addEventListener('click', function () { if (S.coSave) S.coSave(); });
        $('#co-add', m).onclick = function () { S.co.extra.push({ text: '', progress: null, note: '' }); renderReportEditor(m); var l = $$('[data-xt]', m); if (l.length) l[l.length - 1].focus(); };
        $$('[data-oq]', m).forEach(function (b) { b.onclick = function () { var i = +b.dataset.oq, inp = $('[data-oi="' + i + '"]', m); var v = Math.max(0, (Number(inp.value) || 0) + Number(b.dataset.d)); inp.value = v; S.co.outputs[i].qty = v; }; });
        $$('[data-oi]', m).forEach(function (el) { el.oninput = function () { S.co.outputs[+el.dataset.oi].qty = el.value === '' ? '' : Math.max(0, Number(el.value) || 0); }; });
        $$('[data-ol]', m).forEach(function (el) { el.oninput = function () { S.co.outputs[+el.dataset.ol].links = el.value; }; });
        bindOutDetail(m);
        bindProgressInputs(m, 'ct', function (id, v) { S.co.taskUpd[id] = v; });
        $$('[data-ot]', m).forEach(function (b) {
          b.onclick = function () {
            S.co.ot = b.dataset.ot === '1';
            $$('[data-ot]', m).forEach(function (x) { x.classList.toggle('active', x === b); });
            $('#ot-fields', m).classList.toggle('hidden', !S.co.ot);
          };
        });
        if ($('#ot-by', m)) $('#ot-by', m).onchange = function () { $('#ot-by-other', m).classList.toggle('hidden', this.value !== 'LAINNYA'); };
        $('#co-submit', m).onclick = function () {
          var co = S.co, btn = this;
          var tasks = co.tasks.map(function (x) { return { text: x.text, channel: x.channel, progress: x.progress, note: x.note, extra: false }; })
            .concat(co.extra.filter(function (x) { return String(x.text || '').trim(); }).map(function (x) { return { text: String(x.text).trim(), channel: '', progress: x.progress, note: x.note, extra: true }; }));
          if (!tasks.length) return toast('Isi minimal 1 pekerjaan.', 'error');
          var miss = tasks.filter(function (x) { return x.progress == null; })[0];
          if (miss) return toast('Pilih progres untuk "' + miss.text + '".', 'error');
          var badOut = co.outputs.filter(function (o) { return o.edit > 0 && (o.editPct === '' || o.editPct == null || !(Number(o.editPct) >= 0 && Number(o.editPct) <= 100)); })[0];
          if (badOut) return toast('Isi progres editing (0–100%) untuk ' + chTitle(channelByKey(badOut.channel)) + '.', 'error');
          var needOut = co.outputs.filter(function (o) { return o.qty === '' || o.qty == null; })[0];
          if (needOut) {
            var inpN = $('[data-oi="' + co.outputs.indexOf(needOut) + '"]');
            if (inpN) { inpN.scrollIntoView({ block: 'center' }); inpN.focus(); }
            return toast('Isi "Output untuk KPI" untuk ' + chTitle(channelByKey(needOut.channel)) + ' (isi 0 kalau memang belum ada yang selesai).', 'error');
          }
          var payload = { tasks: tasks, outputs: co.outputs.filter(function (o) { return o.qty > 0 || o.gen > 0 || o.edit > 0; }).map(function (o) {
            return { channel: o.channel, qty: o.qty, links: o.links, gen: o.gen, genFor: o.genFor, edit: o.edit, editPct: o.edit > 0 ? Number(o.editPct) : '' };
          }) };
          payload.taskUpdates = Object.keys(co.taskUpd).map(function (id) {
            var tk = tasksAll().filter(function (x) { return x.id === id; })[0], v = co.taskUpd[id];
            if (!tk) return null;
            return tk.mode === 'COUNT' ? (v > 0 ? { id: id, qty: v } : null) : (v !== tk.progress ? { id: id, progress: v } : null);
          }).filter(Boolean);
          payload.projects = Object.keys(co.projects).map(function (id) {
            var pj = projectsAll().filter(function (x) { return x.id === id; })[0];
            return pj && pj.type === 'SHORTS' ? { id: id, doneQty: co.projects[id] } : { id: id, progress: co.projects[id] };
          });
          if (askOt && co.ot) {
            var reason = $('#ot-reason', m).value.trim(), by = $('#ot-by', m).value;
            if (by === 'LAINNYA') by = $('#ot-by-other', m).value.trim();
            if (reason.length < 3) return toast('Tulis lembur untuk apa.', 'error');
            if (!by) return toast('Isi atas perintah siapa.', 'error');
            payload.overtime = { reason: reason, by: by };
          }
          if (early) payload.earlyNote = $('#early-note', m).value;
          if (btn.disabled) return;
          btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Mengirim…';
          API.call('checkOut', payload).then(function (r) {
            draftClear('co'); S.coSave = null;
            upsertAtt(r.record); closeModal(); render();
            toast(r.already ? 'Kamu sudah presensi pulang jam ' + t5(r.record.out) + '.' :
              'Presensi pulang ' + t5(r.record.out) + ' · penyelesaian ' + r.completion + '%' + (r.outputsSaved ? ' · ' + r.outputsSaved + ' output tercatat' : '') + (r.overtimeMin ? ' · lembur ' + durTxt(r.overtimeMin) : '') + ' ✓');
            if (r.alert) setTimeout(function () { alertModal(r.alert); }, 500);
            loadData(true);
          }).catch(function (e) { btn.disabled = false; btn.innerHTML = icon('logout') + 'Kirim laporan & presensi pulang'; handleErr(e); });
        };
      }
    });
  }

  /* ---------- Detail presensi (to-do, laporan akhir, foto untuk admin) ---------- */
  function attDetailHtml(rec, s, loc) {
    var rep = rec.report || null;
    var todo = rec.todo || [];
    return '<div class="grid grid-4 mb">' + miniStat('Status', statusBadgeAtt(s), '') + miniStat('Masuk', t5(rec.in) || '—', '') + miniStat('Pulang', t5(rec.out) || '—', rec.otMin ? 'lembur ' + durTxt(rec.otMin) : '') +
      miniStat('Penyelesaian', rec.completion === '' || rec.completion == null ? '—' : rec.completion + '%', rep ? rep.tasks.length + ' pekerjaan' : 'belum lapor') + '</div>' +
      '<div class="grid grid-2"><div><h3 class="mb">To-do pagi</h3>' + (todo.length ? '<ol class="small" style="margin:0;padding-left:20px;line-height:1.8">' + todo.map(function (t) { return '<li>' + esc(t.text) + (t.channel && channelByKey(t.channel) ? ' <span class="muted">· ' + esc(chTitle(channelByKey(t.channel))) + '</span>' : '') + '</li>'; }).join('') + '</ol>' : '<div class="muted small">Tidak ada.</div>') +
      '<div id="ad-photo" class="mt"></div></div>' +
      '<div><h3 class="mb">Laporan akhir</h3>' + (rep ? rep.tasks.map(function (t) {
        return '<div class="task-card"><div class="row between" style="gap:8px"><span class="bold small"><span translate="no">' + esc(t.text) + '</span>' + (t.extra ? ' <span class="badge st-none">tambahan</span>' : '') + '</span><span class="badge ' + (t.progress >= 100 ? 'st-good' : t.progress >= 90 ? 'st-warning' : 'st-none') + '">' + esc(progressLabel(t.progress)) + '</span></div>' +
          '<div style="margin-top:6px">' + progressBar(t.progress) + '</div>' + (t.note ? '<div class="xs text-2 mt-sm">' + esc(t.note) + '</div>' : '') + '</div>';
      }).join('') + (rep.outputs && rep.outputs.length ? '<div class="small mt-sm"><b>Output:</b> ' + rep.outputs.map(function (o) { var ch = channelByKey(o.channel); return esc(ch ? chTitle(ch) : o.channel) + ' ' + fmtN(o.qty); }).join(' · ') + '</div>' : '')
        : '<div class="muted small">' + (rec.out ? 'Presensi pulang tanpa laporan (versi lama / koreksi admin).' : 'Belum presensi pulang.') + '</div>') +
      (rec.otMin ? '<div class="small mt-sm"><b>Lembur:</b> ' + esc(rec.otFor) + ' · perintah ' + esc(rec.otBy) + '</div>' : '') +
      (rec.early ? '<div class="small mt-sm"><b>Pulang awal:</b> ' + esc(rec.early) + '</div>' : '') +
      (rec.geo && rec.geo !== 'OFF' ? '<div class="small mt-sm row wrap" style="gap:6px"><b>Lokasi presensi masuk:</b> ' + geoBadge(rec) + (loc ? '<a href="https://www.google.com/maps?q=' + encodeURIComponent(loc) + '" target="_blank" rel="noopener">' + icon('ext').replace('<svg ', '<svg width="13" height="13" style="vertical-align:-2px" ') + ' Lihat peta</a>' : '') + '</div>' : '') + '</div></div>';
  }
  function attDetailModal(name, date) {
    var s = dayStatus(name, date);
    openModal({ title: esc(cap(name)) + ' · ' + esc(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })), wide: true, body: '<div id="ad-body"><div class="skeleton" style="height:180px"></div></div>' });
    var local = attOf(name, date);
    var p = local && local.todo ? Promise.resolve({ record: local, canSeePhoto: (isAdmin() || isViewer()) && local.hasPhoto }) : API.call('getAttendanceDetail', { name: name, date: date });
    p.then(function (r) {
      var body = $('#ad-body'); if (!body) return;
      body.innerHTML = attDetailHtml(r.record, s, r.location);
      var ph = $('#ad-photo');
      if (r.canSeePhoto) {
        ph.innerHTML = '<h3 class="mb">Foto kedatangan</h3><div class="skeleton" style="height:200px"></div>';
        API.call('getAttendancePhoto', { name: name, date: date }).then(function (x) {
          if ($('#ad-photo')) $('#ad-photo').innerHTML = '<h3 class="mb">Foto kedatangan <span class="xs muted">(hanya admin)</span></h3><img class="att-photo" src="data:' + esc(x.mime) + ';base64,' + x.data + '" alt="Foto presensi ' + esc(cap(name)) + '">';
        }).catch(function (e) { if ($('#ad-photo')) $('#ad-photo').innerHTML = '<div class="notice warn small">' + esc(e.message) + '</div>'; });
      } else if (r.record.hasPhoto) ph.innerHTML = '<div class="xs muted">' + icon('lock').replace('<svg ', '<svg width="12" height="12" style="vertical-align:-1px" ') + ' Foto kedatangan tersimpan · hanya admin yang bisa melihat.</div>';
    }).catch(function (e) { var body = $('#ad-body'); if (body) body.innerHTML = '<div class="notice warn">' + esc(e.message) + '</div>'; });
  }

  function monthOptions() {
    var t = today(), out = [], m = KPI.monthStart(t);
    for (var i = 0; i < 4; i++) { out.push(m.slice(0, 7)); m = KPI.monthStart(KPI.addDays(m, -1)); }
    return out;
  }
  function monthLabel(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1)).toLocaleDateString(I18N.locale(), { timeZone: 'UTC', month: 'long', year: 'numeric' }); }
  function recapFor(ym, names) {
    var from = ym + '-01', to = KPI.monthEnd(from);
    return KPI.attendanceRecap({ attendance: D().attendance || [], permissions: D().permissions || [], employees: D().employees, from: from, to: to, today: today(), config: cfg(), names: names });
  }
  function monthSelect(cur, act) {
    return '<select class="input" style="width:auto" data-change="' + act + '">' + monthOptions().map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + esc(monthLabel(m)) + '</option>'; }).join('') + '</select>';
  }
  function miniStat(label, value, sub, cls) {
    return '<div class="card stat"><div class="label">' + label + '</div><div class="value num ' + (cls || '') + '" style="font-size:24px">' + value + '</div><div class="delta muted">' + (sub || '&nbsp;') + '</div></div>';
  }

  function attendanceView() {
    if (!attEnabled()) return pageHead('Absensi') + '<div class="card"><div class="empty">' + icon('clock') + '<div>Fitur absensi aktif setelah backend 1.3.0 dipasang.</div></div></div>';
    var c = attCfg();
    var tabs = [];
    if (iMustAttend()) tabs.push(['me', 'Presensi saya']);
    if (iMustAttend() || isAdmin()) tabs.push(['perm', 'Izin']);
    if (isAdmin() || isViewer()) tabs.push(['team', 'Tim per hari']);
    if (isAdmin()) { var pend = pendingPerms().length; tabs.push(['approve', 'Persetujuan' + (pend ? ' <span class="count-badge">' + pend + '</span>' : '')]); }
    if (isAdmin() || isViewer()) tabs.push(['recap', 'Rekap bulanan']);
    if ((isAdmin() || isViewer()) && watchOn()) { var oa = openAlertsCount(); tabs.push(['watch', 'Pantauan kerja' + (oa ? ' <span class="count-badge">' + oa + '</span>' : '')]); }
    var ids = tabs.map(function (x) { return x[0]; });
    var tab = ids.indexOf(S.attTab) >= 0 ? S.attTab : ids[0];
    var body = tab === 'watch' ? watchView() : tab === 'perm' ? attPermView() : tab === 'team' ? attTeamView() : tab === 'approve' ? attApproveView() : tab === 'recap' ? attRecapView() : attMeView();
    return pageHead('Absensi', 'Jam kerja ' + hm(c.workStart) + '–' + hm(c.workEnd) + ' ' + tzLabel() + ' · terlambat = denda Rp ' + fmtN(c.lateFine) + ' · jam presensi memakai jam server.') +
      '<div class="tabs">' + tabs.map(function (x) { return '<button class="' + (tab === x[0] ? 'active' : '') + '" data-act="att-tab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + body;
  }

  /* ---- 1.13: rekap absensi per periode gajian ---- */
  function payDayFor(name) { var s = salaryOf(name); return s && s.active !== false && s.day >= 1 && s.day <= 31 ? s.day : 0; }
  function periodTxt(p) { return fmtDate(p.from, { day: 'numeric', month: 'short' }) + ' – ' + fmtDate(p.to, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function modeSeg(cur, act) {
    return '<div class="seg">' + [['month', 'Bulan kalender'], ['pay', 'Periode gajian']].map(function (x) { return '<button class="' + (cur === x[0] ? 'active' : '') + '" data-act="' + act + '" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  function payMonthSelect(cur, act) {
    var t = today(), list = [KPI.addDays(KPI.monthEnd(t), 1).slice(0, 7)].concat(monthOptions());
    return '<select class="input" style="width:auto" data-change="' + act + '">' + list.map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>Gajian ' + esc(monthLabel(m)) + '</option>'; }).join('') + '</select>';
  }
  function recapRange(name, from, to) {
    return KPI.attendanceRecap({ attendance: D().attendance || [], permissions: D().permissions || [], employees: D().employees, from: from, to: to, today: today(), config: cfg(), names: [name] }).map[name];
  }
  /** Rekap semua orang, masing-masing memakai periode gajiannya sendiri (gajian bulan ym). Tanpa tanggal gajian → bulan kalender. */
  function payRecap(ym) {
    return { list: attPeople().map(function (e) {
      var day = payDayFor(e.name), p = day ? KPI.payPeriod(day, ym) : { from: ym + '-01', to: KPI.monthEnd(ym + '-01'), pay: '' };
      var r = recapRange(e.name, p.from, p.to);
      r.period = p; r.payDay = day;
      return r;
    }) };
  }
  function attMeView() {
    var me = S.user.name, t = today(), c = attCfg();
    var payDay = Number(D().payDay) || 0, payMode = (S.attMode || (payBasis() ? 'pay' : 'month')) === 'pay' && payDay > 0;
    var ym = S.attMonth || (payMode ? KPI.payMonthOf(payDay, t) : t.slice(0, 7));
    var per = payMode ? KPI.payPeriod(payDay, ym) : { from: ym + '-01', to: KPI.monthEnd(ym + '-01') };
    var r = recapRange(me, per.from, per.to);
    var from = per.from, to = per.to;
    if (to > t) to = t;
    var rows = [];
    if (from <= to) KPI.eachDay(from, to, function (d) { rows.unshift(d); });
    var tr = rows.map(function (d) {
      var s = dayStatus(me, d), rec = attOf(me, d);
      if (s.code === 'LIBUR' || s.code === 'NA') return '';
      var notes = [];
      if (rec && rec.otMin) notes.push('Lembur ' + durTxt(rec.otMin) + ': ' + rec.otFor + ' (perintah ' + rec.otBy + ')');
      if (rec && rec.early) notes.push('Pulang awal: ' + rec.early);
      if (rec && rec.notes && rec.updatedBy && rec.updatedBy !== me) notes.push(rec.notes);
      return '<tr><td class="nowrap">' + esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</td><td><div class="row wrap" style="gap:4px">' + statusBadgeAtt(s) + forgotBadge(rec) + swapBadge(me, d) + geoBadge(rec) + '</div></td>' +
        '<td class="num">' + (rec ? t5(rec.in) : '—') + '</td><td class="num">' + (rec && rec.out ? t5(rec.out) : '—') + '</td>' +
        '<td class="num">' + (rec && rec.completion !== '' && rec.completion != null ? rec.completion + '%' : '—') + '</td><td class="small text-2">' + esc(notes.join(' · ')) + '</td>' +
        '<td class="right">' + (rec ? '<button class="btn ghost sm" data-act="att-detail" data-name="' + esc(me) + '" data-date="' + d + '">Detail</button>' : '') + '</td></tr>';
    }).join('');
    return presenceCard() +
      '<div class="row between wrap mb"><h2>' + (payMode ? 'Periode gajian ' + esc(periodTxt(per)) : 'Rekap ' + esc(monthLabel(ym))) + '</h2><div class="row wrap">' + (payDay ? modeSeg(payMode ? 'pay' : 'month', 'att-mode') : '') + (payMode ? payMonthSelect(ym, 'att-month') : monthSelect(ym, 'att-month')) + '</div></div>' +
      (payMode ? '<p class="xs muted mb">Dihitung dari tanggal gajian bulan lalu sampai sehari sebelum gajian ' + esc(fmtDate(per.pay, { day: 'numeric', month: 'long' })) + '. Denda di periode ini yang diperhitungkan pada gajian tersebut.</p>' : '') +
      (r ? '<div class="grid grid-4 mb">' +
        miniStat('Skor kehadiran', fmtPct(r.rate), 'dipakai di KPI') +
        miniStat('Tepat waktu', r.onTime, r.excusedLate ? '+' + r.excusedLate + ' terlambat (izin)' : 'hari') +
        (r.footage ? miniStat('Cari footage (izin)', r.footage, 'hari · tiba ≤ ' + hm(c.footageMax)) : '') +
        (r.forgot ? miniStat('Lupa absen', r.forgot + ' / ' + c.forgotLimit, r.forgotOver ? 'denda Rp ' + fmtN(r.forgotFines) : 'masih dalam batas', r.forgotOver ? 'down' : '') : '') +
        miniStat('Terlambat', r.late, r.late ? 'total ' + durTxt(r.lateMin) : 'hari', r.late ? 'down' : '') +
        miniStat('Denda', 'Rp ' + fmtN(r.fines), r.late + ' × Rp ' + fmtN(c.lateFine), r.fines ? 'down' : '') +
        miniStat('Tanpa keterangan', r.alpa, 'hari', r.alpa ? 'down' : '') +
        miniStat('Izin / sakit / cuti', r.izin + ' / ' + r.sakit + ' / ' + r.cuti, 'disetujui manager') +
        miniStat('Lembur', durTxt(r.overtimeMin), r.overtimeDays + ' hari') +
        miniStat('Pulang awal', r.early, r.noCheckout ? r.noCheckout + '× lupa presensi pulang' : 'hari') + '</div>' : '') +
      '<div class="card pad-0">' + (tr ? '<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Status</th><th class="num">Masuk</th><th class="num">Pulang</th><th class="num">Penyelesaian</th><th>Keterangan</th><th></th></tr></thead><tbody>' + tr + '</tbody></table></div>'
        : '<div class="empty">' + icon('calendar') + '<div>Belum ada data absensi bulan ini.</div></div>') + '</div>';
  }

  function attPermView() {
    var me = S.user.name, admin = isAdmin(), t = today();
    var f = S.pf || (S.pf = { type: 'TERLAMBAT', from: t, to: t, time: '', reason: '', name: '', attachment: null });
    var types = Object.keys(PERM);
    var multi = f.type === 'TIDAK_MASUK' || f.type === 'SAKIT' || f.type === 'CUTI' || f.type === 'DINAS_LUAR';
    var foot = f.type === 'CARI_FOOTAGE', fmax = hm(attCfg().footageMax);
    if (foot && !(admin && f.name) && f.from < t) f.from = f.to = t;
    var forOthers = admin ? '<div class="field"><label>Untuk</label><select class="input" data-pf="name"><option value="">Saya sendiri</option>' +
      attPeople().filter(function (e) { return e.name !== me; }).map(function (e) { return '<option value="' + esc(e.name) + '"' + (f.name === e.name ? ' selected' : '') + '>' + esc(cap(e.name)) + '</option>'; }).join('') +
      '</select><div class="hint">Izin yang diinput manager untuk orang lain langsung berstatus disetujui.</div></div>' : '';
    var form = '<div class="card"><h2 class="mb">Ajukan izin</h2><form data-form="perm">' + forOthers +
      '<div class="field"><label>Jenis izin</label><div class="chips">' + types.map(function (k) { return '<button type="button" class="chip ' + (f.type === k ? 'active' : '') + '" data-act="pf-type" data-v="' + k + '">' + esc(PERM[k].label) + '</button>'; }).join('') + '</div></div>' +
      '<div class="form-row"><div class="field"><label>' + (multi ? 'Dari tanggal' : 'Tanggal') + '</label><input class="input" type="date" data-pf="from" value="' + esc(f.from) + '"' + (foot && !(admin && f.name) ? ' min="' + t + '"' : '') + ' required></div>' +
      (multi ? '<div class="field"><label>Sampai tanggal</label><input class="input" type="date" data-pf="to" value="' + esc(f.to < f.from ? f.from : f.to) + '" min="' + esc(f.from) + '"></div>'
        : f.type === 'TERLAMBAT' ? '<div class="field"><label>Perkiraan jam tiba</label><input class="input" type="time" data-pf="time" value="' + esc(f.time) + '"></div>'
          : f.type === 'PULANG_AWAL' ? '<div class="field"><label>Rencana jam pulang</label><input class="input" type="time" data-pf="time" value="' + esc(f.time) + '"></div>'
            : foot ? '<div class="field"><label>Batas tiba di kantor</label><input class="input" value="' + fmax + ' ' + tzLabel() + '" disabled></div>' : '') + '</div>' +
      '<div class="field"><label>' + (foot ? 'Footage apa & untuk pekerjaan / channel apa' : 'Alasan / keterangan') + '</label><textarea class="input" data-pf="reason" rows="3" required placeholder="' + (foot ? 'Misal: footage suasana pasar pagi untuk video OLTI episode 12' : f.type === 'SAKIT' ? 'Misal: demam, sudah ke dokter' : f.type === 'TERLAMBAT' ? 'Misal: ban bocor, antar keluarga ke RS' : f.type === 'DINAS_LUAR' ? 'Misal: syuting di lokasi client, kerja dari rumah' : 'Tulis alasannya') + '">' + esc(f.reason) + '</textarea></div>' +
      (f.type === 'TIDAK_MASUK' ? '<div class="field"><label>Ganti hari <span class="muted">(opsional)</span></label>' +
        (f.swap || []).map(function (d, i) { return '<div class="row" style="margin-bottom:8px"><input class="input" type="date" data-swap="' + i + '" value="' + esc(d) + '" aria-label="Tanggal ganti hari"><button type="button" class="btn ghost sm icon" data-act="pf-swap-del" data-i="' + i + '" aria-label="Hapus tanggal">' + icon('x') + '</button></div>'; }).join('') +
        '<div><button type="button" class="btn ghost sm" data-act="pf-swap-add">' + icon('plus') + 'Tambah tanggal ganti hari</button></div>' +
        '<div class="hint">Isi kalau hari izin ini kamu ganti dengan masuk di hari libur (mis. Sabtu). Di tanggal itu berlaku seperti hari kerja biasa: wajib presensi & lapor, target dihitung, terlambat kena denda. Kamu diingatkan sehari sebelumnya.</div></div>' : '') +
      (f.type === 'SAKIT' ? '<div class="field"><label>Foto surat dokter / surat keterangan sakit <span class="muted">(opsional)</span></label>' +
        (f.attachment ? '<div class="attach-preview"><img src="' + f.attachment.preview + '" alt="Pratinjau surat dokter"><button type="button" class="btn ghost sm" data-act="pf-remove-file">' + icon('trash') + 'Hapus foto</button></div>'
          : '<label class="upload-box"><input type="file" id="pf-file" accept="image/*"><span>' + icon('download') + '<b>Pilih / foto surat dokter</b><span class="xs muted">JPG/PNG · otomatis dikecilkan</span></span></label>') + '</div>' : '') +
      '<div class="notice small mb">' + (foot ? 'Izin cari footage tidak perlu persetujuan, tetapi wajib ditulis sebelum presensi masuk. Tiba paling lambat ' + fmax + ' = tidak dihitung terlambat. Lewat jam itu tetap terlambat, kecuali kamu mengajukan izin terlambat dengan alasannya dan disetujui manager.'
        : f.type === 'TERLAMBAT' ? 'Kalau izin terlambat disetujui manager, denda hari itu dibatalkan.' : f.type === 'DINAS_LUAR' ? 'Dinas luar / WFH yang disetujui membebaskan presensi masuk dari cek lokasi kantor pada tanggal tersebut. Tetap wajib presensi (foto + to-do) dan laporan.' : multi ? 'Hari izin/sakit/cuti yang disetujui tidak dihitung bolos dan target output hari itu dihapus dari KPI.' : 'Izin pulang awal dicatat sebagai keterangan.') + '</div>' +
      '<button class="btn block" id="pf-submit">' + icon('check') + (foot ? 'Catat izin cari footage' : 'Kirim pengajuan') + '</button></form></div>';

    var mine = permsOf(me).slice().sort(function (a, b) { return (b.created || b.from).localeCompare(a.created || a.from); });
    var list = mine.length ? mine.map(function (p) { return permItem(p, false); }).join('') : '<div class="empty">' + icon('report') + '<div>Belum ada pengajuan izin.</div></div>';
    return '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)" id="perm-grid">' + form +
      '<div class="card"><h2 class="mb">Pengajuan saya</h2><div class="list">' + list + '</div></div></div>' +
      '<style>@media(max-width:900px){#perm-grid{grid-template-columns:minmax(0,1fr)!important}}</style>';
  }

  function permItem(p, forReview) {
    var me = S.user.name;
    var actions = '';
    if (p.hasAttachment) actions += '<button class="btn ghost sm" data-act="view-att" data-id="' + esc(p.id) + '">' + icon('eye') + 'Lihat surat</button>';
    if (forReview && p.status === 'PENDING') {
      actions += p.name === me ? '<span class="xs muted">Menunggu manager lain</span>'
        : '<button class="btn danger sm" data-act="review-perm" data-id="' + esc(p.id) + '" data-v="REJECTED">' + icon('x') + 'Tolak</button><button class="btn sm" data-act="review-perm" data-id="' + esc(p.id) + '" data-v="APPROVED">' + icon('check') + 'Setujui</button>';
    }
    var foot = p.type === 'CARI_FOOTAGE';
    var ownOpenFootage = foot && p.name === me && p.from >= today() && !(attOf(me, p.from) || {}).in;
    if (!forReview && p.name === me && (p.status === 'PENDING' || ownOpenFootage)) actions += '<button class="btn ghost sm" data-act="cancel-perm" data-id="' + esc(p.id) + '">' + icon('trash') + 'Batalkan</button>';
    var written = '';
    if (foot && p.created) { var cd = new Date(p.created); if (isFinite(cd)) written = 'Ditulis ' + fmtDate(dateInTz(cd), { day: 'numeric', month: 'short' }) + ' jam ' + timeInTz(cd).slice(0, 5); }
    var arr = foot ? attOf(p.name, p.from) : null;
    return '<div class="list-item" style="align-items:flex-start">' + (forReview ? personAvatar(p.name, 'sm') : '<div class="stat-icon">' + icon(p.type === 'SAKIT' ? 'alert' : p.type === 'TERLAMBAT' ? 'clock' : foot ? 'video' : 'calendar') + '</div>') +
      '<div class="col grow"><div class="row wrap" style="gap:6px">' + (forReview ? '<span class="bold">' + esc(cap(p.name)) + '</span>' : '') + '<span class="bold">' + esc((PERM[p.type] || { label: p.type }).label) + '</span>' + permBadge(p.status) + '</div>' +
      '<div class="small text-2">' + esc(dateRangeTxt(p)) + (p.time ? (foot ? ' · batas tiba ' : ' · jam ') + esc(p.time) : '') + '</div>' +
      (KPI.swapDates(p).length ? '<div class="small">' + icon('refresh').replace('<svg ', '<svg width="13" height="13" style="vertical-align:-2px" ') + ' <span>Ganti hari:</span> <b>' + KPI.swapDates(p).map(function (d) { return esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })); }).join(', ') + '</b></div>' : '') +
      (foot && (written || (arr && arr.in)) ? '<div class="xs muted">' + esc(written) + (arr && arr.in ? (written ? ' · ' : '') + 'tiba ' + esc(t5(arr.in)) : '') + '</div>' : '') +
      (p.reason ? '<div class="small" translate="no">' + esc(p.reason) + '</div>' : '') +
      (p.reviewedBy === 'OTOMATIS' ? '<div class="xs muted">Tercatat otomatis (tanpa persetujuan manager)</div>' : p.reviewedBy ? '<div class="xs muted">' + (p.status === 'APPROVED' ? 'Disetujui' : 'Ditolak') + ' oleh ' + esc(cap(p.reviewedBy)) + (p.reviewNote ? ': "' + esc(p.reviewNote) + '"' : '') + '</div>' : '') +
      (actions ? '<div class="row wrap mt-sm" style="gap:6px">' + actions + '</div>' : '') + '</div></div>';
  }

  function attTeamView() {
    var d = S.attDate || today(), c = attCfg();
    var ppl = attPeople().slice().sort(function (a, b) { return (KPI.isLeader(a) ? 1 : 0) - (KPI.isLeader(b) ? 1 : 0) || a.name.localeCompare(b.name); });
    var cnt = { TEPAT: 0, TERLAMBAT: 0, IZIN: 0, BELUM: 0, FOOTAGE: 0 };
    var rows = ppl.map(function (e) {
      var s = dayStatus(e.name, d), rec = attOf(e.name, d);
      if (s.code === 'TEPAT' || s.code === 'LIBUR_MASUK') cnt.TEPAT++;
      else if (s.code === 'FOOTAGE') cnt.FOOTAGE++;
      else if (s.code === 'TERLAMBAT' || s.code === 'TERLAMBAT_IZIN') cnt.TERLAMBAT++;
      else if (EXCUSE.indexOf(s.code) >= 0) cnt.IZIN++;
      else if (s.code === 'BELUM' || s.code === 'ALPA') cnt.BELUM++;
      var info = [];
      if (rec && rec.otMin) info.push('Lembur ' + durTxt(rec.otMin) + ' · ' + rec.otFor + ' · perintah ' + rec.otBy);
      if (rec && rec.early) info.push('Pulang awal: ' + rec.early);
      if (rec && rec.notes && rec.updatedBy !== e.name) info.push(rec.notes);
      var fp = footageFor(e.name, d);
      if (fp && fp.status === 'APPROVED') info.unshift('Cari footage' + (fp.reason ? ': ' + fp.reason : '') + (!rec && d === today() ? ' (belum tiba, batas ' + hm(c.footageMax) + ')' : ''));
      return '<tr><td><div class="row">' + personAvatar(e.name, 'sm') + '<div class="col"><span class="bold">' + esc(cap(e.name)) + '</span>' + (KPI.isLeader(e) ? posBadge(e) : '') + '</div></div></td>' +
        '<td><div class="row wrap" style="gap:4px">' + statusBadgeAtt(s) + forgotBadge(rec) + swapBadge(e.name, d) + geoBadge(rec) + '</div></td><td class="num">' + (rec ? t5(rec.in) : '—') + '</td><td class="num">' + (rec && rec.out ? t5(rec.out) : '—') + '</td>' +
        '<td class="num">' + (rec && rec.todoCount ? rec.todoCount : '—') + '</td><td class="num">' + (rec && rec.completion !== '' && rec.completion != null ? rec.completion + '%' : '—') + '</td>' +
        '<td class="small text-2">' + esc(info.join(' · ')) + '</td><td class="right nowrap">' +
        (rec ? '<button class="btn ghost sm" data-act="att-detail" data-name="' + esc(e.name) + '" data-date="' + d + '">' + ((isAdmin() || isViewer()) && rec.hasPhoto ? icon('eye') + 'Foto & laporan' : 'Detail') + '</button> ' : '') +
        (isAdmin() ? '<button class="btn ghost sm" data-act="edit-att" data-name="' + esc(e.name) + '">' + icon('edit') + 'Koreksi</button>' : '') + '</td></tr>';
    }).join('');
    return '<div class="row between wrap mb"><div class="row wrap"><input class="input" style="width:auto" type="date" data-change="att-date" value="' + esc(d) + '" max="' + today() + '">' +
      (KPI.isWorkday(d, c) ? '' : '<span class="badge st-none">Hari libur' + (holidayName(d) ? ': <span translate="no">' + esc(holidayName(d)) + '</span>' : '') + '</span>') + '</div>' +
      (isAdmin() ? '<button class="btn ghost" data-act="edit-att" data-name="">' + icon('plus') + 'Input presensi manual</button>' : '') + '</div>' +
      '<div class="grid grid-4 mb">' + miniStat('Tepat waktu', cnt.TEPAT, cnt.FOOTAGE ? '+' + cnt.FOOTAGE + ' cari footage (izin)' : 'orang') + miniStat('Terlambat', cnt.TERLAMBAT, 'orang', cnt.TERLAMBAT ? 'down' : '') +
      miniStat('Izin / sakit / cuti', cnt.IZIN, 'orang') + miniStat(d === today() ? 'Belum presensi' : 'Tanpa keterangan', cnt.BELUM, 'orang', cnt.BELUM ? 'down' : '') + '</div>' +
      '<div class="card pad-0"><div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Status</th><th class="num">Masuk</th><th class="num">Pulang</th><th class="num">To-do</th><th class="num">Selesai</th><th>Keterangan</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  function forgotBadge(rec) { return rec && rec.forgot ? '<span class="badge st-warning">' + icon('edit') + 'Lupa absen</span>' : ''; }
  /** Rincian per hari satu orang pada satu rentang, dengan tombol Koreksi per hari (untuk admin). */
  function attDaysModal(name, from, to) {
    var t = today(), days = [];
    if (to > t) to = t;
    if (from <= to) KPI.eachDay(from, to, function (d) { days.unshift(d); });
    var rows = days.map(function (d) {
      var s = dayStatus(name, d), rec = attOf(name, d);
      if (s.code === 'LIBUR' || s.code === 'NA') return '';
      return '<tr><td class="nowrap">' + esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</td><td><div class="row wrap" style="gap:4px">' + statusBadgeAtt(s) + forgotBadge(rec) + swapBadge(name, d) + '</div></td>' +
        '<td class="num">' + (rec && rec.in ? t5(rec.in) : '—') + '</td><td class="num">' + (rec && rec.out ? t5(rec.out) : '—') + '</td>' +
        '<td class="right">' + (isAdmin() ? '<button class="btn ghost sm" data-act="edit-att" data-name="' + esc(name) + '" data-date="' + d + '">' + icon('edit') + (rec && rec.in ? 'Koreksi' : 'Isi presensi') + '</button>' : '') + '</td></tr>';
    }).join('');
    var r = recapRange(name, from, to), c = attCfg();
    openModal({
      title: 'Presensi ' + esc(cap(name)) + ' <span class="small muted">' + esc(periodTxt({ from: from, to: to })) + '</span>', wide: true,
      body: '<div class="notice small mb">Lupa absen di rentang ini: <b>' + r.forgot + ' dari ' + c.forgotLimit + '</b> yang diperbolehkan' + (r.forgotOver ? ' · <b class="down">' + r.forgotOver + '× melewati batas = denda Rp ' + fmtN(r.forgotFines) + '</b>' : '') + '. ' +
        (isAdmin() ? 'Tekan <b>Isi presensi</b> pada hari yang tercatat tanpa keterangan bila karyawan sebenarnya hadir.' : '') + '</div>' +
        (rows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Status</th><th class="num">Masuk</th><th class="num">Pulang</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">Belum ada hari kerja di rentang ini.</div>')
    });
  }
  function attEditModal(name, date) {
    var d = date || S.attDate || today(), rec = name ? attOf(name, d) : null;
    openModal({
      title: name ? 'Koreksi presensi ' + esc(cap(name)) : 'Input presensi manual',
      body: '<form id="att-form"><div class="form-row"><div class="field"><label>Nama</label><select class="input" name="name"' + (name ? ' disabled' : '') + '>' +
        attPeople().map(function (e) { return '<option value="' + esc(e.name) + '"' + (e.name === name ? ' selected' : '') + '>' + esc(cap(e.name)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Tanggal</label><input class="input" type="date" name="date" value="' + esc(d) + '" max="' + today() + '"></div></div>' +
        '<div class="form-row"><div class="field"><label>Jam masuk</label><input class="input" type="time" name="in" value="' + esc(rec ? t5(rec.in) : '') + '" required></div>' +
        '<div class="field"><label>Jam pulang</label><input class="input" type="time" name="out" value="' + esc(rec ? t5(rec.out) : '') + '"></div></div>' +
        '<div class="form-row"><div class="field"><label>Lembur untuk apa <span class="muted">(opsional)</span></label><input class="input" name="otFor" value="' + esc(rec ? rec.otFor : '') + '"></div>' +
        '<div class="field"><label>Atas perintah</label><input class="input" name="otBy" value="' + esc(rec ? rec.otBy : '') + '"></div></div>' +
        '<div class="field"><label class="row" style="gap:8px"><input type="checkbox" name="forgot" style="width:18px;height:18px"' + ((rec ? rec.forgot : true) ? ' checked' : '') + '><span>Karyawan lupa absen <span class="muted">(hadir, tetapi tidak presensi sendiri)</span></span></label>' +
        '<div class="hint">Dihitung ke batas ' + attCfg().forgotLimit + '× per periode rekap. Sesudah itu tiap lupa absen kena denda Rp ' + fmtN(attCfg().forgotFine) + '. Jangan dicentang kalau ini hanya koreksi jam karena kesalahan sistem.</div></div>' +
        '<div class="field"><label>Catatan koreksi</label><input class="input" name="notes" value="' + esc(rec && rec.notes ? rec.notes : '') + '" placeholder="Misal: lupa presensi, sudah dikonfirmasi"></div></form>',
      foot: (rec ? '<button class="btn danger" data-act="del-att" data-name="' + esc(name) + '">' + icon('trash') + 'Hapus</button><span class="grow"></span>' : '') +
        '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" data-act="save-att" data-name="' + esc(name || '') + '">Simpan</button>'
    });
  }

  function attApproveView() {
    var all = (D().permissions || []).slice();
    var pend = all.filter(function (p) { return p.status === 'PENDING'; }).sort(function (a, b) { return a.from.localeCompare(b.from); });
    var done = all.filter(function (p) { return p.status !== 'PENDING'; }).sort(function (a, b) { return (b.reviewedAt || '').localeCompare(a.reviewedAt || ''); }).slice(0, 25);
    return '<div class="grid grid-2"><div class="card"><div class="card-head"><h2>Menunggu persetujuan</h2><span class="sub">' + pend.length + ' pengajuan</span></div><div class="list">' +
      (pend.length ? pend.map(function (p) { return permItem(p, true); }).join('') : '<div class="empty">' + icon('check') + '<div>Tidak ada pengajuan yang menunggu.</div></div>') + '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Riwayat</h2><span class="sub">25 terakhir</span></div><div class="list">' +
      (done.length ? done.map(function (p) { return permItem(p, true); }).join('') : '<div class="empty">Belum ada.</div>') + '</div></div></div>';
  }

  function attRecapView() {
    var ym = S.recapMonth || today().slice(0, 7), c = attCfg();
    var payMode = (S.recapMode || (payBasis() ? 'pay' : 'month')) === 'pay' && !!(D().admin && D().admin.payroll);
    var rec = payMode ? payRecap(ym) : recapFor(ym);
    var pos = {};
    D().employees.forEach(function (e) { pos[e.name] = e; });
    var list = rec.list.slice().sort(function (a, b) { return b.late - a.late || b.alpa - a.alpa || a.name.localeCompare(b.name); });
    var totFine = 0, totLate = 0, totOt = 0;
    var rows = list.map(function (r) {
      totFine += r.fines; totLate += r.late; totOt += r.overtimeMin;
      var warn = r.late >= 3 || r.alpa >= 2;
      return '<tr' + (warn ? ' style="background:var(--critical-soft)"' : '') + '><td><div class="row">' + personAvatar(r.name, 'sm') + '<div class="col"><span class="bold">' + esc(cap(r.name)) + '</span>' +
        (payMode ? '<span class="xs muted nowrap">' + (r.payDay ? esc(periodTxt(r.period)) + ' · gajian tgl ' + r.payDay : 'tanggal gajian belum diisi · bulan kalender') + '</span>' : '') +
        (KPI.isLeader(pos[r.name]) ? posBadge(pos[r.name]) : '') + (warn ? '<span class="badge st-critical">' + icon('alert') + 'Perlu evaluasi</span>' : '') + '</div></div></td>' +
        '<td class="num bold">' + fmtPct(r.rate) + '</td><td class="num">' + r.present + '</td><td class="num">' + r.onTime + '</td>' +
        '<td class="num' + (r.late ? ' down bold' : '') + '">' + r.late + (r.late ? '<div class="xs muted">' + durTxt(r.lateMin) + '</div>' : '') + '</td>' +
        '<td class="num">' + (r.footage || 0) + '</td>' +
        '<td class="num' + (r.forgotOver ? ' down bold' : '') + '">' + (r.forgot || 0) + '<span class="xs muted"> / ' + c.forgotLimit + '</span>' + (r.forgotOver ? '<div class="xs">denda Rp ' + fmtN(r.forgotFines) + '</div>' : '') + '</td>' +
        '<td class="num">' + r.izin + ' / ' + r.sakit + ' / ' + r.cuti + '</td><td class="num' + (r.alpa ? ' down bold' : '') + '">' + r.alpa + '</td>' +
        '<td class="num">' + (r.overtimeMin ? durTxt(r.overtimeMin) : '—') + '</td><td class="num">' + r.early + '</td><td class="num">' + fmtPct(r.completion) + '</td>' +
        '<td class="num bold' + (r.fines ? ' down' : '') + '">Rp ' + fmtN(r.fines) + '</td>' +
        '<td class="right"><button class="btn ghost sm" data-act="att-days" data-name="' + esc(r.name) + '" data-from="' + (r.period ? r.period.from : ym + '-01') + '" data-to="' + (r.period ? r.period.to : KPI.monthEnd(ym + '-01')) + '">' + icon(isAdmin() ? 'edit' : 'eye') + (isAdmin() ? 'Rincian & koreksi' : 'Rincian') + '</button></td></tr>';
    }).join('');
    return '<div class="row between wrap mb"><div class="small muted grow">' + (payMode ? 'Tiap orang dihitung pada periode gajiannya sendiri: dari tanggal gajian bulan lalu sampai sehari sebelum gajian. Juga tersimpan otomatis di sheet <b>REKAP ABSENSI GAJIAN</b>.' : 'Bahan evaluasi bulanan. Juga tersimpan otomatis di sheet <b>REKAP ABSENSI</b>.') + '</div>' +
      '<div class="row wrap">' + (D().admin && D().admin.payroll ? modeSeg(payMode ? 'pay' : 'month', 'recap-mode') : '') + (payMode ? payMonthSelect(ym, 'recap-month') : monthSelect(ym, 'recap-month')) + '</div></div>' +
      '<div class="grid grid-4 mb">' + miniStat('Total denda', 'Rp ' + fmtN(totFine), totLate + ' kali terlambat', totFine ? 'down' : '') +
      miniStat('Rata-rata kehadiran', fmtPct(list.filter(function (r) { return r.rate != null; }).reduce(function (s, r, i, a) { return s + r.rate / a.length; }, 0) || null), list.length + ' orang') +
      miniStat('Total lembur', durTxt(totOt), payMode ? 'periode gajian ini' : 'bulan ini') + miniStat('Perlu evaluasi', list.filter(function (r) { return r.late >= 3 || r.alpa >= 2; }).length, '≥3× terlambat / ≥2× alpa') + '</div>' +
      '<div class="card pad-0"><div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th class="num">Skor</th><th class="num">Hadir</th><th class="num">Tepat</th><th class="num">Terlambat</th><th class="num" title="Hari datang siang dengan izin cari footage (tidak dihitung terlambat)">Cari footage</th><th class="num" title="Presensi yang diinput manager karena karyawan lupa absen. Lewat batas = denda.">Lupa absen</th><th class="num">Izin/Sakit/Cuti</th><th class="num">Alpa</th><th class="num">Lembur</th><th class="num">Pulang awal</th><th class="num" title="Rata-rata progres pekerjaan di laporan akhir">Tugas selesai</th><th class="num">Denda</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<p class="xs muted mt-sm">Lupa absen = presensi yang diinput manager karena karyawan hadir tetapi tidak presensi. ' + c.forgotLimit + '× per periode tanpa denda; sesudah itu Rp ' + fmtN(c.forgotFine) + ' per kejadian (sudah termasuk di kolom Denda).</p>' +
      '<p class="xs muted mt-sm">Terlambat = presensi masuk lewat jam ' + hm(c.workStart) + (c.lateGrace ? ' + toleransi ' + c.lateGrace + ' menit' : '') + '. Denda Rp ' + fmtN(c.lateFine) + ' per keterlambatan (batal bila izin terlambat disetujui). Alpa = hari kerja tanpa presensi & tanpa izin yang disetujui.</p>' +
      '<p class="xs muted">Cari footage = sudah menulis izin cari footage sebelum presensi masuk dan tiba paling lambat ' + hm(c.footageMax) + ' (tidak dihitung terlambat, tanpa denda).</p>';
  }

  function attTodayCard() {
    if (!attEnabled()) return '';
    var t = today(), c = attCfg(), cnt = { ok: 0, late: 0, izin: 0, belum: 0, footage: 0 }, belum = [], late = [], onFootage = [];
    attPeople().forEach(function (e) {
      var s = dayStatus(e.name, t);
      if (s.code === 'TEPAT' || s.code === 'LIBUR_MASUK' || s.code === 'FOOTAGE') { cnt.ok++; if (s.code === 'FOOTAGE') cnt.footage++; }
      else if (s.code === 'TERLAMBAT' || s.code === 'TERLAMBAT_IZIN') { cnt.late++; late.push(e.name); }
      else if (EXCUSE.indexOf(s.code) >= 0) cnt.izin++;
      else if (s.code === 'BELUM') { cnt.belum++; belum.push(e.name); if (hasFootage(e.name, t)) onFootage.push(e.name); }
    });
    var pend = pendingPerms().length;
    var chip = function (n) { return '<span class="chip" style="cursor:default">' + esc(cap(n)) + '</span>'; };
    return '<div class="card mt"><div class="card-head"><h2 class="row">' + icon('clock') + 'Kehadiran hari ini</h2><a class="small" href="#/attendance" data-act="att-tab" data-v="team">Detail</a></div>' +
      (!KPI.isWorkday(t, c) ? '<div class="empty">Hari ini bukan hari kerja.</div>' :
        '<div class="grid grid-4">' + miniStat('Tepat waktu', cnt.ok, cnt.footage ? 'termasuk ' + cnt.footage + ' cari footage' : 'orang') + miniStat('Terlambat', cnt.late, late.map(cap).join(', ') || 'orang', cnt.late ? 'down' : '') +
        miniStat('Izin / sakit', cnt.izin, 'orang') + miniStat('Belum presensi', cnt.belum, 'orang', cnt.belum ? 'down' : '') + '</div>' +
        (belum.length ? '<div class="mt-sm small text-2 mb">Belum presensi:</div><div class="chips">' + belum.map(function (n) { return onFootage.indexOf(n) >= 0 ? '<span class="chip" style="cursor:default">' + esc(cap(n)) + ' <span class="badge st-footage">cari footage</span></span>' : chip(n); }).join('') + '</div>' : '')) +
      (pend && isAdmin() ? '<a class="remind-banner mt" href="#/attendance" data-act="att-tab" data-v="approve" style="margin-bottom:0">' + icon('bell') + '<div class="grow"><b>' + pend + ' pengajuan izin</b> menunggu persetujuanmu</div><span class="btn sm">Tinjau</span></a>' : '') + '</div>';
  }

  /** Kecilkan foto (maks 1600px, JPEG) sebelum diunggah. */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('Tidak ada file.'));
      if (!/^image\//.test(file.type || 'image/')) return reject(new Error('File harus berupa gambar (JPG/PNG).'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s));
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        var dataUrl = cv.toDataURL('image/jpeg', 0.82);
        resolve({ mime: 'image/jpeg', data: dataUrl.split(',')[1], preview: dataUrl, name: file.name });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        if (file.size > 5 * 1024 * 1024) return reject(new Error('Gambar tidak bisa dibaca atau terlalu besar (maks 5 MB). Coba foto ulang dalam format JPG.'));
        var fr = new FileReader();
        fr.onload = function () { resolve({ mime: file.type || 'image/jpeg', data: String(fr.result).split(',')[1], preview: fr.result, name: file.name }); };
        fr.onerror = function () { reject(new Error('Gagal membaca file.')); };
        fr.readAsDataURL(file);
      };
      img.src = url;
    });
  }

  /* =========================================================
     ADMIN
     ========================================================= */
  /* ---------- Gaji & biaya rutin (hanya admin) ---------- */
  function payrollAll() {
    var a = D().admin;
    if (a && a.payroll) return a.payroll;
    // cadangan untuk backend lama: hanya dari kolom SALARY
    var out = {}, order = [];
    D().channels.forEach(function (c) {
      c.employees.forEach(function (n) {
        if (!out[n]) { out[n] = { salaries: [], dates: [] }; order.push(n); }
        if (c.salary && out[n].salaries.indexOf(c.salary) < 0) out[n].salaries.push(c.salary);
        if (c.salaryDate && out[n].dates.indexOf(c.salaryDate) < 0) out[n].dates.push(c.salaryDate);
      });
    });
    return order.filter(function (n) { return out[n].salaries.length; }).map(function (n) {
      var m = String(out[n].dates[0] || '').match(/(\d{1,2})/);
      return { source: 'CHANNEL', name: n, category: 'GAJI', amount: parseMoney(out[n].salaries[0]), label: out[n].salaries.join(' / '), day: m ? +m[1] : 0, schedule: out[n].dates.join(' / '), active: true };
    });
  }
  function payrollActive() { return payrollAll().filter(function (x) { return x.active !== false && x.amount && x.day; }); }
  function dueInMonth(day, anyDate) { return anyDate.slice(0, 8) + String(Math.min(day, +KPI.monthEnd(anyDate).slice(8))).padStart(2, '0'); }
  function nextDue(day, t) {
    var d = dueInMonth(day, t);
    if (d < t) d = dueInMonth(day, KPI.addDays(KPI.monthEnd(t), 1));
    return d;
  }
  function payrollBatches(limit) {
    var t = today(), map = {};
    payrollActive().forEach(function (x) { var d = nextDue(x.day, t); (map[d] = map[d] || []).push(x); });
    return Object.keys(map).sort().slice(0, limit || 4).map(function (d) {
      var items = map[d].slice().sort(function (a, b) { return (a.category === 'BIAYA') - (b.category === 'BIAYA') || b.amount - a.amount; });
      return { date: d, items: items, daysLeft: daysBetween(t, d), total: items.reduce(function (s, x) { return s + x.amount; }, 0) };
    });
  }
  function reminderDays() {
    var raw = D().admin && D().admin.configRaw;
    var n = parseInt(raw && raw.REMINDER_DAYS_BEFORE, 10);
    return n >= 0 ? n : 5;
  }
  function activeReminder() {
    if (!isAdmin() || !S.data) return null;
    var b = payrollBatches(1)[0];
    return b && b.daysLeft <= reminderDays() ? b : null;
  }
  function reminderBanner() {
    var b = activeReminder();
    if (!b) return '';
    return '<a class="remind-banner" href="#/admin" data-act="admin-tab" data-v="payroll">' + icon('bell') +
      '<div class="grow"><div><b>Gajian ' + esc(fmtDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })) + '</b> · ' + (b.daysLeft === 0 ? 'hari ini' : b.daysLeft + ' hari lagi') + '</div>' +
      '<div class="xs">' + b.items.length + ' item · total <b>Rp ' + fmtN(b.total) + '</b></div></div><span class="btn sm">Lihat rincian</span></a>';
  }
  function notifSupported() { return 'Notification' in window; }
  function showDeviceNotification(title, body, tag, url) {
    title = I18N.tr(title); body = I18N.tr(body);
    var opts = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: tag, data: { url: url || './index.html#/admin' } };
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.showNotification(title, opts); else new Notification(title, opts); })
          .catch(function () { try { new Notification(title, opts); } catch (e) { } });
      } else new Notification(title, opts);
    } catch (e) { }
  }
  /** Notifikasi perangkat (admin) saat aplikasi dibuka pada masa H-N. */
  function maybeNotifyPayroll() {
    var b = activeReminder();
    if (!b || !notifSupported() || Notification.permission !== 'granted') return;
    var key = 'notified_' + b.date + '_' + today();
    if (Store.get(key)) return;
    Store.set(key, '1');
    showDeviceNotification('🔔 Gajian ' + fmtDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' }) + (b.daysLeft === 0 ? ' (hari ini)' : ' (H-' + b.daysLeft + ')'),
      b.items.length + ' item · total Rp ' + fmtN(b.total), 'payroll-' + b.date);
  }

  /* =========================================================
     ADMIN (1.5) — semua data bisa diubah langsung oleh ADMIN.
     Pimpinan (VIEWER) melihat semuanya dalam mode lihat-saja.
     ========================================================= */
  function ed(html) { return isAdmin() ? html : ''; }
  var ACTION_LABEL = {
    saveEmployee: 'Ubah / tambah karyawan', renameEmployee: 'Ganti nama karyawan', archiveEmployee: 'Arsipkan karyawan', restoreEmployee: 'Pulihkan karyawan',
    deleteEmployee: 'Hapus karyawan permanen', autoArchive: 'Arsip otomatis (hari terakhir)', updateChannel: 'Ubah channel', addChannel: 'Tambah channel',
    deleteChannel: 'Hapus channel', transferChannels: 'Alihkan channel', cancelSchedule: 'Batalkan jadwal', applySchedule: 'Jadwal dijalankan',
    savePayrollItem: 'Ubah gaji / biaya', deletePayrollItem: 'Hapus gaji / biaya', saveConfig: 'Ubah pengaturan', setAttendance: 'Koreksi absensi',
    reviewPermission: 'Proses izin', closeAlert: 'Tutup pantauan kerja', purgeTrialData: 'Hapus data uji coba', backupNow: 'Backup sekarang', saveTask: 'Tambah / ubah tugas khusus', deleteTask: 'Hapus tugas khusus'
  };
  function salaryOf(name) {
    return payrollAll().filter(function (x) { return x.category === 'GAJI' && up(x.name) === up(name); })[0] || null;
  }
  function up(s) { return String(s || '').trim().toUpperCase(); }
  function activeEmployees() { return ((D().admin && D().admin.employees) || D().employees).filter(function (e) { return e.active; }); }
  function empSelect(name, value, opts) {
    opts = opts || {};
    return '<select class="input" name="' + name + '"' + (opts.id ? ' id="' + opts.id + '"' : '') + '>' + (opts.empty ? '<option value="">' + esc(opts.empty) + '</option>' : '') +
      activeEmployees().filter(function (e) { return !opts.exclude || e.name !== opts.exclude; }).map(function (e) { return '<option value="' + esc(e.name) + '"' + (e.name === value ? ' selected' : '') + '>' + esc(cap(e.name)) + '</option>'; }).join('') + '</select>';
  }

  function adminView() {
    var tabs = [['employees', 'Karyawan'], ['channels', 'Channel'], ['payroll', 'Gaji & biaya'], ['schedule', 'Jadwal'], ['audit', 'Riwayat perubahan']];
    if (isAdmin()) tabs.push(['config', 'Pengaturan']);
    var t = tabs.some(function (x) { return x[0] === S.adminTab; }) ? S.adminTab : 'employees';
    var body = t === 'channels' ? adminChannels() : t === 'payroll' ? adminPayroll() : t === 'schedule' ? adminSchedule() : t === 'audit' ? adminAudit() : t === 'config' ? adminConfig() : adminEmployees();
    var url = D().admin && D().admin.spreadsheetUrl;
    return pageHead(isAdmin() ? 'Admin' : 'Data perusahaan', isAdmin() ? 'Tambah, ubah, atau hapus data langsung di sini — tersimpan ke spreadsheet tanpa perlu update aplikasi.' : 'Mode lihat saja (pimpinan). Perubahan dilakukan oleh admin.',
      url ? '<a class="btn ghost" href="' + esc(url) + '" target="_blank" rel="noopener">' + icon('sheet') + 'Buka spreadsheet</a>' : '') +
      (!isAdmin() ? '<div class="notice mb small">' + icon('eye').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' Kamu melihat semua data karyawan, gaji, dan absensi dalam mode <b>lihat saja</b>.</div>' : '') +
      '<div class="tabs">' + tabs.map(function (x) { return '<button class="' + (t === x[0] ? 'active' : '') + '" data-act="admin-tab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + body;
  }

  /* ---------- Karyawan ---------- */
  function adminEmployees() {
    var d = D(), emps = (d.admin && d.admin.employees) || [];
    var act = emps.filter(function (e) { return e.active; }), arch = emps.filter(function (e) { return !e.active; });
    var rows = act.map(function (e) {
      var chs = d.channels.filter(function (c) { return c.employees.indexOf(e.name) >= 0; });
      var s = salaryOf(e.name);
      return '<tr><td><div class="row">' + personAvatar(e.name, 'sm') + '<div class="col"><span class="bold">' + esc(cap(e.name)) + '</span>' +
        (e.lastDay ? '<span class="badge st-warning" style="align-self:flex-start">' + icon('logout') + 'Hari terakhir ' + esc(fmtDate(e.lastDay)) + '</span>' : '') +
        (e.notes ? '<span class="xs muted ellipsis" style="max-width:220px" translate="no">' + esc(e.notes) + '</span>' : '') + '</div></div></td>' +
        '<td>' + posBadge(e) + '</td>' +
        '<td>' + (e.role === 'ADMIN' ? '<span class="badge st-warning">' + icon('lock') + 'Admin</span>' : e.role === 'VIEWER' ? '<span class="badge pos-MANAGER">' + icon('eye') + 'Lihat semua</span>' : '<span class="badge st-none">Staff</span>') + '</td>' +
        '<td class="nowrap"><span class="small">' + chs.length + ' channel' + (tasksOf(e.name).length ? ' · ' + tasksOf(e.name).length + ' tugas' : '') + '</span><div><button class="btn ghost sm" data-act="emp-jobs" data-name="' + esc(e.name) + '">' + icon('report') + 'Pekerjaan</button></div></td>' +
        '<td class="nowrap">' + (s ? '<b class="num">Rp ' + fmtN(s.amount) + '</b><div class="xs muted">tgl ' + esc(s.day) + '</div>' : '<span class="muted">—</span>') + '</td>' +
        (isAdmin() ? '<td>' + (e.pin ? '<button class="btn ghost sm" data-act="show-pin" data-pin="' + esc(e.pin) + '"><span class="num">••••••</span></button>' : '<span class="badge st-none">Tanpa akun</span>') + '</td>' : '') +
        '<td class="right">' + ed('<button class="btn ghost sm" data-act="edit-emp" data-name="' + esc(e.name) + '">' + icon('edit') + 'Ubah</button>') + '</td></tr>';
    }).join('');
    var archRows = arch.map(function (e) {
      return '<div class="list-item">' + personAvatar(e.name, 'sm') + '<div class="col grow"><span class="bold">' + esc(cap(e.name)) + '</span><span class="xs muted">' +
        (e.lastDay ? 'Hari terakhir ' + esc(fmtDate(e.lastDay, { day: 'numeric', month: 'short', year: 'numeric' })) + ' · ' : '') + esc(e.notes || '') + '</span></div>' +
        ed('<button class="btn ghost sm" data-act="restore-emp" data-name="' + esc(e.name) + '">' + icon('refresh') + 'Pulihkan</button> <button class="btn danger sm" data-act="delete-emp" data-name="' + esc(e.name) + '">' + icon('trash') + 'Hapus permanen</button>') + '</div>';
    }).join('');
    return '<div class="row between mb wrap"><p class="small muted grow">Karyawan aktif: <b>' + act.length + '</b>. Karyawan yang keluar diarsipkan: tidak bisa login, hilang dari tim & KPI, tapi riwayatnya tetap tersimpan.</p>' +
      ed('<button class="btn" data-act="edit-emp" data-name="">' + icon('plus') + 'Tambah karyawan</button>') + '</div>' +
      '<div class="card pad-0"><div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Jabatan</th><th>Akses</th><th>Pekerjaan</th><th>Gaji</th>' + (isAdmin() ? '<th>PIN</th>' : '') + '<th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      (arch.length ? '<details class="card mt"><summary class="bold" style="cursor:pointer">Arsip / sudah keluar (' + arch.length + ')</summary><div class="list mt-sm">' + archRows + '</div></details>' : '');
  }

  function empModal(name) {
    var emps = (D().admin && D().admin.employees) || [];
    var e = emps.filter(function (x) { return x.name === name; })[0] || { name: '', role: 'EMPLOYEE', pin: '', active: true, notes: '', position: 'STAFF', login: true, lastDay: '' };
    var pos = posOf(e), canLogin = e.login !== false && (!!e.pin || !e.name), isNew = !e.name;
    var s = isNew ? null : salaryOf(e.name);
    openModal({
      title: isNew ? 'Tambah karyawan' : 'Ubah ' + esc(cap(e.name)), wide: true,
      body: '<form id="emp-form"><div class="form-row"><div class="field"><label>Nama</label><div class="row" style="gap:8px"><input class="input grow" name="name" value="' + esc(e.name) + '"' + (isNew ? ' required placeholder="Nama karyawan"' : ' readonly') + '>' +
        (isNew ? '' : '<button type="button" class="btn ghost sm" data-act="rename-emp" data-name="' + esc(e.name) + '">' + icon('edit') + 'Ganti nama</button>') + '</div></div>' +
        '<div class="field"><label>Jabatan</label><select class="input" name="position">' + [['STAFF', 'Staff'], ['MANAGER', 'Manager'], ['BOSS', 'Bos']].map(function (o) { return '<option value="' + o[0] + '"' + (pos === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="form-row"><div class="field"><label>Akses aplikasi</label><select class="input" name="role"><option value="EMPLOYEE"' + (e.role !== 'ADMIN' && e.role !== 'VIEWER' ? ' selected' : '') + '>Staff (hanya data sendiri)</option><option value="VIEWER"' + (e.role === 'VIEWER' ? ' selected' : '') + '>Pimpinan (lihat semua, tanpa mengubah)</option><option value="ADMIN"' + (e.role === 'ADMIN' ? ' selected' : '') + '>Admin (akses penuh)</option></select></div>' +
        '<div class="field"><label>PIN ' + (isNew || !e.pin ? '' : '<span class="muted">(kosongkan = tetap)</span>') + '</label><input class="input" name="pin" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" placeholder="' + (isNew || !e.pin ? 'acak jika kosong' : '••••••') + '"></div></div>' +
        '<div class="form-row"><div class="field"><label class="row between"><span>Bisa login ke aplikasi</span><span class="switch"><input type="checkbox" name="login"' + (canLogin ? ' checked' : '') + '><span></span></span></label></div>' +
        '<div class="field"><label>Bahasa aplikasi</label><select class="input" name="lang"><option value="">Otomatis (ikuti perangkat)</option>' + I18N.LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (e.lang === l[0] ? ' selected' : '') + ' translate="no">' + esc(l[1]) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="field"><label>Email <span class="muted">(opsional, untuk pengingat lapor)</span></label><input class="input" type="email" name="email" value="' + esc(e.email || '') + '" placeholder="nama@gmail.com"><div class="hint">Hanya terlihat oleh admin. Dipakai untuk email pengingat bila belum lapor.</div></div>' +
        '<h3 class="mt mb">' + icon('wallet').replace('<svg ', '<svg width="16" height="16" style="vertical-align:-3px" ') + ' Gaji</h3>' +
        '<div class="form-row"><div class="field"><label>Nominal per bulan (Rp)</label><input class="input" name="salAmount" inputmode="numeric" value="' + esc(s ? fmtN(s.amount) : '') + '" placeholder="3.000.000"></div>' +
        '<div class="field"><label>Tanggal gajian (1–31)</label><input class="input" type="number" min="1" max="31" name="salDay" value="' + esc(s ? s.day : '') + '" placeholder="10 atau 23"></div></div>' +
        '<div class="field"><label>Catatan gaji</label><input class="input" name="salNote" value="' + esc(s ? s.notes || '' : '') + '" placeholder="Misal: probation sampai Desember"></div>' +
        '<h3 class="mt mb">' + icon('logout').replace('<svg ', '<svg width="16" height="16" style="vertical-align:-3px" ') + ' Resign / keluar</h3>' +
        '<div class="form-row"><div class="field"><label>Hari kerja terakhir <span class="muted">(opsional)</span></label><input class="input" type="date" name="lastDay" value="' + esc(e.lastDay || '') + '"><div class="hint">Sampai tanggal ini masih bisa login & absen. Besoknya otomatis diarsipkan.</div></div>' +
        '<div class="field"><label>Catatan</label><input class="input" name="notes" value="' + esc(e.notes) + '"></div></div></form>',
      foot: (isNew ? '' : '<button class="btn danger" data-act="archive-emp" data-name="' + esc(e.name) + '">' + icon('logout') + 'Keluarkan sekarang</button><span class="grow"></span>') +
        '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" data-act="save-emp2" data-new="' + (isNew ? '1' : '') + '">' + icon('check') + 'Simpan</button>'
    });
  }
  function archiveModal(name) {
    var chs = D().channels.filter(function (c) { return c.employees.indexOf(name) >= 0; });
    openModal({
      title: 'Keluarkan ' + esc(cap(name)) + '?',
      body: '<p class="text-2 mb">' + esc(cap(name)) + ' akan langsung diarsipkan: tidak bisa login, hilang dari daftar tim, KPI, absensi, dan gaji. Riwayat laporan & absensinya tetap tersimpan, dan bisa dipulihkan kapan saja.</p>' +
        (chs.length ? '<div class="field"><label>Alihkan ' + chs.length + ' channel miliknya ke</label>' + empSelect('handoverTo', '', { id: 'arch-to', empty: '— Jangan dialihkan (channel kosong) —', exclude: name }) +
          '<div class="hint">' + chs.map(function (c) { return esc(chTitle(c)); }).join(', ') + '</div></div>' : '') +
        '<div class="field"><label>Alasan</label><input class="input" id="arch-reason" placeholder="Misal: resign"></div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn danger" id="arch-ok">' + icon('logout') + 'Keluarkan</button>',
      mount: function (m) {
        $('#arch-ok', m).onclick = function () {
          var b = this; b.disabled = true;
          API.call('archiveEmployee', { name: name, handoverTo: $('#arch-to', m) ? $('#arch-to', m).value : '', reason: $('#arch-reason', m).value }).then(function () {
            closeModal(); toast(cap(name) + ' diarsipkan ✓'); loadData();
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }
  function renameModal(name) {
    openModal({
      title: 'Ganti nama ' + esc(cap(name)),
      body: '<div class="field"><label>Nama baru</label><input class="input" id="rn-to" value="' + esc(cap(name)) + '"></div><div class="notice small">Nama ikut berubah di channel, gaji, laporan, absensi, dan izin. Orang ini perlu login ulang memakai nama baru (PIN tetap).</div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="rn-ok">Simpan nama</button>',
      mount: function (m) {
        $('#rn-ok', m).onclick = function () {
          var b = this, to = $('#rn-to', m).value.trim(); if (to.length < 2) return toast('Nama terlalu pendek.', 'error');
          b.disabled = true;
          API.call('renameEmployee', { from: name, to: to }).then(function () { closeModal(); toast('Nama diganti ✓'); if (S.user.name === name) logout(true); else loadData(); })
            .catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }

  /* ---------- Channel ---------- */
  function adminChannels() {
    var d = D();
    var rows = d.channels.map(function (c) {
      var y = ytOf(c), mem = membersOf(c);
      return '<tr><td><div class="row">' + avatar(c, 'sm') + '<div class="col"><span class="bold ellipsis" style="max-width:240px">' + esc(chTitle(c)) + '</span><span class="xs muted ellipsis" style="max-width:240px">' + esc(c.name) + '</span></div></div></td>' +
        '<td>' + divBadge(c.division) + (isShorts(c) ? ' ' + phaseBadge(c) : '') + '</td><td>' + (mem.length ? mem.map(function (m) { return '<div class="nowrap small"><b>' + esc(cap(m.name)) + '</b>' + (m.label ? ' <span class="xs muted">· ' + esc(m.label) + '</span>' : '') + '</div>'; }).join('') : '—') + '</td>' +
        '<td class="nowrap">' + (mem.length ? mem.map(function (m) { return '<div class="small">' + (m.mode === 'PROGRESS' ? '<span class="badge pos-MANAGER">Progres proyek</span>' : '<span class="num">' + fmtN(m.target) + '</span> <span class="xs muted">/' + periodWord() + '</span>'); }).join('</div>') + '</div>' : '<span class="num">' + fmtN(c.target) + '</span> <span class="xs muted">/' + periodWord() + '</span>') +
        (hasOutcomeTarget(c) ? '<div class="xs muted">🎯 ' + (c.targetViews ? fmtC(c.targetViews) + ' views' : '') + (c.targetViews && c.targetSubs ? ' · ' : '') + (c.targetSubs ? fmtN(c.targetSubs) + ' subs' : '') + ' / bln</div>' : '') + '</td>' +
        '<td>' + (y && y.status === 'OK' ? '<span class="badge st-good">' + icon('check') + 'Terpantau</span>' : c.link ? '<span class="badge st-warning">' + icon('alert') + (y && y.status === 'NOT_FOUND' ? 'Tidak ditemukan' : 'Menunggu sinkron') + '</span>'
          : (isAdmin() ? '<button class="btn ghost sm" data-act="edit-channel" data-key="' + esc(c.key) + '">' + icon('plus') + 'Tambah link</button>' : '<span class="badge st-none">Tanpa link</span>')) + '</td>' +
        '<td class="right">' + ed('<button class="btn ghost sm" data-act="edit-channel" data-key="' + esc(c.key) + '">' + icon('edit') + 'Ubah</button>') + '</td></tr>';
    }).join('');
    var noLink = d.channels.filter(function (c) { return !c.link; }).length;
    return channelReqCard() + dupChannelCard() + '<div class="row between mb wrap"><p class="small muted grow" style="min-width:260px">' + d.channels.length + ' channel · ' + noLink + ' belum ada link. Views semua channel ber-link diperbarui otomatis tiap jam, termasuk channel yang baru ditambahkan.</p>' +
      ed('<button class="btn ghost" data-act="chg-open" data-admin="1">' + icon('yt') + 'Tambah / lepas banyak channel</button> <button class="btn ghost" data-act="transfer-modal">' + icon('users') + 'Alihkan channel</button> <button class="btn" data-act="edit-channel" data-key="">' + icon('plus') + 'Tambah channel</button>') + '</div>' +
      '<div class="card pad-0"><div class="table-wrap"><table class="table"><thead><tr><th>Channel</th><th>Divisi</th><th>Karyawan</th><th>Target / mode KPI</th><th>YouTube</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  /* ---- 1.13: usulan perubahan channel (staff mengusulkan sekaligus, manager menyetujui sekali klik) ---- */
  var STOP_REASONS = { SELESAI: 'Selesai / done', DIHAPUS: 'Channel dihapus', TIDAK_LANJUT: 'Tidak dilanjutkan', LAINNYA: 'Lainnya' };
  function chReqs() { return D().channelRequests || []; }
  function pendingChReqs(name) { return chReqs().filter(function (r) { return r.status === 'PENDING' && (!name || r.employee === name); }); }
  function extractLinks(text) {
    var out = [], seen = {};
    (String(text || '').match(/(?:https?:\/\/)?(?:www\.|m\.)?youtu[^\s)<>"']+/gi) || []).forEach(function (l) {
      l = l.replace(/[.,;:!]+$/, '');
      if (!/^https?:\/\//i.test(l)) l = 'https://' + l;
      var k = l.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
      if (!seen[k]) { seen[k] = 1; out.push(l); }
    });
    return out;
  }
  function isChannelLink(l) { return /\/channel\/UC[\w-]{20,}|\/@[^\/?#\s]+|\/user\/[^\/?#\s]+|\/c\/[^\/?#\s]+/.test(l); }
  function linkName(l) {
    var s = String(l || ''); try { s = decodeURIComponent(s); } catch (e) { }
    var m = s.match(/\/@([^\/?#\s]+)/) || s.match(/\/(?:user|c)\/([^\/?#\s]+)/);
    if (m) return m[1];
    m = s.match(/\/channel\/(UC[\w-]{20,})/);
    return m ? 'Channel ' + m[1].slice(-6) : 'Channel baru';
  }
  /** Pengaturan awal channel baru seseorang: meniru penugasannya yang sekarang. */
  function defaultAssign(name) {
    var best = null;
    D().channels.filter(function (c) { return !!c.link; }).forEach(function (c) { membersOf(c).forEach(function (m) { if (m.name === name && !best) best = m; }); });
    if (!best) D().channels.filter(function (c) { return !!c.link; }).forEach(function (c) { (c.pastMembers || []).forEach(function (m) { if (up(m.name) === name && !best) best = { label: m.label, mode: up(m.mode) === 'PROGRESS' ? 'PROGRESS' : 'COUNT', target: Number(m.target) || 0 }; }); });
    best = best || { label: '', mode: 'COUNT', target: 1 };
    return { label: best.label || '', mode: best.mode === 'PROGRESS' ? 'PROGRESS' : 'COUNT', target: best.mode === 'PROGRESS' ? '' : Math.round((Number(best.target) || 0) * 100) / 100 };
  }
  function chgButton(cls, label) { return iMustAttend() && !isViewer() ? '<button class="btn ' + (cls || 'ghost') + '" data-act="chg-open">' + icon('edit') + (label || 'Perbarui daftar channel saya') + '</button>' : ''; }
  function myChReqNotice() {
    var n = pendingChReqs(S.user.name).length;
    return n ? '<div class="notice small mb">' + icon('clock').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' <span>' + n + ' usulan perubahan channel menunggu persetujuan manager.</span></div>' : '';
  }
  function channelChangeModal(name) {
    var who = isAdmin() && name ? name : S.user.name, t = today();
    var st = S.chg && S.chg.name === who ? S.chg : (S.chg = { name: who, text: '', label: defaultAssign(who).label, stop: {} });
    var mine = D().channels.filter(function (c) { return c.employees.indexOf(who) >= 0; });
    var pend = pendingChReqs(who), pendStop = {}, pendAdd = pend.filter(function (r) { return r.kind === 'ADD'; });
    pend.forEach(function (r) { if (r.kind === 'STOP') pendStop[r.channel] = r; });
    var cancelBtn = function (r) { return '<button type="button" class="btn ghost sm" data-act="chg-cancel" data-id="' + esc(r.id) + '">' + icon('x') + 'Batalkan</button>'; };
    var cur = mine.length ? mine.map(function (c) {
      var p = pendStop[c.key];
      return '<div class="chg-row">' + avatar(c, 'sm') + '<div class="col grow"><span class="bold ellipsis">' + esc(chTitle(c)) + '</span>' + (chTitle(c) !== c.name ? '<span class="xs muted ellipsis">' + esc(c.name) + '</span>' : '') + '</div>' +
        (p ? '<span class="badge st-warning">' + icon('clock') + 'Menunggu: ' + esc(STOP_REASONS[p.reason] || 'dilepas') + '</span>' + cancelBtn(p)
          : '<select class="input chg-stop" data-key="' + esc(c.key) + '" style="width:auto;max-width:100%"><option value="">Masih jalan</option>' + Object.keys(STOP_REASONS).map(function (k) { return '<option value="' + k + '"' + (st.stop[c.key] === k ? ' selected' : '') + '>Sudah tidak jalan: ' + STOP_REASONS[k] + '</option>'; }).join('') + '</select>') + '</div>';
    }).join('') : '<div class="muted small">Belum ada channel yang dipegang.</div>';
    var people = isAdmin() ? '<div class="field"><label>Untuk</label><select class="input" data-change="chg-name">' + [S.user.name].concat(activeEmployees().map(function (e) { return e.name; }).filter(function (n) { return n !== S.user.name; })).map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === who ? ' selected' : '') + '>' + (n === S.user.name ? 'Saya sendiri' : esc(cap(n))) + '</option>'; }).join('') + '</select></div>' : '';
    openModal({
      title: 'Perbarui daftar channel' + (who !== S.user.name ? ' · ' + esc(cap(who)) : ''), wide: true,
      body: people +
        '<div class="row between mb"><h3>Channel yang dipegang sekarang</h3>' + helpBtn('channel') + '</div><div class="chg-list">' + cur + '</div>' +
        '<h3 class="mt mb">Channel baru</h3>' +
        (pendAdd.length ? '<div class="chg-list mb">' + pendAdd.map(function (r) { return '<div class="chg-row"><div class="stat-icon">' + icon('yt') + '</div><div class="col grow"><span class="bold ellipsis" translate="no">' + esc(r.title || linkName(r.link)) + '</span><span class="xs muted ellipsis" translate="no">' + esc(r.link) + '</span></div><span class="badge st-warning">' + icon('clock') + 'Menunggu persetujuan</span>' + cancelBtn(r) + '</div>'; }).join('') + '</div>' : '') +
        '<div class="field"><label>Tempel link channel YouTube (boleh banyak sekaligus)</label><textarea class="input" id="chg-links" rows="4" translate="no" placeholder="https://youtube.com/@channelpertama&#10;https://www.youtube.com/channel/UC...">' + esc(st.text) + '</textarea>' +
        '<div class="hint" id="chg-found">Satu link per baris, atau tempel langsung pesan yang berisi link-linknya. Nama channel diambil otomatis dari YouTube.</div></div>' +
        '<div class="field"><label>Jenis video <span class="muted">(opsional)</span></label><input class="input" id="chg-label" maxlength="60" value="' + esc(st.label) + '" placeholder="Misal: Long-form, Shorts"></div>' +
        '<div class="notice small">' + (isAdmin() ? 'Usulan masuk ke Admin → Channel untuk disetujui (target & cara hitung diatur di sana).' : 'Usulan dikirim ke manager. Daftar channel & target KPI-mu berubah setelah disetujui; channel lama tetap dihitung sampai hari sebelum disetujui.') + '</div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="chg-send" data-act="chg-submit">' + icon('check') + 'Kirim usulan</button>',
      onClose: function () { },
      mount: function (m) {
        var ta = $('#chg-links', m), info = $('#chg-found', m);
        function upd() {
          st.text = ta.value; st.label = $('#chg-label', m).value;
          var links = extractLinks(ta.value), ok = links.filter(isChannelLink), bad = links.length - ok.length;
          if (!ta.value.trim()) return;
          info.textContent = I18N.tr(ok.length + ' link channel terdeteksi') + (bad ? ' · ' + I18N.tr(bad + ' link bukan link channel (akan dilewati)') : '');
          info.className = 'hint' + (ok.length ? ' up bold' : ' down');
        }
        ta.addEventListener('input', upd); $('#chg-label', m).addEventListener('input', upd);
        $$('.chg-stop', m).forEach(function (s) { s.addEventListener('change', function () { st.stop[s.dataset.key] = s.value; }); });
        upd();
      }
    });
  }
  function chReqBanner() {
    var n = pendingChReqs().length;
    return isAdmin() && n ? '<a class="remind-banner" href="#/admin" data-act="admin-tab" data-v="channels">' + icon('yt') + '<div class="grow"><b>' + n + ' usulan perubahan channel</b> menunggu persetujuanmu</div><span class="btn sm">Tinjau</span></a>' : '';
  }
  /** Admin → Channel: daftar usulan per karyawan, disetujui / ditolak sekaligus. */
  function channelReqCard() {
    var pend = pendingChReqs();
    if (!pend.length) return '';
    var by = {}, order = [];
    pend.forEach(function (r) { if (!by[r.employee]) { by[r.employee] = []; order.push(r.employee); } by[r.employee].push(r); });
    var groups = order.map(function (n) {
      var list = by[n].slice().sort(function (a, b) { return (a.kind === 'STOP' ? 0 : 1) - (b.kind === 'STOP' ? 0 : 1); }), def = defaultAssign(n);
      var nAdd = list.filter(function (r) { return r.kind === 'ADD'; }).length, nStop = list.length - nAdd;
      var items = list.map(function (r) {
        var chk = ed('<input type="checkbox" class="chreq-chk" checked aria-label="Pilih usulan">');
        var when = r.created ? '<span class="xs muted nowrap">' + esc(relTime(r.created)) + '</span>' : '';
        if (r.kind === 'STOP') {
          var c = channelByKey(r.channel);
          return '<div class="chreq-item" data-id="' + esc(r.id) + '" data-kind="STOP">' + chk + '<span class="badge st-critical">Lepas</span><div class="col grow"><span class="bold ellipsis">' + esc(c ? chTitle(c) : r.channel) + '</span>' +
            '<span class="xs text-2">' + esc(STOP_REASONS[r.reason] || 'Dilepas') + (r.note ? ' · <span translate="no">' + esc(r.note) + '</span>' : '') + '</span></div>' + when + '</div>';
        }
        return '<div class="chreq-item" data-id="' + esc(r.id) + '" data-kind="ADD">' + chk + '<span class="badge st-good">Baru</span><div class="col grow" style="gap:6px">' +
          (isAdmin() ? '<input class="input" data-f="name" translate="no" value="' + esc(r.title || linkName(r.link)) + '" aria-label="Nama channel">' : '<span class="bold" translate="no">' + esc(r.title || linkName(r.link)) + '</span>') +
          '<a class="xs ellipsis" translate="no" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + esc(r.link) + '</a>' +
          (r.note ? '<span class="xs" style="color:var(--warning-text)">' + icon('alert').replace('<svg ', '<svg width="12" height="12" style="vertical-align:-2px" ') + ' <span translate="no">' + esc(r.note) + '</span></span>' : '') +
          (isAdmin() ? '<div class="row wrap" style="gap:6px"><input class="input" data-f="label" list="chreq-labels" style="width:170px" value="' + esc(r.label || def.label) + '" placeholder="Jenis pekerjaan" aria-label="Jenis pekerjaan">' +
            '<select class="input" data-f="mode" style="width:auto" aria-label="Cara hitung KPI"><option value="COUNT"' + (def.mode === 'COUNT' ? ' selected' : '') + '>Jumlah video</option><option value="PROGRESS"' + (def.mode === 'PROGRESS' ? ' selected' : '') + '>Progres proyek</option></select>' +
            '<label class="row xs muted" style="gap:6px">Target / ' + periodWord() + ' <input class="input" data-f="target" type="number" min="0" max="1000" step="0.5" style="width:84px" value="' + esc(jobTypeOf(r.label || def.label) ? jobTypeOf(r.label || def.label).target : (def.target === '' ? '' : def.target)) + '"></label></div>' : '') +
          '</div>' + when + '</div>';
      }).join('');
      return '<div class="chreq-group" data-emp="' + esc(n) + '"><div class="row between wrap" style="gap:8px"><div class="row">' + personAvatar(n, 'sm') + '<div class="col"><span class="bold">' + esc(cap(n)) + '</span><span class="xs muted">' + (nAdd ? nAdd + ' channel baru' : '') + (nAdd && nStop ? ' · ' : '') + (nStop ? nStop + ' dilepas' : '') + '</span></div></div>' +
        ed('<div class="row"><button class="btn danger sm" data-act="chreq-apply" data-reject="1">' + icon('x') + 'Tolak</button><button class="btn sm" data-act="chreq-apply">' + icon('check') + 'Setujui</button></div>') + '</div>' + items + '</div>';
    }).join('');
    return '<datalist id="chreq-labels">' + jobLabelList().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist><div class="card mb" id="chreq-card"><div class="card-head"><h2 class="row">' + icon('yt') + 'Usulan perubahan channel</h2><span class="sub">' + pend.length + ' usulan dari ' + order.length + ' orang</span></div>' +
      '<p class="small text-2 mb">Yang dicentang akan diterapkan: channel baru dibuat (nama dari YouTube) dan langsung masuk target orang itu mulai hari ini; channel yang dilepas tetap dihitung sampai kemarin dan barisnya tidak dihapus.</p>' + groups +
      (order.length > 1 ? ed('<div class="row mt" style="justify-content:flex-end"><button class="btn" data-act="chreq-apply" data-all="1">' + icon('check') + 'Setujui semua yang dicentang</button></div>') : '') + '</div>';
  }

  /* ---- 1.14: milestone channel (jam tayang → fase Shorts → subscriber) ---- */
  function cfgNum(k, def) { var n = Number(String(cfg()[k] == null ? '' : cfg()[k]).replace(',', '.')); return isFinite(n) && n > 0 ? n : def; }
  function goalWH() { return cfgNum('WATCH_HOURS_GOAL', 4000); }
  function goalSubs() { return cfgNum('SUBS_GOAL', 1000); }
  function shortsPerChannel() { return cfgNum('SHORTS_PER_CHANNEL', 4); }
  function shortsMax() { return cfgNum('SHORTS_PUBLISH_MAX', 3); }
  function isShorts(c) { return !!c && c.phase === 'SHORTS'; }
  function phaseBadge(c) { return isShorts(c) ? '<span class="badge st-footage">Fase Shorts</span>' : '<span class="badge st-none">Fase long-form</span>'; }
  function canMilestone(c) { return isAdmin() || (!!S.user && !isViewer() && c.employees.indexOf(S.user.name) >= 0); }
  function subsOf(c) { var y = ytOf(c); return y && y.status === 'OK' ? Number(y.subs) || 0 : null; }
  function milestoneLine(c) {
    if (!c.link) return '';
    var s = subsOf(c);
    return '<div class="xs muted">' + (isShorts(c) ? 'Fase Shorts' : 'Fase long-form') + ' · ' + fmtN(Math.round(Number(c.watchHours) || 0)) + '/' + fmtN(goalWH()) + ' jam' + (s != null ? ' · ' + fmtN(s) + '/' + fmtN(goalSubs()) + ' subs' : '') + '</div>';
  }
  function milestoneCard(c) {
    if (!c.link && !isShorts(c) && !(Number(c.watchHours) > 0)) return '';
    var wh = Number(c.watchHours) || 0, gw = goalWH(), gs = goalSubs(), s = subsOf(c);
    var doneW = wh >= gw, doneS = s != null && s >= gs;
    function row(label, val, goal, unit, done, na) {
      return '<div><div class="row between small"><span class="bold">' + label + '</span><span class="num">' + (na ? '—' : '<b>' + fmtN(Math.round(val)) + '</b> / ' + fmtN(goal) + ' ' + unit) + (done ? ' <span class="badge st-good">' + icon('check') + 'Tercapai</span>' : '') + '</span></div>' +
        '<div style="margin-top:6px"><div class="bar ' + (done ? 'good' : '') + '"><span style="width:' + (na ? 0 : Math.max(0, Math.min(100, val / goal * 100))) + '%"></span></div></div></div>';
    }
    return '<div class="card mt"><div class="card-head"><h2 class="row">' + icon('trend') + 'Milestone monetisasi</h2><div class="row wrap" style="gap:6px">' + phaseBadge(c) + (doneW && doneS ? '<span class="badge st-good">Siap monetisasi 🎉</span>' : '') + '</div></div>' +
      '<div class="grid grid-2">' + row('Jam tayang', wh, gw, 'jam', doneW) + row('Subscriber', s || 0, gs, 'subs', doneS, s == null) + '</div>' +
      '<p class="small text-2 mt">' + (isShorts(c)
        ? 'Fase sekarang: Shorts untuk mengejar ' + fmtN(gs) + ' subscriber' + (c.phaseDate ? ' (sejak ' + esc(fmtDate(c.phaseDate)) + ')' : '') + '. Pemegang channel membuat minimal ' + fmtN(shortsPerChannel()) + ' Shorts per hari untuk channel ini, publish maksimal ' + fmtN(shortsMax()) + ' Shorts per hari.'
        : 'Fase sekarang: long-form untuk mengejar ' + fmtN(gw) + ' jam tayang. Setelah tercapai, pemegang channel memindahkannya ke fase Shorts untuk mengejar ' + fmtN(gs) + ' subscriber.') + '</p>' +
      '<p class="xs muted mt-sm">Jam tayang diisi pemegang channel dari YouTube Studio (YouTube tidak membagikannya secara publik). Subscriber diperbarui otomatis.</p>' +
      (function () {
        var pr = (isAdmin() || isViewer()) && D().milestoneProofs && D().milestoneProofs[c.key];
        var b1 = canMilestone(c) ? '<button class="btn' + (doneW && !isShorts(c) ? '' : ' ghost') + '" data-act="ms-open" data-key="' + esc(c.key) + '">' + icon('edit') + (doneW && !isShorts(c) ? 'Pindah ke fase Shorts' : 'Update jam tayang') + '</button>' : '';
        var b2 = pr ? '<button class="btn ghost" data-act="ms-proof" data-key="' + esc(c.key) + '">' + icon('eye') + 'Lihat bukti jam tayang</button>' : '';
        return b1 || b2 ? '<div class="row wrap mt">' + b1 + b2 + '</div>' : '';
      })() + '</div>';
  }
  function milestoneModal(key) {
    var c = channelByKey(key);
    if (!c) return;
    var gw = goalWH(), who = c.employees.indexOf(S.user.name) >= 0 ? S.user.name : (c.employees[0] || '');
    var nShorts = D().channels.filter(function (x) { return isShorts(x) && x.key !== c.key && x.employees.indexOf(who) >= 0; }).length + 1;
    var per = shortsPerChannel();
    openModal({
      title: 'Milestone · ' + esc(chTitle(c)),
      body: '<div class="field"><label>Jam tayang sekarang</label><input class="input" id="ms-wh" type="number" min="0" step="1" inputmode="numeric" value="' + esc(c.watchHours ? Math.round(c.watchHours) : '') + '" placeholder="Misal: 2350">' +
        '<div class="hint">Lihat di YouTube Studio → Analytics → Jam tayang (365 hari terakhir). Target: ' + fmtN(gw) + ' jam.</div></div>' +
        (isShorts(c)
          ? '<div class="notice small">Channel ini sudah di fase Shorts' + (c.phaseDate ? ' sejak ' + esc(fmtDate(c.phaseDate)) : '') + '.' + (isAdmin() ? '' : ' Untuk kembali ke fase long-form, hubungi manager.') + '</div>' +
            (isAdmin() ? '<label class="row mt" style="gap:8px"><input type="checkbox" id="ms-long" style="width:18px;height:18px"><span class="small">Kembalikan ke fase long-form (target long-form sebelumnya dipulihkan)</span></label>' : '')
          : '<label class="row" style="gap:8px"><input type="checkbox" id="ms-shorts" style="width:18px;height:18px"><span class="bold">Pindah ke fase Shorts sekarang</span></label>' +
            '<div class="notice small mt-sm" id="ms-info">' + (who ? 'Langsung berlaku mulai hari ini: pekerjaan ' + esc(cap(who)) + ' di channel ini menjadi Shorts dengan target ' + fmtN(per) + ' Shorts per hari untuk channel ini' + (nShorts > 1 ? '. Total ' + nShorts + ' channel fase Shorts = ' + fmtN(per * nShorts) + ' Shorts per hari. ' : '. ') : '') +
            'Publish maksimal ' + fmtN(shortsMax()) + ' Shorts per channel per hari. KPI hari-hari sebelumnya tidak berubah.</div>' +
            '<div class="field mt" id="ms-proof-f" style="display:none"><label>Bukti: tangkapan layar jam tayang dari YouTube Studio' + (isAdmin() ? ' <span class="muted">(opsional untuk manager)</span>' : '') + '</label><input class="input" type="file" id="ms-proof" accept="image/*"><div class="hint">Harus terlihat nama channel dan angka jam tayangnya. Hanya manager & pimpinan yang bisa melihat gambar ini.</div></div>'),
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" data-act="ms-save" data-key="' + esc(c.key) + '">' + icon('check') + 'Simpan</button>',
      mount: function (m) {
        var wh = $('#ms-wh', m), cb = $('#ms-shorts', m);
        if (!cb) return;
        function upd() { var okv = isAdmin() || Number(wh.value) >= gw; cb.disabled = !okv; if (!okv) cb.checked = false; setTimeout(function () { var pf = $('#ms-proof-f', m); if (pf) pf.style.display = cb.checked ? '' : 'none'; }, 0); cb.parentNode.style.opacity = okv ? 1 : .5; cb.parentNode.title = okv ? '' : I18N.tr('Bisa dipilih setelah jam tayang mencapai target.'); }
        wh.addEventListener('input', upd); cb.addEventListener('change', upd); upd();
        if (Number(wh.value) >= gw) { cb.checked = true; upd(); }
      }
    });
  }
  function milestoneConfigCard() {
    var raw = (D().admin && D().admin.configRaw) || {};
    if (raw.WATCH_HOURS_GOAL == null) return '';
    var fld = function (k, label, def, hint) { return '<div class="field"><label>' + label + '</label><input class="input" type="number" min="1" name="' + k + '" value="' + esc(raw[k] || def) + '">' + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>'; };
    return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">' + icon('trend') + 'Milestone channel & fase Shorts</h2><div class="grid grid-4" style="gap:0 16px">' +
      fld('WATCH_HOURS_GOAL', 'Target jam tayang', 4000, 'Fase long-form selesai di angka ini.') + fld('SUBS_GOAL', 'Target subscriber', 1000, 'Dikejar pada fase Shorts.') +
      fld('SHORTS_PER_CHANNEL', 'Shorts per channel per hari', 4, 'Minimal dibuat untuk tiap channel fase Shorts (2 channel = 8). Berlaku pada perpindahan fase berikutnya.') + fld('SHORTS_PUBLISH_MAX', 'Maks. publish per channel per hari', 3, 'Ditampilkan sebagai aturan di form laporan.') + '</div>' +
      '<div class="field" style="max-width:260px"><label>Jam pengingat ganti hari (H-1, 0–23)</label><input class="input" type="number" min="0" max="23" name="SWAP_REMINDER_HOUR" value="' + esc(raw.SWAP_REMINDER_HOUR || 9) + '"></div></div>';
  }

  /* ---- 1.14.2: peringatan baris channel ganda ---- */
  function linkKey(l) {
    var s = String(l || '').replace(/[?#].*$/, '').replace(/\/+$/, ''); try { s = decodeURIComponent(s); } catch (e) { }
    var m = s.match(/\/channel\/(UC[\w-]{20,})/); if (m) return 'id:' + m[1];
    m = s.match(/\/@([^\/?#\s]+)/) || s.match(/\/c\/([^\/?#\s]+)/); if (m) return 'h:@' + m[1].toLowerCase();
    m = s.match(/\/user\/([^\/?#\s]+)/); return m ? 'u:' + m[1].toLowerCase() : '';
  }
  /** Kelompok baris yang kemungkinan channel yang sama: nama sama, link sama, atau ID YouTube sama. */
  function dupChannelGroups() {
    var list = D().channels, groups = [], used = {};
    function sig(c) { var y = ytOf(c), out = ['n:' + String(c.name || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()]; if (c.link && linkKey(c.link)) out.push(linkKey(c.link)); if (y && y.id) out.push('id:' + y.id); return out; }
    list.forEach(function (c, i) {
      if (used[c.key]) return;
      var mine = sig(c), g = [c];
      list.slice(i + 1).forEach(function (o) { if (!used[o.key] && sig(o).some(function (x) { return mine.indexOf(x) >= 0; })) { g.push(o); used[o.key] = 1; } });
      if (g.length > 1) { used[c.key] = 1; groups.push(g); }
    });
    return groups;
  }
  function dupChannelCard() {
    var groups = dupChannelGroups();
    if (!groups.length) return '';
    var nRep = function (c) { return D().reports.filter(function (r) { return r.channel === c.key; }).length; };
    var html = groups.map(function (g) {
      // baris utama = yang punya pembagian tugas / pemegang / link paling lengkap
      var score = function (c) { return (c.members || []).length * 4 + c.employees.length * 2 + (c.link ? 1 : 0) + (nRep(c) ? 3 : 0); };
      var keep = g.slice().sort(function (a, b) { return score(b) - score(a) || a.row - b.row; })[0];
      return '<div class="chreq-group">' + g.map(function (c) {
        var main = c === keep, extra = c.employees.filter(function (n) { return keep.employees.indexOf(n) < 0; }), reps = nRep(c);
        var safe = !main && !extra.length && !reps;
        return '<div class="chg-row">' + avatar(c, 'sm') + '<div class="col grow"><span class="bold ellipsis" translate="no">' + esc(c.name) + '</span>' +
          '<span class="xs muted">Baris ' + c.row + ' · ' + (c.employees.length ? esc(c.employees.map(cap).join(', ')) : 'tanpa pemegang') + ' · ' + (c.link ? 'ada link' : 'tanpa link') + (reps ? ' · ' + reps + ' laporan' : '') + '</span></div>' +
          (main ? '<span class="badge st-good">Baris utama</span>'
            : safe ? ed('<button class="btn danger sm" data-act="dup-del" data-key="' + esc(c.key) + '">' + icon('trash') + 'Hapus baris ganda</button>')
              : '<span class="badge st-warning" title="Pindahkan dulu pemegang / laporannya ke baris utama lewat Ubah, baru hapus baris ini.">' + (extra.length ? 'pemegang berbeda: ' + esc(extra.map(cap).join(', ')) : 'punya laporan') + '</span>') + '</div>';
      }).join('') + '</div>';
    }).join('');
    return '<div class="card mb"><div class="card-head"><h2 class="row">' + icon('alert') + 'Baris channel ganda</h2><span class="sub">' + groups.length + ' channel</span></div>' +
      '<p class="small text-2">Baris-baris ini kemungkinan channel yang sama (nama, link, atau ID YouTube sama), sehingga target orangnya terhitung dua kali. Biasanya terjadi karena channel yang sama juga diketik langsung di spreadsheet. Hapus baris gandanya; baris utama dan laporannya tidak berubah.</p>' + html + '</div>';
  }

  function channelModal(key) {
    var c = key ? channelByKey(key) : null, isNew = !c;
    c = c || { name: '', type: 'DEV CHANNEL', link: '', indicator: 'PRODUCTION', target: 2, notes: '', employees: [], minDuration: 0, kpiMode: 'COUNT' };
    var types = ['DEV CHANNEL', 'STAFF CHANNEL', 'CLIENT CHANNEL'];
    if (c.type && types.indexOf(c.type) < 0) types.push(c.type);
    var people = activeEmployees().filter(function (e) { return e.position !== 'BOSS'; }).map(function (e) { return e.name; });
    // anggota lama yang sudah tidak aktif tetap tampil agar tidak terhapus diam-diam
    c.employees.forEach(function (n) { if (people.indexOf(n) < 0) people.push(n); });
    var st = S.chTeam = { order: [], map: {} };
    membersOf(c).forEach(function (mm) {
      st.order.push(mm.name);
      st.map[mm.name] = { label: mm.label || '', mode: mm.mode, target: mm.mode === 'COUNT' && mm.target != null ? Math.round(mm.target * 100) / 100 : '' };
    });
    openModal({
      title: isNew ? 'Tambah channel' : 'Ubah channel', wide: true,
      body: '<form id="ch-form"><div class="form-row"><div class="field"><label>Nama channel</label><input class="input" name="name" value="' + esc(c.name) + '" required placeholder="@namachannel">' + (isNew ? '' : '<div class="hint">Aman diganti: laporan lama ikut pindah ke nama baru.</div>') + '</div>' +
        '<div class="field"><label>Tipe / divisi</label><select class="input" name="type">' + types.map(function (t) { return '<option' + (c.type === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="field"><label>Link channel YouTube</label><input class="input" name="link" value="' + esc(c.link || '') + '" placeholder="https://youtube.com/@namachannel">' +
        '<div class="hint">' + (c.linkNote ? 'Isi sheet saat ini: ' + esc(c.linkNote) + '. ' : '') + 'Setelah disimpan, views langsung diambil & diperbarui otomatis tiap jam.</div></div>' +
        '<div class="field team-editor"><label>' + icon('users').replace('<svg ', '<svg width="15" height="15" style="vertical-align:-2px" ') + ' Pembagian tugas</label>' +
        '<div class="hint" style="margin:0 0 8px">Centang siapa saja yang memegang channel ini, lalu atur jenis video & cara hitung KPI masing-masing. Satu channel boleh dipegang beberapa orang dengan pekerjaan berbeda.</div>' +
        '<div class="chips" id="ch-people">' + people.map(function (n) {
          var on = st.order.indexOf(n) >= 0;
          return '<label class="chip pick' + (on ? ' active' : '') + '"><input type="checkbox" value="' + esc(n) + '"' + (on ? ' checked' : '') + '>' + esc(cap(n)) + '</label>';
        }).join('') + '</div><div id="ch-team" class="mt-sm"></div><div class="hint" id="ch-team-sum"></div>' +
        '<datalist id="label-list">' + jobLabelList().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
        '<div class="form-row"><div class="field"><label>Indikator tugas</label><input class="input" name="indicator" value="' + esc(c.indicator) + '" list="task-list2"><datalist id="task-list2">' + TASKS.map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist></div>' +
        '<div class="field"><label>Durasi minimal per video (menit)</label><input class="input" name="minDuration" type="number" min="0" step="1" value="' + esc(c.minDuration || '') + '" placeholder="kosong = tanpa batas"></div></div>' +
        '<div class="form-row"><div class="field"><label>Target views per bulan <span class="muted">(opsional)</span></label><input class="input" name="targetViews" inputmode="numeric" value="' + esc(c.targetViews ? fmtN(c.targetViews) : '') + '" placeholder="100.000"></div>' +
        '<div class="field"><label>Target subscriber per bulan <span class="muted">(opsional)</span></label><input class="input" name="targetSubs" inputmode="numeric" value="' + esc(c.targetSubs ? fmtN(c.targetSubs) : '') + '" placeholder="500"></div></div>' +
        '<div class="hint" style="margin-top:-6px;margin-bottom:12px">Untuk KPI hasil channel (bobot ' + esc(cfg().WEIGHT_OUTCOME || 20) + '%). Kosongkan bila channel cukup dinilai dari jumlah video.</div>' +
        '<div class="field"><label>Catatan</label><textarea class="input" name="notes" rows="2">' + esc(c.notes) + '</textarea></div>' +
        '<div class="notice small">' + icon('wallet').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ') + ' Gaji sekarang diatur per karyawan di tab <b>Karyawan</b> atau <b>Gaji & biaya</b>.</div></form>',
      foot: (isNew ? '' : '<button class="btn danger" data-act="delete-channel" data-key="' + esc(c.key) + '">' + icon('trash') + 'Hapus channel</button><span class="grow"></span>') +
        '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" data-act="save-channel2" data-key="' + esc(key || '') + '">' + icon('check') + 'Simpan</button>',
      onClose: function () { S.chTeam = null; },
      mount: function (m) {
        $$('#ch-people .chip.pick input', m).forEach(function (i) {
          i.onchange = function () {
            i.parentNode.classList.toggle('active', i.checked);
            var n = i.value, at = st.order.indexOf(n);
            if (i.checked && at < 0) { st.order.push(n); if (!st.map[n]) st.map[n] = { label: '', mode: 'COUNT', target: '' }; }
            if (!i.checked && at >= 0) st.order.splice(at, 1);
            renderTeamEditor(m);
          };
        });
        renderTeamEditor(m);
      }
    });
  }
  var JOB_LABELS = ['Shorts', 'Long-form', 'AI Drama Long-form', 'Data Comparison', 'Thumbnail', 'Variety show', 'Movie recap'];
  /** Editor pembagian tugas di form channel: per orang → jenis video, cara hitung, target. */
  function renderTeamEditor(m) {
    var st = S.chTeam, box = $('#ch-team', m); if (!st || !box) return;
    var pw = periodWord();
    box.innerHTML = st.order.length ? st.order.map(function (n) {
      var x = st.map[n], prog = x.mode === 'PROGRESS';
      return '<div class="team-edit"><div class="row between wrap" style="gap:8px">' + personAvatar(n, 'sm') + '<b class="grow">' + esc(cap(n)) + '</b>' +
        (prog ? '<span class="xs muted">Target: 1 unit / hari kerja selama ada proyek aktif</span>' : '') + '</div>' +
        '<div class="team-edit-grid"><div class="field"><label>Jenis video / pekerjaan</label><input class="input" data-tl="' + esc(n) + '" list="label-list" value="' + esc(x.label) + '" placeholder="Misal: Shorts" maxlength="60"></div>' +
        '<div class="field"><label>Cara hitung KPI</label><select class="input" data-tm="' + esc(n) + '"><option value="COUNT"' + (prog ? '' : ' selected') + '>Jumlah video (pakai target)</option><option value="PROGRESS"' + (prog ? ' selected' : '') + '>Progres proyek (long-form)</option></select></div>' +
        (prog ? '' : '<div class="field"><label>Target per ' + pw + '</label><input class="input" type="number" min="0" max="1000" step="0.5" inputmode="decimal" data-tt="' + esc(n) + '" value="' + esc(x.target) + '" placeholder="0"></div>') + '</div></div>';
    }).join('') : '<div class="notice small">Belum ada yang dipilih. Centang nama di atas.</div>';
    $$('[data-tl]', box).forEach(function (el) { el.oninput = function () { st.map[el.dataset.tl].label = el.value; }; });
    $$('[data-tt]', box).forEach(function (el) { el.oninput = function () { st.map[el.dataset.tt].target = el.value; teamSum(m); }; });
    $$('[data-tm]', box).forEach(function (el) { el.onchange = function () { st.map[el.dataset.tm].mode = el.value; renderTeamEditor(m); }; });
    teamSum(m);
  }
  function teamSum(m) {
    var st = S.chTeam, el = $('#ch-team-sum', m); if (!st || !el) return;
    var cnt = st.order.filter(function (n) { return st.map[n].mode === 'COUNT'; }), prog = st.order.length - cnt.length;
    var tot = cnt.reduce(function (s, n) { return s + (Number(String(st.map[n].target).replace(',', '.')) || 0); }, 0);
    el.innerHTML = st.order.length ? '<b>Total target channel: ' + fmtN(Math.round(tot * 100) / 100) + ' / ' + periodWord() + '</b> <span>(otomatis = jumlah target anggota mode jumlah)</span>' +
      (prog ? ' · <span>' + prog + ' orang mode progres proyek</span>' : '') : '';
  }
  function cmpVer(a, b) {
    var x = String(a || '').split('.'), y = String(b || '').split('.');
    for (var i = 0; i < 3; i++) { var d = (Number(x[i]) || 0) - (Number(y[i]) || 0); if (d) return d; }
    return 0;
  }
  function transferModal(from) {
    var withCh = activeEmployees().filter(function (e) { return D().channels.some(function (c) { return c.employees.indexOf(e.name) >= 0; }); });
    from = from || (withCh[0] && withCh[0].name) || '';
    function chList(f) {
      return D().channels.filter(function (c) { return c.employees.indexOf(f) >= 0; }).map(function (c) {
        return '<label class="chip pick active"><input type="checkbox" value="' + esc(c.key) + '" checked>' + esc(chTitle(c)) + '</label>';
      }).join('') || '<span class="muted small">Tidak memegang channel.</span>';
    }
    openModal({
      title: 'Alihkan channel',
      body: '<div class="field"><label>Dari</label><select class="input" id="tr-from">' + withCh.map(function (e) { return '<option value="' + esc(e.name) + '"' + (e.name === from ? ' selected' : '') + '>' + esc(cap(e.name)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>Channel yang dialihkan</label><div class="chips" id="tr-ch">' + chList(from) + '</div></div>' +
        '<div class="field"><label>Ke</label>' + empSelect('to', '', { id: 'tr-to' }) + '</div>' +
        '<div class="field"><label>Mulai berlaku <span class="muted">(opsional)</span></label><input class="input" type="date" id="tr-eff" min="' + KPI.addDays(today(), 1) + '"><div class="hint">Kosongkan = berlaku sekarang. Isi tanggal = dijadwalkan otomatis (lihat tab Jadwal).</div></div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="tr-ok">' + icon('check') + 'Alihkan</button>',
      mount: function (m) {
        function bind() { $$('#tr-ch .chip.pick input', m).forEach(function (i) { i.onchange = function () { i.parentNode.classList.toggle('active', i.checked); }; }); }
        bind();
        $('#tr-from', m).onchange = function () { $('#tr-ch', m).innerHTML = chList(this.value); bind(); };
        $('#tr-ok', m).onclick = function () {
          var b = this, keys = $$('#tr-ch input:checked', m).map(function (i) { return i.value; });
          var f = $('#tr-from', m).value, to = $('#tr-to', m).value, eff = $('#tr-eff', m).value;
          if (!keys.length) return toast('Pilih minimal 1 channel.', 'error');
          if (to === f) return toast('Penerima harus orang lain.', 'error');
          b.disabled = true;
          API.call('transferChannels', { from: f, to: to, channels: keys, effective: eff }).then(function (r) {
            closeModal(); toast(r.scheduled ? 'Pengalihan dijadwalkan ' + fmtDate(r.effective) + ' ✓' : r.applied + ' channel dialihkan ke ' + cap(to) + ' ✓'); loadData();
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }

  /* ---------- Gaji & biaya ---------- */
  function adminPayroll() {
    var all = payrollAll(), act = payrollActive(), a = D().admin || {};
    var gaji = act.filter(function (x) { return x.category !== 'BIAYA'; }), biaya = act.filter(function (x) { return x.category === 'BIAYA'; });
    var inactive = all.filter(function (x) { return x.active === false; }).length;
    var sum = function (l) { return l.reduce(function (s, x) { return s + x.amount; }, 0); };
    var batches = payrollBatches(2), rd = reminderDays();
    var lock = icon('lock').replace('<svg ', '<svg width="14" height="14" style="vertical-align:-2px" ');
    var batchCards = batches.map(function (b) {
      var soon = b.daysLeft <= rd;
      return '<div class="card"><div class="card-head"><div class="col"><h2>' + esc(fmtDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })) + '</h2><span class="sub">Batch tanggal ' + (+b.date.slice(8)) + ' · ' + b.items.length + ' item</span></div>' +
        '<span class="badge ' + (soon ? 'st-warning' : 'st-none') + '">' + icon(soon ? 'bell' : 'calendar') + (b.daysLeft === 0 ? 'Hari ini' : b.daysLeft + ' hari lagi') + '</span></div><div class="list">' +
        b.items.map(function (x) {
          return '<div class="list-item">' + (x.category === 'BIAYA' ? '<div class="stat-icon">' + icon('wallet') + '</div>' : personAvatar(x.name, 'sm')) + '<div class="col grow"><span class="bold">' + esc(x.category === 'BIAYA' ? x.name : cap(x.name)) + '</span></div><div class="bold num nowrap">Rp ' + fmtN(x.amount) + '</div></div>';
        }).join('') + '<div class="list-item"><div class="grow bold">Total</div><div class="bold num" style="font-size:18px">Rp ' + fmtN(b.total) + '</div></div></div></div>';
    }).join('');
    function table(list, kind) {
      var rows = list.slice().sort(function (p, q) { return p.day - q.day || p.name.localeCompare(q.name); }).map(function (x) {
        var editable = x.source === 'PAYROLL';
        return '<tr><td><div class="row">' + (kind === 'GAJI' ? personAvatar(x.name, 'sm') : '<div class="stat-icon">' + icon('wallet') + '</div>') + '<div class="col"><span class="bold">' + esc(kind === 'GAJI' ? cap(x.name) : x.name) + '</span>' + (x.notes ? '<span class="xs muted">' + esc(x.notes) + '</span>' : '') + '</div></div></td>' +
          '<td class="num bold nowrap">Rp ' + fmtN(x.amount) + '</td><td class="nowrap">Tgl ' + esc(x.day) + '</td><td class="nowrap">' + esc(fmtDate(nextDue(x.day, today()), { weekday: 'short', day: 'numeric', month: 'short' })) + '</td>' +
          '<td class="right nowrap">' + (editable ? ed('<button class="btn ghost sm" data-act="edit-pay" data-row="' + x.row + '">' + icon('edit') + 'Ubah</button> <button class="btn ghost icon sm" data-act="del-pay" data-row="' + x.row + '" aria-label="Hapus">' + icon('trash') + '</button>') : '<span class="xs muted">kolom SALARY</span>') + '</td></tr>';
      }).join('');
      return rows ? '<div class="table-wrap"><table class="table"><thead><tr><th>' + (kind === 'GAJI' ? 'Karyawan' : 'Keterangan') + '</th><th class="num">Nominal / bulan</th><th>Jadwal</th><th>Berikutnya</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">Belum ada data.</div>';
    }
    var notifState = !notifSupported() ? '<span class="badge st-none">Tidak didukung browser ini</span>' : Notification.permission === 'granted' ? '<span class="badge st-good">' + icon('check') + 'Aktif di perangkat ini</span>' : Notification.permission === 'denied' ? '<span class="badge st-critical">Diblokir di browser</span>' : '<button class="btn ghost sm" data-act="enable-notif">' + icon('bell') + 'Aktifkan notifikasi</button>';
    return '<div class="notice mb">' + lock + ' Hanya admin & pimpinan yang bisa membuka halaman ini. Data gaji tidak pernah dikirim ke perangkat staff.</div>' +
      '<div class="grid grid-4 mb">' + miniStat('Total pengeluaran / bulan', 'Rp ' + fmtN(sum(act)), 'gaji + biaya tetap') + miniStat('Total gaji', 'Rp ' + fmtN(sum(gaji)), gaji.length + ' orang') +
      miniStat('Biaya tetap', 'Rp ' + fmtN(sum(biaya)), biaya.length + ' item') + miniStat('Gajian berikutnya', batches[0] ? esc(fmtDate(batches[0].date, { day: 'numeric', month: 'short' })) : '—', batches[0] ? (batches[0].daysLeft === 0 ? 'hari ini' : batches[0].daysLeft + ' hari lagi') : '') + '</div>' +
      (batchCards ? '<div class="grid grid-2 mb">' + batchCards + '</div>' : '') +
      '<div class="card pad-0 mb"><div style="padding:18px 20px 6px"><div class="card-head"><div class="col"><h2>Gaji karyawan</h2><span class="sub">Ubah nominal & tanggal gajian kapan saja sesuai kesepakatan.' + (inactive ? ' ' + inactive + ' data nonaktif (karyawan keluar) disembunyikan.' : '') + '</span></div>' +
      ed('<button class="btn sm" data-act="edit-pay" data-row="" data-cat="GAJI">' + icon('plus') + 'Tambah gaji</button>') + '</div></div>' + table(gaji, 'GAJI') + '</div>' +
      '<div class="card pad-0 mb"><div style="padding:18px 20px 6px"><div class="card-head"><div class="col"><h2>Biaya tetap</h2><span class="sub">Sewa, langganan, internet, dll.</span></div>' +
      ed('<button class="btn sm" data-act="edit-pay" data-row="" data-cat="BIAYA">' + icon('plus') + 'Tambah biaya</button>') + '</div></div>' + table(biaya, 'BIAYA') + '</div>' +
      (isAdmin() ? '<div class="card"><div class="card-head"><h2 class="row">' + icon('bell') + 'Pengingat otomatis</h2></div><div class="list">' +
        '<div class="list-item"><div class="col grow"><div class="bold">Email H-' + rd + ' sebelum tanggal gajian</div><div class="xs muted">Ke: ' + esc((a.reminderTo || []).join(', ') || '(email pemilik spreadsheet)') + '</div></div><button class="btn ghost sm" data-act="test-reminder">' + icon('bell') + 'Kirim email tes</button></div>' +
        '<div class="list-item"><div class="col grow"><div class="bold">Notifikasi di perangkat ini</div><div class="xs muted">Muncul saat aplikasi dibuka pada H-' + rd + ' s/d hari-H.</div></div>' + notifState + '</div></div></div>' : '');
  }
  function payModal(row, cat) {
    var x = payrollAll().filter(function (p) { return p.source === 'PAYROLL' && String(p.row) === String(row); })[0] || { name: '', category: cat || 'GAJI', amount: '', day: 10, active: true, notes: '' };
    var isNew = !x.row, isGaji = x.category !== 'BIAYA';
    openModal({
      title: isNew ? (isGaji ? 'Tambah gaji' : 'Tambah biaya tetap') : 'Ubah ' + esc(isGaji ? cap(x.name) : x.name),
      body: '<form id="pay-form"><input type="hidden" name="row" value="' + esc(x.row || '') + '"><input type="hidden" name="category" value="' + (isGaji ? 'GAJI' : 'BIAYA') + '">' +
        '<div class="field"><label>' + (isGaji ? 'Karyawan' : 'Keterangan') + '</label>' + (isGaji ? (isNew ? empSelect('name', '') : '<input class="input" name="name" value="' + esc(x.name) + '" readonly>') : '<input class="input" name="name" value="' + esc(x.name) + '" placeholder="Misal: Sewa ruang kerja" required>') + '</div>' +
        '<div class="form-row"><div class="field"><label>Nominal per bulan (Rp)</label><input class="input" name="amount" inputmode="numeric" value="' + esc(x.amount ? fmtN(x.amount) : '') + '" placeholder="3.000.000" required></div>' +
        '<div class="field"><label>Tanggal (1–31)</label><input class="input" name="day" type="number" min="1" max="31" value="' + esc(x.day || '') + '" required><div class="hint">Setiap bulan · pengingat H-' + reminderDays() + '</div></div></div>' +
        '<div class="field"><label class="row between"><span>Aktif (dihitung & diingatkan)</span><span class="switch"><input type="checkbox" name="active"' + (x.active !== false ? ' checked' : '') + '><span></span></span></label></div>' +
        '<div class="field"><label>Catatan</label><input class="input" name="notes" value="' + esc(x.notes || '') + '"></div></form>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" data-act="save-pay">' + icon('check') + 'Simpan</button>'
    });
  }

  /* ---------- Jadwal & riwayat ---------- */
  function adminSchedule() {
    var list = ((D().admin && D().admin.schedules) || []).slice().sort(function (a, b) { return (a.status === 'PENDING' ? 0 : 1) - (b.status === 'PENDING' ? 0 : 1) || a.effective.localeCompare(b.effective); });
    var st = { PENDING: ['st-warning', 'Menunggu'], DONE: ['st-good', 'Sudah berjalan'], CANCELLED: ['st-none', 'Dibatalkan'], ERROR: ['st-critical', 'Gagal'] };
    var rows = list.map(function (x) {
      var items = (x.payload && x.payload.items) || [], s2 = st[x.status] || st.PENDING;
      return '<div class="list-item" style="align-items:flex-start"><div class="stat-icon">' + icon('calendar') + '</div><div class="col grow"><div class="row wrap" style="gap:8px"><b>' + esc(fmtDate(x.effective, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</b><span class="badge ' + s2[0] + '">' + s2[1] + '</span></div>' +
        '<div class="small text-2">' + esc(x.note || 'Pengalihan channel') + '</div>' +
        '<div class="xs muted">' + items.map(function (it) { var c = channelByKey(it.channel); return esc(c ? chTitle(c) : it.channel) + ': ' + esc(cap(it.from)) + ' → ' + esc(cap(it.to)); }).join(' · ') + '</div>' +
        '<div class="xs muted">Dibuat oleh ' + esc(cap(x.createdBy)) + '</div></div>' +
        (x.status === 'PENDING' ? ed('<button class="btn ghost sm" data-act="cancel-schedule" data-id="' + esc(x.id) + '">' + icon('x') + 'Batalkan</button>') : '') + '</div>';
    }).join('');
    return '<div class="row between mb wrap"><p class="small muted grow">Perubahan yang dijadwalkan berjalan otomatis pada tanggalnya (dicek tiap jam).</p>' + ed('<button class="btn" data-act="transfer-modal">' + icon('plus') + 'Jadwalkan pengalihan</button>') + '</div>' +
      '<div class="card">' + (rows ? '<div class="list">' + rows + '</div>' : '<div class="empty">' + icon('calendar') + '<div>Belum ada jadwal.</div></div>') + '</div>';
  }
  function adminAudit() {
    if (!S.audit) {
      onMount(function () {
        API.call('getAudit').then(function (r) { S.audit = r.rows; if (route().name === 'admin' && S.adminTab === 'audit') render(); }).catch(handleErr);
      });
      return '<div class="card"><div class="skeleton" style="height:200px"></div></div>';
    }
    var rows = S.audit.map(function (x) {
      return '<tr><td class="nowrap small">' + esc(new Date(x.time).toLocaleString(I18N.locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</td><td class="bold">' + esc(cap(x.by)) + '</td>' +
        '<td>' + esc(ACTION_LABEL[x.action] || x.action) + '</td><td>' + esc(x.target) + '</td><td class="xs muted" style="max-width:360px;word-break:break-word">' + esc(x.detail.length > 160 ? x.detail.slice(0, 160) + '…' : x.detail) + '</td></tr>';
    }).join('');
    return '<div class="row between mb wrap"><p class="small muted grow">Semua perubahan oleh admin tercatat otomatis (200 terakhir). Juga tersimpan di sheet <b>AUDIT LOG</b>.</p><button class="btn ghost sm" data-act="reload-audit">' + icon('refresh') + 'Muat ulang</button></div>' +
      '<div class="card pad-0">' + (rows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Waktu</th><th>Oleh</th><th>Perubahan</th><th>Data</th><th>Detail</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">Belum ada perubahan tercatat.</div>') + '</div>';
  }

  /* =========================================================
     PROYEK VIDEO (KPI MODE PROGRESS) & PANTAUAN KERJA
     ========================================================= */
  var ALERT_TYPE = { TIDAK_ADA_PROGRES: 'Tidak ada progres', DI_BAWAH_POLA: 'Jauh di bawah pola biasanya', DI_ATAS_POLA: 'Jauh di atas pola biasanya', TURUN: 'Progres turun' };
  /** Channel tempat orang ini bertugas mode progres (proyek video). */
  function progChannelsOf(name) { return D().channels.filter(function (c) { return progMembers(c).some(function (m) { return m.name === name; }); }); }
  /** Channel yang punya minimal 1 anggota mode progres. */
  function allProgChannels() { return D().channels.filter(function (c) { return progMembers(c).length > 0; }); }
  function projectsAll() { return D().projects || []; }
  function activeProjectsOf(name) { return projectsAll().filter(function (p) { return p.employee === name && p.status === 'ACTIVE'; }); }
  function projTypeBadge(p) { return p.type === 'SHORTS' ? '<span class="badge div-STAFF">Shorts ×' + p.qty + '</span>' : '<span class="badge div-DEV">Long-form</span>'; }
  function projLine(p, actions, extra) {
    var overdue = p.status === 'ACTIVE' && p.deadline && p.deadline < today();
    var ch = channelByKey(p.channel);
    return '<div class="task-card"><div class="row between wrap" style="gap:8px"><div class="col" style="min-width:0"><div class="row wrap" style="gap:6px"><span class="bold" translate="no">' + esc(p.title) + '</span>' + projTypeBadge(p) +
      (p.status !== 'ACTIVE' ? '<span class="badge ' + (p.status === 'DONE' ? 'st-good' : 'st-none') + '">' + (p.status === 'DONE' ? 'Selesai' : 'Dibatalkan') + '</span>' : '') + (overdue ? '<span class="badge st-critical">' + icon('alert') + 'Lewat deadline</span>' : '') + '</div>' +
      '<span class="xs muted">' + esc(cap(p.employee)) + (ch ? ' · ' + esc(chTitle(ch)) : '') + ' · mulai ' + esc(fmtDate(p.created)) + (p.deadline ? ' · <span class="' + (overdue ? 'down bold' : '') + '">deadline ' + esc(fmtDate(p.deadline)) + (overdue ? ' (lewat)' : '') + '</span>' : '') + (p.status !== 'ACTIVE' && p.end ? ' · selesai ' + esc(fmtDate(p.end)) : '') + '</span></div>' +
      '<b class="num">' + (p.type === 'SHORTS' ? p.doneQty + '/' + p.qty : p.progress + '%') + '</b></div>' +
      '<div style="margin-top:8px">' + progressBar(p.progress) + '</div>' + (extra || '') + (actions ? '<div class="row wrap mt-sm" style="gap:6px">' + actions + '</div>' : '') + '</div>';
  }
  /** Umur proyek dibanding perkiraan (1 long-form = LONGFORM_DAYS hari kerja). */
  function projPace(p) {
    if (p.status !== 'ACTIVE' || !p.created) return '';
    var n = Math.max(1, KPI.workdays(p.created, today(), KPI.normalizeConfig(cfg()))), pace = Number(p.pace) || 1;
    var expect = Math.min(100, Math.round(n / pace * 100)), late = (Number(p.progress) || 0) + 20 < expect;
    return '<div class="xs mt-sm ' + (late ? 'down bold' : 'text-2') + '">' + icon('clock').replace('<svg ', '<svg width="12" height="12" style="vertical-align:-2px" ') + ' <span>Hari kerja ke-' + n + ' dari perkiraan ' + fmtN(pace) + ' hari</span>' + (late ? ' · <span>lebih lambat dari perkiraan</span>' : '') + '</div>';
  }
  /** Riwayat progres satu proyek (dari PROGRES LOG). */
  function projHistory(p) {
    var l = (D().progressLog || []).filter(function (x) { return x.projectId === p.id; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    if (!l.length) return '';
    return '<details class="proj-log"><summary class="xs bold">Riwayat progres (' + l.length + ')</summary>' + l.slice(0, 20).map(function (x) {
      return '<div class="proj-log-row"><span class="xs muted nowrap">' + esc(fmtDate(x.date, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span><span class="num bold nowrap small">' + Math.round(x.from) + '% → ' + Math.round(x.to) + '%</span>' +
        (x.note ? '<span class="xs text-2 grow" translate="no">' + esc(x.note) + '</span>' : '<span class="grow"></span>') + '</div>';
    }).join('') + '</details>';
  }
  function projExtra(p) {
    return projPace(p) + (p.notes ? '<div class="xs text-2 mt-sm" translate="no">📝 ' + esc(p.notes) + '</div>' : '') +
      (p.updated ? '<div class="xs muted mt-sm">Diperbarui ' + esc(relTime(p.updated)) + '</div>' : '') + projHistory(p);
  }
  function projActions(p) {
    if (!canEditProject(p)) return '';
    return (p.status === 'ACTIVE' ? '<button class="btn sm" data-act="project-progress" data-id="' + esc(p.id) + '">' + icon('trend') + 'Update progres</button>' : '') +
      '<button class="btn ghost sm" data-act="project-edit" data-id="' + esc(p.id) + '">' + icon('edit') + 'Ubah</button>';
  }
  function canEditProject(p) { return isAdmin() || (S.user && p.employee === S.user.name); }
  function projectsCard() {
    var me = S.user.name, priv = isAdmin() || isViewer();
    if (!priv && !progChannelsOf(me).length) return '';
    var list = projectsAll().filter(function (p) { return priv || p.employee === me; });
    var act = list.filter(function (p) { return p.status === 'ACTIVE'; }).sort(function (a, b) { return (a.deadline || '9') < (b.deadline || '9') ? -1 : 1; });
    var done = list.filter(function (p) { return p.status !== 'ACTIVE'; }).sort(function (a, b) { return (b.end || '').localeCompare(a.end || ''); }).slice(0, 10);
    var canAdd = isAdmin() || progChannelsOf(me).length;
    return '<div class="card mb"><div class="card-head"><div class="col"><h2>Proyek video (long-form & shorts)</h2><span class="sub">KPI dihitung dari progres editing: 1 long-form = ' + esc(cfg().LONGFORM_DAYS || 3) + ' hari kerja, 1 paket shorts = ' + esc(cfg().SHORTS_DAYS || 1) + ' hari kerja.</span></div>' +
      (canAdd ? '<button class="btn sm" data-act="project-new">' + icon('plus') + 'Proyek baru dari client</button>' : '') + '</div>' +
      (act.length ? act.map(function (p) { return projLine(p, projActions(p), projExtra(p)); }).join('')
        : '<div class="empty">Belum ada proyek aktif. Tambahkan saat client mengirim permintaan video.</div>') +
      (done.length ? '<details class="mt-sm"><summary class="small bold" style="cursor:pointer">Riwayat proyek (' + done.length + ')</summary><div class="mt-sm">' + done.map(function (p) { return projLine(p, isAdmin() ? projActions(p) : '', projHistory(p)); }).join('') + '</div></details>' : '') + '</div>';
  }
  function projectModal(id, chKey) {
    var p = id ? projectsAll().filter(function (x) { return x.id === id; })[0] : null, isNew = !p, me = S.user.name;
    if (id && !p) return toast('Proyek tidak ditemukan. Muat ulang data.', 'error');
    var chs = isAdmin() ? allProgChannels() : progChannelsOf(me);
    if (isNew && !chs.length) return toast(isAdmin() ? 'Belum ada channel dengan anggota bertugas progres. Atur di Admin → Channel → Ubah → Pembagian tugas.' : 'Kamu tidak punya tugas mode progres (long-form) di channel manapun.', 'error');
    var ch0 = chs.filter(function (c) { return c.key === chKey; })[0] || chs[0];
    function progNames(c) { return progMembers(c).map(function (m) { return m.name; }); }
    function empOpts(c, sel) {
      return progMembers(c).map(function (m) { return '<option value="' + esc(m.name) + '"' + (m.name === sel ? ' selected' : '') + '>' + esc(cap(m.name)) + (m.label ? ' · ' + esc(m.label) : '') + '</option>'; }).join('');
    }
    p = p || { type: 'LONGFORM', title: '', qty: 7, deadline: '', notes: '', channel: ch0 ? ch0.key : '', employee: ch0 && progNames(ch0).indexOf(me) < 0 ? progNames(ch0)[0] : me, status: 'ACTIVE' };
    openModal({
      title: isNew ? 'Proyek baru dari client' : 'Ubah proyek',
      body: '<form id="pj-form">' + (isNew ? '<div class="form-row"><div class="field"><label>Jenis</label><select class="input" name="type" id="pj-type"><option value="LONGFORM">Video long-form (+ thumbnail)</option><option value="SHORTS">Paket shorts dari long-form</option></select></div>' +
        '<div class="field"><label>Channel</label><select class="input" name="channel" id="pj-ch">' + chs.map(function (c) { return '<option value="' + esc(c.key) + '"' + (c.key === p.channel ? ' selected' : '') + '>' + esc(chTitle(c)) + '</option>'; }).join('') + '</select></div></div>' +
        (isAdmin() ? '<div class="field"><label>Dikerjakan oleh</label><select class="input" name="employee" id="pj-emp">' + empOpts(ch0, p.employee) + '</select><div class="hint">Hanya anggota yang bertugas mode progres di channel ini.</div></div>' : '') : '') +
        '<div class="field"><label>Judul / nama video</label><input class="input" name="title" value="' + esc(p.title) + '" placeholder="Misal: Golf highlight Ep 12" required></div>' +
        '<div class="form-row"><div class="field" id="pj-qty-f"' + (p.type === 'SHORTS' ? '' : ' style="display:none"') + '><label>Jumlah shorts diminta</label><input class="input" type="number" min="1" max="50" name="qty" value="' + esc(p.qty || 7) + '"></div>' +
        '<div class="field"><label>Deadline <span class="muted">(opsional)</span></label><input class="input" type="date" name="deadline" value="' + esc(p.deadline || '') + '"></div></div>' +
        (isNew ? '' : '<div class="field"><label>Status</label><select class="input" name="status"><option value="ACTIVE"' + (p.status === 'ACTIVE' ? ' selected' : '') + '>Sedang dikerjakan</option><option value="DONE"' + (p.status === 'DONE' ? ' selected' : '') + '>Selesai</option><option value="CANCELLED"' + (p.status === 'CANCELLED' ? ' selected' : '') + '>Dibatalkan client</option></select></div>') +
        '<div class="field"><label>Catatan</label><input class="input" name="notes" value="' + esc(p.notes || '') + '"></div></form>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="pj-ok">' + icon('check') + 'Simpan</button>',
      mount: function (m) {
        if ($('#pj-type', m)) $('#pj-type', m).onchange = function () { $('#pj-qty-f', m).style.display = this.value === 'SHORTS' ? '' : 'none'; };
        if ($('#pj-emp', m)) $('#pj-ch', m).onchange = function () { $('#pj-emp', m).innerHTML = empOpts(channelByKey(this.value), ''); };
        $('#pj-ok', m).onclick = function () {
          var f = formData($('#pj-form', m)), b = this;
          if (String(f.title || '').trim().length < 2) return toast('Tulis judul video.', 'error');
          if (isNew && isAdmin() && !f.employee) return toast('Pilih siapa yang mengerjakan.', 'error');
          if (isNew && f.type === 'SHORTS' && !(Number(f.qty) >= 1)) return toast('Isi jumlah shorts yang diminta client.', 'error');
          var body = isNew ? { channel: f.channel, employee: f.employee, type: f.type, title: f.title, qty: f.qty, deadline: f.deadline, notes: f.notes }
            : { id: p.id, title: f.title, qty: f.qty, deadline: f.deadline, notes: f.notes, status: f.status };
          b.disabled = true;
          API.call('saveProject', { project: body }).then(function (r) {
            var list = D().projects = D().projects || [], i = list.findIndex(function (x) { return x.id === r.project.id; });
            if (i >= 0) list[i] = r.project; else list.push(r.project);
            closeModal(); toast('Proyek disimpan ✓'); render();
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }
  function progressInput(p, prefix) {
    return p.type === 'SHORTS'
      ? '<div class="row" style="gap:10px"><div class="stepper" style="width:150px"><button type="button" data-' + prefix + 'q="' + esc(p.id) + '" data-d="-1">−</button><input type="number" min="0" max="' + p.qty + '" data-' + prefix + 'v="' + esc(p.id) + '" value="' + p.doneQty + '"><button type="button" data-' + prefix + 'q="' + esc(p.id) + '" data-d="1">+</button></div><span class="small text-2">dari ' + p.qty + ' shorts selesai</span></div>'
      : '<div class="row" style="gap:10px"><input type="range" class="grow" min="0" max="100" step="5" value="' + p.progress + '" data-' + prefix + 'v="' + esc(p.id) + '" aria-label="Progres editing"><b class="num" style="width:48px;text-align:right">' + p.progress + '%</b></div>';
  }
  function bindProgressInputs(m, prefix, onChange) {
    $$('[data-' + prefix + 'v]', m).forEach(function (el) {
      el.oninput = function () { if (el.type === 'range') el.nextElementSibling.textContent = el.value + '%'; onChange(el.getAttribute('data-' + prefix + 'v'), Number(el.value)); };
    });
    $$('[data-' + prefix + 'q]', m).forEach(function (b) {
      b.onclick = function () { var id = b.getAttribute('data-' + prefix + 'q'), inp = $('[data-' + prefix + 'v="' + id + '"]', m); var v = Math.max(0, Math.min(Number(inp.max), (Number(inp.value) || 0) + Number(b.dataset.d))); inp.value = v; onChange(id, v); };
    });
  }
  function progressModal(id) {
    var p = projectsAll().filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var val = p.type === 'SHORTS' ? p.doneQty : p.progress;
    openModal({
      title: 'Update progres · ' + esc(p.title),
      body: '<div class="small text-2 mb">' + (p.type === 'SHORTS' ? 'Berapa shorts yang sudah selesai sampai sekarang?' : 'Seberapa jauh editing video ini (termasuk thumbnail) sampai sekarang?') + '</div>' + progressInput(p, 'pm') +
        '<div class="field mt"><label>Catatan <span class="muted">(opsional)</span></label><input class="input" id="pm-note" placeholder="Misal: tinggal color grading & thumbnail"></div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="pm-ok">' + icon('check') + 'Simpan progres</button>',
      mount: function (m) {
        bindProgressInputs(m, 'pm', function (pid, v) { val = v; });
        $('#pm-ok', m).onclick = function () {
          var b = this; b.disabled = true;
          var u = { id: p.id, note: $('#pm-note', m).value };
          if (p.type === 'SHORTS') u.doneQty = val; else u.progress = val;
          API.call('updateProgress', { name: isAdmin() ? p.employee : undefined, updates: [u] }).then(function (r) {
            closeModal(); toast('Progres tersimpan ✓'); loadData();
            if (r.alert && r.alert.employee === S.user.name) setTimeout(function () { alertModal(r.alert); }, 400);
            else if (r.alert) toast('Tercatat di Pantauan kerja: ' + (ALERT_TYPE[r.alert.type] || r.alert.type), 'error');
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }
  /** Bagian proyek di dalam form presensi pulang. */
  function checkoutProjectsHtml() {
    var mine = activeProjectsOf(S.user.name);
    if (!progChannelsOf(S.user.name).length && !mine.length) return '';
    return '<h3 class="mt mb">Progres proyek video</h3><div class="xs muted mb">Geser sesuai progres editing saat ini. Tambah proyek baru dari client lewat menu <b>Laporan → Proyek video</b> atau halaman channel.</div>' +
      (mine.length ? mine.map(function (p) {
        var v = S.co && S.co.projects[p.id], q = v == null ? p : Object.assign({}, p, p.type === 'SHORTS' ? { doneQty: v } : { progress: v });
        var ch = channelByKey(p.channel);
        return '<div class="task-card"><div class="row between wrap" style="gap:6px"><span class="bold" translate="no">' + esc(p.title) + '</span>' + projTypeBadge(p) + '</div>' + (ch ? '<div class="xs muted">' + esc(chTitle(ch)) + '</div>' : '') + '<div class="mt-sm">' + progressInput(q, 'co') + '</div></div>';
      }).join('')
        : '<div class="notice small">Belum ada proyek aktif. Target progres baru berjalan setelah proyek dibuat.</div>');
  }

  /* =========================================================
     1.9 — DETAIL KERJA DI LAPORAN (generate & editing)
     ========================================================= */
  function unitPct(e) { return e && e.unit === '%' ? '%' : ''; }
  function unitHtml(e) { return e.unit === '%' ? '%' : e.unit ? ' <span class="xs muted">unit</span>' : ''; }
  function workDetailBadges(r) {
    if (!r || !(r.gen > 0 || r.edit > 0)) return '';
    return '<div class="row wrap" style="gap:4px;margin-top:3px">' +
      (r.gen > 0 ? '<span class="badge st-none">' + icon('refresh') + 'Generate ' + r.gen + ' · ' + (r.genFor === 'BESOK' ? 'untuk besok' : 'untuk hari ini') + '</span>' : '') +
      (r.edit > 0 ? '<span class="badge st-warning">' + icon('edit') + 'Editing ' + r.edit + ' · ' + (Number(r.editPct) || 0) + '%</span>' : '') + '</div>';
  }
  /** Validasi & rapikan detail kerja dari form laporan. */
  function repDetail(f) {
    var gen = f.genOn ? Number(f.gen) : 0, edit = Number(f.edit) || 0, pct = f.editPct;
    if (f.genOn && (!(gen >= 1 && gen <= 100) || Math.round(gen) !== gen)) return { error: 'Isi jumlah video yang di-generate (1–100), atau pilih "Tidak".' };
    if (!(edit >= 0 && edit <= 100) || Math.round(edit) !== edit) return { error: 'Jumlah video editing tidak valid (0–100).' };
    if (edit > 0 && (pct === '' || pct == null || !(Number(pct) >= 0 && Number(pct) <= 100))) return { error: 'Isi progres editing (0–100%).' };
    return { gen: gen, genFor: gen ? (f.genFor === 'BESOK' ? 'BESOK' : 'HARI_INI') : '', edit: edit, editPct: edit > 0 ? Math.round(Number(pct)) : '' };
  }
  function repDetailBox(f) {
    var on = !!f.genOn, edit = Number(f.edit) || 0;
    function step(k, v) {
      return '<div class="stepper" style="width:130px"><button type="button" data-act="rep-step" data-k="' + k + '" data-v="-1" aria-label="Kurangi">−</button><input type="number" min="0" max="100" inputmode="numeric" data-f="' + k + '" value="' + esc(v) + '"><button type="button" data-act="rep-step" data-k="' + k + '" data-v="1" aria-label="Tambah">+</button></div>';
    }
    return '<div class="field det-box"><label>Detail kerja hari ini <span class="muted">(bukti kerja · tidak menambah skor)</span></label>' +
      '<div class="det-row"><span class="det-label">Ada video yang di-generate?</span><div class="seg"><button type="button" class="' + (on ? '' : 'active') + '" data-act="rep-gen" data-v="0">Tidak</button><button type="button" class="' + (on ? 'active' : '') + '" data-act="rep-gen" data-v="1">Ya</button></div></div>' +
      (on ? '<div class="det-row"><span class="det-label">Jumlah video di-generate</span>' + step('gen', f.gen) + '<div class="seg">' + [['HARI_INI', 'untuk hari ini'], ['BESOK', 'untuk besok']].map(function (x) {
        return '<button type="button" class="' + (f.genFor === x[0] ? 'active' : '') + '" data-act="rep-genfor" data-v="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div></div>' : '') +
      '<div class="det-row"><span class="det-label">Video masih editing (belum selesai)</span>' + step('edit', edit) +
      (edit > 0 ? '<span class="det-label">progres rata-rata</span><div class="row" style="gap:6px"><input class="input" type="number" min="0" max="100" inputmode="numeric" data-f="editPct" value="' + esc(f.editPct) + '" placeholder="0–100" style="width:90px"><b>%</b></div>' : '') + '</div></div>';
  }
  /** Ringkasan detail kerja seseorang pada periode (detail KPI & rapor). */
  function workDetailOf(name, from, to) {
    var o = { done: 0, gen: 0, genBesok: 0, edit: 0, days: {} };
    D().reports.forEach(function (r) {
      if (r.employee !== name || r.date < from || r.date > to) return;
      var c = channelByKey(r.channel);
      if (c && c.employees.indexOf(name) >= 0 && isProgFor(c, name)) return;
      var d = o.days[r.date] = o.days[r.date] || { done: 0, gen: 0, genBesok: 0, edit: 0, pct: [] };
      var q = Number(r.qty) || 0, g = Number(r.gen) || 0, ed2 = Number(r.edit) || 0;
      o.done += q; d.done += q; o.gen += g; d.gen += g;
      if (r.genFor === 'BESOK') { o.genBesok += g; d.genBesok += g; }
      o.edit += ed2; d.edit += ed2;
      if (ed2) d.pct.push(Number(r.editPct) || 0);
    });
    return o;
  }
  function workDetailHtml(name, from, to) {
    var w = workDetailOf(name, from, to), days = Object.keys(w.days).sort().reverse();
    if (!w.gen && !w.edit) return '';
    return '<h3 class="mt mb">Detail kerja</h3><div class="grid grid-3">' + miniStat('Video selesai', fmtN(w.done), 'dihitung KPI') +
      miniStat('Video di-generate', fmtN(w.gen), w.genBesok ? w.genBesok + ' untuk besok' : '') + miniStat('Editing tercatat', fmtN(w.edit), 'video belum selesai (jumlah dari semua laporan)') + '</div>' +
      '<details class="mt-sm"><summary class="small bold" style="cursor:pointer">Rincian per hari (' + days.length + ')</summary><div class="list mt-sm">' + days.map(function (d) {
        var x = w.days[d], avg = x.pct.length ? Math.round(x.pct.reduce(function (s2, v) { return s2 + v; }, 0) / x.pct.length) : 0;
        return '<div class="list-item"><span class="small nowrap" style="min-width:110px">' + esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span><span class="small grow">' +
          ['selesai ' + fmtN(x.done), x.gen ? 'generate ' + x.gen + (x.genBesok ? ' (' + x.genBesok + ' untuk besok)' : '') : '', x.edit ? 'editing ' + x.edit + ' (' + avg + '%)' : ''].filter(Boolean).join(' · ') + '</span></div>';
      }).join('') + '</div></details>';
  }
  function raporWork(name, from, to) {
    var w = workDetailOf(name, from, to);
    if (!w.gen && !w.edit) return '';
    return '<div class="rp-grid" style="margin-top:8px">' + [['Video selesai', fmtN(w.done)], ['Video di-generate', fmtN(w.gen) + (w.genBesok ? ' (' + w.genBesok + ' untuk besok)' : '')], ['Editing tercatat', fmtN(w.edit)]].map(function (x) {
      return '<div class="rp-cell"><div class="xs muted">' + x[0] + '</div><div class="bold">' + x[1] + '</div></div>';
    }).join('') + '</div>';
  }
  /** Detail kerja per channel di form presensi pulang. */
  function outDetailHtml(o, i) {
    function st(k, v) {
      return '<div class="stepper" style="width:118px"><button type="button" data-od="' + k + '" data-i="' + i + '" data-d="-1" aria-label="Kurangi">−</button><input type="number" min="0" max="100" inputmode="numeric" data-ov="' + k + '" data-i="' + i + '" value="' + esc(v) + '"><button type="button" data-od="' + k + '" data-i="' + i + '" data-d="1" aria-label="Tambah">+</button></div>';
    }
    return '<div class="out-detail"><span class="out-grp"><span class="xs muted">Generate</span>' + st('gen', o.gen) +
      '<select class="input" data-ogf="' + i + '" style="width:auto">' + [['HARI_INI', 'untuk hari ini'], ['BESOK', 'untuk besok']].map(function (x) { return '<option value="' + x[0] + '"' + (o.genFor === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></span>' +
      '<span class="out-grp"><span class="xs muted">Masih editing</span>' + st('edit', o.edit) +
      '<input class="input" type="number" min="0" max="100" inputmode="numeric" data-oep="' + i + '" value="' + esc(o.editPct) + '" placeholder="progres %" style="width:110px"></span></div>';
  }
  function bindOutDetail(m) {
    $$('[data-od]', m).forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.od, i = +b.dataset.i, inp = $('[data-ov="' + k + '"][data-i="' + i + '"]', m);
        var v = Math.max(0, Math.min(100, (Number(inp.value) || 0) + Number(b.dataset.d)));
        inp.value = v; S.co.outputs[i][k] = v;
      };
    });
    $$('[data-ov]', m).forEach(function (el) { el.oninput = function () { S.co.outputs[+el.dataset.i][el.dataset.ov] = Math.max(0, Math.min(100, Math.round(Number(el.value) || 0))); }; });
    $$('[data-ogf]', m).forEach(function (el) { el.onchange = function () { S.co.outputs[+el.dataset.ogf].genFor = el.value; if (S.coSave) S.coSave(); }; });
    $$('[data-oep]', m).forEach(function (el) { el.oninput = function () { S.co.outputs[+el.dataset.oep].editPct = el.value; }; });
  }

  /* =========================================================
     1.9 — TUGAS KHUSUS (di luar channel) & DAFTAR PEKERJAAN KARYAWAN
     ========================================================= */
  function tasksAll() { return D().tasks || []; }
  function tasksOf(name, all) { return tasksAll().filter(function (t) { return t.employee === name && (all || t.status === 'ACTIVE'); }); }
  function taskById(id) { return tasksAll().filter(function (t) { return t.id === id; })[0] || null; }
  function taskLogOf(id) { return (D().taskLog || []).filter(function (l) { return l.taskId === id; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }); }
  function taskQtyOn(t, d) { return taskLogOf(t.id).filter(function (l) { return l.date === d; }).reduce(function (s2, l) { return s2 + (Number(l.qty) || 0); }, 0); }
  function canEditTask(t) { return isAdmin() || (!!S.user && t.employee === S.user.name); }
  function mergeTasks(name, list) { D().tasks = tasksAll().filter(function (t) { return t.employee !== name; }).concat(list || []); }
  function upsertTask(t) { var l = D().tasks = tasksAll(), i = l.findIndex(function (x) { return x.id === t.id; }); if (i >= 0) l[i] = t; else l.push(t); }
  /** Progres yang seharusnya sudah dicapai hari ini (tugas progres). */
  function taskExpected(t) {
    if (t.mode !== 'PROGRESS' || !t.deadline) return null;
    var k = KPI.normalizeConfig(cfg()), td = today();
    if (td < t.start) return 0;
    var all = Math.max(1, KPI.workdays(t.start, t.deadline, k)), done = KPI.workdays(t.start, td < t.deadline ? td : t.deadline, k);
    return Math.min(100, Math.round(done / all * 100));
  }
  function taskLine(t, actions) {
    var td = today(), prog = t.mode === 'PROGRESS', overdue = t.status === 'ACTIVE' && t.deadline && t.deadline < td;
    var exp = t.status === 'ACTIVE' ? taskExpected(t) : null, late = exp != null && (Number(t.progress) || 0) + 10 < exp;
    var q = prog ? 0 : taskQtyOn(t, td), log = taskLogOf(t.id);
    var st = t.status === 'DONE' ? '<span class="badge st-good">' + icon('check') + 'Selesai</span>' : t.status === 'CANCELLED' ? '<span class="badge st-none">Dihentikan</span>' : '';
    return '<div class="task-card"><div class="row between wrap" style="gap:8px"><div class="col" style="min-width:0"><div class="row wrap" style="gap:6px"><span class="bold" translate="no">' + esc(t.title) + '</span>' +
      '<span class="badge pos-MANAGER">' + icon(prog ? 'trend' : 'report') + (prog ? 'Progres %' : 'Target ' + fmtN(t.target) + ' / hari') + '</span>' + st +
      (overdue ? '<span class="badge st-critical">' + icon('alert') + 'Lewat deadline</span>' : '') + '</div>' +
      '<span class="xs muted">' + esc(cap(t.employee)) + ' · mulai ' + esc(fmtDate(t.start)) + (t.deadline ? ' · deadline ' + esc(fmtDate(t.deadline)) : '') + (t.status !== 'ACTIVE' && t.end ? ' · selesai ' + esc(fmtDate(t.end)) : '') + '</span></div>' +
      '<b class="num">' + (prog ? (Number(t.progress) || 0) + '%' : fmtN(q) + ' / ' + fmtN(t.target)) + '</b></div>' +
      '<div style="margin-top:8px">' + (prog ? progressBar(Number(t.progress) || 0) : bar(t.target ? q / t.target : null, true)) + '</div>' +
      (!prog && t.status === 'ACTIVE' ? '<div class="xs text-2 mt-sm">Hari ini: ' + fmtN(q) + ' dari target ' + fmtN(t.target) + '</div>' : '') +
      (exp != null ? '<div class="xs mt-sm ' + (late ? 'down bold' : 'text-2') + '">' + icon('clock').replace('<svg ', '<svg width="12" height="12" style="vertical-align:-2px" ') + ' <span>Seharusnya sudah ±' + exp + '%</span>' + (late ? ' · <span>lebih lambat dari perkiraan</span>' : '') + '</div>' : '') +
      (t.notes ? '<div class="xs text-2 mt-sm" translate="no">📝 ' + esc(t.notes) + '</div>' : '') +
      (log.length ? '<details class="proj-log"><summary class="xs bold">Riwayat (' + log.length + ')</summary>' + log.slice(0, 20).map(function (l) {
        return '<div class="proj-log-row"><span class="xs muted nowrap">' + esc(fmtDate(l.date, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span><span class="num bold nowrap small">' +
          (prog ? Math.round(Number(l.from) || 0) + '% → ' + Math.round(Number(l.to) || 0) + '%' : '+' + fmtN(l.qty)) + '</span>' +
          (l.note ? '<span class="xs text-2 grow" translate="no">' + esc(l.note) + '</span>' : '<span class="grow"></span>') + '</div>';
      }).join('') + '</details>' : '') +
      (actions ? '<div class="row wrap mt-sm" style="gap:6px">' + actions + '</div>' : '') + '</div>';
  }
  /** Tombol tugas. manage = tampilkan tombol admin (ubah/selesai/hentikan/hapus). back = buka lagi Daftar pekerjaan orang ini sesudahnya. */
  function taskActions(t, manage, back) {
    var b = back ? ' data-back="' + esc(back) + '"' : '', id = ' data-id="' + esc(t.id) + '"', out = '';
    if (t.status === 'ACTIVE' && canEditTask(t)) out += '<button class="btn sm" data-act="task-progress"' + id + b + '>' + icon('trend') + (t.mode === 'PROGRESS' ? 'Update progres' : 'Isi jumlah hari ini') + '</button>';
    if (manage && isAdmin()) {
      out += '<button class="btn ghost sm" data-act="task-edit"' + id + b + '>' + icon('edit') + 'Ubah</button>';
      out += t.status === 'ACTIVE'
        ? '<button class="btn ghost sm" data-act="task-status" data-v="DONE"' + id + b + '>' + icon('check') + 'Tandai selesai</button><button class="btn ghost sm" data-act="task-status" data-v="CANCELLED"' + id + b + '>' + icon('x') + 'Hentikan</button>'
        : '<button class="btn ghost sm" data-act="task-status" data-v="ACTIVE"' + id + b + '>' + icon('refresh') + 'Aktifkan lagi</button>';
      out += '<button class="btn ghost sm" data-act="task-del"' + id + b + '>' + icon('trash') + 'Hapus</button>';
    }
    return out;
  }
  /** Kartu "Tugas khusus" milik sendiri (Beranda & Laporan). */
  function myTasksCard() {
    if (!S.user) return '';
    var list = tasksOf(S.user.name);
    if (!list.length) return '';
    return '<div class="card mt"><div class="card-head"><div class="col"><h2 class="row">' + icon('report') + 'Tugas khusus</h2><span class="sub">Dari manager · ikut dihitung di KPI. Update setiap hari (bisa juga saat presensi pulang).</span></div></div>' +
      list.map(function (t) { return taskLine(t, taskActions(t, false)); }).join('') + '</div>';
  }
  /** Struktur Tim: siapa sedang mengerjakan tugas di luar channel. */
  function teamTasksCard() {
    var list = tasksAll().filter(function (t) { return t.status === 'ACTIVE'; }), by = {};
    if (!list.length) return '';
    list.forEach(function (t) { (by[t.employee] = by[t.employee] || []).push(t); });
    return '<div class="card mt"><div class="card-head"><h2 class="row">' + icon('report') + 'Tugas khusus (di luar channel)</h2><span class="sub">' + list.length + ' tugas aktif</span></div><div class="list">' +
      Object.keys(by).sort().map(function (n) {
        return '<div class="list-item" style="align-items:flex-start">' + personAvatar(n, 'sm') + '<div class="col grow" style="min-width:0"><span class="bold">' + esc(cap(n)) + '</span>' +
          by[n].map(function (t) { return '<div class="xs text-2"><span translate="no">' + esc(t.title) + '</span> · ' + (t.mode === 'PROGRESS' ? (Number(t.progress) || 0) + '%' + (t.deadline ? ' · deadline ' + esc(fmtDate(t.deadline)) : '') : 'target ' + fmtN(t.target) + ' / hari') + '</div>'; }).join('') + '</div>' +
          (isAdmin() || isViewer() ? '<button class="btn ghost sm" data-act="emp-jobs" data-name="' + esc(n) + '">' + icon('report') + 'Pekerjaan</button>' : '') + '</div>';
      }).join('') + '</div></div>';
  }
  /** Bagian tugas khusus di form presensi pulang. */
  function checkoutTasksHtml() {
    var td = today(), mine = tasksOf(S.user.name).filter(function (t) { return t.start <= td; });
    if (!mine.length) return '';
    return '<h3 class="mt mb">Tugas khusus</h3><div class="xs muted mb">Update progres / jumlah tugas khusus hari ini (ikut dihitung di KPI).</div>' + mine.map(function (t) {
      var v = S.co && S.co.taskUpd[t.id], already = taskQtyOn(t, td);
      var inp = t.mode === 'PROGRESS'
        ? '<div class="row" style="gap:10px"><input type="range" class="grow" min="0" max="100" step="5" value="' + (v == null ? (Number(t.progress) || 0) : v) + '" data-ctv="' + esc(t.id) + '" aria-label="Progres tugas"><b class="num" style="width:48px;text-align:right">' + (v == null ? (Number(t.progress) || 0) : v) + '%</b></div>'
        : '<div class="row wrap" style="gap:10px"><div class="stepper" style="width:150px"><button type="button" data-ctq="' + esc(t.id) + '" data-d="-1" aria-label="Kurangi">−</button><input type="number" min="0" max="1000" inputmode="numeric" data-ctv="' + esc(t.id) + '" value="' + (v == null ? 0 : v) + '"><button type="button" data-ctq="' + esc(t.id) + '" data-d="1" aria-label="Tambah">+</button></div>' +
          '<span class="small text-2">selesai hari ini · target ' + fmtN(t.target) + (already ? ' · sudah dicatat ' + fmtN(already) : '') + '</span></div>';
      return '<div class="task-card"><div class="row between wrap" style="gap:6px"><span class="bold" translate="no">' + esc(t.title) + '</span>' + (t.deadline ? '<span class="xs muted">deadline ' + esc(fmtDate(t.deadline)) + '</span>' : '') + '</div><div class="mt-sm">' + inp + '</div></div>';
    }).join('');
  }
  function backendOk(min, msg) {
    var bv = D().backendVersion;
    if (!API.isDemo() && bv && bv !== 'demo' && cmpVer(bv, min) < 0) { toast(msg || ('Server (Apps Script) masih versi ' + bv + '. Deploy backend 1.9.0 dulu, baru fitur ini bisa dipakai.'), 'error'); return false; }
    return true;
  }
  /** Pembagian tugas channel dalam bentuk eksplisit (target hasil bagi rata ikut ditulis). */
  function explicitMembers(c) {
    return membersOf(c).map(function (m) { return { name: m.name, label: m.label || '', mode: m.mode, target: m.mode === 'COUNT' ? Math.round((m.target || 0) * 100) / 100 : '', notes: m.notes || '' }; });
  }
  function saveMembers(c, members) { return API.call('updateChannel', { channel: { row: c.row, key: c.key, fields: { members: members } } }); }
  /** Admin → Karyawan → Pekerjaan: semua pekerjaan satu orang (channel + tugas khusus). */
  function jobsModal(name) {
    var admin = isAdmin();
    var chs = D().channels.filter(function (c) { return c.employees.indexOf(name) >= 0; });
    var chRows = chs.map(function (c) {
      var m = memberOf(c, name) || { mode: 'COUNT', label: '', target: 0 };
      return '<div class="list-item">' + avatar(c, 'sm') + '<div class="col grow" style="min-width:0"><span class="bold ellipsis">' + esc(chTitle(c)) + '</span><span class="xs muted">' + (m.label ? esc(m.label) + ' · ' : '') +
        (m.mode === 'PROGRESS' ? 'progres proyek' : 'target ' + fmtN(m.target) + ' / ' + periodWord()) + '</span></div>' +
        (admin ? '<div class="row" style="gap:4px"><button class="btn ghost sm" data-act="job-member" data-ch="' + esc(c.key) + '" data-name="' + esc(name) + '">' + icon('edit') + 'Ubah</button><button class="btn ghost sm" data-act="job-release" data-ch="' + esc(c.key) + '" data-name="' + esc(name) + '">' + icon('x') + 'Lepas</button></div>' : '') + '</div>';
    }).join('');
    var act = tasksOf(name), ended = tasksOf(name, true).filter(function (t) { return t.status !== 'ACTIVE'; }).sort(function (a, b) { return (b.end || '').localeCompare(a.end || ''); }).slice(0, 10);
    openModal({
      title: 'Daftar pekerjaan · ' + esc(cap(name)), wide: true,
      body: '<div class="small text-2 mb">Semua pekerjaan ' + esc(cap(name)) + ' yang dihitung di KPI. ' + (admin ? 'Tambah atau kurangi kapan saja — langsung tersimpan ke spreadsheet.' : 'Mode lihat saja.') + '</div>' +
        '<div class="card-head"><h3 class="row">' + icon('yt') + 'Di channel (' + chs.length + ')</h3>' + (admin ? '<button class="btn ghost sm" data-act="job-member" data-ch="" data-name="' + esc(name) + '">' + icon('plus') + 'Tambah ke channel</button>' : '') + '</div>' +
        '<div class="list">' + (chRows || '<div class="empty">Tidak memegang channel.</div>') + '</div>' +
        '<div class="card-head mt"><h3 class="row">' + icon('report') + 'Tugas khusus (' + act.length + ')</h3>' + (admin ? '<button class="btn sm" data-act="task-new" data-name="' + esc(name) + '">' + icon('plus') + 'Tambah tugas</button>' : '') + '</div>' +
        (act.length ? act.map(function (t) { return taskLine(t, taskActions(t, true, name)); }).join('') : '<div class="empty">Belum ada tugas khusus. Contoh: riset, membantu proyek lain, persiapan channel baru.</div>') +
        (ended.length ? '<details class="mt-sm"><summary class="small bold" style="cursor:pointer">Tugas yang sudah berakhir (' + ended.length + ')</summary><div class="mt-sm">' + ended.map(function (t) { return taskLine(t, admin ? taskActions(t, true, name) : ''); }).join('') + '</div></details>' : ''),
      foot: '<button class="btn" data-act="modal-close">Selesai</button>'
    });
  }
  /** Tambah orang ke channel / ubah tugasnya di satu channel (anggota lain tidak berubah). */
  function memberEditModal(key, name) {
    var c = key ? channelByKey(key) : null;
    if (key && !c) return toast('Channel ini sudah berubah / terhapus. Muat ulang data lalu coba lagi.', 'error');
    var opts = D().channels.filter(function (x) { return x.employees.indexOf(name) < 0; });
    if (!c && !opts.length) return toast('Orang ini sudah memegang semua channel.', 'error');
    var cur = (c && memberOf(c, name)) || { label: '', mode: 'COUNT', target: '' };
    var tv = cur.mode === 'COUNT' && cur.target != null && cur.target !== '' ? Math.round(cur.target * 100) / 100 : '';
    openModal({
      title: (c ? esc(chTitle(c)) : 'Tambah ke channel') + ' · ' + esc(cap(name)),
      body: (c ? '' : '<div class="field"><label>Channel</label><select class="input" id="jm-ch">' + opts.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(chTitle(x)) + (x.employees.length ? ' — ' + esc(x.employees.map(cap).join(', ')) : '') + '</option>'; }).join('') + '</select></div>') +
        '<div class="field"><label>Jenis video / pekerjaan</label><input class="input" id="jm-label" list="label-list3" value="' + esc(cur.label || '') + '" placeholder="Misal: Shorts" maxlength="60"><datalist id="label-list3">' + jobLabelList().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
        '<div class="form-row"><div class="field"><label>Cara hitung KPI</label><select class="input" id="jm-mode"><option value="COUNT"' + (cur.mode === 'PROGRESS' ? '' : ' selected') + '>Jumlah video (pakai target)</option><option value="PROGRESS"' + (cur.mode === 'PROGRESS' ? ' selected' : '') + '>Progres proyek (long-form)</option></select></div>' +
        '<div class="field" id="jm-t-f"' + (cur.mode === 'PROGRESS' ? ' style="display:none"' : '') + '><label>Target per ' + periodWord() + '</label><input class="input" id="jm-target" type="number" min="0" max="1000" step="0.5" inputmode="decimal" value="' + esc(tv) + '"></div></div>' +
        '<div class="hint">Anggota lain di channel ini tidak berubah. TARGET channel dihitung ulang otomatis.</div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="jm-ok">' + icon('check') + 'Simpan</button>',
      mount: function (m) {
        $('#jm-mode', m).onchange = function () { $('#jm-t-f', m).style.display = this.value === 'PROGRESS' ? 'none' : ''; };
        $('#jm-label', m).onchange = function () { var jt = jobTypeOf(this.value); if (jt && $('#jm-mode', m).value !== 'PROGRESS') { $('#jm-target', m).value = jt.target; toast('Target diisi dari jenis pekerjaan "' + jt.name + '": ' + fmtN(jt.target) + ' / ' + periodWord()); } };
        $('#jm-ok', m).onclick = function () {
          var b = this; if (b.disabled) return;
          var c2 = c || channelByKey($('#jm-ch', m).value);
          if (!c2) return toast('Pilih channel.', 'error');
          var mode = $('#jm-mode', m).value === 'PROGRESS' ? 'PROGRESS' : 'COUNT', label = $('#jm-label', m).value.trim();
          var raw = String($('#jm-target', m).value || '').replace(',', '.').trim(), t = Number(raw);
          if (mode === 'COUNT' && raw === '') return toast('Isi target per ' + periodWord() + ' untuk ' + cap(name) + '.', 'error');
          if (mode === 'COUNT' && (!isFinite(t) || t < 0 || t > 1000)) return toast('Target ' + cap(name) + ' tidak valid (0–1000).', 'error');
          if (!backendOk('1.8.0', 'Server (Apps Script) masih versi ' + D().backendVersion + '. Deploy backend 1.8.0 dulu, baru pembagian tugas bisa disimpan.')) return;
          var all = explicitMembers(c2), at = all.findIndex(function (x) { return x.name === name; });
          var mine = { name: name, label: label, mode: mode, target: mode === 'COUNT' ? t : '', notes: at >= 0 ? all[at].notes : '' };
          if (at >= 0) all[at] = mine; else all.push(mine);
          b.disabled = true;
          saveMembers(c2, all).then(function () { closeModal(); toast('Pekerjaan ' + cap(name) + ' tersimpan ✓'); return loadData(); })
            .then(function () { jobsModal(name); }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }
  /** Tambah / ubah tugas khusus. */
  function taskModal(id, name) {
    var t = id ? taskById(id) : null, isNew = !t;
    if (id && !t) return toast('Tugas tidak ditemukan. Muat ulang data.', 'error');
    t = t || { employee: name, title: '', mode: 'PROGRESS', target: '', start: today(), deadline: '', notes: '' };
    var who = t.employee;
    function explain(mode) {
      return mode === 'COUNT' ? 'KPI: jumlah yang dilaporkan setiap hari dibanding target per hari, seperti output channel.'
        : 'KPI: 100% dibagi rata ke hari kerja sampai deadline (contoh: 5 hari kerja → 20% per hari). Karyawan meng-update progresnya setiap hari.';
    }
    openModal({
      title: (isNew ? 'Tambah tugas khusus' : 'Ubah tugas') + ' · ' + esc(cap(who)),
      body: '<form id="tk-form"><div class="field"><label>Nama tugas</label><input class="input" name="title" value="' + esc(t.title) + '" maxlength="200" placeholder="Misal: Riset cara monetisasi channel YouTube yang cepat"></div>' +
        '<div class="field"><label>Cara mengukur</label><select class="input" name="mode" id="tk-mode"><option value="PROGRESS"' + (t.mode === 'COUNT' ? '' : ' selected') + '>Progres % sampai deadline (riset, persiapan, proyek)</option><option value="COUNT"' + (t.mode === 'COUNT' ? ' selected' : '') + '>Jumlah per hari (ada target hitungan)</option></select></div>' +
        '<div class="field" id="tk-target-f"' + (t.mode === 'COUNT' ? '' : ' style="display:none"') + '><label>Target per hari</label><input class="input" type="number" min="0.5" max="1000" step="0.5" inputmode="decimal" name="target" value="' + esc(t.mode === 'COUNT' ? t.target : '') + '"></div>' +
        '<div class="form-row"><div class="field"><label>Mulai</label><input class="input" type="date" name="start" value="' + esc(t.start || today()) + '"></div>' +
        '<div class="field"><label>Deadline <span class="muted" id="tk-dl-hint">' + (t.mode === 'COUNT' ? '(opsional)' : '(wajib)') + '</span></label><input class="input" type="date" name="deadline" value="' + esc(t.deadline || '') + '"></div></div>' +
        '<div class="field"><label>Catatan / arahan <span class="muted">(opsional)</span></label><textarea class="input" name="notes" rows="2" maxlength="500">' + esc(t.notes || '') + '</textarea></div>' +
        '<div class="notice small" id="tk-explain">' + explain(t.mode) + '</div></form>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="tk-ok">' + icon('check') + 'Simpan</button>',
      mount: function (m) {
        $('#tk-mode', m).onchange = function () {
          var c = this.value === 'COUNT';
          $('#tk-target-f', m).style.display = c ? '' : 'none';
          $('#tk-dl-hint', m).textContent = c ? '(opsional)' : '(wajib)';
          $('#tk-explain', m).textContent = explain(this.value);
        };
        $('#tk-ok', m).onclick = function () {
          var b = this; if (b.disabled) return;
          var f = formData($('#tk-form', m)), title = String(f.title || '').trim(), mode = f.mode === 'COUNT' ? 'COUNT' : 'PROGRESS';
          if (title.length < 3) return toast('Tulis nama tugas (minimal 3 huruf).', 'error');
          if (!f.start) return toast('Isi tanggal mulai.', 'error');
          if (mode === 'PROGRESS' && !f.deadline) return toast('Isi deadline tugas.', 'error');
          if (f.deadline && f.deadline < f.start) return toast('Deadline tidak boleh sebelum tanggal mulai.', 'error');
          var tg = Number(String(f.target || '').replace(',', '.'));
          if (mode === 'COUNT' && !(tg > 0 && tg <= 1000)) return toast('Isi target jumlah per hari (lebih dari 0).', 'error');
          if (!backendOk('1.9.0')) return;
          var body = { title: title, mode: mode, target: mode === 'COUNT' ? tg : '', start: f.start, deadline: f.deadline || '', notes: f.notes || '' };
          if (isNew) body.employee = who; else body.id = t.id;
          b.disabled = true;
          API.call('saveTask', { task: body }).then(function (r) {
            upsertTask(r.task); closeModal(); toast(isNew ? 'Tugas ditambahkan ✓' : 'Tugas disimpan ✓'); render(); jobsModal(who); loadData(true);
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }
  /** Update progres (tugas progres) atau isi jumlah hari ini (tugas jumlah). */
  function taskProgressModal(id, back) {
    var t = taskById(id);
    if (!t) return toast('Tugas tidak ditemukan. Muat ulang data.', 'error');
    var prog = t.mode === 'PROGRESS', val = prog ? (Number(t.progress) || 0) : 1;
    openModal({
      title: (prog ? 'Update progres' : 'Jumlah hari ini') + ' · <span translate="no">' + esc(t.title) + '</span>',
      body: '<div class="small text-2 mb">' + (prog ? 'Sampai sekarang tugas ini sudah selesai berapa persen?' : 'Berapa yang selesai (selain yang sudah dicatat)? Target ' + fmtN(t.target) + ' per hari · sudah dicatat hari ini: ' + fmtN(taskQtyOn(t, today()))) + '</div>' +
        (prog ? '<div class="row" style="gap:10px"><input type="range" class="grow" min="0" max="100" step="5" value="' + val + '" data-tmv="x" aria-label="Progres tugas"><b class="num" style="width:48px;text-align:right">' + val + '%</b></div>'
          : '<div class="stepper" style="width:150px"><button type="button" data-tmq="x" data-d="-1" aria-label="Kurangi">−</button><input type="number" min="0" max="1000" inputmode="numeric" data-tmv="x" value="1"><button type="button" data-tmq="x" data-d="1" aria-label="Tambah">+</button></div>') +
        '<div class="field mt"><label>Catatan <span class="muted">(opsional)</span></label><input class="input" id="tm-note" maxlength="300" placeholder="Misal: sudah merangkum 5 sumber"></div>',
      foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="tm-ok">' + icon('check') + 'Simpan</button>',
      mount: function (m) {
        bindProgressInputs(m, 'tm', function (k, v) { val = v; });
        $('#tm-ok', m).onclick = function () {
          var b = this; if (b.disabled) return;
          var u = { id: t.id, note: $('#tm-note', m).value };
          if (prog) { if (val === (Number(t.progress) || 0)) return toast('Progres belum berubah.', 'error'); u.progress = val; }
          else { if (!(val > 0)) return toast('Isi jumlah lebih dari 0.', 'error'); u.qty = val; }
          if (!backendOk('1.9.0')) return;
          b.disabled = true;
          API.call('updateTask', { name: isAdmin() ? t.employee : undefined, updates: [u] }).then(function (r) {
            mergeTasks(t.employee, r.tasks); closeModal(); toast('Tersimpan ✓'); render();
            return loadData(true).then(function () { if (back) jobsModal(back); });
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }

  /* ---------- Pertanyaan "ada masalah?" ---------- */
  function myOpenAlerts() { return (D().alerts || []).filter(function (a) { return S.user && a.employee === S.user.name && a.status === 'OPEN'; }); }
  function alertModal(a) {
    var kind = 'OK';
    openModal({
      title: '🤔 Pantauan kerja',
      body: '<div class="notice warn small mb"><b>' + esc(ALERT_TYPE[a.type] || a.type) + '</b> · ' + esc(fmtDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })) + '<br>' + esc(a.detail) + '</div>' +
        '<h3 class="mb">' + esc(a.question) + '</h3>' +
        '<div class="seg mb"><button type="button" class="active" data-ak="OK">👍 Tidak ada masalah</button><button type="button" data-ak="MASALAH">⚠️ Ada kendala</button></div>' +
        '<div class="field"><label id="al-label">Catatan <span class="muted">(opsional)</span></label><textarea class="input" id="al-text" rows="3" placeholder="Misal: menunggu aset dari client, revisi besar, sakit, dll."></textarea></div>' +
        '<div class="xs muted">Jawabanmu dikirim ke manager supaya bisa membantu.</div>',
      foot: '<button class="btn ghost" data-act="modal-close">Nanti</button><button class="btn" id="al-ok">Kirim jawaban</button>',
      mount: function (m) {
        $$('[data-ak]', m).forEach(function (b) { b.onclick = function () { kind = b.dataset.ak; $$('[data-ak]', m).forEach(function (x) { x.classList.toggle('active', x === b); }); $('#al-label', m).innerHTML = kind === 'MASALAH' ? 'Ceritakan kendalanya' : 'Catatan <span class="muted">(opsional)</span>'; }; });
        $('#al-ok', m).onclick = function () {
          var t = $('#al-text', m).value.trim(), b = this;
          if (kind === 'MASALAH' && t.length < 3) return toast('Ceritakan singkat kendalanya.', 'error');
          b.disabled = true;
          API.call('answerAlert', { id: a.id, answerType: kind, answer: t }).then(function (r) {
            var l = D().alerts || []; for (var i = 0; i < l.length; i++) if (l[i].id === a.id) l[i] = r.alert;
            closeModal(); toast('Terima kasih, jawabanmu terkirim ✓'); render();
          }).catch(function (e) { b.disabled = false; handleErr(e); });
        };
      }
    });
  }
  function maybeAskAlerts() {
    if (!watchOn() || !S.data || $('#modal-host').innerHTML || document.querySelector('.comic-backdrop')) return;
    var a = myOpenAlerts().filter(function (x) { return !S._askedAlerts || !S._askedAlerts[x.id]; })[0];
    if (!a) return;
    (S._askedAlerts = S._askedAlerts || {})[a.id] = true;
    alertModal(a);
  }
  function watchView() {
    var list = (D().alerts || []).slice().sort(function (a, b) { return (a.status === 'CLOSED' ? 1 : 0) - (b.status === 'CLOSED' ? 1 : 0) || b.date.localeCompare(a.date); });
    var st = { OPEN: ['st-warning', 'Belum dijawab'], ANSWERED: ['st-good', 'Sudah dijawab'], CLOSED: ['st-none', 'Ditutup'] };
    var rows = list.map(function (a) {
      var s2 = st[a.status] || st.OPEN;
      return '<div class="list-item" style="align-items:flex-start">' + personAvatar(a.employee, 'sm') + '<div class="col grow"><div class="row wrap" style="gap:6px"><b>' + esc(cap(a.employee)) + '</b><span class="badge ' + (a.type === 'DI_ATAS_POLA' ? 'st-none' : 'st-critical') + '">' + esc(ALERT_TYPE[a.type] || a.type) + '</span><span class="badge ' + s2[0] + '">' + s2[1] + '</span><span class="xs muted">' + esc(fmtDate(a.date, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span></div>' +
        '<div class="small text-2">' + esc(a.detail) + '</div>' +
        (a.answerType ? '<div class="small mt-sm">' + (a.answerType === 'MASALAH' ? '⚠️ <b>Ada kendala:</b> ' : '👍 <b>Tidak ada masalah</b>' + (a.answer ? ': ' : '')) + esc(a.answer) + '</div>' : '') +
        (a.adminNote ? '<div class="xs muted mt-sm">Catatan ' + esc(cap(a.closedBy)) + ': ' + esc(a.adminNote) + '</div>' : '') + '</div>' +
        (a.status !== 'CLOSED' ? ed('<button class="btn ghost sm" data-act="close-alert" data-id="' + esc(a.id) + '">' + icon('check') + 'Tindak lanjut & tutup</button>') : '') + '</div>';
    }).join('');
    return '<p class="small muted mb">Saat progres pekerjaan long-form berbeda jauh dari pola biasanya, aplikasi otomatis bertanya ke karyawan: <i>"Apakah ada masalah di pekerjaanmu?"</i>. Jawabannya muncul di sini.</p>' +
      projectsCard() + '<div class="card"><div class="card-head"><h2>Pantauan kerja</h2><span class="sub">60 hari terakhir</span></div>' + (rows ? '<div class="list">' + rows + '</div>' : '<div class="empty">' + icon('check') + '<div>Belum ada yang perlu dipantau.</div></div>') + '</div>';
  }

  function adminConfig() {
    var c = cfg();
    var wd = String(c.WORK_DAYS || '1,2,3,4,5').split(/[,\s]+/).map(Number);
    var dn = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    function sw(name, label, hint) { return '<div class="field"><label class="row between"><span>' + label + '</span><span class="switch"><input type="checkbox" name="' + name + '"' + (/^true$/i.test(String(c[name])) ? ' checked' : '') + '><span></span></span></label>' + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>'; }
    return '<form id="cfg-form" class="grid grid-2"><div class="card"><h2 class="mb">Umum & KPI</h2>' +
      '<div class="field"><label>Nama tim / perusahaan</label><input class="input" name="COMPANY_NAME" value="' + esc(c.COMPANY_NAME || '') + '"></div>' +
      '<div class="field"><label>Hari kerja</label><div class="daycheck">' + dn.map(function (n, i) { return '<label><input type="checkbox" name="wd" value="' + (i + 1) + '"' + (wd.indexOf(i + 1) >= 0 ? ' checked' : '') + '><span>' + n + '</span></label>'; }).join('') + '</div></div>' +
      '<div class="field"><label>Arti kolom TARGET</label><select class="input" name="TARGET_PERIOD">' + [['DAILY', 'Target per hari'], ['WEEKLY', 'Target per minggu'], ['MONTHLY', 'Target per bulan']].map(function (o) { return '<option value="' + o[0] + '"' + (String(c.TARGET_PERIOD).toUpperCase() === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      (c.EVAL_BASIS != null ? '<div class="field"><label>Periode penilaian KPI & absensi</label><select class="input" name="EVAL_BASIS"><option value="PAYDAY"' + (String(c.EVAL_BASIS).toUpperCase() !== 'MONTH' ? ' selected' : '') + '>Per periode gajian tiap orang</option><option value="MONTH"' + (String(c.EVAL_BASIS).toUpperCase() === 'MONTH' ? ' selected' : '') + '>Bulan kalender (tgl 1 s/d akhir bulan)</option></select>' +
        '<div class="hint">Per periode gajian: tiap orang dinilai dari tanggal gajiannya bulan lalu sampai sehari sebelum gajian (tgl 10 → 10 s/d 9, tgl 23 → 23 s/d 22). Berlaku untuk skor KPI, konsistensi, rapor, rekap absensi, dan denda. Yang tanggal gajiannya belum diisi memakai bulan kalender.</div></div>' : '') +
      '<div class="form-row"><div class="field"><label>Bobot output (%)</label><input class="input" type="number" min="0" max="100" name="WEIGHT_OUTPUT" value="' + esc(c.WEIGHT_OUTPUT) + '"></div>' +
      '<div class="field"><label>Bobot disiplin (%)</label><input class="input" type="number" min="0" max="100" name="WEIGHT_DISCIPLINE" value="' + esc(c.WEIGHT_DISCIPLINE) + '"></div></div>' +
      (c.WEIGHT_OUTCOME != null ? '<div class="field"><label>Bobot hasil channel (%)</label><input class="input" type="number" min="0" max="100" name="WEIGHT_OUTCOME" value="' + esc(c.WEIGHT_OUTCOME) + '"><div class="hint">Pertumbuhan views & subscriber vs target bulanan (diatur per channel). 0 = tidak dipakai.</div></div>' : '') +
      (c.WEIGHT_CONSISTENCY != null ? '<div class="field"><label>Bobot konsistensi harian (%)</label><input class="input" type="number" min="0" max="100" name="WEIGHT_CONSISTENCY" value="' + esc(c.WEIGHT_CONSISTENCY) + '"><div class="hint">Hari capai target ÷ hari bertarget. Membedakan yang stabil setiap hari dari yang mengejar di akhir. 0 = tidak dipakai.</div></div>' : '') +
      '<div class="field"><label>Batas isi/ubah laporan mundur (hari)</label><input class="input" type="number" min="0" max="60" name="BACKDATE_DAYS" value="' + esc(c.BACKDATE_DAYS) + '"></div>' +
      sw('EMPLOYEE_SEE_ALL', 'Karyawan bisa melihat KPI & laporan rekan', 'Gaji tetap tersembunyi.') +
      (c.WATCH_ENABLED != null ? sw('WATCH_ENABLED', 'Pantauan kerja', 'Pertanyaan otomatis "ada masalah?" untuk pekerjaan progres proyek. Dimatikan secara bawaan karena hanya menyentuh sedikit orang.') +
        sw('REPORT_DETAIL_ENABLED', 'Isian generate & editing di laporan', 'Isian tambahan di form laporan & presensi pulang. Tidak memengaruhi skor. Dimatikan secara bawaan supaya form lebih ringkas.') : '') +
      (c.REPORT_REVIEW_ENABLED != null ? sw('REPORT_REVIEW_ENABLED', 'Pemeriksaan laporan oleh manager', 'Mati: semua laporan langsung dihitung KPI tanpa perlu diperiksa. Nyala: muncul tombol "sesuai" dan "minta revisi"; laporan yang diminta revisi tidak dihitung sampai diperbaiki.') : '') +
      (((D().admin && D().admin.configRaw) || {}).LOGIN_NAME_LIST != null ? (function () { var raw = D().admin.configRaw; return '<div class="field"><label class="row between"><span>Tampilkan daftar nama di halaman login</span><span class="switch"><input type="checkbox" name="LOGIN_NAME_LIST"' + (/^true$/i.test(String(raw.LOGIN_NAME_LIST)) ? ' checked' : '') + '><span></span></span></label><div class="hint">Lebih aman dimatikan: orang luar tidak bisa melihat daftar karyawan. Karyawan cukup mengetik namanya sekali, lalu perangkat mengingatnya.</div></div>'; })() : '') +
      sw('SYNC_CURRENT_RESULT', 'Isi otomatis kolom CURRENT RESULT di sheet', 'Diisi dari total laporan pada periode target berjalan.') +
      '</div><div class="card"><h2 class="mb">YouTube</h2>' +
      '<div class="field"><label>Sinkron views setiap (jam)</label><input class="input" type="number" min="1" max="24" name="YT_SYNC_HOURS" value="' + esc(c.YT_SYNC_HOURS) + '"><div class="hint">Kuota gratis YouTube API cukup untuk sinkron tiap jam.</div></div>' +
      '<div class="field"><label>Video terbaru yang dipantau per channel</label><input class="input" type="number" min="5" max="500" name="YT_MAX_VIDEOS" value="' + esc(c.YT_MAX_VIDEOS) + '"></div>' +
      '<div class="field"><label>Zona waktu</label><input class="input" name="TIMEZONE" value="' + esc(c.TIMEZONE || 'Asia/Jakarta') + '"></div>' +
      '<div class="row wrap"><button type="button" class="btn ghost" data-act="sync-yt"' + (S.syncing ? ' disabled' : '') + '>' + icon('refresh') + 'Sinkron YouTube sekarang</button></div>' +
      '<div class="divider"></div><div class="small text-2">Versi backend: <b>' + esc(D().backendVersion || '-') + '</b> · Aplikasi: <b>' + esc(APP_VERSION) + '</b></div>' +
      '</div>' + (function () {
        var raw = (D().admin && D().admin.configRaw) || {};
        if (raw.REMINDER_DAYS_BEFORE == null) return '';
        return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">' + icon('bell') + 'Pengingat gajian (khusus admin)</h2><div class="form-row">' +
          '<div class="field"><label>Email penerima (pisahkan koma)</label><input class="input" name="REMINDER_EMAILS" value="' + esc(raw.REMINDER_EMAILS || '') + '" placeholder="nama1@gmail.com, nama2@gmail.com"><div class="hint">Kosong = email pemilik spreadsheet' + ((D().admin.reminderTo || []).length ? ' (' + esc(D().admin.reminderTo.join(', ')) + ')' : '') + '.</div></div>' +
          '<div class="form-row"><div class="field"><label>Kirim H-berapa</label><input class="input" type="number" min="0" max="27" name="REMINDER_DAYS_BEFORE" value="' + esc(raw.REMINDER_DAYS_BEFORE) + '"></div>' +
          '<div class="field"><label>Jam kirim (0–23)</label><input class="input" type="number" min="0" max="23" name="REMINDER_HOUR" value="' + esc(raw.REMINDER_HOUR || 8) + '"></div></div></div></div>';
      })() + (function () {
        var c2 = cfg();
        if (!c2.WORK_START) return '';
        return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">' + icon('clock') + 'Absensi & denda</h2><div class="grid grid-3" style="gap:0 16px">' +
          '<div class="field"><label>Jam masuk</label><input class="input" type="time" name="WORK_START" value="' + esc(c2.WORK_START) + '"></div>' +
          '<div class="field"><label>Jam pulang</label><input class="input" type="time" name="WORK_END" value="' + esc(c2.WORK_END) + '"></div>' +
          '<div class="field"><label>Batas tiba izin cari footage</label><input class="input" type="time" name="FOOTAGE_MAX_TIME" value="' + esc(c2.FOOTAGE_MAX_TIME || '11:00') + '"><div class="hint">Sudah menulis izin & tiba sebelum jam ini = tidak terlambat.</div></div>' +
          '<div class="field"><label>Toleransi terlambat (menit)</label><input class="input" type="number" min="0" max="120" name="LATE_GRACE_MIN" value="' + esc(c2.LATE_GRACE_MIN) + '"></div>' +
          '<div class="field"><label>Batas lupa absen per periode</label><input class="input" type="number" min="0" max="31" name="FORGOT_LIMIT" value="' + esc(c2.FORGOT_LIMIT == null ? 3 : c2.FORGOT_LIMIT) + '"><div class="hint">Presensi yang diinput manager karena lupa absen. Sampai angka ini tanpa denda.</div></div>' +
          '<div class="field"><label>Denda lupa absen sesudah batas (Rp)</label><input class="input" type="number" min="0" step="1000" name="FORGOT_FINE" value="' + esc(c2.FORGOT_FINE == null ? 10000 : c2.FORGOT_FINE) + '"></div>' +
          '<div class="field"><label>Denda per keterlambatan (Rp)</label><input class="input" type="number" min="0" step="1000" name="LATE_FINE" value="' + esc(c2.LATE_FINE) + '"></div>' +
          '<div class="field"><label>Nilai kehadiran saat terlambat (%)</label><input class="input" type="number" min="0" max="100" name="ATTENDANCE_LATE_SCORE" value="' + esc(c2.ATTENDANCE_LATE_SCORE) + '"></div>' +
          '<div class="field"><label>Bobot kehadiran di KPI (%)</label><input class="input" type="number" min="0" max="100" name="WEIGHT_ATTENDANCE" value="' + esc(c2.WEIGHT_ATTENDANCE) + '"></div>' +
          '<div class="field"><label>Absensi mulai dihitung</label><input class="input" type="date" name="ATTENDANCE_START" value="' + esc(c2.ATTENDANCE_START) + '"><div class="hint">Hari sebelum tanggal ini tidak dianggap bolos.</div></div></div></div>';
      })() + (function () {
        var c3 = cfg();
        if (c3.LONGFORM_DAYS == null && c3.GO_LIVE_DATE == null) return '';
        return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">' + icon('trend') + 'Masa uji coba & KPI long-form</h2><div class="grid grid-3" style="gap:0 16px">' +
          '<div class="field"><label>Tanggal resmi mulai (go-live)</label><input class="input" type="date" name="GO_LIVE_DATE" value="' + esc(c3.GO_LIVE_DATE || '') + '"><div class="hint">Data KPI & absensi sebelum tanggal ini = uji coba.</div></div>' +
          '<div class="field"><label>Hari kerja per video long-form</label><input class="input" type="number" min="0.5" step="0.5" name="LONGFORM_DAYS" value="' + esc(c3.LONGFORM_DAYS || 3) + '"><div class="hint">Termasuk thumbnail.</div></div>' +
          '<div class="field"><label>Hari kerja per paket shorts</label><input class="input" type="number" min="0.5" step="0.5" name="SHORTS_DAYS" value="' + esc(c3.SHORTS_DAYS || 1) + '"></div>' +
          '<div class="field"><label>Tanya "ada masalah?" bila progres &lt; … × rata-rata</label><input class="input" type="number" min="0.1" max="1" step="0.1" name="ALERT_LOW_RATIO" value="' + esc(c3.ALERT_LOW_RATIO || 0.5) + '"></div>' +
          '<div class="field"><label>… atau &gt; … × rata-rata</label><input class="input" type="number" min="1.2" max="10" step="0.1" name="ALERT_HIGH_RATIO" value="' + esc(c3.ALERT_HIGH_RATIO || 2) + '"></div></div></div>' +
          '<div class="card danger-zone" style="grid-column:1/-1"><h2 class="mb row">' + icon('trash') + 'Hapus data uji coba</h2><p class="small text-2 mb">Menghapus laporan, absensi (beserta foto), izin, progres, dan pantauan <b>sebelum</b> tanggal di bawah. Data karyawan, channel, gaji, proyek, dan views tidak disentuh. Tidak bisa dibatalkan.</p>' +
          '<div class="row wrap"><input class="input" style="width:auto" type="date" id="purge-before" value="' + esc(c3.GO_LIVE_DATE || '') + '"><input class="input" style="width:180px" id="purge-confirm" placeholder="Ketik HAPUS"><button type="button" class="btn danger" data-act="purge-trial">' + icon('trash') + 'Hapus data uji coba</button></div></div>';
      })() + holidayConfigCard() + jobTypeConfigCard() + geoConfigCard() + milestoneConfigCard() + remindConfigCard() + weeklyConfigCard() + backupConfigCard() +
      '<div style="grid-column:1/-1" class="row"><button type="button" class="btn" data-act="save-config">' + icon('check') + 'Simpan pengaturan</button></div></form>';
  }

  /* =========================================================
     SETTINGS
     ========================================================= */
  function settingsView() {
    var u = S.user;
    var standalone = isStandalone();
    return pageHead('Pengaturan', 'Tema, akun, dan pembaruan aplikasi.') +
      '<div class="grid grid-2"><div class="col" style="gap:16px">' +
      '<div class="card"><h2 class="mb">Tampilan</h2><div class="field"><label>Gaya</label>' + skinPicker() + '</div><div class="field" style="margin-bottom:0"><label>Mode</label><div><div class="seg">' + themeSeg() + '</div></div><p class="xs muted mt-sm">Setiap gaya punya versi terang dan gelap. Pilihan ini hanya berlaku di perangkat ini.</p></div></div>' +
      notifCard() +
      '<div class="card"><h2 class="mb" translate="no">🌐 Bahasa · Language · 언어</h2>' + langSeg(false) + '<p class="xs muted mt-sm">Berlaku di perangkat ini dan tersimpan di akunmu.</p></div>' +
      '<div class="card"><h2 class="mb">Akun</h2><div class="row mb">' + personAvatar(u.name, 'lg') + '<div class="col"><div class="bold">' + esc(cap(u.name)) + '</div><div class="small muted">' + esc(roleLabel(u)) + '</div></div></div>' +
      '<form data-form="pin"><div class="form-row"><div class="field"><label>PIN lama</label><input class="input" name="old" type="password" inputmode="numeric" maxlength="8" required></div>' +
      '<div class="field"><label>PIN baru (4–8 angka)</label><input class="input" name="new" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" required></div></div>' +
      '<button class="btn ghost">Ganti PIN</button></form><div class="divider"></div>' +
      '<button class="btn danger" data-act="logout">' + icon('logout') + 'Keluar</button></div></div>' +
      '<div class="col" style="gap:16px"><div class="card"><h2 class="mb">Aplikasi</h2>' +
      '<div class="list"><div class="list-item"><div class="grow">Versi terpasang</div><b class="num">' + esc(APP_VERSION) + '</b></div>' +
      '<div class="list-item"><div class="grow">Rilis</div><span>' + esc(typeof APP_RELEASE_DATE !== 'undefined' ? fmtDate(APP_RELEASE_DATE, { day: 'numeric', month: 'long', year: 'numeric' }) : '-') + '</span></div>' +
      '<div class="list-item"><div class="grow">Mode</div><span>' + (standalone ? 'Terpasang di perangkat' : 'Browser') + (API.isDemo() ? ' · Demo' : '') + '</span></div></div>' +
      '<div class="row wrap mt">' + (S.update ? '<button class="btn" data-act="apply-update">' + icon('download') + 'Perbarui ke ' + esc(S.update.v) + '</button>' : '<button class="btn ghost" data-act="check-update">' + icon('refresh') + 'Cek pembaruan</button>') +
      helpBtn('update', 'Cara memperbarui') + installButton() + '</div>' +
      (!standalone ? '<div class="mt"><div class="small bold" style="margin-bottom:6px">Cara memasang di perangkat ini</div>' + installGuide() + '</div>' : '') +
      '<div class="divider"></div><h3 class="mb">Catatan rilis ' + esc(APP_VERSION) + '</h3><ul class="small text-2" style="margin:0;padding-left:18px">' + (APP_RELEASE_NOTES || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>' +
      (isAdmin() || API.isDemo() ? '<div class="card"><h2 class="mb">Server</h2>' + (API.isDemo() ? '<p class="small text-2 mb">Sedang memakai data demo (fiktif).</p><button class="btn ghost" data-act="demo-off">Keluar dari mode demo</button>' :
        '<form data-form="server"><div class="field"><label>URL Web App</label><input class="input" name="url" value="' + esc(API.url()) + '"><div class="hint">Hanya untuk perangkat ini. Untuk semua karyawan, ubah API_URL di config.js.</div></div><button class="btn ghost">Simpan</button></form>') + '</div>' : '') +
      '</div></div>';
  }

  /* =========================================================
     EVENTS
     ========================================================= */
  function formData(form) {
    var o = {};
    $$('input,select,textarea', form).forEach(function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') { if (el.name === 'wd') { (o.wd = o.wd || []); if (el.checked) o.wd.push(el.value); } else o[el.name] = el.checked; }
      else o[el.name] = el.value;
    });
    return o;
  }

  var ACT = {
    'modal-close': function () { closeModal(); },
    help: function (el) { openHelp(el.dataset.id); },
    'help-close': function () { closeHelp(); },
    'help-all': function () { closeHelp(); closeModal(); },
    'cycle-theme': function () { var t = theme(); setTheme(t === 'light' ? 'dark' : t === 'dark' ? 'system' : 'light'); toast('Tema: ' + { light: 'Terang', dark: 'Gelap', system: 'Ikuti sistem' }[theme()]); },
    theme: function (el) { setTheme(el.dataset.v); },
    skin: function (el) { setSkin(el.dataset.v); toast('Gaya tampilan: ' + (SKINS.filter(function (x) { return x[0] === skin(); })[0] || SKINS[0])[1]); },
    'demo-on': function () { Store.set('demo', '1'); S.publicInfo = null; S._infoTried = false; render(); },
    'demo-off': function () { Store.set('demo', null); Demo.reset(); S.publicInfo = null; S._infoTried = false; Store.set('cache_public', null); logout(true); },
    logout: function () { confirmBox('Keluar?', 'Kamu perlu login lagi dengan PIN.', 'Keluar').then(function (ok) { if (ok) logout(); }); },
    'apply-update': function () { Updater.apply(); },
    'check-update': function (el) {
      el.disabled = true; el.innerHTML = '<span class="spinner"></span> Memeriksa…';
      Updater.check().then(function (r) {
        if (r === 'found') toast('Pembaruan ditemukan, mengunduh…');
        else if (r === 'nosw') toast('Browser ini tidak mendukung pembaruan otomatis. Muat ulang halaman.');
        else toast('Kamu sudah memakai versi terbaru ✓');
        setTimeout(render, 1600);
      }).catch(function () { toast('Gagal memeriksa pembaruan.', 'error'); render(); });
    },
    install: function () {
      if (!S.installEvt) { openInstallGuide(); return; }
      var evt = S.installEvt;
      try { evt.prompt(); } catch (e) { openInstallGuide(); return; }
      evt.userChoice.then(function (c) { if (c && c.outcome === 'accepted') S.installEvt = null; render(); }).catch(function () { });
    },
    'hide-install': function () { Store.set('hideInstall', '1'); render(); },
    qty: function (el) {
      var f = S.form; if (!f) return;
      f.qty = Math.max(0, (Number(f.qty) || 0) + Number(el.dataset.v));
      var inp = $('[data-f="qty"]'); if (inp) inp.value = f.qty;
      S.dirty = true; saveRepDraft();
    },
    'hard-reload': function () { Store.set('cache_data', null); Store.set('cache_yt', null); location.reload(); },
    'discard-rep-draft': function () { draftClear('rep'); S.form = null; S.dirty = false; S.form = defaultForm(); render(); toast('Draf dibuang.'); },
    'edit-report': function (el) {
      var r = D().reports.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!r) return;
      S.editId = r.id;
      S.form = { employee: r.employee, channel: r.channel, date: r.date, task: r.task, qty: r.qty, links: r.links, notes: r.notes,
        genOn: (Number(r.gen) || 0) > 0, gen: Number(r.gen) || 1, genFor: r.genFor || 'HARI_INI', edit: Number(r.edit) || 0, editPct: r.editPct == null ? '' : r.editPct };
      S.dirty = true;
      if (route().name !== 'report') go('report'); else render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    'cancel-edit': function () { S.editId = null; S.form = null; S.dirty = false; render(); },
    'del-report': function (el) {
      confirmBox('Hapus laporan?', 'Laporan ini akan dihapus dari spreadsheet. KPI akan dihitung ulang.', 'Hapus', true).then(function (ok) {
        if (!ok) return;
        API.call('deleteReport', { id: el.dataset.id }).then(function () {
          D().reports = D().reports.filter(function (x) { return x.id !== el.dataset.id; });
          if (S.editId === el.dataset.id) { S.editId = null; S.form = null; S.dirty = false; }
          toast('Laporan dihapus.'); render(); loadData(true);
        }).catch(handleErr);
      });
    },
    'rep-range': function (el) { S.rep.range = el.dataset.v; render(); },
    'kpi-period': function (el) { S.kpi.period = el.dataset.v; render(); },
    'kpi-div': function (el) { S.kpi.division = el.dataset.v; render(); },
    'kpi-detail': function (el) { kpiDetail(el.dataset.name); },
    'ch-div': function (el) { S.ch.division = el.dataset.v; render(); },
    'ch-mine': function () { S.ch.mine = !S.ch.mine; render(); },
    'vid-sort': function (el) { S.vid.sort = el.dataset.v; render(); },
    'vid-kind': function (el) { S.vid.kind = el.dataset.v; render(); },
    'reload-yt': function () { toast('Memuat data YouTube…'); loadYT(); },
    'rep-rev': function (el) { S.rep.rev = el.dataset.v; S.rep.sample = null; render(); },
    'rep-show-rev': function () { S.rep.rev = 'rev'; S.rep.sample = null; },
    'rep-sample-clear': function () { S.rep.sample = null; render(); },
    'rep-sample': function () {
      var who = S.rep.who || 'ALL', range = KPI.periodRange(S.rep.range, today());
      var pool = D().reports.filter(function (r) { return !r.review && r.date >= range.from && r.date <= range.to && (who === 'ALL' || (who === 'ME' ? r.employee === S.user.name : r.employee === who)); });
      // utamakan laporan yang punya link (bisa dibuka & dicek), lalu acak
      pool = pool.map(function (r) { return [Math.random() + (String(r.links || '').trim() ? 0 : 1), r]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, 5).map(function (x) { return x[1].id; });
      if (!pool.length) return toast('Tidak ada laporan yang belum diperiksa pada rentang ini.');
      S.rep.sample = pool; render();
    },
    'rev-ok': function (el) {
      if (!backendOk('1.16.0', 'Server (Apps Script) belum versi 1.16.0. Deploy backend terbaru dulu.')) return;
      el.disabled = true;
      API.call('reviewReports', { items: [{ id: el.dataset.id, status: 'OK' }] }).then(function () {
        var r = D().reports.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (r) { r.review = 'OK'; r.reviewNote = ''; r.reviewedBy = S.user.name; }
        toast('Ditandai sudah diperiksa ✓'); render();
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'rev-revise': function (el) {
      if (!backendOk('1.16.0', 'Server (Apps Script) belum versi 1.16.0. Deploy backend terbaru dulu.')) return;
      var r = D().reports.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!r) return;
      var c = channelByKey(r.channel);
      openModal({
        title: 'Minta revisi laporan',
        body: '<p class="small text-2 mb">' + esc(cap(r.employee)) + ' · ' + esc(c ? chTitle(c) : r.channel) + ' · ' + esc(fmtDate(r.date)) + ' · ' + fmtN(r.qty) + ' output</p>' +
          '<div class="field"><label>Apa yang perlu direvisi</label><textarea class="input" id="rv-note" rows="3" placeholder="Misal: link tidak bisa dibuka; video ke-3 belum sesuai template; jumlah tidak cocok dengan isi folder"></textarea></div>' +
          '<div class="notice small">Output laporan ini tidak dihitung KPI sampai ' + esc(cap(r.employee)) + ' memperbaikinya. Karyawan melihat catatan ini di Beranda dan di halaman Laporan.</div>',
        foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="rv-send">' + icon('refresh') + 'Minta revisi</button>',
        mount: function (m) {
          $('#rv-send', m).onclick = function () {
            var b = this, note = $('#rv-note', m).value.trim();
            if (note.length < 3) return toast('Tulis apa yang perlu direvisi.', 'error');
            b.disabled = true;
            API.call('reviewReports', { items: [{ id: r.id, status: 'REVISI', note: note }] }).then(function () {
              r.review = 'REVISI'; r.reviewNote = note; r.reviewedBy = S.user.name;
              closeModal(); toast('Revisi diminta. Output laporan ini belum dihitung.'); render();
            }).catch(function (e) { b.disabled = false; handleErr(e); });
          };
        }
      });
    },
    'dup-del': function (el) {
      var c = channelByKey(el.dataset.key);
      if (!c) return;
      confirmBox('Hapus baris ganda "' + c.name + '"?', 'Baris ' + c.row + ' dihapus dari CHANNEL REPORT. Baris utama channel ini tetap ada.', 'Hapus baris', true).then(function (ok) {
        if (!ok) return;
        el.disabled = true;
        API.call('deleteChannel', { channel: { row: c.row, key: c.key } }).then(function () { toast('Baris ganda dihapus ✓'); loadData(); }).catch(function (e) { el.disabled = false; handleErr(e); });
      });
    },
    'ms-open': function (el) {
      if (!backendOk('1.14.0', 'Server (Apps Script) belum versi 1.14.0. Deploy backend terbaru dulu.')) return;
      milestoneModal(el.dataset.key);
    },
    'ms-proof': function (el) {
      el.disabled = true;
      API.call('getMilestoneProof', { key: el.dataset.key }).then(function (r) {
        el.disabled = false;
        openModal({ title: 'Bukti jam tayang', wide: true, body: '<p class="small text-2 mb">Dikirim ' + esc(cap(r.by || '')) + ' pada ' + esc(r.date ? fmtDate(r.date) : '-') + ' · jam tayang yang diisi: <b>' + esc(fmtN(Number(r.watchHours) || 0)) + '</b></p><img class="attach-full" src="data:' + esc(r.mime) + ';base64,' + r.data + '" alt="Tangkapan layar jam tayang YouTube Studio">' });
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'ms-save': function (el) {
      var whEl = $('#ms-wh'), toShorts = !!($('#ms-shorts') && $('#ms-shorts').checked), toLong = !!($('#ms-long') && $('#ms-long').checked);
      var wh = whEl ? String(whEl.value).trim() : '';
      if (wh === '' && !toShorts && !toLong) return toast('Isi jam tayang terbaru.', 'error');
      var pfile = toShorts && $('#ms-proof') && $('#ms-proof').files ? $('#ms-proof').files[0] : null;
      if (toShorts && !pfile && !isAdmin()) return toast('Lampirkan tangkapan layar jam tayang dari YouTube Studio sebagai bukti.', 'error');
      el.disabled = true; el.innerHTML = '<span class="spinner"></span> Menyimpan…';
      (pfile ? compressImage(pfile) : Promise.resolve(null)).then(function (img) {
        return API.call('setChannelMilestone', { key: el.dataset.key, watchHours: wh, toShorts: toShorts, toLongform: toLong, proof: img ? { mime: img.mime, data: img.data } : null });
      }).then(function (r) {
        var c = channelByKey(el.dataset.key);
        if (c) { c.watchHours = r.watchHours; c.phase = r.phase || ''; }
        closeModal();
        toast(toShorts ? 'Channel pindah ke fase Shorts ✓ Target baru berlaku mulai hari ini' : toLong ? 'Channel kembali ke fase long-form ✓' : 'Jam tayang diperbarui ✓');
        render(); loadData(true);
      }).catch(function (e) { el.disabled = false; el.innerHTML = icon('check') + 'Simpan'; handleErr(e); });
    },
    'chg-open': function (el) {
      if (!backendOk('1.13.0', 'Server (Apps Script) belum versi 1.13.0. Deploy backend terbaru dulu.')) return;
      S.chg = null; channelChangeModal(el.dataset.admin ? S.user.name : '');
    },
    'chg-cancel': function (el) {
      el.disabled = true;
      API.call('cancelChannelRequest', { id: el.dataset.id }).then(function () {
        D().channelRequests = chReqs().filter(function (r) { return r.id !== el.dataset.id; });
        toast('Usulan dibatalkan.'); var who = S.chg && S.chg.name; closeModal(); channelChangeModal(who); render();
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'chg-submit': function (el) {
      var st = S.chg; if (!st) return;
      var links = extractLinks(st.text).filter(isChannelLink);
      var stop = Object.keys(st.stop).filter(function (k) { return st.stop[k]; }).map(function (k) { return { key: k, reason: st.stop[k] }; });
      if (!links.length && !stop.length) return toast(st.text.trim() ? 'Tidak ada link channel YouTube yang dikenali.' : 'Belum ada perubahan: tempel link channel baru atau tandai channel yang sudah tidak jalan.', 'error');
      el.disabled = true; el.innerHTML = '<span class="spinner"></span> Mengirim…';
      API.call('submitChannelChanges', { name: st.name === S.user.name ? '' : st.name, add: links, stop: stop, label: st.label }).then(function (r) {
        S.chg = null; closeModal();
        toast(r.added + ' usulan terkirim ✓' + (isAdmin() ? '' : ' Menunggu persetujuan manager'));
        if (isAdmin()) { S.adminTab = 'channels'; if (route().name !== 'admin') go('admin'); }
        loadData(true);
      }).catch(function (e) { el.disabled = false; el.innerHTML = icon('check') + 'Kirim usulan'; handleErr(e); });
    },
    'chreq-apply': function (el) {
      var scope = el.dataset.all ? $('#chreq-card') : el.closest('.chreq-group'), reject = !!el.dataset.reject;
      var items = $$('.chreq-item', scope).filter(function (x) { var c = $('.chreq-chk', x); return c && c.checked; }).map(function (x) {
        var g = function (f) { var i = $('[data-f="' + f + '"]', x); return i ? i.value : undefined; };
        return { id: x.dataset.id, approve: !reject, name: g('name'), label: g('label'), mode: g('mode'), target: g('target') };
      });
      if (!items.length) return toast('Centang minimal satu usulan.', 'error');
      var go2 = function () {
        $$('[data-act="chreq-apply"]').forEach(function (b) { b.disabled = true; });
        el.innerHTML = '<span class="spinner"></span> ' + (reject ? 'Menolak…' : 'Menerapkan…');
        API.call('reviewChannelRequests', { items: items }).then(function (r) {
          var bad = (r.results || []).filter(function (x) { return !x.ok; });
          toast(reject ? items.length + ' usulan ditolak.' : r.applied + ' perubahan channel diterapkan ✓' + (bad.length ? ' · ' + bad.length + ' gagal' : ''), bad.length ? 'error' : '');
          if (bad.length) openModal({ title: 'Sebagian usulan gagal diterapkan', body: '<ul class="small" style="margin:0;padding-left:18px">' + bad.map(function (x) { return '<li>' + esc(cap(x.employee || '')) + ': ' + esc(x.message) + '</li>'; }).join('') + '</ul><p class="small muted mt">Usulan yang gagal tetap ada di daftar. Perbaiki lalu setujui lagi.</p>' });
          loadData(true); if (!reject) loadYT(true);
        }).catch(function (e) { $$('[data-act="chreq-apply"]').forEach(function (b) { b.disabled = false; }); handleErr(e); render(); });
      };
      if (reject) confirmBox('Tolak ' + items.length + ' usulan?', 'Daftar channel karyawan tidak berubah.', 'Tolak', true).then(function (ok) { if (ok) go2(); });
      else go2();
    },
    'sync-yt': function () {
      S.syncing = true; render(); toast('Sinkron YouTube berjalan, bisa 1–2 menit…');
      API.call('syncYouTube').then(function (y) {
        S.syncing = false; S.yt = y; S.hist = {}; Store.setJSON('cache_yt', y); indexYT(); toast('Sinkron YouTube selesai ✓'); render();
      }).catch(function (e) { S.syncing = false; render(); handleErr(e); });
    },
    'admin-tab': function (el, ev) { if (ev) ev.preventDefault(); S.adminTab = el.dataset.v; if (el.dataset.v === 'audit') S.audit = null; if (route().name !== 'admin') go('admin'); else render(); },
    'show-pin': function (el) { var s = $('span', el); s.textContent = s.textContent.indexOf('•') >= 0 ? el.dataset.pin : '••••••'; },
    'edit-emp': function (el) { empModal(el.dataset.name); },
    'save-emp': function (el) {
      var f = formData($('#emp-form'));
      if (!f.name) return toast('Nama wajib diisi.', 'error');
      if (f.pin && !/^\d{4,8}$/.test(f.pin)) return toast('PIN harus 4–8 digit angka.', 'error');
      el.disabled = true;
      API.call('saveEmployee', { employee: { name: f.name, role: f.role, position: f.position, login: f.login, pin: f.login ? f.pin : '', active: f.active, notes: f.notes } }).then(function (res) {
        if (D().admin) D().admin.employees = res.employees;
        closeModal(); toast('Karyawan disimpan ✓'); render(); loadData(true);
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'edit-channel': function (el) { channelModal(el.dataset.key); },
    'check-in': function () { checkInFlow(); },
    'check-out': function () { checkOutFlow(); },
    'edit-todo': function () { todoModal(); },
    'att-detail': function (el) { attDetailModal(el.dataset.name, el.dataset.date); },
    'att-tab': function (el, ev) { if (ev) ev.preventDefault(); S.attTab = el.dataset.v; if (route().name !== 'attendance') go('attendance'); else render(); },
    'pf-type': function (el) { S.pf.type = el.dataset.v; if (S.pf.type !== 'SAKIT') S.pf.attachment = null; render(); },
    'pf-remove-file': function () { S.pf.attachment = null; render(); },
    'hol-add': function () { (S.holRows = S.holRows || []).push({ date: '', name: '' }); render(); },
    'hol-del': function (el) { if (S.holRows) { S.holRows.splice(+el.dataset.i, 1); render(); } },
    'hol-fixed': function () {
      var t = today(), end = KPI.addDays(t, 365), have = {}, n = 0;
      S.holRows = S.holRows || [];
      S.holRows.forEach(function (h) { have[h.date] = 1; });
      [['01-01', 'Tahun Baru'], ['05-01', 'Hari Buruh'], ['06-01', 'Hari Lahir Pancasila'], ['08-17', 'Hari Kemerdekaan'], ['12-25', 'Natal']].forEach(function (x) {
        [+t.slice(0, 4), +t.slice(0, 4) + 1].forEach(function (y) { var d = y + '-' + x[0]; if (d >= t && d <= end && !have[d]) { S.holRows.push({ date: d, name: x[1] }); have[d] = 1; n++; } });
      });
      S.holRows.sort(function (a, b) { return (a.date || '9') < (b.date || '9') ? -1 : 1; });
      toast(n ? n + ' hari libur ditambahkan. Tekan Simpan pengaturan.' : 'Semua libur bertanggal tetap sudah ada di daftar.'); render();
    },
    'jt-add': function () { (S.jtRows = S.jtRows || []).push({ name: '', target: 1 }); render(); },
    'jt-del': function (el) { if (S.jtRows) { S.jtRows.splice(+el.dataset.i, 1); render(); } },
    'pf-swap-add': function () { var f = S.pf; if (!f) return; f.swap = f.swap || []; if (f.swap.length >= 10) return; f.swap.push(nextOffDay(f.swap.length ? f.swap[f.swap.length - 1] : (f.to || f.from))); S.dirty = true; render(); },
    'pf-swap-del': function (el) { if (S.pf && S.pf.swap) { S.pf.swap.splice(+el.dataset.i, 1); render(); } },
    'att-mode': function (el) { S.attMode = el.dataset.v; S.attMonth = ''; render(); },
    'recap-mode': function (el) { S.recapMode = el.dataset.v; S.recapMonth = ''; render(); },
    'pf-footage': function () {
      var t = today();
      S.pf = { type: 'CARI_FOOTAGE', from: t, to: t, time: '', reason: '', name: '', attachment: null };
      S.attTab = 'perm';
      if (route().name !== 'attendance') go('attendance'); else render();
    },
    'view-att': function (el) {
      el.disabled = true;
      API.call('getAttachment', { id: el.dataset.id }).then(function (r) {
        el.disabled = false;
        openModal({ title: 'Surat keterangan', wide: true, body: '<img class="attach-full" src="data:' + esc(r.mime) + ';base64,' + r.data + '" alt="Lampiran surat keterangan">' });
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'review-perm': function (el) {
      var id = el.dataset.id, st = el.dataset.v;
      var p = (D().permissions || []).filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      openModal({
        title: (st === 'APPROVED' ? 'Setujui' : 'Tolak') + ' ' + esc((PERM[p.type] || {}).label || p.type) + ' · ' + esc(cap(p.name)),
        body: '<p class="text-2 mb">' + esc(dateRangeTxt(p)) + (p.reason ? ' · ' + esc(p.reason) : '') + '</p><div class="field"><label>Catatan untuk ' + esc(cap(p.name)) + ' <span class="muted">(opsional)</span></label><input class="input" id="rv-note"></div>',
        foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn ' + (st === 'APPROVED' ? '' : 'danger') + '" id="rv-ok">' + (st === 'APPROVED' ? 'Setujui' : 'Tolak') + '</button>',
        mount: function (m) {
          $('#rv-ok', m).onclick = function () {
            var b = this; b.disabled = true;
            API.call('reviewPermission', { id: id, status: st, note: $('#rv-note', m).value }).then(function (r) {
              var list = D().permissions;
              for (var i = 0; i < list.length; i++) if (list[i].id === id) list[i] = r.permission;
              closeModal(); toast(st === 'APPROVED' ? 'Izin disetujui ✓' : 'Izin ditolak'); render();
            }).catch(function (e) { b.disabled = false; handleErr(e); });
          };
        }
      });
    },
    'cancel-perm': function (el) {
      confirmBox('Batalkan pengajuan?', 'Pengajuan izin ini akan dihapus.', 'Batalkan', true).then(function (ok) {
        if (!ok) return;
        API.call('cancelPermission', { id: el.dataset.id }).then(function () {
          D().permissions = (D().permissions || []).filter(function (x) { return x.id !== el.dataset.id; });
          toast('Pengajuan dibatalkan.'); render();
        }).catch(handleErr);
      });
    },
    'edit-att': function (el) { attEditModal(el.dataset.name, el.dataset.date); },
    'att-days': function (el) { attDaysModal(el.dataset.name, el.dataset.from, el.dataset.to); },
    'save-att': function (el) {
      var f = formData($('#att-form'));
      var name = el.dataset.name || f.name;
      if (!f.in) return toast('Jam masuk wajib diisi.', 'error');
      if (f.out && f.out < f.in) return toast('Jam pulang tidak boleh sebelum jam masuk.', 'error');
      if (f.otFor && !f.otBy) return toast('Isi lembur atas perintah siapa.', 'error');
      el.disabled = true;
      API.call('setAttendance', { record: { name: name, date: f.date, in: f.in, out: f.out, otFor: f.otFor, otBy: f.otBy, notes: f.notes, forgot: !!f.forgot } }).then(function (r) {
        upsertAtt(r.record); closeModal(); toast('Presensi disimpan ✓'); render();
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'del-att': function (el) {
      var f = formData($('#att-form'));
      confirmBox('Hapus presensi?', 'Data presensi ' + esc(cap(el.dataset.name)) + ' tanggal ' + esc(fmtDate(f.date)) + ' akan dihapus.', 'Hapus', true).then(function (ok) {
        if (!ok) return;
        API.call('setAttendance', { record: { name: el.dataset.name, date: f.date, remove: true } }).then(function () {
          D().attendance = (D().attendance || []).filter(function (a) { return !(a.name === el.dataset.name && a.date === f.date); });
          toast('Presensi dihapus.'); render();
        }).catch(handleErr);
      });
    },
    'toggle-pin': function (el) {
      var i = $('#pin-input'); if (!i) return;
      i.type = i.type === 'password' ? 'text' : 'password';
      el.setAttribute('aria-label', i.type === 'password' ? 'Tampilkan PIN' : 'Sembunyikan PIN');
      i.focus();
    },
    'edit-pay': function (el) { payModal(el.dataset.row, el.dataset.cat); },
    'save-pay': function (el) {
      var f = formData($('#pay-form'));
      if (!String(f.name || '').trim()) return toast('Nama / keterangan wajib diisi.', 'error');
      if (!parseMoney(f.amount)) return toast('Nominal wajib diisi.', 'error');
      if (!(+f.day >= 1 && +f.day <= 31)) return toast('Tanggal harus 1–31.', 'error');
      el.disabled = true;
      API.call('savePayrollItem', { item: { row: f.row, name: f.name, category: f.category, amount: parseMoney(f.amount), day: +f.day, active: f.active, notes: f.notes } }).then(function (res) {
        if (D().admin) D().admin.payroll = res.payroll;
        closeModal(); toast('Tersimpan ke sheet PAYROLL ✓'); render();
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'del-pay': function (el) {
      var x = payrollAll().filter(function (p) { return p.source === 'PAYROLL' && String(p.row) === el.dataset.row; })[0];
      if (!x) return;
      confirmBox('Hapus ' + (x.category === 'BIAYA' ? x.name : cap(x.name)) + '?', 'Baris ini akan dihapus dari sheet PAYROLL dan tidak lagi diingatkan.', 'Hapus', true).then(function (ok) {
        if (!ok) return;
        API.call('deletePayrollItem', { row: x.row, name: x.name }).then(function (res) {
          if (D().admin) D().admin.payroll = res.payroll;
          toast('Dihapus.'); render();
        }).catch(handleErr);
      });
    },
    'test-reminder': function (el) {
      el.disabled = true;
      API.call('sendReminderTest').then(function (r) { el.disabled = false; toast('Email tes terkirim ke ' + r.to.join(', ') + ' ✓'); })
        .catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'enable-notif': function () {
      if (!notifSupported()) return toast('Browser ini tidak mendukung notifikasi.', 'error');
      Notification.requestPermission().then(function (p) {
        if (p === 'granted') {
          showDeviceNotification('Notifikasi aktif ✓', 'Kamu akan diingatkan H-' + reminderDays() + ' sebelum setiap tanggal gajian saat membuka aplikasi.', 'notif-test');
          toast('Notifikasi aktif di perangkat ini ✓');
        } else toast('Izin notifikasi tidak diberikan.', 'error');
        render();
      });
    },
    'save-channel': function (el) {
      var f = formData($('#ch-form'));
      if (!String(f.name || '').trim()) return toast('Nama channel wajib diisi.', 'error');
      var key = el.dataset.key;
      el.disabled = true;
      var p;
      if (key) {
        var c = channelByKey(key);
        p = API.call('updateChannel', { channel: { row: c.row, key: c.key, fields: f } });
      } else p = API.call('addChannel', { channel: f });
      p.then(function () {
        closeModal(); toast('Tersimpan ke spreadsheet ✓');
        if (key && f.name.trim() !== key) go('channels');
        loadData();
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'save-config': function (el) {
      var f = formData($('#cfg-form'));
      if (!f.wd || !f.wd.length) return toast('Pilih minimal 1 hari kerja.', 'error');
      var conf = {
        COMPANY_NAME: f.COMPANY_NAME, WORK_DAYS: f.wd.join(','), TARGET_PERIOD: f.TARGET_PERIOD, WEIGHT_OUTPUT: f.WEIGHT_OUTPUT,
        WEIGHT_DISCIPLINE: f.WEIGHT_DISCIPLINE, BACKDATE_DAYS: f.BACKDATE_DAYS, EMPLOYEE_SEE_ALL: f.EMPLOYEE_SEE_ALL ? 'TRUE' : 'FALSE',
        SYNC_CURRENT_RESULT: f.SYNC_CURRENT_RESULT ? 'TRUE' : 'FALSE', YT_SYNC_HOURS: f.YT_SYNC_HOURS, YT_MAX_VIDEOS: f.YT_MAX_VIDEOS, TIMEZONE: f.TIMEZONE
      };
      if ($('[name=LOGIN_NAME_LIST]')) conf.LOGIN_NAME_LIST = f.LOGIN_NAME_LIST ? 'TRUE' : 'FALSE';
      if (f.GO_LIVE_DATE !== undefined) {
        conf.GO_LIVE_DATE = f.GO_LIVE_DATE; conf.LONGFORM_DAYS = f.LONGFORM_DAYS; conf.SHORTS_DAYS = f.SHORTS_DAYS;
        conf.ALERT_LOW_RATIO = f.ALERT_LOW_RATIO; conf.ALERT_HIGH_RATIO = f.ALERT_HIGH_RATIO;
      }
      if (f.WORK_START !== undefined) {
        if (!/^\d{2}:\d{2}$/.test(f.WORK_START)) return toast('Isi jam masuk (contoh 09:00).', 'error');
        if (!/^\d{2}:\d{2}$/.test(f.WORK_END)) return toast('Isi jam pulang (contoh 17:00).', 'error');
        if (f.WORK_END <= f.WORK_START) return toast('Jam pulang harus sesudah jam masuk.', 'error');
        conf.WORK_START = f.WORK_START; conf.WORK_END = f.WORK_END; conf.LATE_GRACE_MIN = f.LATE_GRACE_MIN; conf.LATE_FINE = f.LATE_FINE;
        conf.ATTENDANCE_LATE_SCORE = f.ATTENDANCE_LATE_SCORE; conf.WEIGHT_ATTENDANCE = f.WEIGHT_ATTENDANCE; conf.ATTENDANCE_START = f.ATTENDANCE_START;
        if (f.FORGOT_LIMIT !== undefined) { conf.FORGOT_LIMIT = f.FORGOT_LIMIT; conf.FORGOT_FINE = f.FORGOT_FINE; }
        if (f.FOOTAGE_MAX_TIME !== undefined) {
          if (!/^\d{2}:\d{2}$/.test(f.FOOTAGE_MAX_TIME) || f.FOOTAGE_MAX_TIME <= f.WORK_START) return toast('Batas cari footage harus sesudah jam masuk (contoh 11:00).', 'error');
          conf.FOOTAGE_MAX_TIME = f.FOOTAGE_MAX_TIME;
        }
      }
      if (f.WEIGHT_OUTCOME !== undefined) conf.WEIGHT_OUTCOME = f.WEIGHT_OUTCOME;
      if (f.WEIGHT_CONSISTENCY !== undefined) conf.WEIGHT_CONSISTENCY = f.WEIGHT_CONSISTENCY;
      if (f.EVAL_BASIS !== undefined) conf.EVAL_BASIS = f.EVAL_BASIS;
      if (f.HOLIDAYS_ON !== undefined && S.holRows) {
        var badH = S.holRows.filter(function (h) { return !/^\d{4}-\d{2}-\d{2}$/.test(h.date || ''); });
        if (badH.length) return toast('Isi tanggal untuk setiap hari libur (atau hapus barisnya).', 'error');
        conf.HOLIDAYS = S.holRows.map(function (h) { return h.date + ':' + String(h.name || '').replace(/[;:\n]/g, ' ').trim(); }).join('; ');
      }
      if (f.JOB_TYPES_ON !== undefined && S.jtRows) {
        var badJ = S.jtRows.filter(function (j) { return !String(j.name || '').trim() || !(Number(j.target) >= 0); });
        if (badJ.length) return toast('Isi nama & target untuk setiap jenis pekerjaan (atau hapus barisnya).', 'error');
        conf.JOB_TYPES = S.jtRows.map(function (j) { return String(j.name).replace(/[;:\n]/g, ' ').trim() + ':' + Number(j.target); }).join('; ');
      }
      if (f.WATCH_ENABLED !== undefined) { conf.WATCH_ENABLED = f.WATCH_ENABLED ? 'TRUE' : 'FALSE'; conf.REPORT_DETAIL_ENABLED = f.REPORT_DETAIL_ENABLED ? 'TRUE' : 'FALSE'; if (cfg().REPORT_REVIEW_ENABLED != null) conf.REPORT_REVIEW_ENABLED = f.REPORT_REVIEW_ENABLED ? 'TRUE' : 'FALSE'; }
      S.holRows = null; S.jtRows = null;
      if (f.WATCH_HOURS_GOAL !== undefined) {
        if (!(+f.WATCH_HOURS_GOAL > 0 && +f.SUBS_GOAL > 0 && +f.SHORTS_PER_CHANNEL > 0 && +f.SHORTS_PUBLISH_MAX > 0)) return toast('Isi angka milestone & target Shorts (lebih dari 0).', 'error');
        conf.WATCH_HOURS_GOAL = f.WATCH_HOURS_GOAL; conf.SUBS_GOAL = f.SUBS_GOAL; conf.SHORTS_PER_CHANNEL = f.SHORTS_PER_CHANNEL; conf.SHORTS_PUBLISH_MAX = f.SHORTS_PUBLISH_MAX; conf.SWAP_REMINDER_HOUR = f.SWAP_REMINDER_HOUR;
      }
      if (f.REPORT_REMINDER_HOUR !== undefined) {
        var dg = String(f.DAILY_DIGEST_TO || '').split(/[,;\s]+/).filter(Boolean);
        var badDg = dg.filter(function (x) { return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
        if (badDg.length) return toast('Email tidak valid: ' + badDg.join(', '), 'error');
        conf.REPORT_REMINDER_ENABLED = f.REPORT_REMINDER_ENABLED ? 'TRUE' : 'FALSE'; conf.REPORT_REMINDER_HOUR = f.REPORT_REMINDER_HOUR;
        conf.DAILY_DIGEST_ENABLED = f.DAILY_DIGEST_ENABLED ? 'TRUE' : 'FALSE'; conf.DAILY_DIGEST_HOUR = f.DAILY_DIGEST_HOUR; conf.DAILY_DIGEST_TO = dg.join(', ');
      }
      if (f.GEO_MODE !== undefined) {
        var la = String(f.OFFICE_LAT || '').trim().replace(',', '.'), lo = String(f.OFFICE_LNG || '').trim().replace(',', '.');
        if ((la || lo) && !(isFinite(+la) && isFinite(+lo) && la !== '' && lo !== '' && Math.abs(+la) <= 90 && Math.abs(+lo) <= 180)) return toast('Koordinat kantor tidak valid.', 'error');
        if (!(+f.OFFICE_RADIUS_M >= 20)) return toast('Radius kantor minimal 20 meter.', 'error');
        conf.GEO_MODE = f.GEO_MODE; conf.OFFICE_LAT = la; conf.OFFICE_LNG = lo; conf.OFFICE_RADIUS_M = f.OFFICE_RADIUS_M; conf.GEO_MAX_ACCURACY_M = f.GEO_MAX_ACCURACY_M;
      }
      if (f.WEEKLY_REPORT_DAY !== undefined) {
        var wk = wkCollect().filter(function (x) { return x.email; });
        var badWk = wk.filter(function (x) { return !/^[^@\s:]+@[^@\s:]+\.[^@\s:]+$/.test(x.email); });
        if (badWk.length) return toast('Email tidak valid: ' + badWk.map(function (x) { return x.email; }).join(', '), 'error');
        conf.WEEKLY_REPORT_TO = wk.map(function (x) { return x.email + ':' + x.lang; }).join(', ');
        conf.WEEKLY_REPORT_ENABLED = f.WEEKLY_REPORT_ENABLED ? 'TRUE' : 'FALSE'; conf.WEEKLY_REPORT_DAY = f.WEEKLY_REPORT_DAY; conf.WEEKLY_REPORT_HOUR = f.WEEKLY_REPORT_HOUR;
      }
      if (f.BACKUP_KEEP !== undefined) { conf.BACKUP_ENABLED = f.BACKUP_ENABLED ? 'TRUE' : 'FALSE'; conf.BACKUP_KEEP = f.BACKUP_KEEP; }
      if (f.REMINDER_DAYS_BEFORE !== undefined) {
        var bad = String(f.REMINDER_EMAILS || '').split(/[,;\s]+/).filter(function (x) { return x && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
        if (bad.length) return toast('Email tidak valid: ' + bad.join(', '), 'error');
        conf.REMINDER_EMAILS = f.REMINDER_EMAILS; conf.REMINDER_DAYS_BEFORE = f.REMINDER_DAYS_BEFORE; conf.REMINDER_HOUR = f.REMINDER_HOUR;
      }
      el.disabled = true;
      API.call('saveConfig', { config: conf }).then(function () { toast('Pengaturan disimpan ✓'); loadData(); })
        .catch(function (e) { el.disabled = false; handleErr(e); });
    }
  };

  Object.assign(ACT, {
    'save-emp2': function (el) {
      var f = formData($('#emp-form'));
      if (!String(f.name || '').trim()) return toast('Nama wajib diisi.', 'error');
      if (f.pin && !/^\d{4,8}$/.test(f.pin)) return toast('PIN harus 4–8 digit angka.', 'error');
      var emp = { name: f.name, role: f.role, position: f.position, login: f.login, pin: f.login ? f.pin : '', active: true, notes: f.notes, lastDay: f.lastDay || '', lang: f.lang || '' };
      if (f.email !== undefined && (D().backendVersion === 'demo' || API.isDemo() || cmpVer(D().backendVersion || '0', '1.12.0') >= 0)) {
        if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(f.email).trim())) return toast('Alamat email tidak valid.', 'error');
        emp.email = String(f.email || '').trim();
      }
      if (f.salAmount || f.salDay) {
        if (!parseMoney(f.salAmount) || !(+f.salDay >= 1 && +f.salDay <= 31)) return toast('Isi nominal gaji & tanggal gajian (1–31).', 'error');
        emp.salary = { amount: parseMoney(f.salAmount), day: +f.salDay, note: f.salNote };
      }
      if (emp.lastDay && emp.lastDay < today()) return toast('Hari kerja terakhir sudah lewat. Pakai tombol "Keluarkan sekarang".', 'error');
      el.disabled = true;
      API.call('saveEmployee', { employee: emp }).then(function () { closeModal(); toast('Data ' + cap(f.name) + ' tersimpan ✓'); loadData(); })
        .catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'rename-emp': function (el) { renameModal(el.dataset.name); },
    'archive-emp': function (el) { archiveModal(el.dataset.name); },
    'restore-emp': function (el) {
      confirmBox('Pulihkan ' + cap(el.dataset.name) + '?', 'Karyawan aktif kembali dan bisa login. Atur ulang channel & gajinya bila perlu.', 'Pulihkan').then(function (ok) {
        if (ok) API.call('restoreEmployee', { name: el.dataset.name }).then(function () { toast('Dipulihkan ✓'); loadData(); }).catch(handleErr);
      });
    },
    'delete-emp': function (el) {
      confirmBox('Hapus permanen ' + cap(el.dataset.name) + '?', 'Nama & data gajinya dihapus dari daftar karyawan. Riwayat laporan & absensi tetap tersimpan di spreadsheet. Tidak bisa dibatalkan.', 'Hapus permanen', true).then(function (ok) {
        if (ok) API.call('deleteEmployee', { name: el.dataset.name }).then(function () { toast('Dihapus ✓'); loadData(); }).catch(handleErr);
      });
    },
    'save-channel2': function (el) {
      var f = formData($('#ch-form')), st = S.chTeam;
      if (!String(f.name || '').trim()) return toast('Nama channel wajib diisi.', 'error');
      var key = el.dataset.key, c = key ? channelByKey(key) : null;
      if (key && !c) return toast('Channel ini sudah berubah / terhapus. Muat ulang data lalu coba lagi.', 'error');
      if (!c && D().channels.some(function (x) { return x.key.toUpperCase() === f.name.replace(/\s+/g, ' ').trim().toUpperCase(); })) return toast('Channel dengan nama ini sudah ada.', 'error');
      var bv = D().backendVersion;
      if (!API.isDemo() && bv && bv !== 'demo' && cmpVer(bv, '1.8.0') < 0) return toast('Server (Apps Script) masih versi ' + bv + '. Deploy backend 1.8.0 dulu, baru pembagian tugas bisa disimpan.', 'error');
      var members = [], bad = null;
      (st ? st.order : []).forEach(function (n) {
        var x = st.map[n], label = String(x.label || '').trim();
        if (x.mode === 'PROGRESS') { members.push({ name: n, label: label, mode: 'PROGRESS', target: '' }); return; }
        var raw = String(x.target == null ? '' : x.target).replace(',', '.').trim(), t = Number(raw);
        if (!bad && raw === '') bad = 'Isi target per ' + periodWord() + ' untuk ' + cap(n) + '.';
        else if (!bad && (!isFinite(t) || t < 0 || t > 1000)) bad = 'Target ' + cap(n) + ' tidak valid (0–1000).';
        members.push({ name: n, label: label, mode: 'COUNT', target: t });
      });
      if (bad) return toast(bad, 'error');
      var fields = { name: f.name.trim(), type: f.type, link: String(f.link || '').trim(), indicator: f.indicator, notes: f.notes, minDuration: f.minDuration, members: members };
      if (f.targetViews !== undefined) { fields.targetViews = parseMoney(f.targetViews) || ''; fields.targetSubs = parseMoney(f.targetSubs) || ''; }
      if (fields.link && !/^https?:\/\/(www\.|m\.)?youtu/i.test(fields.link)) return toast('Link harus link channel YouTube (https://youtube.com/...).', 'error');
      var linkChanged = fields.link && (!c || c.link !== fields.link);
      if (el.disabled) return;
      el.disabled = true;
      (c ? API.call('updateChannel', { channel: { row: c.row, key: c.key, fields: fields } }) : API.call('addChannel', { channel: fields })).then(function () {
        closeModal(); toast('Channel tersimpan ✓');
        if (c && fields.name !== c.key) go('admin');
        loadData();
        if (linkChanged) {
          toast('Mengambil data views untuk channel ini…');
          API.call('syncYouTube').then(function (y) { S.yt = y; S.hist = {}; Store.setJSON('cache_yt', y); indexYT(); render(); toast('Data YouTube diperbarui ✓'); }).catch(function () { });
        }
      }).catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'delete-channel': function (el) {
      var c = channelByKey(el.dataset.key); if (!c) return;
      confirmBox('Hapus channel ' + chTitle(c) + '?', 'Baris channel dihapus dari CHANNEL REPORT dan tidak dipantau lagi. Laporan lama tetap tersimpan.', 'Hapus channel', true).then(function (ok) {
        if (ok) API.call('deleteChannel', { channel: { row: c.row, key: c.key } }).then(function () { toast('Channel dihapus ✓'); loadData(); }).catch(handleErr);
      });
    },
    'transfer-modal': function () { transferModal(); },
    'cancel-schedule': function (el) {
      confirmBox('Batalkan jadwal?', 'Perubahan terjadwal ini tidak akan dijalankan.', 'Batalkan jadwal', true).then(function (ok) {
        if (ok) API.call('cancelSchedule', { id: el.dataset.id }).then(function () { toast('Jadwal dibatalkan.'); loadData(); }).catch(handleErr);
      });
    },
    'reload-audit': function () { S.audit = null; render(); },
    'project-new': function (el) { projectModal(null, el && el.dataset.ch); },
    'project-edit': function (el) { projectModal(el.dataset.id); },
    'project-progress': function (el) { progressModal(el.dataset.id); },
    'close-alert': function (el) {
      var id = el.dataset.id;
      openModal({
        title: 'Tindak lanjut pantauan', body: '<div class="field"><label>Catatan untuk karyawan / tim</label><input class="input" id="ca-note" placeholder="Misal: deadline diundur, sudah dibantu rekan"></div>',
        foot: '<button class="btn ghost" data-act="modal-close">Batal</button><button class="btn" id="ca-ok">Simpan & tutup</button>',
        mount: function (m) {
          $('#ca-ok', m).onclick = function () {
            var b = this; b.disabled = true;
            API.call('closeAlert', { id: id, note: $('#ca-note', m).value }).then(function (r) {
              var l = D().alerts || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) l[i] = r.alert;
              closeModal(); toast('Pantauan ditutup ✓'); render();
            }).catch(function (e) { b.disabled = false; handleErr(e); });
          };
        }
      });
    },
    'purge-trial': function (el) {
      var before = $('#purge-before').value, conf = $('#purge-confirm').value.trim();
      if (conf.toUpperCase() !== 'HAPUS') return toast('Ketik HAPUS di kolom konfirmasi.', 'error');
      confirmBox('Hapus semua data uji coba?', 'Semua laporan, absensi, izin, progres & pantauan sebelum ' + fmtDate(before, { day: 'numeric', month: 'long', year: 'numeric' }) + ' akan dihapus permanen.', 'Ya, hapus', true).then(function (ok) {
        if (!ok) return;
        el.disabled = true;
        API.call('purgeTrialData', { before: before, confirm: conf }).then(function (r) {
          el.disabled = false;
          toast('Terhapus: ' + r.laporan + ' laporan, ' + r.absensi + ' absensi, ' + r.izin + ' izin, ' + r.progres + ' progres ✓');
          loadData();
        }).catch(function (e) { el.disabled = false; handleErr(e); });
      });
    }
  });


  /* =========================================================
     1.6 — LOKASI PRESENSI (GPS)
     ========================================================= */
  function geoCfgC() {
    var c = cfg();
    var lat = parseFloat(String(c.OFFICE_LAT == null ? '' : c.OFFICE_LAT).replace(',', '.')), lng = parseFloat(String(c.OFFICE_LNG == null ? '' : c.OFFICE_LNG).replace(',', '.'));
    var mode = String(c.GEO_MODE || 'OFF').toUpperCase();
    if (['OFF', 'LOG', 'STRICT'].indexOf(mode) < 0) mode = 'OFF';
    var has = isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
    return { mode: mode, lat: lat, lng: lng, has: has, active: mode !== 'OFF' && has, radius: Math.max(20, Number(c.OFFICE_RADIUS_M) || 150), maxAcc: Math.max(50, Number(c.GEO_MAX_ACCURACY_M) || 1000) };
  }
  function distM(lat1, lng1, lat2, lng2) {
    var R = 6371000, r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function fmtDist(m) { return m >= 1000 ? fmtN(Math.round(m / 100) / 10) + ' km' : Math.round(m) + ' m'; }
  function dinasToday() {
    var t = today(), me = S.user && S.user.name;
    return permsOf(me).some(function (p) { return p.type === 'DINAS_LUAR' && p.status === 'APPROVED' && p.from <= t && (p.to || p.from) >= t; });
  }
  function geoEval(geo) {
    var g = geoCfgC();
    if (!g.active) return { state: 'off', ok: true };
    if (dinasToday()) return { state: 'dinas', ok: true };
    if (!geo) return { state: 'none', ok: g.mode !== 'STRICT' };
    var d = distM(g.lat, g.lng, geo.lat, geo.lng), acc = Number(geo.acc) || 0;
    if (acc > g.maxAcc) return { state: 'weak', ok: g.mode !== 'STRICT', dist: d, acc: acc };
    var inside = d - Math.min(acc, 100) <= g.radius;
    return { state: inside ? 'in' : 'out', ok: inside || g.mode !== 'STRICT', dist: d, acc: acc };
  }
  function locate(cb) {
    if (!navigator.geolocation) return cb({ code: 0 });
    navigator.geolocation.getCurrentPosition(function (p) {
      cb(null, { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) });
    }, function (err) { cb(err || { code: 0 }); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }
  /** Status lokasi di form presensi masuk. */
  function renderCiGeo(m) {
    var box = $('#ci-geo', m); if (!box || !S.ci) return;
    var g = geoCfgC();
    if (!g.active) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    var retry = '<button type="button" class="btn ghost sm" id="ci-geo-retry">' + icon('refresh') + 'Ambil ulang lokasi</button>';
    var html, cls = '';
    if (S.ci.geoState === 'loading') html = '<span class="spinner"></span> <span>Mengambil lokasi…</span>';
    else {
      var ev = geoEval(S.ci.geo);
      if (S.ci.geoState === 'err' && ev.state !== 'dinas') {
        cls = g.mode === 'STRICT' ? 'warn' : '';
        html = (S.ci.geoErr === 1 ? '<b>Akses lokasi ditolak.</b> <span>Izinkan lokasi: klik ikon 🔒 di sebelah alamat web → Lokasi → Izinkan, lalu tekan "Ambil ulang lokasi".</span>' +
            (isDesktop() ? '' : '<div class="xs">Di HP: nyalakan Lokasi/GPS, lalu Pengaturan → Aplikasi → Chrome (atau Safari) → Izin → Lokasi → Izinkan.</div>')
          : '<b>Lokasi tidak bisa didapat.</b> <span>Nyalakan GPS / Wi-Fi. Di PC Windows: Settings → Privacy & security → Location → On.</span>') +
          (g.mode === 'STRICT' ? ' <span>Presensi masuk membutuhkan lokasi.</span>' : '') + '<div class="mt-sm">' + retry + '</div>';
      } else if (ev.state === 'dinas') { cls = 'ok'; html = '📍 <b>Dinas luar / WFH disetujui</b> <span>— lokasi tidak dibatasi hari ini.</span>'; }
      else if (ev.state === 'in') { cls = 'ok'; html = '📍 <b>Di area kantor</b> <span class="muted">(±' + esc(fmtDist(ev.dist)) + ')</span>'; }
      else if (ev.state === 'weak') { cls = 'warn'; html = '📍 <b>Lokasi kurang akurat</b> <span class="muted">(±' + esc(fmtDist(ev.acc)) + ')</span><div class="small">Nyalakan GPS / Wi-Fi, tunggu sebentar, lalu ambil ulang lokasi.</div><div class="mt-sm">' + retry + '</div>'; }
      else if (ev.state === 'out') {
        cls = g.mode === 'STRICT' ? 'warn' : '';
        html = '📍 <b>Di luar area kantor</b> <span class="muted">(±' + esc(fmtDist(ev.dist)) + ' · ' + esc(fmtDist(g.radius)) + ')</span><div class="small">' +
          (g.mode === 'STRICT' ? 'Presensi masuk hanya bisa di kantor. Bekerja di luar kantor? Ajukan izin "Dinas luar / WFH".' : 'Tetap bisa presensi, tetapi tercatat di luar kantor.') + '</div><div class="mt-sm">' + retry + '</div>';
      } else html = '<span class="spinner"></span> <span>Mengambil lokasi…</span>';
    }
    box.className = 'ci-geo ' + cls;
    box.innerHTML = html;
    var b = $('#ci-geo-retry', box);
    if (b) b.onclick = function () { getCiGeo(m); };
  }
  function getCiGeo(m) {
    if (!S.ci) return;
    if (!geoCfgC().active) { renderCiGeo(m); return; }
    S.ci.geoState = 'loading'; S.ci.geoErr = 0; renderCiGeo(m); updateCiSubmit(m);
    locate(function (err, pos) {
      if (!S.ci) return;
      if (err) { S.ci.geoState = 'err'; S.ci.geoErr = err.code || 0; S.ci.geo = null; }
      else { S.ci.geoState = 'ok'; S.ci.geo = pos; }
      renderCiGeo(m); updateCiSubmit(m);
    });
  }
  function geoBadge(rec) {
    var st = rec && rec.geo;
    if (!st || st === 'OFF') return '';
    if (st === 'IN') return '<span class="badge st-good" title="' + esc(rec.dist !== '' && rec.dist != null ? '±' + fmtDist(rec.dist) : '') + '">📍 Di kantor</span>';
    if (st === 'OUT') return '<span class="badge st-critical">📍 ±' + esc(fmtDist(rec.dist || 0)) + '</span>';
    if (st === 'DINAS') return '<span class="badge st-none">📍 Dinas luar</span>';
    if (st === 'WEAK') return '<span class="badge st-warning">📍 Lokasi lemah</span>';
    return '<span class="badge st-warning">📍 Tanpa lokasi</span>';
  }

  /* =========================================================
     1.6 — BAHASA
     ========================================================= */
  function langSeg(small) {
    var cur = I18N.lang();
    return '<div class="seg lang-seg" translate="no">' + I18N.LANGS.map(function (l) {
      return '<button type="button" class="' + (cur === l[0] ? 'active' : '') + '" data-act="set-lang" data-v="' + l[0] + '" title="' + esc(l[1]) + '">' + (small ? l[2] : esc(l[1])) + '</button>';
    }).join('') + '</div>';
  }
  function setLang(l) {
    if (!l || l === I18N.lang()) return;
    I18N.set(l);
    Store.set('langChosen', '1');
    var done = false, go2 = function () { if (done) return; done = true; location.reload(); };
    if (S.token) API.call('setLang', { lang: l }).then(go2, go2); else go2();
    setTimeout(go2, 1500);
  }
  /** Ikuti bahasa akun (mis. Mr. Kim = 한국어) bila perangkat ini belum pernah memilih bahasa. */
  function adoptUserLang(u) {
    if (!u || !u.lang || Store.get('langChosen') || u.lang === I18N.lang()) return false;
    I18N.set(u.lang); Store.set('langChosen', '1');
    location.reload();
    return true;
  }

  /* =========================================================
     1.6 — HASIL CHANNEL (target views / subscriber per bulan)
     ========================================================= */
  function hasOutcomeTarget(c) { return !!c && ((Number(c.targetViews) || 0) > 0 || (Number(c.targetSubs) || 0) > 0); }
  function channelOutcomeNow(c) {
    var t = today();
    var from = KPI.monthStart(t), g = goLiveCut(cfg(), t);
    if (g && g > from) from = g; // pertumbuhan dihitung mulai go-live
    return KPI.channelOutcome(c, (D().channelStats || {})[c.key], from, t, t);
  }
  function outcomeCard(c) {
    if (!hasOutcomeTarget(c)) return '';
    var o = channelOutcomeNow(c), tv = Number(c.targetViews) || 0, ts = Number(c.targetSubs) || 0;
    var rows = '';
    if (tv) rows += '<div class="list-item"><div class="col grow"><span class="bold">Views</span><span class="xs muted">Target ' + fmtN(tv) + ' / bulan</span></div><div class="col right"><b class="num">' + (o && o.views != null ? signed(o.views) : '—') + '</b><span class="xs muted num">/ ' + (o && o.targetViews != null ? fmtN(o.targetViews) : '—') + '</span></div></div>';
    if (ts) rows += '<div class="list-item"><div class="col grow"><span class="bold">Subscriber</span><span class="xs muted">Target ' + fmtN(ts) + ' / bulan</span></div><div class="col right"><b class="num">' + (o && o.subs != null ? signed(o.subs) : '—') + '</b><span class="xs muted num">/ ' + (o && o.targetSubs != null ? fmtN(o.targetSubs) : '—') + '</span></div></div>';
    return '<div class="card mt"><div class="card-head"><h2 class="row">' + icon('trend') + 'Target hasil bulan ini</h2><span class="bold num">' + fmtPct(o && o.achievement) + '</span></div>' +
      bar(o && o.achievement) + '<div class="list mt-sm">' + rows + '</div>' +
      '<div class="xs muted mt-sm">' + (o && o.days ? 'Dihitung dari ' + o.days + ' hari data YouTube bulan ini (target dibagi rata per hari).' : 'Menunggu data YouTube minimal 2 hari.') + '</div></div>';
  }

  /* =========================================================
     1.6 — RAPOR BULANAN (cetak / PDF)
     ========================================================= */
  function raporDefaultMonth() { var t = today(); return +t.slice(8) <= 5 ? KPI.addDays(KPI.monthStart(t), -1).slice(0, 7) : t.slice(0, 7); }
  function raporPeople(k) {
    var names = {}, out = [];
    k.list.forEach(function (e) { if (!names[e.name]) { names[e.name] = 1; out.push(e.name); } });
    attPeople().forEach(function (e) { if (!names[e.name]) { names[e.name] = 1; out.push(e.name); } });
    return out.sort();
  }
  function raporView() {
    var st = S.rapor || (S.rapor = { month: raporDefaultMonth(), who: seeAll() ? 'ALL' : S.user.name });
    var priv = seeAll();
    var from = st.month + '-01', to = KPI.monthEnd(from);
    var k = payBasis() ? kpiPay(0, st.month) : kpiRange(from, to);
    var people = priv ? raporPeople(k) : [S.user.name];
    var who = priv ? st.who : S.user.name;
    var list = who === 'ALL' ? people : [who];
    var controls = '<div class="row wrap rapor-controls mb">' + (payBasis() ? payMonthSelect(st.month, 'rapor-month') : monthSelect(st.month, 'rapor-month')) +
      (priv ? '<select class="input" style="width:auto" data-change="rapor-who"><option value="ALL"' + (who === 'ALL' ? ' selected' : '') + '>Semua karyawan (' + people.length + ')</option>' +
        people.map(function (n) { return '<option value="' + esc(n) + '"' + (who === n ? ' selected' : '') + '>' + esc(cap(n)) + '</option>'; }).join('') + '</select>' : '') +
      '<button class="btn" data-act="rapor-print">' + icon('print') + 'Cetak / Simpan PDF</button></div>' +
      '<div class="notice small mb rapor-controls">Di jendela cetak, pilih <b>Simpan sebagai PDF</b> (Save as PDF). Satu karyawan = satu halaman A4. Gaji tidak dicantumkan.</div>';
    return pageHead('Rapor bulanan', 'KPI, kehadiran, denda, dan progres proyek per karyawan — siap dicetak atau disimpan sebagai PDF.') + controls +
      '<div class="rapor-list">' + list.map(function (n) { return raporCard(n, st.month, k); }).join('') + '</div>';
  }
  function raporCard(name, ym, k) {
    var from = ym + '-01', to = KPI.monthEnd(from), c = k.config;
    var e = k.list.filter(function (x) { return x.name === name; })[0] || null;
    var emp = D().employees.filter(function (x) { return x.name === name; })[0] || { name: name, position: 'STAFF' };
    var pr = !payBasis() ? null : e && e.from ? { from: e.from, to: e.to } : payDaysMap()[name] ? KPI.payPeriod(payDaysMap()[name], ym) : null;
    if (pr) { from = pr.from; to = pr.to; }
    var a = (pr ? recapRange(name, from, to) : recapFor(ym, [name]).map[name]) || null;
    var projs = projectsAll().filter(function (p) { return p.employee === name && p.created <= to && (p.status === 'ACTIVE' || !p.end || p.end >= from); });
    var alerts = (D().alerts || []).filter(function (x) { return x.employee === name && x.date >= from && x.date <= to; });
    var divs = e ? e.divisions : D().channels.filter(function (ch) { return ch.employees.indexOf(name) >= 0; }).map(function (ch) { return ch.division; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; });
    var leader = KPI.isLeader(emp);
    var g = e ? e.grade : KPI.grade(null);
    function row(label, value, sub) { return '<tr><td>' + label + '</td><td class="num"><b>' + value + '</b></td><td class="muted">' + (sub || '') + '</td></tr>'; }
    var comp = e ? '<table class="rp-table"><thead><tr><th>Komponen</th><th class="num">Nilai</th><th>Keterangan</th></tr></thead><tbody>' +
      row('Capaian output', fmtPct(e.achievement), fmtN(e.actual) + ' / ' + fmtN(e.target) + (e.unit === '%' ? '%' : e.unit ? ' unit' : '') + ' · bobot ' + c.weightOutput + '%') +
      row('Disiplin laporan', fmtPct(e.discipline), e.reportedDays + ' / ' + e.workdays + ' hari · bobot ' + c.weightDiscipline + '%') +
      (e.attendance != null ? row('Kehadiran', fmtPct(e.attendance), 'bobot ' + c.weightAttendance + '%') : '') +
      (e.outcome != null ? row('Hasil channel', fmtPct(e.outcome), 'bobot ' + c.weightOutcome + '%') : '') +
      (e.consistency != null ? row('Konsistensi harian', fmtPct(e.consistency), consLine(e) + ' · streak terpanjang ' + e.consist.best + ' hari' + (c.weightConsistency > 0 ? ' · bobot ' + c.weightConsistency + '%' : '')) : '') + '</tbody></table>'
      : '<p class="muted small">' + (leader ? 'Manager & bos tidak masuk peringkat KPI.' : 'Belum ada target KPI pada bulan ini.') + '</p>';
    var chRows = e && e.channels.length ? '<table class="rp-table"><thead><tr><th>Channel</th><th class="num">Target</th><th class="num">Aktual</th><th class="num">Capaian</th><th class="num">Hasil channel</th></tr></thead><tbody>' +
      e.channels.map(function (x) {
        var ch = channelByKey(x.key), o = x.outcome, u = x.mode === 'PROGRESS' ? ' unit' : x.mode === 'TASK' ? '%' : '';
        return '<tr><td>' + esc(ch ? chTitle(ch) : x.name) + (x.label || x.mode === 'PROGRESS' ? '<div class="xs muted">' + esc(x.label || '') + (x.label && x.mode === 'PROGRESS' ? ' · ' : '') + (x.mode === 'PROGRESS' ? 'progres proyek' : '') + '</div>' : '') + (x.until ? '<div class="xs muted">s/d ' + esc(fmtDate(x.until)) + '</div>' : '') + '</td><td class="num">' + fmtN(x.target) + u + '</td><td class="num">' + fmtN(x.actual) + u + '</td><td class="num">' + fmtPct(x.achievement) + '</td>' +
          '<td class="num">' + (o ? fmtPct(o.achievement) + (o.views != null ? '<div class="xs muted">' + signed(o.views, true) + ' views</div>' : '') : '—') + '</td></tr>';
      }).join('') + '</tbody></table>' : '';
    var attHtml = a ? '<div class="rp-grid">' +
      [['Hari wajib hadir', a.workdays], ['Hadir', a.present], ['Tepat waktu', a.onTime], ['Terlambat', a.late + (a.late ? ' (' + durTxt(a.lateMin) + ')' : '')],
        ['Terlambat (izin)', a.excusedLate], ['Cari footage (izin)', a.footage || 0], ['Lupa absen', (a.forgot || 0) + ' / ' + c.forgotLimit + (a.forgotOver ? ' (denda Rp ' + fmtN(a.forgotFines) + ')' : '')], ['Izin / sakit / cuti', a.izin + ' / ' + a.sakit + ' / ' + a.cuti], ['Tanpa keterangan', a.alpa],
        ['Lembur', durTxt(a.overtimeMin)], ['Pulang awal', a.early], ['Skor kehadiran', fmtPct(a.rate)], ['Rata-rata penyelesaian tugas', fmtPct(a.completion)],
        ['Denda keterlambatan', 'Rp ' + fmtN(a.fines)]].map(function (x) {
        return '<div class="rp-cell"><div class="xs muted">' + x[0] + '</div><div class="bold">' + x[1] + '</div></div>';
      }).join('') + '</div>' : '<p class="muted small">Tidak memakai absensi.</p>';
    var projHtml = projs.length ? '<table class="rp-table"><thead><tr><th>Proyek</th><th>Jenis</th><th class="num">Progres</th><th>Status</th><th>Deadline</th></tr></thead><tbody>' +
      projs.map(function (p) {
        return '<tr><td>' + esc(p.title) + '</td><td>' + (p.type === 'SHORTS' ? 'Shorts ×' + p.qty : 'Long-form') + '</td><td class="num">' + (p.type === 'SHORTS' ? p.doneQty + '/' + p.qty : p.progress + '%') + '</td>' +
          '<td>' + (p.status === 'DONE' ? 'Selesai' : p.status === 'CANCELLED' ? 'Dibatalkan' : 'Sedang dikerjakan') + '</td><td>' + (p.deadline ? esc(fmtDate(p.deadline)) : '—') + '</td></tr>';
      }).join('') + '</tbody></table>' : '';
    var alertHtml = alerts.length ? '<ul class="small" style="margin:0;padding-left:18px">' + alerts.map(function (x) {
      return '<li>' + esc(fmtDate(x.date)) + ' · ' + esc(ALERT_TYPE[x.type] || x.type) + (x.answerType ? ' · ' + (x.answerType === 'MASALAH' ? 'Ada kendala' : 'Tidak ada masalah') : '') + '</li>';
    }).join('') + '</ul>' : '';
    var company = cfg().COMPANY_NAME || 'KPI Tracker';
    var trial = c.goLive && from < c.goLive;
    return '<section class="rapor-page">' +
      '<div class="rp-head"><div><div class="xs muted">' + esc(company) + '</div><div class="rp-title">Rapor ' + (pr ? 'periode gajian' : 'bulanan') + ' karyawan</div><div class="small">' + esc(pr ? periodTxt(pr) + ' · gajian ' + fmtDate(KPI.addDays(pr.to, 1), { day: 'numeric', month: 'long', year: 'numeric' }) : monthLabel(ym)) + '</div></div>' +
      '<div class="rp-score"><div class="rp-score-v">' + (e && e.score != null ? e.score : '—') + '</div><div class="xs">Skor KPI</div><div class="rp-grade st-' + g.status + '">' + esc(g.label) + '</div></div></div>' +
      '<div class="rp-person"><div class="avatar">' + esc(initials(name)) + '</div><div><div class="bold" style="font-size:18px">' + esc(cap(name)) + '</div><div class="small muted">' +
      esc(POS[posOf(emp)] || 'Staff') + (divs.length ? ' · ' + divs.map(function (d2) { return esc((DIV[d2] || DIV.OTHER).label); }).join(', ') : '') + '</div></div>' +
      '<div class="grow"></div><div class="xs muted right">' + esc(fmtDate(from, { day: 'numeric', month: 'long' })) + ' – ' + esc(fmtDate(to, { day: 'numeric', month: 'long', year: 'numeric' })) + '<br>Dicetak ' + esc(fmtDate(today(), { day: 'numeric', month: 'long', year: 'numeric' })) + '</div></div>' +
      (trial ? '<div class="rp-note">Data sebelum ' + esc(fmtDate(c.goLive, { day: 'numeric', month: 'long', year: 'numeric' })) + ' adalah masa uji coba dan tidak dihitung.</div>' : '') +
      '<h3>1. KPI</h3>' + comp + chRows +
      (function () { var vb = videosBy(name, from, to > today() ? today() : to); return vb.n ? '<p class="small" style="margin:6px 0"><b>Hasil video:</b> ' + vb.n + ' video terbit · total ' + fmtC(vb.views) + ' views · terbaik: <span translate="no">"' + esc(String(vb.list[0].v.t).slice(0, 70)) + '"</span> (' + fmtC(vb.list[0].v.v) + ' views)</p>' : ''; })() +
      raporWork(name, from, to) +
      '<h3>2. Kehadiran & denda</h3>' + attHtml +
      (projHtml ? '<h3>3. Proyek video</h3>' + projHtml : '') +
      (alertHtml ? '<h3>' + (projHtml ? '4' : '3') + '. Pantauan kerja</h3>' + alertHtml : '') +
      '<div class="rp-notes"><div class="xs muted">Catatan evaluasi</div><div class="rp-lines"></div></div>' +
      '<div class="rp-sign"><div><div class="xs muted">Karyawan</div><div class="rp-sigline">' + esc(cap(name)) + '</div></div>' +
      '<div><div class="xs muted">Manager</div><div class="rp-sigline">' + esc(managerNames() || '') + '</div></div>' +
      '<div><div class="xs muted">Mengetahui</div><div class="rp-sigline">' + esc(leaders('BOSS').map(function (b2) { return cap(b2.name); }).join(', ')) + '</div></div></div>' +
      '</section>';
  }

  /* =========================================================
     1.6 — PENGATURAN: lokasi kantor, ringkasan mingguan, backup
     ========================================================= */
  function geoConfigCard() {
    var raw = (D().admin && D().admin.configRaw) || {};
    if (raw.GEO_MODE == null) return '';
    var lat = raw.OFFICE_LAT || '', lng = raw.OFFICE_LNG || '';
    return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">📍 Lokasi kantor (cek GPS saat presensi masuk)</h2><div class="grid grid-3" style="gap:0 16px">' +
      '<div class="field"><label>Mode</label><select class="input" name="GEO_MODE">' + [['STRICT', 'Wajib di kantor (tolak jika di luar radius)'], ['LOG', 'Catat saja (tidak menolak)'], ['OFF', 'Nonaktif']].map(function (o) {
        return '<option value="' + o[0] + '"' + (String(raw.GEO_MODE).toUpperCase() === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Latitude kantor</label><input class="input" name="OFFICE_LAT" id="geo-lat" inputmode="decimal" value="' + esc(lat) + '" placeholder="-6.200000"></div>' +
      '<div class="field"><label>Longitude kantor</label><input class="input" name="OFFICE_LNG" id="geo-lng" inputmode="decimal" value="' + esc(lng) + '" placeholder="106.816666"></div>' +
      '<div class="field"><label>Radius kantor (meter)</label><input class="input" type="number" min="20" max="5000" name="OFFICE_RADIUS_M" value="' + esc(raw.OFFICE_RADIUS_M || 150) + '"></div>' +
      '<div class="field"><label>Akurasi GPS terburuk yang diterima (meter)</label><input class="input" type="number" min="50" max="5000" name="GEO_MAX_ACCURACY_M" value="' + esc(raw.GEO_MAX_ACCURACY_M || 1000) + '"></div>' +
      '<div class="field"><label>&nbsp;</label><div class="row wrap"><button type="button" class="btn ghost" data-act="geo-here">📍 Pakai lokasi saya sekarang</button>' +
      (lat && lng ? '<a class="btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lng) + '">' + icon('ext') + 'Lihat di peta</a>' : '') + '</div></div></div>' +
      (function () {
        var g = geoCfgC();
        return g.active ? '<div class="notice small mb" style="background:var(--good-soft);color:var(--good-text);border-color:transparent">✅ <b>Cek lokasi AKTIF</b> <span>— mode ' + (g.mode === 'STRICT' ? 'wajib di kantor' : 'catat saja') + ', radius ' + g.radius + ' m.</span></div>'
          : '<div class="notice warn small mb">⚠️ <b>Cek lokasi BELUM aktif</b> <span>— ' + (!g.has ? 'lokasi kantor belum tersimpan.' : 'mode Nonaktif.') + '</span></div>';
      })() +
      '<div class="hint" id="geo-hint">' + (lat && lng ? '' : '<b class="down">Lokasi kantor belum diatur — cek GPS belum aktif.</b> ') +
      'Berdirilah di dalam kantor, tekan "Pakai lokasi saya sekarang", lalu Simpan. Pakai HP agar lebih akurat. Karyawan yang bekerja di luar kantor mengajukan izin "Dinas luar / WFH".</div></div>';
  }
  function remindConfigCard() {
    var raw = (D().admin && D().admin.configRaw) || {};
    if (raw.REPORT_REMINDER_HOUR == null) return '';
    var on = function (k) { return String(raw[k]).trim() === '' || /^true$/i.test(String(raw[k])); };
    var emps = ((D().admin && D().admin.employees) || []).filter(function (e) { return e.active && KPI.mustAttend(e) && !KPI.isLeader(e); });
    var noMail = emps.filter(function (e) { return !e.email; }).length;
    return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">' + icon('bell') + 'Pengingat lapor & ringkasan harian</h2>' +
      '<div class="form-row"><div><div class="field"><label class="row between"><span>Ingatkan karyawan yang belum lapor</span><span class="switch"><input type="checkbox" name="REPORT_REMINDER_ENABLED"' + (on('REPORT_REMINDER_ENABLED') ? ' checked' : '') + '><span></span></span></label>' +
      '<div class="hint">Banner & notifikasi di aplikasi untuk yang belum lapor / belum capai target. Email juga dikirim ke karyawan yang emailnya diisi di Admin → Karyawan → Ubah' + (emps.length ? ' (' + (emps.length - noMail) + ' dari ' + emps.length + ' staff sudah punya email)' : '') + '.</div></div>' +
      '<div class="field"><label>Jam pengingat (0–23)</label><input class="input" type="number" min="0" max="23" name="REPORT_REMINDER_HOUR" value="' + esc(raw.REPORT_REMINDER_HOUR || 16) + '"></div></div>' +
      '<div><div class="field"><label class="row between"><span>Ringkasan harian ke manager (email)</span><span class="switch"><input type="checkbox" name="DAILY_DIGEST_ENABLED"' + (on('DAILY_DIGEST_ENABLED') ? ' checked' : '') + '><span></span></span></label>' +
      '<div class="hint">Setiap hari kerja: siapa belum lapor, di bawah target, belum presensi, terlambat, cari footage, dan konsistensi di bawah 60%.</div></div>' +
      '<div class="field"><label>Jam kirim (0–23)</label><input class="input" type="number" min="0" max="23" name="DAILY_DIGEST_HOUR" value="' + esc(raw.DAILY_DIGEST_HOUR || 18) + '"></div></div></div>' +
      '<div class="field"><label>Penerima ringkasan harian (pisahkan koma)</label><input class="input" name="DAILY_DIGEST_TO" value="' + esc(raw.DAILY_DIGEST_TO || '') + '" placeholder="arya@gmail.com, zul@gmail.com"><div class="hint">Saat ini terkirim ke: ' + esc((D().admin.dailyTo || []).join(', ') || '—') + '. Kosong = penerima pengingat gajian.</div></div>' +
      '<div class="row wrap"><button type="button" class="btn ghost" data-act="daily-test">' + icon('bell') + 'Kirim contoh ringkasan sekarang</button><span class="xs muted">Simpan pengaturan dulu bila penerima diubah. Email otomatis dikirim server sekitar jam yang dipilih (dicek tiap jam).</span></div></div>';
  }
  function holidayConfigCard() {
    var raw = (D().admin && D().admin.configRaw) || {};
    if (raw.HOLIDAYS == null) return '';
    if (!S.holRows) S.holRows = KPI.parseHolidays(raw.HOLIDAYS);
    var t = today();
    var rows = S.holRows.map(function (h, i) {
      return '<div class="row" style="margin-bottom:8px;gap:8px"><input class="input" type="date" style="width:170px" data-hol="' + i + '" data-k="date" value="' + esc(h.date) + '" aria-label="Tanggal libur"><input class="input grow" data-hol="' + i + '" data-k="name" value="' + esc(h.name) + '" placeholder="Keterangan, mis. Natal" maxlength="40" translate="no">' +
        (h.date && h.date < t ? '<span class="xs muted nowrap">sudah lewat</span>' : '') + '<button type="button" class="btn ghost sm icon" data-act="hol-del" data-i="' + i + '" aria-label="Hapus">' + icon('x') + '</button></div>';
    }).join('');
    return '<div class="card" style="grid-column:1/-1"><input type="hidden" name="HOLIDAYS_ON" value="1"><h2 class="mb row">' + icon('calendar') + 'Kalender libur</h2>' +
      '<p class="small text-2 mb">Tanggal merah dan libur kantor. Di tanggal ini tidak ada target, tidak dihitung alpa atau terlambat, dan tidak ada pengingat. Staff tetap bisa memakainya sebagai hari pengganti.</p>' +
      (rows || '<div class="muted small mb">Belum ada hari libur.</div>') +
      '<div class="row wrap"><button type="button" class="btn ghost sm" data-act="hol-add">' + icon('plus') + 'Tambah hari libur</button>' +
      '<button type="button" class="btn ghost sm" data-act="hol-fixed">' + icon('calendar') + 'Tambah libur nasional bertanggal tetap (12 bulan)</button></div>' +
      '<div class="hint mt-sm">Libur bertanggal tetap: 1 Jan, 1 Mei, 1 Jun, 17 Agu, 25 Des. Libur yang tanggalnya berubah tiap tahun (Idul Fitri, Nyepi, Imlek, cuti bersama, dll.) perlu ditambahkan sendiri sesuai keputusan pemerintah. Tekan <b>Simpan pengaturan</b> setelah mengubah.</div></div>';
  }
  /* ---- 1.16: jenis pekerjaan & target bawaan ---- */
  function jobTypeConfigCard() {
    var raw = (D().admin && D().admin.configRaw) || {};
    if (raw.JOB_TYPES == null) return '';
    if (!S.jtRows) S.jtRows = jobTypes();
    var rows = S.jtRows.map(function (j, i) {
      return '<div class="row" style="margin-bottom:8px;gap:8px"><input class="input grow" data-jt="' + i + '" data-k="name" value="' + esc(j.name) + '" placeholder="Nama jenis pekerjaan" maxlength="60" translate="no"><input class="input" type="number" min="0" max="1000" step="0.5" style="width:110px" data-jt="' + i + '" data-k="target" value="' + esc(j.target) + '" aria-label="Target per hari"><span class="xs muted nowrap">/ ' + periodWord() + '</span>' +
        '<button type="button" class="btn ghost sm icon" data-act="jt-del" data-i="' + i + '" aria-label="Hapus">' + icon('x') + '</button></div>';
    }).join('');
    return '<div class="card" style="grid-column:1/-1"><input type="hidden" name="JOB_TYPES_ON" value="1"><h2 class="mb row">' + icon('report') + 'Jenis pekerjaan & target bawaan</h2>' +
      '<p class="small text-2 mb">Saat menambah orang ke channel atau menyetujui channel baru, memilih jenis pekerjaan langsung mengisi targetnya. Jadi target tidak diketik bebas dan tidak tertukar antar-jenis pekerjaan (mis. target OLTI terbawa ke channel long-form).</p>' +
      (rows || '<div class="muted small mb">Belum ada jenis pekerjaan.</div>') +
      '<button type="button" class="btn ghost sm" data-act="jt-add">' + icon('plus') + 'Tambah jenis pekerjaan</button>' +
      '<div class="hint mt-sm">Mengubah angka di sini tidak mengubah target yang sudah berjalan; hanya dipakai untuk penugasan berikutnya. Target fase Shorts diatur di kartu "Milestone channel & fase Shorts".</div></div>';
  }
  function weeklyConfigCard() {
    var raw = (D().admin && D().admin.configRaw) || {};
    if (raw.WEEKLY_REPORT_DAY == null) return '';
    var list = String(raw.WEEKLY_REPORT_TO || '').split(/[,;\n]+/).map(function (x) { var m = x.trim().match(/^([^\s:]+)\s*(?::\s*([a-zA-Z]{2}))?$/); return m ? { email: m[1], lang: (m[2] || 'id').toLowerCase() } : null; }).filter(Boolean);
    if (!list.length) list = [{ email: '', lang: 'id' }];
    S.wkRows = list;
    var days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
    var to = (D().admin.weeklyTo || []).map(function (r) { return r.email + ' (' + r.lang + ')'; }).join(', ');
    return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">📊 Ringkasan mingguan (email)</h2>' +
      '<div class="field"><label class="row between"><span>Kirim otomatis</span><span class="switch"><input type="checkbox" name="WEEKLY_REPORT_ENABLED"' + (String(raw.WEEKLY_REPORT_ENABLED).trim() === '' || /^true$/i.test(String(raw.WEEKLY_REPORT_ENABLED)) ? ' checked' : '') + '><span></span></span></label>' +
      '<div class="hint">Skor KPI, siapa yang sering terlambat, video dengan views tertinggi, channel yang paling tumbuh, dan pantauan kerja yang belum selesai — untuk minggu sebelumnya.</div></div>' +
      '<div class="field"><label>Penerima & bahasa email</label><div id="wk-rows">' + wkRowsHtml() + '</div>' +
      '<button type="button" class="btn ghost sm mt-sm" data-act="wk-add">' + icon('plus') + 'Tambah penerima</button>' +
      '<div class="hint">Saat ini terkirim ke: ' + esc(to || '—') + '. Kosong = email pemilik spreadsheet.</div></div>' +
      '<div class="form-row"><div class="field"><label>Hari kirim</label><select class="input" name="WEEKLY_REPORT_DAY">' + days.map(function (d, i) { return '<option value="' + (i + 1) + '"' + (String(raw.WEEKLY_REPORT_DAY) === String(i + 1) ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Jam kirim (0–23)</label><input class="input" type="number" min="0" max="23" name="WEEKLY_REPORT_HOUR" value="' + esc(raw.WEEKLY_REPORT_HOUR || 8) + '"></div></div>' +
      '<div class="row wrap"><button type="button" class="btn ghost" data-act="weekly-test">' + icon('bell') + 'Kirim contoh sekarang</button><span class="xs muted">Simpan pengaturan dulu bila penerima diubah.</span></div></div>';
  }
  function wkRowsHtml() {
    return (S.wkRows || []).map(function (r, i) {
      return '<div class="row wk-row" style="gap:8px;margin-bottom:6px"><input class="input grow" type="email" data-wk-email="' + i + '" value="' + esc(r.email) + '" placeholder="nama@gmail.com">' +
        '<select class="input" style="width:auto" data-wk-lang="' + i + '" translate="no">' + I18N.LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (r.lang === l[0] ? ' selected' : '') + '>' + esc(l[1]) + '</option>'; }).join('') + '</select>' +
        '<button type="button" class="btn ghost icon sm" data-act="wk-del" data-i="' + i + '" aria-label="Hapus">' + icon('x') + '</button></div>';
    }).join('');
  }
  function wkCollect() {
    $$('[data-wk-email]').forEach(function (el) { var i = +el.dataset.wkEmail; if (S.wkRows[i]) S.wkRows[i].email = el.value.trim(); });
    $$('[data-wk-lang]').forEach(function (el) { var i = +el.dataset.wkLang; if (S.wkRows[i]) S.wkRows[i].lang = el.value; });
    return S.wkRows;
  }
  function backupConfigCard() {
    var b = D().admin && D().admin.backup, raw = (D().admin && D().admin.configRaw) || {};
    if (!b) return '';
    var last = b.last;
    return '<div class="card" style="grid-column:1/-1"><h2 class="mb row">🗄️ Backup otomatis spreadsheet</h2>' +
      '<div class="form-row"><div class="field"><label class="row between"><span>Backup setiap 7 hari</span><span class="switch"><input type="checkbox" name="BACKUP_ENABLED"' + (b.enabled ? ' checked' : '') + '><span></span></span></label>' +
      '<div class="hint">Salinan lengkap spreadsheet disimpan di folder Drive privat milikmu.</div></div>' +
      '<div class="field"><label>Simpan berapa backup terakhir</label><input class="input" type="number" min="1" max="100" name="BACKUP_KEEP" value="' + esc(raw.BACKUP_KEEP || b.keep) + '"><div class="hint">Yang lebih lama dipindah ke Sampah Drive.</div></div></div>' +
      '<div class="list"><div class="list-item"><div class="col grow"><div class="bold">Backup terakhir</div><div class="xs muted">' +
      (last ? esc(new Date(last.ts).toLocaleString(I18N.locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + ' · ' + esc(last.name || '') : 'Belum ada') + '</div></div>' +
      (last && last.url ? '<a class="btn ghost sm" href="' + esc(last.url) + '" target="_blank" rel="noopener">' + icon('ext') + 'Buka</a>' : '') + '</div></div>' +
      '<div class="row wrap mt-sm"><button type="button" class="btn ghost" data-act="backup-now">' + icon('download') + 'Backup sekarang</button>' +
      (b.folderUrl ? '<a class="btn ghost" href="' + esc(b.folderUrl) + '" target="_blank" rel="noopener">' + icon('ext') + 'Folder backup</a>' : '') + '</div></div>';
  }

  /* ---------- aksi 1.6 ---------- */
  Object.assign(ACT, {
    'set-lang': function (el) { setLang(el.dataset.v); },
    'rapor-print': function () { window.print(); },
    'geo-here': function (el) {
      el.disabled = true; var h = $('#geo-hint');
      if (h) h.textContent = 'Mengambil lokasi…';
      locate(function (err, pos) {
        el.disabled = false;
        if (err) { toast(err.code === 1 ? 'Akses lokasi ditolak.' : 'Lokasi tidak bisa didapat.', 'error'); if (h) h.textContent = ''; return; }
        $('#geo-lat').value = pos.lat.toFixed(6); $('#geo-lng').value = pos.lng.toFixed(6);
        if (h) h.innerHTML = '<b>Lokasi diambil (akurasi ±' + esc(fmtDist(pos.acc)) + ').</b> <span>Tekan "Simpan pengaturan" untuk menyimpan.</span>' + (pos.acc > 100 ? ' <span class="down">Akurasi kurang baik — coba pakai HP / dekat jendela.</span>' : '');
      });
    },
    'wk-add': function () { wkCollect(); S.wkRows.push({ email: '', lang: 'id' }); $('#wk-rows').innerHTML = wkRowsHtml(); },
    'wk-del': function (el) { wkCollect(); S.wkRows.splice(+el.dataset.i, 1); if (!S.wkRows.length) S.wkRows.push({ email: '', lang: 'id' }); $('#wk-rows').innerHTML = wkRowsHtml(); },
    'daily-test': function (el) {
      if (!backendOk('1.12.0', 'Server (Apps Script) belum versi 1.12.0. Deploy backend terbaru dulu.')) return;
      el.disabled = true;
      API.call('sendDailyTest').then(function (r) { el.disabled = false; toast('Contoh ringkasan harian terkirim ke ' + r.to.join(', ') + ' ✓'); })
        .catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'notif-report': function () {
      Notification.requestPermission().then(function (p) {
        if (p === 'granted') showDeviceNotification('Notifikasi aktif ✓', 'Kamu akan diingatkan bila belum lapor sesudah jam ' + hm(reminderHour() * 60) + '.', 'notif-test', './index.html#/home');
        render();
      });
    },
    'weekly-test': function (el) {
      el.disabled = true; toast('Mengirim contoh ringkasan…');
      API.call('sendWeeklyTest').then(function (r) { el.disabled = false; toast('Contoh ringkasan terkirim ke ' + r.to.join(', ') + ' ✓'); })
        .catch(function (e) { el.disabled = false; handleErr(e); });
    },
    'backup-now': function (el) {
      el.disabled = true; toast('Membuat backup… (bisa ±1 menit)');
      API.call('backupNow').then(function (b) { el.disabled = false; if (D().admin) D().admin.backup = b; toast('Backup dibuat ✓'); render(); })
        .catch(function (e) { el.disabled = false; handleErr(e); });
    }
  });

  /* ---------- aksi 1.9 ---------- */
  Object.assign(ACT, {
    'rep-gen': function (el) { var f = S.form; if (!f) return; f.genOn = el.dataset.v === '1'; if (f.genOn && !(Number(f.gen) >= 1)) f.gen = 1; S.dirty = true; saveRepDraft(); render(); },
    'rep-genfor': function (el) { var f = S.form; if (!f) return; f.genFor = el.dataset.v === 'BESOK' ? 'BESOK' : 'HARI_INI'; S.dirty = true; saveRepDraft(); render(); },
    'rep-step': function (el) {
      var f = S.form, k = el.dataset.k; if (!f || (k !== 'gen' && k !== 'edit')) return;
      var before = Number(f[k]) || 0;
      f[k] = Math.max(k === 'gen' ? 1 : 0, Math.min(100, before + Number(el.dataset.v)));
      S.dirty = true; saveRepDraft();
      if (k === 'edit' && (before > 0) !== (f[k] > 0)) render();
      else { var inp = $('[data-f="' + k + '"]'); if (inp) inp.value = f[k]; }
    },
    'emp-jobs': function (el) { jobsModal(el.dataset.name); },
    'job-member': function (el) { memberEditModal(el.dataset.ch, el.dataset.name); },
    'job-release': function (el) {
      var c = channelByKey(el.dataset.ch), name = el.dataset.name; if (!c) return;
      confirmBox('Lepas ' + cap(name) + ' dari ' + chTitle(c) + '?', esc('Target channel ini untuk ' + cap(name) + ' dihapus dari KPI. Laporan lama tetap tersimpan.' + (c.employees.length === 1 ? ' Channel ini menjadi tanpa pemegang (tetap dipantau).' : '')), 'Lepas', true).then(function (ok) {
        if (!ok) { jobsModal(name); return; }
        if (!backendOk('1.8.0', 'Server (Apps Script) masih versi ' + D().backendVersion + '. Deploy backend 1.8.0 dulu, baru pembagian tugas bisa disimpan.')) return;
        saveMembers(c, explicitMembers(c).filter(function (x) { return x.name !== name; }))
          .then(function () { toast(cap(name) + ' dilepas dari ' + chTitle(c) + ' ✓'); return loadData(); })
          .then(function () { jobsModal(name); }).catch(handleErr);
      });
    },
    'task-new': function (el) { taskModal(null, el.dataset.name); },
    'task-edit': function (el) { taskModal(el.dataset.id); },
    'task-progress': function (el) { taskProgressModal(el.dataset.id, el.dataset.back); },
    'task-status': function (el) {
      var t = taskById(el.dataset.id), st = el.dataset.v, back = el.dataset.back; if (!t) return;
      var txt = st === 'DONE' ? ['Tandai selesai?', 'Progres dicatat 100% hari ini dan tugas tidak memberi target lagi.', 'Tandai selesai']
        : st === 'CANCELLED' ? ['Hentikan tugas ini?', 'Mulai besok tugas ini tidak memberi target lagi. Riwayatnya tetap tersimpan.', 'Hentikan']
          : ['Aktifkan lagi?', 'Tugas kembali berjalan dan memberi target lagi mulai hari ini.', 'Aktifkan'];
      confirmBox(txt[0], esc(txt[1]), txt[2], st === 'CANCELLED').then(function (ok) {
        if (!ok) { if (back) jobsModal(back); return; }
        if (!backendOk('1.9.0')) return;
        API.call('saveTask', { task: { id: t.id, status: st } }).then(function (r) {
          upsertTask(r.task); toast(st === 'DONE' ? 'Tugas selesai ✓' : st === 'CANCELLED' ? 'Tugas dihentikan.' : 'Tugas aktif lagi ✓'); render();
          return loadData(true).then(function () { if (back) jobsModal(back); });
        }).catch(handleErr);
      });
    },
    'task-del': function (el) {
      var t = taskById(el.dataset.id), back = el.dataset.back; if (!t) return;
      confirmBox('Hapus tugas ini?', '<span translate="no">' + esc(t.title) + '</span><br>' + esc('Untuk tugas yang salah dibuat: riwayat progresnya ikut terhapus dan KPI dihitung ulang. Untuk mengakhiri tugas, pakai "Tandai selesai" atau "Hentikan".'), 'Hapus', true).then(function (ok) {
        if (!ok) { if (back) jobsModal(back); return; }
        if (!backendOk('1.9.0')) return;
        API.call('deleteTask', { id: t.id }).then(function () {
          D().tasks = tasksAll().filter(function (x) { return x.id !== t.id; }); toast('Tugas dihapus.'); render();
          return loadData(true).then(function () { if (back) jobsModal(back); });
        }).catch(handleErr);
      });
    }
  });

  var CHANGE = {
    'rep-who': function (el) { S.rep.who = el.value; render(); },
    'kpi-from': function (el) { S.kpi.from = el.value; if (!S.kpi.to) S.kpi.to = today(); render(); },
    'kpi-to': function (el) { S.kpi.to = el.value; if (!S.kpi.from) S.kpi.from = KPI.monthStart(today()); render(); },
    'ch-sort': function (el) { S.ch.sort = el.value; render(); },
    'att-month': function (el) { S.attMonth = el.value; render(); },
    'recap-month': function (el) { S.recapMonth = el.value; render(); },
    'chg-name': function (el) { S.chg = null; closeModal(); channelChangeModal(el.value); },
    'att-date': function (el) { S.attDate = el.value || today(); render(); },
    'ch-q': function (el) { S.ch.q = el.value; var pos = el.selectionStart; render(); var i = $('[data-change="ch-q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } },
    'rapor-month': function (el) { S.rapor.month = el.value; render(); },
    'rapor-who': function (el) { S.rapor.who = el.value; render(); }
  };

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var fn = ACT[el.dataset.act];
      if (fn) { if (el.tagName === 'BUTTON' || el.dataset.act === 'admin-tab') e.preventDefault(); fn(el, e); }
    });
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el.dataset.f && S.form) { S.form[el.dataset.f] = el.value; S.dirty = true; saveRepDraft(); }
      if (el.dataset.pf && S.pf) { S.pf[el.dataset.pf] = el.value; S.dirty = true; }
      if (el.dataset.change === 'ch-q') { clearTimeout(S._qT); S._qT = setTimeout(function () { CHANGE['ch-q'](el); }, 250); }
    });
    document.addEventListener('change', function (e) {
      var el = e.target;
      if (el.dataset.f && S.form) {
        S.form[el.dataset.f] = el.value; S.dirty = true; saveRepDraft();
        if (el.dataset.f === 'employee') { S.form.channel = ''; render(); }
        if (el.dataset.f === 'channel' || el.dataset.f === 'date' || el.dataset.f === 'edit') render();
      }
      if (el.dataset.swap !== undefined && S.pf && S.pf.swap) { S.pf.swap[+el.dataset.swap] = el.value; S.dirty = true; }
      if (el.dataset.hol !== undefined && S.holRows && S.holRows[+el.dataset.hol]) S.holRows[+el.dataset.hol][el.dataset.k] = el.value;
      if (el.dataset.jt !== undefined && S.jtRows && S.jtRows[+el.dataset.jt]) S.jtRows[+el.dataset.jt][el.dataset.k] = el.value;
      // 3) memilih jenis pekerjaan mengisi targetnya (persetujuan channel baru)
      if (el.dataset.f === 'label' && el.closest && el.closest('.chreq-item')) { var jtc = jobTypeOf(el.value), tg = $('[data-f="target"]', el.closest('.chreq-item')); if (jtc && tg) tg.value = jtc.target; }
      if (el.dataset.pf && S.pf) {
        S.pf[el.dataset.pf] = el.value; S.dirty = true;
        if (el.dataset.pf === 'from' && S.pf.to < S.pf.from) { S.pf.to = S.pf.from; render(); }
        if (el.dataset.pf === 'name') render();
      }
      if (el.id === 'pf-file' && el.files && el.files[0]) {
        toast('Memproses foto…');
        compressImage(el.files[0]).then(function (a) { S.pf.attachment = a; S.dirty = true; render(); })
          .catch(function (e) { toast(e.message, 'error'); el.value = ''; });
      }
      if (el.dataset.change && el.dataset.change !== 'ch-q' && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el);
    });
    document.addEventListener('submit', function (e) {
      var form = e.target.closest('[data-form]');
      if (!form) return;
      e.preventDefault();
      var kind = form.dataset.form;
      var f = formData(form);
      if (kind === 'login') {
        var btn = $('#login-btn'), errBox = $('#login-error');
        var pin = String(f.pin || '');
        try { pin = pin.normalize('NFKC'); } catch (e2) { }
        pin = pin.replace(/[^0-9]/g, '');
        if (errBox) errBox.classList.add('hidden');
        if (!pin) { if (errBox) { errBox.textContent = 'PIN hanya berisi angka.'; errBox.classList.remove('hidden'); } return; }
        btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Masuk…';
        API.call('login', { name: String(f.name || '').trim(), pin: pin }).then(function (res) {
          S.token = res.token; S.user = res.user;
          Store.set('token', res.token); Store.setJSON('user', res.user); Store.set('lastName', res.user.name);
          if (adoptUserLang(res.user)) return;
          S.data = null; S.form = null;
          location.hash = '#/home';
          render(); loadData(); loadYT(true);
        }).catch(function (e) {
          btn.disabled = false; btn.textContent = 'Masuk';
          if (errBox) { errBox.textContent = e.message; errBox.classList.remove('hidden'); } else toast(e.message, 'error');
        });
      } else if (kind === 'report') {
        submitReport(form);
      } else if (kind === 'perm') {
        var pf = S.pf, sb = $('#pf-submit');
        if (!pf.from) return toast('Isi tanggal.', 'error');
        if (String(pf.reason || '').trim().length < 3) return toast('Tulis alasan/keterangan izin.', 'error');
        if (pf.type === 'CARI_FOOTAGE') {
          if (String(pf.reason || '').trim().length < 10) return toast('Tulis footage apa yang dicari dan untuk pekerjaan / channel apa.', 'error');
          if (!backendOk('1.11.0', 'Server (Apps Script) belum versi 1.11.0. Deploy backend terbaru dulu, baru izin cari footage bisa dipakai.')) return;
        }
        var pfSwap = pf.type === 'TIDAK_MASUK' ? (pf.swap || []).filter(Boolean) : [];
        if (pfSwap.length) {
          var badSw = pfSwap.filter(function (d) { return KPI.isWorkday(d, attCfg()); });
          if (badSw.length) return toast('Tanggal ganti hari harus hari libur (bukan hari kerja biasa): ' + badSw.map(function (d) { return fmtDate(d); }).join(', '), 'error');
          if (!backendOk('1.14.0', 'Server (Apps Script) belum versi 1.14.0. Deploy backend terbaru dulu, baru ganti hari bisa dipakai.')) return;
        }
        sb.disabled = true; sb.innerHTML = '<span class="spinner"></span> Mengirim…';
        var multi = pf.type === 'TIDAK_MASUK' || pf.type === 'SAKIT' || pf.type === 'CUTI' || pf.type === 'DINAS_LUAR';
        API.call('submitPermission', { permission: {
          name: pf.name || '', type: pf.type, from: pf.from, to: multi ? (pf.to || pf.from) : pf.from, time: multi ? '' : pf.time, reason: pf.reason,
          swap: pfSwap,
          attachment: pf.type === 'SAKIT' && pf.attachment ? { mime: pf.attachment.mime, data: pf.attachment.data } : null
        } }).then(function (r) {
          (D().permissions = D().permissions || []).push(r.permission);
          S.pf = null; S.dirty = false;
          toast(r.permission.type === 'CARI_FOOTAGE' ? 'Izin cari footage tercatat ✓ Tiba paling lambat ' + hm(attCfg().footageMax) : r.permission.status === 'APPROVED' ? 'Izin tercatat & disetujui ✓' : 'Pengajuan terkirim ✓ Menunggu persetujuan manager');
          render();
        }).catch(function (e) { sb.disabled = false; sb.textContent = 'Coba lagi'; handleErr(e); });
      } else if (kind === 'pin') {
        if (S._pinBusy) return;
        S._pinBusy = true;
        API.call('changePin', { oldPin: f.old, newPin: f.new }).then(function (res) {
          S._pinBusy = false;
          S.token = res.token; Store.set('token', res.token); form.reset(); toast('PIN berhasil diganti ✓');
        }).catch(function (e) { S._pinBusy = false; handleErr(e); });
      } else if (kind === 'server') {
        var u = String(f.url || '').trim();
        if (u && !/^https:\/\/script\.google(usercontent)?\.com\//.test(u)) return toast('URL harus dari script.google.com', 'error');
        Store.set('apiUrl', u || null); Store.set('demo', null); S.publicInfo = null; S._infoTried = false;
        toast('Server disimpan.');
        if (S.token) logout(true); else render();
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    window.addEventListener('hashchange', function () { closeModal(); render(); window.scrollTo(0, 0); });
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.installEvt = e; if (canRerender()) render(); });
    window.addEventListener('appinstalled', function () { S.installEvt = null; closeModal(); toast('Aplikasi terpasang ✓ Cari "KPI Tracker" di Start Menu / layar utama.'); render(); });
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { applyLook(); if (theme() === 'system' && canRerender()) render(); });
    applyLook();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && S.token && Date.now() - (S._lastPoll || 0) > 20000) { S._lastPoll = Date.now(); loadData(true); }
    });
  }

  /* ---------------- 1.8: PENGAMAN ERROR & KONEKSI ---------------- */
  function guardErrors() {
    var last = 0, MSG = 'Terjadi kesalahan kecil di aplikasi. Bila tampilan tidak berubah, muat ulang halaman.';
    function friendly(msg) { if (Date.now() - last < 8000) return; last = Date.now(); try { toast(msg, 'error'); } catch (e) { } }
    window.addEventListener('error', function (e) {
      if (!e || !e.message || /ResizeObserver|Script error/i.test(e.message)) return;
      if (e.filename && e.filename.indexOf(location.origin) !== 0) return; // error dari ekstensi browser
      console.error(e.error || e.message);
      friendly(MSG);
    });
    window.addEventListener('unhandledrejection', function (e) {
      var r = e && e.reason;
      console.error(r);
      if (r && r.code === 'AUTH') { handleErr(r); return; }
      friendly(r && r.message && r.name !== 'TypeError' && r.name !== 'ReferenceError' ? r.message : MSG);
    });
    window.addEventListener('offline', function () { renderNetSlot(); });
    window.addEventListener('online', function () {
      renderNetSlot();
      if (S.token && !API.isDemo()) { toast('Internet tersambung kembali ✓'); loadData(true); }
    });
  }

  /* ---------------- START ---------------- */
  function start() {
    guardErrors();
    setInterval(function () {
      var els = document.querySelectorAll('[data-clock]');
      if (!els.length || !S.data) return;
      var t = timeInTz(serverNow());
      for (var i = 0; i < els.length; i++) els[i].textContent = t;
      if (t.slice(3) === '00:00' && canRerender()) render();
    }, 1000);
    indexYT();
    bindEvents();
    render();
    Updater.init();
    if (S.token) { loadData(!!S.data); loadYT(true); }
    var every = Math.max(20, Number((window.APP_CONFIG || {}).REFRESH_SECONDS) || 60) * 1000;
    setInterval(function () {
      if (document.visibilityState !== 'visible' || !S.token) return;
      S._lastPoll = Date.now();
      loadData(true);
    }, every);
    setInterval(function () { if (document.visibilityState === 'visible' && S.token) loadYT(true); }, 10 * 60 * 1000);
  }
  start();
})();
