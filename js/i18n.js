/**
 * ============================================================================
 * I18N.JS — Bilingual Engine (Bahasa Indonesia / 中文) & Dark Mode Manager
 * ============================================================================
 * Catatan Arsitektur:
 * - Hanya menerjemahkan tampilan UI (label, judul, badge, placeholder, tombol).
 * - Nilai enum di Google Sheets tetap konsisten berbahasa Indonesia agar data
 *   antar-pengguna (ID & ZH) tidak pernah terpecah.
 * ============================================================================
 */

const EXIM_LANG_KEY = 'exim_lang_pref_v1';
const EXIM_THEME_KEY = 'exim_theme_pref_v1';

const I18N_DICT = {
  id: {
    // Brand & Auth
    app_title: 'Monitoring EXIM',
    app_subtitle: 'Pantau Import, Export & Subcont dalam Satu Tempat',
    brand_name: 'EXIM Monitor',
    brand_sub: 'Operasional & Bea Cukai',
    demo_mode_title: 'Mode Preview Lokal Aktif',
    demo_mode_desc: 'URL Backend GAS belum diisi di js/config.js. Klik salah satu peran di bawah untuk langsung mencoba seluruh fitur secara instan!',
    login_username_label: 'Username / Email',
    login_username_ph: 'owner / admin / finance / manajer',
    login_password_label: 'Password / PIN',
    login_password_ph: 'Masukkan password atau PIN',
    login_submit: 'Masuk ke Aplikasi',
    login_verifying: 'Memverifikasi...',
    rbac_title: 'Hak Akses Pengguna (RBAC)',
    rbac_desc_owner: 'Owner',
    rbac_desc_owner_txt: 'super user akses penuh,',
    rbac_desc_admin: 'Admin',
    rbac_desc_admin_txt: 'kelola operasional & dokumen,',
    rbac_desc_finance: 'Finance',
    rbac_desc_finance_txt: 'input Inv EMKL, Due Date, pembayaran & Premi Subcont,',
    rbac_desc_manajer: 'Manajer',
    rbac_desc_manajer_txt: 'pantau kinerja & terima notifikasi WA otomatis.',

    // Sidebar & Navigation
    nav_dashboard: 'Dashboard',
    nav_import: 'Import',
    nav_export: 'Export',
    nav_finance: 'Finance EMKL',
    nav_subcont: 'Subcont',
    nav_docengine: 'Report & Template',
    nav_settings: 'Pengaturan & WA',
    nav_more: 'Lainnya',
    logout: 'Keluar',
    logout_account: 'Keluar Akun',

    // Topbar
    title_dashboard: 'Dashboard EXIM',
    title_import: 'Monitoring Import',
    title_export: 'Monitoring Export',
    title_finance: 'Finance — Tagihan EMKL',
    title_subcont: 'Monitoring Subcont & SKEP BC',
    title_docengine: 'Report Resmi & Import Template',
    title_settings: 'Pengaturan, WhatsApp & Migrasi',
    status_synced: 'Tersinkron',
    status_syncing: 'Menyinkronkan...',
    status_preview: 'Preview Lokal',
    global_search_ph: 'Cari cepat PO, Invoice, BL, Kontainer, SKEP...',
    btn_sync: 'Sync',
    tip_sync: 'Segarkan Data',
    tip_alerts: 'Peringatan Aktif',
    tip_dark_mode: 'Ubah Mode Gelap / Terang',
    tip_language: 'Ubah Bahasa (Indonesia / Mandarin)',

    // Dashboard
    kpi_import_total: 'Import Total',
    kpi_export_total: 'Export Total',
    kpi_subcont_active: 'Kontrak Subcont Aktif',
    kpi_emkl_unpaid: 'EMKL Belum Dibayar',
    kpi_jaminan: 'Jaminan',
    kpi_premi: 'Premi',
    kpi_no_overdue: 'Tidak ada Overdue',
    kpi_overdue_due: 'Lewat Due Date',
    alert_skep_title: 'Peringatan SKEP BC ≤',
    alert_days: 'Hari',
    alert_emkl_title: 'Tagihan EMKL Lewat Due Date',
    btn_view_all: 'Lihat Semua →',
    btn_update_finance: 'Update Finance →',
    alert_skep_safe: 'Semua jatuh tempo SKEP BC aman terkendali!',
    alert_emkl_safe: 'Tidak ada tagihan EMKL yang melewati Due Date!',
    chart_ship_title: 'Jumlah Shipment per Bulan',
    chart_ship_sub: 'Perbandingan volume Import vs Export',
    chart_cost_title: 'Tren Biaya Import',
    chart_cost_sub: 'Perbandingan China Cost vs Indonesia Cost',
    chart_subcont_title: 'Rasio Status Subcont (7 Tahap)',
    chart_subcont_sub: 'Distribusi kontrak subcont dari Proses KK s.d. Selesai',
    chart_emkl_title: 'Rasio Pembayaran EMKL',
    chart_emkl_sub: 'Status pelunasan invoice vendor EMKL (Import & Export)',
    emkl_paid: 'Sudah Dibayar',
    emkl_before_due: 'Belum Jatuh Tempo',
    emkl_past_due: 'Lewat Due Date',

    // Common buttons & labels
    btn_import_excel: 'Import Excel',
    btn_excel: 'Excel',
    btn_pdf: 'PDF',
    btn_add_import: 'Tambah Import',
    btn_add_export: 'Tambah Export',
    btn_add_subcont: 'Tambah Subcont',
    btn_download_emkl_excel: 'Unduh Excel EMKL',
    btn_cancel: 'Batal',
    btn_close: 'Tutup',
    btn_save: 'Simpan',
    btn_edit: 'Edit',
    btn_delete: 'Hapus',
    btn_detail: 'Detail',
    btn_set_today: 'Set Hari Ini',
    btn_yes_delete: 'Ya, Hapus',
    data_unit: 'data',
    contract_unit: 'kontrak',
    all_status: 'Semua Status',
    all_port: 'Semua Port',
    all_emkl: 'Semua EMKL',
    filter_overdue_due: 'Overdue (Lewat Due Date)',
    filter_unpaid: 'Belum Dibayar',
    filter_paid: 'Sudah Dibayar',
    filter_all: 'Semua',
    read_only: 'Read-Only',
    finance_only: 'Khusus Finance',
    not_set: 'Belum diset',

    // Import View
    mod_import: 'Modul Import',
    imp_search_ph: 'Cari Invoice, BL/AWB, Supplier, Kontainer, No Aju...',
    imp_po_ph: 'Filter Nomor PO...',
    th_id_status: 'ID & Status',
    th_supplier_inv: 'Supplier & Invoice',
    th_multi_po: 'Multi-PO',
    th_bl_vessel: 'BL / Vessel / Kontainer',
    th_port_arrival: 'Port & Kedatangan',
    th_cost_cn_id: 'Biaya (CN / ID)',
    th_emkl_finance: 'EMKL & Finance',
    th_bc_doc: 'BC Dokumen',
    th_action: 'Aksi',
    imp_empty: 'Tidak ada data Import sesuai filter.',
    btn_input_emkl: 'Input Inv EMKL',
    btn_pay_emkl: 'Bayar EMKL',
    btn_quick_arrival: 'Quick Update Kedatangan',
    form_import_kicker: 'Formulir Operasional Import',
    form_import_add: 'Tambah Data Import Baru',
    form_import_edit: 'Edit Import',
    form_import_save: 'Simpan Data Import',
    form_finance_inv_save: 'Simpan Invoice EMKL & Due Date',
    finance_restrict_banner: 'Mode Finance: Anda hanya dapat mengisi/mengubah Nomor Invoice EMKL, Tanggal Invoice EMKL, dan Due Date Pembayaran. Kolom lainnya hanya dapat diubah oleh Admin / Owner.',
    due_date_label: 'Due Date Pembayaran EMKL',
    due_date_hint: '(Acuan alert WA jika lewat Due Date)',
    tgl_inv_emkl_label: 'Tanggal Invoice EMKL',

    // Export View
    mod_export: 'Modul Export',
    exp_search_ph: 'Cari PO, Invoice, Customer, Brand, BL, Kontainer, No Aju...',
    th_inv_cust_brand: 'Invoice, Customer & Brand',
    th_bl_ctr: 'BL & Multi-Kontainer',
    th_vessel_route: 'Vessel & POL → POD',
    th_exp_schedule: 'Jadwal Export',
    exp_empty: 'Tidak ada data Export sesuai filter.',
    form_export_kicker: 'Formulir Operasional Export',
    form_export_add: 'Tambah Data Export Baru',
    form_export_edit: 'Edit Export',
    form_export_save: 'Simpan Data Export',

    // Finance View
    mod_finance: 'Modul Finance',
    fin_sub: 'Pemantauan Due Date & Remark Pembayaran Tagihan EMKL',
    fin_search_ph: 'Cari EMKL, Inv EMKL, Invoice...',
    th_mod_ref: 'Modul & Ref',
    th_emkl_name: 'Nama EMKL',
    th_inv_emkl_date: 'Invoice EMKL & Tanggal',
    th_due_date_status: 'Due Date & Status',
    th_pay_status: 'Status Bayar',
    th_pay_remark: 'Tgl Bayar & Remark Finance',
    fin_kpi_unpaid: 'Belum Dibayar',
    fin_kpi_overdue: 'Lewat Due Date (Alert WA)',
    fin_kpi_paid: 'Sudah Dibayar (Lunas)',
    fin_empty: 'Tidak ada data tagihan EMKL pada filter ini.',
    btn_update_pay: 'Update Bayar',
    fin_drawer_kicker: 'Finance — Tagihan EMKL',
    fin_drawer_title: 'Update Invoice, Due Date & Pembayaran EMKL',
    fin_save_btn: 'Simpan Status & Data EMKL',

    // Subcont View
    mod_subcont: 'Modul Subcont',
    sub_pipeline_title: 'Pipeline 7-Tahap Subcont',
    sub_show_all: 'Tampilkan Semua',
    sub_search_ph: 'Cari Kontrak Kerja, PO, Penerima Subcont, No SKEP BC, No BPJ...',
    sub_skep_btn: 'SKEP Jatuh Tempo ≤ 14 Hari',
    th_id_contract: 'ID & Kontrak Kerja',
    th_receiver_job: 'Penerima & Pekerjaan',
    th_jaminan_premi: 'Nilai Jaminan & Premi',
    th_skep_due: 'SKEP BC & Jatuh Tempo',
    th_cb_bpj: 'Custombond & BPJ',
    th_status_7: 'Status 7-Tahap',
    th_withdraw: 'Penarikan & Ambil',
    sub_empty: 'Tidak ada data Subcont sesuai filter.',
    form_subcont_kicker: 'Formulir Subcont & SKEP BC',
    form_subcont_add: 'Tambah Kontrak Subcont Baru',
    form_subcont_edit: 'Edit Subcont',
    form_subcont_save: 'Simpan Subcont',
    form_premi_save: 'Simpan Nilai Premi',
    nilai_jaminan_label: 'Nilai Jaminan (Rp)',
    nilai_premi_label: 'Nilai Premi (Rp)',
    nilai_premi_hint_admin: '(Diinput oleh Finance)',
    nilai_premi_hint_fin: '(Khusus Input Finance)',
    finance_subcont_banner: 'Mode Finance: Anda hanya dapat mengisi atau mengubah kolom Nilai Premi (Rp). Kolom kontrak lainnya hanya dapat diubah oleh Admin / Owner.',
    btn_input_premi: 'Input Premi',
    stage_of: 'Tahap',

    // Doc Engine & Settings
    de_title: 'Pusat Report Resmi & Import Template',
    de_sub: 'Unduh laporan resmi ber-nomor & QR verifikasi HMAC, kelola template Google Docs/Sheets, serta upload template Excel untuk import data massal.',
    de_tab_reports: '1. Download Report & Template Excel',
    de_tab_upload: '2. Upload Template & Bulk Import',
    de_tab_templates: '3. Template Scanner ({{...}}) & QR',
    de_tab_verify: '4. Verifikasi Kode QR',
    set_title: 'Pengaturan, WhatsApp & Migrasi Database',
    set_sub: 'Kelola Fonnte API (Script Properties), jadwal trigger 08:00 WIB, Master Data, Pengguna, dan Migrasi Spreadsheet.',
    set_secure_badge: 'Script Properties Aman',
    set_tab_wa: 'Notifikasi WhatsApp',
    set_tab_master: 'Master Data',
    set_tab_users: 'Manajemen Pengguna',
    set_tab_migrasi: 'Migrasi Database',

    // Status Badges & Overdue phrases
    st_persiapan: 'Persiapan',
    st_on_vessel: 'On Vessel',
    st_tiba_port: 'Tiba di Port',
    st_tiba_pabrik: 'Tiba di Pabrik',
    st_belum_export: 'Belum Export',
    st_sudah_export: 'Sudah Export',
    st_tiba_pod: 'Tiba di POD',
    st_lunas: 'Lunas',
    st_belum_bayar: 'Belum Bayar',
    st_overdue_short: 'Lewat',
    st_hari: 'Hari',
    st_h_short: 'h',
    st_due_today: 'Jatuh Tempo Hari Ini',
    st_safe: 'Aman',
    st_done: 'Selesai',

    // Subcont 7 stages display
    sub_stage_0: 'Proses KK',
    sub_stage_1: 'Penelitian BC',
    sub_stage_2: 'Proses BPJ',
    sub_stage_3: 'Running',
    sub_stage_4: 'Siap Tarik Jaminan',
    sub_stage_5: 'Proses Tarik Jaminan',
    sub_stage_6: 'Selesai',

    // Modals & Alerts
    modal_alerts_title: 'Pusat Peringatan Aktif',
    modal_delete_title: 'Konfirmasi Hapus Data',
    modal_more_title: 'Menu Lainnya'
  },

  zh: {
    // Brand & Auth
    app_title: 'EXIM 进出口监控系统',
    app_subtitle: '一站式监控进口、出口与外发加工 (Subcont)',
    brand_name: 'EXIM 监控',
    brand_sub: '运营与海关管理',
    demo_mode_title: '本地预览模式已启用',
    demo_mode_desc: 'js/config.js 中尚未填写 GAS 后端链接。点击下方任一角色即可立即体验全部功能！',
    login_username_label: '用户名 / 邮箱',
    login_username_ph: 'owner / admin / finance / manajer',
    login_password_label: '密码 / PIN',
    login_password_ph: '请输入密码或 PIN 码',
    login_submit: '登录系统',
    login_verifying: '正在验证...',
    rbac_title: '用户权限体系 (RBAC)',
    rbac_desc_owner: 'Owner (超级管理员)',
    rbac_desc_owner_txt: '拥有系统全部最高权限，',
    rbac_desc_admin: 'Admin (运营管理员)',
    rbac_desc_admin_txt: '负责运营与报关单证管理，',
    rbac_desc_finance: 'Finance (财务)',
    rbac_desc_finance_txt: '负责录入清关发票、付款到期日、付款状态及外发保费，',
    rbac_desc_manajer: 'Manajer (经理)',
    rbac_desc_manajer_txt: '监控整体进度并接收 WhatsApp 自动提醒。',

    // Sidebar & Navigation
    nav_dashboard: '仪表盘',
    nav_import: '进口监控',
    nav_export: '出口监控',
    nav_finance: 'EMKL 财务',
    nav_subcont: '外发加工',
    nav_docengine: '报表与模板',
    nav_settings: '设置与 WA',
    nav_more: '更多',
    logout: '退出',
    logout_account: '退出账号',

    // Topbar
    title_dashboard: 'EXIM 总览仪表盘',
    title_import: '进口运营监控',
    title_export: '出口运营监控',
    title_finance: '财务 — EMKL 清关账单',
    title_subcont: '外发加工与海关批文 (SKEP BC)',
    title_docengine: '正式报表与 Excel 模板导入',
    title_settings: '系统设置、WhatsApp 与数据迁移',
    status_synced: '已同步',
    status_syncing: '同步中...',
    status_preview: '本地预览',
    global_search_ph: '快速搜索 PO、发票号、提单、柜号、SKEP...',
    btn_sync: '同步',
    tip_sync: '刷新数据',
    tip_alerts: '当前预警',
    tip_dark_mode: '切换深色 / 浅色模式',
    tip_language: '切换语言 (印尼语 / 中文)',

    // Dashboard
    kpi_import_total: '进口总数',
    kpi_export_total: '出口总数',
    kpi_subcont_active: '进行中外发合同',
    kpi_emkl_unpaid: '未付 EMKL 账单',
    kpi_jaminan: '保证金',
    kpi_premi: '保费',
    kpi_no_overdue: '无逾期账单',
    kpi_overdue_due: '已超到期日',
    alert_skep_title: '海关 SKEP BC 到期预警 ≤',
    alert_days: '天',
    alert_emkl_title: 'EMKL 账单已超付款到期日',
    btn_view_all: '查看全部 →',
    btn_update_finance: '前往财务更新 →',
    alert_skep_safe: '所有 SKEP BC 到期日均处于安全范围内！',
    alert_emkl_safe: '暂无超过付款到期日的 EMKL 账单！',
    chart_ship_title: '每月出货量统计',
    chart_ship_sub: '进口与出口单量对比',
    chart_cost_title: '进口费用趋势',
    chart_cost_sub: '中国端费用 vs 印尼端费用对比',
    chart_subcont_title: '外发加工 7 阶段状态分布',
    chart_subcont_sub: '从合同处理到完工的进度分布',
    chart_emkl_title: 'EMKL 付款比例',
    chart_emkl_sub: '进口与出口 EMKL 供应商发票结清情况',
    emkl_paid: '已付款',
    emkl_before_due: '未到期',
    emkl_past_due: '已超到期日',

    // Common buttons & labels
    btn_import_excel: '导入 Excel',
    btn_excel: '导出 Excel',
    btn_pdf: '打印 PDF',
    btn_add_import: '新增进口',
    btn_add_export: '新增出口',
    btn_add_subcont: '新增外发合同',
    btn_download_emkl_excel: '下载 EMKL Excel',
    btn_cancel: '取消',
    btn_close: '关闭',
    btn_save: '保存',
    btn_edit: '编辑',
    btn_delete: '删除',
    btn_detail: '详情',
    btn_set_today: '设为今天',
    btn_yes_delete: '确认删除',
    data_unit: '条记录',
    contract_unit: '份合同',
    all_status: '全部状态',
    all_port: '全部港口',
    all_emkl: '全部 EMKL',
    filter_overdue_due: '已超到期日 (Overdue)',
    filter_unpaid: '未付款',
    filter_paid: '已付款',
    filter_all: '全部',
    read_only: '只读',
    finance_only: '仅限财务',
    not_set: '未设置',

    // Import View
    mod_import: '进口模块',
    imp_search_ph: '搜索发票号、提单/空运单、供应商、柜号、报关号...',
    imp_po_ph: '按 PO 号筛选...',
    th_id_status: '编号与状态',
    th_supplier_inv: '供应商与发票',
    th_multi_po: '多 PO 列表',
    th_bl_vessel: '提单 / 船名 / 柜号',
    th_port_arrival: '港口与到货进度',
    th_cost_cn_id: '费用 (中国 / 印尼)',
    th_emkl_finance: 'EMKL 与财务',
    th_bc_doc: '海关单证',
    th_action: '操作',
    imp_empty: '没有符合筛选条件的进口数据。',
    btn_input_emkl: '录入清关发票',
    btn_pay_emkl: '付款更新',
    btn_quick_arrival: '快捷更新到货',
    form_import_kicker: '进口运营表单',
    form_import_add: '新增进口记录',
    form_import_edit: '编辑进口',
    form_import_save: '保存进口数据',
    form_finance_inv_save: '保存 EMKL 发票与到期日',
    finance_restrict_banner: '财务模式：您仅可填写/修改 EMKL 发票号、EMKL 发票日期及付款到期日 (Due Date)。其余运营字段仅限 Admin / Owner 修改。',
    due_date_label: 'EMKL 付款到期日 (Due Date)',
    due_date_hint: '(超过此到期日将触发 WhatsApp 提醒)',
    tgl_inv_emkl_label: 'EMKL 发票日期',

    // Export View
    mod_export: '出口模块',
    exp_search_ph: '搜索 PO、发票、客户、品牌、提单、柜号、报关号...',
    th_inv_cust_brand: '发票、客户与品牌',
    th_bl_ctr: '提单与多柜号',
    th_vessel_route: '船名与起运港 → 目的港',
    th_exp_schedule: '出口排期',
    exp_empty: '没有符合筛选条件的出口数据。',
    form_export_kicker: '出口运营表单',
    form_export_add: '新增出口记录',
    form_export_edit: '编辑出口',
    form_export_save: '保存出口数据',

    // Finance View
    mod_finance: '财务模块',
    fin_sub: '监控 EMKL 清关账单付款到期日与财务备注',
    fin_search_ph: '搜索 EMKL、清关发票、出货发票...',
    th_mod_ref: '模块与单号',
    th_emkl_name: 'EMKL 名称',
    th_inv_emkl_date: 'EMKL 发票与日期',
    th_due_date_status: '付款到期日与状态',
    th_pay_status: '付款状态',
    th_pay_remark: '付款日期与财务备注',
    fin_kpi_unpaid: '未付款账单',
    fin_kpi_overdue: '已超到期日 (WA 预警)',
    fin_kpi_paid: '已结清 (Lunas)',
    fin_empty: '当前筛选条件下暂无 EMKL 账单数据。',
    btn_update_pay: '更新付款',
    fin_drawer_kicker: '财务 — EMKL 账单',
    fin_drawer_title: '更新 EMKL 发票、到期日与付款状态',
    fin_save_btn: '保存付款与 EMKL 数据',

    // Subcont View
    mod_subcont: '外发加工模块',
    sub_pipeline_title: '外发加工 7 阶段流程进度',
    sub_show_all: '显示全部',
    sub_search_ph: '搜索加工合同、PO、外发商、SKEP BC 批文号、BPJ 号...',
    sub_skep_btn: 'SKEP 到期 ≤ 14 天',
    th_id_contract: '编号与加工合同',
    th_receiver_job: '外发商与加工内容',
    th_jaminan_premi: '保证金与保费',
    th_skep_due: 'SKEP BC 与到期日',
    th_cb_bpj: '保函与 BPJ',
    th_status_7: '7 阶段状态',
    th_withdraw: '退保与领取日期',
    sub_empty: '没有符合筛选条件的外发合同数据。',
    form_subcont_kicker: '外发加工与 SKEP BC 表单',
    form_subcont_add: '新增外发加工合同',
    form_subcont_edit: '编辑外发合同',
    form_subcont_save: '保存外发数据',
    form_premi_save: '保存保费金额',
    nilai_jaminan_label: '保证金金额 (Rp)',
    nilai_premi_label: '保费金额 (Rp)',
    nilai_premi_hint_admin: '(由财务账号录入)',
    nilai_premi_hint_fin: '(财务专属录入)',
    finance_subcont_banner: '财务模式：您仅可填写或修改“保费金额 (Nilai Premi)”。其余合同字段仅限 Admin / Owner 修改。',
    btn_input_premi: '录入保费',
    stage_of: '阶段',

    // Doc Engine & Settings
    de_title: '正式报表中心与模板导入',
    de_sub: '签发带编号与 HMAC 二维码防伪的正式报告，管理 Google 文档模板，并支持 Excel 批量上传导入。',
    de_tab_reports: '1. 下载报表与 Excel 模板',
    de_tab_upload: '2. 上传模板与批量导入',
    de_tab_templates: '3. 模板扫描 ({{...}}) 与二维码',
    de_tab_verify: '4. 二维码防伪验证',
    set_title: '系统设置、WhatsApp 与数据库迁移',
    set_sub: '管理 Fonnte API (Script Properties)、每日 08:00 定时任务、基础数据、用户权限与表格迁移。',
    set_secure_badge: 'Script Properties 安全保护',
    set_tab_wa: 'WhatsApp 通知',
    set_tab_master: '基础数据',
    set_tab_users: '用户管理',
    set_tab_migrasi: '数据库迁移',

    // Status Badges & Overdue phrases
    st_persiapan: '准备中',
    st_on_vessel: '海运中',
    st_tiba_port: '已到港',
    st_tiba_pabrik: '已到厂',
    st_belum_export: '未出口',
    st_sudah_export: '已出口',
    st_tiba_pod: '已到目的港',
    st_lunas: '已结清',
    st_belum_bayar: '未付款',
    st_overdue_short: '逾期',
    st_hari: '天',
    st_h_short: '天',
    st_due_today: '今日到期',
    st_safe: '正常',
    st_done: '已完成',

    // Subcont 7 stages display
    sub_stage_0: '1. 合同处理 (Proses KK)',
    sub_stage_1: '2. 海关审核 (Penelitian BC)',
    sub_stage_2: '3. 办理 BPJ (Proses BPJ)',
    sub_stage_3: '4. 执行中 (Running)',
    sub_stage_4: '5. 待退保证金 (Siap Tarik)',
    sub_stage_5: '6. 退保办理中 (Proses Tarik)',
    sub_stage_6: '7. 已完成 (Selesai)',

    // Modals & Alerts
    modal_alerts_title: '当前活动预警中心',
    modal_delete_title: '确认删除数据',
    modal_more_title: '更多菜单'
  }
};

function getLang() {
  const saved = localStorage.getItem(EXIM_LANG_KEY);
  return saved === 'zh' ? 'zh' : 'id';
}

function t(key) {
  const lang = getLang();
  return (I18N_DICT[lang] && I18N_DICT[lang][key]) || (I18N_DICT.id && I18N_DICT.id[key]) || key;
}

function tStatus(val) {
  const map = {
    'Persiapan': 'st_persiapan',
    'On Vessel': 'st_on_vessel',
    'Tiba di Port': 'st_tiba_port',
    'Tiba di Pabrik': 'st_tiba_pabrik',
    'Belum Export': 'st_belum_export',
    'Sudah Export': 'st_sudah_export',
    'Tiba di POD': 'st_tiba_pod',
    'Sudah Dibayar': 'emkl_paid',
    'Belum Dibayar': 'filter_unpaid'
  };
  return map[val] ? t(map[val]) : val;
}

function tSubcontStage(stageVal) {
  const idx = (typeof SUBCONT_STAGES !== 'undefined') ? SUBCONT_STAGES.indexOf(stageVal) : -1;
  if (idx === -1) return stageVal;
  return t('sub_stage_' + idx);
}

function isDarkMode() {
  return document.documentElement.classList.contains('dark');
}

function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', !!dark);
  localStorage.setItem(EXIM_THEME_KEY, dark ? 'dark' : 'light');
  updateThemeToggleButtons();
  // Re-render charts jika sudah ada agar warna grid & label ikut tema gelap/terang
  if (typeof APP_STATE !== 'undefined' && APP_STATE.charts) {
    Object.keys(APP_STATE.charts).forEach(function (k) {
      if (APP_STATE.charts[k]) {
        APP_STATE.charts[k].destroy();
        delete APP_STATE.charts[k];
      }
    });
    if (APP_STATE.currentView === 'dashboard' && typeof renderDashboardView === 'function' && APP_STATE.user) {
      renderDashboardView();
    }
  }
}

function toggleDarkMode() {
  applyTheme(!isDarkMode());
}

function initTheme() {
  const saved = localStorage.getItem(EXIM_THEME_KEY);
  const dark = saved === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  updateThemeToggleButtons();
}

function updateThemeToggleButtons() {
  const dark = isDarkMode();
  document.querySelectorAll('.theme-toggle-btn').forEach(function (btn) {
    btn.innerHTML = dark
      ? '<i data-lucide="sun" class="w-4 h-4 text-amber-400"></i>'
      : '<i data-lucide="moon" class="w-4 h-4 text-slate-600"></i>';
    btn.title = t('tip_dark_mode');
  });
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function updateLangToggleButtons() {
  const lang = getLang();
  document.querySelectorAll('.lang-toggle-btn').forEach(function (btn) {
    btn.innerHTML =
      '<span class="' + (lang === 'id' ? 'font-extrabold text-sky-600 dark:text-sky-400' : 'opacity-55') + '">ID</span>' +
      '<span class="opacity-40 mx-0.5">/</span>' +
      '<span class="' + (lang === 'zh' ? 'font-extrabold text-sky-600 dark:text-sky-400' : 'opacity-55') + '">中文</span>';
    btn.title = t('tip_language');
  });
}

function applyStaticTranslations() {
  document.documentElement.lang = getLang() === 'zh' ? 'zh-CN' : 'id';
  document.querySelectorAll('[data-i18n]').forEach(function (el) {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = t(k);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
    const k = el.getAttribute('data-i18n-placeholder');
    if (k) el.setAttribute('placeholder', t(k));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
    const k = el.getAttribute('data-i18n-title');
    if (k) el.setAttribute('title', t(k));
  });
  updateLangToggleButtons();
  updateThemeToggleButtons();
}

function setLang(lang) {
  localStorage.setItem(EXIM_LANG_KEY, lang === 'zh' ? 'zh' : 'id');
  applyStaticTranslations();
  if (typeof APP_STATE !== 'undefined' && APP_STATE.user) {
    if (typeof updateTopPageTitle === 'function') updateTopPageTitle(APP_STATE.currentView);
    if (typeof renderCurrentView === 'function') renderCurrentView();
  }
}

function toggleLang() {
  setLang(getLang() === 'zh' ? 'id' : 'zh');
}
