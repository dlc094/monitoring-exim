/**
 * ============================================================================
 * APP.JS — SPA Monitoring EXIM (Zero-Lag UI, Chart.js, RBAC, Mobile-First)
 * ============================================================================
 */

const SUBCONT_STAGES = [
  'Proses KK',
  'Penelitian BC',
  'Proses BPJ',
  'Running',
  'Siap Tarik Jaminan',
  'Proses Tarik Jaminan',
  'Selesai'
];

const APP_STATE = {
  user: null,
  currentView: 'dashboard',
  imports: [],
  exports: [],
  subconts: [],
  masters: [],
  settings: { SKEP_ALERT_DAYS: '14', EMKL_OVERDUE_DAYS: '30', WA_TRIGGER_AKTIF: 'true' },
  notifLogs: [],
  adminMeta: { users: [], secrets: {}, triggerActive: true },
  filters: {
    importPort: '',
    financeTab: 'all',
    subcontStage: '',
    subcontAlertOnly: false,
    settingsTab: 'wa',
    masterCategory: 'Supplier'
  },
  charts: {}
};

// State sementara untuk Dynamic Chip Builders di Form Drawer
let _formPoChips = [];
let _formContainerChips = [];
let _pollTimer = null;
let _lastInteraction = Date.now();

// ============================================================================
// 1. HELPER UTILITAS, RBAC & FORMATTER
// ============================================================================
function getUserRole() {
  return (APP_STATE.user && APP_STATE.user.role) || 'Manajer';
}

function isOwnerRole() {
  return getUserRole() === 'Owner';
}

function hasAdminAccess() {
  const r = getUserRole();
  return r === 'Owner' || r === 'Admin';
}

function hasFinanceAccess() {
  const r = getUserRole();
  return r === 'Owner' || r === 'Finance';
}

function isFinanceOnlyRole() {
  return getUserRole() === 'Finance';
}

function escHtml(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtRp(n) {
  const num = Number(n || 0);
  return 'Rp ' + num.toLocaleString('id-ID');
}

function fmtShortRp(n) {
  const num = Number(n || 0);
  if (num >= 1e9) return 'Rp ' + (num / 1e9).toFixed(2).replace('.', ',') + ' M';
  if (num >= 1e6) return 'Rp ' + (num / 1e6).toFixed(1).replace('.', ',') + ' Jt';
  return fmtRp(num);
}

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function fmtDateId(ymd) {
  if (!ymd) return '-';
  const p = String(ymd).slice(0, 10).split('-');
  if (p.length !== 3) return ymd;
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return Number(p[2]) + ' ' + (bln[Number(p[1]) - 1] || p[1]) + ' ' + p[0];
}

function showToast(msg, type) {
  type = type || 'info';
  const styles = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-red-600 text-white',
    warning: 'bg-amber-500 text-white',
    info: 'bg-sky-600 text-white'
  };
  const icons = {
    success: 'check-circle-2',
    error: 'alert-circle',
    warning: 'alert-triangle',
    info: 'info'
  };
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast-item pointer-events-auto rounded-xl px-4 py-3 shadow-lg flex items-center gap-2.5 text-xs font-semibold ' + (styles[type] || styles.info);
  el.innerHTML = '<i data-lucide="' + (icons[type] || 'info') + '" class="w-4 h-4 shrink-0"></i><span class="flex-1 leading-snug">' + escHtml(msg) + '</span>';
  container.appendChild(el);
  lucide.createIcons({ root: el });
  setTimeout(function () {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s';
    setTimeout(function () { el.remove(); }, 220);
  }, 3400);
}

function getMasterOptions(cat) {
  return APP_STATE.masters
    .filter(function (m) { return String(m.kategori).toLowerCase() === String(cat).toLowerCase(); })
    .map(function (m) { return m.nilai; });
}

function datalistHtml(id, cat) {
  const opts = getMasterOptions(cat);
  return '<datalist id="' + id + '">' + opts.map(function (v) { return '<option value="' + escHtml(v) + '">'; }).join('') + '</datalist>';
}

// ============================================================================
// 2. INISIALISASI, AUTHENTICATION & SWR BOOTSTRAP
// ============================================================================
document.addEventListener('DOMContentLoaded', function () {
  if (typeof initTheme === 'function') initTheme();
  if (typeof applyStaticTranslations === 'function') applyStaticTranslations();
  lucide.createIcons();

  // Tampilkan banner Mode Preview jika GAS_URL belum dikonfigurasi
  if (ApiClient.isDemoMode()) {
    const notice = document.getElementById('demoModeNotice');
    if (notice) notice.classList.remove('hidden');
  }

  // Toggle password visibility
  const toggleBtn = document.getElementById('togglePwdBtn');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      const inp = document.getElementById('loginPassword');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });
  }

  // Login submit
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const username = document.getElementById('loginUsername').value.trim();
      const password = document.getElementById('loginPassword').value;
      await performLogin(username, password);
    });
  }

  // Global search handler
  const gs = document.getElementById('globalSearchInput');
  if (gs) {
    gs.addEventListener('input', function () {
      const q = gs.value.trim();
      if (APP_STATE.currentView === 'import') {
        document.getElementById('impSearch').value = q;
        renderImportView();
      } else if (APP_STATE.currentView === 'export') {
        document.getElementById('expSearch').value = q;
        renderExportView();
      } else if (APP_STATE.currentView === 'finance') {
        document.getElementById('finSearch').value = q;
        renderFinanceView();
      } else if (APP_STATE.currentView === 'subcont') {
        document.getElementById('subSearch').value = q;
        renderSubcontView();
      } else if (q.length >= 2) {
        // Otomatis lompat ke modul yang cocok bila mengetik di Dashboard
        const ql = q.toLowerCase();
        if (APP_STATE.subconts.some(function (s) { return JSON.stringify(s).toLowerCase().indexOf(ql) > -1; })) {
          navigateTo('subcont');
          document.getElementById('subSearch').value = q;
          renderSubcontView();
        } else if (APP_STATE.exports.some(function (x) { return JSON.stringify(x).toLowerCase().indexOf(ql) > -1; })) {
          navigateTo('export');
          document.getElementById('expSearch').value = q;
          renderExportView();
        } else {
          navigateTo('import');
          document.getElementById('impSearch').value = q;
          renderImportView();
        }
      }
    });
  }

  // Track user interaction untuk Adaptive Polling (GAS Scale Turbo)
  ['click', 'keydown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, function () { _lastInteraction = Date.now(); }, { passive: true });
  });

  // Cek sesi tersimpan
  const savedUser = ApiClient.getStoredUser();
  if (ApiClient.getToken() && savedUser) {
    APP_STATE.user = savedUser;
    enterAppShell();
  } else {
    showLoginScreen();
  }
});

async function quickDemoLogin(role) {
  await performLogin(role.toLowerCase(), 'demo');
}

async function performLogin(username, password) {
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginSubmitBtn');
  errEl.classList.add('hidden');
  btn.disabled = true;
  btn.innerHTML = '<span>' + escHtml(t('login_verifying')) + '</span>';

  try {
    const res = await ApiClient.call('login', { username: username, password: password });
    if (!res.success) {
      errEl.textContent = res.message || 'Login gagal.';
      errEl.classList.remove('hidden');
      return;
    }
    ApiClient.setSession(res.data.token, res.data.user);
    APP_STATE.user = res.data.user;
    showToast(res.message || 'Login berhasil!', 'success');
    enterAppShell();
  } catch (err) {
    errEl.textContent = 'Gagal terhubung ke server: ' + err.message;
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>' + escHtml(t('login_submit')) + '</span><i data-lucide="arrow-right" class="w-4 h-4"></i>';
    lucide.createIcons();
  }
}

function showLoginScreen() {
  if (_pollTimer) clearTimeout(_pollTimer);
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
  lucide.createIcons();
}

function handleLogout() {
  if (!ApiClient.isDemoMode()) {
    ApiClient.call('logout', {}).catch(function () {});
  }
  ApiClient.clearSession();
  APP_STATE.user = null;
  showToast('Anda telah keluar.', 'info');
  showLoginScreen();
}

function enterAppShell() {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  updateUserProfileUI();
  applyRoleVisibility();

  // 1. SWR Instant Render (< 10ms dari cache lokal bila ada)
  const cached = ApiClient.getCachedBoot();
  if (cached) {
    applyBootPayload(cached);
  }

  // 2. Revalidasi data terbaru dari server di latar belakang
  refreshAllData(false);
  scheduleAdaptivePoll();
}

function updateUserProfileUI() {
  const u = APP_STATE.user || { nama: 'Pengguna', role: 'Manajer' };
  const initials = String(u.nama || u.username || 'EX').split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
  const av = document.getElementById('userAvatarDesktop');
  const roleEl = document.getElementById('userRoleDesktop');
  av.textContent = initials;
  av.className = 'w-9 h-9 rounded-full text-white font-bold text-xs flex items-center justify-center shrink-0 ' +
    (u.role === 'Owner' ? 'bg-purple-600' : (u.role === 'Finance' ? 'bg-emerald-600' : (u.role === 'Manajer' ? 'bg-indigo-600' : 'bg-[#0EA5E9]')));
  document.getElementById('userNameDesktop').textContent = u.nama || u.username;
  roleEl.textContent = (u.role === 'Owner' ? 'Owner • Super User' : u.role) + (ApiClient.isDemoMode() ? ' • Preview' : '');
  roleEl.className = 'text-[11px] font-semibold truncate ' +
    (u.role === 'Owner' ? 'text-purple-600' : (u.role === 'Finance' ? 'text-emerald-600' : 'text-sky-600'));
}

function applyRoleVisibility() {
  const isAdmin = hasAdminAccess();
  document.querySelectorAll('.admin-only').forEach(function (el) {
    el.style.display = isAdmin ? '' : 'none';
  });
  const navSet = document.getElementById('navSettingsDesktop');
  if (navSet) navSet.style.display = isAdmin ? '' : 'none';
}

async function refreshAllData(showNotif) {
  const icon = document.getElementById('refreshIcon');
  const badge = document.getElementById('syncStatusBadge');
  if (icon) icon.classList.add('animate-spin');
  if (badge) badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span> ' + escHtml(t('status_syncing'));

  try {
    const res = await ApiClient.call('boot', {});
    if (res.success && res.data) {
      ApiClient.setCachedBoot(res.data);
      applyBootPayload(res.data);
      if (showNotif) showToast('Data berhasil disegarkan (' + (res.ms || 0) + ' ms)', 'success');
    }
  } catch (err) {
    if (showNotif) showToast('Gagal sinkronisasi: ' + err.message, 'error');
  } finally {
    if (icon) icon.classList.remove('animate-spin');
    if (badge) {
      badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> ' +
        escHtml(ApiClient.isDemoMode() ? t('status_preview') : t('status_synced'));
    }
  }
}

function parseClientList(v) {
  if (Array.isArray(v)) return v.map(function (x) { return String(x).trim(); }).filter(Boolean);
  return String(v || '').split(/[\r\n|;,]+/).map(function (x) { return x.trim(); }).filter(Boolean);
}

function applyBootPayload(d) {
  APP_STATE.imports = (d.imports || []).map(function (r) {
    const o = Object.assign({}, r);
    o.po_list = parseClientList(o.po_list && o.po_list.length ? o.po_list : o.daftar_po);
    o.kontainer_list = parseClientList(o.kontainer_list && o.kontainer_list.length ? o.kontainer_list : o.no_kontainer);
    return o;
  });
  APP_STATE.exports = (d.exports || []).map(function (r) {
    const o = Object.assign({}, r);
    o.po_list = parseClientList(o.po_list && o.po_list.length ? o.po_list : o.daftar_po);
    o.kontainer_list = parseClientList(o.kontainer_list && o.kontainer_list.length ? o.kontainer_list : o.daftar_kontainer);
    return o;
  });
  APP_STATE.subconts = d.subconts || [];
  APP_STATE.masters = d.masters || [];
  APP_STATE.settings = Object.assign(APP_STATE.settings, d.settings || {});
  APP_STATE.notifLogs = d.notifLogs || [];
  if (d.adminMeta) APP_STATE.adminMeta = d.adminMeta;

  updateSidebarBadges();
  renderCurrentView();
}

function scheduleAdaptivePoll() {
  if (_pollTimer) clearTimeout(_pollTimer);
  const idleMs = Date.now() - _lastInteraction;
  const delay = idleMs > 120000 ? 90000 : 35000;
  _pollTimer = setTimeout(function () {
    if (document.visibilityState === 'visible' && APP_STATE.user && !ApiClient.isDemoMode()) {
      refreshAllData(false);
    }
    scheduleAdaptivePoll();
  }, delay);
}

// ============================================================================
// 3. NAVIGASI INSTAN (0 MS DELAY)
// ============================================================================
function updateTopPageTitle(view) {
  const keyMap = {
    dashboard: 'title_dashboard',
    import: 'title_import',
    export: 'title_export',
    finance: 'title_finance',
    subcont: 'title_subcont',
    docengine: 'title_docengine',
    settings: 'title_settings'
  };
  const el = document.getElementById('topPageTitle');
  if (el) el.textContent = t(keyMap[view] || 'brand_name');
}

function navigateTo(view, opts) {
  opts = opts || {};
  APP_STATE.currentView = view;

  if (view === 'subcont' && opts.alertOnly !== undefined) {
    APP_STATE.filters.subcontAlertOnly = !!opts.alertOnly;
  }
  if (view === 'finance' && opts.tab) {
    APP_STATE.filters.financeTab = opts.tab;
  }

  // Switch active view section secara instan
  document.querySelectorAll('.view-section').forEach(function (sec) {
    sec.classList.toggle('active', sec.id === 'view-' + view);
  });

  // Update Desktop Sidebar active
  document.querySelectorAll('.nav-item').forEach(function (item) {
    item.classList.toggle('active', item.getAttribute('data-nav') === view);
  });

  // Update Mobile Bottom Nav active
  document.querySelectorAll('.mobile-nav-btn').forEach(function (btn) {
    const mnav = btn.getAttribute('data-mnav');
    const isMatch = mnav === view || (mnav === 'more' && ['finance', 'docengine', 'settings'].indexOf(view) > -1);
    btn.classList.toggle('active', isMatch);
  });

  updateTopPageTitle(view);
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderCurrentView();
}

function renderCurrentView() {
  applyRoleVisibility();
  const v = APP_STATE.currentView;
  if (v === 'dashboard') renderDashboardView();
  else if (v === 'import') renderImportView();
  else if (v === 'export') renderExportView();
  else if (v === 'finance') renderFinanceView();
  else if (v === 'subcont') renderSubcontView();
  else if (v === 'docengine') {
    loadDocEngineData().then(function () { renderDocEngineView(); });
  } else if (v === 'settings') renderSettingsView();
  lucide.createIcons();
}

function getCombinedEmklList() {
  const imp = APP_STATE.imports.filter(function (r) { return r.invoice_emkl || r.emkl_name || r.due_date_emkl; }).map(function (r) {
    return {
      modul: 'IMPORT', id: r.id_import, invoice: r.invoice, bl_awb: r.bl_awb,
      party: r.supplier, emkl_name: r.emkl_name, invoice_emkl: r.invoice_emkl,
      tgl_invoice_emkl: r.tgl_invoice_emkl, due_date_emkl: r.due_date_emkl || '',
      emkl_age_days: r.emkl_age_days, emkl_overdue_days: r.emkl_overdue_days || 0,
      emkl_days_to_due: r.emkl_days_to_due !== undefined ? r.emkl_days_to_due : null,
      emkl_overdue: !!r.emkl_overdue, status_bayar_emkl: r.status_bayar_emkl || 'Belum Dibayar',
      tgl_bayar_emkl: r.tgl_bayar_emkl, remark_finance: r.remark_finance
    };
  });
  const exp = APP_STATE.exports.filter(function (r) { return r.invoice_emkl || r.emkl_name || r.due_date_emkl; }).map(function (r) {
    return {
      modul: 'EXPORT', id: r.id_export, invoice: r.invoice, bl_awb: r.bl_awb,
      party: r.customer, emkl_name: r.emkl_name, invoice_emkl: r.invoice_emkl,
      tgl_invoice_emkl: r.tgl_invoice_emkl, due_date_emkl: r.due_date_emkl || '',
      emkl_age_days: r.emkl_age_days, emkl_overdue_days: r.emkl_overdue_days || 0,
      emkl_days_to_due: r.emkl_days_to_due !== undefined ? r.emkl_days_to_due : null,
      emkl_overdue: !!r.emkl_overdue, status_bayar_emkl: r.status_bayar_emkl || 'Belum Dibayar',
      tgl_bayar_emkl: r.tgl_bayar_emkl, remark_finance: r.remark_finance
    };
  });
  return imp.concat(exp).sort(function (a, b) {
    return (b.emkl_overdue ? 1 : 0) - (a.emkl_overdue ? 1 : 0) || (b.emkl_overdue_days || 0) - (a.emkl_overdue_days || 0);
  });
}

function updateSidebarBadges() {
  const impActive = APP_STATE.imports.filter(function (r) { return r.status_kedatangan !== 'Tiba di Pabrik'; }).length;
  const expCount = APP_STATE.exports.length;
  const subAlerts = APP_STATE.subconts.filter(function (s) { return s.skep_alert; }).length;
  const emklOverdue = getCombinedEmklList().filter(function (e) { return e.emkl_overdue; }).length;
  const totalAlerts = subAlerts + emklOverdue;

  document.getElementById('badgeNavImport').textContent = impActive;
  document.getElementById('badgeNavExport').textContent = expCount;
  document.getElementById('badgeNavSubcont').textContent = subAlerts;
  document.getElementById('badgeNavEmkl').textContent = emklOverdue;

  const topBadge = document.getElementById('topAlertBadge');
  if (totalAlerts > 0) {
    topBadge.textContent = totalAlerts;
    topBadge.classList.remove('hidden');
  } else {
    topBadge.classList.add('hidden');
  }
}

// ============================================================================
// 4. VIEW 1: EXECUTIVE DASHBOARD & 4 CHART.JS GRAPHS
// ============================================================================
function renderDashboardView() {
  const lblSkep = document.getElementById('lblSkepDays');
  if (lblSkep) lblSkep.textContent = APP_STATE.settings.SKEP_ALERT_DAYS || '14';

  const imp = APP_STATE.imports;
  const exp = APP_STATE.exports;
  const sub = APP_STATE.subconts;
  const emkl = getCombinedEmklList();

  const onVessel = imp.filter(function (r) { return r.status_kedatangan === 'On Vessel'; }).length;
  const atPort = imp.filter(function (r) { return r.status_kedatangan === 'Tiba di Port'; }).length;
  const atFactory = imp.filter(function (r) { return r.status_kedatangan === 'Tiba di Pabrik'; }).length;

  const belumExp = exp.filter(function (r) { return r.status_export === 'Belum Export'; }).length;
  const sudahExp = exp.length - belumExp;

  const subActive = sub.filter(function (s) { return s.status_subcont !== 'Selesai'; });
  const totalJaminan = subActive.reduce(function (acc, s) { return acc + Number(s.nilai_jaminan || 0); }, 0);

  const emklUnpaid = emkl.filter(function (e) { return e.status_bayar_emkl !== 'Sudah Dibayar'; });
  const emklOverdue = emklUnpaid.filter(function (e) { return e.emkl_overdue; });

  // KPI Grid
  document.getElementById('dashboardKpiGrid').innerHTML =
    '<div onclick="navigateTo(\'import\')" class="cw-card cw-card-hover p-4 md:p-5 cursor-pointer">' +
      '<div class="flex items-start justify-between gap-2">' +
        '<div><div class="text-xs font-semibold text-slate-500">' + escHtml(t('kpi_import_total')) + '</div><div class="text-2xl md:text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">' + imp.length + '</div></div>' +
        '<div class="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0EA5E9] flex items-center justify-center shrink-0"><i data-lucide="package-plus" class="w-5 h-5"></i></div>' +
      '</div>' +
      '<div class="mt-3 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[11px] font-semibold inline-block">' + onVessel + ' Vessel • ' + atPort + ' Port • ' + atFactory + ' ' + escHtml(t('st_tiba_pabrik')) + '</div>' +
    '</div>' +

    '<div onclick="navigateTo(\'export\')" class="cw-card cw-card-hover p-4 md:p-5 cursor-pointer">' +
      '<div class="flex items-start justify-between gap-2">' +
        '<div><div class="text-xs font-semibold text-slate-500">' + escHtml(t('kpi_export_total')) + '</div><div class="text-2xl md:text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">' + exp.length + '</div></div>' +
        '<div class="w-10 h-10 rounded-xl bg-[#CCFBF1] text-[#14B8A6] flex items-center justify-center shrink-0"><i data-lucide="send" class="w-5 h-5"></i></div>' +
      '</div>' +
      '<div class="mt-3 px-2.5 py-1 rounded-full bg-[#CCFBF1] text-[#0F766E] text-[11px] font-semibold inline-block">' + belumExp + ' ' + escHtml(t('st_belum_export')) + ' • ' + sudahExp + ' ' + escHtml(t('st_sudah_export')) + '</div>' +
    '</div>' +

    '<div onclick="navigateTo(\'subcont\')" class="cw-card cw-card-hover p-4 md:p-5 cursor-pointer">' +
      '<div class="flex items-start justify-between gap-2">' +
        '<div><div class="text-xs font-semibold text-slate-500">' + escHtml(t('kpi_subcont_active')) + '</div><div class="text-2xl md:text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">' + subActive.length + '</div></div>' +
        '<div class="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#6366F1] flex items-center justify-center shrink-0"><i data-lucide="file-badge" class="w-5 h-5"></i></div>' +
      '</div>' +
      '<div class="mt-3 px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#4338CA] text-[11px] font-semibold inline-block tabular-nums">' + escHtml(t('kpi_jaminan')) + ': ' + fmtShortRp(totalJaminan) + '</div>' +
    '</div>' +

    '<div onclick="navigateTo(\'finance\', { tab: \'overdue\' })" class="cw-card cw-card-hover p-4 md:p-5 cursor-pointer">' +
      '<div class="flex items-start justify-between gap-2">' +
        '<div><div class="text-xs font-semibold text-slate-500">' + escHtml(t('kpi_emkl_unpaid')) + '</div><div class="text-2xl md:text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">' + emklUnpaid.length + '</div></div>' +
        '<div class="w-10 h-10 rounded-xl bg-[#FEE2E2] text-[#EF4444] flex items-center justify-center shrink-0"><i data-lucide="wallet" class="w-5 h-5"></i></div>' +
      '</div>' +
      '<div class="mt-3 px-2.5 py-1 rounded-full ' + (emklOverdue.length ? 'bg-[#FEE2E2] text-[#991B1B]' : 'bg-[#ECFDF5] text-[#047857]') + ' text-[11px] font-semibold inline-block">' +
        (emklOverdue.length ? (emklOverdue.length + ' ' + escHtml(t('kpi_overdue_due'))) : escHtml(t('kpi_no_overdue'))) +
      '</div>' +
    '</div>';

  // Alert 1: SKEP <= 14 Hari
  const urgentSkep = sub.filter(function (s) { return s.skep_alert; }).sort(function (a, b) { return (a.skep_days_left || 0) - (b.skep_days_left || 0); });
  document.getElementById('dashAlertSkepList').innerHTML = urgentSkep.length
    ? urgentSkep.slice(0, 4).map(function (s) {
      const isCrit = s.skep_days_left <= 3;
      const badgeTxt = s.skep_days_left < 0 ? (t('st_overdue_short') + ' ' + Math.abs(s.skep_days_left) + ' ' + t('st_hari')) : (s.skep_days_left === 0 ? t('st_due_today') : ('H-' + s.skep_days_left));
      return '<div onclick="navigateTo(\'subcont\', { alertOnly: true })" class="p-3 rounded-xl bg-slate-50 hover:bg-amber-50/70 border border-slate-100 flex items-center justify-between gap-3 cursor-pointer transition">' +
        '<div class="min-w-0">' +
          '<div class="text-xs font-bold text-slate-900 truncate">' + escHtml(s.id_subcont) + ' • ' + escHtml(s.penerima_subcont) + '</div>' +
          '<div class="text-[11px] text-slate-500 truncate mt-0.5">' + escHtml(s.no_skep_bc || s.kontrak_kerja) + ' • JT: ' + fmtDateId(s.jatuh_tempo_skep) + '</div>' +
        '</div>' +
        '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 tabular-nums ' + (isCrit ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800') + '">' + escHtml(badgeTxt) + '</span>' +
      '</div>';
    }).join('')
    : '<div class="p-4 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-2"><i data-lucide="check-circle-2" class="w-4 h-4"></i> ' + escHtml(t('alert_skep_safe')) + '</div>';

  // Alert 2: EMKL Lewat Due Date
  document.getElementById('dashAlertEmklList').innerHTML = emklOverdue.length
    ? emklOverdue.slice(0, 4).map(function (e) {
      return '<div onclick="openFinanceDrawer(\'' + escHtml(e.modul) + '\', \'' + escHtml(e.id) + '\')" class="p-3 rounded-xl bg-slate-50 hover:bg-red-50/70 border border-slate-100 flex items-center justify-between gap-3 cursor-pointer transition">' +
        '<div class="min-w-0">' +
          '<div class="flex items-center gap-1.5">' +
            '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold ' + (e.modul === 'IMPORT' ? 'bg-sky-100 text-sky-700' : 'bg-teal-100 text-teal-700') + '">' + e.modul + '</span>' +
            '<span class="text-xs font-bold text-slate-900 truncate">' + escHtml(e.emkl_name || '-') + '</span>' +
          '</div>' +
          '<div class="text-[11px] text-slate-500 truncate mt-0.5">Inv: ' + escHtml(e.invoice_emkl || '-') + ' • Due: ' + fmtDateId(e.due_date_emkl) + '</div>' +
        '</div>' +
        '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-700 shrink-0 tabular-nums">' + escHtml(t('st_overdue_short')) + ' ' + e.emkl_overdue_days + ' ' + escHtml(t('st_hari')) + '</span>' +
      '</div>';
    }).join('')
    : '<div class="p-4 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-2"><i data-lucide="check-circle-2" class="w-4 h-4"></i> ' + escHtml(t('alert_emkl_safe')) + '</div>';

  renderDashboardCharts(imp, exp, sub, emkl);
}

function renderDashboardCharts(imp, exp, sub, emkl) {
  const dark = typeof isDarkMode === 'function' && isDarkMode();
  const gridColor = dark ? '#1E293B' : '#F1F5F9';
  const tickColor = dark ? '#94A3B8' : '#64748B';
  const ringBorder = dark ? '#111827' : '#FFFFFF';

  // Bangun label 6 bulan terakhir
  const months = [];
  const blnNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), label: blnNames[d.getMonth()] });
  }

  const impCounts = months.map(function (m) {
    return imp.filter(function (r) { return String(r.tgl_invoice || r.atd_supplier || '').indexOf(m.key) === 0; }).length;
  });
  const expCounts = months.map(function (m) {
    return exp.filter(function (r) { return String(r.delivery_date || r.etd_pol || '').indexOf(m.key) === 0; }).length;
  });
  const cnCosts = months.map(function (m) {
    return Math.round(imp.filter(function (r) { return String(r.tgl_invoice || r.atd_supplier || '').indexOf(m.key) === 0; })
      .reduce(function (a, r) { return a + Number(r.china_cost || 0); }, 0) / 1e6);
  });
  const idCosts = months.map(function (m) {
    return Math.round(imp.filter(function (r) { return String(r.tgl_invoice || r.atd_supplier || '').indexOf(m.key) === 0; })
      .reduce(function (a, r) { return a + Number(r.indonesia_cost || 0); }, 0) / 1e6);
  });

  // 1. Chart Shipments
  upsertChart('shipments', 'chartShipments', {
    type: 'bar',
    data: {
      labels: months.map(function (m) { return m.label; }),
      datasets: [
        { label: t('nav_import'), data: impCounts, backgroundColor: '#0EA5E9', borderRadius: 6, barPercentage: 0.65 },
        { label: t('nav_export'), data: expCounts, backgroundColor: '#14B8A6', borderRadius: 6, barPercentage: 0.65 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0, color: tickColor }, grid: { color: gridColor } }, x: { ticks: { color: tickColor }, grid: { display: false } } }
    }
  });

  // 2. Chart Import Costs (dalam Juta Rp)
  upsertChart('costs', 'chartImportCosts', {
    type: 'line',
    data: {
      labels: months.map(function (m) { return m.label; }),
      datasets: [
        { label: 'China Cost (Jt)', data: cnCosts, borderColor: '#6366F1', backgroundColor: 'rgba(99,102,241,0.12)', fill: true, tension: 0.35, pointRadius: 4 },
        { label: 'Indonesia Cost (Jt)', data: idCosts, borderColor: '#F59E0B', backgroundColor: 'rgba(245,158,11,0.12)', fill: true, tension: 0.35, pointRadius: 4 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { color: tickColor }, grid: { color: gridColor } }, x: { ticks: { color: tickColor }, grid: { display: false } } }
    }
  });

  // 3. Chart Subcont 7 Tahap
  const subColors = ['#94A3B8', '#0EA5E9', '#6366F1', '#F59E0B', '#14B8A6', '#8B5CF6', '#10B981'];
  const subCounts = SUBCONT_STAGES.map(function (st) {
    return sub.filter(function (s) { return s.status_subcont === st; }).length;
  });
  upsertChart('subcont', 'chartSubcontStatus', {
    type: 'doughnut',
    data: {
      labels: SUBCONT_STAGES.map(tSubcontStage),
      datasets: [{ data: subCounts, backgroundColor: subColors, borderWidth: 2, borderColor: ringBorder }]
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: '64%', plugins: { legend: { display: false } } }
  });
  document.getElementById('legendSubcont').innerHTML = SUBCONT_STAGES.map(function (st, i) {
    return '<div class="flex items-center justify-between gap-2">' +
      '<span class="flex items-center gap-2 text-slate-600"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + subColors[i] + '"></span>' + (getLang() === 'zh' ? escHtml(tSubcontStage(st)) : ((i + 1) + '. ' + escHtml(st))) + '</span>' +
      '<span class="font-bold text-slate-900 tabular-nums shrink-0">' + subCounts[i] + '</span>' +
    '</div>';
  }).join('');

  // 4. Chart EMKL Payment Status (Berbasis Due Date)
  const emklPaid = emkl.filter(function (e) { return e.status_bayar_emkl === 'Sudah Dibayar'; }).length;
  const emklOverdue = emkl.filter(function (e) { return e.emkl_overdue; }).length;
  const emklSoon = emkl.length - emklPaid - emklOverdue;
  const emklLabels = [t('emkl_paid'), t('emkl_before_due'), t('emkl_past_due')];
  const emklVals = [emklPaid, emklSoon, emklOverdue];
  const emklCols = ['#10B981', '#F59E0B', '#EF4444'];

  upsertChart('emkl', 'chartEmklStatus', {
    type: 'doughnut',
    data: {
      labels: emklLabels,
      datasets: [{ data: emklVals, backgroundColor: emklCols, borderWidth: 2, borderColor: ringBorder }]
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: '64%', plugins: { legend: { display: false } } }
  });
  const totalE = emkl.length || 1;
  document.getElementById('legendEmkl').innerHTML = emklLabels.map(function (lb, i) {
    const pct = Math.round((emklVals[i] / totalE) * 100);
    return '<div class="flex items-center justify-between gap-2">' +
      '<span class="flex items-center gap-2 text-slate-600"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + emklCols[i] + '"></span>' + escHtml(lb) + '</span>' +
      '<span class="font-bold text-slate-900 tabular-nums">' + emklVals[i] + ' (' + pct + '%)</span>' +
    '</div>';
  }).join('');
}

function upsertChart(key, canvasId, cfg) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  if (APP_STATE.charts[key]) {
    APP_STATE.charts[key].data = cfg.data;
    APP_STATE.charts[key].update('none');
    return;
  }
  APP_STATE.charts[key] = new Chart(ctx, cfg);
}

// ============================================================================
// 5. VIEW 2: MONITORING IMPORT (TABLE + MOBILE CARDS + QUICK UPDATE + DRAWER)
// ============================================================================
function setImportPortFilter(port) {
  APP_STATE.filters.importPort = port;
  document.querySelectorAll('.imp-port-btn').forEach(function (b) {
    const active = b.getAttribute('data-port') === port;
    b.className = 'imp-port-btn px-2.5 py-1 rounded-lg transition ' + (active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900');
  });
  renderImportView();
}

function statusBadgeImport(st) {
  const m = {
    'Persiapan': 'bg-slate-100 text-slate-600',
    'On Vessel': 'bg-amber-100 text-amber-800',
    'Tiba di Port': 'bg-sky-100 text-sky-700',
    'Tiba di Pabrik': 'bg-emerald-100 text-emerald-700'
  };
  return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ' + (m[st] || 'bg-slate-100 text-slate-600') + '">' + escHtml(tStatus(st)) + '</span>';
}

function renderChips(list, colorClass) {
  if (!list || !list.length) return '<span class="text-xs text-slate-400">-</span>';
  const show = list.slice(0, 2);
  const rest = list.length - show.length;
  return '<div class="flex flex-wrap gap-1">' +
    show.map(function (item) {
      return '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ' + (colorClass || 'bg-sky-50 text-sky-700 border border-sky-200/70') + '">' + escHtml(item) + '</span>';
    }).join('') +
    (rest > 0 ? '<span title="' + escHtml(list.join(', ')) + '" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">+' + rest + '</span>' : '') +
  '</div>';
}

function renderEmklPill(r) {
  if (r.status_bayar_emkl === 'Sudah Dibayar') {
    return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">' + escHtml(t('st_lunas')) + '</span>';
  }
  if (r.emkl_overdue) {
    return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 tabular-nums">' + escHtml(t('st_overdue_short')) + ' ' + (r.emkl_overdue_days || 1) + escHtml(t('st_h_short')) + '</span>';
  }
  if (r.due_date_emkl && r.emkl_days_to_due === 0) {
    return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">' + escHtml(t('st_due_today')) + '</span>';
  }
  return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">' + escHtml(t('st_belum_bayar')) + '</span>';
}

function setImportPoFilter(po) {
  const inp = document.getElementById('impFilterPo');
  if (inp) inp.value = po || '';
  renderImportView();
}

function clearImportPoFilter() {
  setImportPoFilter('');
}

function renderImportPoChips(list, activePoQuery) {
  if (!list || !list.length) return '<span class="text-xs text-slate-400">-</span>';
  const aq = String(activePoQuery || '').toLowerCase().trim();
  // Jika ada filter PO aktif, pastikan PO yang cocok selalu tampil di posisi paling depan & tersorot!
  let ordered = list.slice();
  if (aq) {
    ordered.sort(function (a, b) {
      const am = a.toLowerCase().indexOf(aq) > -1 ? 0 : 1;
      const bm = b.toLowerCase().indexOf(aq) > -1 ? 0 : 1;
      return am - bm;
    });
  }
  const show = ordered.slice(0, aq ? 3 : 2);
  const rest = ordered.length - show.length;
  return '<div class="flex flex-wrap gap-1">' +
    show.map(function (item) {
      const matched = aq && item.toLowerCase().indexOf(aq) > -1;
      const cls = matched
        ? 'bg-amber-200 text-amber-950 border border-amber-400 ring-1 ring-amber-300'
        : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200/70';
      return '<button type="button" onclick="setImportPoFilter(\'' + escHtml(item) + '\')" title="Klik untuk filter PO ' + escHtml(item) + '" class="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums transition ' + cls + '">' + escHtml(item) + '</button>';
    }).join('') +
    (rest > 0 ? '<span title="' + escHtml(ordered.join(', ')) + '" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">+' + rest + '</span>' : '') +
  '</div>';
}

function renderImportView() {
  const q = (document.getElementById('impSearch').value || '').toLowerCase().trim();
  const poInp = document.getElementById('impFilterPo');
  const poF = (poInp ? poInp.value : '').toLowerCase().trim();
  const clearBtn = document.getElementById('impFilterPoClear');
  if (clearBtn) clearBtn.classList.toggle('hidden', !poF);

  // Perbarui daftar autocomplete seluruh PO unik
  const dlPo = document.getElementById('dlImportPoFilter');
  if (dlPo) {
    const uniqPo = {};
    APP_STATE.imports.forEach(function (r) {
      (r.po_list || []).forEach(function (p) { uniqPo[p] = true; });
    });
    dlPo.innerHTML = Object.keys(uniqPo).sort().map(function (p) {
      return '<option value="' + escHtml(p) + '">';
    }).join('');
  }

  const st = document.getElementById('impFilterStatus').value;
  const emklF = document.getElementById('impFilterEmkl').value;
  const portF = APP_STATE.filters.importPort;
  const isAdmin = hasAdminAccess();
  const isFinance = hasFinanceAccess();
  const isFinOnly = isFinanceOnlyRole();

  const list = APP_STATE.imports.filter(function (r) {
    if (st && r.status_kedatangan !== st) return false;
    if (portF && String(r.port_tujuan).toLowerCase() !== portF.toLowerCase()) return false;
    if (emklF === 'overdue' && !r.emkl_overdue) return false;
    if ((emklF === 'Belum Dibayar' || emklF === 'Sudah Dibayar') && r.status_bayar_emkl !== emklF) return false;
    if (poF) {
      const poHay = ((r.po_list || []).join(' ') + ' ' + (r.daftar_po || '')).toLowerCase();
      if (poHay.indexOf(poF) === -1) return false;
    }
    if (q) {
      const hay = [r.id_import, r.supplier, r.invoice, r.daftar_po, r.bl_awb, r.vessel, r.no_kontainer, (r.kontainer_list || []).join(' '), r.emkl_name, r.invoice_emkl, r.bc_no_aju, r.bc_no_daftar].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  document.getElementById('importCountPill').textContent = list.length + ' ' + t('data_unit');

  // Desktop Table
  const tbody = document.getElementById('importTableBody');
  tbody.innerHTML = list.length ? list.map(function (r) {
    return '<tr>' +
      '<td><div class="font-bold text-slate-900 tabular-nums">' + escHtml(r.id_import) + '</div><div class="mt-1">' + statusBadgeImport(r.status_kedatangan) + '</div></td>' +
      '<td><div class="font-semibold text-slate-900">' + escHtml(r.supplier) + '</div><div class="text-xs text-slate-500 tabular-nums">' + escHtml(r.invoice) + ' • ' + fmtDateId(r.tgl_invoice) + '</div></td>' +
      '<td>' + renderImportPoChips(r.po_list, poF || q) + '</td>' +
      '<td><div class="font-medium text-slate-800">' + escHtml(r.vessel || '-') + '</div><div class="text-[11px] text-slate-500 tabular-nums mb-1">BL: ' + escHtml(r.bl_awb || '-') + ' • ' + (r.qty_kemasan || 0) + ' ' + escHtml(r.satuan || '') + '</div>' + renderChips(r.kontainer_list, 'bg-indigo-50 text-indigo-700 border border-indigo-200/70') + '</td>' +
      '<td class="tabular-nums text-xs"><div class="font-semibold text-slate-800">' + escHtml(r.port_tujuan) + '</div><div>ATD: ' + fmtDateId(r.atd_supplier) + '</div><div>ETA: ' + fmtDateId(r.eta_port) + '</div><div class="text-sky-700 font-medium">ATA Port: ' + fmtDateId(r.ata_port) + '</div><div class="text-emerald-700 font-medium">Pabrik: ' + fmtDateId(r.ata_factory) + '</div></td>' +
      '<td class="tabular-nums text-xs"><div>CN: <strong>' + fmtShortRp(r.china_cost) + '</strong></div><div>ID: <strong>' + fmtShortRp(r.indonesia_cost) + '</strong></div><div class="text-slate-500 mt-0.5">Tot: ' + fmtShortRp(r.total_cost) + '</div></td>' +
      '<td><div class="font-medium text-slate-800 text-xs">' + escHtml(r.emkl_name || '-') + '</div><div class="text-[11px] text-slate-500 tabular-nums">' + escHtml(r.invoice_emkl || '-') + '</div>' + (r.due_date_emkl ? '<div class="text-[10px] font-semibold ' + (r.emkl_overdue ? 'text-red-600' : 'text-slate-500') + ' tabular-nums">Due: ' + fmtDateId(r.due_date_emkl) + '</div>' : '') + '<div class="mt-1">' + renderEmklPill(r) + '</div>' + (r.remark_finance ? '<div class="text-[10px] text-slate-500 italic mt-0.5 max-w-[140px] truncate" title="' + escHtml(r.remark_finance) + '">' + escHtml(r.remark_finance) + '</div>' : '') + '</td>' +
      '<td class="text-[11px] text-slate-600 tabular-nums"><div>Aju: ' + escHtml(r.bc_no_aju || '-') + '</div><div>Dft: ' + escHtml(r.bc_no_daftar || '-') + '</div><div>' + fmtDateId(r.bc_tgl_daftar) + '</div></td>' +
      '<td class="text-right whitespace-nowrap">' +
        '<div class="inline-flex items-center gap-1">' +
          (isAdmin ? '<button onclick="openQuickArrivalModal(\'' + escHtml(r.id_import) + '\')" title="' + escHtml(t('btn_quick_arrival')) + '" class="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700"><i data-lucide="zap" class="w-4 h-4"></i></button>' : '') +
          (isFinOnly ? '<button onclick="openImportDrawer(\'' + escHtml(r.id_import) + '\')" title="' + escHtml(t('btn_input_emkl')) + '" class="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold">' + escHtml(t('btn_input_emkl')) + '</button>' : '') +
          (isFinance ? '<button onclick="openFinanceDrawer(\'IMPORT\', \'' + escHtml(r.id_import) + '\')" title="' + escHtml(t('btn_pay_emkl')) + '" class="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold">' + escHtml(t('btn_pay_emkl')) + '</button>' : '') +
          (isAdmin ? '<button onclick="openImportDrawer(\'' + escHtml(r.id_import) + '\')" title="' + escHtml(t('btn_edit')) + '" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><i data-lucide="pencil" class="w-4 h-4"></i></button>' : '') +
          (isAdmin ? '<button onclick="confirmDelete(\'deleteImport\', \'' + escHtml(r.id_import) + '\')" title="' + escHtml(t('btn_delete')) + '" class="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' : '') +
          (!isAdmin && !isFinance ? '<button onclick="openImportDetailModal(\'' + escHtml(r.id_import) + '\')" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">' + escHtml(t('btn_detail')) + '</button>' : '') +
        '</div>' +
      '</td>' +
    '</tr>';
  }).join('') : '<tr><td colspan="9" class="text-center py-10 text-slate-400">' + escHtml(t('imp_empty')) + '</td></tr>';

  // Mobile Card View
  const mList = document.getElementById('importMobileList');
  mList.innerHTML = list.length ? list.map(function (r) {
    return '<div class="cw-card p-4 space-y-3">' +
      '<div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-slate-500 tabular-nums">' + escHtml(r.id_import) + '</span>' + statusBadgeImport(r.status_kedatangan) + '</div>' +
      '<div><div class="font-bold text-slate-900 text-sm">' + escHtml(r.supplier) + '</div><div class="text-xs text-slate-500 tabular-nums">Inv: ' + escHtml(r.invoice) + ' • ' + fmtDateId(r.tgl_invoice) + '</div></div>' +
      '<div class="space-y-1.5">' +
        '<div><span class="text-[10px] font-bold text-slate-400 uppercase">PO:</span> ' + renderImportPoChips(r.po_list, poF || q) + '</div>' +
        '<div><span class="text-[10px] font-bold text-slate-400 uppercase">Kontainer:</span> ' + renderChips(r.kontainer_list, 'bg-indigo-50 text-indigo-700 border border-indigo-200/70') + '</div>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">' +
        '<div><div class="text-[11px] text-slate-400">Port &amp; ETA</div><div class="font-semibold text-slate-800">' + escHtml(r.port_tujuan) + ' • ' + fmtDateId(r.eta_port) + '</div></div>' +
        '<div><div class="text-[11px] text-slate-400">Total Biaya</div><div class="font-semibold text-slate-800 tabular-nums">' + fmtShortRp(r.total_cost) + '</div></div>' +
        '<div><div class="text-[11px] text-slate-400">EMKL &amp; Due</div><div class="font-medium text-slate-700 truncate">' + escHtml(r.emkl_name || '-') + '</div>' + (r.due_date_emkl ? '<div class="text-[10px] text-slate-500">Due: ' + fmtDateId(r.due_date_emkl) + '</div>' : '') + '</div>' +
        '<div><div class="text-[11px] text-slate-400">Bayar EMKL</div><div class="mt-0.5">' + renderEmklPill(r) + '</div></div>' +
      '</div>' +
      '<div class="flex flex-wrap gap-2 pt-1">' +
        (isAdmin ? '<button onclick="openQuickArrivalModal(\'' + escHtml(r.id_import) + '\')" class="flex-1 h-10 rounded-[10px] bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-1.5"><i data-lucide="zap" class="w-4 h-4"></i> ' + escHtml(t('btn_quick_arrival')) + '</button>' : '') +
        (isAdmin ? '<button onclick="openImportDrawer(\'' + escHtml(r.id_import) + '\')" class="h-10 px-3.5 rounded-[10px] border border-slate-200 bg-white text-slate-700 text-xs font-semibold">' + escHtml(t('btn_edit')) + '</button>' : '') +
        (isFinOnly ? '<button onclick="openImportDrawer(\'' + escHtml(r.id_import) + '\')" class="flex-1 h-10 rounded-[10px] bg-[#0EA5E9] text-white text-xs font-semibold">' + escHtml(t('btn_input_emkl')) + '</button>' : '') +
        (isFinance ? '<button onclick="openFinanceDrawer(\'IMPORT\', \'' + escHtml(r.id_import) + '\')" class="flex-1 h-10 rounded-[10px] bg-[#10B981] text-white text-xs font-semibold">' + escHtml(t('btn_pay_emkl')) + '</button>' : '') +
        (!isAdmin && !isFinance ? '<button onclick="openImportDetailModal(\'' + escHtml(r.id_import) + '\')" class="flex-1 h-10 rounded-[10px] border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold">' + escHtml(t('btn_detail')) + '</button>' : '') +
      '</div>' +
    '</div>';
  }).join('') : '<div class="cw-card p-8 text-center text-xs text-slate-400">' + escHtml(t('imp_empty')) + '</div>';

  lucide.createIcons();
}

function openQuickArrivalModal(id) {
  const r = APP_STATE.imports.find(function (x) { return x.id_import === id; });
  if (!r) return;
  openModal(
    '<div class="flex items-center gap-2.5"><span class="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center"><i data-lucide="zap" class="w-5 h-5"></i></span><div><div class="text-sm font-bold text-slate-900">Quick Update Kedatangan</div><div class="text-xs text-slate-500">' + escHtml(r.id_import) + ' • ' + escHtml(r.port_tujuan) + '</div></div></div>',
    '<div class="space-y-4">' +
      '<div>' +
        '<div class="flex items-center justify-between mb-1"><label class="text-xs font-semibold text-slate-700">Tanggal ATA Port</label><button type="button" onclick="document.getElementById(\'qAtaPort\').value=todayStr()" class="text-[11px] font-bold text-sky-600 hover:underline">Set Hari Ini</button></div>' +
        '<input id="qAtaPort" type="date" value="' + escHtml(r.ata_port || '') + '" class="w-full h-11 rounded-[10px] border border-slate-200 text-sm px-3" />' +
      '</div>' +
      '<div>' +
        '<div class="flex items-center justify-between mb-1"><label class="text-xs font-semibold text-slate-700">Tanggal ATA Factory (Pabrik)</label><button type="button" onclick="document.getElementById(\'qAtaFactory\').value=todayStr()" class="text-[11px] font-bold text-sky-600 hover:underline">Set Hari Ini</button></div>' +
        '<input id="qAtaFactory" type="date" value="' + escHtml(r.ata_factory || '') + '" class="w-full h-11 rounded-[10px] border border-slate-200 text-sm px-3" />' +
      '</div>' +
      '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Catatan (Notes)</label><textarea id="qNotes" rows="2" class="w-full rounded-[10px] border border-slate-200 text-sm p-2.5">' + escHtml(r.notes || '') + '</textarea></div>' +
    '</div>',
    '<button type="button" onclick="closeModal()" class="h-10 px-4 rounded-[10px] border border-slate-200 bg-white text-xs font-semibold">Batal</button>' +
    '<button type="button" onclick="submitQuickArrival(\'' + escHtml(r.id_import) + '\')" class="h-10 px-5 rounded-[10px] bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Simpan Status</button>'
  );
}

async function submitQuickArrival(id) {
  const payload = {
    id_import: id,
    ata_port: document.getElementById('qAtaPort').value,
    ata_factory: document.getElementById('qAtaFactory').value,
    notes: document.getElementById('qNotes').value
  };
  closeModal();
  const res = await ApiClient.call('quickUpdateImport', payload);
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

function openImportDetailModal(id) {
  const r = APP_STATE.imports.find(function (x) { return x.id_import === id; });
  if (!r) return;
  openModal(
    '<div><div class="text-sm font-bold text-slate-900">Detail Import ' + escHtml(r.id_import) + '</div><div class="text-xs text-slate-500">' + escHtml(r.supplier) + '</div></div>',
    '<div class="space-y-2.5 text-xs">' +
      '<div class="flex justify-between"><span>Status</span>' + statusBadgeImport(r.status_kedatangan) + '</div>' +
      '<div class="flex justify-between"><span>Invoice</span><strong>' + escHtml(r.invoice) + ' (' + fmtDateId(r.tgl_invoice) + ')</strong></div>' +
      '<div><span class="text-slate-500">Daftar PO:</span><div class="mt-1">' + renderChips(r.po_list) + '</div></div>' +
      '<div class="flex justify-between"><span>BL / Vessel</span><strong>' + escHtml(r.bl_awb) + ' / ' + escHtml(r.vessel) + '</strong></div>' +
      '<div><span class="text-slate-500">Daftar Kontainer (' + (r.kontainer_list || []).length + '):</span><div class="mt-1">' + renderChips(r.kontainer_list, 'bg-indigo-50 text-indigo-700 border border-indigo-200/70') + '</div></div>' +
      '<div class="flex justify-between"><span>QTY Kemasan</span><strong>' + (r.qty_kemasan || 0) + ' ' + escHtml(r.satuan || '') + '</strong></div>' +
      '<div class="flex justify-between"><span>China / ID Cost</span><strong>' + fmtRp(r.china_cost) + ' / ' + fmtRp(r.indonesia_cost) + '</strong></div>' +
      '<div class="flex justify-between"><span>EMKL / Inv EMKL</span><strong>' + escHtml(r.emkl_name) + ' / ' + escHtml(r.invoice_emkl) + '</strong></div>' +
      '<div class="flex justify-between"><span>Due Date EMKL</span><strong>' + (r.due_date_emkl ? fmtDateId(r.due_date_emkl) : t('not_set')) + '</strong></div>' +
      '<div class="flex justify-between"><span>Status Bayar EMKL</span>' + renderEmklPill(r) + '</div>' +
      '<div class="flex justify-between"><span>BC No Aju / Daftar</span><strong>' + escHtml(r.bc_no_aju || '-') + ' / ' + escHtml(r.bc_no_daftar || '-') + '</strong></div>' +
      '<div class="p-2.5 rounded-lg bg-slate-50"><strong>Notes:</strong> ' + escHtml(r.notes || '-') + '</div>' +
      (r.remark_finance ? '<div class="p-2.5 rounded-lg bg-emerald-50 text-emerald-800"><strong>Remark Finance:</strong> ' + escHtml(r.remark_finance) + '</div>' : '') +
    '</div>',
    '<button type="button" onclick="closeModal()" class="h-9 px-4 rounded-lg bg-[#0EA5E9] text-white text-xs font-semibold">Tutup</button>'
  );
}

function openImportDrawer(id) {
  const finOnly = isFinanceOnlyRole();
  if (finOnly && !id) {
    showToast('Hanya Admin / Owner yang dapat menambah data Import baru.', 'warning');
    return;
  }
  const r = (id ? APP_STATE.imports.find(function (x) { return x.id_import === id; }) : null) || {};
  _formPoChips = (r && r.po_list) ? r.po_list.slice() : [];
  _formContainerChips = (r && r.kontainer_list) ? r.kontainer_list.slice() : [];
  const lockAttr = finOnly ? ' disabled' : '';
  const lockCls = finOnly ? ' bg-slate-100 text-slate-500 cursor-not-allowed' : '';

  const body =
    '<form id="importForm" class="space-y-4">' +
      '<input type="hidden" name="id_import" value="' + escHtml(r.id_import || '') + '" />' +
      datalistHtml('dlSupplier', 'Supplier') + datalistHtml('dlEmkl', 'EMKL') + datalistHtml('dlSatuan', 'Satuan') +

      (finOnly
        ? '<div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-start gap-2"><i data-lucide="lock" class="w-4 h-4 shrink-0 mt-0.5 text-emerald-600"></i><span>' + escHtml(t('finance_restrict_banner')) + '</span></div>'
        : '') +

      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Supplier *</label><input name="supplier" list="dlSupplier" required value="' + escHtml(r.supplier || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Nomor Invoice *</label><input name="invoice" required value="' + escHtml(r.invoice || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Tanggal Invoice</label><input name="tgl_invoice" type="date" value="' + escHtml(r.tgl_invoice || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Port Tujuan</label><select name="port_tujuan"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '"><option value="Semarang" ' + (r.port_tujuan === 'Semarang' ? 'selected' : '') + '>Semarang</option><option value="Jakarta" ' + (r.port_tujuan === 'Jakarta' ? 'selected' : '') + '>Jakarta</option></select></div>' +
      '</div>' +

      // Multi-PO Builder
      '<div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">' +
        '<div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-slate-800">Daftar PO dalam 1 Invoice (Multi-PO)</span><span class="text-[10px] font-semibold text-sky-600">' + (finOnly ? 'Read-Only (Admin)' : 'Bisa Paste Banyak Baris Excel') + '</span></div>' +
        '<div id="poChipContainer" class="flex flex-wrap gap-1.5"></div>' +
        (!finOnly
          ? '<div class="flex gap-2">' +
              '<input id="poChipInput" type="text" placeholder="Ketik / Paste banyak PO dari Excel..." class="flex-1 h-9 rounded-lg border border-slate-200 bg-white text-xs px-3" onpaste="handleBulkChipPaste(event,\'po\')" onkeydown="if(event.key===\'Enter\'){event.preventDefault();addPoChip();}" />' +
              '<button type="button" onclick="addPoChip()" class="h-9 px-3 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold shrink-0">+ Tambah PO</button>' +
            '</div>'
          : '') +
      '</div>' +

      // Multi-Container Builder
      '<div class="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/70 space-y-2">' +
        '<div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-slate-800">Daftar No Kontainer dalam 1 Invoice</span><span class="text-[10px] font-semibold text-indigo-600">' + (finOnly ? 'Read-Only (Admin)' : 'Multi-Kontainer • Bisa Paste Excel') + '</span></div>' +
        '<div id="ctrChipContainer" class="flex flex-wrap gap-1.5"></div>' +
        (!finOnly
          ? '<div class="flex gap-2">' +
              '<input id="ctrChipInput" type="text" placeholder="Ketik / Paste banyak No Kontainer..." class="flex-1 h-9 rounded-lg border border-slate-200 bg-white text-xs px-3" onpaste="handleBulkChipPaste(event,\'ctr\')" onkeydown="if(event.key===\'Enter\'){event.preventDefault();addCtrChip();}" />' +
              '<button type="button" onclick="addCtrChip()" class="h-9 px-3 rounded-lg bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold shrink-0">+ Kontainer</button>' +
            '</div>'
          : '') +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BL / AWB</label><input name="bl_awb" value="' + escHtml(r.bl_awb || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Vessel (Kapal)</label><input name="vessel" value="' + escHtml(r.vessel || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">QTY Kemasan</label><input name="qty_kemasan" type="number" value="' + escHtml(r.qty_kemasan || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Satuan</label><input name="satuan" list="dlSatuan" value="' + escHtml(r.satuan || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +

      '<div class="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ATD Supplier</label><input name="atd_supplier" type="date" value="' + escHtml(r.atd_supplier || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ETA Port</label><input name="eta_port" type="date" value="' + escHtml(r.eta_port || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ATA Port</label><input name="ata_port" type="date" value="' + escHtml(r.ata_port || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ATA Factory</label><input name="ata_factory" type="date" value="' + escHtml(r.ata_factory || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">China Cost (Rp)</label><input name="china_cost" type="number" value="' + escHtml(r.china_cost || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Indonesia Cost (Rp)</label><input name="indonesia_cost" type="number" value="' + escHtml(r.indonesia_cost || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">EMKL Name</label><input name="emkl_name" list="dlEmkl" value="' + escHtml(r.emkl_name || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +

      // 3 Kolom EMKL yang dapat diisi oleh Finance (dan Admin/Owner)
      '<div class="' + (finOnly ? 'finance-highlight-box' : 'p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80') + ' space-y-3">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<span class="text-xs font-bold text-emerald-800 flex items-center gap-1.5"><i data-lucide="receipt" class="w-3.5 h-3.5"></i> Invoice EMKL &amp; Due Date Pembayaran</span>' +
          '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Akses Finance / Admin</span>' +
        '</div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
          '<div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">Nomor Invoice EMKL</label><input name="invoice_emkl" value="' + escHtml(r.invoice_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 bg-white text-sm px-3" /></div>' +
          '<div><label class="block text-xs font-semibold text-slate-700 mb-1">' + escHtml(t('tgl_inv_emkl_label')) + '</label><input name="tgl_invoice_emkl" type="date" value="' + escHtml(r.tgl_invoice_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 bg-white text-sm px-3" /></div>' +
          '<div><label class="block text-xs font-bold text-red-700 mb-1">' + escHtml(t('due_date_label')) + '</label><input name="due_date_emkl" type="date" value="' + escHtml(r.due_date_emkl || '') + '" class="w-full h-10 rounded-[10px] border-2 border-amber-300 bg-white text-sm px-3" /><div class="text-[10px] text-amber-700 mt-1">' + escHtml(t('due_date_hint')) + '</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BC No Aju</label><input name="bc_no_aju" value="' + escHtml(r.bc_no_aju || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BC No Pendaftaran</label><input name="bc_no_daftar" value="' + escHtml(r.bc_no_daftar || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BC Tanggal Daftar</label><input name="bc_tgl_daftar" type="date" value="' + escHtml(r.bc_tgl_daftar || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +

      '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Notes</label><textarea name="notes" rows="2"' + lockAttr + ' class="w-full rounded-[10px] border border-slate-200 text-sm p-2.5' + lockCls + '">' + escHtml(r.notes || '') + '</textarea></div>' +
    '</form>';

  openDrawer(t('form_import_kicker'), id ? (t('form_import_edit') + ' ' + id) : t('form_import_add'), body,
    '<button type="button" onclick="closeDrawer()" class="h-10 px-4 rounded-[10px] border border-slate-200 bg-white text-xs font-semibold">' + escHtml(t('btn_cancel')) + '</button>' +
    '<button type="button" onclick="submitImportForm()" class="h-10 px-5 rounded-[10px] ' + (finOnly ? 'bg-[#10B981] hover:bg-[#059669]' : 'bg-[#0EA5E9] hover:bg-[#0284C7]') + ' text-white text-xs font-semibold">' + escHtml(finOnly ? t('form_finance_inv_save') : t('form_import_save')) + '</button>'
  );
  renderPoChipsUI(finOnly);
  renderCtrChipsUI(finOnly);
}

function handleBulkChipPaste(ev, kind) {
  const txt = (ev.clipboardData || window.clipboardData).getData('text');
  if (!txt || !/[\r\n,;\t|]/.test(txt)) return; // Single value biarkan paste normal
  ev.preventDefault();
  const items = txt.split(/[\r\n,;\t|]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  if (kind === 'po') {
    items.forEach(function (v) { if (_formPoChips.indexOf(v) === -1) _formPoChips.push(v); });
    renderPoChipsUI();
    showToast(items.length + ' nomor PO berhasil ditambahkan sekaligus!', 'success');
  } else {
    items.forEach(function (v) {
      const up = v.toUpperCase();
      if (_formContainerChips.indexOf(up) === -1) _formContainerChips.push(up);
    });
    renderCtrChipsUI();
    showToast(items.length + ' nomor kontainer berhasil ditambahkan sekaligus!', 'success');
  }
}

function addPoChip() {
  const inp = document.getElementById('poChipInput');
  const raw = (inp.value || '').trim();
  if (!raw) return;
  raw.split(/[\r\n,;\t|]+/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (val) {
    if (_formPoChips.indexOf(val) === -1) _formPoChips.push(val);
  });
  inp.value = '';
  renderPoChipsUI();
}

function removePoChip(idx) {
  _formPoChips.splice(idx, 1);
  renderPoChipsUI();
}

function renderPoChipsUI(readOnly) {
  const c = document.getElementById('poChipContainer');
  if (!c) return;
  c.innerHTML = _formPoChips.length ? _formPoChips.map(function (po, idx) {
    return '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold">' + escHtml(po) +
      (!readOnly ? '<button type="button" onclick="removePoChip(' + idx + ')" class="hover:text-red-600">&times;</button>' : '') + '</span>';
  }).join('') : '<span class="text-[11px] text-slate-400">Belum ada PO ditambahkan.</span>';
}

async function submitImportForm() {
  const form = document.getElementById('importForm');
  if (isFinanceOnlyRole()) {
    const fd = new FormData(form);
    const payload = {
      id_import: fd.get('id_import'),
      invoice_emkl: fd.get('invoice_emkl') || '',
      tgl_invoice_emkl: fd.get('tgl_invoice_emkl') || '',
      due_date_emkl: fd.get('due_date_emkl') || ''
    };
    closeDrawer();
    const res = await ApiClient.call('saveImport', payload);
    if (!res.success) return showToast(res.message, 'error');
    showToast(res.message, 'success');
    await refreshAllData(false);
    return;
  }

  if (!form.reportValidity()) return;
  const poInpEl = document.getElementById('poChipInput');
  const pendingPo = (poInpEl ? poInpEl.value : '').trim();
  if (pendingPo) {
    pendingPo.split(/[\r\n,;\t|]+/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (v) {
      if (_formPoChips.indexOf(v) === -1) _formPoChips.push(v);
    });
  }
  const ctrInpEl = document.getElementById('ctrChipInput');
  const pendingCtr = (ctrInpEl ? ctrInpEl.value : '').trim();
  if (pendingCtr) {
    pendingCtr.split(/[\r\n,;\t|]+/).map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean).forEach(function (v) {
      if (_formContainerChips.indexOf(v) === -1) _formContainerChips.push(v);
    });
  }

  const payload = Object.fromEntries(new FormData(form).entries());
  payload.po_list = _formPoChips;
  payload.kontainer_list = _formContainerChips;
  payload.no_kontainer = _formContainerChips.join(' | ');

  closeDrawer();
  const res = await ApiClient.call('saveImport', payload);
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

// ============================================================================
// 6. VIEW 3: MONITORING EXPORT (MULTI-PO & MULTI-KONTAINER)
// ============================================================================
function statusBadgeExport(st) {
  const m = {
    'Belum Export': 'bg-amber-100 text-amber-800',
    'Sudah Export': 'bg-sky-100 text-sky-700',
    'Tiba di POD': 'bg-emerald-100 text-emerald-700'
  };
  return '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + (m[st] || 'bg-slate-100 text-slate-600') + '">' + escHtml(tStatus(st)) + '</span>';
}

function renderExportView() {
  const q = (document.getElementById('expSearch').value || '').toLowerCase().trim();
  const st = document.getElementById('expFilterStatus').value;
  const emklF = document.getElementById('expFilterEmkl').value;
  const isAdmin = hasAdminAccess();
  const isFinance = hasFinanceAccess();
  const isFinOnly = isFinanceOnlyRole();

  // Mini KPI Strip
  const belum = APP_STATE.exports.filter(function (r) { return r.status_export === 'Belum Export'; }).length;
  const sudah = APP_STATE.exports.filter(function (r) { return r.status_export === 'Sudah Export'; }).length;
  const tiba = APP_STATE.exports.filter(function (r) { return r.status_export === 'Tiba di POD'; }).length;

  document.getElementById('exportMiniKpi').innerHTML =
    '<div class="cw-card p-3.5 flex items-center justify-between"><div><div class="text-[11px] font-semibold text-slate-500">' + escHtml(t('st_belum_export')) + '</div><div class="text-xl font-extrabold text-amber-600 tabular-nums">' + belum + '</div></div><span class="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center"><i data-lucide="clock" class="w-4 h-4"></i></span></div>' +
    '<div class="cw-card p-3.5 flex items-center justify-between"><div><div class="text-[11px] font-semibold text-slate-500">' + escHtml(t('st_sudah_export')) + '</div><div class="text-xl font-extrabold text-sky-600 tabular-nums">' + sudah + '</div></div><span class="w-8 h-8 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center"><i data-lucide="ship" class="w-4 h-4"></i></span></div>' +
    '<div class="cw-card p-3.5 flex items-center justify-between"><div><div class="text-[11px] font-semibold text-slate-500">' + escHtml(t('st_tiba_pod')) + '</div><div class="text-xl font-extrabold text-emerald-600 tabular-nums">' + tiba + '</div></div><span class="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center"><i data-lucide="check-circle-2" class="w-4 h-4"></i></span></div>';

  const list = APP_STATE.exports.filter(function (r) {
    if (st && r.status_export !== st) return false;
    if (emklF === 'overdue' && !r.emkl_overdue) return false;
    if ((emklF === 'Belum Dibayar' || emklF === 'Sudah Dibayar') && r.status_bayar_emkl !== emklF) return false;
    if (q) {
      const hay = [r.id_export, r.invoice, r.customer, r.brand, r.daftar_po, r.bl_awb, r.daftar_kontainer, r.vessel, r.port_loading, r.port_destination, r.forwarding, r.emkl_name, r.bc_no_aju].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  document.getElementById('exportCountPill').textContent = list.length + ' ' + t('data_unit');

  // Desktop Table
  document.getElementById('exportTableBody').innerHTML = list.length ? list.map(function (r) {
    return '<tr>' +
      '<td><div class="font-bold text-slate-900 tabular-nums">' + escHtml(r.id_export) + '</div><div class="mt-1">' + statusBadgeExport(r.status_export) + '</div></td>' +
      '<td><div class="font-semibold text-slate-900">' + escHtml(r.invoice) + '</div><div class="text-xs text-slate-600">' + escHtml(r.customer) + '</div>' + (r.brand ? '<span class="mt-0.5 inline-block px-2 py-0.5 rounded bg-teal-50 text-teal-700 text-[10px] font-bold">' + escHtml(r.brand) + '</span>' : '') + '</td>' +
      '<td>' + renderChips(r.po_list, 'bg-sky-50 text-sky-700 border border-sky-200/70') + '</td>' +
      '<td><div class="text-[11px] font-semibold text-slate-700 mb-1">BL: ' + escHtml(r.bl_awb || '-') + '</div>' + renderChips(r.kontainer_list, 'bg-indigo-50 text-indigo-700 border border-indigo-200/70') + '</td>' +
      '<td class="text-xs"><div class="font-semibold text-slate-800">' + escHtml(r.vessel || '-') + '</div><div class="text-slate-600">' + escHtml(r.port_loading || '-') + ' &rarr; ' + escHtml(r.port_destination || '-') + '</div><div class="text-[11px] text-slate-400">Fwd: ' + escHtml(r.forwarding || '-') + '</div></td>' +
      '<td class="tabular-nums text-[11px] text-slate-600"><div>Deliv: ' + fmtDateId(r.delivery_date) + '</div><div>ETD: ' + fmtDateId(r.etd_pol) + ' | <strong class="text-sky-700">ATD: ' + fmtDateId(r.atd_pol) + '</strong></div><div>ETA: ' + fmtDateId(r.eta_pod) + ' | <strong class="text-emerald-700">ATA: ' + fmtDateId(r.ata_pod) + '</strong></div></td>' +
      '<td><div class="text-xs font-medium text-slate-800">' + escHtml(r.emkl_name || '-') + '</div><div class="text-[11px] text-slate-500">' + escHtml(r.invoice_emkl || '-') + '</div>' + (r.due_date_emkl ? '<div class="text-[10px] font-semibold ' + (r.emkl_overdue ? 'text-red-600' : 'text-slate-500') + ' tabular-nums">Due: ' + fmtDateId(r.due_date_emkl) + '</div>' : '') + '<div class="mt-1">' + renderEmklPill(r) + '</div></td>' +
      '<td class="text-[11px] text-slate-600 tabular-nums"><div>Aju: ' + escHtml(r.bc_no_aju || '-') + '</div><div>Dft: ' + escHtml(r.bc_no_daftar || '-') + '</div><div>' + fmtDateId(r.bc_tgl_daftar) + '</div></td>' +
      '<td class="text-right whitespace-nowrap"><div class="inline-flex items-center gap-1">' +
        (isAdmin ? '<button onclick="openQuickExportModal(\'' + escHtml(r.id_export) + '\')" title="Quick Update ATD/ATA" class="p-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700"><i data-lucide="zap" class="w-4 h-4"></i></button>' : '') +
        (isFinOnly ? '<button onclick="openExportDrawer(\'' + escHtml(r.id_export) + '\')" class="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold">' + escHtml(t('btn_input_emkl')) + '</button>' : '') +
        (isFinance ? '<button onclick="openFinanceDrawer(\'EXPORT\', \'' + escHtml(r.id_export) + '\')" class="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold">' + escHtml(t('btn_pay_emkl')) + '</button>' : '') +
        (isAdmin ? '<button onclick="openExportDrawer(\'' + escHtml(r.id_export) + '\')" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><i data-lucide="pencil" class="w-4 h-4"></i></button>' : '') +
        (isAdmin ? '<button onclick="confirmDelete(\'deleteExport\', \'' + escHtml(r.id_export) + '\')" class="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' : '') +
      '</div></td>' +
    '</tr>';
  }).join('') : '<tr><td colspan="9" class="text-center py-10 text-slate-400">' + escHtml(t('exp_empty')) + '</td></tr>';

  // Mobile Card View
  document.getElementById('exportMobileList').innerHTML = list.length ? list.map(function (r) {
    return '<div class="cw-card p-4 space-y-2.5">' +
      '<div class="flex items-center justify-between"><span class="text-xs font-bold text-slate-500">' + escHtml(r.id_export) + '</span>' + statusBadgeExport(r.status_export) + '</div>' +
      '<div><div class="font-bold text-slate-900 text-sm">' + escHtml(r.invoice) + '</div><div class="text-xs text-slate-600">' + escHtml(r.customer) + ' (' + escHtml(r.brand || '-') + ')</div></div>' +
      '<div class="space-y-1.5"><div><span class="text-[10px] font-bold text-slate-400 uppercase">PO:</span> ' + renderChips(r.po_list) + '</div><div><span class="text-[10px] font-bold text-slate-400 uppercase">Kontainer:</span> ' + renderChips(r.kontainer_list, 'bg-indigo-50 text-indigo-700') + '</div></div>' +
      '<div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">' +
        '<div><div class="text-[11px] text-slate-400">Rute</div><div class="font-semibold">' + escHtml(r.port_loading || '-') + ' &rarr; ' + escHtml(r.port_destination || '-') + '</div></div>' +
        '<div><div class="text-[11px] text-slate-400">Bayar EMKL</div><div>' + renderEmklPill(r) + '</div>' + (r.due_date_emkl ? '<div class="text-[10px] text-slate-500">Due: ' + fmtDateId(r.due_date_emkl) + '</div>' : '') + '</div>' +
      '</div>' +
      '<div class="flex flex-wrap gap-2 pt-1">' +
        (isAdmin ? '<button onclick="openQuickExportModal(\'' + escHtml(r.id_export) + '\')" class="flex-1 h-10 rounded-[10px] bg-[#14B8A6] text-white text-xs font-semibold">Quick Update Export</button><button onclick="openExportDrawer(\'' + escHtml(r.id_export) + '\')" class="h-10 px-3.5 rounded-[10px] border border-slate-200 text-xs font-semibold">' + escHtml(t('btn_edit')) + '</button>' : '') +
        (isFinOnly ? '<button onclick="openExportDrawer(\'' + escHtml(r.id_export) + '\')" class="flex-1 h-10 rounded-[10px] bg-[#0EA5E9] text-white text-xs font-semibold">' + escHtml(t('btn_input_emkl')) + '</button>' : '') +
        (isFinance ? '<button onclick="openFinanceDrawer(\'EXPORT\', \'' + escHtml(r.id_export) + '\')" class="flex-1 h-10 rounded-[10px] bg-[#10B981] text-white text-xs font-semibold">' + escHtml(t('btn_pay_emkl')) + '</button>' : '') +
      '</div>' +
    '</div>';
  }).join('') : '<div class="cw-card p-8 text-center text-xs text-slate-400">' + escHtml(t('exp_empty')) + '</div>';

  lucide.createIcons();
}

function openQuickExportModal(id) {
  const r = APP_STATE.exports.find(function (x) { return x.id_export === id; });
  if (!r) return;
  openModal(
    '<div><div class="text-sm font-bold text-slate-900">Quick Update Export</div><div class="text-xs text-slate-500">' + escHtml(r.id_export) + ' • ' + escHtml(r.invoice) + '</div></div>',
    '<div class="space-y-4">' +
      '<div><div class="flex justify-between mb-1"><label class="text-xs font-semibold text-slate-700">ATD POL (Sudah Export)</label><button type="button" onclick="document.getElementById(\'qAtdPol\').value=todayStr()" class="text-[11px] font-bold text-teal-600 hover:underline">Set Hari Ini</button></div><input id="qAtdPol" type="date" value="' + escHtml(r.atd_pol || '') + '" class="w-full h-11 rounded-[10px] border border-slate-200 text-sm px-3" /></div>' +
      '<div><div class="flex justify-between mb-1"><label class="text-xs font-semibold text-slate-700">ATA POD (Tiba di Tujuan)</label><button type="button" onclick="document.getElementById(\'qAtaPod\').value=todayStr()" class="text-[11px] font-bold text-teal-600 hover:underline">Set Hari Ini</button></div><input id="qAtaPod" type="date" value="' + escHtml(r.ata_pod || '') + '" class="w-full h-11 rounded-[10px] border border-slate-200 text-sm px-3" /></div>' +
    '</div>',
    '<button type="button" onclick="closeModal()" class="h-10 px-4 rounded-[10px] border border-slate-200 bg-white text-xs font-semibold">Batal</button>' +
    '<button type="button" onclick="submitQuickExport(\'' + escHtml(r.id_export) + '\')" class="h-10 px-5 rounded-[10px] bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-semibold">Simpan Status</button>'
  );
}

async function submitQuickExport(id) {
  const payload = { id_export: id, atd_pol: document.getElementById('qAtdPol').value, ata_pod: document.getElementById('qAtaPod').value };
  closeModal();
  const res = await ApiClient.call('quickUpdateExport', payload);
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

function openExportDrawer(id) {
  const finOnly = isFinanceOnlyRole();
  if (finOnly && !id) {
    showToast('Hanya Admin / Owner yang dapat menambah data Export baru.', 'warning');
    return;
  }
  const r = (id ? APP_STATE.exports.find(function (x) { return x.id_export === id; }) : null) || {};
  _formPoChips = (r && r.po_list) ? r.po_list.slice() : [];
  _formContainerChips = (r && r.kontainer_list) ? r.kontainer_list.slice() : [];
  const lockAttr = finOnly ? ' disabled' : '';
  const lockCls = finOnly ? ' bg-slate-100 text-slate-500 cursor-not-allowed' : '';

  const body =
    '<form id="exportForm" class="space-y-4">' +
      '<input type="hidden" name="id_export" value="' + escHtml(r.id_export || '') + '" />' +
      datalistHtml('dlCustomer', 'Customer') + datalistHtml('dlEmklExp', 'EMKL') +

      (finOnly
        ? '<div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-start gap-2"><i data-lucide="lock" class="w-4 h-4 shrink-0 mt-0.5 text-emerald-600"></i><span>' + escHtml(t('finance_restrict_banner')) + '</span></div>'
        : '') +

      '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">No Invoice *</label><input name="invoice" required value="' + escHtml(r.invoice || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Customer *</label><input name="customer" list="dlCustomer" required value="' + escHtml(r.customer || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Brand</label><input name="brand" value="' + escHtml(r.brand || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +

      // Multi-PO Builder
      '<div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">' +
        '<div class="flex justify-between"><span class="text-xs font-bold text-slate-800">Daftar PO dalam 1 Invoice</span><span class="text-[10px] font-semibold text-sky-600">' + (finOnly ? 'Read-Only (Admin)' : 'Bisa Paste Banyak Baris Excel') + '</span></div>' +
        '<div id="poChipContainer" class="flex flex-wrap gap-1.5"></div>' +
        (!finOnly ? '<div class="flex gap-2"><input id="poChipInput" type="text" placeholder="Ketik / Paste banyak No PO dari Excel..." class="flex-1 h-9 rounded-lg border border-slate-200 bg-white text-xs px-3" onpaste="handleBulkChipPaste(event,\'po\')" onkeydown="if(event.key===\'Enter\'){event.preventDefault();addPoChip();}" /><button type="button" onclick="addPoChip()" class="h-9 px-3 rounded-lg bg-[#0EA5E9] text-white text-xs font-semibold">+ Tambah PO</button></div>' : '') +
      '</div>' +

      // Multi-Container Builder
      '<div class="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/70 space-y-2">' +
        '<div class="flex justify-between"><span class="text-xs font-bold text-slate-800">Daftar No Kontainer dalam 1 BL</span><span class="text-[10px] text-indigo-600 font-semibold">' + (finOnly ? 'Read-Only (Admin)' : 'Bisa Paste Banyak Baris Excel') + '</span></div>' +
        '<div id="ctrChipContainer" class="flex flex-wrap gap-1.5"></div>' +
        (!finOnly ? '<div class="flex gap-2"><input id="ctrChipInput" type="text" placeholder="Ketik / Paste banyak No Kontainer..." class="flex-1 h-9 rounded-lg border border-slate-200 bg-white text-xs px-3" onpaste="handleBulkChipPaste(event,\'ctr\')" onkeydown="if(event.key===\'Enter\'){event.preventDefault();addCtrChip();}" /><button type="button" onclick="addCtrChip()" class="h-9 px-3 rounded-lg bg-[#6366F1] text-white text-xs font-semibold">+ Kontainer</button></div>' : '') +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BL / AWB</label><input name="bl_awb" value="' + escHtml(r.bl_awb || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Vessel</label><input name="vessel" value="' + escHtml(r.vessel || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Port Loading (POL)</label><input name="port_loading" value="' + escHtml(r.port_loading || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Port Destination (POD)</label><input name="port_destination" value="' + escHtml(r.port_destination || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">Forwarding</label><input name="forwarding" value="' + escHtml(r.forwarding || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +

      '<div class="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Delivery Date</label><input name="delivery_date" type="date" value="' + escHtml(r.delivery_date || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-xs px-2.5' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ETD POL</label><input name="etd_pol" type="date" value="' + escHtml(r.etd_pol || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-xs px-2.5' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ATD POL</label><input name="atd_pol" type="date" value="' + escHtml(r.atd_pol || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-xs px-2.5' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Perkiraan Export</label><input name="perkiraan_export" type="date" value="' + escHtml(r.perkiraan_export || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-xs px-2.5' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ETA POD</label><input name="eta_pod" type="date" value="' + escHtml(r.eta_pod || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-xs px-2.5' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">ATA POD</label><input name="ata_pod" type="date" value="' + escHtml(r.ata_pod || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-xs px-2.5' + lockCls + '" /></div>' +
      '</div>' +

      '<div class="pt-2 border-t border-slate-100 space-y-3">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">EMKL Name</label><input name="emkl_name" list="dlEmklExp" value="' + escHtml(r.emkl_name || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div class="' + (finOnly ? 'finance-highlight-box' : 'p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80') + ' space-y-3">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-xs font-bold text-emerald-800 flex items-center gap-1.5"><i data-lucide="receipt" class="w-3.5 h-3.5"></i> Invoice EMKL &amp; Due Date Pembayaran</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Akses Finance / Admin</span>' +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
            '<div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">Nomor Invoice EMKL</label><input name="invoice_emkl" value="' + escHtml(r.invoice_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 bg-white text-sm px-3" /></div>' +
            '<div><label class="block text-xs font-semibold text-slate-700 mb-1">' + escHtml(t('tgl_inv_emkl_label')) + '</label><input name="tgl_invoice_emkl" type="date" value="' + escHtml(r.tgl_invoice_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 bg-white text-sm px-3" /></div>' +
            '<div><label class="block text-xs font-bold text-red-700 mb-1">' + escHtml(t('due_date_label')) + '</label><input name="due_date_emkl" type="date" value="' + escHtml(r.due_date_emkl || '') + '" class="w-full h-10 rounded-[10px] border-2 border-amber-300 bg-white text-sm px-3" /><div class="text-[10px] text-amber-700 mt-1">' + escHtml(t('due_date_hint')) + '</div></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BC No Aju</label><input name="bc_no_aju" value="' + escHtml(r.bc_no_aju || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BC No Pendaftaran</label><input name="bc_no_daftar" value="' + escHtml(r.bc_no_daftar || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">BC Tanggal Daftar</label><input name="bc_tgl_daftar" type="date" value="' + escHtml(r.bc_tgl_daftar || '') + '"' + lockAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockCls + '" /></div>' +
      '</div>' +
    '</form>';

  openDrawer(t('form_export_kicker'), id ? (t('form_export_edit') + ' ' + id) : t('form_export_add'), body,
    '<button type="button" onclick="closeDrawer()" class="h-10 px-4 rounded-[10px] border border-slate-200 bg-white text-xs font-semibold">' + escHtml(t('btn_cancel')) + '</button>' +
    '<button type="button" onclick="submitExportForm()" class="h-10 px-5 rounded-[10px] ' + (finOnly ? 'bg-[#10B981] hover:bg-[#059669]' : 'bg-[#14B8A6] hover:bg-[#0D9488]') + ' text-white text-xs font-semibold">' + escHtml(finOnly ? t('form_finance_inv_save') : t('form_export_save')) + '</button>'
  );
  renderPoChipsUI(finOnly);
  renderCtrChipsUI(finOnly);
}

function addCtrChip() {
  const inp = document.getElementById('ctrChipInput');
  const raw = (inp.value || '').trim();
  if (!raw) return;
  raw.split(/[\r\n,;\t|]+/).map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean).forEach(function (val) {
    if (_formContainerChips.indexOf(val) === -1) _formContainerChips.push(val);
  });
  inp.value = '';
  renderCtrChipsUI();
}

function removeCtrChip(idx) {
  _formContainerChips.splice(idx, 1);
  renderCtrChipsUI();
}

function renderCtrChipsUI(readOnly) {
  const c = document.getElementById('ctrChipContainer');
  if (!c) return;
  c.innerHTML = _formContainerChips.length ? _formContainerChips.map(function (ctr, idx) {
    return '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-semibold">' + escHtml(ctr) +
      (!readOnly ? '<button type="button" onclick="removeCtrChip(' + idx + ')" class="hover:text-red-600">&times;</button>' : '') + '</span>';
  }).join('') : '<span class="text-[11px] text-slate-400">Belum ada Kontainer ditambahkan.</span>';
}

async function submitExportForm() {
  const form = document.getElementById('exportForm');
  if (isFinanceOnlyRole()) {
    const fd = new FormData(form);
    const payload = {
      id_export: fd.get('id_export'),
      invoice_emkl: fd.get('invoice_emkl') || '',
      tgl_invoice_emkl: fd.get('tgl_invoice_emkl') || '',
      due_date_emkl: fd.get('due_date_emkl') || ''
    };
    closeDrawer();
    const res = await ApiClient.call('saveExport', payload);
    if (!res.success) return showToast(res.message, 'error');
    showToast(res.message, 'success');
    await refreshAllData(false);
    return;
  }

  if (!form.reportValidity()) return;
  const poEl = document.getElementById('poChipInput');
  const pPo = (poEl ? poEl.value : '').trim();
  if (pPo) _formPoChips.push(pPo);
  const ctrEl = document.getElementById('ctrChipInput');
  const pCtr = (ctrEl ? ctrEl.value : '').trim().toUpperCase();
  if (pCtr) _formContainerChips.push(pCtr);

  const payload = Object.fromEntries(new FormData(form).entries());
  payload.po_list = _formPoChips;
  payload.kontainer_list = _formContainerChips;

  closeDrawer();
  const res = await ApiClient.call('saveExport', payload);
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

// ============================================================================
// 7. VIEW 4: FINANCE EMKL PAYMENT & REMARK DRAWER
// ============================================================================
function setFinanceTab(tab) {
  APP_STATE.filters.financeTab = tab;
  document.querySelectorAll('.fin-tab-btn').forEach(function (b) {
    const active = b.getAttribute('data-ftab') === tab;
    b.className = 'fin-tab-btn px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ' +
      (active ? 'bg-[#0EA5E9] text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200');
  });
  renderFinanceView();
}

function renderFinanceView() {
  const all = getCombinedEmklList();
  const unpaid = all.filter(function (e) { return e.status_bayar_emkl !== 'Sudah Dibayar'; });
  const overdue = unpaid.filter(function (e) { return e.emkl_overdue; });
  const paid = all.filter(function (e) { return e.status_bayar_emkl === 'Sudah Dibayar'; });
  const canEdit = hasFinanceAccess();

  document.getElementById('financeKpiGrid').innerHTML =
    '<div class="cw-card p-4 border-l-4 border-l-amber-400"><div class="text-xs font-semibold text-slate-500">' + escHtml(t('fin_kpi_unpaid')) + '</div><div class="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">' + unpaid.length + ' Invoice</div></div>' +
    '<div class="cw-card p-4 border-l-4 border-l-red-500 bg-red-50/30"><div class="text-xs font-semibold text-red-600">' + escHtml(t('fin_kpi_overdue')) + '</div><div class="text-2xl font-extrabold text-red-700 mt-1 tabular-nums">' + overdue.length + ' Invoice</div></div>' +
    '<div class="cw-card p-4 border-l-4 border-l-emerald-500"><div class="text-xs font-semibold text-emerald-700">' + escHtml(t('fin_kpi_paid')) + '</div><div class="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">' + paid.length + ' Invoice</div></div>';

  const tab = APP_STATE.filters.financeTab;
  const q = (document.getElementById('finSearch').value || '').toLowerCase().trim();

  const filtered = all.filter(function (e) {
    if (tab === 'overdue' && !e.emkl_overdue) return false;
    if (tab === 'unpaid' && e.status_bayar_emkl === 'Sudah Dibayar') return false;
    if (tab === 'paid' && e.status_bayar_emkl !== 'Sudah Dibayar') return false;
    if ((tab === 'IMPORT' || tab === 'EXPORT') && e.modul !== tab) return false;
    if (q) {
      const hay = [e.modul, e.id, e.invoice, e.emkl_name, e.invoice_emkl, e.remark_finance].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  function dueStatusBadge(e) {
    if (!e.due_date_emkl) {
      return '<span class="text-[11px] text-slate-400 italic">' + escHtml(t('not_set')) + '</span>';
    }
    if (e.status_bayar_emkl === 'Sudah Dibayar') {
      return '<div class="text-xs font-semibold text-slate-700 tabular-nums">' + fmtDateId(e.due_date_emkl) + '</div><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">' + escHtml(t('st_lunas')) + '</span>';
    }
    if (e.emkl_overdue) {
      return '<div class="text-xs font-bold text-red-700 tabular-nums">' + fmtDateId(e.due_date_emkl) + '</div><span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 tabular-nums">' + escHtml(t('st_overdue_short')) + ' ' + e.emkl_overdue_days + ' ' + escHtml(t('st_hari')) + '</span>';
    }
    if (e.emkl_days_to_due === 0) {
      return '<div class="text-xs font-bold text-amber-700 tabular-nums">' + fmtDateId(e.due_date_emkl) + '</div><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">' + escHtml(t('st_due_today')) + '</span>';
    }
    return '<div class="text-xs font-semibold text-slate-700 tabular-nums">' + fmtDateId(e.due_date_emkl) + '</div><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 tabular-nums">H-' + e.emkl_days_to_due + '</span>';
  }

  document.getElementById('financeTableBody').innerHTML = filtered.length ? filtered.map(function (e) {
    return '<tr>' +
      '<td><span class="px-2 py-0.5 rounded text-[10px] font-bold ' + (e.modul === 'IMPORT' ? 'bg-sky-100 text-sky-700' : 'bg-teal-100 text-teal-700') + '">' + e.modul + '</span><div class="font-bold text-slate-900 text-xs mt-1 tabular-nums">' + escHtml(e.id) + '</div><div class="text-[11px] text-slate-500">Inv: ' + escHtml(e.invoice) + '</div></td>' +
      '<td class="font-semibold text-slate-800">' + escHtml(e.emkl_name || '-') + '</td>' +
      '<td class="tabular-nums"><div class="font-bold text-slate-900">' + escHtml(e.invoice_emkl || '-') + '</div><div class="text-[11px] text-slate-500">Tgl: ' + fmtDateId(e.tgl_invoice_emkl) + '</div></td>' +
      '<td>' + dueStatusBadge(e) + '</td>' +
      '<td>' + renderEmklPill(e) + '</td>' +
      '<td class="text-xs"><div class="text-slate-500 tabular-nums">' + (e.tgl_bayar_emkl ? 'Dibayar: ' + fmtDateId(e.tgl_bayar_emkl) : '-') + '</div><div class="text-slate-700 mt-0.5">' + escHtml(e.remark_finance || '-') + '</div></td>' +
      '<td class="text-right">' +
        (canEdit
          ? '<button onclick="openFinanceDrawer(\'' + escHtml(e.modul) + '\', \'' + escHtml(e.id) + '\')" class="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold">' + escHtml(t('btn_update_pay')) + '</button>'
          : '<span class="text-[11px] text-slate-400 font-medium">' + escHtml(t('finance_only')) + '</span>') +
      '</td>' +
    '</tr>';
  }).join('') : '<tr><td colspan="7" class="text-center py-10 text-slate-400">' + escHtml(t('fin_empty')) + '</td></tr>';

  document.getElementById('financeMobileList').innerHTML = filtered.length ? filtered.map(function (e) {
    return '<div class="cw-card p-4 space-y-2.5">' +
      '<div class="flex items-center justify-between gap-2">' +
        '<span class="px-2 py-0.5 rounded text-[10px] font-bold ' + (e.modul === 'IMPORT' ? 'bg-sky-100 text-sky-700' : 'bg-teal-100 text-teal-700') + '">' + e.modul + ' • ' + escHtml(e.id) + '</span>' +
        renderEmklPill(e) +
      '</div>' +
      '<div><div class="font-bold text-slate-900 text-sm">' + escHtml(e.invoice_emkl || 'Tanpa No Invoice EMKL') + '</div><div class="text-xs text-slate-600">' + escHtml(e.emkl_name || '-') + ' • Tgl: ' + fmtDateId(e.tgl_invoice_emkl) + '</div><div class="text-xs font-semibold ' + (e.emkl_overdue ? 'text-red-600' : 'text-slate-600') + ' mt-0.5">Due Date: ' + (e.due_date_emkl ? fmtDateId(e.due_date_emkl) : t('not_set')) + '</div></div>' +
      (e.remark_finance ? '<div class="p-2.5 rounded-lg bg-slate-50 text-xs text-slate-700">Remark: ' + escHtml(e.remark_finance) + '</div>' : '') +
      (canEdit ? '<button onclick="openFinanceDrawer(\'' + escHtml(e.modul) + '\', \'' + escHtml(e.id) + '\')" class="w-full h-10 rounded-[10px] bg-[#10B981] text-white text-xs font-semibold">' + escHtml(t('btn_update_pay')) + '</button>' : '') +
    '</div>';
  }).join('') : '<div class="cw-card p-8 text-center text-xs text-slate-400">' + escHtml(t('fin_empty')) + '</div>';

  lucide.createIcons();
}

function openFinanceDrawer(modul, id) {
  const item = getCombinedEmklList().find(function (e) { return e.modul === modul && e.id === id; });
  if (!item) return;
  const canEdit = hasFinanceAccess();

  const body =
    '<div class="space-y-4">' +
      '<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">' +
        '<div class="flex justify-between"><span class="text-slate-500">Modul &amp; Ref</span><strong>' + item.modul + ' (' + escHtml(item.id) + ')</strong></div>' +
        '<div class="flex justify-between"><span class="text-slate-500">Invoice Shipment</span><strong>' + escHtml(item.invoice) + '</strong></div>' +
        '<div class="flex justify-between"><span class="text-slate-500">Nama EMKL</span><strong>' + escHtml(item.emkl_name || '-') + '</strong></div>' +
        '<div class="flex justify-between"><span class="text-slate-500">Invoice EMKL</span><strong>' + escHtml(item.invoice_emkl || '-') + '</strong></div>' +
        '<div class="flex justify-between"><span class="text-slate-500">Tgl Invoice EMKL</span><strong>' + fmtDateId(item.tgl_invoice_emkl) + '</strong></div>' +
        '<div class="flex justify-between"><span class="text-slate-500">Due Date Pembayaran</span><strong class="' + (item.emkl_overdue ? 'text-red-600' : '') + '">' + (item.due_date_emkl ? fmtDateId(item.due_date_emkl) : t('not_set')) + '</strong></div>' +
        (item.emkl_overdue ? '<div class="mt-2 p-2.5 rounded-lg bg-red-100 text-red-800 font-bold">⚠️ Melewati Due Date ' + item.emkl_overdue_days + ' hari (Alert WA Aktif)</div>' : '') +
      '</div>' +

      (!canEdit
        ? '<div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">Anda login sebagai <strong>' + escHtml(APP_STATE.user.role) + '</strong>. Perubahan Invoice EMKL, Due Date, status bayar &amp; remark EMKL hanya dapat dilakukan oleh akun <strong>Finance / Owner</strong>.</div>'
        : '<form id="financeEmklForm" class="space-y-4">' +
            '<div class="p-3.5 rounded-xl bg-sky-50/50 border border-sky-200/80 space-y-3">' +
              '<div class="text-xs font-bold text-sky-800">Data Tagihan &amp; Due Date EMKL</div>' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Nomor Invoice EMKL</label><input name="invoice_emkl" value="' + escHtml(item.invoice_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 bg-white text-sm px-3" /></div>' +
              '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
                '<div><label class="block text-xs font-semibold text-slate-700 mb-1">' + escHtml(t('tgl_inv_emkl_label')) + '</label><input name="tgl_invoice_emkl" type="date" value="' + escHtml(item.tgl_invoice_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 bg-white text-sm px-3" /></div>' +
                '<div><label class="block text-xs font-bold text-red-700 mb-1">' + escHtml(t('due_date_label')) + '</label><input name="due_date_emkl" type="date" value="' + escHtml(item.due_date_emkl || '') + '" class="w-full h-10 rounded-[10px] border-2 border-amber-300 bg-white text-sm px-3" /></div>' +
              '</div>' +
            '</div>' +

            '<div>' +
              '<label class="block text-xs font-bold text-slate-700 mb-2">Status Pembayaran EMKL *</label>' +
              '<div class="grid grid-cols-2 gap-2.5">' +
                '<label class="cursor-pointer p-3 rounded-xl border border-amber-300 bg-amber-50/50 flex items-center gap-2 text-xs font-bold text-amber-900">' +
                  '<input type="radio" name="status_bayar_emkl" value="Belum Dibayar" ' + (item.status_bayar_emkl !== 'Sudah Dibayar' ? 'checked' : '') + ' /> ' + escHtml(t('filter_unpaid')) +
                '</label>' +
                '<label class="cursor-pointer p-3 rounded-xl border border-emerald-300 bg-emerald-50/50 flex items-center gap-2 text-xs font-bold text-emerald-900">' +
                  '<input type="radio" name="status_bayar_emkl" value="Sudah Dibayar" ' + (item.status_bayar_emkl === 'Sudah Dibayar' ? 'checked' : '') + ' /> ' + escHtml(t('filter_paid')) +
                '</label>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div class="flex justify-between mb-1"><label class="text-xs font-semibold text-slate-700">Tanggal Bayar EMKL</label><button type="button" onclick="document.getElementById(\'finTglBayar\').value=todayStr()" class="text-[11px] font-bold text-emerald-600">' + escHtml(t('btn_set_today')) + '</button></div>' +
              '<input id="finTglBayar" name="tgl_bayar_emkl" type="date" value="' + escHtml(item.tgl_bayar_emkl || '') + '" class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3" />' +
            '</div>' +
            '<div>' +
              '<label class="block text-xs font-semibold text-slate-700 mb-1">Remark Finance</label>' +
              '<textarea name="remark_finance" rows="3" placeholder="Misal: Lunas transfer BCA ref #8821 / Menunggu revisi faktur pajak..." class="w-full rounded-[10px] border border-slate-200 text-sm p-3">' + escHtml(item.remark_finance || '') + '</textarea>' +
            '</div>' +
          '</form>') +
    '</div>';

  openDrawer(t('fin_drawer_kicker'), t('fin_drawer_title'), body,
    '<button type="button" onclick="closeDrawer()" class="h-10 px-4 rounded-[10px] border border-slate-200 bg-white text-xs font-semibold">' + escHtml(t('btn_close')) + '</button>' +
    (canEdit ? '<button type="button" onclick="submitFinanceEmkl(\'' + escHtml(modul) + '\', \'' + escHtml(id) + '\')" class="h-10 px-5 rounded-[10px] bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold">' + escHtml(t('fin_save_btn')) + '</button>' : '')
  );
}

async function submitFinanceEmkl(modul, id) {
  const form = document.getElementById('financeEmklForm');
  const fd = Object.fromEntries(new FormData(form).entries());
  closeDrawer();
  const res = await ApiClient.call('updateEmklPayment', {
    modul: modul,
    id: id,
    invoice_emkl: fd.invoice_emkl,
    tgl_invoice_emkl: fd.tgl_invoice_emkl,
    due_date_emkl: fd.due_date_emkl,
    status_bayar_emkl: fd.status_bayar_emkl,
    tgl_bayar_emkl: fd.tgl_bayar_emkl,
    remark_finance: fd.remark_finance
  });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

// ============================================================================
// 8. VIEW 5: MONITORING SUBCONT (7-STAGE PIPELINE & H-14 COUNTDOWN)
// ============================================================================
function setSubcontStageFilter(st) {
  APP_STATE.filters.subcontStage = st;
  renderSubcontView();
}

function toggleSubcontAlertFilter() {
  APP_STATE.filters.subcontAlertOnly = !APP_STATE.filters.subcontAlertOnly;
  renderSubcontView();
}

function skepCountdownBadge(s) {
  if (s.status_subcont === 'Selesai') return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Selesai</span>';
  if (s.skep_days_left === null) return '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">-</span>';
  if (s.skep_days_left < 0) return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 tabular-nums">LEWAT ' + Math.abs(s.skep_days_left) + 'H</span>';
  if (s.skep_days_left <= 3) return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 tabular-nums">H-' + s.skep_days_left + '</span>';
  if (s.skep_alert) return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 tabular-nums">H-' + s.skep_days_left + '</span>';
  return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 tabular-nums">Aman (' + s.skep_days_left + 'h)</span>';
}

function renderSubcontStageProgress(stageName) {
  const idx = Math.max(0, SUBCONT_STAGES.indexOf(stageName));
  const segs = SUBCONT_STAGES.map(function (st, i) {
    const active = i <= idx;
    const isCurrent = i === idx;
    const col = stageName === 'Selesai'
      ? 'bg-emerald-500'
      : (isCurrent ? 'bg-indigo-600' : (active ? 'bg-indigo-400' : 'bg-slate-200'));
    return '<span title="' + (i + 1) + '. ' + escHtml(tSubcontStage(st)) + '" class="h-1.5 flex-1 rounded-full ' + col + '"></span>';
  }).join('');
  return '<div class="mt-1.5">' +
    '<div class="flex items-center gap-1">' + segs + '</div>' +
    '<div class="text-[10px] font-semibold text-slate-500 mt-0.5 tabular-nums">' + escHtml(t('stage_of')) + ' ' + (idx + 1) + '/7</div>' +
  '</div>';
}

function renderSubcontView() {
  const isAdmin = hasAdminAccess();
  const isFinOnly = isFinanceOnlyRole();
  const activeStage = APP_STATE.filters.subcontStage;
  const alertOnly = APP_STATE.filters.subcontAlertOnly;

  document.getElementById('subStageResetBtn').classList.toggle('hidden', !activeStage);
  const btnAlert = document.getElementById('btnFilterSkepAlert');
  btnAlert.className = 'h-10 px-3.5 rounded-[10px] border text-xs font-semibold flex items-center justify-center gap-1.5 transition ' +
    (alertOnly ? 'bg-amber-500 border-amber-500 text-white shadow-sm' : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100');

  const stageDotColors = ['#64748B', '#0EA5E9', '#6366F1', '#F59E0B', '#14B8A6', '#8B5CF6', '#10B981'];

  // Pipeline 7-Tahap (Tanpa truncate, nama tahap terbaca penuh & jelas!)
  document.getElementById('subcontPipelineStrip').innerHTML = SUBCONT_STAGES.map(function (st, idx) {
    const cnt = APP_STATE.subconts.filter(function (s) { return s.status_subcont === st; }).length;
    const isAct = activeStage === st;
    const stageLabel = getLang() === 'zh' ? tSubcontStage(st) : st;
    return '<button type="button" onclick="setSubcontStageFilter(\'' + (isAct ? '' : st) + '\')" class="p-3 rounded-xl border text-left transition flex flex-col justify-between min-h-[78px] ' +
      (isAct ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-slate-50 hover:bg-indigo-50/70 border-slate-200/80 text-slate-800') + '">' +
      '<div class="flex items-center justify-between gap-2 w-full">' +
        '<span class="w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ' + (isAct ? 'bg-white/25 text-white' : 'text-white') + '" style="' + (isAct ? '' : ('background:' + stageDotColors[idx])) + '">' + (idx + 1) + '</span>' +
        '<span class="text-lg font-extrabold tabular-nums">' + cnt + '</span>' +
      '</div>' +
      '<div class="text-xs font-bold mt-2 leading-snug whitespace-normal break-words">' + escHtml(stageLabel) + '</div>' +
    '</button>';
  }).join('');

  const q = (document.getElementById('subSearch').value || '').toLowerCase().trim();
  const list = APP_STATE.subconts.filter(function (s) {
    if (activeStage && s.status_subcont !== activeStage) return false;
    if (alertOnly && !s.skep_alert) return false;
    if (q) {
      const hay = [s.id_subcont, s.kontrak_kerja, s.po, s.penerima_subcont, s.jenis_pekerjaan, s.no_skep_bc, s.no_custombond, s.no_bpj, s.status_subcont].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  document.getElementById('subcontCountPill').textContent = list.length + ' ' + t('contract_unit');

  document.getElementById('subcontTableBody').innerHTML = list.length ? list.map(function (s) {
    const stIdx = Math.max(0, SUBCONT_STAGES.indexOf(s.status_subcont));
    const statusControl = isAdmin
      ? '<select onchange="quickChangeSubcontStatus(\'' + escHtml(s.id_subcont) + '\', this.value)" class="subcont-stage-select border border-indigo-200 bg-indigo-50 text-indigo-800">' +
          SUBCONT_STAGES.map(function (st, idx) {
            const lbl = getLang() === 'zh' ? tSubcontStage(st) : ((idx + 1) + '. ' + st);
            return '<option value="' + st + '" ' + (s.status_subcont === st ? 'selected' : '') + '>' + escHtml(lbl) + '</option>';
          }).join('') +
        '</select>'
      : '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 whitespace-nowrap">' +
          '<span class="w-4 h-4 rounded-full text-[10px] font-extrabold text-white inline-flex items-center justify-center shrink-0" style="background:' + stageDotColors[stIdx] + '">' + (stIdx + 1) + '</span>' +
          escHtml(getLang() === 'zh' ? tSubcontStage(s.status_subcont) : s.status_subcont) +
        '</span>';

    const premiVal = Number(s.nilai_premi || 0);
    return '<tr>' +
      '<td><div class="font-bold text-slate-900 tabular-nums">' + escHtml(s.id_subcont) + '</div><div class="text-xs font-semibold text-slate-700">' + escHtml(s.kontrak_kerja) + '</div><div class="text-[11px] text-slate-500">PO: ' + escHtml(s.po || '-') + ' • ' + fmtDateId(s.tgl_kontrak) + '</div></td>' +
      '<td><div class="font-semibold text-slate-900">' + escHtml(s.penerima_subcont) + '</div><div class="text-xs text-slate-500 max-w-[200px]">' + escHtml(s.jenis_pekerjaan || '-') + '</div></td>' +
      '<td class="tabular-nums whitespace-nowrap">' +
        '<div class="text-[10px] font-semibold text-slate-400 uppercase">' + escHtml(t('kpi_jaminan')) + '</div>' +
        '<div class="font-bold text-slate-900">' + fmtRp(s.nilai_jaminan) + '</div>' +
        '<div class="text-[10px] font-semibold text-emerald-600 uppercase mt-1">' + escHtml(t('kpi_premi')) + '</div>' +
        '<div class="text-xs font-bold ' + (premiVal > 0 ? 'text-emerald-700' : 'text-slate-400 italic') + '">' + (premiVal > 0 ? fmtRp(premiVal) : t('not_set')) + '</div>' +
      '</td>' +
      '<td class="tabular-nums text-xs"><div class="font-semibold text-slate-800">' + escHtml(s.no_skep_bc || '-') + '</div><div class="text-[11px] text-slate-500">JT: ' + fmtDateId(s.jatuh_tempo_skep) + '</div><div class="mt-1">' + skepCountdownBadge(s) + '</div></td>' +
      '<td class="tabular-nums text-[11px] text-slate-600"><div>CB: ' + escHtml(s.no_custombond || '-') + '</div><div>BPJ: <strong>' + escHtml(s.no_bpj || '-') + '</strong></div><div>JT BPJ: ' + fmtDateId(s.jatuh_tempo_bpj) + '</div></td>' +
      '<td class="min-w-[215px]">' + statusControl + renderSubcontStageProgress(s.status_subcont) + '</td>' +
      '<td class="tabular-nums text-[11px] text-slate-600"><div>Tarik: ' + fmtDateId(s.tgl_penarikan) + '</div><div>Ambil: ' + fmtDateId(s.tgl_ambil_jaminan) + '</div></td>' +
      '<td class="text-right whitespace-nowrap">' +
        (isAdmin
          ? '<div class="inline-flex gap-1"><button onclick="openSubcontDrawer(\'' + escHtml(s.id_subcont) + '\')" title="' + escHtml(t('btn_edit')) + '" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><i data-lucide="pencil" class="w-4 h-4"></i></button><button onclick="confirmDelete(\'deleteSubcont\', \'' + escHtml(s.id_subcont) + '\')" title="' + escHtml(t('btn_delete')) + '" class="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><i data-lucide="trash-2" class="w-4 h-4"></i></button></div>'
          : (isFinOnly
            ? '<button onclick="openSubcontDrawer(\'' + escHtml(s.id_subcont) + '\')" class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold">' + escHtml(t('btn_input_premi')) + '</button>'
            : '<span class="text-[11px] text-slate-400">' + escHtml(t('read_only')) + '</span>')) +
      '</td>' +
    '</tr>';
  }).join('') : '<tr><td colspan="8" class="text-center py-10 text-slate-400">' + escHtml(t('sub_empty')) + '</td></tr>';

  document.getElementById('subcontMobileList').innerHTML = list.length ? list.map(function (s) {
    const stIdx = Math.max(0, SUBCONT_STAGES.indexOf(s.status_subcont));
    const premiVal = Number(s.nilai_premi || 0);
    return '<div class="cw-card p-4 space-y-2.5">' +
      '<div class="flex items-center justify-between"><span class="text-xs font-bold text-slate-500">' + escHtml(s.id_subcont) + ' • ' + escHtml(s.kontrak_kerja) + '</span>' + skepCountdownBadge(s) + '</div>' +
      '<div><div class="font-bold text-slate-900 text-sm">' + escHtml(s.penerima_subcont) + '</div><div class="text-xs text-slate-500">' + escHtml(s.jenis_pekerjaan || '-') + '</div></div>' +
      '<div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">' +
        '<div><div class="text-[11px] text-slate-400">' + escHtml(t('kpi_jaminan')) + '</div><div class="font-bold text-slate-900 tabular-nums">' + fmtRp(s.nilai_jaminan) + '</div></div>' +
        '<div><div class="text-[11px] text-slate-400">' + escHtml(t('kpi_premi')) + '</div><div class="font-bold ' + (premiVal > 0 ? 'text-emerald-700' : 'text-slate-400 italic') + ' tabular-nums">' + (premiVal > 0 ? fmtRp(premiVal) : t('not_set')) + '</div></div>' +
        '<div class="col-span-2"><div class="text-[11px] text-slate-400">JT SKEP BC</div><div class="font-semibold text-slate-800">' + fmtDateId(s.jatuh_tempo_skep) + '</div></div>' +
      '</div>' +
      '<div class="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<span class="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800"><span class="w-5 h-5 rounded-full text-[10px] font-extrabold text-white inline-flex items-center justify-center" style="background:' + stageDotColors[stIdx] + '">' + (stIdx + 1) + '</span>' + escHtml(getLang() === 'zh' ? tSubcontStage(s.status_subcont) : s.status_subcont) + '</span>' +
        '</div>' +
        renderSubcontStageProgress(s.status_subcont) +
      '</div>' +
      '<div class="flex justify-end gap-2 pt-1">' +
        (isAdmin ? '<button onclick="openSubcontDrawer(\'' + escHtml(s.id_subcont) + '\')" class="w-full h-10 rounded-[10px] bg-[#6366F1] text-white text-xs font-semibold">' + escHtml(t('btn_edit')) + '</button>' : '') +
        (isFinOnly ? '<button onclick="openSubcontDrawer(\'' + escHtml(s.id_subcont) + '\')" class="w-full h-10 rounded-[10px] bg-[#10B981] text-white text-xs font-semibold">' + escHtml(t('btn_input_premi')) + '</button>' : '') +
      '</div>' +
    '</div>';
  }).join('') : '<div class="cw-card p-8 text-center text-xs text-slate-400">' + escHtml(t('sub_empty')) + '</div>';

  lucide.createIcons();
}

async function quickChangeSubcontStatus(id, status) {
  const res = await ApiClient.call('quickStatusSubcont', { id_subcont: id, status_subcont: status });
  if (!res.success) return showToast(res.message, 'error');
  showToast('Status ' + id + ' -> ' + status, 'success');
  await refreshAllData(false);
}

function openSubcontDrawer(id) {
  const finOnly = isFinanceOnlyRole();
  const canEditPremi = hasFinanceAccess(); // Finance & Owner
  if (finOnly && !id) {
    showToast('Hanya Admin / Owner yang dapat menambah kontrak Subcont baru.', 'warning');
    return;
  }
  const r = (id ? APP_STATE.subconts.find(function (x) { return x.id_subcont === id; }) : null) || {};
  const lockOpAttr = finOnly ? ' disabled' : '';
  const lockOpCls = finOnly ? ' bg-slate-100 text-slate-500 cursor-not-allowed' : '';
  const lockPremiAttr = canEditPremi ? '' : ' disabled';
  const lockPremiCls = canEditPremi ? ' border-2 border-emerald-400 bg-white' : ' bg-slate-100 text-slate-500 cursor-not-allowed';

  const body =
    '<form id="subcontForm" class="space-y-4">' +
      '<input type="hidden" name="id_subcont" value="' + escHtml(r.id_subcont || '') + '" />' +
      datalistHtml('dlPenerimaSub', 'Penerima Subcont') +

      (finOnly
        ? '<div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-start gap-2"><i data-lucide="lock" class="w-4 h-4 shrink-0 mt-0.5 text-emerald-600"></i><span>' + escHtml(t('finance_subcont_banner')) + '</span></div>'
        : '') +

      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Kontrak Kerja *</label><input name="kontrak_kerja" required value="' + escHtml(r.kontrak_kerja || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Tanggal Kontrak</label><input name="tgl_kontrak" type="date" value="' + escHtml(r.tgl_kontrak || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Nomor PO</label><input name="po" value="' + escHtml(r.po || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Penerima Subcont *</label><input name="penerima_subcont" list="dlPenerimaSub" required value="' + escHtml(r.penerima_subcont || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div class="sm:col-span-2"><label class="block text-xs font-semibold text-slate-700 mb-1">Jenis Pekerjaan</label><input name="jenis_pekerjaan" value="' + escHtml(r.jenis_pekerjaan || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +

        // Nilai Jaminan & Nilai Premi BERDAMPINGAN
        '<div>' +
          '<label class="block text-xs font-semibold text-slate-700 mb-1">' + escHtml(t('nilai_jaminan_label')) + '</label>' +
          '<input name="nilai_jaminan" type="number" value="' + escHtml(r.nilai_jaminan || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" />' +
        '</div>' +
        '<div class="' + (finOnly ? 'finance-highlight-box' : '') + '">' +
          '<label class="block text-xs font-bold text-emerald-700 mb-1">' + escHtml(t('nilai_premi_label')) + ' <span class="text-[10px] font-semibold text-slate-500">' + escHtml(canEditPremi ? t('nilai_premi_hint_fin') : t('nilai_premi_hint_admin')) + '</span></label>' +
          '<input name="nilai_premi" type="number" value="' + escHtml(r.nilai_premi || '') + '" placeholder="' + escHtml(canEditPremi ? 'Masukkan nominal premi...' : 'Diinput oleh Finance') + '"' + lockPremiAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockPremiCls + '" />' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">No SKEP BC</label><input name="no_skep_bc" value="' + escHtml(r.no_skep_bc || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Tanggal SKEP BC</label><input name="tgl_skep_bc" type="date" value="' + escHtml(r.tgl_skep_bc || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-bold text-amber-700 mb-1">Jatuh Tempo SKEP *</label><input name="jatuh_tempo_skep" type="date" value="' + escHtml(r.jatuh_tempo_skep || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border-2 border-amber-300 bg-amber-50/40 text-sm px-3' + lockOpCls + '" /></div>' +
      '</div>' +
      '<div class="p-2.5 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-medium">🔔 Notifikasi WhatsApp otomatis akan dikirim ke Owner, Manajer &amp; Admin minimal <strong>H-14</strong> sebelum Jatuh Tempo SKEP BC.</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">No Custombond</label><input name="no_custombond" value="' + escHtml(r.no_custombond || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">No BPJ</label><input name="no_bpj" value="' + escHtml(r.no_bpj || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Jatuh Tempo BPJ</label><input name="jatuh_tempo_bpj" type="date" value="' + escHtml(r.jatuh_tempo_bpj || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
      '</div>' +

      '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Status (7 Tahap)</label><select name="status_subcont"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '">' +
          SUBCONT_STAGES.map(function (st, idx) {
            const lbl = getLang() === 'zh' ? tSubcontStage(st) : ((idx + 1) + '. ' + st);
            return '<option value="' + st + '" ' + ((r.status_subcont || 'Proses KK') === st ? 'selected' : '') + '>' + escHtml(lbl) + '</option>';
          }).join('') +
        '</select></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Tanggal Penarikan</label><input name="tgl_penarikan" type="date" value="' + escHtml(r.tgl_penarikan || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
        '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Tanggal Ambil Jaminan</label><input name="tgl_ambil_jaminan" type="date" value="' + escHtml(r.tgl_ambil_jaminan || '') + '"' + lockOpAttr + ' class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3' + lockOpCls + '" /></div>' +
      '</div>' +
    '</form>';

  openDrawer(t('form_subcont_kicker'), id ? (t('form_subcont_edit') + ' ' + id) : t('form_subcont_add'), body,
    '<button type="button" onclick="closeDrawer()" class="h-10 px-4 rounded-[10px] border border-slate-200 bg-white text-xs font-semibold">' + escHtml(t('btn_cancel')) + '</button>' +
    '<button type="button" onclick="submitSubcontForm()" class="h-10 px-5 rounded-[10px] ' + (finOnly ? 'bg-[#10B981] hover:bg-[#059669]' : 'bg-[#6366F1] hover:bg-[#4F46E5]') + ' text-white text-xs font-semibold">' + escHtml(finOnly ? t('form_premi_save') : t('form_subcont_save')) + '</button>'
  );
}

async function submitSubcontForm() {
  const form = document.getElementById('subcontForm');
  if (isFinanceOnlyRole()) {
    const fd = new FormData(form);
    const payload = {
      id_subcont: fd.get('id_subcont'),
      nilai_premi: fd.get('nilai_premi') || 0
    };
    closeDrawer();
    const res = await ApiClient.call('saveSubcont', payload);
    if (!res.success) return showToast(res.message, 'error');
    showToast(res.message, 'success');
    await refreshAllData(false);
    return;
  }

  if (!form.reportValidity()) return;
  const payload = Object.fromEntries(new FormData(form).entries());
  closeDrawer();
  const res = await ApiClient.call('saveSubcont', payload);
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

// ============================================================================
// 9. VIEW 7: SETTINGS, WHATSAPP CENTER, MASTER DATA, USERS & MIGRASI DB
// ============================================================================
function setSettingsTab(tab) {
  APP_STATE.filters.settingsTab = tab;
  document.querySelectorAll('.set-tab-btn').forEach(function (b) {
    const active = b.getAttribute('data-stab') === tab;
    b.className = 'set-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ' +
      (active ? 'bg-[#0EA5E9] text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50');
  });
  renderSettingsView();
}

function renderSettingsView() {
  const tab = APP_STATE.filters.settingsTab;
  const el = document.getElementById('settingsTabContent');
  if (!el) return;

  if (tab === 'wa') {
    const sec = (APP_STATE.adminMeta && APP_STATE.adminMeta.secrets) || {};
    const ft = sec.FONNTE_TOKEN || { ada: false, masked: '' };
    const users = (APP_STATE.adminMeta && APP_STATE.adminMeta.users) || [];

    el.innerHTML =
      '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">' +
        // Card Fonnte Script Properties
        '<div class="cw-card p-5 space-y-4">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div><h3 class="text-base font-bold text-slate-900">Fonnte API Gateway (Script Properties)</h3><p class="text-xs text-slate-500">Token disimpan aman di Script Properties server, tidak pernah tampil mentah di frontend.</p></div>' +
            '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + (ft.ada ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800') + '">' + (ft.ada ? 'Terhubung' : 'Belum Diisi') + '</span>' +
          '</div>' +
          '<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">' +
            '<div><div class="text-[10px] font-bold uppercase text-slate-400">API Token Tersimpan</div><div class="font-mono font-bold text-slate-800 mt-0.5">' + (ft.ada ? escHtml(ft.masked) : 'Belum ada token') + '</div></div>' +
            '<span class="text-[11px] font-semibold text-emerald-600">Terenkripsi Server</span>' +
          '</div>' +
          '<div class="flex gap-2">' +
            '<input id="inpFonnteToken" type="password" placeholder="Tempel Token Fonnte baru (kosongkan jika tidak ubah)" class="flex-1 h-10 rounded-[10px] border border-slate-200 text-xs px-3" />' +
            '<button onclick="saveFonnteToken()" class="h-10 px-4 rounded-[10px] bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">Simpan Token</button>' +
          '</div>' +
          '<div class="pt-2 border-t border-slate-100 flex flex-wrap gap-2 items-center">' +
            '<input id="inpTestWa" type="text" placeholder="No WA Tes (628xxx)" class="flex-1 min-w-[160px] h-9 rounded-lg border border-slate-200 text-xs px-3" />' +
            '<button onclick="runTestWa()" class="h-9 px-3.5 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Tes Kirim WA</button>' +
            '<button onclick="runDailyAlertsManual()" class="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold">Cek Alert Sekarang</button>' +
          '</div>' +
        '</div>' +

        // Card Trigger & Threshold
        '<div class="cw-card p-5 space-y-4">' +
          '<div><h3 class="text-base font-bold text-slate-900">Jadwal Trigger Harian (08:00 WIB) &amp; Ambang</h3><p class="text-xs text-slate-500">Sistem otomatis memindai Jatuh Tempo SKEP BC &amp; Tagihan EMKL Lewat Due Date setiap pagi.</p></div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
            '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Ambang SKEP BC (H-N)</label><input id="setSkepDays" type="number" value="' + escHtml(APP_STATE.settings.SKEP_ALERT_DAYS || '14') + '" class="w-full h-10 rounded-[10px] border border-slate-200 text-sm px-3" /></div>' +
            '<div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800"><div class="font-bold">Acuan Alert EMKL: Due Date Finance</div><div class="mt-0.5">Aturan &gt; 30 hari tidak berlaku. Alert WA aktif otomatis jika melewati Due Date Pembayaran yang ditetapkan Finance.</div></div>' +
          '</div>' +
          '<div class="flex flex-wrap gap-4 text-xs">' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input id="setTriggerAktif" type="checkbox" ' + (String(APP_STATE.settings.WA_TRIGGER_AKTIF) !== 'false' ? 'checked' : '') + ' /> Trigger Harian 08:00 WIB Aktif</label>' +
            '<label class="flex items-center gap-2 font-semibold text-slate-700"><input id="setEmailBackup" type="checkbox" ' + (String(APP_STATE.settings.BACKUP_EMAIL_AKTIF) !== 'false' ? 'checked' : '') + ' /> Cadangan Email Gmail bila WA gagal</label>' +
          '</div>' +
          '<button onclick="saveAlertThresholds()" class="h-10 px-4 rounded-[10px] bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Simpan Pengaturan Alert</button>' +
        '</div>' +
      '</div>' +

      // Matriks Penerima Notifikasi
      '<div class="cw-card p-5 mt-4 space-y-3">' +
        '<div class="flex items-center justify-between"><h3 class="text-base font-bold text-slate-900">Matriks Penerima Notifikasi WhatsApp</h3><button onclick="saveWaRecipientMatrix()" class="h-9 px-4 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Simpan Matriks</button></div>' +
        '<div class="overflow-x-auto"><table class="exim-table"><thead><tr><th>Peran &amp; Nama</th><th>Nomor WhatsApp (628xxx)</th><th>Email Cadangan</th><th>Alert SKEP H-14</th><th>Alert EMKL (Due Date)</th></tr></thead><tbody>' +
          users.map(function (u) {
            return '<tr class="wa-matrix-row" data-username="' + escHtml(u.username) + '">' +
              '<td><div class="font-bold text-slate-900">' + escHtml(u.nama) + '</div><div class="text-[11px] text-sky-700 font-semibold">' + escHtml(u.role) + '</div></td>' +
              '<td><input class="wm-wa h-9 rounded-lg border border-slate-200 text-xs px-2.5 w-40 tabular-nums" value="' + escHtml(u.whatsapp || '') + '" placeholder="62812xxxx" /></td>' +
              '<td><input class="wm-email h-9 rounded-lg border border-slate-200 text-xs px-2.5 w-48" value="' + escHtml(u.email || '') + '" placeholder="nama@perusahaan.co.id" /></td>' +
              '<td><input class="wm-skep rounded text-sky-600" type="checkbox" ' + (u.alert_skep ? 'checked' : '') + ' /></td>' +
              '<td><input class="wm-emkl rounded text-sky-600" type="checkbox" ' + (u.alert_emkl ? 'checked' : '') + ' /></td>' +
            '</tr>';
          }).join('') +
        '</tbody></table></div>' +
      '</div>' +

      // Log Notifikasi
      '<div class="cw-card p-5 mt-4 space-y-3">' +
        '<h3 class="text-sm font-bold text-slate-900">Riwayat Log Notifikasi (LOG_NOTIFIKASI)</h3>' +
        '<div class="overflow-x-auto"><table class="exim-table"><thead><tr><th>Waktu</th><th>Jenis</th><th>Referensi</th><th>Tujuan WA</th><th>Status</th><th>Ringkasan</th></tr></thead><tbody>' +
          (APP_STATE.notifLogs.length ? APP_STATE.notifLogs.map(function (l) {
            return '<tr><td class="text-xs tabular-nums">' + escHtml(l.timestamp) + '</td><td><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800">' + escHtml(l.jenis) + '</span></td><td class="text-xs font-mono">' + escHtml(l.id_referensi) + '</td><td class="text-xs tabular-nums">' + escHtml(l.target) + '</td><td><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ' + (l.status === 'SENT' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700') + '">' + escHtml(l.status) + '</span></td><td class="text-xs text-slate-600">' + escHtml(l.ringkasan) + '</td></tr>';
          }).join('') : '<tr><td colspan="6" class="text-center py-6 text-slate-400">Belum ada riwayat notifikasi.</td></tr>') +
        '</tbody></table></div>' +
      '</div>';
    lucide.createIcons();
    return;
  }

  if (tab === 'master') {
    const cats = ['Supplier', 'Customer', 'Brand', 'EMKL', 'Forwarding', 'Port', 'Penerima Subcont', 'Satuan'];
    const curCat = APP_STATE.filters.masterCategory;
    const items = APP_STATE.masters.filter(function (m) { return m.kategori === curCat; });

    el.innerHTML =
      '<div class="cw-card p-5 space-y-4">' +
        '<div class="flex flex-wrap gap-1.5">' +
          cats.map(function (c) {
            return '<button onclick="APP_STATE.filters.masterCategory=\'' + c + '\';renderSettingsView()" class="px-3 py-1.5 rounded-full text-xs font-semibold ' + (c === curCat ? 'bg-[#0EA5E9] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200') + '">' + c + '</button>';
          }).join('') +
        '</div>' +
        '<div class="flex gap-2 max-w-md">' +
          '<input id="inpMasterVal" type="text" placeholder="Tambah ' + curCat + ' baru..." class="flex-1 h-10 rounded-[10px] border border-slate-200 text-sm px-3" />' +
          '<button onclick="addMasterItem()" class="h-10 px-4 rounded-[10px] bg-[#0EA5E9] text-white text-xs font-semibold">+ Tambah</button>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          (items.length ? items.map(function (m) {
            return '<span class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800">' + escHtml(m.nilai) +
              '<button onclick="delMasterItem(\'' + escHtml(m.id) + '\')" class="text-slate-400 hover:text-red-600">&times;</button></span>';
          }).join('') : '<div class="text-xs text-slate-400">Belum ada item untuk kategori ini.</div>') +
        '</div>' +
      '</div>';
    return;
  }

  if (tab === 'users') {
    const users = (APP_STATE.adminMeta && APP_STATE.adminMeta.users) || [];
    el.innerHTML =
      '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">' +
        '<div class="cw-card p-5 space-y-3">' +
          '<h3 class="text-base font-bold text-slate-900">Tambah / Reset Akun Pengguna</h3>' +
          '<form id="userForm" class="space-y-3">' +
            '<div class="grid grid-cols-2 gap-2.5">' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Username *</label><input name="username" required class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" placeholder="mis. finance2" /></div>' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Role *</label><select name="role" class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3">' + (isOwnerRole() ? '<option value="Owner">Owner (Super User)</option>' : '') + '<option value="Admin">Admin</option><option value="Finance">Finance</option><option value="Manajer">Manajer</option></select></div>' +
            '</div>' +
            '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label><input name="nama" required class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" /></div>' +
            '<div class="grid grid-cols-2 gap-2.5">' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">WhatsApp (628xxx)</label><input name="whatsapp" class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" /></div>' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Password Baru (min 4)</label><input name="password" type="password" class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" placeholder="Isi untuk set/reset" /></div>' +
            '</div>' +
            '<button type="button" onclick="submitUserForm()" class="h-10 px-4 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Simpan Pengguna</button>' +
          '</form>' +
        '</div>' +
        '<div class="cw-card p-5 space-y-3">' +
          '<h3 class="text-base font-bold text-slate-900">Daftar Akun Terdaftar</h3>' +
          '<div class="space-y-2">' +
            users.map(function (u) {
              const badgeCls = u.role === 'Owner' ? 'bg-purple-100 text-purple-700' : (u.role === 'Finance' ? 'bg-emerald-100 text-emerald-700' : (u.role === 'Manajer' ? 'bg-indigo-100 text-indigo-700' : 'bg-sky-100 text-sky-700'));
              return '<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">' +
                '<div><div class="text-sm font-bold text-slate-900">' + escHtml(u.nama) + ' <span class="text-xs font-normal text-slate-500">(@' + escHtml(u.username) + ')</span></div><div class="text-xs text-slate-500">WA: ' + escHtml(u.whatsapp || '-') + ' • Email: ' + escHtml(u.email || '-') + '</div></div>' +
                '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + badgeCls + '">' + escHtml(u.role === 'Owner' ? 'Owner (Super User)' : u.role) + '</span>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>';
    return;
  }

  if (tab === 'migrasi') {
    el.innerHTML =
      '<div class="cw-card p-5 space-y-4 max-w-2xl">' +
        '<div>' +
          '<h3 class="text-base font-bold text-slate-900">Migrasi &amp; Sinkronisasi Database Spreadsheet (Delta-Sync)</h3>' +
          '<p class="text-xs text-slate-500 mt-1">Pindahkan data dari Spreadsheet EXIM lama Anda secara aman tanpa pernah menyentuh atau mengubah file lama. Sistem mencocokkan berdasarkan nama kolom dan tidak menimpa status bayar Finance yang sudah tercatat.</p>' +
        '</div>' +
        '<div>' +
          '<label class="block text-xs font-semibold text-slate-700 mb-1">URL atau ID Google Spreadsheet Sumber (Lama)</label>' +
          '<input id="inpMigrasiSource" type="text" placeholder="https://docs.google.com/spreadsheets/d/1ABC.../edit" class="w-full h-11 rounded-[10px] border border-slate-200 text-sm px-3" />' +
        '</div>' +
        '<div class="flex flex-wrap gap-2.5">' +
          '<button onclick="runDatabaseMigration(true)" class="h-10 px-4 rounded-[10px] border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold">1. Pindai Dulu (Dry-Run)</button>' +
          '<button onclick="runDatabaseMigration(false)" class="h-10 px-5 rounded-[10px] bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">2. Eksekusi Migrasi / Delta-Sync</button>' +
        '</div>' +
        '<div id="migrasiReportBox"></div>' +
      '</div>';
  }
}

async function saveFonnteToken() {
  const tok = document.getElementById('inpFonnteToken').value.trim();
  if (!tok) return showToast('Masukkan Token Fonnte baru terlebih dahulu.', 'warning');
  const res = await ApiClient.call('simpanRahasia', { FONNTE_TOKEN: tok });
  if (!res.success) return showToast(res.message, 'error');
  document.getElementById('inpFonnteToken').value = '';
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function runTestWa() {
  const target = document.getElementById('inpTestWa').value.trim();
  if (!target) return showToast('Isi nomor WA tujuan tes (misal 62812xxxx).', 'warning');
  const res = await ApiClient.call('testKirimWa', { target: target });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function runDailyAlertsManual() {
  showToast('Memindai SKEP H-14 & Tagihan EMKL Lewat Due Date...', 'info');
  const res = await ApiClient.call('runDailyAlertsNow', {});
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function saveAlertThresholds() {
  const payload = {
    SKEP_ALERT_DAYS: document.getElementById('setSkepDays').value || '14',
    WA_TRIGGER_AKTIF: String(document.getElementById('setTriggerAktif').checked),
    BACKUP_EMAIL_AKTIF: String(document.getElementById('setEmailBackup').checked)
  };
  const res = await ApiClient.call('saveSettings', payload);
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function saveWaRecipientMatrix() {
  const recipients = [];
  document.querySelectorAll('.wa-matrix-row').forEach(function (tr) {
    recipients.push({
      username: tr.getAttribute('data-username'),
      whatsapp: tr.querySelector('.wm-wa').value.trim(),
      email: tr.querySelector('.wm-email').value.trim(),
      alert_skep: tr.querySelector('.wm-skep').checked,
      alert_emkl: tr.querySelector('.wm-emkl').checked
    });
  });
  const res = await ApiClient.call('saveRecipientMatrix', { recipients: recipients });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function addMasterItem() {
  const val = document.getElementById('inpMasterVal').value.trim();
  if (!val) return;
  const res = await ApiClient.call('saveMaster', { kategori: APP_STATE.filters.masterCategory, nilai: val });
  if (!res.success) return showToast(res.message, 'error');
  document.getElementById('inpMasterVal').value = '';
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function delMasterItem(id) {
  const res = await ApiClient.call('deleteMaster', { id: id });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function submitUserForm() {
  const form = document.getElementById('userForm');
  if (!form.reportValidity()) return;
  const payload = Object.fromEntries(new FormData(form).entries());
  const res = await ApiClient.call('saveUser', payload);
  if (!res.success) return showToast(res.message, 'error');
  form.reset();
  showToast(res.message, 'success');
  await refreshAllData(false);
}

async function runDatabaseMigration(dryRun) {
  const src = document.getElementById('inpMigrasiSource').value.trim();
  if (!src) return showToast('Masukkan URL atau ID Spreadsheet sumber terlebih dahulu.', 'warning');
  showToast(dryRun ? 'Memindai spreadsheet sumber (Dry-Run)...' : 'Menjalankan migrasi delta-sync...', 'info');
  const res = await ApiClient.call(dryRun ? 'migrasiScan' : 'migrasiRun', { sourceUrlOrId: src });
  if (!res.success) return showToast(res.message, 'error');
  const d = res.data || {};
  const sheets = d.sheets || {};
  const box = document.getElementById('migrasiReportBox');
  box.innerHTML =
    '<div class="p-4 rounded-xl ' + (dryRun ? 'bg-amber-50 border border-amber-200' : 'bg-emerald-50 border border-emerald-200') + ' space-y-2 text-xs">' +
      '<div class="font-bold text-slate-900">' + (dryRun ? 'Hasil Pemindaian Dry-Run' : 'Hasil Migrasi Selesai') + ' — ' + escHtml(d.sourceName || '') + '</div>' +
      Object.keys(sheets).map(function (k) {
        const s = sheets[k];
        if (s.skippedSheet) return '<div class="text-slate-500"><strong>' + k + '</strong>: ' + escHtml(s.message) + '</div>';
        return '<div><strong>' + k + '</strong>: Sumber ' + s.sourceCount + ' • Tambah <strong>' + s.inserted + '</strong> • Update <strong>' + s.updated + '</strong> • Lewati ' + s.skipped + '</div>';
      }).join('') +
    '</div>';
  showToast(res.message, 'success');
  if (!dryRun) await refreshAllData(false);
}

// ============================================================================
// 10. DRAWER, MODAL, DELETE CONFIRM & MOBILE MORE MENU
// ============================================================================
function openDrawer(kicker, title, bodyHtml, footerHtml) {
  document.getElementById('drawerKicker').textContent = kicker;
  document.getElementById('drawerTitle').textContent = title;
  document.getElementById('drawerBody').innerHTML = bodyHtml;
  document.getElementById('drawerFooter').innerHTML = footerHtml;
  const bd = document.getElementById('appDrawerBackdrop');
  bd.classList.remove('hidden');
  requestAnimationFrame(function () { bd.classList.add('drawer-open'); });
  lucide.createIcons();
}

function closeDrawer() {
  const bd = document.getElementById('appDrawerBackdrop');
  bd.classList.remove('drawer-open');
  setTimeout(function () { bd.classList.add('hidden'); }, 200);
}

function openModal(headerHtml, bodyHtml, footerHtml) {
  document.getElementById('modalHeader').innerHTML = headerHtml;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalFooter').innerHTML = footerHtml;
  const bd = document.getElementById('appModalBackdrop');
  bd.classList.remove('hidden');
  requestAnimationFrame(function () { bd.classList.add('modal-open'); });
  lucide.createIcons();
}

function closeModal() {
  const bd = document.getElementById('appModalBackdrop');
  bd.classList.remove('modal-open');
  setTimeout(function () { bd.classList.add('hidden'); }, 150);
}

function confirmDelete(action, id) {
  openModal(
    '<div class="text-sm font-bold text-red-600">Konfirmasi Hapus Data</div>',
    '<p class="text-xs text-slate-600">Apakah Anda yakin ingin menghapus data <strong>' + escHtml(id) + '</strong>? Tindakan ini tidak dapat dibatalkan.</p>',
    '<button type="button" onclick="closeModal()" class="h-9 px-4 rounded-lg border border-slate-200 text-xs font-semibold">Batal</button>' +
    '<button type="button" onclick="executeDelete(\'' + action + '\', \'' + escHtml(id) + '\')" class="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold">Ya, Hapus</button>'
  );
}

async function executeDelete(action, id) {
  closeModal();
  const res = await ApiClient.call(action, { id: id });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await refreshAllData(false);
}

function openAlertsModal() {
  const skeps = APP_STATE.subconts.filter(function (s) { return s.skep_alert; });
  const emkls = getCombinedEmklList().filter(function (e) { return e.emkl_overdue; });
  openModal(
    '<div class="text-sm font-bold text-slate-900">' + escHtml(t('modal_alerts_title')) + ' (' + (skeps.length + emkls.length) + ')</div>',
    '<div class="space-y-3 text-xs">' +
      '<div><div class="font-bold text-amber-700 mb-1.5">SKEP BC ≤ 14 ' + escHtml(t('alert_days')) + ' (' + skeps.length + ')</div>' +
        (skeps.length ? skeps.map(function (s) {
          return '<div onclick="closeModal();navigateTo(\'subcont\',{alertOnly:true})" class="p-2.5 mb-1.5 rounded-lg bg-amber-50 cursor-pointer flex justify-between"><span><strong>' + escHtml(s.kontrak_kerja) + '</strong> (' + escHtml(s.penerima_subcont) + ')</span>' + skepCountdownBadge(s) + '</div>';
        }).join('') : '<div class="text-slate-400">' + escHtml(t('alert_skep_safe')) + '</div>') +
      '</div>' +
      '<div><div class="font-bold text-red-700 mb-1.5">' + escHtml(t('alert_emkl_title')) + ' (' + emkls.length + ')</div>' +
        (emkls.length ? emkls.map(function (e) {
          return '<div onclick="closeModal();openFinanceDrawer(\'' + escHtml(e.modul) + '\',\'' + escHtml(e.id) + '\')" class="p-2.5 mb-1.5 rounded-lg bg-red-50 cursor-pointer flex justify-between gap-2"><span><strong>' + escHtml(e.emkl_name || '-') + '</strong> (' + escHtml(e.invoice_emkl || e.id) + ') • Due: ' + fmtDateId(e.due_date_emkl) + '</span><span class="font-bold text-red-700 shrink-0">' + escHtml(t('st_overdue_short')) + ' ' + e.emkl_overdue_days + escHtml(t('st_h_short')) + '</span></div>';
        }).join('') : '<div class="text-slate-400">' + escHtml(t('alert_emkl_safe')) + '</div>') +
      '</div>' +
    '</div>',
    '<button type="button" onclick="closeModal()" class="h-9 px-4 rounded-lg bg-[#0EA5E9] text-white text-xs font-semibold">' + escHtml(t('btn_close')) + '</button>'
  );
}

function openMobileMoreMenu() {
  const isAdmin = hasAdminAccess();
  openModal(
    '<div class="text-sm font-bold text-slate-900">' + escHtml(t('modal_more_title')) + '</div>',
    '<div class="space-y-2">' +
      '<button onclick="closeModal();navigateTo(\'finance\')" class="w-full p-3.5 rounded-xl bg-emerald-50 text-emerald-800 font-bold text-xs flex items-center justify-between"><span class="flex items-center gap-2"><i data-lucide="wallet" class="w-4 h-4"></i> ' + escHtml(t('title_finance')) + '</span><i data-lucide="chevron-right" class="w-4 h-4"></i></button>' +
      '<button onclick="closeModal();navigateTo(\'docengine\')" class="w-full p-3.5 rounded-xl bg-sky-50 text-sky-800 font-bold text-xs flex items-center justify-between"><span class="flex items-center gap-2"><i data-lucide="file-spreadsheet" class="w-4 h-4"></i> ' + escHtml(t('title_docengine')) + '</span><i data-lucide="chevron-right" class="w-4 h-4"></i></button>' +
      (isAdmin ? '<button onclick="closeModal();navigateTo(\'settings\')" class="w-full p-3.5 rounded-xl bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-between"><span class="flex items-center gap-2"><i data-lucide="settings" class="w-4 h-4"></i> ' + escHtml(t('title_settings')) + '</span><i data-lucide="chevron-right" class="w-4 h-4"></i></button>' : '') +
      '<button onclick="closeModal();handleLogout()" class="w-full p-3.5 rounded-xl bg-red-50 text-red-700 font-bold text-xs flex items-center justify-center gap-2"><i data-lucide="log-out" class="w-4 h-4"></i> ' + escHtml(t('logout_account')) + '</button>' +
    '</div>',
    '<button type="button" onclick="closeModal()" class="h-9 px-4 rounded-lg border border-slate-200 text-xs font-semibold">' + escHtml(t('btn_close')) + '</button>'
  );
}
