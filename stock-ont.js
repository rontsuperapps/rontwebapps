/* Dashboard > Service Area > Stock ONT, dari tabel stock_ont (sinkron sheet ONT | SURABAYA). */
(function () {
  'use strict';
  var mgmt = window.RontMgmt;
  var anchor = document.getElementById('nav-warehouse');
  if (!mgmt || !anchor) return;
  var $ = function (id) { return document.getElementById(id); };

  var AREAS = ['BANGKALAN', 'PAMEKASAN', 'SUMENEP', 'DARMO', 'GUBENG', 'INJOKO', 'JAGIR', 'MANYAR', 'RUNGKUT',
    'KEBALEN', 'KENJERAN', 'KALIANAK', 'KANDANGAN', 'KAPASAN', 'LAKARSANTRI', 'MERGOYOSO', 'TANDES'];
  var BRANDS = ['FIBERHOME', 'HUAWEI', 'NOKIA', 'ZTE'];
  var BANDS = { 'SINGLE BAND': 'singleBand', 'DUAL BAND': 'dualBand', 'PREMIUM': 'premium' };

  function clean(v) { return String(v || '').trim().replace(/\s+/g, ' ').toUpperCase(); }
  function emptyRow(label) {
    var row = { label: label };
    ['TOTAL'].concat(BRANDS).forEach(function (g) { row[g] = { singleBand: 0, dualBand: 0, premium: 0, total: 0 }; });
    return row;
  }

  // Aturan sama dengan tabel Stock New ONT di menu Warehouse.
  function pivot(data) {
    var byArea = {}, grand = emptyRow('GRAND TOTAL'), skipped = {};
    AREAS.forEach(function (a) { byArea[a] = emptyRow('SERVICE AREA ' + a); });

    data.forEach(function (item) {
      var area = clean(item.service_area).replace(/^SERVICE AREA /, '');
      var brand = clean(item.merk), band = BANDS[clean(item.produk_ont)];
      var stock = Number(item.stock_hari_ini) || 0;
      if (!stock) return;
      if (!byArea[area] || !band) {
        var why = !byArea[area] ? 'service area "' + (item.service_area || 'kosong') + '"' : 'produk "' + (item.produk_ont || 'kosong') + '"';
        skipped[why] = (skipped[why] || 0) + stock;
        return;
      }
      // Stok JAGIR dibagi dua dengan MANYAR.
      var targets = area === 'JAGIR' ? [['JAGIR', stock / 2], ['MANYAR', stock / 2]] : [[area, stock]];
      targets.forEach(function (t) {
        var groups = BRANDS.indexOf(brand) >= 0 ? ['TOTAL', brand] : ['TOTAL'];
        [byArea[t[0]], grand].forEach(function (row) {
          groups.forEach(function (g) { row[g][band] += t[1]; row[g].total += t[1]; });
        });
      });
    });
    return { rows: AREAS.map(function (a) { return byArea[a]; }), grandTotal: grand, brandList: BRANDS, skipped: skipped };
  }

  var pie = null, lastTotal = null;
  function num(v) { return Math.round(v || 0).toLocaleString('id-ID'); }
  function percent(v, total) { return total ? Math.round(v / total * 100) : 0; }

  function drawPie(group) {
    lastTotal = group;
    if (pie) pie.destroy();
    pie = null;
    var parts = [['Single Band', group.singleBand, '#1F6FD1'], ['Dual Band', group.dualBand, '#00BCD4'], ['Premium', group.premium, '#FFC107']];
    var total = parts.reduce(function (n, p) { return n + p[1]; }, 0);
    $('stockPieLegend').innerHTML = parts.map(function (p) {
      return '<div><i style="background:' + p[2] + '"></i><span>' + p[0] + '</span><b>' + num(p[1]) + ' (' + percent(p[1], total) + '%)</b></div>';
    }).join('');
    if (!total || !window.Chart) return;
    var dark = document.body.getAttribute('data-theme') === 'dark';
    pie = new Chart($('stockPie'), {
      type: 'pie',
      data: {
        labels: parts.map(function (p) { return p[0]; }),
        datasets: [{ data: parts.map(function (p) { return p[1]; }), backgroundColor: parts.map(function (p) { return p[2]; }), borderColor: dark ? '#171a24' : '#fff', borderWidth: 2 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.label + ': ' + num(c.raw) + ' (' + percent(c.raw, total) + '%)'; } } } }
      }
    });
  }

  // Jumlah baris yang TYPE-nya terisi, per WH SO INV dan STATUS.
  function renderOpname(data) {
    var table = {}, totals = {}, grand = 0;
    data.forEach(function (item) {
      var wh = String(item.wh_so_inv || '').trim();
      if (!wh || !String(item.type || '').trim()) return;
      var status = clean(item.status) || '(KOSONG)';
      var row = table[wh] || (table[wh] = { total: 0, by: {} });
      row.by[status] = (row.by[status] || 0) + 1;
      row.total++;
      totals[status] = (totals[status] || 0) + 1;
      grand++;
    });
    var order = ['NOT UPDATED', 'UPDATED'];
    var rank = function (s) { var i = order.indexOf(s); return i >= 0 ? i : s === '(KOSONG)' ? 99 : 10; };
    var statuses = Object.keys(totals).sort(function (a, b) { return rank(a) - rank(b) || a.localeCompare(b); });
    if (!grand) { $('stockOpnameWrap').innerHTML = '<p class="mg-muted">Tidak ada data.</p>'; return; }

    // Persentase status dihitung terhadap total baris WH itu sendiri.
    var cells = function (row) {
      return statuses.map(function (s) {
        var v = row.by[s] || 0;
        return '<td>' + num(v) + '<small>' + percent(v, row.total) + '%</small></td>';
      }).join('') + '<td><b>' + num(row.total) + '</b></td>';
    };
    $('stockOpnameWrap').innerHTML = '<table class="mg-table stock-opname"><thead><tr><th>WH SO INV</th>' +
      statuses.map(function (s) { return '<th>' + escapeHtml(s) + '</th>'; }).join('') + '<th>TOTAL</th></tr></thead><tbody>' +
      Object.keys(table).sort().map(function (wh) { return '<tr><td>' + escapeHtml(wh) + '</td>' + cells(table[wh]) + '</tr>'; }).join('') +
      '<tr class="pivot-total-row"><td>TOTAL</td>' + cells({ by: totals, total: grand }) + '</tr></tbody></table>';
  }

  function load() {
    $('stockMsg').textContent = 'Memuat data...';
    $('stockMsg').className = 'mg-muted';
    return window.RontSB.ensureClient().then(function (c) {
      return c.from('stock_ont').select('service_area,merk,produk_ont,stock_hari_ini,wh_so_inv,status,type,synced_at').order('row_no').limit(1000);
    }).then(function (res) {
      if (res.error) throw new Error(res.error.message);
      if (!res.data.length) { ['stockWrap', 'stockMerkWrap', 'stockOpnameWrap', 'stockPieLegend'].forEach(function (id) { $(id).innerHTML = ''; }); if (pie) pie.destroy(); pie = null; lastTotal = null; $('stockMsg').textContent = 'Belum ada data. Periksa jadwal sinkron di Apps Script.'; return; }
      var result = pivot(res.data);
      renderWarehousePivotTable('stockWrap', result);
      renderWarehouseMerkTable('stockMerkWrap', result);
      drawPie(result.grandTotal.TOTAL);
      renderOpname(res.data);
      var synced = new Date(res.data[0].synced_at);
      var notes = ['Sinkron terakhir: ' + synced.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })];
      if (Date.now() - synced.getTime() > 30 * 60000) notes.push('Sinkron lebih dari 30 menit yang lalu, periksa Apps Script');
      var left = Object.keys(result.skipped);
      if (left.length) notes.push('Tidak masuk tabel: ' + left.map(function (k) { return k + ' (' + result.skipped[k] + ')'; }).join(', '));
      $('stockMsg').textContent = notes.join(' · ');
    }).catch(function (err) {
      $('stockMsg').textContent = 'Gagal memuat stok: ' + err.message;
      $('stockMsg').className = 'mg-message error';
    });
  }

  anchor.insertAdjacentHTML('afterend',
    '<a class="sub-nav-item" id="nav-stockont" onclick="switchPage(\'stockont\')"><span class="nav-icon-bullet"></span> Stock ONT</a>');
  mgmt.addPage('stockont', 'Stock ONT', 'Stok ONT baru per Service Area, merk, dan jenis produk', load,
    '<div class="mg-card"><h3><i class="fa-solid fa-clipboard-list"></i> Stock New ONT</h3>' +
    '<p class="mg-muted" id="stockMsg" role="status"></p>' +
    '<div class="mg-scroll stock-wrap" id="stockWrap"></div></div>' +
    '<div class="stock-cards">' +
      '<div class="mg-card"><h3><i class="fa-solid fa-clipboard-list"></i> Total Stock ONT</h3><div class="mg-scroll pivot-table-wrap" id="stockMerkWrap"></div></div>' +
      '<div class="mg-card"><h3><i class="fa-solid fa-chart-simple"></i> Persentase Produk ONT (Semua Merk)</h3><div class="stock-pie"><div class="stock-pie-chart"><canvas id="stockPie"></canvas></div><div class="stock-legend" id="stockPieLegend"></div></div></div>' +
      '<div class="mg-card"><h3><i class="fa-solid fa-clipboard-list"></i> Status Stock Opname</h3><div class="mg-scroll stock-opname-wrap" id="stockOpnameWrap"></div></div>' +
    '</div>');

  new MutationObserver(function () { if (lastTotal) drawPie(lastTotal); })
    .observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });

  // Perbarui sendiri selama halaman sedang dibuka.
  setInterval(function () {
    var page = $('page-stockont');
    if (!document.hidden && page && page.classList.contains('active-page')) load();
  }, 5 * 60000);
})();
