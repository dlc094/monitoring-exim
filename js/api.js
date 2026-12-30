/**
 * ============================================================================
 * API.JS — Client REST API GAS-PRO-API + GAS Scale Turbo + Local Preview Mode
 * ============================================================================
 * - Wajib Content-Type: text/plain;charset=utf-8 pada POST (Bebas CORS Preflight)
 * - SWR Cache (localStorage) agar antarmuka tampil instan 0 ms tanpa delay
 * - Deduplikasi request in-flight + _writeEpoch
 * - Polling adaptif berbasis visibilityState & aktivitas pengguna
 * - Fallback Preview/Demo Lokal otomatis bila GAS_URL kosong
 * ============================================================================
 */

const EXIM_STORAGE_TOKEN = 'exim_session_token_v2';
const EXIM_STORAGE_USER = 'exim_session_user_v2';
const EXIM_STORAGE_CACHE = 'exim_boot_swr_v3';
const EXIM_DEMO_DB_KEY = 'exim_demo_db_v3';

const ApiClient = (function () {
  const _inflight = {};
  let _writeEpoch = 0;

  function isDemoMode() {
    return typeof GAS_URL === 'undefined' || !String(GAS_URL || '').trim() || String(GAS_URL).indexOf('XXXX') > -1;
  }

  function getToken() {
    return localStorage.getItem(EXIM_STORAGE_TOKEN) || '';
  }

  function setSession(token, user) {
    localStorage.setItem(EXIM_STORAGE_TOKEN, token || '');
    localStorage.setItem(EXIM_STORAGE_USER, JSON.stringify(user || null));
  }

  function getStoredUser() {
    try { return JSON.parse(localStorage.getItem(EXIM_STORAGE_USER) || 'null'); } catch (e) { return null; }
  }

  function clearSession() {
    localStorage.removeItem(EXIM_STORAGE_TOKEN);
    localStorage.removeItem(EXIM_STORAGE_USER);
    localStorage.removeItem(EXIM_STORAGE_CACHE);
  }

  function getCachedBoot() {
    try { return JSON.parse(localStorage.getItem(EXIM_STORAGE_CACHE) || 'null'); } catch (e) { return null; }
  }

  function setCachedBoot(data) {
    try { localStorage.setItem(EXIM_STORAGE_CACHE, JSON.stringify(data)); } catch (e) {}
  }

  /**
   * Pemanggilan utama REST API (POST CORS-Safe text/plain + deduplikasi)
   */
  async function call(action, data) {
    const isRead = /^(boot|list|de_list|verifikasi)/i.test(action);
    if (!isRead) {
      _writeEpoch++;
      return execute(action, data);
    }
    const key = _writeEpoch + '|' + action + '|' + JSON.stringify(data || {});
    if (_inflight[key]) return _inflight[key];

    const p = execute(action, data);
    _inflight[key] = p;
    p.then(function () { delete _inflight[key]; }, function () { delete _inflight[key]; });
    return p;
  }

  async function execute(action, data) {
    if (isDemoMode()) {
      return DemoEngine.handle(action, data || {}, getStoredUser());
    }
    const payload = {
      action: action,
      token: getToken(),
      data: data || {}
    };
    const res = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // ATURAN WAJIB GAS-PRO-API
      body: JSON.stringify(payload)
    });
    const json = await res.json();

    // Tangani sesi berakhir
    if (!json.success && String(json.message || '').indexOf('AUTH_EXPIRED') === 0) {
      clearSession();
      if (typeof showLoginScreen === 'function') showLoginScreen();
    }

    // Drain antrean notifikasi di latar belakang (non-blocking)
    if (json.nq && json.nq > 0 && action !== 'drainNotif') {
      setTimeout(function () { execute('drainNotif', {}).catch(function () {}); }, 150);
    }

    return json;
  }

  return {
    isDemoMode: isDemoMode,
    getToken: getToken,
    setSession: setSession,
    getStoredUser: getStoredUser,
    clearSession: clearSession,
    getCachedBoot: getCachedBoot,
    setCachedBoot: setCachedBoot,
    call: call
  };
})();

// ============================================================================
// DEMO ENGINE LOKAL (Aktif otomatis hanya jika GAS_URL belum diisi)
// ============================================================================
const DemoEngine = (function () {
  function daysFromToday(offset) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  function diffDays(a, b) {
    if (!a || !b) return null;
    const da = new Date(a + 'T00:00:00');
    const db = new Date(b + 'T00:00:00');
    return Math.round((da - db) / 86400000);
  }

  function seed() {
    const today = daysFromToday(0);
    return {
      imports: [
        {
          id_import: 'IMP-2026-0014', supplier: 'Shenzhen Electronics Ltd.', invoice: 'INV-SE-2026-553',
          tgl_invoice: daysFromToday(-22), daftar_po: 'PO-2026-011 | PO-2026-012 | PO-2026-015',
          bl_awb: 'COSU6391820411', vessel: 'MAERSK SENANG V.204', no_kontainer: 'MSKU9021445',
          qty_kemasan: 420, satuan: 'Carton', atd_supplier: daysFromToday(-14), port_tujuan: 'Semarang',
          eta_port: daysFromToday(3), ata_port: '', ata_factory: '',
          china_cost: 142500000, indonesia_cost: 18450000, emkl_name: 'PT Samudera Jaya',
          invoice_emkl: 'EMKL/26/01-118', tgl_invoice_emkl: daysFromToday(-20), due_date_emkl: daysFromToday(-5),
          status_bayar_emkl: 'Belum Dibayar', tgl_bayar_emkl: '', remark_finance: 'Menunggu faktur pajak revisi',
          bc_no_aju: '000020-010293-20260114-000112', bc_no_daftar: '441092', bc_tgl_daftar: daysFromToday(-5),
          notes: 'Prioritas produksi lini 2', link_dokumen: '', updated_at: today + ' 09:15:00', updated_by: 'Admin EXIM'
        },
        {
          id_import: 'IMP-2026-0013', supplier: 'Shanghai Machinery Co.', invoice: 'INV-SH-2026-410',
          tgl_invoice: daysFromToday(-38), daftar_po: 'PO-2026-008 | PO-2026-009',
          bl_awb: 'WHLC029841002', vessel: 'WAN HAI 512', no_kontainer: 'WHLU5521093',
          qty_kemasan: 18, satuan: 'Pallet', atd_supplier: daysFromToday(-26), port_tujuan: 'Jakarta',
          eta_port: daysFromToday(-4), ata_port: daysFromToday(-3), ata_factory: '',
          china_cost: 228000000, indonesia_cost: 24100000, emkl_name: 'PT Pelindo Logistik',
          invoice_emkl: 'EMKL/26/01-012', tgl_invoice_emkl: daysFromToday(-14), due_date_emkl: daysFromToday(-2),
          status_bayar_emkl: 'Belum Dibayar', tgl_bayar_emkl: '', remark_finance: 'Antre jadwal transfer Jumat',
          bc_no_aju: '000020-010293-20260102-000088', bc_no_daftar: '439810', bc_tgl_daftar: daysFromToday(-6),
          notes: 'SPPB sudah terbit, siap trucking', link_dokumen: '', updated_at: today + ' 08:40:00', updated_by: 'Admin EXIM'
        },
        {
          id_import: 'IMP-2026-0012', supplier: 'Ningbo Polymer Tech', invoice: 'INV-NB-2026-298',
          tgl_invoice: daysFromToday(-48), daftar_po: 'PO-2026-004',
          bl_awb: 'OOLU219834011', vessel: 'OOCL SINGAPORE', no_kontainer: 'OOLU8873210',
          qty_kemasan: 850, satuan: 'Roll', atd_supplier: daysFromToday(-35), port_tujuan: 'Semarang',
          eta_port: daysFromToday(-15), ata_port: daysFromToday(-14), ata_factory: daysFromToday(-10),
          china_cost: 96400000, indonesia_cost: 12800000, emkl_name: 'PT Samudera Jaya',
          invoice_emkl: 'EMKL/26/01-005', tgl_invoice_emkl: daysFromToday(-18), due_date_emkl: daysFromToday(-4),
          status_bayar_emkl: 'Sudah Dibayar', tgl_bayar_emkl: daysFromToday(-6), remark_finance: 'Lunas via BCA #99210',
          bc_no_aju: '000020-010293-20251228-000041', bc_no_daftar: '431201', bc_tgl_daftar: daysFromToday(-16),
          notes: 'Diterima gudang bahan baku lengkap', link_dokumen: '', updated_at: today + ' 07:30:00', updated_by: 'Finance'
        },
        {
          id_import: 'IMP-2026-0011', supplier: 'Guangzhou Precision Parts', invoice: 'INV-GZ-2026-119',
          tgl_invoice: daysFromToday(-65), daftar_po: 'PO-2025-199 | PO-2025-201',
          bl_awb: 'EGLV142009182', vessel: 'EVER GIVEN II', no_kontainer: 'EGHU9012334',
          qty_kemasan: 310, satuan: 'Carton', atd_supplier: daysFromToday(-52), port_tujuan: 'Jakarta',
          eta_port: daysFromToday(-33), ata_port: daysFromToday(-32), ata_factory: daysFromToday(-29),
          china_cost: 185000000, indonesia_cost: 21500000, emkl_name: 'PT Bahari Express',
          invoice_emkl: 'EMKL/25/12-890', tgl_invoice_emkl: daysFromToday(-24),
          status_bayar_emkl: 'Sudah Dibayar', tgl_bayar_emkl: daysFromToday(-12), remark_finance: 'Lunas transfer Mandiri',
          bc_no_aju: '000020-010293-20251210-000019', bc_no_daftar: '428011', bc_tgl_daftar: daysFromToday(-35),
          notes: 'Selesai QC', link_dokumen: '', updated_at: daysFromToday(-12) + ' 14:20:00', updated_by: 'Finance'
        }
      ],
      exports: [
        {
          id_export: 'EXP-2026-0009', invoice: 'INV-EXP/2026/0412', customer: 'Uniqlo Japan Co., Ltd', brand: 'UNIQLO',
          daftar_po: 'PO-EXP-881 | PO-EXP-882', bl_awb: 'MSCUJP902144',
          daftar_kontainer: 'MSKU9021441 | TEMU4412098', vessel: 'ONE HARMONY',
          port_loading: 'Tanjung Emas (SRG)', port_destination: 'Tokyo (TYO)', forwarding: 'PT Nippon Express ID',
          delivery_date: daysFromToday(-1), etd_pol: daysFromToday(2), atd_pol: '', perkiraan_export: daysFromToday(2),
          eta_pod: daysFromToday(14), ata_pod: '', emkl_name: 'PT Nusantara Cargo',
          invoice_emkl: 'EMKL-EXP/26/094', tgl_invoice_emkl: daysFromToday(-16), due_date_emkl: daysFromToday(-3),
          status_bayar_emkl: 'Belum Dibayar', tgl_bayar_emkl: '', remark_finance: 'Menunggu verifikasi biaya THC',
          bc_no_aju: '000030-010293-20260118-000301', bc_no_daftar: '551029', bc_tgl_daftar: daysFromToday(-2),
          link_dokumen: '', updated_at: today + ' 10:05:00', updated_by: 'Admin EXIM'
        },
        {
          id_export: 'EXP-2026-0008', invoice: 'INV-EXP/2026/0409', customer: 'Zara Inditex Spain', brand: 'ZARA',
          daftar_po: 'PO-EXP-874 | PO-EXP-875 | PO-EXP-876', bl_awb: 'CMAUES771203',
          daftar_kontainer: 'CMAU7712031 | CMAU7712032 | HLXU3109420', vessel: 'CMA CGM MARCO POLO',
          port_loading: 'Tanjung Priok (JKT)', port_destination: 'Barcelona (BCN)', forwarding: 'DHL Global Forwarding',
          delivery_date: daysFromToday(-10), etd_pol: daysFromToday(-7), atd_pol: daysFromToday(-7), perkiraan_export: daysFromToday(-7),
          eta_pod: daysFromToday(18), ata_pod: '', emkl_name: 'PT Samudera Jaya',
          invoice_emkl: 'EMKL-EXP/26/088', tgl_invoice_emkl: daysFromToday(-5), due_date_emkl: daysFromToday(9),
          status_bayar_emkl: 'Belum Dibayar', tgl_bayar_emkl: '', remark_finance: 'Invoice baru diterima',
          bc_no_aju: '000030-010293-20260110-000284', bc_no_daftar: '549881', bc_tgl_daftar: daysFromToday(-9),
          link_dokumen: '', updated_at: today + ' 09:00:00', updated_by: 'Admin EXIM'
        },
        {
          id_export: 'EXP-2026-0007', invoice: 'INV-EXP/2026/0398', customer: 'Nike Global Trading', brand: 'NIKE',
          daftar_po: 'PO-EXP-860', bl_awb: 'HLXUUS310942',
          daftar_kontainer: 'HLXU3109428 | HLXU3109431', vessel: 'HAPAG EXPRESS',
          port_loading: 'Tanjung Emas (SRG)', port_destination: 'Los Angeles (LAX)', forwarding: 'Kuehne+Nagel',
          delivery_date: daysFromToday(-42), etd_pol: daysFromToday(-39), atd_pol: daysFromToday(-38), perkiraan_export: daysFromToday(-39),
          eta_pod: daysFromToday(-12), ata_pod: daysFromToday(-11), emkl_name: 'PT Pelindo Logistik',
          invoice_emkl: 'EMKL-EXP/25/812', tgl_invoice_emkl: daysFromToday(-28),
          status_bayar_emkl: 'Sudah Dibayar', tgl_bayar_emkl: daysFromToday(-10), remark_finance: 'Lunas BCA',
          bc_no_aju: '000030-010293-20251220-000210', bc_no_daftar: '541200', bc_tgl_daftar: daysFromToday(-40),
          link_dokumen: '', updated_at: daysFromToday(-10) + ' 11:00:00', updated_by: 'Finance'
        }
      ],
      subconts: [
        {
          id_subcont: 'SUB-2026-0001', kontrak_kerja: 'KK-2026/001/SUB', tgl_kontrak: daysFromToday(-45), po: 'PO-SUB-101',
          penerima_subcont: 'PT Karya Logam Mandiri', jenis_pekerjaan: 'CNC Machining & Surface Treatment',
          nilai_jaminan: 245000000, nilai_premi: 3675000, no_skep_bc: 'SKEP-104/WBC.09/2026', tgl_skep_bc: daysFromToday(-40),
          jatuh_tempo_skep: daysFromToday(2), no_custombond: 'CB-998120', no_bpj: 'BPJ-00891/2026',
          jatuh_tempo_bpj: daysFromToday(9), status_subcont: 'Running', tgl_penarikan: '', tgl_ambil_jaminan: '',
          link_dokumen: '', updated_at: today + ' 08:10:00', updated_by: 'Admin EXIM'
        },
        {
          id_subcont: 'SUB-2026-0002', kontrak_kerja: 'KK-2026/004/SUB', tgl_kontrak: daysFromToday(-38), po: 'PO-SUB-104',
          penerima_subcont: 'CV Presisi Jaya Abadi', jenis_pekerjaan: 'Perakitan Sub-Assembly Elektronik',
          nilai_jaminan: 180500000, nilai_premi: 2707500, no_skep_bc: 'SKEP-118/WBC.09/2026', tgl_skep_bc: daysFromToday(-33),
          jatuh_tempo_skep: daysFromToday(12), no_custombond: 'CB-998145', no_bpj: 'BPJ-00912/2026',
          jatuh_tempo_bpj: daysFromToday(19), status_subcont: 'Siap Tarik Jaminan', tgl_penarikan: '', tgl_ambil_jaminan: '',
          link_dokumen: '', updated_at: today + ' 08:05:00', updated_by: 'Admin EXIM'
        },
        {
          id_subcont: 'SUB-2026-0003', kontrak_kerja: 'KK-2026/007/SUB', tgl_kontrak: daysFromToday(-20), po: 'PO-SUB-112',
          penerima_subcont: 'PT Indo Plating Utama', jenis_pekerjaan: 'Electroplating & Coating Part',
          nilai_jaminan: 320000000, no_skep_bc: 'SKEP-129/WBC.09/2026', tgl_skep_bc: daysFromToday(-16),
          jatuh_tempo_skep: daysFromToday(38), no_custombond: 'CB-998188', no_bpj: 'BPJ-00945/2026',
          jatuh_tempo_bpj: daysFromToday(45), status_subcont: 'Running', tgl_penarikan: '', tgl_ambil_jaminan: '',
          link_dokumen: '', updated_at: daysFromToday(-2) + ' 13:00:00', updated_by: 'Admin EXIM'
        },
        {
          id_subcont: 'SUB-2026-0004', kontrak_kerja: 'KK-2026/009/SUB', tgl_kontrak: daysFromToday(-10), po: 'PO-SUB-119',
          penerima_subcont: 'PT Sinar Baja Teknik', jenis_pekerjaan: 'Welding & Fabrikasi Rangka',
          nilai_jaminan: 95000000, no_skep_bc: 'SKEP-135/WBC.09/2026', tgl_skep_bc: daysFromToday(-7),
          jatuh_tempo_skep: daysFromToday(52), no_custombond: '', no_bpj: 'BPJ-00960/2026',
          jatuh_tempo_bpj: daysFromToday(60), status_subcont: 'Penelitian BC', tgl_penarikan: '', tgl_ambil_jaminan: '',
          link_dokumen: '', updated_at: daysFromToday(-1) + ' 15:10:00', updated_by: 'Admin EXIM'
        },
        {
          id_subcont: 'SUB-2026-0005', kontrak_kerja: 'KK-2026/011/SUB', tgl_kontrak: daysFromToday(-50), po: 'PO-SUB-098',
          penerima_subcont: 'PT Molding Nusantara', jenis_pekerjaan: 'Plastic Injection & Finishing',
          nilai_jaminan: 142000000, no_skep_bc: 'SKEP-088/WBC.09/2026', tgl_skep_bc: daysFromToday(-46),
          jatuh_tempo_skep: daysFromToday(9), no_custombond: 'CB-997901', no_bpj: 'BPJ-00840/2026',
          jatuh_tempo_bpj: daysFromToday(16), status_subcont: 'Proses Tarik Jaminan', tgl_penarikan: daysFromToday(-2), tgl_ambil_jaminan: '',
          link_dokumen: '', updated_at: today + ' 07:50:00', updated_by: 'Admin EXIM'
        },
        {
          id_subcont: 'SUB-2026-0006', kontrak_kerja: 'KK-2025/094/SUB', tgl_kontrak: daysFromToday(-85), po: 'PO-SUB-082',
          penerima_subcont: 'PT Mitra Kemas Sejahtera', jenis_pekerjaan: 'Packaging & Labeling Ekspor',
          nilai_jaminan: 75000000, no_skep_bc: 'SKEP-072/WBC.09/2025', tgl_skep_bc: daysFromToday(-80),
          jatuh_tempo_skep: daysFromToday(-15), no_custombond: 'CB-997210', no_bpj: 'BPJ-00790/2025',
          jatuh_tempo_bpj: daysFromToday(-8), status_subcont: 'Selesai', tgl_penarikan: daysFromToday(-22), tgl_ambil_jaminan: daysFromToday(-18),
          link_dokumen: '', updated_at: daysFromToday(-18) + ' 16:00:00', updated_by: 'Admin EXIM'
        }
      ],
      masters: [
        { id: 'MST-1', kategori: 'Port', nilai: 'Semarang' },
        { id: 'MST-2', kategori: 'Port', nilai: 'Jakarta' },
        { id: 'MST-3', kategori: 'Satuan', nilai: 'Carton' },
        { id: 'MST-4', kategori: 'Satuan', nilai: 'Pallet' },
        { id: 'MST-5', kategori: 'Satuan', nilai: 'Roll' },
        { id: 'MST-6', kategori: 'Satuan', nilai: 'Kg' },
        { id: 'MST-7', kategori: 'EMKL', nilai: 'PT Samudera Jaya' },
        { id: 'MST-8', kategori: 'EMKL', nilai: 'PT Pelindo Logistik' },
        { id: 'MST-9', kategori: 'EMKL', nilai: 'PT Nusantara Cargo' },
        { id: 'MST-10', kategori: 'EMKL', nilai: 'PT Bahari Express' },
        { id: 'MST-11', kategori: 'Supplier', nilai: 'Shenzhen Electronics Ltd.' },
        { id: 'MST-12', kategori: 'Supplier', nilai: 'Shanghai Machinery Co.' },
        { id: 'MST-13', kategori: 'Customer', nilai: 'Uniqlo Japan Co., Ltd' },
        { id: 'MST-14', kategori: 'Customer', nilai: 'Zara Inditex Spain' },
        { id: 'MST-15', kategori: 'Penerima Subcont', nilai: 'PT Karya Logam Mandiri' }
      ],
      users: [
        { username: 'owner', nama: 'Owner Superuser', role: 'Owner', email: 'owner@perusahaan.co.id', whatsapp: '6281100000001', alert_skep: true, alert_emkl: true, aktif: true },
        { username: 'admin', nama: 'Budi Santoso', role: 'Admin', email: 'admin@perusahaan.co.id', whatsapp: '6281123456789', alert_skep: true, alert_emkl: true, aktif: true },
        { username: 'finance', nama: 'Siti Rahma', role: 'Finance', email: 'finance@perusahaan.co.id', whatsapp: '6281298765432', alert_skep: false, alert_emkl: true, aktif: true },
        { username: 'manajer', nama: 'Rina Kusuma', role: 'Manajer', email: 'manajer@perusahaan.co.id', whatsapp: '6281345678901', alert_skep: true, alert_emkl: true, aktif: true }
      ],
      settings: {
        NAMA_PERUSAHAAN: 'EXIM Monitor Operations',
        SKEP_ALERT_DAYS: '14',
        EMKL_OVERDUE_DAYS: '30',
        WA_TRIGGER_AKTIF: 'true',
        WA_TRIGGER_JAM: '08:00',
        BACKUP_EMAIL_AKTIF: 'true'
      },
      notifLogs: [
        { timestamp: today + ' 08:00:04', jenis: 'SKEP_H14', id_referensi: 'SUB-2026-0001,SUB-2026-0002', target: '6281345678901', status: 'SENT', ringkasan: '3 SKEP <= H-14 | Terkirim via Fonnte' },
        { timestamp: today + ' 08:00:06', jenis: 'EMKL_DUE_DATE', id_referensi: 'EMKL/26/01-118,EMKL-EXP/26/094', target: '6281298765432', status: 'SENT', ringkasan: '3 EMKL lewat Due Date | Terkirim via Fonnte' }
      ],
      secrets: {
        FONNTE_TOKEN: { ada: true, masked: 'fnt_••••••8a9f' },
        WA_GATEWAY_URL: { ada: true, masked: 'https://api.fonnte.com/send' }
      },
      de: {
        templates: [
          {
            id: 'TPL-DEMO-1', kode: 'RPT-IMP', nama: 'Berita Acara Kedatangan Import', modul: 'IMPORT', engine: 'docs',
            fileId: 'DEMO_FILE_ID', keluaran: 'PDF', versi: 1, aktif: true,
            bidang: [
              { kunci: 'SUPPLIER', label: 'Supplier', tipe: 'text' },
              { kunci: 'INVOICE', label: 'Invoice', tipe: 'text' },
              { kunci: 'BL_AWB', label: 'BL / AWB', tipe: 'text' },
              { kunci: 'PORT_TUJUAN', label: 'Port Tujuan', tipe: 'text' },
              { kunci: 'ATA_FACTORY', label: 'Tanggal Tiba Pabrik', tipe: 'date' }
            ],
            slotTtd: [1]
          }
        ],
        documents: [
          {
            id: 'DOC-DEMO-1', nomor: '001/EXIM-IMP/XII/2026', status: 'TERBIT', modul: 'IMPORT',
            kodeVerifikasi: 'EXIM8K2P9Q4W7M3N5R6T', hashPdf: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
            terbit: today + ' 09:00:00', oleh: 'Budi Santoso', berkas: { pdfUrl: '#', downloadXlsxUrl: '#' }
          }
        ],
        pejabat: [
          { id: 'PJB-1', nama: 'Rina Kusuma', jabatan: 'Manajer EXIM', nip: 'EXIM-001', email: 'manajer@perusahaan.co.id', aktif: true }
        ]
      }
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(EXIM_DEMO_DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const d = seed();
    saveDb(d);
    return d;
  }

  function saveDb(db) {
    try { localStorage.setItem(EXIM_DEMO_DB_KEY, JSON.stringify(db)); } catch (e) {}
  }

  function enrichDue(o, today) {
    o.status_bayar_emkl = o.status_bayar_emkl || 'Belum Dibayar';
    o.due_date_emkl = o.due_date_emkl || '';
    o.emkl_age_days = (o.invoice_emkl && o.tgl_invoice_emkl) ? diffDays(today, o.tgl_invoice_emkl) : null;
    if (o.status_bayar_emkl === 'Sudah Dibayar' || !o.due_date_emkl) {
      o.emkl_days_to_due = null;
      o.emkl_overdue_days = 0;
      o.emkl_overdue = false;
    } else {
      const ov = diffDays(today, o.due_date_emkl);
      o.emkl_days_to_due = ov !== null ? -ov : null;
      o.emkl_overdue = ov !== null && ov > 0;
      o.emkl_overdue_days = o.emkl_overdue ? ov : 0;
    }
    return o;
  }

  function enrichAll(db) {
    const today = daysFromToday(0);
    const skepDays = Number(db.settings.SKEP_ALERT_DAYS || 14);

    const imports = db.imports.map(function (r) {
      const o = Object.assign({}, r);
      o.status_kedatangan = o.ata_factory ? 'Tiba di Pabrik' : (o.ata_port ? 'Tiba di Port' : (o.atd_supplier ? 'On Vessel' : 'Persiapan'));
      o.po_list = String(o.daftar_po || '').split(/[|;,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      o.kontainer_list = String(o.no_kontainer || '').split(/[|;,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      o.china_cost = Number(o.china_cost || 0);
      o.indonesia_cost = Number(o.indonesia_cost || 0);
      o.total_cost = o.china_cost + o.indonesia_cost;
      return enrichDue(o, today);
    });

    const exportsList = db.exports.map(function (r) {
      const o = Object.assign({}, r);
      o.status_export = o.ata_pod ? 'Tiba di POD' : (o.atd_pol ? 'Sudah Export' : 'Belum Export');
      o.po_list = String(o.daftar_po || '').split(/[|;,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      o.kontainer_list = String(o.daftar_kontainer || '').split(/[|;,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      return enrichDue(o, today);
    });

    const subconts = db.subconts.map(function (r) {
      const o = Object.assign({}, r);
      o.nilai_jaminan = Number(o.nilai_jaminan || 0);
      o.nilai_premi = Number(o.nilai_premi || 0);
      o.skep_days_left = o.jatuh_tempo_skep ? diffDays(o.jatuh_tempo_skep, today) : null;
      o.bpj_days_left = o.jatuh_tempo_bpj ? diffDays(o.jatuh_tempo_bpj, today) : null;
      o.skep_alert = o.status_subcont !== 'Selesai' && o.skep_days_left !== null && o.skep_days_left <= skepDays;
      return o;
    });

    return { imports: imports, exports: exportsList, subconts: subconts };
  }

  function handle(action, data, currentUser) {
    const db = loadDb();
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

    if (action === 'login') {
      const uname = String(data.username || '').toLowerCase().trim();
      const found = db.users.find(function (u) {
        return u.username === uname || u.role.toLowerCase() === uname || u.email === uname;
      }) || db.users[0];
      return { success: true, data: { token: 'DEMO_TOKEN_' + found.role, user: found }, message: 'Mode Preview Lokal aktif sebagai ' + found.role };
    }

    if (action === 'boot') {
      const enr = enrichAll(db);
      return {
        success: true,
        data: {
          user: currentUser || db.users[0],
          imports: enr.imports,
          exports: enr.exports,
          subconts: enr.subconts,
          masters: db.masters,
          settings: db.settings,
          notifLogs: db.notifLogs,
          adminMeta: { users: db.users, secrets: db.secrets, triggerActive: db.settings.WA_TRIGGER_AKTIF === 'true' }
        }
      };
    }

    if (action === 'saveImport') {
      const isFin = currentUser && currentUser.role === 'Finance';
      const isEdit = !!data.id_import;
      if (isFin) {
        if (!isEdit) return { success: false, message: 'FORBIDDEN: Finance hanya dapat mengisi Invoice EMKL, Tanggal Invoice EMKL & Due Date pada data yang sudah ada.' };
        const idx = db.imports.findIndex(function (x) { return x.id_import === data.id_import; });
        if (idx > -1) {
          db.imports[idx].invoice_emkl = data.invoice_emkl || '';
          db.imports[idx].tgl_invoice_emkl = data.tgl_invoice_emkl || '';
          db.imports[idx].due_date_emkl = data.due_date_emkl || '';
          db.imports[idx].updated_at = now;
          db.imports[idx].updated_by = (currentUser.nama || 'Finance') + ' (Finance)';
          saveDb(db);
        }
        return { success: true, message: 'Invoice EMKL & Due Date Import berhasil disimpan (Mode Preview).' };
      }
      const id = isEdit ? data.id_import : ('IMP-2026-' + String(db.imports.length + 15).padStart(4, '0'));
      const rec = Object.assign({ status_bayar_emkl: 'Belum Dibayar', tgl_bayar_emkl: '', remark_finance: '', due_date_emkl: '' }, data, {
        id_import: id,
        daftar_po: Array.isArray(data.po_list) ? data.po_list.join(' | ') : (data.daftar_po || ''),
        updated_at: now, updated_by: (currentUser && currentUser.nama) || 'Admin'
      });
      if (isEdit) {
        const idx = db.imports.findIndex(function (x) { return x.id_import === id; });
        if (idx > -1) db.imports[idx] = Object.assign({}, db.imports[idx], rec);
      } else {
        db.imports.unshift(rec);
      }
      saveDb(db);
      return { success: true, data: rec, message: isEdit ? 'Data Import diperbarui (Mode Preview).' : 'Data Import ditambahkan (Mode Preview).' };
    }

    if (action === 'quickUpdateImport') {
      const idx = db.imports.findIndex(function (x) { return x.id_import === data.id_import; });
      if (idx > -1) {
        db.imports[idx].ata_port = data.ata_port || '';
        db.imports[idx].ata_factory = data.ata_factory || '';
        if (data.notes !== undefined) db.imports[idx].notes = data.notes;
        db.imports[idx].updated_at = now;
        saveDb(db);
      }
      return { success: true, message: 'Kedatangan kapal berhasil diperbarui.' };
    }

    if (action === 'deleteImport') {
      db.imports = db.imports.filter(function (x) { return x.id_import !== data.id; });
      saveDb(db);
      return { success: true, message: 'Data Import dihapus.' };
    }

    if (action === 'saveExport') {
      const isFin = currentUser && currentUser.role === 'Finance';
      const isEdit = !!data.id_export;
      if (isFin) {
        if (!isEdit) return { success: false, message: 'FORBIDDEN: Finance hanya dapat mengisi Invoice EMKL, Tanggal Invoice EMKL & Due Date pada data yang sudah ada.' };
        const idx = db.exports.findIndex(function (x) { return x.id_export === data.id_export; });
        if (idx > -1) {
          db.exports[idx].invoice_emkl = data.invoice_emkl || '';
          db.exports[idx].tgl_invoice_emkl = data.tgl_invoice_emkl || '';
          db.exports[idx].due_date_emkl = data.due_date_emkl || '';
          db.exports[idx].updated_at = now;
          db.exports[idx].updated_by = (currentUser.nama || 'Finance') + ' (Finance)';
          saveDb(db);
        }
        return { success: true, message: 'Invoice EMKL & Due Date Export berhasil disimpan (Mode Preview).' };
      }
      const id = isEdit ? data.id_export : ('EXP-2026-' + String(db.exports.length + 10).padStart(4, '0'));
      const rec = Object.assign({ status_bayar_emkl: 'Belum Dibayar', tgl_bayar_emkl: '', remark_finance: '', due_date_emkl: '' }, data, {
        id_export: id,
        daftar_po: Array.isArray(data.po_list) ? data.po_list.join(' | ') : (data.daftar_po || ''),
        daftar_kontainer: Array.isArray(data.kontainer_list) ? data.kontainer_list.join(' | ') : (data.daftar_kontainer || ''),
        updated_at: now, updated_by: (currentUser && currentUser.nama) || 'Admin'
      });
      if (isEdit) {
        const idx = db.exports.findIndex(function (x) { return x.id_export === id; });
        if (idx > -1) db.exports[idx] = Object.assign({}, db.exports[idx], rec);
      } else {
        db.exports.unshift(rec);
      }
      saveDb(db);
      return { success: true, data: rec, message: isEdit ? 'Data Export diperbarui.' : 'Data Export ditambahkan.' };
    }

    if (action === 'quickUpdateExport') {
      const idx = db.exports.findIndex(function (x) { return x.id_export === data.id_export; });
      if (idx > -1) {
        db.exports[idx].atd_pol = data.atd_pol || '';
        db.exports[idx].ata_pod = data.ata_pod || '';
        db.exports[idx].updated_at = now;
        saveDb(db);
      }
      return { success: true, message: 'Status Export berhasil diperbarui.' };
    }

    if (action === 'deleteExport') {
      db.exports = db.exports.filter(function (x) { return x.id_export !== data.id; });
      saveDb(db);
      return { success: true, message: 'Data Export dihapus.' };
    }

    if (action === 'updateEmklPayment') {
      const list = data.modul === 'IMPORT' ? db.imports : db.exports;
      const key = data.modul === 'IMPORT' ? 'id_import' : 'id_export';
      const idx = list.findIndex(function (x) { return x[key] === data.id; });
      if (idx > -1) {
        list[idx].status_bayar_emkl = data.status_bayar_emkl;
        list[idx].tgl_bayar_emkl = data.status_bayar_emkl === 'Sudah Dibayar' ? (data.tgl_bayar_emkl || daysFromToday(0)) : '';
        list[idx].remark_finance = data.remark_finance || '';
        if (data.invoice_emkl !== undefined) list[idx].invoice_emkl = data.invoice_emkl;
        if (data.tgl_invoice_emkl !== undefined) list[idx].tgl_invoice_emkl = data.tgl_invoice_emkl;
        if (data.due_date_emkl !== undefined) list[idx].due_date_emkl = data.due_date_emkl;
        list[idx].updated_at = now;
        saveDb(db);
      }
      return { success: true, message: 'Pembayaran & data EMKL tersimpan.' };
    }

    if (action === 'saveSubcont') {
      const isFin = currentUser && currentUser.role === 'Finance';
      const isEdit = !!data.id_subcont;
      if (isFin) {
        if (!isEdit) return { success: false, message: 'FORBIDDEN: Finance hanya dapat mengisi Nilai Premi pada kontrak yang sudah ada.' };
        const idx = db.subconts.findIndex(function (x) { return x.id_subcont === data.id_subcont; });
        if (idx > -1) {
          db.subconts[idx].nilai_premi = Number(data.nilai_premi || 0);
          db.subconts[idx].updated_at = now;
          saveDb(db);
        }
        return { success: true, message: 'Nilai Premi Subcont tersimpan.' };
      }
      const id = isEdit ? data.id_subcont : ('SUB-2026-' + String(db.subconts.length + 10).padStart(4, '0'));
      const rec = Object.assign({}, data, { id_subcont: id, updated_at: now, updated_by: (currentUser && currentUser.nama) || 'Admin' });
      if (isEdit) {
        const idx = db.subconts.findIndex(function (x) { return x.id_subcont === id; });
        if (idx > -1) {
          if (currentUser && currentUser.role !== 'Owner' && rec.nilai_premi === undefined) {
            rec.nilai_premi = db.subconts[idx].nilai_premi || 0;
          }
          db.subconts[idx] = Object.assign({}, db.subconts[idx], rec);
        }
      } else {
        rec.nilai_premi = Number(rec.nilai_premi || 0);
        db.subconts.unshift(rec);
      }
      saveDb(db);
      return { success: true, data: rec, message: isEdit ? 'Data Subcont diperbarui.' : 'Data Subcont ditambahkan.' };
    }

    if (action === 'quickStatusSubcont') {
      const idx = db.subconts.findIndex(function (x) { return x.id_subcont === data.id_subcont; });
      if (idx > -1) {
        db.subconts[idx].status_subcont = data.status_subcont;
        if (data.tgl_penarikan !== undefined) db.subconts[idx].tgl_penarikan = data.tgl_penarikan;
        if (data.tgl_ambil_jaminan !== undefined) db.subconts[idx].tgl_ambil_jaminan = data.tgl_ambil_jaminan;
        db.subconts[idx].updated_at = now;
        saveDb(db);
      }
      return { success: true, message: 'Tahapan Subcont diperbarui.' };
    }

    if (action === 'deleteSubcont') {
      db.subconts = db.subconts.filter(function (x) { return x.id_subcont !== data.id; });
      saveDb(db);
      return { success: true, message: 'Data Subcont dihapus.' };
    }

    if (action === 'bulkImportTemplate') {
      const rows = data.rows || [];
      const modul = String(data.modul || 'IMPORT').toUpperCase();
      const targetList = modul === 'IMPORT' ? db.imports : (modul === 'EXPORT' ? db.exports : db.subconts);
      const natKey = modul === 'SUBCONT' ? 'kontrak_kerja' : 'invoice';
      const idCol = modul === 'IMPORT' ? 'id_import' : (modul === 'EXPORT' ? 'id_export' : 'id_subcont');
      const prefix = modul === 'IMPORT' ? 'IMP' : (modul === 'EXPORT' ? 'EXP' : 'SUB');
      let inserted = 0, updated = 0, skipped = 0;

      rows.forEach(function (r) {
        const k = String(r[natKey] || '').trim().toLowerCase();
        if (!k) { skipped++; return; }
        const idx = targetList.findIndex(function (x) { return String(x[natKey] || '').trim().toLowerCase() === k; });
        if (idx > -1) {
          updated++;
          if (!data.dryRun) targetList[idx] = Object.assign({}, targetList[idx], r, { updated_at: now });
        } else {
          inserted++;
          if (!data.dryRun) {
            const o = Object.assign({ status_bayar_emkl: 'Belum Dibayar' }, r, { updated_at: now });
            o[idCol] = prefix + '-2026-' + String(targetList.length + 20).padStart(4, '0');
            targetList.unshift(o);
          }
        }
      });
      if (!data.dryRun) saveDb(db);
      return { success: true, data: { inserted: inserted, updated: updated, skipped: skipped, errors: [] }, message: data.dryRun ? 'Simulasi Dry-Run selesai.' : ('Import massal berhasil: ' + inserted + ' baru, ' + updated + ' diperbarui.') };
    }

    if (action === 'saveMaster') {
      const item = { id: 'MST-' + Date.now(), kategori: data.kategori, nilai: data.nilai };
      db.masters.push(item);
      saveDb(db);
      return { success: true, data: item, message: 'Master data ditambahkan.' };
    }

    if (action === 'deleteMaster') {
      db.masters = db.masters.filter(function (m) { return m.id !== data.id; });
      saveDb(db);
      return { success: true, message: 'Master data dihapus.' };
    }

    if (action === 'saveSettings') {
      Object.assign(db.settings, data);
      saveDb(db);
      return { success: true, message: 'Pengaturan disimpan.' };
    }

    if (action === 'simpanRahasia') {
      if (data.FONNTE_TOKEN) {
        db.secrets.FONNTE_TOKEN = data.FONNTE_TOKEN === '__HAPUS__'
          ? { ada: false, masked: '' }
          : { ada: true, masked: data.FONNTE_TOKEN.slice(0, 4) + '••••••' + data.FONNTE_TOKEN.slice(-3) };
      }
      saveDb(db);
      return { success: true, data: db.secrets, message: 'Token rahasia tersimpan (simulasi Script Properties).' };
    }

    if (action === 'saveRecipientMatrix') {
      (data.recipients || []).forEach(function (r) {
        const u = db.users.find(function (x) { return x.username === r.username; });
        if (u) Object.assign(u, r);
      });
      saveDb(db);
      return { success: true, message: 'Matriks penerima WhatsApp disimpan.' };
    }

    if (action === 'saveUser') {
      const idx = db.users.findIndex(function (x) { return x.username === data.username; });
      const uObj = { username: data.username, nama: data.nama, role: data.role, email: data.email || '', whatsapp: data.whatsapp || '', alert_skep: data.alert_skep !== false, alert_emkl: data.alert_emkl !== false, aktif: true };
      if (idx > -1) db.users[idx] = uObj;
      else db.users.push(uObj);
      saveDb(db);
      return { success: true, data: uObj, message: 'Akun pengguna disimpan.' };
    }

    if (action === 'testKirimWa' || action === 'runDailyAlertsNow') {
      db.notifLogs.unshift({ timestamp: now, jenis: action === 'testKirimWa' ? 'TEST_WA' : 'DAILY_CHECK', id_referensi: 'DEMO', target: data.target || '6281345678901', status: 'SENT', ringkasan: 'Simulasi pengiriman WhatsApp berhasil (Hubungkan GAS_URL untuk kirim nyata via Fonnte)' });
      saveDb(db);
      return { success: true, message: 'Simulasi WA berhasil dicatat di LOG_NOTIFIKASI! (Hubungkan GAS_URL untuk kirim real ke Fonnte).' };
    }

    if (action === 'migrasiScan' || action === 'migrasiRun') {
      return {
        success: true,
        data: {
          sourceName: 'Spreadsheet EXIM Lama (Simulasi)',
          mode: action === 'migrasiScan' ? 'DRY_RUN' : 'EXECUTED',
          sheets: {
            IMPORT: { sourceCount: 12, inserted: 4, updated: 2, skipped: 6 },
            EXPORT: { sourceCount: 8, inserted: 3, updated: 1, skipped: 4 },
            SUBCONT: { sourceCount: 5, inserted: 2, updated: 0, skipped: 3 }
          }
        },
        message: action === 'migrasiScan' ? 'Dry-Run selesai (Mode Preview).' : 'Sinkronisasi delta selesai (Mode Preview).'
      };
    }

    if (action === 'de_listAll') return { success: true, data: db.de };

    if (action === 'de_scanAndSaveTemplate') {
      const tpl = {
        id: 'TPL-' + Date.now(), kode: data.kode || 'RPT-IMP', nama: data.nama || 'Template Baru',
        modul: data.modul || 'IMPORT', engine: 'docs', fileId: data.fileUrlOrId || 'DEMO', keluaran: 'PDF', versi: 1, aktif: true,
        bidang: [
          { kunci: 'SUPPLIER', label: 'Supplier', tipe: 'text' },
          { kunci: 'INVOICE', label: 'Invoice', tipe: 'text' },
          { kunci: 'CATATAN', label: 'Catatan', tipe: 'textarea' }
        ],
        slotTtd: [1]
      };
      db.de.templates.unshift(tpl);
      saveDb(db);
      return { success: true, data: tpl, message: 'Template berhasil dipindai (Mode Preview).' };
    }

    if (action === 'de_generateOfficialReport' || action === 'de_generateFromTemplate') {
      const kodeVerif = 'EXIM' + Math.random().toString(36).substring(2, 10).toUpperCase() + '9X7K2M4P';
      const doc = {
        id: 'DOC-' + Date.now(),
        nomor: '00' + (db.de.documents.length + 1) + '/EXIM-' + (data.modul || 'RPT') + '/XII/2026',
        status: 'TERBIT', modul: data.modul || 'IMPORT', kodeVerifikasi: kodeVerif,
        hashPdf: 'a7f8c3d9012e4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c',
        terbit: now, oleh: (currentUser && currentUser.nama) || 'Admin', berkas: { pdfUrl: '#', downloadXlsxUrl: '#' }
      };
      db.de.documents.unshift(doc);
      saveDb(db);
      return { success: true, data: doc, message: 'Dokumen resmi ' + doc.nomor + ' diterbitkan (Kode Verifikasi: ' + kodeVerif + ').' };
    }

    if (action === 'verifikasiDokumen') {
      const found = db.de.documents.find(function (d) { return d.kodeVerifikasi.toUpperCase() === String(data.kode || '').trim().toUpperCase(); });
      if (!found) return { success: false, message: 'Kode verifikasi tidak ditemukan.' };
      return { success: true, data: Object.assign({ valid: true, hmacUtuh: true }, found), message: 'Dokumen ASLI & terverifikasi secara kriptografis (HMAC-SHA256).' };
    }

    return { success: true, data: null, message: 'OK' };
  }

  return { handle: handle };
})();
