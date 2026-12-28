/* Dashboard > New Tactical: ringkasan progres dari tabel tactical_data. */
(function () {
  'use strict';
  var mgmt = window.RontMgmt;
  var anchor = document.getElementById('nav-tactical');
  if (!mgmt || !anchor) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return escapeHtml(v); };
  var num = function (n) { return Number(n || 0).toLocaleString('id-ID'); };
  var charts = {}, data = null;
  var month = ''; // bulan yang dipilih untuk grafik harian
  // Urutan tampil tetap; variasi penulisan status digabung ke nama yang sama.
  var GROUPS = [
    ['OPEN', /^OPEN$/, '#FF9900'], ['ASSIGN', /^ASSIGN(ED)?$/, '#6A3FC4'], ['KENDALA', /^KENDALA/, '#EC1C24'],
    ['CANCEL', /^CANCEL(L?ED)?$/, '#8A8F98'], ['CLOSE', /^CLOSED?$/, '#1F6FD1'], ['COMPLETE', /^COMPLETED?$/, '#12A150']
  ];

  function grouped(statuses) {
    var result = GROUPS.map(function (g) { return { status: g[0], count: 0, color: g[2] }; });
    var other = { status: 'LAINNYA', count: 0, color: '#14213D', names: [] };
    statuses.forEach(function (s) {
      var i = GROUPS.findIndex(function (g) { return g[1].test(s.status); });
      if (i >= 0) result[i].count += s.count;
      else if (s.count) { other.count += s.count; other.names.push(s.status); }
    });
    // Status di luar daftar tetap ditampilkan agar jumlahnya cocok dengan TOTAL.
    if (other.count) result.push(other);
    return result;
  }

  function monthName(value) {
    return new Date(value + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
  }

  /* ---------- Menu dan kerangka halaman ---------- */
  anchor.insertAdjacentHTML('afterend',
    '<a class="sub-nav-item" id="nav-newtactical" onclick="switchPage(\'newtactical\')"><span class="nav-icon-bullet"></span> New Tactical</a>');
  function chartCard(title, canvas, extra) {
    return '<div class="mg-card"><div class="nt-head"><h3>' + title + '</h3>' + (extra || '') + '</div><div class="nt-chart"><canvas id="' + canvas + '"></canvas></div></div>';
  }
  function monthPicker(id) {
    return '<select class="form-select nt-month" id="' + id + '" aria-label="Pilih bulan"></select>';
  }
  function monthlyCard(title, key) {
    return '<div class="mg-card"><h3>' + title + '</h3><div class="nt-month-sum" id="ntSum' + key + '"></div><div class="mg-scroll nt-month-table"><table class="mg-table" id="ntTable' + key + '"></table></div></div>';
  }
  function tableCard(title, id) {
    return '<div class="mg-card"><h3>' + title + '</h3><div class="mg-scroll nt-dev"><table class="mg-table" id="' + id + '"></table></div></div>';
  }

  mgmt.addPage('newtactical', 'New Tactical', 'Progres tactical dari data import terakhir', load,
    '<p class="mg-message" id="ntMsg" role="status"></p>' +
    '<div class="nt-badges" id="ntBadges"></div>' +
    '<div class="nt-cols">' +
      chartCard('Complete + Close per hari', 'ntDaily', monthPicker('ntMonthA')) +
      '<div class="mg-card"><h3>Persentase per status</h3><div class="nt-donut"><div class="nt-chart"><canvas id="ntStatus"></canvas></div><div class="nt-legend" id="ntLegend"></div></div></div>' +
      chartCard('Tren total Close + Complete per bulan', 'ntTrend') +
      monthlyCard('Bulanan Close + Complete', 'Done') +
      '<div class="mg-card"><h3>Perolehan Close + Complete per Service Area</h3><div class="nt-areas" id="ntAreas"></div></div>' +
      chartCard('Tren total Kendala per bulan', 'ntKendalaTrend') +
      monthlyCard('Bulanan Kendala', 'Kendala') +
      '<div class="mg-card"><h3>Perolehan Kendala per Service Area</h3><div class="nt-areas" id="ntKendalaAreas"></div></div>' +
      '<div class="mg-card"><h3>Kendala</h3><div class="nt-reasons"><div class="nt-total" id="ntKendala">0</div><p class="mg-muted">10 keterangan terbanyak</p><div id="ntReasons"></div></div></div>' +
    '</div>' +
    '<h2 class="nt-divider"><span>Compare Tactical</span></h2>' +
    '<div class="nt-cols nt-compare">' +
      chartCard('Complete + Close vs Complete config harian', 'ntCmpDaily', monthPicker('ntMonthB')) +
      tableCard('Deviasi harian', 'ntDevDaily') +
      chartCard('Complete + Close vs Complete config bulanan', 'ntCmpMonthly') +
      '<div class="nt-full">' + tableCard('Deviasi bulanan', 'ntDevMonthly') + '</div>' +
    '</div>');

  ['ntMonthA', 'ntMonthB'].forEach(function (id) {
    $(id).addEventListener('change', function () { month = this.value; renderDaily(); drawCharts(); });
  });
  // Warna teks chart mengikuti mode terang/gelap.
  new MutationObserver(function () { if (data) drawCharts(); })
    .observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- Data ---------- */
  function message(text) { $('ntMsg').textContent = text || ''; $('ntMsg').className = 'mg-message error'; }

  function load() {
    message('');
    return mgmt.rpc('tactical_dashboard').then(function (d) {
      data = d;
      render();
    }).catch(function (err) { message('Gagal memuat New Tactical: ' + err.message); });
  }

  function badge(label, value, main) {
    return '<div class="nt-badge' + (main ? ' main' : '') + '"><span>' + esc(label) + '</span><b>' + num(value) + '</b></div>';
  }

  // Rekap per bulan dari data harian (12 bulan terakhir).
  function monthly() {
    var map = {};
    data.daily.forEach(function (d) {
      var key = d.day.slice(0, 7);
      var m = map[key] || (map[key] = { month: key, done: 0, kendala: 0, config: 0 });
      m.done += d.done; m.kendala += d.kendala; m.config += d.config;
    });
    return Object.keys(map).sort().map(function (k) { return map[k]; });
  }
  function daysOfMonth() { return data.daily.filter(function (d) { return d.day.slice(0, 7) === month; }); }
  function dayName(value) { return String(Number(value.slice(8))); }

  function render() {
    $('pageSubtitle').innerText = data.last_import ? 'Data import terakhir: ' + data.last_import : 'Belum ada data import';
    var list = grouped(data.statuses);
    $('ntBadges').innerHTML = list.map(function (s) { return badge(s.status, s.count); }).join('') + badge('TOTAL', data.total, true);

    var months = monthly();
    if (!months.some(function (m) { return m.month === month; })) month = months[months.length - 1].month;
    var options = months.slice().reverse().map(function (m) { return '<option value="' + m.month + '">' + esc(monthName(m.month)) + '</option>'; }).join('');
    $('ntMonthA').innerHTML = $('ntMonthB').innerHTML = options;

    renderSummary('Done', months, 'done', false);
    renderSummary('Kendala', months, 'kendala', true);
    renderAreas('ntAreas', data.areas.map(function (a) { return { area: a.area, count: a.complete + a.close }; }), 'Belum ada Close atau Complete.');
    renderAreas('ntKendalaAreas', data.kendala_areas, 'Tidak ada kendala.');
    renderReasons();
    renderDeviation('ntDevMonthly', 'Bulan', months.slice().reverse(), function (m) { return monthName(m.month); });
    renderDaily();
    drawCharts();
  }

  function renderDaily() {
    $('ntMonthA').value = $('ntMonthB').value = month;
    renderDeviation('ntDevDaily', 'Tanggal', daysOfMonth(), function (d) { return d.day.split('-').reverse().join('/'); });
  }

  // lowerIsBetter: kenaikan kendala diberi warna merah.
  function renderSummary(key, months, field, lowerIsBetter) {
    var current = months[months.length - 1][field];
    var previous = months.length > 1 ? months[months.length - 2][field] : 0;
    var diff = current - previous;
    var tone = diff === 0 ? '' : (diff > 0) !== lowerIsBetter ? 'up' : 'down';
    $('ntSum' + key).innerHTML = '<div><small>Bulan ini</small><b>' + num(current) + '</b></div>' +
      '<div><small>Bulan lalu</small><b>' + num(previous) + '</b></div>' +
      '<div><small>Selisih</small><b class="' + tone + '">' + (diff > 0 ? '+' : '') + num(diff) + '</b></div>';
    $('ntTable' + key).innerHTML = '<thead><tr><th>Bulan</th><th>Total</th></tr></thead><tbody>' +
      months.slice().reverse().map(function (m) { return '<tr><td>' + esc(monthName(m.month)) + '</td><td><b>' + num(m[field]) + '</b></td></tr>'; }).join('') + '</tbody>';
  }

  // Deviasi = (Complete + Close) - Complete config.
  function renderDeviation(id, label, rows, name) {
    var sum = { done: 0, config: 0 };
    var line = function (title, done, config, tag) {
      var dev = done - config;
      var pct = config ? (dev > 0 ? '+' : '') + (dev / config * 100).toFixed(1).replace('.', ',') + '%' : '-';
      return '<tr' + (tag || '') + '><td>' + title + '</td><td>' + num(done) + '</td><td>' + num(config) + '</td>' +
        '<td class="' + (dev > 0 ? 'nt-plus' : dev < 0 ? 'nt-minus' : '') + '">' + (dev > 0 ? '+' : '') + num(dev) + '</td><td>' + pct + '</td></tr>';
    };
    var body = rows.map(function (r) {
      sum.done += r.done; sum.config += r.config;
      return line(esc(name(r)), r.done, r.config);
    }).join('');
    $(id).innerHTML = '<thead><tr><th>' + label + '</th><th>Complete + Close</th><th>Complete Config</th><th>Deviasi</th><th>%</th></tr></thead><tbody>' +
      body + line('TOTAL', sum.done, sum.config, ' class="nt-sum"') + '</tbody>';
  }

  function renderAreas(id, areas, emptyText) {
    var max = areas.length ? areas[0].count : 1;
    $(id).innerHTML = areas.map(function (a) {
      return '<div class="nt-area" title="' + esc(a.area) + ': ' + num(a.count) + '"><span>' + esc(a.area) + '</span>' +
        '<div><i style="width:' + (a.count / max * 100) + '%"></i></div><b>' + num(a.count) + '</b></div>';
    }).join('') || '<p class="mg-muted">' + emptyText + '</p>';
  }

  function renderReasons() {
    $('ntKendala').textContent = num(data.kendala_total);
    var max = data.reasons.length ? data.reasons[0].count : 1;
    $('ntReasons').innerHTML = data.reasons.map(function (r) {
      return '<div class="nt-reason"><span title="' + esc(r.keterangan) + '">' + esc(r.keterangan) + '</span><b>' + num(r.count) + '</b>' +
        '<i style="width:' + (r.count / max * 100) + '%"></i></div>';
    }).join('') || '<p class="mg-muted">Tidak ada data berstatus kendala.</p>';
  }

  function barChart(id, labels, sets, muted) {
    return new Chart($(id), {
      type: 'bar',
      data: {
        labels: labels,
        datasets: sets.map(function (s) { return { label: s[0], data: s[1], backgroundColor: s[2], maxBarThickness: 20 }; })
      },
      plugins: [depth3d],
      options: {
        responsive: true, maintainAspectRatio: false, layout: { padding: { top: 16, right: 6 } },
        plugins: { legend: { display: sets.length > 1, labels: { color: muted, boxWidth: 10, font: { size: 10 } } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: muted, font: { size: 9.5 } } },
          y: { beginAtZero: true, ticks: { color: muted, precision: 0, font: { size: 10 } } }
        }
      }
    });
  }

  // Sisi atas dan samping batang agar tampak 3D seperti chart Inbox.
  var depth3d = {
    id: 'ntDepth',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx, d = 4;
      chart.data.datasets.forEach(function (set, i) {
        chart.getDatasetMeta(i).data.forEach(function (bar, index) {
          var b = bar.getProps(['x', 'y', 'base', 'width']);
          if (b.base - b.y < 1) return;
          var l = b.x - b.width / 2, r = b.x + b.width / 2;
          [[0.3, '#fff', [[l, b.y], [l + d, b.y - d], [r + d, b.y - d], [r, b.y]]],
           [0.32, '#000', [[r, b.y], [r + d, b.y - d], [r + d, b.base - d], [r, b.base]]]].forEach(function (face) {
            var path = function () {
              ctx.beginPath();
              face[2].forEach(function (p, n) { ctx[n ? 'lineTo' : 'moveTo'](p[0], p[1]); });
              ctx.closePath();
            };
            ctx.save();
            path(); ctx.fillStyle = set.backgroundColor; ctx.fill();
            path(); ctx.globalAlpha = face[0]; ctx.fillStyle = face[1]; ctx.fill();
            ctx.restore();
          });
          var value = set.data[index];
          // Saat batang sangat rapat, angka tetap bisa dilihat lewat tooltip dan tabel.
          ctx.save();
          ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-title').trim() || '#14213D';
          ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
          // Angka yang tidak muat disembunyikan; tetap ada di tooltip dan tabel.
          if (ctx.measureText(num(value)).width > b.width + (chart.data.datasets.length > 1 ? 2 : 12)) { ctx.restore(); return; }
          ctx.textAlign = 'center';
          ctx.fillText(num(value), b.x, b.y - d - 3);
          ctx.restore();
        });
      });
    }
  };

  function drawCharts() {
    if (!window.Chart) return;
    Object.keys(charts).forEach(function (k) { charts[k].destroy(); });
    var muted = getComputedStyle(document.body).getPropertyValue('--text-muted').trim() || '#6b7280';
    var months = monthly(), days = daysOfMonth();
    var pick = function (rows, field) { return rows.map(function (r) { return r[field]; }); };
    var monthLabels = months.map(function (m) { return monthName(m.month); });
    var dayLabels = days.map(function (d) { return dayName(d.day); });

    charts.daily = barChart('ntDaily', dayLabels, [['Complete + Close', pick(days, 'done'), '#EC1C24']], muted);
    charts.trend = barChart('ntTrend', monthLabels, [['Close + Complete', pick(months, 'done'), '#EC1C24']], muted);
    charts.kendala = barChart('ntKendalaTrend', monthLabels, [['Kendala', pick(months, 'kendala'), '#FF9900']], muted);
    charts.cmpDaily = barChart('ntCmpDaily', dayLabels,
      [['Complete + Close', pick(days, 'done'), '#EC1C24'], ['Complete Config', pick(days, 'config'), '#1F6FD1']], muted);
    charts.cmpMonthly = barChart('ntCmpMonthly', monthLabels,
      [['Complete + Close', pick(months, 'done'), '#EC1C24'], ['Complete Config', pick(months, 'config'), '#1F6FD1']], muted);
    var list = grouped(data.statuses);
    var colors = list.map(function (s) { return s.color; });
    var total = list.reduce(function (n, s) { return n + s.count; }, 0);
    var pct = function (n) { return total ? (n / total * 100).toFixed(1).replace('.', ',') : '0'; };
    charts.status = new Chart($('ntStatus'), {
      type: 'doughnut',
      data: {
        labels: list.map(function (s) { return s.status; }),
        datasets: [{ data: list.map(function (s) { return s.count; }), backgroundColor: colors, borderWidth: 0 }]
      },
      plugins: [donut3dPlugin],
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '56%', layout: { padding: { bottom: 11 } },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.label + ': ' + num(c.raw) + ' (' + pct(c.raw) + '%)'; } } } }
      }
    });
    $('ntLegend').innerHTML = list.map(function (s, i) {
      return '<div title="' + esc((s.names || []).join(', ')) + '"><i style="background:' + colors[i] + '"></i><span>' + esc(s.status) + '</span><b>' + pct(s.count) + '%</b></div>';
    }).join('');
  }
})();
