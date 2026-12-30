/* Dashboard > Service Area > Work Order: Monitoring Work Order per Service Area. */
(function () {
  'use strict';
  var mgmt = window.RontMgmt;
  var menu = document.getElementById('menu-service-area');
  if (!mgmt || !menu) return;
  var $ = function (id) { return document.getElementById(id); };
  var num = function (v) { return Math.round(v || 0).toLocaleString('id-ID'); };
  var pct = function (a, b) { return (b ? Math.round(a / b * 100) : 0) + '%'; };
  var KEYS = ['technicians', 'need_dual', 'stock_dual', 'need_premium', 'stock_premium', 'open', 'assign', 'kendala', 'cancel', 'close', 'complete'];

  function td(value, cls) { return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</td>'; }
  function deviation(stock, need) {
    var v = Math.round(stock - need);
    return td(num(v), v > 0 ? 'wo-plus' : v < 0 ? 'wo-minus' : '');
  }

  function line(label, r, cls) {
    var sisa = r.open + r.assign;
    var done = r.kendala + r.cancel + r.close + r.complete;
    // Belum ada sumber data presensi: semua teknisi tercatat belum absen.
    var masuk = 0;
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td>' +
      td(num(r.technicians)) + td(num(masuk)) + td('0') + td('0') + td('0') + td(num(r.technicians), 'wo-b') + td(pct(masuk, r.technicians), 'wo-red') +
      td(num(r.need_dual)) + td(num(r.stock_dual)) + deviation(r.stock_dual, r.need_dual) +
      td(num(r.need_premium)) + td(num(r.stock_premium)) + deviation(r.stock_premium, r.need_premium) +
      td(num(r.open)) + td(num(r.assign)) + td(num(sisa), 'wo-b') +
      td(num(r.kendala)) + td(num(r.cancel)) + td(num(r.close)) + td(num(r.complete)) + td(num(done), 'wo-b') +
      td(num(sisa + done), 'wo-red') + td(pct(done, sisa + done), 'wo-red') + '</tr>';
  }

  function th(text, attrs) { return '<th' + (attrs ? ' ' + attrs : '') + '>' + text + '</th>'; }
  var HEAD = '<thead><tr>' + th('Service Area', 'rowspan="3"') + th('Presensi Kehadiran Teknisi Hari Ini', 'colspan="7"') +
    th('Kebutuhan ONT', 'colspan="6"') + th('Sisa Order', 'colspan="3"') + th('Order Selesai', 'colspan="5"') +
    th('Total<br>Order', 'rowspan="3"') + th('% Persen', 'rowspan="3"') + '</tr><tr>' +
    th('Belum<br>Absen', 'rowspan="2"') + th('Status Presensi', 'colspan="5"') + th('% Persen', 'rowspan="2"') +
    th('Dual Band', 'colspan="3"') + th('Premium', 'colspan="3"') +
    ['Open', 'Assign', 'Total', 'Kendala', 'Cancel', 'Close', 'Complete', 'Total'].map(function (t) { return th(t, 'rowspan="2"'); }).join('') + '</tr><tr>' +
    ['Masuk', 'Libur', 'Cuti', 'Sakit', 'Total', 'Needs', 'Stock', 'Deviasi', 'Needs', 'Stock', 'Deviasi'].map(function (t) { return th(t); }).join('') + '</tr></thead>';

  function load() {
    $('woMsg').textContent = 'Memuat data...';
    $('woMsg').className = 'mg-muted';
    return mgmt.rpc('workorder_monitoring').then(function (d) {
      var total = {};
      KEYS.forEach(function (k) { total[k] = d.rows.reduce(function (n, r) { return n + Number(r[k]); }, 0); });
      $('woTable').innerHTML = HEAD + '<tbody>' + d.rows.map(function (r) {
        KEYS.forEach(function (k) { r[k] = Number(r[k]); });
        return line('SERVICE AREA ' + escapeHtml(r.area), r);
      }).join('') + line('GRAND TOTAL', total, 'wo-total') + '</tbody>';
      var notes = [d.last_import ? 'Data order: import ' + d.last_import : 'Belum ada data import', 'Presensi belum terhubung ke sumber data'];
      // Needs nol semua biasanya karena kolom product_type tidak memuat Dual Band/Premium.
      if (!total.need_dual && !total.need_premium && d.open_products.length) notes.push('Needs kosong: isi product_type pada order Open/Assign adalah ' + d.open_products.join(', '));
      $('woMsg').textContent = notes.join(' · ');
    }).catch(function (err) {
      $('woMsg').textContent = 'Gagal memuat Work Order: ' + err.message;
      $('woMsg').className = 'mg-message error';
    });
  }

  menu.insertAdjacentHTML('afterbegin',
    '<a class="sub-nav-item" id="nav-workorder" onclick="switchPage(\'workorder\')"><span class="nav-icon-bullet"></span> Work Order</a>');
  mgmt.addPage('workorder', 'Work Order', 'Monitoring order, teknisi, dan kebutuhan ONT per Service Area', load,
    '<div class="mg-card"><h3><i class="fa-solid fa-clipboard-list"></i> Monitoring Work Order</h3>' +
    '<p class="mg-muted" id="woMsg" role="status"></p><div class="wo-wrap"><table class="wo-table" id="woTable"></table></div></div>');
})();
