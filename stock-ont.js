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

  function load() {
    $('stockMsg').textContent = 'Memuat data...';
    $('stockMsg').className = 'mg-muted';
    return window.RontSB.ensureClient().then(function (c) {
      return c.from('stock_ont').select('service_area,merk,produk_ont,stock_hari_ini,synced_at').order('row_no').limit(1000);
    }).then(function (res) {
      if (res.error) throw new Error(res.error.message);
      if (!res.data.length) { $('stockWrap').innerHTML = ''; $('stockMsg').textContent = 'Belum ada data. Periksa jadwal sinkron di Apps Script.'; return; }
      var result = pivot(res.data);
      renderWarehousePivotTable('stockWrap', result);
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
    '<div class="mg-scroll stock-wrap" id="stockWrap"></div></div>');

  // Perbarui sendiri selama halaman sedang dibuka.
  setInterval(function () {
    var page = $('page-stockont');
    if (!document.hidden && page && page.classList.contains('active-page')) load();
  }, 5 * 60000);
})();
