/**
 * ============================================================================
 * DOC-ENGINE.JS — Download Report, Download/Upload Template Excel & QR HMAC
 * ============================================================================
 * Menggabungkan kekuatan SheetJS (client-side 0-lag) dan GAS Doc Engine
 * (Template Google Docs/Sheets/Slides Scanner {{...}}, Report PDF/XLSX resmi,
 * dan Verifikasi Kode QR ber-HMAC).
 * ============================================================================
 */

const TEMPLATE_SCHEMAS = {
  IMPORT: {
    filename: 'Template_Import_EXIM.xlsx',
    headers: [
      'invoice', 'po', 'no_kontainer', 'supplier', 'tgl_invoice', 'bl_awb', 'vessel',
      'qty_kemasan', 'satuan', 'atd_supplier', 'port_tujuan', 'eta_port', 'ata_port', 'ata_factory',
      'china_cost', 'indonesia_cost', 'emkl_name', 'invoice_emkl', 'tgl_invoice_emkl', 'due_date_emkl',
      'bc_no_aju', 'bc_no_daftar', 'bc_tgl_daftar', 'notes'
    ],
    samples: [
      [
        'INV-CN-2026-001', 'PO-2026-001', 'MSKU1234567', 'Shenzhen Tech Co., Ltd', '2026-03-01', 'COSU123456789',
        'MAERSK VESSEL V.01', 250, 'Carton', '2026-03-05', 'Semarang',
        '2026-03-18', '', '', 120000000, 15500000, 'PT Samudera Jaya', 'EMKL-2026-001', '2026-03-19', '2026-04-02',
        '000020-010293-20260315-000001', '445100', '2026-03-16', '1 Invoice banyak PO/Kontainer: cukup buat baris baru dengan no invoice sama!'
      ],
      [
        'INV-CN-2026-001', 'PO-2026-002', 'TEMU7654321', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''
      ],
      [
        'INV-CN-2026-001', 'PO-2026-003', 'MSKU1234567', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''
      ]
    ]
  },
  EXPORT: {
    filename: 'Template_Export_EXIM.xlsx',
    headers: [
      'invoice', 'po', 'no_kontainer', 'customer', 'brand', 'bl_awb', 'vessel',
      'port_loading', 'port_destination', 'forwarding', 'delivery_date', 'etd_pol', 'atd_pol',
      'perkiraan_export', 'eta_pod', 'ata_pod', 'emkl_name', 'invoice_emkl', 'tgl_invoice_emkl', 'due_date_emkl',
      'bc_no_aju', 'bc_no_daftar', 'bc_tgl_daftar'
    ],
    samples: [
      [
        'INV-EXP-2026-001', 'PO-EXP-01', 'MSKU1111111', 'Uniqlo Japan Co., Ltd', 'UNIQLO', 'MSCUJP00123',
        'ONE HARMONY', 'Tanjung Emas (SRG)', 'Tokyo (TYO)',
        'PT Nippon Express', '2026-03-10', '2026-03-12', '', '2026-03-12', '2026-03-25', '',
        'PT Nusantara Cargo', 'EMKL-EXP-001', '2026-03-13', '2026-03-27', '000030-010293-20260310-000001', '551001', '2026-03-10'
      ],
      [
        'INV-EXP-2026-001', 'PO-EXP-02', 'TEMU2222222', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''
      ]
    ]
  },
  SUBCONT: {
    filename: 'Template_Subcont_EXIM.xlsx',
    headers: [
      'kontrak_kerja', 'tgl_kontrak', 'po', 'penerima_subcont', 'jenis_pekerjaan', 'nilai_jaminan', 'nilai_premi',
      'no_skep_bc', 'tgl_skep_bc', 'jatuh_tempo_skep', 'no_custombond', 'no_bpj', 'jatuh_tempo_bpj',
      'status_subcont', 'tgl_penarikan', 'tgl_ambil_jaminan'
    ],
    samples: [
      [
        'KK-2026/099/SUB', '2026-03-01', 'PO-SUB-099', 'PT Karya Logam Mandiri', 'CNC Machining',
        150000000, 2250000, 'SKEP-200/WBC.09/2026', '2026-03-03', '2026-05-03', 'CB-998877', 'BPJ-00999/2026',
        '2026-05-10', 'Running', '', ''
      ]
    ]
  }
};

let _deCurrentTab = 'reports';
let _deCache = { templates: [], documents: [], pejabat: [] };
let _uploadedParsedRows = [];
let _uploadedRawRowCount = 0;
let _uploadedModul = 'IMPORT';

function downloadExcelTemplate(modul) {
  const schema = TEMPLATE_SCHEMAS[modul];
  if (!schema) return;
  const wb = XLSX.utils.book_new();
  const aoa = [schema.headers].concat(schema.samples || []);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = schema.headers.map(function () { return { wch: 20 }; });
  XLSX.utils.book_append_sheet(wb, ws, modul);
  XLSX.writeFile(wb, schema.filename);
  showToast('Template ' + schema.filename + ' (format mudah 1 baris = 1 PO) berhasil diunduh!', 'success');
}

function exportModuleExcel(modul) {
  const m = String(modul || 'IMPORT').toUpperCase();
  const stamp = new Date().toISOString().slice(0, 10);
  const wb = XLSX.utils.book_new();

  if (m === 'IMPORT') {
    if (!APP_STATE.imports.length) return showToast('Belum ada data Import untuk diekspor.', 'warning');

    // Sheet 1: Per_PO (1 baris = 1 PO -> super mudah difilter di Excel!)
    const perPoRows = [];
    APP_STATE.imports.forEach(function (r) {
      const pos = (r.po_list && r.po_list.length) ? r.po_list : [''];
      const ctrs = (r.kontainer_list && r.kontainer_list.length) ? r.kontainer_list.join(', ') : (r.no_kontainer || '');
      pos.forEach(function (poVal, idx) {
        const isFirst = idx === 0;
        perPoRows.push({
          'No PO': poVal,
          'Urutan PO': (idx + 1) + '/' + pos.length,
          ID: r.id_import,
          Status: r.status_kedatangan,
          Supplier: r.supplier,
          Invoice: r.invoice,
          'Tgl Invoice': r.tgl_invoice,
          'No Kontainer': ctrs,
          'Jml Kontainer': (r.kontainer_list && r.kontainer_list.length) || (r.no_kontainer ? 1 : 0),
          'BL/AWB': r.bl_awb,
          Vessel: r.vessel,
          QTY: isFirst ? r.qty_kemasan : '',
          Satuan: r.satuan,
          'ATD Supplier': r.atd_supplier,
          'Port Tujuan': r.port_tujuan,
          'ETA Port': r.eta_port,
          'ATA Port': r.ata_port,
          'ATA Factory': r.ata_factory,
          'China Cost (Inv)': isFirst ? r.china_cost : 0,
          'Indonesia Cost (Inv)': isFirst ? r.indonesia_cost : 0,
          'Total Cost (Inv)': isFirst ? r.total_cost : 0,
          EMKL: r.emkl_name,
          'Invoice EMKL': r.invoice_emkl,
          'Tgl Inv EMKL': r.tgl_invoice_emkl,
          'Due Date EMKL': r.due_date_emkl,
          'Status Bayar EMKL': r.status_bayar_emkl,
          'Tgl Bayar': r.tgl_bayar_emkl,
          'Remark Finance': r.remark_finance,
          'BC No Aju': r.bc_no_aju,
          'BC No Daftar': r.bc_no_daftar,
          'BC Tgl Daftar': r.bc_tgl_daftar,
          Notes: r.notes
        });
      });
    });

    // Sheet 2: Per_Invoice (Ringkas 1 baris = 1 Invoice untuk rekap biaya & keuangan)
    const perInvRows = APP_STATE.imports.map(function (r) {
      return {
        ID: r.id_import, Status: r.status_kedatangan, Supplier: r.supplier, Invoice: r.invoice,
        'Tgl Invoice': r.tgl_invoice, 'Daftar PO': r.daftar_po, 'Jml PO': (r.po_list || []).length,
        'No Kontainer': r.no_kontainer, 'Jml Kontainer': (r.kontainer_list || []).length,
        'BL/AWB': r.bl_awb, Vessel: r.vessel, QTY: r.qty_kemasan, Satuan: r.satuan,
        'ATD Supplier': r.atd_supplier, 'Port Tujuan': r.port_tujuan, 'ETA Port': r.eta_port,
        'ATA Port': r.ata_port, 'ATA Factory': r.ata_factory,
        'China Cost': r.china_cost, 'Indonesia Cost': r.indonesia_cost, 'Total Cost': r.total_cost,
        EMKL: r.emkl_name, 'Invoice EMKL': r.invoice_emkl, 'Tgl Inv EMKL': r.tgl_invoice_emkl, 'Due Date EMKL': r.due_date_emkl,
        'Status Bayar EMKL': r.status_bayar_emkl, 'Tgl Bayar': r.tgl_bayar_emkl, 'Remark Finance': r.remark_finance,
        'BC No Aju': r.bc_no_aju, 'BC No Daftar': r.bc_no_daftar, 'BC Tgl Daftar': r.bc_tgl_daftar, Notes: r.notes
      };
    });

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(perPoRows), 'IMPORT_Per_PO');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(perInvRows), 'IMPORT_Per_Invoice');
    XLSX.writeFile(wb, 'Report_Monitoring_IMPORT_' + stamp + '.xlsx');
    showToast('Report Excel IMPORT (2 sheet: Per_PO & Per_Invoice) berhasil diunduh!', 'success');
    return;
  }

  let rows = [];
  if (m === 'EXPORT') {
    if (!APP_STATE.exports.length) return showToast('Belum ada data Export untuk diekspor.', 'warning');
    const expPerPo = [];
    APP_STATE.exports.forEach(function (r) {
      const pos = (r.po_list && r.po_list.length) ? r.po_list : [''];
      pos.forEach(function (poVal, idx) {
        expPerPo.push({
          'No PO': poVal, 'Urutan PO': (idx + 1) + '/' + pos.length,
          ID: r.id_export, Status: r.status_export, Invoice: r.invoice, Customer: r.customer, Brand: r.brand,
          'BL/AWB': r.bl_awb, 'Daftar Kontainer': r.daftar_kontainer, Vessel: r.vessel,
          POL: r.port_loading, POD: r.port_destination, Forwarding: r.forwarding, 'Delivery Date': r.delivery_date,
          'ETD POL': r.etd_pol, 'ATD POL': r.atd_pol, 'Perkiraan Export': r.perkiraan_export,
          'ETA POD': r.eta_pod, 'ATA POD': r.ata_pod, EMKL: r.emkl_name, 'Invoice EMKL': r.invoice_emkl,
          'Tgl Inv EMKL': r.tgl_invoice_emkl, 'Due Date EMKL': r.due_date_emkl, 'Status Bayar EMKL': r.status_bayar_emkl, 'Remark Finance': r.remark_finance,
          'BC No Aju': r.bc_no_aju, 'BC No Daftar': r.bc_no_daftar, 'BC Tgl Daftar': r.bc_tgl_daftar
        });
      });
    });
    rows = APP_STATE.exports.map(function (r) {
      return {
        ID: r.id_export, Status: r.status_export, Invoice: r.invoice, Customer: r.customer, Brand: r.brand,
        'Daftar PO': r.daftar_po, 'BL/AWB': r.bl_awb, 'Daftar Kontainer': r.daftar_kontainer, Vessel: r.vessel,
        POL: r.port_loading, POD: r.port_destination, Forwarding: r.forwarding, 'Delivery Date': r.delivery_date,
        'ETD POL': r.etd_pol, 'ATD POL': r.atd_pol, 'Perkiraan Export': r.perkiraan_export,
        'ETA POD': r.eta_pod, 'ATA POD': r.ata_pod, EMKL: r.emkl_name, 'Invoice EMKL': r.invoice_emkl,
        'Tgl Inv EMKL': r.tgl_invoice_emkl, 'Due Date EMKL': r.due_date_emkl, 'Status Bayar EMKL': r.status_bayar_emkl, 'Remark Finance': r.remark_finance,
        'BC No Aju': r.bc_no_aju, 'BC No Daftar': r.bc_no_daftar, 'BC Tgl Daftar': r.bc_tgl_daftar
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expPerPo), 'EXPORT_Per_PO');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'EXPORT_Per_Invoice');
    XLSX.writeFile(wb, 'Report_Monitoring_EXPORT_' + stamp + '.xlsx');
    showToast('Report Excel EXPORT (2 sheet: Per_PO & Per_Invoice) berhasil diunduh!', 'success');
    return;
  } else if (m === 'SUBCONT') {
    rows = APP_STATE.subconts.map(function (r) {
      return {
        ID: r.id_subcont, 'Kontrak Kerja': r.kontrak_kerja, 'Tgl Kontrak': r.tgl_kontrak, PO: r.po,
        'Penerima Subcont': r.penerima_subcont, 'Jenis Pekerjaan': r.jenis_pekerjaan, 'Nilai Jaminan': r.nilai_jaminan, 'Nilai Premi': r.nilai_premi || 0,
        'No SKEP BC': r.no_skep_bc, 'Tgl SKEP BC': r.tgl_skep_bc, 'Jatuh Tempo SKEP': r.jatuh_tempo_skep,
        'Sisa Hari SKEP': r.skep_days_left, 'No Custombond': r.no_custombond, 'No BPJ': r.no_bpj,
        'Jatuh Tempo BPJ': r.jatuh_tempo_bpj, Status: r.status_subcont, 'Tgl Penarikan': r.tgl_penarikan,
        'Tgl Ambil Jaminan': r.tgl_ambil_jaminan
      };
    });
  } else {
    rows = getCombinedEmklList().map(function (r) {
      return {
        Modul: r.modul, 'ID Shipment': r.id, 'Invoice Shipment': r.invoice, EMKL: r.emkl_name,
        'Invoice EMKL': r.invoice_emkl, 'Tgl Invoice EMKL': r.tgl_invoice_emkl, 'Due Date EMKL': r.due_date_emkl,
        Overdue: r.emkl_overdue ? ('YA (Lewat ' + r.emkl_overdue_days + ' Hari)') : 'Tidak', 'Status Bayar': r.status_bayar_emkl,
        'Tgl Bayar': r.tgl_bayar_emkl, 'Remark Finance': r.remark_finance
      };
    });
  }

  if (!rows.length) {
    showToast('Belum ada data untuk diekspor.', 'warning');
    return;
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), m);
  XLSX.writeFile(wb, 'Report_Monitoring_' + m + '_' + stamp + '.xlsx');
  showToast('Laporan Excel ' + m + ' berhasil diunduh!', 'success');
}

function exportModulePdf(modul) {
  window.print();
}

function openUploadTemplateModal(modul) {
  _uploadedModul = modul || 'IMPORT';
  navigateTo('docengine');
  setDocEngineTab('upload');
}

async function loadDocEngineData() {
  const res = await ApiClient.call('de_listAll', {});
  if (res.success && res.data) {
    _deCache = res.data;
  }
}

function setDocEngineTab(tab) {
  _deCurrentTab = tab;
  document.querySelectorAll('.de-tab-btn').forEach(function (btn) {
    const active = btn.getAttribute('data-detab') === tab;
    btn.className = 'de-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ' +
      (active ? 'bg-[#0EA5E9] text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50');
  });
  renderDocEngineView();
}

async function renderDocEngineView() {
  const el = document.getElementById('deTabContent');
  if (!el) return;

  if (_deCurrentTab === 'reports') {
    el.innerHTML =
      '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">' +
        '<div class="cw-card p-5 space-y-4">' +
          '<div>' +
            '<h3 class="text-base font-bold text-slate-900">1. Download Report Resmi (Doc Engine + QR HMAC)</h3>' +
            '<p class="text-xs text-slate-500 mt-0.5">Terbitkan laporan bernomor resmi ke Google Drive dalam format PDF &amp; XLSX lengkap dengan hash SHA-256 &amp; kode verifikasi.</p>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-2.5">' +
            '<button onclick="triggerOfficialReport(\'IMPORT\')" class="p-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-left transition">' +
              '<div class="text-xs font-bold text-sky-800">Report Resmi Import</div><div class="text-[11px] text-sky-600 mt-0.5">PDF + XLSX Ber-Nomor</div>' +
            '</button>' +
            '<button onclick="triggerOfficialReport(\'EXPORT\')" class="p-3 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-left transition">' +
              '<div class="text-xs font-bold text-teal-800">Report Resmi Export</div><div class="text-[11px] text-teal-600 mt-0.5">PDF + XLSX Ber-Nomor</div>' +
            '</button>' +
            '<button onclick="triggerOfficialReport(\'SUBCONT\')" class="p-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-left transition">' +
              '<div class="text-xs font-bold text-indigo-800">Report Resmi Subcont</div><div class="text-[11px] text-indigo-600 mt-0.5">SKEP BC &amp; Jaminan</div>' +
            '</button>' +
            '<button onclick="triggerOfficialReport(\'EMKL\')" class="p-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-left transition">' +
              '<div class="text-xs font-bold text-emerald-800">Report Finance EMKL</div><div class="text-[11px] text-emerald-600 mt-0.5">Tagihan &amp; Overdue</div>' +
            '</button>' +
          '</div>' +
          '<div class="pt-2 border-t border-slate-100">' +
            '<div class="text-xs font-bold text-slate-700 mb-2">Ekspor Instan Excel (Browser 0-Lag)</div>' +
            '<div class="flex flex-wrap gap-2">' +
              '<button onclick="exportModuleExcel(\'IMPORT\')" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold">Excel Import</button>' +
              '<button onclick="exportModuleExcel(\'EXPORT\')" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold">Excel Export</button>' +
              '<button onclick="exportModuleExcel(\'SUBCONT\')" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold">Excel Subcont</button>' +
              '<button onclick="exportModuleExcel(\'EMKL\')" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold">Excel EMKL</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="cw-card p-5 space-y-4">' +
          '<div>' +
            '<h3 class="text-base font-bold text-slate-900">2. Download Template Excel (Siap Upload)</h3>' +
            '<p class="text-xs text-slate-500 mt-0.5">Unduh template kolom standar beserta contoh pengisian multi-PO (<code>PO-1 | PO-2</code>) dan multi-Kontainer untuk import data massal.</p>' +
          '</div>' +
          '<div class="space-y-2.5">' +
            '<div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">' +
              '<div><div class="text-xs font-bold text-slate-800">Template Import EXIM (.xlsx)</div><div class="text-[11px] text-slate-500">23 kolom baku + dukungan multi-PO</div></div>' +
              '<button onclick="downloadExcelTemplate(\'IMPORT\')" class="px-3 py-1.5 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Unduh</button>' +
            '</div>' +
            '<div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">' +
              '<div><div class="text-xs font-bold text-slate-800">Template Export EXIM (.xlsx)</div><div class="text-[11px] text-slate-500">22 kolom baku + multi-PO &amp; multi-Kontainer</div></div>' +
              '<button onclick="downloadExcelTemplate(\'EXPORT\')" class="px-3 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-semibold">Unduh</button>' +
            '</div>' +
            '<div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">' +
              '<div><div class="text-xs font-bold text-slate-800">Template Subcont &amp; SKEP BC (.xlsx)</div><div class="text-[11px] text-slate-500">15 kolom baku kontrak, SKEP, Custombond &amp; BPJ</div></div>' +
              '<button onclick="downloadExcelTemplate(\'SUBCONT\')" class="px-3 py-1.5 rounded-lg bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold">Unduh</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="cw-card p-5 mt-4">' +
        '<div class="flex items-center justify-between mb-3">' +
          '<h3 class="text-sm font-bold text-slate-900">Arsip Dokumen &amp; Report Resmi Terbit (DE_Dokumen)</h3>' +
          '<button onclick="loadDocEngineData().then(renderDocEngineView)" class="text-xs font-semibold text-sky-600 hover:underline">Muat Ulang</button>' +
        '</div>' +
        '<div class="overflow-x-auto"><table class="exim-table"><thead><tr><th>Nomor Dokumen</th><th>Modul</th><th>Kode Verifikasi QR</th><th>Status</th><th>Terbit</th><th>Unduh</th></tr></thead>' +
        '<tbody id="deDocsArchiveBody">' + renderDeDocsRows() + '</tbody></table></div>' +
      '</div>';
    lucide.createIcons();
    return;
  }

  if (_deCurrentTab === 'upload') {
    const isAdmin = typeof hasAdminAccess === 'function' ? hasAdminAccess() : (APP_STATE.user && (APP_STATE.user.role === 'Admin' || APP_STATE.user.role === 'Owner'));
    el.innerHTML =
      '<div class="cw-card p-5 space-y-4">' +
        '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
          '<div>' +
            '<h3 class="text-base font-bold text-slate-900">Upload Template Excel / CSV untuk Import Data Massal</h3>' +
            '<p class="text-xs text-slate-500 mt-0.5">Sistem membaca berdasarkan nama header, menjalankan simulasi <strong>Dry-Run</strong> dulu, lalu melakukan <em>upsert</em> idempoten tanpa merusak status bayar Finance.</p>' +
          '</div>' +
          '<div class="flex items-center gap-2">' +
            '<select id="bulkModulSelect" onchange="_uploadedModul=this.value" class="h-9 rounded-lg border border-slate-200 text-xs font-bold px-3">' +
              '<option value="IMPORT" ' + (_uploadedModul === 'IMPORT' ? 'selected' : '') + '>Modul IMPORT</option>' +
              '<option value="EXPORT" ' + (_uploadedModul === 'EXPORT' ? 'selected' : '') + '>Modul EXPORT</option>' +
              '<option value="SUBCONT" ' + (_uploadedModul === 'SUBCONT' ? 'selected' : '') + '>Modul SUBCONT</option>' +
            '</select>' +
            '<button onclick="downloadExcelTemplate(document.getElementById(\'bulkModulSelect\').value)" class="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold">Unduh Template</button>' +
          '</div>' +
        '</div>' +

        (!isAdmin
          ? '<div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">Fitur Upload Import Massal hanya tersedia untuk akun <strong>Admin</strong>.</div>'
          : '<label class="block border-2 border-dashed border-sky-300 hover:border-sky-500 bg-sky-50/40 rounded-2xl p-8 text-center cursor-pointer transition">' +
              '<input id="bulkFileInput" type="file" accept=".xlsx,.xls,.csv" onchange="handleTemplateFilePicked(this)" class="hidden" />' +
              '<div class="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mx-auto mb-3"><i data-lucide="upload-cloud" class="w-6 h-6"></i></div>' +
              '<div class="text-sm font-bold text-slate-800">Klik untuk pilih file Excel (.xlsx) atau CSV</div>' +
              '<div class="text-xs text-slate-500 mt-1">Gunakan template resmi agar seluruh kolom otomatis terpetakan sempurna</div>' +
            '</label>' +
            '<div id="bulkPreviewBox" class="hidden space-y-3"></div>') +
      '</div>';
    lucide.createIcons();
    return;
  }

  if (_deCurrentTab === 'templates') {
    await loadDocEngineData();
    el.innerHTML =
      '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">' +
        '<div class="cw-card p-5 space-y-3">' +
          '<h3 class="text-base font-bold text-slate-900">Pindai Template Google Docs / Sheets / Slides</h3>' +
          '<p class="text-xs text-slate-500">Tempelkan URL template yang berisi placeholder <code>{{SUPPLIER}}</code>, <code>{{INVOICE}}</code>, <code>{{NOMOR}}</code>, <code>{{QR}}</code>. Master template tidak pernah disentuh (selalu disalin otomatis).</p>' +
          '<div class="space-y-3">' +
            '<div><label class="block text-xs font-semibold text-slate-700 mb-1">URL / File ID Google Docs / Sheets / Slides</label><input id="deTplUrl" type="text" placeholder="https://docs.google.com/document/d/..." class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" /></div>' +
            '<div class="grid grid-cols-2 gap-2.5">' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Nama Template</label><input id="deTplNama" type="text" placeholder="Misal: Berita Acara Kedatangan" class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" /></div>' +
              '<div><label class="block text-xs font-semibold text-slate-700 mb-1">Modul</label><select id="deTplModul" class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3"><option value="IMPORT">IMPORT</option><option value="EXPORT">EXPORT</option><option value="SUBCONT">SUBCONT</option></select></div>' +
            '</div>' +
            '<button onclick="submitScanTemplate()" class="admin-only h-10 px-4 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Pindai Placeholder &amp; Simpan Template</button>' +
          '</div>' +
        '</div>' +
        '<div class="cw-card p-5 space-y-3">' +
          '<h3 class="text-base font-bold text-slate-900">Daftar Template Terpindai (' + (_deCache.templates || []).length + ')</h3>' +
          '<div class="space-y-2.5">' +
            ((_deCache.templates || []).length ? _deCache.templates.map(function (t) {
              return '<div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">' +
                '<div>' +
                  '<div class="text-sm font-bold text-slate-900">' + escHtml(t.nama) + '</div>' +
                  '<div class="text-[11px] text-slate-500 mt-0.5">' + escHtml(t.modul) + ' • Engine: ' + escHtml(t.engine) + ' • ' + (t.bidang || []).length + ' placeholder</div>' +
                '</div>' +
                '<button onclick="openGenerateFromTemplateDrawer(\'' + escHtml(t.id) + '\')" class="px-3 py-1.5 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold shrink-0">Terbitkan</button>' +
              '</div>';
            }).join('') : '<div class="text-xs text-slate-400 py-6 text-center">Belum ada template kustom dipindai.</div>') +
          '</div>' +
        '</div>' +
      '</div>';
    applyRoleVisibility();
    lucide.createIcons();
    return;
  }

  if (_deCurrentTab === 'verify') {
    el.innerHTML =
      '<div class="cw-card p-6 max-w-lg">' +
        '<h3 class="text-base font-bold text-slate-900 mb-1">Verifikasi Keaslian Dokumen Resmi (HMAC-SHA256)</h3>' +
        '<p class="text-xs text-slate-500 mb-4">Masukkan 20 karakter Kode Verifikasi yang tertera pada dokumen PDF / QR untuk memeriksa integritas kriptografis dari server.</p>' +
        '<div class="flex gap-2">' +
          '<input id="deVerifInput" type="text" placeholder="Contoh: EXIM8K2P9Q4W7M3N5R6T" class="flex-1 h-10 rounded-lg border border-slate-200 text-sm px-3 uppercase font-mono" />' +
          '<button onclick="runVerifyDocCode()" class="h-10 px-4 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Cek Keaslian</button>' +
        '</div>' +
        '<div id="deVerifResult" class="mt-4"></div>' +
      '</div>';
    lucide.createIcons();
  }
}

function renderDeDocsRows() {
  const docs = _deCache.documents || [];
  if (!docs.length) return '<tr><td colspan="6" class="text-center text-slate-400 py-6">Belum ada dokumen resmi diterbitkan.</td></tr>';
  return docs.map(function (d) {
    const b = d.berkas || {};
    return '<tr>' +
      '<td class="font-bold text-slate-900 tabular-nums">' + escHtml(d.nomor) + '</td>' +
      '<td><span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700">' + escHtml(d.modul) + '</span></td>' +
      '<td class="font-mono text-xs text-slate-600">' + escHtml(d.kodeVerifikasi) + '</td>' +
      '<td><span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">' + escHtml(d.status) + '</span></td>' +
      '<td class="text-xs text-slate-500 tabular-nums">' + escHtml(d.terbit || d.dibuat || '-') + '</td>' +
      '<td class="space-x-1.5 whitespace-nowrap">' +
        (b.pdfUrl && b.pdfUrl !== '#' ? '<a href="' + escHtml(b.pdfUrl) + '" target="_blank" class="text-xs font-semibold text-red-600 hover:underline">PDF</a>' : '<span class="text-xs text-slate-400">PDF (Demo)</span>') +
        (b.downloadXlsxUrl && b.downloadXlsxUrl !== '#' ? ' <a href="' + escHtml(b.downloadXlsxUrl) + '" target="_blank" class="text-xs font-semibold text-emerald-600 hover:underline">XLSX</a>' : '') +
      '</td>' +
    '</tr>';
  }).join('');
}

async function triggerOfficialReport(modul) {
  showToast('Menerbitkan laporan resmi ' + modul + '...', 'info');
  const res = await ApiClient.call('de_generateOfficialReport', { modul: modul });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await loadDocEngineData();
  renderDocEngineView();
  if (res.data && res.data.berkas && res.data.berkas.pdfUrl && res.data.berkas.pdfUrl !== '#') {
    window.open(res.data.berkas.pdfUrl, '_blank');
  }
}

function normalizeTemplateRow(rawRow, modul) {
  const aliases = {
    suplier: 'supplier', supplier: 'supplier', invoice: 'invoice', noinvoice: 'invoice',
    tanggalinvoice: 'tgl_invoice', tglinvoice: 'tgl_invoice', po: 'daftar_po', daftarpo: 'daftar_po', nopo: 'daftar_po',
    bl: 'bl_awb', blawb: 'bl_awb', vesel: 'vessel', vessel: 'vessel',
    nokontainer: modul === 'EXPORT' ? 'daftar_kontainer' : 'no_kontainer',
    daftarkontainer: 'daftar_kontainer', kontainer: modul === 'EXPORT' ? 'daftar_kontainer' : 'no_kontainer',
    qtykemasan: 'qty_kemasan', qty: 'qty_kemasan', satuan: 'satuan',
    atdsuplier: 'atd_supplier', atdsupplier: 'atd_supplier', porttujuan: 'port_tujuan', port: 'port_tujuan',
    etaport: 'eta_port', ataport: 'ata_port', atafactory: 'ata_factory',
    chinacost: 'china_cost', indonesiacost: 'indonesia_cost',
    emklname: 'emkl_name', emkl: 'emkl_name', invoiceemkl: 'invoice_emkl', tglinvoiceemkl: 'tgl_invoice_emkl', tanggalinvoiceemkl: 'tgl_invoice_emkl',
    duedateemkl: 'due_date_emkl', duedate: 'due_date_emkl', jatuhtempoemkl: 'due_date_emkl',
    noaju: 'bc_no_aju', bcnoaju: 'bc_no_aju', nomorpendaftaran: 'bc_no_daftar', bcnodaftar: 'bc_no_daftar', tanggaldaftar: 'bc_tgl_daftar', bctgldaftar: 'bc_tgl_daftar',
    notes: 'notes', customer: 'customer', brand: 'brand', portloading: 'port_loading', pol: 'port_loading',
    portdestination: 'port_destination', pod: 'port_destination', forwading: 'forwarding', forwarding: 'forwarding',
    deliverydate: 'delivery_date', etdpol: 'etd_pol', atdpol: 'atd_pol', perkiraanexport: 'perkiraan_export', etapod: 'eta_pod', atapod: 'ata_pod',
    kontrakkerja: 'kontrak_kerja', tanggalkontrak: 'tgl_kontrak', tglkontrak: 'tgl_kontrak',
    penerimasubcont: 'penerima_subcont', jenispekerjaan: 'jenis_pekerjaan', nilaijaminan: 'nilai_jaminan', nilaipremi: 'nilai_premi', premi: 'nilai_premi',
    noskepbc: 'no_skep_bc', tanggalskepbc: 'tgl_skep_bc', tglskepbc: 'tgl_skep_bc',
    jatuhtemposkepbc: 'jatuh_tempo_skep', jatuhtemposkep: 'jatuh_tempo_skep',
    nocustombon: 'no_custombond', nocustombond: 'no_custombond', nobpj: 'no_bpj', jatuhtempobpj: 'jatuh_tempo_bpj',
    status: 'status_subcont', statussubcont: 'status_subcont', tanggalpenarikan: 'tgl_penarikan', tglpenarikan: 'tgl_penarikan',
    tanggalambiljaminan: 'tgl_ambil_jaminan', tglambiljaminan: 'tgl_ambil_jaminan'
  };
  const out = {};
  Object.keys(rawRow || {}).forEach(function (k) {
    const clean = String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = aliases[clean] || k.trim();
    if (modul === 'SUBCONT' && target === 'daftar_po') out.po = rawRow[k];
    else out[target] = rawRow[k];
  });
  return out;
}

function splitMultiVal(v) {
  return String(v || '').split(/[\r\n|;,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
}

/**
 * Auto-Grouping Cerdas: Menggabungkan banyak baris Excel (1 baris = 1 PO / Kontainer)
 * yang memiliki nomor Invoice sama menjadi 1 record Invoice utuh (tanpa double-count biaya).
 */
function groupRowsByInvoice(rows, modul) {
  if (modul !== 'IMPORT' && modul !== 'EXPORT') return rows;
  const ctrField = modul === 'EXPORT' ? 'daftar_kontainer' : 'no_kontainer';
  const grouped = [];
  const map = {};

  rows.forEach(function (r) {
    const inv = String(r.invoice || '').trim();
    if (!inv) return;
    const key = inv.toLowerCase();

    if (!map[key]) {
      const rec = Object.assign({}, r);
      rec._poSet = [];
      rec._ctrSet = [];
      splitMultiVal(r.daftar_po || r.po).forEach(function (p) { if (rec._poSet.indexOf(p) === -1) rec._poSet.push(p); });
      splitMultiVal(r[ctrField] || r.no_kontainer || r.daftar_kontainer).forEach(function (c) {
        const up = c.toUpperCase();
        if (rec._ctrSet.indexOf(up) === -1) rec._ctrSet.push(up);
      });
      map[key] = rec;
      grouped.push(rec);
    } else {
      const target = map[key];
      // Gabungkan PO unik dari baris lanjutan
      splitMultiVal(r.daftar_po || r.po).forEach(function (p) {
        if (target._poSet.indexOf(p) === -1) target._poSet.push(p);
      });
      // Gabungkan Kontainer unik dari baris lanjutan
      splitMultiVal(r[ctrField] || r.no_kontainer || r.daftar_kontainer).forEach(function (c) {
        const up = c.toUpperCase();
        if (target._ctrSet.indexOf(up) === -1) target._ctrSet.push(up);
      });
      // Lengkapi kolom kosong jika baris pertama belum punya tapi baris lanjutan punya
      Object.keys(r).forEach(function (k) {
        if (k === 'daftar_po' || k === 'po' || k === 'no_kontainer' || k === 'daftar_kontainer') return;
        if ((target[k] === undefined || target[k] === '') && r[k] !== undefined && r[k] !== '') {
          target[k] = r[k];
        }
      });
    }
  });

  return grouped.map(function (rec) {
    rec.daftar_po = rec._poSet.join(' | ');
    rec[ctrField] = rec._ctrSet.join(' | ');
    delete rec._poSet;
    delete rec._ctrSet;
    return rec;
  });
}

function handleTemplateFilePicked(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const modul = (document.getElementById('bulkModulSelect') && document.getElementById('bulkModulSelect').value) || _uploadedModul;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawJson = XLSX.utils.sheet_to_json(firstSheet, { defval: '', raw: false });
      _uploadedRawRowCount = rawJson.length;
      const normalized = rawJson.map(function (r) { return normalizeTemplateRow(r, modul); });
      _uploadedParsedRows = groupRowsByInvoice(normalized, modul);
      renderBulkPreview(file.name, _uploadedParsedRows, _uploadedRawRowCount, modul);
    } catch (err) {
      showToast('Gagal membaca file Excel: ' + err.message, 'error');
    }
  };
  reader.readAsArrayBuffer(file);
}

function renderBulkPreview(fileName, rows, rawCount, modul) {
  const box = document.getElementById('bulkPreviewBox');
  if (!box) return;
  box.classList.remove('hidden');
  const cols = rows.length ? Object.keys(rows[0]).slice(0, 6) : [];
  const mergedNote = (rawCount && rawCount > rows.length)
    ? ('Terbaca <strong>' + rawCount + ' baris Excel</strong> &rarr; otomatis digabung menjadi <strong>' + rows.length + ' Invoice unik</strong> (Multi-PO &amp; Multi-Kontainer tergabung otomatis!).')
    : ('Terbaca <strong>' + rows.length + ' baris</strong> siap dipindai.');

  box.innerHTML =
    '<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
      '<div>' +
        '<div class="text-sm font-bold text-slate-900">' + escHtml(fileName) + '</div>' +
        '<div class="text-xs text-sky-700 mt-0.5">' + mergedNote + '</div>' +
        '<div class="text-[11px] text-slate-500 mt-0.5">Langkah aman: jalankan <strong>1. Simulasi Dry-Run</strong> dulu sebelum klik Eksekusi Import.</div>' +
      '</div>' +
      '<div class="flex gap-2 shrink-0">' +
        '<button onclick="runBulkImport(true)" class="h-9 px-3.5 rounded-lg border border-sky-300 bg-white hover:bg-sky-50 text-sky-700 text-xs font-semibold">1. Simulasi Dry-Run</button>' +
        '<button onclick="runBulkImport(false)" class="h-9 px-4 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">2. Eksekusi Import</button>' +
      '</div>' +
    '</div>' +
    '<div id="bulkResultAlert"></div>' +
    '<div class="overflow-x-auto border border-slate-200 rounded-xl"><table class="exim-table"><thead><tr>' +
      cols.map(function (c) { return '<th>' + escHtml(c) + '</th>'; }).join('') +
    '</tr></thead><tbody>' +
      rows.slice(0, 6).map(function (r) {
        return '<tr>' + cols.map(function (c) { return '<td class="text-xs">' + escHtml(r[c]) + '</td>'; }).join('') + '</tr>';
      }).join('') +
    '</tbody></table></div>';
}

async function runBulkImport(dryRun) {
  if (!_uploadedParsedRows.length) return showToast('Pilih file template terlebih dahulu.', 'warning');
  const modul = document.getElementById('bulkModulSelect').value;
  showToast(dryRun ? 'Menjalankan simulasi Dry-Run...' : 'Menyimpan data batch ke Spreadsheet...', 'info');
  const res = await ApiClient.call('bulkImportTemplate', { modul: modul, rows: _uploadedParsedRows, dryRun: dryRun });
  if (!res.success) return showToast(res.message, 'error');
  const d = res.data || {};
  const alertEl = document.getElementById('bulkResultAlert');
  if (alertEl) {
    alertEl.innerHTML =
      '<div class="p-3.5 rounded-xl ' + (dryRun ? 'bg-amber-50 border border-amber-200 text-amber-900' : 'bg-emerald-50 border border-emerald-200 text-emerald-900') + ' text-xs">' +
        '<div class="font-bold mb-1">' + (dryRun ? 'Hasil Simulasi Dry-Run (Belum ditulis):' : 'Import Massal Berhasil Diterapkan:') + '</div>' +
        'Baru: <strong>' + (d.inserted || 0) + '</strong> • Diperbarui: <strong>' + (d.updated || 0) + '</strong> • Dilewati: <strong>' + (d.skipped || 0) + '</strong>' +
      '</div>';
  }
  showToast(res.message, 'success');
  if (!dryRun) await refreshAllData(true);
}

async function submitScanTemplate() {
  const url = document.getElementById('deTplUrl').value.trim();
  const nama = document.getElementById('deTplNama').value.trim();
  const modul = document.getElementById('deTplModul').value;
  if (!url) return showToast('Masukkan URL/ID file template terlebih dahulu.', 'warning');
  const res = await ApiClient.call('de_scanAndSaveTemplate', { fileUrlOrId: url, nama: nama, modul: modul });
  if (!res.success) return showToast(res.message, 'error');
  showToast(res.message, 'success');
  await loadDocEngineData();
  renderDocEngineView();
}

function openGenerateFromTemplateDrawer(tplId) {
  const tpl = (_deCache.templates || []).find(function (t) { return t.id === tplId; });
  if (!tpl) return;
  const fieldsHtml = (tpl.bidang || []).map(function (f) {
    return '<div>' +
      '<label class="block text-xs font-semibold text-slate-700 mb-1">' + escHtml(f.label) + ' <code class="text-[10px] text-slate-400">{{' + escHtml(f.kunci) + '}}</code></label>' +
      (f.tipe === 'textarea'
        ? '<textarea name="' + escHtml(f.kunci) + '" rows="2" class="w-full rounded-lg border border-slate-200 text-sm p-2.5"></textarea>'
        : '<input name="' + escHtml(f.kunci) + '" type="' + (f.tipe === 'date' ? 'date' : (f.tipe === 'number' ? 'number' : 'text')) + '" class="w-full h-10 rounded-lg border border-slate-200 text-sm px-3" />') +
    '</div>';
  }).join('');

  openDrawer('GAS Doc Engine', 'Terbitkan: ' + tpl.nama,
    '<form id="deGenForm" class="space-y-3.5">' + fieldsHtml + '</form>',
    '<button type="button" onclick="closeDrawer()" class="h-10 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">Batal</button>' +
    '<button type="button" onclick="submitGenerateFromTemplate(\'' + escHtml(tpl.id) + '\')" class="h-10 px-5 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-semibold">Terbitkan PDF Ber-QR</button>'
  );
}

async function submitGenerateFromTemplate(tplId) {
  const form = document.getElementById('deGenForm');
  const fd = new FormData(form);
  const dataIsian = {};
  fd.forEach(function (v, k) { dataIsian[k] = v; });
  showToast('Merender salinan template & menghitung SHA-256...', 'info');
  const res = await ApiClient.call('de_generateFromTemplate', { templateId: tplId, dataIsian: dataIsian });
  if (!res.success) return showToast(res.message, 'error');
  closeDrawer();
  showToast(res.message, 'success');
  await loadDocEngineData();
  setDocEngineTab('reports');
}

async function runVerifyDocCode() {
  const kode = document.getElementById('deVerifInput').value.trim();
  const box = document.getElementById('deVerifResult');
  if (!kode) return showToast('Masukkan kode verifikasi.', 'warning');
  const res = await ApiClient.call('verifikasiDokumen', { kode: kode });
  if (!res.success) {
    box.innerHTML = '<div class="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">' + escHtml(res.message) + '</div>';
    return;
  }
  const d = res.data;
  box.innerHTML =
    '<div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5">' +
      '<div class="font-bold text-sm text-emerald-800 flex items-center gap-1.5"><i data-lucide="badge-check" class="w-4 h-4"></i> ' + escHtml(res.message) + '</div>' +
      '<div>Nomor: <strong>' + escHtml(d.nomor) + '</strong> (' + escHtml(d.modul) + ')</div>' +
      '<div>Status: <strong>' + escHtml(d.status) + '</strong> • Terbit: ' + escHtml(d.terbit) + '</div>' +
      '<div class="font-mono text-[10px] break-all text-emerald-700">SHA-256: ' + escHtml(d.hashPdf) + '</div>' +
    '</div>';
  lucide.createIcons();
}
