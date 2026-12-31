// app-core.js - Core state, storage (localStorage + IndexedDB), helpers, theme, PIN, exports, and SW registration

const DB_KEY = 'kasir_retail_offline_v1';
const IDB_NAME = 'kasir_retail_offline_db';
const IDB_STORE = 'state';

function defaultState() {
  return {
    settings: {
      storeName: 'NEXORA',
      phone: '0812-0000-0000',
      address: 'Jl. Contoh No. 123',
      cashierName: 'Kasir 1',
      pinEnabled: false,
      ownerPin: '1234',
      allowNegativeStock: false,
      paperWidth: '58',
      templateStyle: 'standard',
      headerText: 'Terima kasih telah berbelanja!',
      footerText: 'Barang yang sudah dibeli tidak dapat ditukar.',
      showHeader: true,
      showFooter: true,
      showCashier: true,
      showBarcode: true,
      showDiscount: true,
      showStatus: true,
      darkTheme: false,
      logo: '',
      showLogo: true,
      receiptFont: 'monospace',
      customFontData: '',
      customFontName: '',
      isConfigured: false
    },
    categories: ['Makanan', 'Minuman', 'Sembako', 'ATK', 'Lainnya'],
    products: [],
    suppliers: [],
    purchases: [],
    transactions: [],
    mutations: [],
    shifts: [],
    activeShift: null,
    heldOrders: []
  };
}

let state = loadState();
let ownerUnlocked = false;
let pendingOwnerCallback = null;

function loadState() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const def = defaultState();
    return {
      ...def,
      ...parsed,
      settings: { ...def.settings, ...(parsed.settings || {}) }
    };
  } catch (e) {
    console.error('Gagal memuat state:', e);
    return defaultState();
  }
}

function saveState() {
  try {
    const json = JSON.stringify(state);
    localStorage.setItem(DB_KEY, json);
    mirrorToIDB(json);
  } catch (e) {
    console.error('Gagal menyimpan state:', e);
    showToast('Gagal menyimpan data (memori penuh?)');
  }
}

function mirrorToIDB(jsonStr) {
  if (!('indexedDB' in window)) return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(jsonStr, 'backup');
    };
  } catch (_) {}
}

// Helpers
function formatRp(num) {
  const n = Math.round(Number(num) || 0);
  const sign = n < 0 ? '-' : '';
  return sign + 'Rp ' + Math.abs(n).toLocaleString('id-ID');
}

function parseRpInput(val) {
  return Number(String(val ?? '').replace(/\D/g, '')) || 0;
}

function formatRpInput(el) {
  if (!el) return;
  const num = parseRpInput(el.value);
  el.value = num > 0 ? num.toLocaleString('id-ID') : '';
}

function uid(prefix = 'id') {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowISO() {
  return new Date().toISOString();
}

function formatDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// Modal controls
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

// Theme
function applyTheme() {
  const isDark = !!state.settings.darkTheme;
  document.body.classList.toggle('dark', isDark);
  const btn = document.getElementById('themeBtn');
  if (btn) {
    btn.innerHTML = isDark
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }
}

function toggleTheme() {
  state.settings.darkTheme = !state.settings.darkTheme;
  saveState();
  applyTheme();
}

// Owner PIN Lock
function updateOwnerLockUI() {
  const btn = document.getElementById('ownerLockBtn');
  if (!btn) return;
  if (!state.settings.pinEnabled) {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = 'inline-flex';
  btn.textContent = ownerUnlocked ? '🔓 Owner' : '🔒 Owner';
}

function requireOwner(callback) {
  if (!state.settings.pinEnabled || ownerUnlocked) {
    callback();
    return;
  }
  pendingOwnerCallback = callback;
  const inp = document.getElementById('pinInput');
  const err = document.getElementById('pinError');
  if (inp) inp.value = '';
  if (err) err.style.display = 'none';
  openModal('pinModal');
  setTimeout(() => inp && inp.focus(), 100);
}

function verifyPin() {
  const inp = document.getElementById('pinInput');
  const err = document.getElementById('pinError');
  const val = inp ? inp.value.trim() : '';
  if (val === (state.settings.ownerPin || '1234')) {
    ownerUnlocked = true;
    closeModal('pinModal');
    updateOwnerLockUI();
    showToast('Akses Owner dibuka');
    if (typeof pendingOwnerCallback === 'function') {
      const cb = pendingOwnerCallback;
      pendingOwnerCallback = null;
      cb();
    }
  } else {
    if (err) err.style.display = 'block';
  }
}

function toggleOwnerLock() {
  if (!state.settings.pinEnabled) return;
  if (ownerUnlocked) {
    ownerUnlocked = false;
    updateOwnerLockUI();
    showToast('Akses Owner dikunci');
  } else {
    requireOwner(() => {});
  }
}

function toggleSideMenu() {
  document.getElementById('sideMenuBackdrop')?.classList.toggle('open');
  document.getElementById('sideMenuDrawer')?.classList.toggle('open');
}

function closeSideMenu() {
  document.getElementById('sideMenuBackdrop')?.classList.remove('open');
  document.getElementById('sideMenuDrawer')?.classList.remove('open');
}

// Page Navigation
function switchPage(page) {
  try { sessionStorage.setItem('nexora_last_page', page); } catch (_) {}
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-btn, .side-nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.page === page);
  });

  if (page === 'beranda' && typeof renderDashboard === 'function') renderDashboard();
  if (page === 'stok' && typeof renderStokOnlyPage === 'function') renderStokOnlyPage();
  if (page === 'laporan' && typeof renderReport === 'function') renderReport();
  if (page === 'barang') {
    if (typeof switchBarangSub === 'function') switchBarangSub('barang');
    else if (typeof renderProductsList === 'function') renderProductsList();
  }
  if (page === 'struk' && typeof renderTransactions === 'function') renderTransactions();
  if (page === 'atur' && typeof loadSettingsForm === 'function') loadSettingsForm();
  if (page === 'pelanggan' && typeof renderCustomersPage === 'function') renderCustomersPage();
  if (page === 'kasbank' && typeof renderKasBankPage === 'function') renderKasBankPage();
}

// File Download & CSV Exports
function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportProductsCSV() {
  const header = ['ID', 'Nama', 'Kategori', 'Barcode', 'Satuan', 'HargaBeli', 'HargaJual', 'Stok', 'MinStok', 'Expired'];
  const rows = state.products.map(p => [
    p.id, p.name, p.category, p.barcode || '', p.unit || 'pcs',
    p.cost || 0, p.sell || 0, p.stock || 0, p.minStock || 0, p.expired || ''
  ]);
  const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadFile(`produk_${todayStr()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('CSV Produk berhasil diunduh');
}

function downloadProductCsvTemplate() {
  const csv = 'Nama,Kategori,Barcode,Satuan,HargaBeli,HargaJual,Stok,MinStok,Expired\n"Contoh Teh Botol","Minuman","8991234567890","pcs",3000,5000,24,5,"2027-12-31"';
  downloadFile('template_produk.csv', csv, 'text/csv;charset=utf-8');
  showToast('Template CSV diunduh');
}

function exportTransactionsCSV() {
  const header = ['ID', 'Tanggal', 'Kasir', 'Pelanggan', 'Metode', 'Status', 'Subtotal', 'Diskon', 'Total', 'Terbayar'];
  const rows = state.transactions.map(t => [
    t.id, t.date, t.cashier || '', t.customerName || 'Umum',
    t.paymentMethod, t.status, t.subtotal, t.discount || 0, t.total, t.paidAmount || 0
  ]);
  const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadFile(`transaksi_${todayStr()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('CSV Transaksi berhasil diunduh');
}

function exportBelanjaCSV() {
  const header = ['ID', 'Tanggal', 'Supplier', 'Metode', 'Status', 'Total', 'Terbayar', 'JatuhTempo', 'Catatan'];
  const rows = state.purchases.map(p => [
    p.id, p.date, p.supplierName || '', p.payMethod, p.status,
    p.total, p.paidAmount || 0, p.dueDate || '', p.note || ''
  ]);
  const csv = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  downloadFile(`belanja_supplier_${todayStr()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('CSV Belanja berhasil diunduh');
}

// PNG Icon Generator
function downloadIconPNG(size = 192) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, size, size);

  const finalize = () => {
    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `icon-${size}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`icon-${size}.png diunduh`);
    }, 'image/png');
  };

  if (state.settings.logo) {
    const img = new Image();
    img.onload = () => {
      const pad = Math.round(size * 0.12);
      const box = size - pad * 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(pad, pad, box, box, size * 0.18);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, pad, box, box, size * 0.18);
      ctx.clip();
      ctx.drawImage(img, pad, pad, box, box);
      ctx.restore();
      finalize();
    };
    img.onerror = () => finalize();
    img.src = state.settings.logo;
    return;
  }

  // Fallback default POS badge
  const pad = size * 0.14;
  ctx.fillStyle = '#14b8a6';
  ctx.beginPath();
  ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, size * 0.18);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(size * 0.28)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POS', size / 2, size * 0.46);

  ctx.font = `600 ${Math.round(size * 0.1)}px sans-serif`;
  ctx.fillStyle = '#ccfbf1';
  ctx.fillText('OFFLINE', size / 2, size * 0.68);
  finalize();
}

// Service Worker Registration & Init
window.addEventListener('load', () => {
  applyTheme();
  updateOwnerLockUI();
  const hdr = document.getElementById('headerStoreName');
  if (hdr) hdr.textContent = state.settings.storeName || 'Kasir Retail Offline';

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(err => {
      console.warn('SW registration failed:', err);
    });
  }

  if (typeof initAppFeatures === 'function') {
    initAppFeatures();
  }
});
