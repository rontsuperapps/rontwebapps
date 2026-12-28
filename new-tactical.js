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
  var view = { page: 1, size: 10, query: '', timer: null, request: 0 };
  var PALETTE = ['#FF9900', '#6A3FC4', '#14213D', '#00A3A3', '#C2477F', '#8A8F98', '#B8860B'];

  function colorOf(status, i) {
    if (/^COMPLETE/.test(status)) return '#12A150';
    if (/^CLOSE/.test(status)) return '#1F6FD1';
    if (/^KENDALA/.test(status)) return '#EC1C24';
    return PALETTE[i % PALETTE.length];
  }

  /* ---------- Menu dan kerangka halaman ---------- */
  anchor.insertAdjacentHTML('afterend',
    '<a class="sub-nav-item" id="nav-newtactical" onclick="switchPage(\'newtactical\')"><span class="nav-icon-bullet"></span> New Tactical</a>');
  mgmt.addPage('newtactical', 'New Tactical', 'Progres tactical dari data import terakhir', load,
    '<p class="mg-message" id="ntMsg" role="status"></p>' +
    '<div class="nt-badges" id="ntBadges"></div>' +
    '<div class="nt-grid">' +
      '<div class="mg-card"><h3>Complete &amp; Close 7 hari terakhir</h3><div class="nt-chart"><canvas id="ntDaily"></canvas></div><p class="mg-muted" id="ntDailyNote"></p></div>' +
      '<div class="mg-card"><h3>Persentase per status</h3><div class="nt-donut"><div class="nt-chart"><canvas id="ntStatus"></canvas></div><div class="nt-legend" id="ntLegend"></div></div></div>' +
    '</div>' +
    '<div class="nt-grid nt-kendala">' +
      '<div class="mg-card"><h3>Kendala</h3><div class="nt-total" id="ntKendala">0</div><p class="mg-muted">10 keterangan terbanyak</p><div id="ntReasons"></div></div>' +
      '<div class="mg-card"><div class="mg-toolbar"><h3>Detail kendala</h3><input type="search" id="ntSearch" class="form-select" placeholder="Cari no inet, STO, keterangan..." aria-label="Cari kendala"></div>' +
        '<div class="mg-scroll"><table class="mg-table" id="ntTable"></table></div>' +
        '<div class="mg-pager"><label>Tampil <select id="ntSize" class="form-select">' +
          [10, 20, 30, 40, 50].map(function (n) { return '<option>' + n + '</option>'; }).join('') +
        '</select></label><span class="mg-muted" id="ntInfo"></span>' +
        '<span><button type="button" class="mg-btn" id="ntPrev">Sebelumnya</button><button type="button" class="mg-btn" id="ntNext">Berikutnya</button></span></div>' +
      '</div>' +
    '</div>');

  $('ntSize').addEventListener('change', function () { view.size = Number(this.value); view.page = 1; loadDetail(); });
  $('ntPrev').addEventListener('click', function () { view.page--; loadDetail(); });
  $('ntNext').addEventListener('click', function () { view.page++; loadDetail(); });
  $('ntSearch').addEventListener('input', function () {
    view.query = this.value; view.page = 1;
    clearTimeout(view.timer);
    view.timer = setTimeout(loadDetail, 350);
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
      return loadDetail();
    }).catch(function (err) { message('Gagal memuat New Tactical: ' + err.message); });
  }

  function badge(label, value, main) {
    return '<div class="nt-badge' + (main ? ' main' : '') + '"><span>' + esc(label) + '</span><b>' + num(value) + '</b></div>';
  }

  function render() {
    $('pageSubtitle').innerText = data.last_import ? 'Data import terakhir: ' + data.last_import : 'Belum ada data import';
    $('ntBadges').innerHTML = badge('TOTAL ORDER', data.total, true) +
      data.statuses.map(function (s) { return badge(s.status, s.count); }).join('');
    $('ntKendala').textContent = num(data.kendala_total);
    var max = data.reasons.length ? data.reasons[0].count : 1;
    $('ntReasons').innerHTML = data.reasons.map(function (r) {
      return '<div class="nt-reason"><span title="' + esc(r.keterangan) + '">' + esc(r.keterangan) + '</span><b>' + num(r.count) + '</b>' +
        '<i style="width:' + (r.count / max * 100) + '%"></i></div>';
    }).join('') || '<p class="mg-muted">Tidak ada data berstatus kendala.</p>';

    var shown = data.days.reduce(function (n, d) { return n + d.complete + d.close; }, 0);
    var notes = [];
    if (!shown) notes.push('Tidak ada Complete/Close dalam 7 hari terakhir' + (data.latest_done ? ', terakhir ' + data.latest_done.split('-').reverse().join('/') : '') + '.');
    if (data.unreadable) notes.push(num(data.unreadable) + ' tanggal tidak terbaca, contoh: "' + data.unreadable_sample + '".');
    $('ntDailyNote').textContent = notes.join(' ');
    drawCharts();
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
          ctx.save();
          ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-title').trim() || '#14213D';
          ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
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
    charts.daily = new Chart($('ntDaily'), {
      type: 'bar',
      data: {
        labels: data.days.map(function (d) {
          return new Date(d.day + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short' });
        }),
        datasets: [
          { label: 'Complete', data: data.days.map(function (d) { return d.complete; }), backgroundColor: '#12A150', maxBarThickness: 18 },
          { label: 'Close', data: data.days.map(function (d) { return d.close; }), backgroundColor: '#1F6FD1', maxBarThickness: 18 }
        ]
      },
      plugins: [depth3d],
      options: {
        responsive: true, maintainAspectRatio: false, layout: { padding: { top: 16, right: 6 } },
        plugins: { legend: { labels: { color: muted, boxWidth: 10, font: { size: 10 } } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: muted, font: { size: 10 } } },
          y: { beginAtZero: true, ticks: { color: muted, precision: 0, font: { size: 10 } } }
        }
      }
    });
    var colors = data.statuses.map(function (s, i) { return colorOf(s.status, i); });
    var total = data.statuses.reduce(function (n, s) { return n + s.count; }, 0);
    var pct = function (n) { return total ? (n / total * 100).toFixed(1).replace('.', ',') : '0'; };
    charts.status = new Chart($('ntStatus'), {
      type: 'doughnut',
      data: {
        labels: data.statuses.map(function (s) { return s.status; }),
        datasets: [{ data: data.statuses.map(function (s) { return s.count; }), backgroundColor: colors, borderWidth: 0 }]
      },
      plugins: [donut3dPlugin],
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '56%', layout: { padding: { bottom: 11 } },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.label + ': ' + num(c.raw) + ' (' + pct(c.raw) + '%)'; } } } }
      }
    });
    $('ntLegend').innerHTML = data.statuses.map(function (s, i) {
      return '<div><i style="background:' + colors[i] + '"></i><span>' + esc(s.status) + '</span><b>' + pct(s.count) + '%</b></div>';
    }).join('');
  }

  function loadDetail() {
    var request = ++view.request;
    return mgmt.rpc('tactical_kendala', { p_search: view.query, p_offset: (view.page - 1) * view.size, p_limit: view.size }).then(function (d) {
      if (request !== view.request) return; // hasil pencarian lama diabaikan
      var pages = Math.max(1, Math.ceil(d.total / view.size));
      var heads = ['No Inet', 'Ticket ID', 'Service Area', 'STO', 'Keterangan', 'Aktivitas Terakhir'];
      $('ntTable').innerHTML = '<thead><tr>' + heads.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
        (d.rows.map(function (r) {
          return '<tr><td>' + [r.no_inet, r.ticket_id, r.service_area, r.id_sto].map(function (v) { return esc(v || '-'); }).join('</td><td>') +
            '</td><td class="nt-note">' + esc(r.keterangan || '-') + '</td><td>' + esc(r.last_activity_datestamp || '-') + '</td></tr>';
        }).join('') || '<tr><td colspan="6" class="mg-muted">Tidak ada data.</td></tr>') + '</tbody>';
      $('ntInfo').textContent = num(d.total) + ' data · halaman ' + view.page + '/' + pages;
      $('ntPrev').disabled = view.page <= 1;
      $('ntNext').disabled = view.page >= pages;
    }).catch(function (err) { message('Gagal memuat detail kendala: ' + err.message); });
  }
})();
