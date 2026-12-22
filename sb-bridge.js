/* ===================================================================
   RONT — SUPABASE BRIDGE (dashboard helpdesk)
   Menggantikan pemanggilan GAS dengan Supabase, dengan bentuk
   response yang SAMA persis sehingga index.html tidak perlu diubah
   di bagian render:
     getTicketsData · getInboxChanges · updateTicketStatus · My Profile
   Ditambah Realtime (Postgres Changes) sebagai pemicu sinkronisasi.

   Sesi: memakai access_token/refresh_token hasil login.html
   (localStorage ront_session_token / ront_refresh_token).
   =================================================================== */
(function (root) {
  'use strict';

  var CFG = {
    url: 'https://deoteklzfinpxmjwibtt.supabase.co',
    // ANON key (publik, aman di frontend karena dilindungi RLS).
    // Dashboard Supabase > Project Settings > API > "anon public".
    // JANGAN pernah memakai service_role key di sini.
    anonKey: 'sb_publishable_kmvM9pSE-b8ZW8W9SLweRQ_Mgpbbf0t',
    tz: 'Asia/Jakarta',
    table: 'data_config',
    deltaOverlapMs: 2000
  };

  var client = null;
  var readyPromise = null;

  var NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  /* ---------- error ---------- */

  function authError(message) {
    var e = new Error(message || 'Sesi tidak valid atau sudah kadaluarsa. Silakan login ulang.');
    e.code = 'UNAUTHORIZED';
    return e;
  }

  function wrapError(error) {
    if (!error) return null;
    if (error.code === 'PGRST301' || error.status === 401 || /JWT/i.test(String(error.message || ''))) {
      return authError();
    }
    var e = new Error(error.message || 'Terjadi kesalahan pada database.');
    e.code = error.code;
    return e;
  }

  /* ---------- tanggal (selalu Asia/Jakarta, sama dengan timezone script GAS) ---------- */

  var dtf = null;
  function getDtf() {
    if (!dtf) {
      dtf = new Intl.DateTimeFormat('sv-SE', {
        timeZone: CFG.tz, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
      });
    }
    return dtf;
  }

  // "yyyy-MM-dd HH:mm:ss"
  function fmtDb(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return getDtf().format(d);
  }

  // "dd/MM/yyyy HH:mm:ss"
  function fmtId(iso) {
    var s = fmtDb(iso);
    if (!s) return '';
    return s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) + ' ' + s.slice(11);
  }

  function dayKey(date) {
    return getDtf().format(date).slice(0, 10);
  }

  /* ---------- mapping baris (sama dengan mapConfigRow_ di GAS) ---------- */

  function s(v) { return String(v == null ? '' : v); }

  function mapRow(r) {
    return {
      rowNum: r.id,
      timestamp: fmtDb(r.timestamp_at),
      messageId: s(r.message_id),
      chatId: s(r.chat_id),
      telegramId: s(r.telegram_id),
      username: s(r.username),
      orderId: s(r.order_id),
      namaTeknisi: s(r.nama_teknisi),
      nikTeknisi: s(r.nik_teknisi),
      tiket: s(r.tiket_id),
      noService: s(r.no_service),
      noVoip: s(r.no_voip),
      snLama: s(r.sn_ont_lama),
      snBaru: s(r.sn_ont_baru),
      typeOnt: s(r.type_ont),
      sto: s(r.sto),
      keterangan: s(r.keterangan),
      namaHelpdesk: s(r.nama_helpdesk).trim(),
      status: s(r.status).trim().toUpperCase() || 'OPEN',
      komentar: s(r.komentar).trim(),
      updatedAt: fmtDb(r.updated_at),
      duration: s(r.duration)
    };
  }

  // Waktu SERVER terbaru pada sebuah baris (dipakai sebagai cursor, bukan jam browser
  // yang bisa salah/geser).
  function rowServerMs(r) {
    var a = r.created_at ? new Date(r.created_at).getTime() : 0;
    var b = r.updated_at ? new Date(r.updated_at).getTime() : 0;
    return Math.max(a || 0, b || 0);
  }

  /* ---------- klien + sesi ---------- */

  function ensureClient() {
    if (readyPromise) return readyPromise;

    readyPromise = (async function () {
      if (!CFG.anonKey || CFG.anonKey.indexOf('ISI_') === 0) {
        throw new Error('SUPABASE anon key belum diisi di sb-bridge.js.');
      }
      if (!root.supabase || !root.supabase.createClient) {
        throw new Error('Library supabase-js belum termuat.');
      }

      var access = root.localStorage.getItem('ront_session_token');
      var refresh = root.localStorage.getItem('ront_refresh_token');
      if (!access || !refresh) throw authError('Sesi tidak ditemukan. Silakan login ulang.');

      var c = root.supabase.createClient(CFG.url, CFG.anonKey, {
        auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false }
      });

      var res = await c.auth.setSession({ access_token: access, refresh_token: refresh });
      if (res.error || !res.data || !res.data.session) throw authError();

      // Token di-refresh otomatis oleh supabase-js; simpan balik supaya login.html
      // dan pemanggilan lain tetap memakai token yang masih berlaku.
      c.auth.onAuthStateChange(function (event, session) {
        if (session && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN')) {
          try {
            root.localStorage.setItem('ront_session_token', session.access_token);
            root.localStorage.setItem('ront_refresh_token', session.refresh_token);
            root.localStorage.setItem('ront_session_exp', String(session.expires_at));
          } catch (e) { /* abaikan */ }
        }
      });

      client = c;
      return c;
    })();

    // Kalau gagal, izinkan percobaan ulang pada panggilan berikutnya.
    readyPromise.catch(function () { readyPromise = null; });
    return readyPromise;
  }

  /* ---------- 1) getTicketsData ---------- */

  async function fetchAllRows(c) {
    var out = [];
    var lastId = null;
    var size = 1000;

    // Keyset pagination (id menurun): tidak ada baris terlewat/dobel walau ada insert di tengah jalan.
    for (;;) {
      var q = c.from(CFG.table).select('*').order('id', { ascending: false }).limit(size);
      if (lastId !== null) q = q.lt('id', lastId);
      var res = await q;
      if (res.error) throw wrapError(res.error);
      var page = res.data || [];
      for (var i = 0; i < page.length; i++) out.push(page[i]);
      if (page.length < size) break;
      lastId = page[page.length - 1].id;
    }
    return out;
  }

  async function getTicketsData() {
    var c = await ensureClient();
    var rows = await fetchAllRows(c);
    var stats = { open: 0, ongoing: 0, pending: 0, solved: 0, total: 0 };
    var daily = {};
    var order = [];
    var now = Date.now();

    // 7 hari kalender terakhir; hari tanpa tiket tetap tampil 0.
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now - i * 86400000);
      var key = dayKey(d);
      var parts = key.split('-');
      // Hari dalam seminggu dihitung dari tanggal kalender di timezone aplikasi.
      var dow = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2])).getUTCDay();
      daily[key] = {
        label: NAMA_HARI[dow] + ', ' + parts[2] + ' ' + NAMA_BULAN[+parts[1] - 1] + ' ' + parts[0],
        count: 0
      };
      order.push(key);
    }

    var maxServer = 0;
    var data = rows.map(function (r) {
      if (r.timestamp_at) {
        var k = dayKey(new Date(r.timestamp_at));
        if (daily[k]) daily[k].count++;
      }
      var sm = rowServerMs(r);
      if (sm > maxServer) maxServer = sm;

      var item = mapRow(r);
      stats.total++;
      if (item.status === 'OPEN') stats.open++;
      else if (item.status === 'ON GOING') stats.ongoing++;
      else if (item.status === 'ESCALATION') stats.pending++;
      else if (item.status === 'COMPLETED') stats.solved++;
      return item;
    });

    return {
      data: data,
      stats: stats,
      chartData: order.map(function (k) { return { label: daily[k].label, value: daily[k].count }; }),
      // Cursor berbasis jam SERVER (bukan jam browser). Jika tabel kosong, pakai jam browser.
      syncCursor: maxServer || (now - 5000)
    };
  }

  /* ---------- 2) getInboxChanges ---------- */

  async function getInboxChanges(cursor) {
    var c = await ensureClient();

    var cursorMs = Number(cursor);
    if (!isFinite(cursorMs) || cursorMs <= 0) cursorMs = Date.now() - 5000;

    // Sedikit tumpang-tindih (aman: frontend meng-upsert per baris) supaya baris dengan
    // timestamp sama/commit terlambat tidak terlewat. Full refresh berkala jadi penyeimbang.
    var from = new Date(cursorMs - CFG.deltaOverlapMs).toISOString();

    var res = await c.from(CFG.table).select('*')
      .or('created_at.gte.' + from + ',updated_at.gte.' + from)
      .order('id', { ascending: false })
      .limit(1000);
    if (res.error) throw wrapError(res.error);

    var rows = res.data || [];
    var next = cursorMs;
    var changes = rows.map(function (r) {
      var sm = rowServerMs(r);
      if (sm > next) next = sm;
      var item = mapRow(r);
      return { rowNum: item.rowNum, data: item };
    });

    return { success: true, changes: changes, nextCursor: next };
  }

  /* ---------- 3) updateTicketStatus ---------- */

  async function updateTicketStatus(rowNum, orderId, chatId, messageId, newStatus, komentar) {
    var id = Number(rowNum);
    if (!isFinite(id) || id < 1 || Math.floor(id) !== id) {
      return { success: false, message: 'ID order tidak valid.' };
    }

    var c = await ensureClient();
    var res = await c.rpc('helpdesk_set_status', {
      p_id: id,
      p_status: String(newStatus || '').trim().toUpperCase(),
      p_komentar: komentar || ''
    });

    if (res.error) {
      if (res.error.code === '42501') {
        return { success: false, message: 'Akun Anda belum terdaftar/aktif sebagai Helpdesk.' };
      }
      var we = wrapError(res.error);
      if (we.code === 'UNAUTHORIZED') throw we;
      return { success: false, message: 'Terjadi kesalahan server: ' + we.message };
    }

    var r = res.data || {};
    if (r.ok) {
      var row = r.row || {};
      return {
        success: true,
        message: 'Berhasil diproses.',
        namaHelpdesk: row.nama_helpdesk || '',
        orderId: row.order_id || orderId,
        updatedAt: fmtId(row.updated_at),
        duration: row.duration || ''
      };
    }

    if (r.code === 'LOCKED') {
      return {
        success: false,
        locked: true,
        message: 'Gagal, order ini sudah lebih dulu di-pickup oleh ' + (r.nama_helpdesk || '-') + '.'
      };
    }
    if (r.code === 'NOT_FOUND') return { success: false, message: 'Order tidak ditemukan di database.' };
    if (r.code === 'INVALID_STATUS') return { success: false, message: 'Status tidak valid.' };
    return { success: false, message: 'Gagal memproses order.' };
  }

  /* ---------- Export seluruh data_config ---------- */

  async function getExportData() {
    var c = await ensureClient();
    var rows = await fetchAllRows(c);
    if (!rows.length) return { headers: [], rows: [] };

    var first = ['order_id', 'timestamp_at', 'nama_teknisi', 'username', 'tiket_id', 'no_service', 'no_voip',
      'sn_ont_lama', 'sn_ont_baru', 'type_ont', 'sto', 'keterangan', 'status', 'nama_helpdesk'];
    var keys = first.concat(Object.keys(rows[0]).filter(function (k) { return first.indexOf(k) < 0; }));
    var dates = { timestamp_at: 1, created_at: 1, updated_at: 1 };

    rows.sort(function (a, b) {
      return String(b.timestamp_at || '').localeCompare(String(a.timestamp_at || '')) || (b.id - a.id);
    });

    return {
      headers: keys.map(function (k) { return k === 'timestamp_at' ? 'TIMESTAMP' : k.toUpperCase().replace(/_/g, ' '); }),
      // Semua nilai dikirim sebagai teks agar nomor panjang tidak berubah di Excel.
      rows: rows.map(function (r) {
        return keys.map(function (k) { return dates[k] ? fmtDb(r[k]) : s(r[k]); });
      })
    };
  }

  /* ---------- 4) My Profile ---------- */

  async function getMyProfile() {
    var c = await ensureClient();
    var res = await c.rpc('my_profile');
    if (res.error) throw wrapError(res.error);
    var p = res.data;
    if (!p) throw new Error('Data profil tidak ditemukan.');
    return {
      name: s(p.full_name), nik: s(p.nik), email: s(p.email), phone: s(p.phone),
      company: s(p.company_name), role: s(p.role), status: s(p.status),
      telegramLinked: !!p.telegram_linked
    };
  }

  // Password lama diverifikasi lewat klien sementara, supaya sesi utama tidak terganggu.
  async function changePassword(oldPassword, newPassword) {
    var c = await ensureClient();
    var me = await c.auth.getUser();
    if (me.error || !me.data.user || !me.data.user.email) throw authError();

    var check = root.supabase.createClient(CFG.url, CFG.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'ront-verify' }
    });
    var login = await check.auth.signInWithPassword({ email: me.data.user.email, password: oldPassword });
    if (login.error) {
      if (login.error.code === 'invalid_credentials' || /invalid login/i.test(login.error.message)) {
        throw new Error('Password lama salah.');
      }
      throw new Error('Gagal memeriksa password lama: ' + login.error.message);
    }
    // scope 'local': hanya menutup sesi pemeriksaan, bukan sesi di perangkat lain.
    await check.auth.signOut({ scope: 'local' });

    var res = await c.auth.updateUser({ password: newPassword });
    if (res.error) throw new Error('Gagal mengubah password: ' + res.error.message);
  }

  /* ---------- Realtime ---------- */

  // onChange() dipanggil setiap ada INSERT/UPDATE pada data_config (didebounce);
  // onStatus(boolean) memberi tahu apakah koneksi realtime sedang sehat.
  async function startRealtime(onChange, onStatus) {
    var c = await ensureClient();
    var timer = null;

    var channel = c.channel('data_config_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: CFG.table }, function () {
        if (timer) return;
        timer = setTimeout(function () { timer = null; try { onChange(); } catch (e) { /* abaikan */ } }, 150);
      })
      .subscribe(function (status) {
        if (onStatus) onStatus(status === 'SUBSCRIBED');
      });

    return channel;
  }

  async function signOut() {
    try { if (client) await client.auth.signOut(); } catch (e) { /* abaikan */ }
    ['ront_session_token', 'ront_refresh_token', 'ront_session_exp', 'ront_user'].forEach(function (k) {
      try { root.localStorage.removeItem(k); } catch (e) { /* abaikan */ }
    });
  }

  root.RontSB = {
    config: CFG,
    ensureClient: ensureClient,
    startRealtime: startRealtime,
    signOut: signOut,
    getExportData: getExportData,
    getMyProfile: getMyProfile,
    changePassword: changePassword,
    fns: {
      getTicketsData: getTicketsData,
      getInboxChanges: getInboxChanges,
      updateTicketStatus: updateTicketStatus
    },
    _test: { mapRow: mapRow, fmtDb: fmtDb, fmtId: fmtId }
  };
})(typeof window !== 'undefined' ? window : globalThis);
