/* Management > Data: import file ke Supabase lalu disalin ke Google Sheet.
   Dua jenis data memakai alur dan validasi yang sama. */
(function () {
  'use strict';
  var mgmt = window.RontMgmt;
  if (!mgmt) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return escapeHtml(v); };
  var AREAS = ['BANGKALAN', 'PAMEKASAN', 'SUMENEP', 'DARMO', 'GUBENG', 'INJOKO', 'JAGIR', 'MANYAR', 'RUNGKUT', 'KEBALEN', 'KENJERAN', 'KALIANAK', 'KANDANGAN', 'KAPASAN', 'LAKARSANTRI', 'MERGOYOSO', 'TANDES'];

  var SOURCES = [
    { key: 'tactical', title: 'Tactical Data', sheet: 'Dapros', gas: 'importDapros',
      columns: ['area', 'reg', 'witel', 'service_area', 'group_caring', 'id_sto', 'no_inet', 'ticket_id', 'external_ticketid', 'status_ticket', 'last_ticket_created_at', 'status_ticket_updated_at', 'booking_date', 'group_uid', 'group_uid_combination', 'mitra', 'nik', 'kat_hvc', 'per_hvc', 'speed_mb', 'product_type', 'sn_perangkat_old', 'type_old', 'sn_perangkat_new', 'type_new', 'sn_perangkat_tech_new', 'type_tech_new', 'sn_perangkat_tech_old', 'type_tech_old', 'vendor_perangkat_old', 'vendor_perangkat_new', 'odp', 'alt_kontak_plg', 'latitude_plg', 'longitude_plg', 'priority', 'status', 'worklog', 'actual_solution', 'keterangan', 'replacement_type', 'close_at', 'kendala_at', 'created_at', 'updated_at', 'last_activity_at', 'last_activity_datestamp', 'close_by', 'created_by', 'updated_by', 'valid_bayar'] },
    { key: 'recon', title: 'Recon Data', sheet: 'Recon', gas: 'importRecon',
      columns: ['area', 'region', 'witel', 'service_area', 'sto', 'ticket_id', 'no_inet', 'nik', 'mitra', 'status', 'priority', 'replacement_type', 'sn_perangkat_old', 'type_old', 'sn_perangkat_new', 'type_new', 'last_activity_at', 'last_activity_datestamp', 'submission_at', 'batch', 'submission_status', 'group_paid', 'paid', 'paid_to', 'status_valid', 'invalid_notes'] }
  ];

  function normArea(v) {
    var s = String(v || '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (s === 'MANYAR, KEPUTIH' || s === 'MANYAR,KEPUTIH' || s === 'KEPUTIH') return 'MANYAR';
    return AREAS.indexOf(s) >= 0 ? s : 'UNCATEGORY';
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Tanggal dd/mm/yyyy diubah ke yyyy-mm-dd agar tidak terbaca terbalik di spreadsheet.
  function cleanText(v) {
    var s = String(v == null ? '' : v).trim();
    var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!m || +m[2] > 12 || +m[1] > 31) return s;
    return m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]) + (m[4] ? ' ' + pad(+m[4]) + ':' + m[5] + ':' + (m[6] || '00') : '');
  }
  function cellValue(cell) {
    if (!cell) return '';
    if (cell.t === 'n') {
      if (cell.z && XLSX.SSF.is_date(cell.z)) {
        var d = XLSX.SSF.parse_date_code(cell.v);
        return d.y + '-' + pad(d.m) + '-' + pad(d.d) + ' ' + pad(d.H) + ':' + pad(d.M) + ':' + pad(Math.floor(d.S));
      }
      // Angka bulat ditulis penuh, bukan notasi ilmiah.
      return Number.isInteger(cell.v) ? cell.v.toLocaleString('fullwide', { useGrouping: false }) : String(cell.v);
    }
    return cleanText(cell.v);
  }

  function readFile(file, COLUMNS, sheetName) {
    var csv = /\.csv$/i.test(file.name);
    return Promise.all([loadXlsx(), csv ? file.text() : file.arrayBuffer()]).then(function (res) {
      var book = csv ? XLSX.read(res[1].replace(/^\uFEFF/, ''), { type: 'string', raw: true })
        : XLSX.read(res[1], { type: 'array', cellNF: true });
      var name = book.SheetNames.indexOf(sheetName) >= 0 ? sheetName : book.SheetNames[0];
      var sheet = book.Sheets[name];
      var range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
      var at = function (r, c) { return sheet[XLSX.utils.encode_cell({ r: r, c: c })]; };
      var index = {};
      for (var c = range.s.c; c <= range.e.c; c++) {
        var head = at(range.s.r, c);
        if (head) index[String(head.v).trim().toLowerCase()] = c;
      }
      var missing = COLUMNS.filter(function (k) { return !(k in index); });
      var rows = [];
      for (var r = range.s.r + 1; r <= range.e.r; r++) {
        var row = {}, filled = false;
        COLUMNS.forEach(function (k) {
          row[k] = k in index ? cellValue(at(r, index[k])) : '';
          if (row[k] !== '') filled = true;
        });
        if (filled) rows.push(row);
      }
      var broken = {};
      rows.forEach(function (row) {
        COLUMNS.forEach(function (k) {
          if (/^\d+([.,]\d+)?E\+\d+$/i.test(row[k])) broken[k] = (broken[k] || 0) + 1;
        });
      });
      return { file: file.name, sheet: name, rows: rows, missing: missing, broken: broken };
    });
  }

  function card(src) {
    var parsed = null;
    var busy = false;
    var el = function (name) { return $('mg-' + src.key + '-' + name); };

    function message(text, isError) {
      el('msg').textContent = text || '';
      el('msg').className = 'mg-message' + (isError ? ' error' : '');
    }

    function preview() {
      var errors = [];
      if (parsed.missing.length) errors.push('Kolom tidak ditemukan: ' + parsed.missing.join(', '));
      if (!parsed.rows.length) errors.push('File tidak berisi data.');
      var broken = Object.keys(parsed.broken);
      if (broken.length) {
        errors.push('Angka sudah rusak menjadi notasi ilmiah (contoh 1.52303E+11) pada kolom: ' + broken.join(', ') +
          '. Unggah file .xlsx asli, atau unduh CSV tanpa membuka dan menyimpannya lagi di Excel.');
      }
      var counts = {}, unknown = {};
      parsed.rows.forEach(function (row) {
        var area = normArea(row.service_area);
        counts[area] = (counts[area] || 0) + 1;
        if (area === 'UNCATEGORY') {
          var raw = row.service_area || '(kosong)';
          unknown[raw] = (unknown[raw] || 0) + 1;
        }
      });
      var list = function (map) {
        return Object.keys(map).sort(function (a, b) { return map[b] - map[a]; })
          .map(function (k) { return '<span class="mg-chip">' + esc(k) + ': ' + map[k] + '</span>'; }).join(' ');
      };
      el('preview').innerHTML =
        '<p><b>' + esc(parsed.file) + '</b> · sheet ' + esc(parsed.sheet) + ' · ' + parsed.rows.length + ' baris</p>' +
        (errors.length ? errors.map(function (e) { return '<p class="mg-message error">' + esc(e) + '</p>'; }).join('')
          : '<p>Service area setelah validasi:</p><p>' + list(counts) + '</p>' +
            (Object.keys(unknown).length ? '<p>Menjadi UNCATEGORY, nilai aslinya:</p><p>' + list(unknown) + '</p>' : ''));
      el('import').disabled = errors.length > 0;
    }

    function setBusy(on) {
      busy = on;
      el('file').disabled = el('resend').disabled = on;
      el('import').disabled = on || !parsed;
    }

    function sendToSheet() {
      message('Menyalin ke sheet ' + src.sheet + '...');
      // Panggilan ini sekaligus memperbarui token sesi sebelum diteruskan ke GAS.
      return mgmt.rpc('is_admin').then(function () {
        return callGAS(src.gas, [localStorage.getItem('ront_session_token')]);
      }).then(function (res) {
        if (!res || !res.success) throw new Error('GAS tidak mengembalikan hasil.');
        return res.count;
      });
    }

    function runImport() {
      if (busy || !parsed) return;
      if (!confirm('Seluruh ' + src.title + ' lama akan DIHAPUS dan diganti ' + parsed.rows.length + ' baris baru. Lanjutkan?')) return;
      setBusy(true);
      var batch = window.crypto && crypto.randomUUID ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return Math.floor(Math.random() * 16).toString(16); });
      var rows = parsed.rows;
      var chain = Promise.resolve();
      for (var i = 0; i < rows.length; i += 500) {
        (function (start) {
          chain = chain.then(function () {
            message('Mengunggah ' + Math.min(start + 500, rows.length) + ' dari ' + rows.length + ' baris...');
            return mgmt.rpc(src.key + '_stage', { p_batch: batch, p_start: start, p_rows: rows.slice(start, start + 500) });
          });
        })(i);
      }
      var saved = false;
      chain.then(function () {
        return mgmt.rpc(src.key + '_commit', { p_batch: batch, p_count: rows.length });
      }).then(function (res) {
        saved = true;
        parsed = null;
        el('file').value = '';
        el('preview').innerHTML = '';
        return sendToSheet().then(function (count) {
          message('Selesai. ' + res.count + ' baris tersimpan di database, ' + count + ' baris di sheet ' + src.sheet + ' (' + res.last_import + ').');
        });
      }).catch(function (err) {
        message(saved ? 'Database sudah terisi, tetapi spreadsheet gagal: ' + err.message + ' Klik "Kirim ulang ke spreadsheet".'
          : 'Import gagal, data lama tidak diubah: ' + err.message, true);
      }).then(function () { setBusy(false); info(); });
    }

    function info() {
      return mgmt.rpc(src.key + '_info').then(function (data) {
        el('info').textContent = data.count ? 'Data saat ini: ' + data.count + ' baris · import terakhir ' + data.last_import : 'Belum ada data.';
      }).catch(function (err) { el('info').textContent = 'Gagal memuat info: ' + err.message; });
    }

    function bind() {
      el('file').addEventListener('change', function () {
        var file = this.files[0];
        parsed = null;
        el('import').disabled = true;
        el('preview').innerHTML = '';
        if (!file) return message('');
        message('Membaca file...');
        readFile(file, src.columns, src.sheet).then(function (result) { parsed = result; message(''); preview(); })
          .catch(function (err) { message('File tidak bisa dibaca: ' + err.message, true); });
      });
      el('import').addEventListener('click', runImport);
      el('resend').addEventListener('click', function () {
        if (busy) return;
        setBusy(true);
        sendToSheet().then(function (count) { message(count + ' baris disalin ke sheet ' + src.sheet + '.'); })
          .catch(function (err) { message('Gagal: ' + err.message, true); })
          .then(function () { setBusy(false); });
      });
    }

    var id = 'mg-' + src.key + '-';
    var html = '<div class="mg-card"><h3>' + src.title + '</h3>' +
      '<p class="mg-muted">Database ' + src.key + '_data dan sheet ' + src.sheet + '</p>' +
      '<p class="mg-muted" id="' + id + 'info"></p>' +
      '<div class="mg-upload"><label for="' + id + 'file">File .xlsx atau .csv</label><input type="file" id="' + id + 'file" accept=".xlsx,.csv"></div>' +
      '<div id="' + id + 'preview" class="mg-preview"></div>' +
      '<p class="mg-message" id="' + id + 'msg" role="status"></p>' +
      '<button type="button" class="mg-btn ok" id="' + id + 'import" disabled>Import (ganti semua data)</button>' +
      '<button type="button" class="mg-btn" id="' + id + 'resend">Kirim ulang ke spreadsheet</button>' +
    '</div>';
    return { html: html, bind: bind, info: info };
  }

  var cards = SOURCES.map(card);
  mgmt.addPage('data', 'Data', 'Import data ke database dan spreadsheet',
    function () { return Promise.all(cards.map(function (c) { return c.info(); })); },
    '<div class="mg-import-grid">' + cards.map(function (c) { return c.html; }).join('') + '</div>');
  cards.forEach(function (c) { c.bind(); });
})();
