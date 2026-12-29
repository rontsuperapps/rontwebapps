/* Menu Management (User & Traffic API). Hanya tampil untuk administrator;
   hak akses sebenarnya diperiksa di database (007_management.sql). */
(function () {
  'use strict';
  if (!window.RontSB) return;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return escapeHtml(v); };
  var state = { tab: 'web', web: [], tech: [], editing: null, query: '', hours: 24, page: 1, size: 10 };
  var NAMES = {
    'telegram-bot': ['Bot Telegram', 'Perintah dan tombol bot'],
    'auth-api': ['Auth API', 'Login, daftar, reset password'],
    'notify-status': ['Notifikasi Status', 'Balasan status ke teknisi']
  };

  function rpc(name, args) {
    return window.RontSB.ensureClient().then(function (c) { return c.rpc(name, args || {}); }).then(function (res) {
      if (res.error) throw new Error(res.error.message);
      return res.data;
    });
  }
  function message(id, text, isError) {
    $(id).textContent = text || '';
    $(id).className = 'mg-message' + (isError ? ' error' : '');
  }
  function when(v) {
    return v ? new Date(v).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
  }

  /* ---------- Kerangka halaman & menu ---------- */
  function sub(id, page, label) {
    return '<a class="sub-nav-item" id="' + id + '" onclick="switchPage(\'' + page + '\')"><span class="nav-icon-bullet"></span> ' + label + '</a>';
  }
  function mount() {
    var menu = document.querySelector('#appSidebar .menu-container');
    var group = document.createElement('div');
    group.className = 'menu-item-group';
    group.id = 'mgGroup';
    group.hidden = true;
    group.innerHTML =
      '<button class="nav-header-trigger" onclick="toggleAccordion(this)"><div class="nav-header-left">' +
      '<div class="icon-box-wrapper"><i class="fa-solid fa-gear"></i></div><span class="menu-title-text">Management</span></div>' +
      '<i class="fa-solid fa-chevron-right arrow-icon"></i></button><div class="submenu-list">' +
      sub('nav-users', 'users', 'User') + sub('nav-traffic', 'traffic', 'Traffic') +
      sub('nav-data', 'data', 'Data') + '</div>';
    menu.appendChild(group);

    var host = $('page-config').parentNode;
    host.insertAdjacentHTML('beforeend',
      '<div class="page-section" id="page-users">' +
        '<div class="mg-tabs" role="tablist">' +
          '<button type="button" role="tab" data-tab="web">Helpdesk / Guest <small>Ront Web Apps</small></button>' +
          '<button type="button" role="tab" data-tab="tech">Technician <small>Bot Telegram</small></button>' +
        '</div>' +
        '<div class="mg-card">' +
          '<div class="mg-toolbar"><input type="search" id="mgSearch" class="form-select" placeholder="Cari nama, NIK, email, username..." aria-label="Cari user">' +
          '<span id="mgCount" class="mg-muted"></span></div>' +
          '<p class="mg-message" id="mgUserMsg" role="status"></p>' +
          '<div class="mg-scroll"><table class="mg-table" id="mgTable"></table></div>' +
          '<div class="mg-pager"><label>Tampil <select id="mgSize" class="form-select">' +
            [10, 20, 30, 40, 50].map(function (n) { return '<option value="' + n + '">' + n + '</option>'; }).join('') +
          '</select></label><span id="mgPageInfo" class="mg-muted"></span>' +
          '<span><button type="button" class="mg-btn" id="mgPrev">Sebelumnya</button><button type="button" class="mg-btn" id="mgNext">Berikutnya</button></span></div>' +
        '</div>' +
      '</div>' +
      '<div class="page-section" id="page-traffic">' +
        '<div class="mg-toolbar mg-range"><label for="mgHours">Rentang</label>' +
          '<select id="mgHours" class="form-select"><option value="1">1 jam</option><option value="24" selected>24 jam</option><option value="168">7 hari</option></select></div>' +
        '<p class="mg-message" id="mgTrafficMsg" role="status"></p>' +
        '<div class="mg-apis" id="mgApis"></div>' +
        '<div class="mg-card"><h3>Request per jam</h3><div class="mg-bars" id="mgBars"></div></div>' +
        '<div class="mg-card"><h3>Gagal dan ditolak (30 terakhir)</h3><div class="mg-scroll"><table class="mg-table" id="mgProblems"></table></div></div>' +
      '</div>');

    $('page-users').querySelector('.mg-tabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-tab]');
      if (btn) { state.tab = btn.dataset.tab; state.editing = null; state.page = 1; message('mgUserMsg', ''); renderUsers(); }
    });
    $('mgSearch').addEventListener('input', function () { state.query = this.value.trim().toLowerCase(); state.page = 1; renderUsers(); });
    $('mgSize').addEventListener('change', function () { state.size = Number(this.value); state.page = 1; renderUsers(); });
    $('mgPrev').addEventListener('click', function () { state.page--; state.editing = null; renderUsers(); });
    $('mgNext').addEventListener('click', function () { state.page++; state.editing = null; renderUsers(); });
    $('mgTable').addEventListener('click', onUserClick);
    $('mgTable').addEventListener('change', onRoleChange);
    $('mgHours').addEventListener('change', function () { state.hours = Number(this.value); loadTraffic(); });
    $('mgApis').addEventListener('click', onApiClick);
  }

  /* ---------- User ---------- */
  function loadUsers() {
    // Helpdesk tidak boleh membaca user web, jadi tidak diminta di halaman Approval.
    return Promise.all([state.approval ? [] : rpc('admin_web_users'), rpc('admin_technicians')]).then(function (res) {
      state.web = res[0] || [];
      state.tech = res[1] || [];
      renderUsers();
    }).catch(function (err) { message('mgUserMsg', 'Gagal memuat user: ' + err.message, true); });
  }

  var STATUS_LABEL = { pending_telegram: 'Belum aktivasi', pending_approval: 'Menunggu approval', active: 'Aktif', rejected: 'Ditolak', suspended: 'Nonaktif', inactive: 'Belum register', pending: 'Menunggu approval' };
  function chip(status) { return '<span class="mg-chip ' + esc(status) + '">' + esc(STATUS_LABEL[status] || status) + '</span>'; }
  function button(action, id, label, tone) {
    return '<button type="button" class="mg-btn ' + (tone || '') + '" data-action="' + action + '" data-id="' + esc(id) + '">' + label + '</button>';
  }
  function matches(values) { return !state.query || values.join(' ').toLowerCase().indexOf(state.query) >= 0; }

  function webRows() {
    return state.web.filter(function (u) { return matches([u.full_name, u.nik, u.email, u.telegram, u.role]); }).map(function (u) {
      var roles = ['helpdesk', 'guest', 'administrator'].map(function (r) {
        var current = u.role === r || (r === 'administrator' && u.role === 'admin');
        return '<option value="' + r + '"' + (current ? ' selected' : '') + '>' + r + '</option>';
      }).join('');
      var acts = '';
      if (u.is_me) acts = '<span class="mg-muted">Akun Anda</span>';
      else if (u.status === 'pending_approval') acts = button('active', u.id, 'Setujui', 'ok') + button('rejected', u.id, 'Tolak', 'danger');
      else if (u.status === 'active') acts = button('suspended', u.id, 'Nonaktifkan', 'danger');
      else acts = button('active', u.id, 'Aktifkan', 'ok');
      return '<tr><td><b>' + esc(u.full_name || '-') + '</b><small>NIK ' + esc(u.nik || '-') + '</small></td>' +
        '<td>' + esc(u.email || '-') + '<small>' + esc(u.phone || '') + '</small></td>' +
        '<td>' + esc(u.company || '-') + '</td>' +
        '<td>' + esc(u.telegram || (u.telegram_linked ? 'Terhubung' : '-')) + '</td>' +
        '<td><select class="form-select" data-role="' + esc(u.id) + '" aria-label="Role ' + esc(u.full_name) + '"' + (u.is_me ? ' disabled' : '') + '>' + roles + '</select></td>' +
        '<td>' + chip(u.status) + '</td><td class="mg-actions">' + acts + '</td></tr>';
    });
  }

  var TECH_COLS = ['id', 'telegram_id', 'username', 'nik_teknisi', 'nama_teknisi', 'position_name', 'plotting', 'service_area', 'companies', 'registered_at', 'status'];

  function techList() {
    return state.tech.filter(function (t) {
      return matches(TECH_COLS.map(function (k) { return t[k] == null ? '' : t[k]; }).concat(STATUS_LABEL[t.status] || ''));
    }).sort(function (a, b) {
      return (b.status === 'pending') - (a.status === 'pending') || a.id - b.id;
    });
  }

  function techRow(t) {
    var edit = String(state.editing) === String(t.id);
    var cells = TECH_COLS.map(function (k) {
      if (k === 'status') return chip(t.status || 'active');
      if (k === 'registered_at') return esc(when(t.registered_at));
      if (edit && k === 'nik_teknisi') return '<input class="form-select" id="mgEditNik" aria-label="NIK" inputmode="numeric" value="' + esc(t.nik_teknisi) + '">';
      if (edit && k === 'nama_teknisi') return '<input class="form-select" id="mgEditNama" aria-label="Nama" value="' + esc(t.nama_teknisi) + '">';
      var value = esc(t[k] == null || t[k] === '' ? '-' : t[k]);
      if (k === 'nama_teknisi' && t.status === 'pending') {
        if (t.pending_nama) value += '<small>Usulan: ' + esc(t.pending_nama) + '</small>';
        else if (t.pending_new) value += '<small>NIK baru</small>';
      }
      return value;
    });
    var acts;
    if (edit) acts = button('save', t.id, 'Simpan', 'ok') + button('cancel', t.id, 'Batal');
    else if (t.status === 'pending') acts = button('approve', t.id, 'Approve', 'ok') + button('reject', t.id, 'Reject', 'danger');
    else acts = button('edit', t.id, 'Edit') +
      button('toggle', t.id, t.status === 'suspended' ? 'Aktifkan' : 'Nonaktifkan', t.status === 'suspended' ? 'ok' : 'danger') +
      button('delete', t.id, 'Hapus', 'danger');
    return '<tr><td>' + cells.join('</td><td>') + '</td><td class="mg-actions">' + acts + '</td></tr>';
  }

  function renderUsers() {
    var web = state.tab === 'web';
    $('page-users').querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)); });
    var heads = (web ? ['Nama', 'Kontak', 'Perusahaan', 'Telegram', 'Role', 'Status'] : TECH_COLS).concat(web ? ['Akses'] : ['Action']);
    // Halaman dipotong di sini supaya ribuan baris tidak digambar sekaligus.
    var list = web ? webRows() : techList();
    var pages = Math.max(1, Math.ceil(list.length / state.size));
    state.page = Math.min(Math.max(1, state.page), pages);
    var from = (state.page - 1) * state.size;
    var rows = list.slice(from, from + state.size);
    if (!web) rows = rows.map(techRow);
    var pending = (web ? state.web : state.tech).filter(function (u) { return u.status === (web ? 'pending_approval' : 'pending'); }).length;
    $('mgCount').textContent = list.length + ' user' + (pending ? ' · ' + pending + ' menunggu approval' : '');
    $('mgTable').innerHTML = '<thead><tr>' + heads.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.join('') || '<tr><td colspan="' + heads.length + '" class="mg-muted">Tidak ada data.</td></tr>') + '</tbody>';
    $('mgPageInfo').textContent = list.length ? (from + 1) + '–' + (from + rows.length) + ' dari ' + list.length + ' · halaman ' + state.page + '/' + pages : '';
    $('mgPrev').disabled = state.page <= 1;
    $('mgNext').disabled = state.page >= pages;
  }

  function save(promise, okText) {
    message('mgUserMsg', 'Menyimpan...');
    return promise.then(function () { state.editing = null; return loadUsers(); })
      .then(function () { message('mgUserMsg', okText); })
      .catch(function (err) { message('mgUserMsg', err.message, true); renderUsers(); });
  }

  function onRoleChange(e) {
    var id = e.target.dataset.role;
    if (!id) return;
    var user = state.web.find(function (u) { return u.id === id; });
    var role = e.target.value;
    if (!confirm('Ubah role ' + user.full_name + ' menjadi ' + role + '?')) return renderUsers();
    save(rpc('admin_set_web_user', { p_id: id, p_role: role, p_status: user.status }), 'Role diperbarui.');
  }

  function onUserClick(e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var action = btn.dataset.action, id = btn.dataset.id;
    if (state.tab === 'web') {
      var user = state.web.find(function (u) { return u.id === id; });
      if (action !== 'active' && !confirm((action === 'rejected' ? 'Tolak' : 'Nonaktifkan') + ' akun ' + user.full_name + '?')) return;
      var role = user.role === 'admin' ? 'administrator' : user.role;
      return save(rpc('admin_set_web_user', { p_id: id, p_role: role, p_status: action }), 'Status akun diperbarui.');
    }
    var t = state.tech.find(function (x) { return String(x.id) === id; });
    if (action === 'edit' || action === 'cancel') { state.editing = action === 'edit' ? id : null; return renderUsers(); }
    if (action === 'approve' || action === 'reject') {
      var ok = action === 'approve';
      if (!confirm((ok ? 'Approve ' : 'Reject ') + (t.pending_nama || t.nama_teknisi) + ' (NIK ' + t.nik_teknisi + ')?')) return;
      return save(rpc('admin_decide_technician', { p_id: t.id, p_approve: ok }), ok ? 'Teknisi disetujui.' : 'Pendaftaran ditolak.');
    }
    if (action === 'delete') {
      if (!confirm('Hapus ' + t.nama_teknisi + '? Teknisi harus /REGISTER ulang untuk memakai bot.')) return;
      return save(rpc('admin_delete_technician', { p_id: t.id }), 'Teknisi dihapus.');
    }
    if (action === 'toggle' && t.status !== 'suspended' && !confirm('Nonaktifkan akses bot ' + t.nama_teknisi + '?')) return;
    var args = { p_id: t.id, p_nik: t.nik_teknisi || '', p_nama: t.nama_teknisi || '', p_status: t.status || 'active' };
    if (action === 'toggle') args.p_status = t.status === 'suspended' ? 'active' : 'suspended';
    if (action === 'save') { args.p_nik = $('mgEditNik').value; args.p_nama = $('mgEditNama').value; }
    save(rpc('admin_save_technician', args), 'Data teknisi diperbarui.');
  }

  /* ---------- Traffic ---------- */
  function loadTraffic() {
    return rpc('admin_traffic', { p_hours: state.hours }).then(function (d) {
      $('mgApis').innerHTML = (d.apis || []).map(function (a) {
        var name = NAMES[a.source] || [a.source, ''];
        return '<div class="mg-card mg-api"><div class="mg-api-head"><div><h3>' + esc(name[0]) + '</h3><small>' + esc(name[1]) + '</small></div>' +
          '<span class="mg-chip ' + (a.enabled ? 'active' : 'suspended') + '">' + (a.enabled ? 'Aktif' : 'Dimatikan') + '</span></div>' +
          '<div class="mg-stats"><div><b>' + a.total + '</b><small>request</small></div><div><b>' + a.error + '</b><small>gagal</small></div>' +
          '<div><b>' + a.rejected + '</b><small>ditolak</small></div><div><b>' + a.avg_ms + '</b><small>rata-rata ms</small></div></div>' +
          '<div class="mg-control"><label>Batas/menit <input type="number" min="0" class="form-select" value="' + a.limit + '" data-limit="' + esc(a.source) + '"></label>' +
          button('limit', a.source, 'Simpan') + button(a.enabled ? 'off' : 'on', a.source, a.enabled ? 'Matikan' : 'Hidupkan', a.enabled ? 'danger' : 'ok') +
          '</div></div>';
      }).join('');
      var hours = d.hours || [];
      var max = Math.max.apply(null, [1].concat(hours.map(function (h) { return h.total; })));
      $('mgBars').innerHTML = hours.map(function (h) {
        return '<span style="height:' + Math.max(4, h.total / max * 100) + '%" title="' + esc(when(h.hour)) + ': ' + h.total + ' request"></span>';
      }).join('') || '<p class="mg-muted">Belum ada request pada rentang ini.</p>';
      var label = { error: 'Gagal', blocked: 'Ditolak (dimatikan)', limited: 'Ditolak (batas)' };
      $('mgProblems').innerHTML = '<thead><tr><th>Waktu</th><th>API</th><th>Aksi</th><th>Hasil</th></tr></thead><tbody>' +
        ((d.problems || []).map(function (p) {
          return '<tr><td>' + esc(when(p.at)) + '</td><td>' + esc(p.source) + '</td><td>' + esc(p.action) + '</td><td>' + esc(label[p.outcome] || p.outcome) + '</td></tr>';
        }).join('') || '<tr><td colspan="4" class="mg-muted">Tidak ada.</td></tr>') + '</tbody>';
    }).catch(function (err) { message('mgTrafficMsg', 'Gagal memuat traffic: ' + err.message, true); });
  }

  function onApiClick(e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var source = btn.dataset.id, action = btn.dataset.action;
    var input = $('mgApis').querySelector('[data-limit="' + source + '"]');
    var enabled = action === 'on' || (action === 'limit' && !btn.closest('.mg-api').querySelector('[data-action="on"]'));
    if (action === 'off') {
      var warn = source === 'auth-api' ? ' Tidak ada yang bisa LOGIN selama dimatikan, termasuk Anda bila sudah logout.'
        : source === 'telegram-bot' ? ' Teknisi tidak bisa mengirim order.' : ' Teknisi tidak menerima notifikasi status.';
      if (!confirm('Matikan ' + (NAMES[source] || [source])[0] + '?' + warn)) return;
    }
    rpc('admin_set_api', { p_source: source, p_enabled: enabled, p_limit: Math.max(0, parseInt(input.value, 10) || 0) })
      .then(function () { message('mgTrafficMsg', 'Pengaturan disimpan.'); return loadTraffic(); })
      .catch(function (err) { message('mgTrafficMsg', err.message, true); });
  }

  /* ---------- Sambungan ke navigasi yang sudah ada ---------- */
  var PAGES = {
    users: ['User', 'Kelola akun, role, approval, dan akses pengguna', loadUsers],
    approval: ['Approval Teknisi', 'Approval dan kelola akses teknisi Bot Telegram', loadUsers, 'users'],
    traffic: ['Traffic', 'Pantau dan kendalikan traffic API', loadTraffic]
  };
  var originalSwitch = window.switchPage;
  window.switchPage = function (name) {
    var page = PAGES[name];
    if (!page) return originalSwitch(name);
    // Halaman Approval memakai kerangka halaman User tanpa tab Helpdesk/Guest.
    if (name === 'users' || name === 'approval') {
      state.approval = name === 'approval';
      state.tab = state.approval ? 'tech' : 'web';
      state.editing = null; state.page = 1; state.query = '';
      $('mgSearch').value = '';
      $('page-users').querySelector('.mg-tabs').hidden = state.approval;
      message('mgUserMsg', '');
      $('mgTable').innerHTML = '';
    }
    currentActivePage = name;
    document.querySelectorAll('.page-section').forEach(function (s) { s.classList.remove('active-page'); });
    $('page-' + (page[3] || name)).classList.add('active-page');
    syncSidebarActiveState('nav-' + name);
    $('pageTitle').innerText = page[0];
    $('pageSubtitle').innerText = page[1];
    toggleMobileSidebar(false);
    page[2]();
  };
  var originalRefresh = window.forceRefreshData;
  window.forceRefreshData = function () {
    var page = PAGES[currentActivePage];
    if (!page) return originalRefresh.apply(this, arguments);
    page[2]().then(function () {
      var btn = document.querySelector('.btn-refresh');
      if (btn) btn.innerHTML = '<i class="fa-solid fa-rotate"></i> Refresh Data';
    });
  };

  mount();
  // Inbox > Approval: tampilan yang sama dengan tab Technician.
  $('nav-config').insertAdjacentHTML('afterend', sub('nav-approval', 'approval', 'Approval'));
  $('nav-approval').hidden = true;
  // Dipakai halaman Management tambahan (management-data.js).
  window.RontMgmt = {
    rpc: rpc,
    addPage: function (name, title, subtitle, load, html) {
      $('page-config').parentNode.insertAdjacentHTML('beforeend', '<div class="page-section" id="page-' + name + '">' + html + '</div>');
      PAGES[name] = [title, subtitle, load];
    }
  };
  window.RontSB.getMyProfile().then(function (p) {
    var admin = p.status === 'active' && /^(admin|administrator)$/i.test(p.role);
    var staff = admin || (p.status === 'active' && /^helpdesk$/i.test(p.role));
    $('mgGroup').hidden = !staff;       // Data
    $('nav-approval').hidden = !staff;
    $('nav-users').hidden = !admin;
    $('nav-traffic').hidden = !admin;
  }).catch(function (err) { console.warn('Menu Management tidak dimuat:', err.message); });
})();
