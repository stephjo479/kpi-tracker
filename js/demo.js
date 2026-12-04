/*
 * BACKEND DEMO — meniru backend Apps Script dengan data FIKTIF,
 * tersimpan di browser saja. Dipakai untuk mencoba tampilan sebelum
 * spreadsheet terhubung. Login demo: OWNER / 1234 (admin), PAK BOS / 9999 (pimpinan), RINA / 1111 (karyawan),
 * MAYA / 6666 (Shorts) & NINA / 7777 (AI Drama long-form harian) — berdua memegang channel "Drama Recap (Client)".
 * SARI / 3333 punya tugas khusus di luar channel (riset monetisasi).
 * DIMAS / 4444 & LUTFI / 5555 pindah ke pekerjaan OLTI (All-TTS Movie) 2 hari lalu — channel lama tersimpan di riwayat.
 */
var Demo = (function () {
  var KEY = 'demoDB_v11';
  var NAMES = { DEV: 'DEV CHANNEL', STAFF: 'STAFF CHANNEL', CLIENT: 'CLIENT CHANNEL' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function div(type) { var t = String(type).toUpperCase(); return /DEV/.test(t) ? 'DEV' : /STAFF/.test(t) ? 'STAFF' : /CLIENT/.test(t) ? 'CLIENT' : 'OTHER'; }

  function build() {
    var r = rng(7), t = today();
    var employees = [
      { name: 'OWNER', role: 'ADMIN', pin: '1234', active: true, notes: 'Manager (demo)', position: 'MANAGER' },
      { name: 'PAK BOS', role: 'VIEWER', pin: '9999', active: true, notes: 'Bos (demo) — lihat semua KPI, tanpa gaji', position: 'BOSS' },
      { name: 'RINA', role: 'EMPLOYEE', pin: '1111', active: true, notes: '', position: 'STAFF' },
      { name: 'BAYU', role: 'EMPLOYEE', pin: '2222', active: true, notes: '' },
      { name: 'SARI', role: 'EMPLOYEE', pin: '3333', active: true, notes: '' },
      { name: 'DIMAS', role: 'EMPLOYEE', pin: '4444', active: true, notes: '' },
      { name: 'LUTFI', role: 'EMPLOYEE', pin: '5555', active: true, notes: '' },
      { name: 'MAYA', role: 'EMPLOYEE', pin: '6666', active: true, notes: '' },
      { name: 'NINA', role: 'EMPLOYEE', pin: '7777', active: true, notes: 'AI Drama long-form (demo)' }
    ];
    var rows = [
      ['@kuliner.nusantara', 'DEV CHANNEL', 'https://youtube.com/@kuliner.nusantara', 2, 'RINA', 'Rp 3.000.000 (Probation)', '10th every month', 'Target 10 video/orang/hari, dibagi ke channel yang dipegang.'],
      ['@lofi.senja', 'DEV CHANNEL', 'https://youtube.com/@lofi.senja', 2, 'RINA', 'Rp 3.000.000 (Probation)', '10th every month', 'Playlist musik, durasi minimal 60 menit.'],
      ['@data.banding', 'DEV CHANNEL', 'https://youtube.com/@data.banding', 2, 'BAYU', 'Rp 3.000.000 (Probation)', '10th every month', ''],
      ['@jalan.jalan.id', 'DEV CHANNEL', 'https://youtube.com/@jalan.jalan.id', 2, 'BAYU', 'Rp 3.000.000 (Probation)', '10th every month', ''],
      ['vlog.harian@contoh.com', 'STAFF CHANNEL', 'https://youtube.com/@vlog.harian', 10, 'SARI', 'Rp 3.200.000', '23rd every month', ''],
      ['film.pendek@contoh.com', 'STAFF CHANNEL', 'https://youtube.com/@film.pendek', 10, 'DIMAS', 'Rp 3.200.000', '23rd every month', ''],
      ['shorts.lucu@contoh.com', 'STAFF CHANNEL', 'https://youtube.com/@shorts.lucu', 10, 'LUTFI', 'Rp 3.200.000', '10th every month', ''],
      ['@golf.daily (Client)', 'CLIENT CHANNEL', 'https://youtube.com/@golf.daily', 2, 'BAYU', 'Rp 3.500.000', '10th every month', '2 item: 1 video long-form, 1 thumbnail.'],
      ['Drama Recap (Client)', 'CLIENT CHANNEL', 'https://youtube.com/@drama.recap', 5, 'MAYA', 'Rp 3.500.000', '10th every month', 'Satu channel, dua pekerjaan: Maya = shorts, Nina = AI drama long-form.'],
      ['Variety Show (Client)', 'CLIENT CHANNEL', '', 5, 'MAYA', 'Rp 3.500.000', '10th every month', ''],
      ['OLTI — All-TTS Movie (Korea)', 'STAFF CHANNEL', '', 6, 'DIMAS', '', '', 'Video OLTI (All-TTS Movie) berbahasa Korea, durasi 1–2 menit per video. Kirim ke Google Drive Zul di folder namamu, lalu tempel link Drive di laporan.']
    ];
    var channels = rows.map(function (x, i) {
      return {
        row: i + 3, key: x[0], name: x[0], type: x[1], division: div(x[1]), link: x[2],
        linkNote: x[2] ? '' : '(Klien belum membagikan link channel)', indicator: 'PRODUCTION', target: x[3], current: 0,
        notes: x[7], employees: [x[4]], salary: x[5], salaryDate: x[6], minDuration: x[0] === '@lofi.senja' ? 60 : 0, kpiMode: x[0] === '@golf.daily (Client)' ? 'PROGRESS' : 'COUNT',
        targetViews: x[0] === '@kuliner.nusantara' ? 60000 : x[0] === '@data.banding' ? 150000 : 0, targetSubs: x[0] === '@kuliner.nusantara' ? 300 : 0
      };
    });
    // 1.8: pembagian tugas (sheet TIM CHANNEL)
    channels.forEach(function (c) {
      if (c.key === 'Drama Recap (Client)') {
        c.employees = ['MAYA', 'NINA'];
        c.members = [{ name: 'MAYA', label: 'Shorts', mode: 'COUNT', target: 4, notes: '' }, { name: 'NINA', label: 'AI Drama Long-form', mode: 'COUNT', target: 1, notes: '' }];
      } else if (c.kpiMode === 'PROGRESS') c.members = [{ name: c.employees[0], label: 'Long-form', mode: 'PROGRESS', target: '', notes: '' }];
      else c.members = [];
    });
    // 1.10: contoh pivot ke OLTI — channel lama Dimas & Lutfi berakhir kemarin lusa (riwayat), OLTI mulai 2 hari lalu
    var pivot = KPI.addDays(t, -2);
    channels.forEach(function (c) {
      var who = c.key === 'film.pendek@contoh.com' ? 'DIMAS' : c.key === 'shorts.lucu@contoh.com' ? 'LUTFI' : '';
      if (who) { c.employees = []; c.members = []; c.pastMembers = [{ name: who, label: '', mode: 'COUNT', target: c.target, from: '', to: KPI.addDays(pivot, -1) }]; }
      if (c.key.indexOf('OLTI') === 0) {
        c.employees = ['DIMAS', 'LUTFI']; c.minDuration = 1;
        c.linkNote = 'Bukan channel YouTube — video dikirim ke Google Drive Zul (folder nama masing-masing), lalu diunggah Zul ke channel yang diaktifkan.';
        c.members = ['DIMAS', 'LUTFI'].map(function (n) { return { name: n, label: 'OLTI (All-TTS Movie)', mode: 'COUNT', target: 3, notes: '', from: pivot, to: '' }; });
      }
    });
    var reports = [];
    var skill = { RINA: 0.98, BAYU: 0.82, SARI: 0.9, DIMAS: 0.7, LUTFI: 1.02, MAYA: 0.93, NINA: 0.9 };
    for (var k = 45; k >= 0; k--) {
      var d = KPI.addDays(t, -k);
      if (KPI.dow(d) > 5) continue;
      channels.forEach(function (c) {
        KPI.channelMembers(c).map(function (m) { return { m: m, from: m.from, to: m.to }; })
          .concat((c.pastMembers || []).map(function (p) { return { m: p, from: p.from, to: p.to }; })).forEach(function (a) {
          var m = a.m;
          if ((a.from && d < a.from) || (a.to && d > a.to)) return; // di luar masa penugasan
          if (m.mode !== 'COUNT') return; // tugas long-form dinilai dari progres proyek
          var e = m.name;
          if (k === 0 && r() < 0.45) return;
          if (r() > 0.9 * Math.min(1, skill[e] + 0.05)) return;
          var q = Math.max(0, Math.round(m.target * (skill[e] - 0.15 + r() * 0.3)));
          // detail kerja (1.9): generate & editing — contoh pada long-form AI drama
          var gen = e === 'NINA' && r() < 0.6 ? 1 + Math.floor(r() * 2) : 0, edit = e === 'NINA' && r() < 0.5 ? 1 : 0;
          reports.push({
            id: 'D' + reports.length, ts: d + 'T10:00:00Z', date: d, employee: e, channel: c.key, division: c.division,
            task: c.indicator, qty: q, links: q ? (c.key.indexOf('OLTI') === 0 ? 'https://drive.google.com/drive/folders/olti-' + e.toLowerCase() : 'https://youtube.com/shorts/demo' + reports.length) : '', notes: '', updatedBy: e,
            gen: gen, genFor: gen ? (r() < 0.6 ? 'BESOK' : 'HARI_INI') : '', edit: edit, editPct: edit ? 30 + Math.floor(r() * 6) * 10 : ""
          });
        });
      });
    }
    var demo = demoProjects(t);
    return {
      employees: employees, channels: channels, reports: reports, attendance: demoAttendance(employees, r, t), permissions: demoPermissions(t),
      projects: demo.projects, progressLog: demo.log, tasks: demo.tasks, taskLog: demo.taskLog,
      config: {
        COMPANY_NAME: 'Studio Demo', TIMEZONE: 'Asia/Jakarta', WORK_DAYS: '1,2,3,4,5', TARGET_PERIOD: 'DAILY',
        WEIGHT_OUTPUT: '80', WEIGHT_DISCIPLINE: '20', SYNC_CURRENT_RESULT: 'TRUE', EMPLOYEE_SEE_ALL: 'FALSE',
        BACKDATE_DAYS: '3', REPORT_DAYS_LOADED: '120', YT_SYNC_HOURS: '3', YT_MAX_VIDEOS: '50',
        REMINDER_DAYS_BEFORE: '5', REMINDER_EMAILS: '', REMINDER_HOUR: '8',
        WORK_START: '09:00', WORK_END: '17:00', LATE_GRACE_MIN: '0', LATE_FINE: '10000', FOOTAGE_MAX_TIME: '11:00', ATTENDANCE_LATE_SCORE: '50', WEIGHT_ATTENDANCE: '20',
        ATTENDANCE_START: KPI.addDays(t, -30), WEIGHT_OUTCOME: '20', WEIGHT_CONSISTENCY: '20', HOLIDAYS: '', JOB_TYPES: 'Long-form:1; Shorts:4; OLTI (All-TTS Movie):30', WATCH_ENABLED: 'FALSE', REPORT_DETAIL_ENABLED: 'FALSE', REPORT_REVIEW_ENABLED: 'FALSE', EVAL_BASIS: 'PAYDAY', FORGOT_LIMIT: '3', FORGOT_FINE: '10000', WATCH_HOURS_GOAL: '4000', SUBS_GOAL: '1000', SHORTS_PER_CHANNEL: '4', SHORTS_PUBLISH_MAX: '3', SWAP_REMINDER_HOUR: '9', REPORT_REMINDER_ENABLED: 'TRUE', REPORT_REMINDER_HOUR: '16', DAILY_DIGEST_ENABLED: 'TRUE', DAILY_DIGEST_HOUR: '18', DAILY_DIGEST_TO: '', GEO_MODE: 'OFF', OFFICE_LAT: '', OFFICE_LNG: '', OFFICE_RADIUS_M: '150', GEO_MAX_ACCURACY_M: '1000',
        WEEKLY_REPORT_ENABLED: 'TRUE', WEEKLY_REPORT_TO: 'owner@contoh.com:id, bos@contoh.com:ko', WEEKLY_REPORT_DAY: '1', WEEKLY_REPORT_HOUR: '8', BACKUP_ENABLED: 'TRUE', BACKUP_KEEP: '8'
      },
      lastSync: Date.now() - 42 * 60 * 1000,
      payroll: [
        { name: 'OWNER', category: 'GAJI', amount: 7500000, day: 10, active: true, notes: 'Gaji Manager (demo)' },
        { name: 'Sewa ruang kerja', category: 'BIAYA', amount: 3000000, day: 10, active: true, notes: 'Dibayar setiap bulan' }
      ]
    };
  }

  /** Proyek video contoh: AI drama Nina (channel bersama) & golf Bayu (lewat deadline). */
  function demoProjects(t) {
    function iso(d) { return d + 'T09:30:00.000Z'; }
    var A = 'Drama Recap (Client)', G = '@golf.daily (Client)';
    var projects = [
      { id: 'VG1', created: KPI.addDays(t, -3), channel: G, employee: 'BAYU', type: 'LONGFORM', title: 'Golf highlight Ep 12', qty: '', doneQty: 0, progress: 30, pace: 3, status: 'ACTIVE', deadline: KPI.addDays(t, -1), end: '', notes: 'Menunggu footage tambahan dari client', updated: iso(KPI.addDays(t, -2)) }
    ];
    var log = [];
    [['VG1', -3, 0, 15, 'potong footage'], ['VG1', -2, 15, 30, 'color grading']].forEach(function (x) {
      var p = projects.filter(function (y) { return y.id === x[0]; })[0];
      log.push({ date: KPI.addDays(t, x[1]), employee: p.employee, projectId: p.id, channel: p.channel, from: x[2], to: x[3], units: (x[3] - x[2]) / 100 * p.pace, note: x[4] });
    });
    // tugas khusus di luar channel (1.9)
    var tasks = [{ id: 'TD1', employee: 'SARI', title: 'Riset cara monetisasi channel YouTube yang cepat', mode: 'PROGRESS', target: 0, start: KPI.addDays(t, -3), deadline: KPI.addDays(t, 4),
      status: 'ACTIVE', progress: 30, notes: 'Rangkum 3 strategi + contoh channel, kirim ke manager', createdBy: 'OWNER', updated: iso(KPI.addDays(t, -1)), end: '' }];
    var taskLog = [{ date: KPI.addDays(t, -2), employee: 'SARI', taskId: 'TD1', from: 0, to: 15, qty: '', note: 'kumpulkan sumber' },
      { date: KPI.addDays(t, -1), employee: 'SARI', taskId: 'TD1', from: 15, to: 30, qty: '', note: 'bandingkan 5 channel' }];
    return { projects: projects, log: log, tasks: tasks, taskLog: taskLog };
  }
  /** Bersihkan & terapkan pembagian tugas ke channel (meniru writeTeam_ + membersToFields_ di backend). */
  function applyMembers(c, list) {
    var seen = {}, mem = [];
    (list || []).forEach(function (m) {
      var n = String((m && m.name) || '').trim().toUpperCase();
      if (!n || seen[n]) return; seen[n] = 1;
      var mode = String(m.mode).toUpperCase() === 'PROGRESS' ? 'PROGRESS' : 'COUNT';
      var t = m.target === '' || m.target == null ? '' : Number(String(m.target).replace(',', '.'));
      if (mode === 'COUNT' && t !== '' && (!isFinite(t) || t < 0 || t > 1000)) throw new Error('Target ' + n + ' tidak valid (0–1000).');
      mem.push({ name: n, label: String(m.label || '').trim().slice(0, 60), mode: mode, target: mode === 'COUNT' ? t : '', notes: String(m.notes || '').slice(0, 200) });
    });
    var cnt = mem.filter(function (m) { return m.mode === 'COUNT'; });
    c.members = mem; c.employees = mem.map(function (m) { return m.name; });
    c.kpiMode = mem.length && !cnt.length ? 'PROGRESS' : 'COUNT';
    if (cnt.length && cnt.every(function (m) { return m.target !== ''; })) c.target = Math.round(cnt.reduce(function (s, m) { return s + m.target; }, 0) * 100) / 100;
  }

  function hhmm(min) { return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0') + ':00'; }
  function demoAttendance(emps, r, t) {
    var out = [], habit = { OWNER: 520, RINA: 530, BAYU: 548, SARI: 528, DIMAS: 552, LUTFI: 525, MAYA: 535, NINA: 532 };
    for (var k = 30; k >= 1; k--) {
      var d = KPI.addDays(t, -k);
      if (KPI.dow(d) > 5) continue;
      emps.forEach(function (e) {
        if (!e.pin || e.position === 'BOSS') return;
        if (r() < 0.05) return; // bolos sesekali
        var inMin = (habit[e.name] || 530) + Math.round((r() - 0.5) * 30);
        var outMin = 1020 + Math.round(r() * 40) - 10;
        var ot = r() < 0.12 ? 60 + Math.round(r() * 120) : 0;
        out.push({ date: d, name: e.name, in: hhmm(inMin), out: hhmm(outMin + ot), lateMin: Math.max(0, inMin - 540), otMin: ot,
          otFor: ot ? 'Kejar target upload' : '', otBy: ot ? 'OWNER' : '', early: outMin < 1020 ? 'Urusan keluarga' : '', notes: '', updatedBy: e.name });
      });
    }
    return out;
  }
  function demoPermissions(t) {
    return [
      { id: 'DP1', created: new Date().toISOString(), name: 'SARI', type: 'SAKIT', from: KPI.addDays(t, -6), to: KPI.addDays(t, -5), time: '', reason: 'Demam, sudah ke dokter', hasAttachment: false, status: 'APPROVED', reviewedBy: 'OWNER', reviewNote: 'Cepat sembuh', reviewedAt: new Date().toISOString() },
      { id: 'DP2', created: new Date().toISOString(), name: 'BAYU', type: 'TERLAMBAT', from: t, to: t, time: '10:00', reason: 'Ban motor bocor', hasAttachment: false, status: 'PENDING', reviewedBy: '', reviewNote: '', reviewedAt: '' }
    ];
  }
  function nowJkt() {
    var s2 = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
    return { date: s2.slice(0, 10), time: s2.slice(11, 19), min: (+s2.slice(11, 13)) * 60 + (+s2.slice(14, 16)) };
  }
  var db = null;
  function load() {
    if (db) return db;
    db = Store.getJSON(KEY);
    if (!db || db.builtFor !== today()) {
      var fresh = build();
      if (db && db.employees) { fresh.employees = db.employees; fresh.config = db.config; }
      db = fresh;
      db.builtFor = today();
      save();
    }
    return db;
  }
  function save() { Store.setJSON(KEY, db); }
  function reset() { Store.set(KEY, null); db = null; }

  function userFrom(token) {
    var name = String(token || '').replace(/^demo\./, '');
    return load().employees.filter(function (e) { return e.name === name && e.active; })[0] || null;
  }

  /* ---------- YouTube palsu tapi konsisten ---------- */
  var TITLES = ['Perbandingan Gedung Tertinggi di Dunia', 'Resep Rendang 3 Jam', 'Lofi Hujan Sore untuk Belajar', 'Negara Terkaya 2026',
    'Jalan-jalan ke Labuan Bajo', 'Vlog Pagi di Pasar', 'Film Pendek: Pulang', 'Kucing vs Timun', 'Tips Golf untuk Pemula',
    'Top 10 Kota Terpadat', 'Musik Santai Malam', 'Street Food Bandung', 'Tutorial Ayunan Golf', 'Shorts: Prank Kantor',
    'Sejarah Uang Rupiah', 'Ranking Bandara Terbaik', 'Ngopi di Kaki Gunung', 'Behind the Scene Syuting'];
  function ytFor(c, idx) {
    if (!c.link) return null;
    var r = rng(hash(c.key));
    var id = 'UCdemo' + (1000 + idx);
    var vids = [];
    var nv = 18 + Math.floor(r() * 10);
    var size = 0.4 + r() * 3;
    for (var i = 0; i < nv; i++) {
      var age = Math.floor(r() * 75);
      var final = Math.round((800 + r() * r() * 90000) * size);
      vids.push({ id: 'v' + idx + '_' + i, ch: id, t: TITLES[Math.floor(r() * TITLES.length)] + (r() > 0.5 ? ' #shorts' : ''), age: age, final: final, tau: 2 + r() * 10, d: r() > 0.5 ? 40 + Math.floor(r() * 20) : 300 + Math.floor(r() * 900), lr: 0.02 + r() * 0.05 });
    }
    // video terbaru hari ini/kemarin agar terlihat "video baru"
    vids.push({ id: 'v' + idx + '_new', ch: id, t: TITLES[idx % TITLES.length] + ' (baru)', age: 0, final: Math.round(5000 * size), tau: 3, d: 55, lr: 0.05 });
    return { id: id, size: size, vids: vids, title: c.name.replace(/^@/, '').replace(/@.*$/, '').replace(/[._]/g, ' ').replace(/\(Client\)/, '').trim().replace(/\b\w/g, function (m) { return m.toUpperCase(); }), subsBase: Math.round(500 + r() * 40000 * size) };
  }
  function viewsAt(v, dayOffset) {
    var age = v.age - dayOffset; // umur video pada hari tsb
    if (age < 0) return null;
    return Math.round(v.final * (1 - Math.exp(-(age + 0.35) / v.tau)));
  }
  function ytAll() {
    var d = load(), t = today();
    var out = { lastSync: d.lastSync, prevDate: KPI.addDays(t, -1), channels: {}, videos: [] };
    d.channels.forEach(function (c, i) {
      var y = ytFor(c, i);
      if (!y) { out.channels[c.key] = { id: '', status: 'NO_LINK' }; return; }
      var tot = 0, totPrev = 0;
      y.vids.forEach(function (v) {
        var now = viewsAt(v, 0), prev = viewsAt(v, 1);
        tot += now || 0; totPrev += prev || 0;
        out.videos.push({
          id: v.id, ch: y.id, t: v.t, p: new Date(Date.now() - v.age * 864e5 - 3 * 3600e3).toISOString(), th: '',
          d: v.d, v: now, l: Math.round(now * v.lr), c: Math.round(now * v.lr / 8), dv: prev == null ? now : now - prev
        });
      });
      var subs = y.subsBase + Math.round(tot / 400), subsPrev = y.subsBase + Math.round(totPrev / 400);
      out.channels[c.key] = {
        id: y.id, title: y.title, handle: '@' + y.title.toLowerCase().replace(/\s+/g, ''), thumb: '', subs: subs, views: tot,
        videos: y.vids.length, updated: new Date(d.lastSync).toISOString(), status: 'OK', dSubs: subs - subsPrev, dViews: tot - totPrev
      };
    });
    return out;
  }
  function history(channelId, days) {
    var d = load(), out = { channelId: channelId, channel: [], videos: {} }, t = today();
    d.channels.forEach(function (c, i) {
      var y = ytFor(c, i);
      if (!y || y.id !== channelId) return;
      for (var k = days - 1; k >= 0; k--) {
        var date = KPI.addDays(t, -k), tot = 0, n = 0;
        y.vids.forEach(function (v) {
          var x = viewsAt(v, k);
          if (x != null) { tot += x; n++; (out.videos[v.id] = out.videos[v.id] || []).push([date, x]); }
        });
        out.channel.push({ d: date, subs: y.subsBase + Math.round(tot / 400), views: tot, videos: n });
      }
    });
    return out;
  }

  function channelStats(days) {
    var d = load(), out = {}, t = today();
    d.channels.forEach(function (c, i) {
      if (!(Number(c.targetViews) > 0 || Number(c.targetSubs) > 0)) return;
      var y = ytFor(c, i); if (!y) return;
      var rows = [];
      for (var k = days; k >= 0; k--) {
        var tot = 0;
        y.vids.forEach(function (v) { tot += viewsAt(v, k) || 0; });
        rows.push([KPI.addDays(t, -k), tot, y.subsBase + Math.round(tot / 400)]);
      }
      out[c.key] = rows;
    });
    return out;
  }
  function geoCheck(u, geo, date) {
    var c = load().config, mode = String(c.GEO_MODE || 'OFF').toUpperCase();
    var lat = parseFloat(c.OFFICE_LAT), lng = parseFloat(c.OFFICE_LNG), radius = Number(c.OFFICE_RADIUS_M) || 150;
    if (mode === 'OFF' || !isFinite(lat) || !isFinite(lng)) return { geo: 'OFF', dist: '' };
    var dinas = (load().permissions || []).some(function (p) { return p.name === u.name && p.type === 'DINAS_LUAR' && p.status === 'APPROVED' && p.from <= date && (p.to || p.from) >= date; });
    if (dinas) return { geo: 'DINAS', dist: '' };
    if (!geo || !isFinite(Number(geo.lat))) { if (mode === 'STRICT') throw new Error('Lokasi tidak terdeteksi. Izinkan akses lokasi (GPS) untuk aplikasi ini, lalu coba lagi. Bekerja di luar kantor? Ajukan izin "Dinas luar / WFH".'); return { geo: 'NA', dist: '' }; }
    var R = 6371000, r = Math.PI / 180, dLat = (geo.lat - lat) * r, dLng = (geo.lng - lng) * r;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat * r) * Math.cos(geo.lat * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    var dist = Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(a))));
    var inside = dist - Math.min(Number(geo.acc) || 0, 100) <= radius;
    if (!inside && mode === 'STRICT') throw new Error('Kamu berada ±' + (dist >= 1000 ? String(Math.round(dist / 100) / 10).replace('.', ',') + ' km' : dist + ' m') + ' dari kantor (batas ' + radius + ' m). Presensi masuk hanya bisa di kantor. Bekerja di luar kantor? Ajukan izin "Dinas luar / WFH".');
    return { geo: inside ? 'IN' : 'OUT', dist: dist };
  }

  /* ---------- aksi ---------- */
  function strip(c, admin) {
    var o = JSON.parse(JSON.stringify(c));
    if (!admin) { delete o.salary; delete o.salaryDate; }
    return o;
  }
  function getData(u) {
    var d = load(), admin = u.role === 'ADMIN';
    var seeAll = admin || u.role === 'VIEWER' || /true/i.test(d.config.EMPLOYEE_SEE_ALL);
    var t = today();
    d.channels.forEach(function (c) {
      c.current = d.reports.filter(function (r) { return r.channel === c.key && r.date === t; }).reduce(function (s, r) { return s + r.qty; }, 0);
    });
    var out = {
      user: { name: u.name, role: u.role, position: u.position || 'STAFF', lang: u.lang || '' }, today: t, serverTime: new Date().toISOString(), backendVersion: 'demo',
      config: d.config, channels: d.channels.map(function (c) { return strip(c, admin); }),
      employees: d.employees.filter(function (e) { return seeAll || e.name === u.name || e.role === 'ADMIN' || e.position; }).map(function (e) { return { name: e.name, role: e.role, active: e.active, position: e.position || 'STAFF', login: !!e.pin }; }),
      reports: d.reports.filter(function (r) { return seeAll || r.employee === u.name; }).map(function (r) { if (/^true$/i.test(String(d.config.REPORT_REVIEW_ENABLED))) return r; var o = {}; for (var k in r) o[k] = r[k]; o.review = ''; o.reviewNote = ''; o.reviewedBy = ''; return o; }),
      attendance: (d.attendance || []).filter(function (a) { return seeAll || a.name === u.name; }).map(function (a) {
        var o = Object.assign({}, a, { hasPhoto: !!a._photo, todoCount: (a.todo || []).length, completion: a.completion == null ? '' : a.completion });
        delete o._photo;
        if (a.name !== u.name) { delete o.todo; delete o.report; }
        return o;
      }),
      permissions: (d.permissions || []).filter(function (p) { return admin || p.name === u.name || (seeAll && p.status === 'APPROVED'); }).map(function (p) {
        if (admin || p.name === u.name) { var c = Object.assign({}, p); delete c._att; return c; }
        return { id: p.id, name: p.name, type: p.type, from: p.from, to: p.to, status: p.status, swap: p.swap || [] };
      }),
      ytLastSync: d.lastSync
    };
    out.projects = (d.projects || []).filter(function (p) { return seeAll || p.employee === u.name; });
    out.progressLog = (d.progressLog || []).filter(function (l) { return seeAll || l.employee === u.name; });
    out.tasks = (d.tasks || []).filter(function (x) { return seeAll || x.employee === u.name; });
    out.taskLog = (d.taskLog || []).filter(function (l) { return seeAll || l.employee === u.name; });
    out.alerts = [];
    out.channelRequests = (d.channelRequests || []).filter(function (r) { return admin || u.role === 'VIEWER' || r.employee === u.name; });
    out.payDay = (payrollItems().filter(function (x) { return x.category === 'GAJI' && x.name === u.name; })[0] || {}).day || 0;
    out.payDays = {};
    payrollItems().forEach(function (x) { if (x.category === 'GAJI' && x.day && (seeAll || x.name === u.name)) out.payDays[x.name] = x.day; });
    out.channelStats = channelStats(70);
    if (admin || u.role === 'VIEWER') out.admin = { employees: d.employees.map(function (e) { var o = Object.assign({}, e, { position: e.position || 'STAFF', login: !!e.pin }); if (!admin) delete o.pin; return o; }), spreadsheetUrl: '', configRaw: d.config, payroll: payrollItems(), reminderTo: admin ? ['owner@contoh.com'] : [], schedules: [], readOnly: !admin,
      backup: admin ? { last: d.lastBackup || null, folderUrl: '', keep: Number(d.config.BACKUP_KEEP) || 8, enabled: !/false/i.test(d.config.BACKUP_ENABLED), everyDays: 7 } : null,
      weeklyTo: admin ? String(d.config.WEEKLY_REPORT_TO || '').split(',').map(function (x) { var m = x.trim().split(':'); return m[0] ? { email: m[0], lang: m[1] || 'id' } : null; }).filter(Boolean) : [] };
    return out;
  }
  function clean(r, u) {
    var d = load(), t = today(), admin = u.role === 'ADMIN';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) throw new Error('Tanggal tidak valid.');
    if (r.date > t) throw new Error('Tidak bisa melapor untuk tanggal yang akan datang.');
    var back = Number(d.config.BACKDATE_DAYS) || 3;
    if (!admin && r.date < KPI.addDays(t, -back)) throw new Error('Laporan hanya bisa diisi/diubah maksimal ' + back + ' hari ke belakang. Hubungi admin.');
    var emp = admin && r.employee ? r.employee : u.name;
    var c = d.channels.filter(function (x) { return x.key === r.channel; })[0];
    if (!c) throw new Error('Channel tidak ditemukan.');
    if (!admin && c.employees.indexOf(emp) < 0) throw new Error('Kamu tidak terdaftar di channel ini.');
    var q = Number(r.qty);
    if (!isFinite(q) || q < 0) throw new Error('Jumlah tidak valid.');
    var det = detail(r);
    return { date: r.date, employee: emp, channel: c.key, division: c.division, task: r.task || c.indicator, qty: q, links: r.links || '', notes: r.notes || '', gen: det.gen, genFor: det.genFor, edit: det.edit, editPct: det.editPct };
  }
  /** Detail kerja (generate & editing) — aturan sama dengan backend cleanDetail_. */
  function detail(r) {
    function cnt(v, label) { if (v === '' || v == null) return 0; var n = Number(v); if (!isFinite(n) || n < 0 || n > 100 || Math.round(n) !== n) throw new Error('Jumlah ' + label + ' tidak valid (0–100).'); return n; }
    var gen = cnt(r.gen, 'video generate'), edit = cnt(r.edit, 'video editing'), pct = edit ? Number(r.editPct) : 0;
    if (edit && (!isFinite(pct) || pct < 0 || pct > 100)) throw new Error('Progres editing harus 0–100%.');
    return { gen: gen, genFor: gen ? (String(r.genFor).toUpperCase() === 'BESOK' ? 'BESOK' : 'HARI_INI') : '', edit: edit, editPct: edit ? Math.round(pct) : '' };
  }
  function canEdit(rep, u) {
    if (u.role === 'ADMIN') return;
    if (rep.employee !== u.name) throw new Error('Kamu hanya bisa mengubah laporanmu sendiri.');
    var back = Number(load().config.BACKDATE_DAYS) || 3;
    if (rep.date < KPI.addDays(today(), -back)) throw new Error('Laporan lebih dari ' + back + ' hari tidak bisa diubah. Hubungi admin.');
  }

  var A = {
    ping: function () { return { backendVersion: 'demo' }; },
    publicInfo: function () { var d = load(); return { company: d.config.COMPANY_NAME, backendVersion: 'demo', employees: d.employees.filter(function (e) { return e.active && e.pin; }).map(function (e) { return e.name; }).sort(), managers: d.employees.filter(function (e) { return e.active && e.position === 'MANAGER'; }).map(function (e) { return e.name; }) }; },
    login: function (b) {
      var e = load().employees.filter(function (x) { return x.name === String(b.name || '').toUpperCase() && x.active; })[0];
      if (!e || !e.pin || e.pin !== String(b.pin)) throw new Error('Nama atau PIN salah.');
      return { token: 'demo.' + e.name, user: { name: e.name, role: e.role, position: e.position || 'STAFF', lang: e.lang || '' } };
    }
  };
  var AUTH = {
    getData: function (b, u) { return getData(u); },
    getYouTube: function () { return ytAll(); },
    getHistory: function (b) { return history(b.channelId, Number(b.days) || 30); },
    submitReport: function (b, u) {
      var x = clean(b.report || {}, u);
      x.id = 'D' + Date.now().toString(36); x.ts = new Date().toISOString(); x.updatedBy = u.name;
      load().reports.push(x); save(); return { id: x.id, report: x };
    },
    updateReport: function (b, u) {
      var d = load(), rep = d.reports.filter(function (x) { return x.id === b.report.id; })[0];
      if (!rep) throw new Error('Laporan tidak ditemukan.');
      canEdit(rep, u);
      if (u.role !== 'ADMIN') b.report.employee = rep.employee;
      Object.assign(rep, clean(b.report, u), { updatedBy: u.name }); save(); return { ok: true };
    },
    deleteReport: function (b, u) {
      var d = load(), i = d.reports.findIndex(function (x) { return x.id === b.id; });
      if (i < 0) throw new Error('Laporan tidak ditemukan.');
      canEdit(d.reports[i], u);
      d.reports.splice(i, 1); save(); return { ok: true };
    },
    checkIn: function (b, u) {
      if (u.position === 'BOSS') throw new Error('Akun ini tidak memakai absensi.');
      var d = load(), n = nowJkt(), list = d.attendance = d.attendance || [];
      var ex = list.filter(function (a) { return a.name === u.name && a.date === n.date; })[0];
      var work = KPI.dow(n.date) <= 5 || (d.permissions || []).some(function (p) { return p.name === u.name && p.status === 'APPROVED' && (p.swap || []).indexOf(n.date) >= 0; });
      if (!ex) {
        if (!b.photo || !b.photo.data) throw new Error('Foto kedatangan wajib diambil langsung dari kamera.');
        var todo = (b.todo || []).filter(function (t) { return String(t.text || '').trim().length >= 2; });
        var g = geoCheck(u, b.geo, n.date);
        ex = { date: n.date, name: u.name, in: n.time, out: '', lateMin: work ? Math.max(0, n.min - 540) : 0, otMin: 0, otFor: '', otBy: '', early: '', notes: '', updatedBy: u.name, _photo: b.photo.data, todo: todo, report: null, completion: '', geo: g.geo, dist: g.dist };
        list.push(ex);
        try { save(); } catch (e) { ex._photo = ''; save(); }
      }
      var dcfg = KPI.normalizeConfig(d.config);
      var ar = KPI.arrival(ex, dcfg, KPI.permIndex((d.permissions || []).filter(function (p) { return p.name === u.name; }))[u.name] || {}, n.date);
      var isLate = work && (ar.code === 'TERLAMBAT' || ar.code === 'TERLAMBAT_IZIN');
      var lm = work ? ar.lateMin : 0;
      var lp = (d.permissions || []).filter(function (p) { return p.name === u.name && p.type === 'TERLAMBAT' && p.from === n.date && p.status !== 'REJECTED'; })[0];
      var pub = Object.assign({}, ex, { hasPhoto: true, todoCount: (ex.todo || []).length }); delete pub._photo;
      return { already: false, record: pub, workday: work, late: isLate, lateMin: lm, fine: isLate && ar.code === 'TERLAMBAT' ? 10000 : 0, footage: work && ar.code === 'FOOTAGE', footageMissed: isLate && ar.footage, footageMax: d.config.FOOTAGE_MAX_TIME || '11:00', latePermission: lp ? lp.status : null, serverTime: new Date().toISOString(), geo: { status: ex.geo || '', dist: ex.dist, radius: Number(d.config.OFFICE_RADIUS_M) || 150 } };
    },
    checkOut: function (b, u) {
      var d = load(), n = nowJkt();
      var ex = (d.attendance || []).filter(function (a) { return a.name === u.name && a.date === n.date; })[0];
      if (!ex) throw new Error('Kamu belum presensi masuk hari ini.');
      if (ex.out) return { already: true, record: ex };
      ex.out = n.time;
      if (b.overtime && b.overtime.reason) { ex.otMin = Math.max(0, n.min - Math.max(1020, KPI.toMin(ex.in))); ex.otFor = b.overtime.reason; ex.otBy = b.overtime.by; }
      if (KPI.dow(n.date) <= 5 && n.min < 1020) ex.early = b.earlyNote || '(tanpa keterangan)';
      var tasks = b.tasks || [];
      if (!tasks.length) { ex.out = ''; throw new Error('Laporan akhir wajib diisi.'); }
      var outputs = (b.outputs || []).map(function (o) { var x = Object.assign({}, o, detail(o)); x.qty = Number(o.qty) || 0; return x; }).filter(function (o) { return o.qty > 0 || o.gen > 0 || o.edit > 0; });
      outputs.forEach(function (o, i) {
        var c = d.channels.filter(function (x) { return x.key === o.channel; })[0];
        d.reports.push({ id: 'D' + Date.now().toString(36) + i, ts: new Date().toISOString(), date: n.date, employee: u.name, channel: o.channel, division: c ? c.division : '', task: c ? c.indicator : 'PRODUCTION', qty: o.qty, links: o.links || '', notes: 'Laporan presensi pulang', updatedBy: u.name, gen: o.gen, genFor: o.genFor, edit: o.edit, editPct: o.editPct });
      });
      if (b.projects && b.projects.length) AUTH.updateProgress({ updates: b.projects }, u);
      if (b.taskUpdates && b.taskUpdates.length) AUTH.updateTask({ updates: b.taskUpdates }, u);
      ex.report = { tasks: tasks, outputs: outputs, at: n.time };
      ex.completion = Math.round(tasks.reduce(function (s2, t) { return s2 + t.progress; }, 0) / tasks.length);
      save();
      var pub = Object.assign({}, ex, { hasPhoto: !!ex._photo, todoCount: (ex.todo || []).length }); delete pub._photo;
      return { record: pub, overtimeMin: ex.otMin, early: !!ex.early, outputsSaved: outputs.length, completion: ex.completion };
    },
    submitPermission: function (b, u) {
      var d = load(), p = b.permission || {};
      if (String(p.reason || '').trim().length < 3) throw new Error('Tuliskan alasan/keterangan izin.');
      var name = u.role === 'ADMIN' && p.name ? p.name : u.name, byAdmin = name !== u.name, footage = p.type === 'CARI_FOOTAGE', auto = byAdmin || footage;
      if (footage) {
        var n = nowJkt(), fmax = KPI.normalizeConfig(d.config).footageMax;
        if (String(p.reason || '').trim().length < 10) throw new Error('Tulis footage apa yang dicari dan untuk pekerjaan / channel apa (minimal 10 huruf).');
        if (!byAdmin) {
          if (p.from < n.date) throw new Error('Izin cari footage tidak bisa ditulis untuk tanggal yang sudah lewat. Hubungi manager.');
          if (p.from === n.date) {
            if ((d.attendance || []).some(function (a) { return a.name === name && a.date === n.date && a.in; })) throw new Error('Kamu sudah presensi masuk hari ini. Izin cari footage harus ditulis SEBELUM presensi masuk.');
            if (n.min > fmax) throw new Error('Sudah lewat batas cari footage (' + (d.config.FOOTAGE_MAX_TIME || '11:00') + '). Ajukan "Izin terlambat" dengan alasannya.');
          }
        }
        if ((d.permissions || []).some(function (x) { return x.name === name && x.type === 'CARI_FOOTAGE' && x.from === p.from && x.status !== 'REJECTED'; })) throw new Error('Izin cari footage untuk tanggal itu sudah ada.');
        p.to = p.from; p.time = d.config.FOOTAGE_MAX_TIME || '11:00';
      }
      var rec = { id: 'DP' + Date.now().toString(36), created: new Date().toISOString(), name: name, type: p.type, from: p.from, to: p.to || p.from, time: p.time || '', reason: p.reason,
        swap: p.type === 'TIDAK_MASUK' ? (p.swap || []).filter(Boolean).sort() : [], hasAttachment: !!(p.attachment && p.attachment.data), _att: p.attachment || null, status: auto ? 'APPROVED' : 'PENDING', reviewedBy: byAdmin ? u.name : footage ? 'OTOMATIS' : '', reviewNote: byAdmin ? 'Diinput oleh admin' : footage ? 'Izin cari footage: tanpa persetujuan' : '', reviewedAt: auto ? new Date().toISOString() : '' };
      (d.permissions = d.permissions || []).push(rec);
      try { save(); } catch (e) { }
      var pub = Object.assign({}, rec); delete pub._att;
      return { permission: pub };
    },
    cancelPermission: function (b, u) {
      var d = load(); d.permissions = (d.permissions || []).filter(function (x) { return !(x.id === b.id && (x.name === u.name || u.role === 'ADMIN')); }); save(); return { ok: true };
    },
    getAudit: function () { return { rows: [] }; },
    updateTask: function (b, u) {
      var d = load(), t = today(), name = u.role === 'ADMIN' && b.name ? b.name : u.name, n = 0;
      (b.updates || []).forEach(function (up) {
        var x = (d.tasks || []).filter(function (y) { return y.id === up.id; })[0]; if (!x || x.status !== 'ACTIVE') return;
        if (x.employee !== u.name && u.role !== 'ADMIN') throw new Error('Tugas "' + x.title + '" bukan milikmu.');
        var note = String(up.note || '').slice(0, 300);
        d.taskLog = d.taskLog || [];
        if (x.mode === 'COUNT') { var q = Number(up.qty); if (!(q > 0)) return; d.taskLog.push({ date: t, employee: x.employee, taskId: x.id, from: '', to: '', qty: q, note: note }); n++; return; }
        var to = Math.max(0, Math.min(100, Math.round(Number(up.progress)))); if (!isFinite(to) || to === x.progress) return;
        d.taskLog.push({ date: t, employee: x.employee, taskId: x.id, from: x.progress, to: to, qty: '', note: note });
        x.progress = to; x.updated = new Date().toISOString(); if (to >= 100) { x.status = 'DONE'; x.end = t; } n++;
      });
      save(); return { updated: n, tasks: (d.tasks || []).filter(function (x) { return x.employee === name; }) };
    },
    saveTodo: function (b, u) {
      var d = load(), n = nowJkt();
      var ex = (d.attendance || []).filter(function (a) { return a.name === u.name && a.date === n.date; })[0];
      if (!ex || !ex.in) throw new Error('Presensi masuk dulu, baru tulis to-do hari ini.');
      if (ex.out) throw new Error('Kamu sudah presensi pulang. To-do hari ini tidak bisa diubah lagi.');
      var todo = (b.todo || []).filter(function (t) { return String(t.text || '').trim().length >= 2; }).slice(0, 25);
      if (!todo.length) throw new Error('Tulis minimal 1 to-do / pekerjaan yang akan dikerjakan hari ini.');
      ex.todo = todo; save();
      var pub = Object.assign({}, ex, { hasPhoto: !!ex._photo, todoCount: todo.length }); delete pub._photo;
      return { record: pub };
    },
    setLang: function (b, u) { if (!/^(id|en|ko)$/.test(String(b.lang))) throw new Error('Bahasa tidak dikenal.'); u.lang = b.lang; save(); return { lang: b.lang }; },
    getAttendancePhoto: function (b, u) {
      if (u.role !== 'ADMIN' && u.role !== 'VIEWER') throw new Error('Foto absensi hanya bisa dilihat admin & pimpinan.');
      var a = (load().attendance || []).filter(function (x) { return x.name === b.name && x.date === b.date; })[0];
      if (!a || !a._photo) throw new Error('Foto tidak ditemukan.');
      return { mime: 'image/jpeg', data: a._photo };
    },
    saveProject: function (b, u) {
      var d = load(), p = b.project || {}, list = d.projects = d.projects || [], admin = u.role === 'ADMIN';
      if (p.id) {
        var x = list.filter(function (y) { return y.id === p.id; })[0];
        if (!x) throw new Error('Proyek tidak ditemukan.');
        if (!admin && x.employee !== u.name) throw new Error('Hanya bisa mengubah proyek milikmu.');
        Object.assign(x, { title: p.title || x.title, deadline: p.deadline || '', notes: p.notes || '', updated: new Date().toISOString() });
        if (p.status && p.status !== x.status) { x.status = p.status; x.end = p.status === 'ACTIVE' ? '' : today(); }
        save(); return { project: x };
      }
      var c = d.channels.filter(function (y) { return y.key === p.channel; })[0];
      if (!c) throw new Error('Channel tidak ditemukan.');
      var emp = admin && p.employee ? String(p.employee).toUpperCase() : u.name;
      var mm = KPI.channelMembers(c).filter(function (m) { return m.name === emp; })[0];
      var who = emp === u.name ? 'kamu' : emp.charAt(0) + emp.slice(1).toLowerCase();
      if (!mm) throw new Error(emp === u.name ? 'Kamu tidak terdaftar di channel ini.' : who + ' tidak terdaftar di channel ini.');
      if (mm.mode !== 'PROGRESS') throw new Error('Di channel ini ' + who + ' dihitung dari jumlah video, bukan proyek. Ubah pembagian tugas channel bila perlu (Admin → Channel → Ubah).');
      if (String(p.title || '').trim().length < 2) throw new Error('Tulis judul / nama video.');
      var sh = p.type === 'SHORTS';
      var np = { id: 'V' + Date.now().toString(36), created: today(), channel: c.key, employee: emp, type: sh ? 'SHORTS' : 'LONGFORM', title: p.title, qty: sh ? Number(p.qty) || 7 : '', doneQty: 0, progress: 0, pace: sh ? 1 : 3, status: 'ACTIVE', deadline: p.deadline || '', end: '', notes: p.notes || '', updated: new Date().toISOString() };
      list.push(np); save(); return { project: np };
    },
    updateProgress: function (b, u) {
      var d = load(), t = today(), name = u.role === 'ADMIN' && b.name ? b.name : u.name;
      (b.updates || []).forEach(function (up) {
        var x = (d.projects || []).filter(function (y) { return y.id === up.id; })[0]; if (!x || x.status !== 'ACTIVE') return;
        if (x.employee !== u.name && u.role !== 'ADMIN') throw new Error('Proyek ' + x.title + ' bukan milikmu.');
        var to = x.type === 'SHORTS' ? Math.round(Math.min(x.qty, up.doneQty) / x.qty * 100) : Math.max(0, Math.min(100, up.progress));
        (d.progressLog = d.progressLog || []).push({ date: t, employee: x.employee, projectId: x.id, channel: x.channel, from: x.progress, to: to, units: (to - x.progress) / 100 * x.pace, note: String(up.note || '').slice(0, 300) });
        x.progress = to; x.updated = new Date().toISOString(); if (x.type === 'SHORTS') x.doneQty = up.doneQty; if (to >= 100) { x.status = 'DONE'; x.end = t; }
      });
      save(); return { updated: (b.updates || []).length, alert: null, projects: (d.projects || []).filter(function (p) { return p.employee === name; }) };
    },
    getAttendanceDetail: function (b, u) {
      if (!(b.name === u.name || u.role === 'ADMIN' || u.role === 'VIEWER')) throw new Error('Tidak punya akses.');
      var a = (load().attendance || []).filter(function (x) { return x.name === b.name && x.date === b.date; })[0];
      if (!a) throw new Error('Data presensi tidak ditemukan.');
      var o = Object.assign({}, a, { hasPhoto: !!a._photo, todoCount: (a.todo || []).length, todo: a.todo || [], report: a.report || null }); delete o._photo;
      return { record: o, canSeePhoto: (u.role === 'ADMIN' || u.role === 'VIEWER') && !!a._photo, location: '' };
    },
    getAttachment: function (b) {
      var p = (load().permissions || []).filter(function (x) { return x.id === b.id; })[0];
      if (!p || !p._att) throw new Error('Lampiran tidak ditemukan (demo).');
      return { mime: p._att.mime, name: 'surat.jpg', data: p._att.data };
    },
    changePin: function (b, u) {
      if (String(b.oldPin) !== u.pin) throw new Error('PIN lama salah.');
      if (!/^\d{4,8}$/.test(String(b.newPin))) throw new Error('PIN baru harus 4–8 digit angka.');
      u.pin = String(b.newPin); save(); return { token: 'demo.' + u.name };
    }
  };
  function demoLinkName(l) { var m = String(l).match(/\/@([^\/?#\s]+)/) || String(l).match(/\/(?:user|c)\/([^\/?#\s]+)/); return m ? m[1] : 'Channel ' + String(l).replace(/[?#].*$/, '').slice(-6); }
  AUTH.submitChannelChanges = function (b, u) {
    var d = load(), name = u.role === 'ADMIN' && b.name ? b.name : u.name, list = d.channelRequests = d.channelRequests || [], n = 0;
    (b.stop || []).forEach(function (x, i) {
      if (list.some(function (r) { return r.status === 'PENDING' && r.employee === name && r.kind === 'STOP' && r.channel === x.key; })) return;
      list.push({ id: 'DU' + Date.now().toString(36) + 's' + i, created: new Date().toISOString(), employee: name, kind: 'STOP', channel: x.key, link: '', title: '', label: '', reason: x.reason || 'LAINNYA', note: x.note || '', status: 'PENDING', by: u.name }); n++;
    });
    (b.add || []).forEach(function (l, i) {
      var link = String(l).replace(/[?#].*$/, '');
      if (list.some(function (r) { return r.status === 'PENDING' && r.employee === name && r.kind === 'ADD' && r.link === link; })) return;
      list.push({ id: 'DU' + Date.now().toString(36) + 'a' + i, created: new Date().toISOString(), employee: name, kind: 'ADD', channel: '', link: link, title: demoLinkName(link), label: b.label || '', reason: '', note: '', status: 'PENDING', by: u.name }); n++;
    });
    if (!n) throw new Error('Tidak ada perubahan baru untuk diajukan (mungkin sudah diajukan sebelumnya).');
    save(); return { added: n, requests: list.filter(function (r) { return r.status === 'PENDING'; }) };
  };
  AUTH.setChannelMilestone = function (b, u) {
    var d = load(), c = d.channels.filter(function (x) { return x.key === b.key; })[0], admin = u.role === 'ADMIN';
    if (!c) throw new Error('Channel tidak ditemukan. Muat ulang data lalu coba lagi.');
    if (!admin && c.employees.indexOf(u.name) < 0) throw new Error('Hanya pemegang channel ini atau manager yang bisa memperbarui milestone-nya.');
    var goal = Number(d.config.WATCH_HOURS_GOAL) || 4000, total = Number(d.config.SHORTS_PER_CHANNEL) || 4;
    if (b.watchHours !== '' && b.watchHours != null) c.watchHours = Number(b.watchHours) || 0;
    var toShorts = !!b.toShorts && c.phase !== 'SHORTS', toLong = !!b.toLongform && c.phase === 'SHORTS' && admin;
    if (toShorts && !admin && !((c.watchHours || 0) >= goal)) throw new Error('Fase Shorts baru bisa dipilih setelah jam tayang mencapai ' + goal + ' jam. Isi jam tayang terbaru dari YouTube Studio.');
    var plain = function (m) { return { name: m.name, label: m.label, mode: m.mode, target: m.mode === 'COUNT' ? m.target : '' }; };
    if (toShorts) { c.phase = 'SHORTS'; c.phaseDate = today(); }
    if (toLong) { c.phase = ''; c.phaseDate = today(); applyMembers(c, KPI.channelMembers(c).map(function (m) { return m.label === 'Shorts' ? { name: m.name, label: 'Long-form', mode: 'COUNT', target: 1 } : plain(m); })); }
    if (toShorts || toLong) c.employees.forEach(function (n) {
      var sh = d.channels.filter(function (x) { return x.phase === 'SHORTS' && x.employees.indexOf(n) >= 0; });
      sh.forEach(function (x) { applyMembers(x, KPI.channelMembers(x).map(function (m) { return m.name === n ? { name: n, label: 'Shorts', mode: 'COUNT', target: total } : plain(m); })); });
    });
    save(); return { ok: true, key: c.key, phase: c.phase || '', watchHours: c.watchHours || 0 };
  };
  AUTH.cancelChannelRequest = function (b, u) {
    var d = load(); d.channelRequests = (d.channelRequests || []).filter(function (r) { return !(r.id === b.id && r.status === 'PENDING' && (r.employee === u.name || u.role === 'ADMIN')); }); save(); return { ok: true };
  };
  var ADMIN = {
    reviewReports: function (b, u) {
      var d = load(), n = 0;
      (b.items || []).forEach(function (it) {
        var r = d.reports.filter(function (x) { return x.id === it.id; })[0];
        if (!r) return;
        if (it.status === 'REVISI' && String(it.note || '').trim().length < 3) throw new Error('Tulis apa yang perlu direvisi.');
        r.review = it.status === 'REVISI' ? 'REVISI' : it.status === 'OK' ? 'OK' : ''; r.reviewNote = it.status === 'REVISI' ? it.note : ''; r.reviewedBy = r.review ? u.name : ''; n++;
      });
      save(); return { ok: true, updated: n };
    },
    reviewChannelRequests: function (b, u) {
      var d = load(), results = [], applied = 0;
      (b.items || []).slice().sort(function (x, y) { var k = function (i) { var r = (d.channelRequests || []).filter(function (q) { return q.id === i.id; })[0]; return r && r.kind === 'STOP' ? 0 : 1; }; return k(x) - k(y); }).forEach(function (it) {
        var r = (d.channelRequests || []).filter(function (q) { return q.id === it.id && q.status === 'PENDING'; })[0];
        if (!r) return results.push({ id: it.id, ok: false, message: 'Usulan tidak ditemukan.' });
        try {
          var msg = 'ditolak';
          if (it.approve !== false) {
            if (r.kind === 'STOP') {
              var c = d.channels.filter(function (x) { return x.key === r.channel; })[0];
              if (c) ADMIN.updateChannel({ channel: { row: c.row, key: c.key, fields: { members: KPI.channelMembers(c).filter(function (m) { return m.name !== r.employee; }).map(function (m) { return { name: m.name, label: m.label, mode: m.mode, target: m.mode === 'COUNT' ? m.target : '' }; }) } } });
              msg = 'dilepas dari ' + r.channel;
            } else {
              var nm = String(it.name || r.title || demoLinkName(r.link)).trim(), base = nm, k = 2;
              while (load().channels.some(function (x) { return x.key.toUpperCase() === nm.toUpperCase(); })) nm = base + ' (' + (k++) + ')';
              ADMIN.addChannel({ channel: { name: nm, type: 'DEV CHANNEL', link: r.link, indicator: 'PRODUCTION', members: [{ name: r.employee, label: it.label || r.label || '', mode: it.mode === 'PROGRESS' ? 'PROGRESS' : 'COUNT', target: it.mode === 'PROGRESS' ? '' : (it.target === '' || it.target == null ? 1 : Number(it.target)) }] } });
              msg = 'channel baru: ' + nm; r.title = nm;
            }
            applied++;
          }
          r = (load().channelRequests || []).filter(function (q) { return q.id === it.id; })[0];
          r.status = it.approve === false ? 'REJECTED' : 'APPROVED'; r.reviewedBy = u.name; r.reviewNote = msg; r.reviewedAt = new Date().toISOString();
          results.push({ id: it.id, ok: true, employee: r.employee, message: msg });
        } catch (e) { results.push({ id: it.id, ok: false, employee: r.employee, message: e.message }); }
      });
      save(); return { results: results, applied: applied, failed: results.filter(function (x) { return !x.ok; }).length };
    },
    updateChannel: function (b) {
      var d = load(), c = d.channels.filter(function (x) { return x.row === b.channel.row && x.key === b.channel.key; })[0];
      if (!c) throw new Error('Channel tidak ditemukan.');
      var f = b.channel.fields || {};
      if (Array.isArray(f.members)) applyMembers(c, f.members);
      Object.keys(f).forEach(function (k) {
        if (k === 'members') return;
        if (k === 'employees') c.employees = (Array.isArray(f[k]) ? f[k] : String(f[k]).split(/[,&]/)).map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
        else if (k === 'target') c.target = Number(f[k]) || 0;
        else if (k === 'minDuration') c.minDuration = Number(f[k]) || 0;
        else if (k === 'targetViews' || k === 'targetSubs') c[k] = Number(String(f[k]).replace(/\D/g, '')) || 0;
        else c[k] = f[k];
      });
      if (f.name) {
        var old = c.key, nk = f.name.replace(/\s+/g, ' ').trim();
        if (nk !== old && d.channels.some(function (x) { return x !== c && x.key.toUpperCase() === nk.toUpperCase(); })) throw new Error('Channel dengan nama ini sudah ada.');
        c.key = c.name = nk;
        d.reports.forEach(function (r) { if (r.channel === old) r.channel = c.key; });
        (d.projects || []).forEach(function (p) { if (p.channel === old) p.channel = c.key; });
        (d.progressLog || []).forEach(function (l) { if (l.channel === old) l.channel = c.key; });
      }
      if (f.type) c.division = div(f.type);
      if (f.link !== undefined) { c.linkNote = c.link ? '' : c.linkNote; }
      ensureEmployees(); save(); return { ok: true };
    },
    addChannel: function (b) {
      var d = load(), c = b.channel;
      if (!String(c.name || '').trim()) throw new Error('Nama channel wajib diisi.');
      if (d.channels.some(function (x) { return x.key.toUpperCase() === String(c.name).replace(/\s+/g, ' ').trim().toUpperCase(); })) throw new Error('Channel dengan nama ini sudah ada.');
      var tmp = { target: Number(c.target) || 0, employees: [], kpiMode: c.kpiMode };
      if (Array.isArray(c.members)) { applyMembers(tmp, c.members); c.employees = tmp.employees.join(', '); c.kpiMode = tmp.kpiMode; c.target = tmp.target; }
      d.channels.push({
        members: tmp.members || [],
        row: d.channels.length + 3, key: c.name.trim(), name: c.name.trim(), type: c.type, division: div(c.type), link: c.link || '', linkNote: '',
        indicator: c.indicator || 'PRODUCTION', target: Number(c.target) || 0, current: 0, notes: c.notes || '',
        employees: String(c.employees || '').split(/[,&]/).map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean),
        salary: c.salary || '', salaryDate: c.salaryDate || '', minDuration: Number(c.minDuration) || 0, kpiMode: c.kpiMode === 'PROGRESS' ? 'PROGRESS' : 'COUNT',
        targetViews: Number(String(c.targetViews || '').replace(/\D/g, '')) || 0, targetSubs: Number(String(c.targetSubs || '').replace(/\D/g, '')) || 0
      });
      ensureEmployees(); save(); return { ok: true };
    },
    saveEmployee: function (b) {
      var d = load(), e = b.employee, name = String(e.name || '').trim().toUpperCase();
      if (!name) throw new Error('Nama wajib diisi.');
      var f = d.employees.filter(function (x) { return x.name === name; })[0];
      var pin = e.login === false ? '' : String(e.pin || (f && f.pin) || Math.floor(100000 + Math.random() * 900000));
      if (f) { f.role = e.role; f.active = e.active !== false; f.pin = pin; f.position = e.position || 'STAFF'; if (e.notes != null) f.notes = e.notes; if (e.lang !== undefined) f.lang = e.lang; if (e.email !== undefined) f.email = e.email; }
      else d.employees.push({ name: name, role: e.role || 'EMPLOYEE', pin: pin, active: e.active !== false, notes: e.notes || '', position: e.position || 'STAFF' });
      save(); return { employees: d.employees.map(function (x) { return Object.assign({}, x, { position: x.position || 'STAFF', login: !!x.pin }); }) };
    },
    saveConfig: function (b) { var d = load(); Object.assign(d.config, b.config || {}); save(); return { config: d.config }; },
    syncYouTube: function () { load().lastSync = Date.now(); save(); return ytAll(); },
    savePayrollItem: function (b) {
      var d = load(), it = b.item || {};
      if (!String(it.name || '').trim()) throw new Error('Nama / keterangan wajib diisi.');
      var row = { name: it.category === 'BIAYA' ? String(it.name).trim() : String(it.name).trim().toUpperCase(), category: it.category === 'BIAYA' ? 'BIAYA' : 'GAJI', amount: Number(it.amount) || 0, day: Number(it.day) || 0, active: it.active !== false, notes: it.notes || '' };
      var i = Number(it.row) - 2;
      if (i >= 0 && d.payroll[i]) d.payroll[i] = row; else d.payroll.push(row);
      save(); return { payroll: payrollItems() };
    },
    reviewPermission: function (b, u) {
      var p = (load().permissions || []).filter(function (x) { return x.id === b.id; })[0];
      if (!p) throw new Error('Pengajuan tidak ditemukan.');
      if (p.name === u.name) throw new Error('Izin milikmu sendiri harus disetujui manager lain.');
      p.status = b.status; p.reviewedBy = u.name; p.reviewNote = b.note || ''; p.reviewedAt = new Date().toISOString();
      save(); return { permission: p };
    },
    setAttendance: function (b, u) {
      var d = load(), r = b.record || {}, list = d.attendance = d.attendance || [];
      var i = list.findIndex(function (a) { return a.name === r.name && a.date === r.date; });
      if (r.remove) { if (i >= 0) list.splice(i, 1); save(); return { ok: true }; }
      var rec = { date: r.date, name: r.name, in: (r.in || '') + ':00', out: r.out ? r.out + ':00' : '', lateMin: Math.max(0, KPI.toMin(r.in) - 540), otMin: r.otFor && r.out ? Math.max(0, KPI.toMin(r.out) - 1020) : 0, otFor: r.otFor || '', otBy: r.otBy || '', early: '', forgot: !!r.forgot, notes: r.notes || 'Dikoreksi oleh ' + u.name, updatedBy: u.name };
      if (i >= 0) list[i] = rec; else list.push(rec);
      save(); return { ok: true, record: rec };
    },
    saveTask: function (b, u) {
      var d = load(), p = b.task || {}, t = today(), list = d.tasks = d.tasks || [], x;
      if (p.id) { x = list.filter(function (y) { return y.id === p.id; })[0]; if (!x) throw new Error('Tugas tidak ditemukan.'); }
      else {
        var e = d.employees.filter(function (y) { return y.name === String(p.employee || '').toUpperCase() && y.active; })[0];
        if (!e) throw new Error('Karyawan tidak ditemukan / tidak aktif.');
        x = { id: 'T' + Date.now().toString(36), employee: e.name, title: '', mode: 'PROGRESS', target: 0, start: t, deadline: '', status: 'ACTIVE', progress: 0, notes: '', createdBy: u.name, end: '' };
      }
      ['title', 'start', 'deadline', 'notes'].forEach(function (k) { if (p[k] !== undefined) x[k] = String(p[k] || '').trim(); });
      if (p.mode !== undefined) x.mode = p.mode === 'COUNT' ? 'COUNT' : 'PROGRESS';
      if (p.target !== undefined) x.target = Number(p.target) || 0;
      if (x.title.length < 3) throw new Error('Tulis nama tugas (minimal 3 huruf).');
      if (x.mode === 'PROGRESS' && !x.deadline) throw new Error('Isi deadline tugas.');
      if (x.deadline && x.deadline < x.start) throw new Error('Deadline tidak boleh sebelum tanggal mulai.');
      if (x.mode === 'COUNT' && !(x.target > 0)) throw new Error('Isi target jumlah per hari (lebih dari 0).');
      if (p.status && p.status !== x.status) {
        x.status = p.status; x.end = p.status === 'ACTIVE' ? '' : t;
        if (p.status === 'DONE' && x.mode === 'PROGRESS' && x.progress < 100) { (d.taskLog = d.taskLog || []).push({ date: t, employee: x.employee, taskId: x.id, from: x.progress, to: 100, qty: '', note: 'Ditandai selesai oleh ' + u.name }); x.progress = 100; }
      }
      x.updated = new Date().toISOString();
      if (!p.id) list.push(x);
      save(); return { task: x };
    },
    deleteTask: function (b) {
      var d = load(); d.tasks = (d.tasks || []).filter(function (x) { return x.id !== b.id; }); d.taskLog = (d.taskLog || []).filter(function (l) { return l.taskId !== b.id; });
      save(); return { ok: true };
    },
    deletePayrollItem: function (b) { var d = load(); d.payroll.splice(Number(b.row) - 2, 1); save(); return { payroll: payrollItems() }; },
    sendReminderTest: function () { return { to: ['owner@contoh.com'], date: '', total: 0, items: 0 }; },
    sendDailyTest: function () { var d = load(); return { to: String(d.config.DAILY_DIGEST_TO || 'owner@contoh.com').split(/[,\s]+/).filter(Boolean) }; },
    sendWeeklyTest: function () { var d = load(); return { to: String(d.config.WEEKLY_REPORT_TO || 'owner@contoh.com').split(',').map(function (x) { var m = x.trim().split(':'); return m[0] + ' (' + (m[1] || 'id') + ')'; }) }; },
    backupNow: function (b, u) {
      var d = load(), name = 'Studio Demo — BACKUP ' + new Date().toISOString().slice(0, 16).replace('T', ' ');
      d.lastBackup = { ts: Date.now(), name: name, id: 'demo', url: '', by: u.name };
      save(); return { last: d.lastBackup, folderUrl: '', keep: Number(d.config.BACKUP_KEEP) || 8, enabled: true, everyDays: 7 };
    }
  };
  function payrollItems() {
    var d = load(), people = {}, order = [];
    if (!d.payroll) d.payroll = [];
    var inPay = {};
    d.payroll.forEach(function (x) { if (x.category === 'GAJI') inPay[x.name] = 1; });
    d.channels.forEach(function (c) {
      c.employees.forEach(function (n) {
        if (inPay[n]) return;
        if (!people[n]) { people[n] = { s: [], dt: [] }; order.push(n); }
        if (c.salary && people[n].s.indexOf(c.salary) < 0) people[n].s.push(c.salary);
        if (c.salaryDate && people[n].dt.indexOf(c.salaryDate) < 0) people[n].dt.push(c.salaryDate);
      });
    });
    var out = order.filter(function (n) { return people[n].s.length; }).map(function (n) {
      var m = String(people[n].dt[0] || '').match(/(\d{1,2})/);
      return { source: 'CHANNEL', name: n, category: 'GAJI', amount: Number(String(people[n].s[0]).replace(/\D/g, '')) || 0, label: people[n].s.join(' / '), day: m ? +m[1] : 0, schedule: people[n].dt.join(' / '), active: true, notes: '' };
    });
    d.payroll.forEach(function (x, i) { out.push(Object.assign({ source: 'PAYROLL', row: i + 2, label: '', schedule: 'Tanggal ' + x.day + ' setiap bulan' }, x)); });
    return out;
  }
  function ensureEmployees() {
    var d = load(), have = {};
    d.employees.forEach(function (e) { have[e.name] = 1; });
    d.channels.forEach(function (c) { c.employees.forEach(function (n) { if (!have[n]) { have[n] = 1; d.employees.push({ name: n, role: 'EMPLOYEE', pin: String(Math.floor(100000 + Math.random() * 900000)), active: true, notes: 'Ditambahkan otomatis' }); } }); });
  }

  function handle(body) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var a = body.action;
          if (A[a]) return resolve(A[a](body));
          var u = userFrom(body.token);
          if (!u) { var e = new Error('Sesi berakhir, silakan login lagi.'); e.code = 'AUTH'; throw e; }
          if (ADMIN[a]) { if (u.role !== 'ADMIN') throw new Error('Hanya admin.'); return resolve(ADMIN[a](body, u)); }
          if (AUTH[a]) return resolve(AUTH[a](body, u));
          throw new Error('Aksi tidak dikenal: ' + a);
        } catch (err) { reject(err); }
      }, 180 + Math.random() * 220);
    });
  }

  return { handle: handle, reset: reset };
})();
