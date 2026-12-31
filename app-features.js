// app-features.js - Dashboard, Reports, Shifts, Inventory, Suppliers, PO, POS, Receipts, Kasbon, Thermal Print, WA, Backup/Restore

let currentReportRange = 'today';
let currentTxFilter = 'all';
let posViewMode = 'grid';
let posActiveCat = 'Semua';
let cart = [];
let selectedPayMethod = 'cash';
let currentReceiptTxId = null;
let poDraftItems = [];
let btCharacteristic = null;
let scannerStream = null;
let scannerInterval = null;
let tempProdPhotoData = '';
let tempOnboardingLogo = '';

function initAppFeatures() {
  seedDemoProductsIfEmpty();
  populateCategorySelects();
  renderDashboard();
  renderProductsList();
  renderTransactions();
  loadSettingsForm();
  applyCustomFont();
  updateHeaderBrand();
  updateShiftBanner();
  updateKasbonBadge();
  checkOnboarding();
  updateBackupReminderBanner();
  const splash = document.getElementById('nexoraSplash');
  if (splash) {
    setTimeout(() => {
      splash.classList.add('hide');
      setTimeout(() => splash.remove(), 400);
    }, 900);
  }
  if (!window._nexoraUnloadBound) {
    window._nexoraUnloadBound = true;
    window.addEventListener('beforeunload', (e) => {
      if (typeof todayStr !== 'function') return;
      if (localStorage.getItem('nexora_last_backup_date') !== todayStr() && (state.transactions?.length || 0) > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    // Guard tombol Back di HP Android (aktif setelah sentuhan pertama agar tidak di-skip Chrome)
    try {
      const armBackGuard = () => {
        if (!history.state || !history.state.nexoraGuard) {
          history.pushState({ nexoraGuard: true }, '');
        }
      };
      armBackGuard();
      window.addEventListener('pointerdown', armBackGuard, { once: true });
      window.addEventListener('click', armBackGuard, { once: true });
      let lastBackTime = 0;
      window.addEventListener('popstate', () => {
        const openModalEl = document.querySelector('.modal-backdrop.open, .modal.open');
        if (openModalEl && openModalEl.id) {
          closeModal(openModalEl.id);
          history.pushState({ nexoraGuard: true }, '');
          return;
        }
        const posEl = document.getElementById('posOverlay');
        if (posEl && posEl.classList.contains('open')) {
          closePosMode();
          history.pushState({ nexoraGuard: true }, '');
          return;
        }
        const now = Date.now();
        if (now - lastBackTime < 2500) {
          history.back();
        } else {
          lastBackTime = now;
          showToast('Tekan Back sekali lagi untuk keluar (pastikan data sudah di-backup)');
          history.pushState({ nexoraGuard: true }, '');
        }
      });
    } catch (_) {}
  }
  try {
    const lastPage = sessionStorage.getItem('nexora_last_page');
    if (lastPage && lastPage !== 'beranda') switchPage(lastPage);
    if (sessionStorage.getItem('nexora_pos_open') === '1') openPosMode();
  } catch (_) {}

  // USB Barcode Scanner listener in POS mode
  let usbBuffer = '';
  let usbTimer = null;
  document.addEventListener('keydown', (e) => {
    const posOverlay = document.getElementById('posOverlay');
    if (!posOverlay || !posOverlay.classList.contains('open')) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

    if (e.key === 'Enter' && usbBuffer.length >= 3) {
      handleBarcodeScanned(usbBuffer.trim());
      usbBuffer = '';
      clearTimeout(usbTimer);
      return;
    }
    if (e.key.length === 1) {
      usbBuffer += e.key;
      clearTimeout(usbTimer);
      usbTimer = setTimeout(() => { usbBuffer = ''; }, 120);
    }
  });
}

// ================= DASHBOARD & REPORTS =================
function switchDashPane(pane) {
  const isSum = pane === 'summary';
  document.getElementById('dashSummaryPane').style.display = isSum ? 'block' : 'none';
  document.getElementById('dashReportPane').style.display = isSum ? 'none' : 'block';
  document.getElementById('btnDashSummary').className = isSum ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  document.getElementById('btnDashReport').className = !isSum ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  if (!isSum) renderReport();
}

function renderDashboard() {
  const today = todayStr();
  const todayTxs = state.transactions.filter(t => (t.date || '').slice(0, 10) === today);
  const omzet = todayTxs.reduce((s, t) => s + (t.total || 0), 0);
  const profit = todayTxs.reduce((s, t) => s + (t.profit || 0), 0);
  const kasbonTotal = state.transactions
    .filter(t => t.status === 'kasbon')
    .reduce((s, t) => s + Math.max(0, (t.total || 0) - (t.paidAmount || 0)), 0);
  const tempoTotal = state.purchases
    .filter(p => p.status === 'tempo')
    .reduce((s, p) => s + Math.max(0, (p.total || 0) - (p.paidAmount || 0)), 0);

  document.getElementById('dashOmzet').textContent = formatRp(omzet);
  document.getElementById('dashProfit').textContent = formatRp(profit);
  document.getElementById('dashTxCount').textContent = todayTxs.length;
  document.getElementById('dashKasbon').textContent = formatRp(kasbonTotal);
  document.getElementById('dashTempoTotal').textContent = formatRp(tempoTotal);

  // Dashboard Omzet chart (1d / 7d / 1m / 1y)
  const chartEl = document.getElementById('dashChart');
  const range = document.getElementById('dashChartRange')?.value || '7d';
  const titleEl = document.getElementById('dashChartTitle');
  const rangeTitles = { '1d': 'Grafik Omzet Hari Ini', '7d': 'Grafik Omzet 7 Hari Terakhir', '1m': 'Grafik Omzet 1 Bulan Terakhir', '1y': 'Grafik Omzet 1 Tahun Terakhir' };
  if (titleEl) titleEl.textContent = rangeTitles[range] || rangeTitles['7d'];
  const days = [];
  if (range === '1d') {
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayTx = state.transactions.filter(t => (t.date || '').slice(0, 10) === todayKey);
    for (let b = 0; b < 6; b++) {
      const hStart = b * 4, hEnd = hStart + 4;
      const label = `${String(hStart).padStart(2, '0')}-${String(hEnd).padStart(2, '0')}`;
      const val = todayTx.filter(t => {
        const hr = new Date(t.date).getHours();
        return hr >= hStart && hr < hEnd;
      }).reduce((s, t) => s + (t.total || 0), 0);
      days.push({ label, val });
    }
  } else if (range === '1m') {
    for (let w = 5; w >= 0; w--) {
      const endD = new Date(); endD.setDate(endD.getDate() - w * 5);
      const startD = new Date(endD); startD.setDate(startD.getDate() - 4);
      const sKey = startD.toISOString().slice(0, 10);
      const eKey = endD.toISOString().slice(0, 10);
      const label = `${startD.getDate()}/${startD.getMonth() + 1}`;
      const val = state.transactions.filter(t => {
        const k = (t.date || '').slice(0, 10);
        return k >= sKey && k <= eKey;
      }).reduce((s, t) => s + (t.total || 0), 0);
      days.push({ label, val });
    }
  } else if (range === '1y') {
    const now = new Date();
    for (let m = 11; m >= 0; m--) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('id-ID', { month: 'short' });
      const val = state.transactions
        .filter(t => (t.date || '').slice(0, 7) === ym)
        .reduce((s, t) => s + (t.total || 0), 0);
      days.push({ label, val });
    }
  } else {
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('id-ID', { weekday: 'short' });
      const val = state.transactions
        .filter(t => (t.date || '').slice(0, 10) === key)
        .reduce((s, t) => s + (t.total || 0), 0);
      days.push({ label, val });
    }
  }
  const maxVal = Math.max(40000, ...days.map(d => d.val));
  chartEl.innerHTML = `<div style="display:flex;gap:8px;align-items:flex-end;height:120px;width:100%;grid-column:1/-1;">
    <div style="display:flex;flex-direction:column;justify-content:space-between;height:90px;font-size:10px;color:var(--muted);text-align:right;padding-bottom:14px;">
      <span>${(maxVal).toLocaleString('id-ID')}</span>
      <span>${Math.round(maxVal * 0.5).toLocaleString('id-ID')}</span>
      <span>0</span>
    </div>
    <div style="flex:1;display:grid;grid-template-columns:repeat(${days.length},1fr);gap:8px;align-items:end;height:90px;background:repeating-linear-gradient(to top,rgba(0,229,195,0.12) 0,rgba(0,229,195,0.12) 1px,transparent 1px,transparent 30px);">
      ${days.map(d => {
        const h = Math.max(6, Math.round((d.val / maxVal) * 75));
        return `<div class="chart-col" title="${formatRp(d.val)}">
          <div class="chart-bar" style="height:${h}px;width:100%;background:linear-gradient(180deg,var(--primary),var(--primary-dark));border-radius:6px 6px 0 0;"></div>
          <div style="font-size:10px;color:var(--muted);margin-top:4px;">${d.label}</div>
        </div>`;
      }).join('')}
    </div>
  </div>`;

  // Alerts (low stock & expiring soon)
  const alerts = [];
  state.products.forEach(p => {
    if ((p.stock || 0) <= (p.minStock || 0)) {
      alerts.push(`⚠️ Stok menipis: <b>${escapeHtml(p.name)}</b> (sisa ${p.stock} ${escapeHtml(p.unit || 'pcs')})`);
    }
    if (p.expired) {
      const diff = (new Date(p.expired) - new Date()) / (1000 * 60 * 60 * 24);
      if (diff <= 30) {
        alerts.push(`⏳ Mendekati expired: <b>${escapeHtml(p.name)}</b> (${p.expired})`);
      }
    }
  });
  document.getElementById('dashAlerts').innerHTML = alerts.length
    ? alerts.slice(0, 6).map(a => `<div style="font-size:12px;padding:4px 0;border-bottom:1px dashed var(--border);">${a}</div>`).join('')
    : '<div style="font-size:12px;color:var(--muted);">Semua stok dan expired aman.</div>';

  // Top products
  const countMap = {};
  state.transactions.forEach(t => (t.items || []).forEach(it => {
    countMap[it.name] = (countMap[it.name] || 0) + it.qty;
  }));
  const top = Object.entries(countMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
  document.getElementById('dashTopProducts').innerHTML = top.length
    ? top.map(([name, qty], i) => `<div class="row-between" style="font-size:13px;padding:4px 0;"><span>${i + 1}. ${escapeHtml(name)}</span><b>${qty} terjual</b></div>`).join('')
    : '<div style="font-size:12px;color:var(--muted);">Belum ada data penjualan.</div>';

  updateShiftBanner();
  updateKasbonBadge();
}

function setReportRange(range) {
  currentReportRange = range;
  ['Today', 'Month', 'All', 'Custom'].forEach(r => {
    const btn = document.getElementById('rep' + r);
    if (btn) btn.className = (r.toLowerCase() === range) ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  });
  document.getElementById('repCustomDates').style.display = range === 'custom' ? 'grid' : 'none';
  renderReport();
}

function renderReport() {
  const today = todayStr();
  const month = today.slice(0, 7);
  const from = document.getElementById('repDateFrom')?.value || '';
  const to = document.getElementById('repDateTo')?.value || '';

  const inRange = (iso) => {
    const d = (iso || '').slice(0, 10);
    if (currentReportRange === 'today') return d === today;
    if (currentReportRange === 'month') return d.slice(0, 7) === month;
    if (currentReportRange === 'custom') {
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    }
    return true;
  };

  const txs = state.transactions.filter(t => inRange(t.date));
  const pos = state.purchases.filter(p => inRange(p.date));

  const omzet = txs.reduce((s, t) => s + (t.total || 0), 0);
  const profit = txs.reduce((s, t) => s + (t.profit || 0), 0);
  const cost = omzet - profit;
  const belanja = pos.reduce((s, p) => s + (p.total || 0), 0);
  const stockAsset = state.products.reduce((s, p) => s + ((p.cost || 0) * Math.max(0, p.stock || 0)), 0);

  document.getElementById('repOmzet').textContent = formatRp(omzet);
  document.getElementById('repProfit').textContent = formatRp(profit);
  document.getElementById('repCost').textContent = formatRp(cost);
  document.getElementById('repTxCount').textContent = txs.length;
  document.getElementById('repBelanja').textContent = formatRp(belanja);
  document.getElementById('repStockAsset').textContent = formatRp(stockAsset);

  // Cashflow
  const inSales = txs.filter(t => t.paymentMethod !== 'kasbon').reduce((s, t) => s + (t.total || 0), 0);
  const inKasbon = txs.filter(t => t.paymentMethod === 'kasbon').reduce((s, t) => s + (t.paidAmount || 0), 0);
  const outBelanja = pos.filter(p => p.payMethod === 'cash').reduce((s, p) => s + (p.total || 0), 0);
  const outTempo = pos.filter(p => p.payMethod === 'tempo').reduce((s, p) => s + (p.paidAmount || 0), 0);
  const netCash = (inSales + inKasbon) - (outBelanja + outTempo);

  document.getElementById('cfInSales').textContent = formatRp(inSales);
  document.getElementById('cfInKasbon').textContent = formatRp(inKasbon);
  document.getElementById('cfOutBelanja').textContent = formatRp(outBelanja);
  document.getElementById('cfOutTempo').textContent = formatRp(outTempo);
  document.getElementById('cfNetCash').textContent = formatRp(netCash);
}

// ================= SHIFTS =================
function updateShiftBanner() {
  const txt = document.getElementById('shiftStatusText');
  const btn = document.getElementById('shiftActionBtn');
  const badge = document.getElementById('shiftRunningBadge');
  if (!txt || !btn) return;
  if (state.activeShift) {
    txt.textContent = `Shift Aktif: ${state.activeShift.cashier} (Modal ${formatRp(state.activeShift.openCash)})`;
    btn.textContent = 'Tutup Shift';
    btn.className = 'btn btn-sm btn-danger';
    if (badge) badge.style.display = 'inline-block';
  } else {
    txt.textContent = 'Shift belum dibuka';
    btn.textContent = 'Buka Shift';
    btn.className = 'btn btn-sm btn-primary';
    if (badge) badge.style.display = 'none';
  }
}

function openShiftModal() {
  const title = document.getElementById('shiftModalTitle');
  const body = document.getElementById('shiftModalBody');
  if (state.activeShift) {
    title.textContent = 'Tutup Shift Kasir';
    const shiftTxs = state.transactions.filter(t => t.date >= state.activeShift.openedAt);
    const cashSales = shiftTxs.filter(t => t.paymentMethod === 'cash').reduce((s, t) => s + (t.total || 0), 0);
    const expected = (state.activeShift.openCash || 0) + cashSales;
    body.innerHTML = `
      <p style="font-size:13px;">Kasir: <b>${escapeHtml(state.activeShift.cashier)}</b><br>
      Modal Awal: <b>${formatRp(state.activeShift.openCash)}</b><br>
      Penjualan Tunai: <b>${formatRp(cashSales)}</b><br>
      Perkiraan Kas Laci: <b>${formatRp(expected)}</b></p>
      <label>Kas Aktual di Laci (Rp)</label>
      <input type="text" inputmode="numeric" id="shiftCloseCashInput" value="${fmtRibuan(expected)}" oninput="formatRibuanInput(this)" />
      <button class="btn btn-danger btn-block" style="margin-top:12px;" onclick="confirmCloseShift(${expected})">Konfirmasi Tutup Shift</button>
    `;
  } else {
    title.textContent = 'Buka Shift Kasir';
    body.innerHTML = `
      <label>Nama Kasir</label>
      <input type="text" id="shiftCashierInput" value="${escapeHtml(state.settings.cashierName || 'Kasir 1')}" />
      <label>Modal Awal Laci (Rp)</label>
      <input type="text" inputmode="numeric" id="shiftOpenCashInput" value="0" oninput="formatRibuanInput(this)" />
      <button class="btn btn-primary btn-block" style="margin-top:12px;" onclick="confirmOpenShift()">Mulai Shift</button>
    `;
  }
  openModal('shiftModal');
}

function confirmOpenShift() {
  const cashier = document.getElementById('shiftCashierInput').value.trim() || 'Kasir 1';
  const openCash = parseRibuan(document.getElementById('shiftOpenCashInput').value);
  state.activeShift = { id: uid('shf'), cashier, openCash, openedAt: nowISO() };
  saveState();
  closeModal('shiftModal');
  updateShiftBanner();
  showToast('Shift dibuka');
}

function confirmCloseShift(expected) {
  const actual = parseRibuan(document.getElementById('shiftCloseCashInput').value);
  const closed = {
    ...state.activeShift,
    closedAt: nowISO(),
    expectedCash: expected,
    actualCash: actual,
    diff: actual - expected
  };
  state.shifts.unshift(closed);
  state.activeShift = null;
  saveState();
  closeModal('shiftModal');
  updateShiftBanner();
  // Auto Backup CSV saat Tutup Shift
  try {
    const startMs = new Date(closed.openedAt || 0).getTime();
    const endMs = new Date(closed.closedAt).getTime();
    const shiftTx = (state.transactions || []).filter(t => {
      if (closed.id && t.shiftId && t.shiftId === closed.id) return true;
      const rawDate = t.date || t.createdAt || t.timestamp;
      if (!rawDate) return false;
      const tm = new Date(rawDate).getTime();
      return tm >= startMs && tm <= endMs;
    });
    const rows = [
      ['RINGKASAN SHIFT', 'NILAI'],
      ['Kasir', closed.cashier || '-'],
      ['Dibuka', formatDateTime(closed.openedAt)],
      ['Ditutup', formatDateTime(closed.closedAt)],
      ['Modal Awal', closed.openingCash ?? closed.openCash ?? 0],
      ['Kas Seharusnya', closed.expectedCash || 0],
      ['Kas Aktual', closed.actualCash || 0],
      ['Selisih', closed.diff || 0],
      ['Jumlah Transaksi', shiftTx.length],
      [],
      ['NO', 'WAKTU', 'METODE', 'PELANGGAN', 'ITEM', 'TOTAL'],
      ...shiftTx.map((t, i) => {
        const itemsStr = Array.isArray(t.items)
          ? t.items.map(it => `${it.name || it.prodName || 'Item'} x${it.qty || 1}`).join('; ')
          : '-';
        return [
          i + 1,
          formatDateTime(t.date || t.createdAt || t.timestamp),
          String(t.payMethod || t.method || '-').toUpperCase(),
          String(t.customerName || 'Umum').replace(/,/g, ' '),
          itemsStr,
          t.total || 0
        ];
      })
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadFile(`backup_shift_${todayStr()}.csv`, csv, 'text/csv;charset=utf-8;');
    localStorage.setItem('nexora_last_backup_date', todayStr());
    updateBackupReminderBanner();
    showToast(`Shift ditutup & backup CSV (${shiftTx.length} transaksi) diunduh`);
  } catch (_) {
    showToast('Shift ditutup');
  }
}

// ================= BARANG / INVENTORY =================
function switchBarangSub(sub) {
  if (sub === 'list') sub = 'barang';
  ['barang', 'belanja', 'supplier', 'lain'].forEach(k => {
    const cap = k.charAt(0).toUpperCase() + k.slice(1);
    const pane = document.getElementById('sub' + cap + 'Pane');
    const btn = document.getElementById('btnSub' + cap);
    if (pane) pane.style.display = k === sub ? 'block' : 'none';
    if (btn) btn.className = k === sub ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  });
  const subBar = document.getElementById('btnSubBarang')?.parentElement;
  if (subBar) {
    subBar.style.display = 'none';
  }
  if (sub === 'barang') renderProductsList();
  if (sub === 'belanja') renderPurchasesList();
  if (sub === 'supplier') renderSuppliersList();
  if (sub === 'lain') { renderCategoriesList(); renderMutationsList(); renderShiftsList(); }
  document.querySelectorAll('.side-nav-item').forEach(b => {
    const oc = b.getAttribute('onclick') || '';
    if (oc.includes("switchPage('barang')") || oc.includes("switchBarangSub(")) {
      const isActive = sub === 'barang'
        ? (oc.includes("switchBarangSub('barang')") || oc.includes("switchBarangSub('list')") || (oc.includes("switchPage('barang')") && !oc.includes("switchBarangSub(")))
        : oc.includes(`switchBarangSub('${sub}')`);
      b.classList.toggle('active', isActive);
    }
  });
}

function seedDemoProductsIfEmpty() {
  if (state.products.length > 0) return;
  state.products = [
    { id: uid('prd'), name: 'Beras Ramos 5kg', category: 'Sembako', barcode: '8991001000011', unit: 'karung', cost: 62000, sell: 68000, stock: 18, minStock: 5, expired: '', photo: '' },
    { id: uid('prd'), name: 'Minyak Goreng 1L', category: 'Sembako', barcode: '8991001000028', unit: 'botol', cost: 15500, sell: 18000, stock: 24, minStock: 6, expired: '2027-08-01', photo: '' },
    { id: uid('prd'), name: 'Teh Botol Sosro 450ml', category: 'Minuman', barcode: '8991001000035', unit: 'botol', cost: 3200, sell: 5000, stock: 40, minStock: 10, expired: '2027-05-15', photo: '' },
    { id: uid('prd'), name: 'Indomie Goreng', category: 'Makanan', barcode: '8991001000042', unit: 'bungkus', cost: 2600, sell: 3500, stock: 65, minStock: 15, expired: '2027-03-20', photo: '' },
    { id: uid('prd'), name: 'Air Mineral 600ml', category: 'Minuman', barcode: '8991001000059', unit: 'botol', cost: 2000, sell: 3500, stock: 48, minStock: 12, expired: '', photo: '' },
    { id: uid('prd'), name: 'Pulpen Gel Hitam', category: 'ATK', barcode: '8991001000066', unit: 'pcs', cost: 1800, sell: 3000, stock: 4, minStock: 5, expired: '', photo: '' }
  ];
  saveState();
}

let barangActiveCat = '';

function setBarangCat(cat) {
  barangActiveCat = cat;
  populateCategorySelects();
  renderProductsList();
}

function populateCategorySelects() {
  const cats = state.categories || [];
  const filter = document.getElementById('barangCatFilter');
  const prodCat = document.getElementById('prodCategory');
  if (filter) {
    filter.innerHTML = `<button type="button" class="chip ${barangActiveCat === '' ? 'active' : ''}" onclick="setBarangCat('')">Semua Kategori</button>` +
      cats.map(c => `<button type="button" class="chip ${barangActiveCat === c ? 'active' : ''}" onclick="setBarangCat('${escapeHtml(c).replace(/'/g, "\\'")}')">${escapeHtml(c)}</button>`).join('');
  }
  if (prodCat) {
    prodCat.innerHTML = cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }
}

function renderProductsList() {
  const q = (document.getElementById('barangSearch')?.value || '').toLowerCase();
  const cat = barangActiveCat || '';
  const list = state.products.filter(p => {
    const matchQ = !q || p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
    const matchC = !cat || p.category === cat;
    return matchQ && matchC;
  });
  const countEl = document.getElementById('totalBarangCount');
  if (countEl) countEl.textContent = `${state.products.length} Barang`;

  const el = document.getElementById('barangList');
  if (!el) return;
  if (!list.length) {
    el.innerHTML = '<div class="card" style="text-align:center;color:var(--muted);font-size:13px;">Belum ada barang. Klik "+ Tambah" untuk memulai.</div>';
    return;
  }
  const invIcon = (name) => `./src/design-kit/NEXORA_Inventory_Design_Kit_v1.0/NEXORA_Inventory_Design_Kit_v1.0/assets/icons/${name}.svg`;
  const desktopRows = list.map((p, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>
        <div class="row" style="gap:10px;">
          ${p.photo
            ? `<img src="${p.photo}" style="width:40px;height:40px;object-fit:cover;border-radius:8px;flex-shrink:0;" />`
            : `<div style="width:40px;height:40px;border-radius:8px;background:var(--surface);border:1px dashed var(--border);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><img src="${invIcon('box')}" width="18" height="18" alt="" style="opacity:0.6;" /></div>`
          }
          <div>
            <div style="font-weight:700;">${escapeHtml(p.name)}</div>
            <div style="font-size:11px;color:var(--muted);">${escapeHtml(p.barcode || p.id)}</div>
          </div>
        </div>
      </td>
      <td><span style="display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;border:1px solid var(--border);background:var(--surface);font-size:12px;"><img src="${invIcon('tag')}" width="13" height="13" alt="" />${escapeHtml(p.category)}</span></td>
      <td><b style="color:${p.stock <= (p.minStock || 0) ? 'var(--danger)' : 'var(--success)'};">${p.stock} ${escapeHtml(p.unit || 'pcs')}</b></td>
      <td><b>${formatRp(p.sell)}</b></td>
      <td style="color:var(--muted);">${formatRp(p.cost)}</td>
      <td>
        <div class="row" style="gap:6px;">
          <button class="btn btn-sm btn-outline" style="min-height:44px;" onclick="openMutationModal('${p.id}')"><img src="${invIcon('box')}" width="14" height="14" alt="" /> Stok</button>
          <button class="btn btn-sm btn-outline" style="min-height:44px;" onclick="openProductModal('${p.id}')"><img src="${invIcon('edit')}" width="14" height="14" alt="" /> Edit</button>
          <button class="btn btn-sm btn-danger" style="min-height:44px;min-width:44px;" onclick="requireOwner(() => deleteProduct('${p.id}'))"><img src="${invIcon('trash')}" width="15" height="15" alt="Hapus" /></button>
        </div>
      </td>
    </tr>
  `).join('');

  const mobileCards = list.map(p => `
    <div class="card">
      <div class="row-between">
        <div class="row" style="gap:10px;min-width:0;">
          ${p.photo
            ? `<img src="${p.photo}" style="width:46px;height:46px;object-fit:cover;border-radius:8px;flex-shrink:0;" />`
            : `<div style="width:46px;height:46px;border-radius:8px;background:var(--surface);border:1px dashed var(--border);display:flex;align-items:center;justify-content:center;flex-shrink:0;"><img src="${invIcon('box')}" width="20" height="20" alt="" style="opacity:0.6;" /></div>`
          }
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:14px;">${escapeHtml(p.name)}</div>
            <div style="font-size:12px;color:var(--muted);">${escapeHtml(p.category)} • Stok: <b style="color:${p.stock <= (p.minStock || 0) ? 'var(--danger)' : 'var(--success)'}">${p.stock} ${escapeHtml(p.unit || 'pcs')}</b></div>
            <div style="font-size:12px;">Jual: <b>${formatRp(p.sell)}</b> <span style="color:var(--muted);">(Beli: ${formatRp(p.cost)})</span></div>
          </div>
        </div>
        <div class="row" style="gap:4px;flex-shrink:0;">
          <button class="btn btn-sm btn-outline" style="min-height:44px;" onclick="openMutationModal('${p.id}')">Stok</button>
          <button class="btn btn-sm btn-outline" style="min-height:44px;" onclick="openProductModal('${p.id}')">Edit</button>
          <button class="btn btn-sm btn-danger" style="min-height:44px;min-width:44px;" onclick="requireOwner(() => deleteProduct('${p.id}'))"><img src="${invIcon('trash')}" width="15" height="15" alt="Hapus" /></button>
        </div>
      </div>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="card inv-desktop-table" style="padding:0;overflow-x:auto;">
      <table class="inv-desktop-table">
        <thead><tr><th>No</th><th>Produk</th><th>Kategori</th><th>Stok</th><th>Harga Jual</th><th>Harga Beli</th><th>Aksi</th></tr></thead>
        <tbody>${desktopRows}</tbody>
      </table>
    </div>
    <div class="inv-mobile-cards">${mobileCards}</div>
  `;
}

function openProductModal(id = '') {
  populateCategorySelects();
  const supSel = document.getElementById('prodSupplier');
  if (supSel) {
    supSel.innerHTML = `<option value="">-- Tanpa Supplier --</option>` +
      state.suppliers.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  }
  const p = id ? state.products.find(x => x.id === id) : null;
  document.getElementById('productModalTitle').textContent = p ? 'Edit Barang' : 'Tambah Barang';
  document.getElementById('prodId').value = p ? p.id : '';
  document.getElementById('prodName').value = p ? p.name : '';
  document.getElementById('prodCategory').value = p ? p.category : (state.categories[0] || '');
  if (supSel) supSel.value = p ? (p.supplierId || '') : '';
  document.getElementById('prodBarcode').value = p ? (p.barcode || '') : '';
  document.getElementById('prodUnit').value = p ? (p.unit || 'pcs') : 'pcs';
  document.getElementById('prodCost').value = p ? fmtRibuan(p.cost) : '';
  document.getElementById('prodSell').value = p ? fmtRibuan(p.sell) : '';
  document.getElementById('prodStock').value = p ? p.stock : 0;
  document.getElementById('prodMinStock').value = p ? (p.minStock || 5) : 5;
  document.getElementById('prodExpired').value = p ? (p.expired || '') : '';
  tempProdPhotoData = p ? (p.photo || '') : '';
  const prev = document.getElementById('prodPhotoPreview');
  if (tempProdPhotoData) {
    prev.src = tempProdPhotoData;
    prev.style.display = 'block';
  } else {
    prev.style.display = 'none';
  }
  openModal('productModal');
}

function handlePhotoUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const targetSize = 280;
      const side = Math.min(img.width, img.height);
      const sx = Math.round((img.width - side) / 2);
      const sy = Math.round((img.height - side) / 2);
      canvas.width = targetSize;
      canvas.height = targetSize;
      canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
      tempProdPhotoData = canvas.toDataURL('image/jpeg', 0.78);
      const prev = document.getElementById('prodPhotoPreview');
      prev.src = tempProdPhotoData;
      prev.style.display = 'block';
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearProductPhoto() {
  tempProdPhotoData = '';
  document.getElementById('prodPhotoInput').value = '';
  document.getElementById('prodPhotoPreview').style.display = 'none';
}

function saveProduct() {
  const id = document.getElementById('prodId').value;
  const name = document.getElementById('prodName').value.trim();
  if (!name) return showToast('Nama barang wajib diisi');

  const item = {
    id: id || uid('prd'),
    name,
    category: document.getElementById('prodCategory').value || 'Lainnya',
    supplierId: document.getElementById('prodSupplier')?.value || '',
    barcode: document.getElementById('prodBarcode').value.trim(),
    unit: document.getElementById('prodUnit').value.trim() || 'pcs',
    cost: parseRibuan(document.getElementById('prodCost').value) || 0,
    sell: parseRibuan(document.getElementById('prodSell').value) || 0,
    stock: Number(document.getElementById('prodStock').value) || 0,
    minStock: Number(document.getElementById('prodMinStock').value) || 0,
    expired: document.getElementById('prodExpired').value || '',
    photo: tempProdPhotoData
  };

  if (id) {
    const idx = state.products.findIndex(x => x.id === id);
    if (idx >= 0) state.products[idx] = item;
  } else {
    state.products.unshift(item);
  }
  saveState();
  closeModal('productModal');
  renderProductsList();
  renderDashboard();
  showToast('Barang disimpan');
}

function deleteProduct(id) {
  const p = (state.products || []).find(x => x.id === id);
  const label = p ? `"${p.name}"` : 'barang ini';
  if (!confirm(`Yakin ingin menghapus ${label}? Data yang sudah dihapus tidak dapat dikembalikan.`)) return;
  state.products = state.products.filter(p => p.id !== id);
  saveState();
  renderProductsList();
  renderDashboard();
  showToast('Barang dihapus');
}

// Mutasi / Opname Stok
function openMutationModal(prodId) {
  const p = state.products.find(x => x.id === prodId);
  if (!p) return;
  document.getElementById('mutProdId').value = p.id;
  document.getElementById('mutProdName').textContent = `${p.name} (Stok saat ini: ${p.stock})`;
  document.getElementById('mutType').value = 'in';
  document.getElementById('mutQty').value = 1;
  document.getElementById('mutNewCost').value = fmtRibuan(p.cost || 0);
  document.getElementById('mutNote').value = '';
  toggleMutModalCost();
  openModal('mutasiModal');
}

function toggleMutModalCost() {
  const t = document.getElementById('mutType').value;
  document.getElementById('mutCostWrap').style.display = t === 'in' ? 'block' : 'none';
}

function saveMutation() {
  const prodId = document.getElementById('mutProdId').value;
  const p = state.products.find(x => x.id === prodId);
  if (!p) return;
  const type = document.getElementById('mutType').value;
  const qty = Number(document.getElementById('mutQty').value) || 0;
  const note = document.getElementById('mutNote').value.trim();

  if (type === 'in') {
    p.stock += qty;
    const nc = parseRibuan(document.getElementById('mutNewCost').value);
    if (nc > 0) p.cost = nc;
  } else if (type === 'out') {
    p.stock -= qty;
  } else if (type === 'opname') {
    p.stock = qty;
  }

  state.mutations.unshift({
    id: uid('mut'),
    date: nowISO(),
    prodId: p.id,
    prodName: p.name,
    type,
    qty,
    note
  });
  saveState();
  closeModal('mutasiModal');
  renderProductsList();
  renderDashboard();
  showToast('Mutasi stok disimpan');
}

// Categories, Mutations list, Shifts list
function addCategory() {
  const inp = document.getElementById('newCategoryName');
  const name = inp.value.trim();
  if (!name) return;
  if (!state.categories.includes(name)) {
    state.categories.push(name);
    saveState();
    populateCategorySelects();
    renderCategoriesList();
  }
  inp.value = '';
}

function deleteCategory(cat) {
  state.categories = state.categories.filter(c => c !== cat);
  saveState();
  populateCategorySelects();
  renderCategoriesList();
}

function renderCategoriesList() {
  const el = document.getElementById('categoryList');
  if (!el) return;
  el.innerHTML = state.categories.map(c => `
    <span class="badge" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;background:var(--surface);border:1px solid var(--border);border-radius:20px;font-size:12px;margin:3px;">
      ${escapeHtml(c)} <button onclick="deleteCategory('${escapeHtml(c)}')" style="border:none;background:none;color:var(--danger);cursor:pointer;font-weight:bold;">×</button>
    </span>
  `).join('');
}

function renderMutationsList() {
  const el = document.getElementById('mutasiList');
  if (!el) return;
  const typeLabel = { in: 'MASUK', out: 'KELUAR', opname: 'OPNAME', sale: 'PENJUALAN', po: 'PEMBELIAN' };
  el.innerHTML = (state.mutations || []).slice(0, 50).map(m => {
    const name = m.prodName || m.productName || '-';
    const q = Number(m.qty) || 0;
    const isPlus = q > 0 || m.type === 'in' || m.type === 'po';
    const col = q === 0 ? 'var(--muted)' : (isPlus ? '#10b981' : '#ef4444');
    const qtyStr = q > 0 ? `+${q}` : String(q);
    const lbl = typeLabel[m.type] || String(m.type || 'MUTASI').toUpperCase();
    return `
      <div style="font-size:12px;padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">
        <div>
          <div style="font-weight:700;color:var(--text);">${escapeHtml(name)} <span style="margin-left:4px;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:800;background:var(--surface);border:1px solid var(--border);color:${col};">${lbl}</span></div>
          <div style="color:var(--muted);font-size:11px;margin-top:2px;">Alasan: ${escapeHtml(m.note || '-')}</div>
          <div style="color:var(--muted);font-size:10px;margin-top:2px;">${formatDateTime(m.date)}</div>
        </div>
        <div style="font-weight:900;font-size:13px;color:${col};white-space:nowrap;">${qtyStr}</div>
      </div>
    `;
  }).join('') || '<div style="font-size:12px;color:var(--muted);">Belum ada mutasi stok.</div>';
}

function renderShiftsList() {
  const el = document.getElementById('shiftHistoryList');
  if (!el) return;
  el.innerHTML = state.shifts.slice(0, 20).map(s => `
    <div style="font-size:12px;padding:6px 0;border-bottom:1px solid var(--border);">
      <b>${escapeHtml(s.cashier)}</b> • Selisih: <b>${formatRp(s.diff)}</b>
      <div style="color:var(--muted);font-size:11px;">${formatDateTime(s.openedAt)} - ${formatDateTime(s.closedAt)}</div>
    </div>
  `).join('') || '<div style="font-size:12px;color:var(--muted);">Belum ada riwayat shift.</div>';
}

function importProductsCSV(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = e.target.result.split(/\r?\n/).filter(Boolean);
    let added = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(s => s.replace(/^"|"$/g, '').trim());
      if (!cols[0]) continue;
      state.products.push({
        id: uid('prd'),
        name: cols[0],
        category: cols[1] || 'Lainnya',
        barcode: cols[2] || '',
        unit: cols[3] || 'pcs',
        cost: Number(cols[4]) || 0,
        sell: Number(cols[5]) || 0,
        stock: Number(cols[6]) || 0,
        minStock: Number(cols[7]) || 5,
        expired: cols[8] || '',
        photo: ''
      });
      added++;
    }
    saveState();
    renderProductsList();
    showToast(`${added} produk diimpor`);
    event.target.value = '';
  };
  reader.readAsText(file);
}

// ================= SUPPLIER & BELANJA (PO) =================
function renderSuppliersList() {
  const all = state.suppliers || [];
  const totalProds = state.products.filter(p => p.supplierId).length;
  const totalTempo = state.purchases.filter(p => p.status === 'tempo').reduce((s, p) => s + Math.max(0, p.total - (p.paidAmount || 0)), 0);

  const setTxt = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
  setTxt('supKpiTotal', all.length);
  setTxt('supKpiActive', all.length);
  setTxt('supKpiProducts', totalProds);
  setTxt('supKpiTempo', formatRp(totalTempo));

  const q = (document.getElementById('supSearch')?.value || '').toLowerCase();
  const filt = document.getElementById('supFilter')?.value || 'all';
  const sort = document.getElementById('supSort')?.value || 'name';

  const enriched = all.map(s => {
    const prods = state.products.filter(p => p.supplierId === s.id);
    const pos = state.purchases.filter(p => p.supplierId === s.id);
    const totalBuy = pos.reduce((sum, p) => sum + (p.total || 0), 0);
    const debt = pos.filter(p => p.status === 'tempo').reduce((sum, p) => sum + Math.max(0, p.total - (p.paidAmount || 0)), 0);
    return { ...s, prods, pos, totalBuy, debt };
  });

  let list = enriched.filter(s => {
    const prodMatch = s.prods.some(p => p.name.toLowerCase().includes(q));
    const matchQ = !q || s.name.toLowerCase().includes(q) || (s.phone || '').toLowerCase().includes(q) || (s.address || '').toLowerCase().includes(q) || prodMatch;
    const matchF = filt === 'all' || (filt === 'has_prod' && s.prods.length > 0) || (filt === 'has_debt' && s.debt > 0) || (filt === 'lunas' && s.debt === 0);
    return matchQ && matchF;
  });

  list.sort((a, b) => {
    if (sort === 'prod') return b.prods.length - a.prods.length;
    if (sort === 'debt') return b.debt - a.debt;
    return a.name.localeCompare(b.name);
  });

  const supIcon = (n) => `./src/design-kit/NEXORA_Supplier_Design_Kit_v1.0/NEXORA_Supplier_Design_Kit_v1.0/assets/icons/${n}.svg`;
  const el = document.getElementById('supplierList');
  if (!el) return;
  if (!list.length) {
    el.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);padding:28px;">
      <img src="${supIcon('truck')}" width="36" height="36" alt="" style="opacity:0.5;margin-bottom:8px;" />
      <div style="font-weight:700;color:var(--text);">Belum Ada Supplier</div>
      <div style="font-size:12px;">Klik "+ Supplier" untuk menambahkan pemasok baru.</div>
    </div>`;
    return;
  }

  el.innerHTML = `<div class="sup-card-grid">${list.map(s => {
    const init = s.name.charAt(0).toUpperCase();
    const topProds = s.prods.slice(0, 3).map(p => `<span style="padding:2px 8px;border-radius:999px;background:var(--surface);border:1px solid var(--border);font-size:11px;">${escapeHtml(p.name)}</span>`).join(' ');
    const more = s.prods.length > 3 ? `<span style="font-size:11px;color:var(--muted);">+${s.prods.length - 3} lainnya</span>` : '';
    return `
      <div class="card" style="display:flex;flex-direction:column;gap:10px;margin:0;">
        <div class="row-between">
          <div class="row" style="gap:10px;">
            <span style="width:38px;height:38px;border-radius:999px;background:var(--primary-soft);color:var(--primary);font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${init}</span>
            <div>
              <div style="font-weight:800;font-size:15px;">${escapeHtml(s.name)}</div>
              <span style="font-size:11px;color:var(--success);font-weight:700;">● Aktif</span>
            </div>
          </div>
        </div>
        <div style="font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:4px;">
          <div class="row" style="gap:6px;"><img src="${supIcon('phone')}" width="14" height="14" alt="" /> ${escapeHtml(s.phone || '-')}</div>
          <div class="row" style="gap:6px;"><img src="${supIcon('building-2')}" width="14" height="14" alt="" /> ${escapeHtml(s.address || '-')}</div>
        </div>
        <div style="border-top:1px dashed var(--border);padding-top:8px;">
          <div style="font-size:11px;color:var(--muted);margin-bottom:4px;">Produk Dipasok (${s.prods.length})</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;">${topProds || '<span style="font-size:11px;color:var(--muted);">Belum ada produk terhubung</span>'} ${more}</div>
        </div>
        <div class="row-between" style="border-top:1px dashed var(--border);padding-top:8px;font-size:12px;">
          <div>Pembelian: <b>${formatRp(s.totalBuy)}</b></div>
          <div>Tempo: <b style="color:${s.debt > 0 ? 'var(--danger)' : 'var(--success)'};">${formatRp(s.debt)}</b></div>
        </div>
        <div class="row" style="gap:6px;margin-top:auto;">
          <button class="btn btn-sm btn-outline" style="flex:1;min-height:44px;" onclick="openSupplierDetailModal('${s.id}')"><img src="${supIcon('eye')}" width="14" height="14" alt="" /> Detail</button>
          <button class="btn btn-sm btn-outline" style="flex:1;min-height:44px;" onclick="openSupplierModal('${s.id}')"><img src="${supIcon('edit')}" width="14" height="14" alt="" /> Edit</button>
          <button class="btn btn-sm btn-danger" style="min-height:44px;min-width:44px;" onclick="requireOwner(() => deleteSupplier('${s.id}'))"><img src="${supIcon('trash')}" width="15" height="15" alt="Hapus" /></button>
        </div>
      </div>
    `;
  }).join('')}</div>`;
}

function openSupplierDetailModal(id) {
  const s = state.suppliers.find(x => x.id === id);
  if (!s) return;
  const prods = state.products.filter(p => p.supplierId === id);
  const pos = state.purchases.filter(p => p.supplierId === id);
  const debt = pos.filter(p => p.status === 'tempo').reduce((sum, p) => sum + Math.max(0, p.total - (p.paidAmount || 0)), 0);

  document.getElementById('supDetailTitle').textContent = s.name;
  document.getElementById('supDetailBody').innerHTML = `
    <div style="font-size:13px;margin-bottom:12px;">
      <div><b>Telepon:</b> ${escapeHtml(s.phone || '-')}</div>
      <div><b>Alamat:</b> ${escapeHtml(s.address || '-')}</div>
      ${s.note ? `<div><b>Catatan:</b> ${escapeHtml(s.note)}</div>` : ''}
      <div><b>Sisa Hutang Tempo:</b> <b style="color:${debt > 0 ? 'var(--danger)' : 'var(--success)'};">${formatRp(debt)}</b></div>
    </div>
    <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Produk Dipasok (${prods.length})</div>
    <div style="font-size:12px;margin-bottom:12px;">${prods.map(p => `• ${escapeHtml(p.name)} (${formatRp(p.cost)})`).join('<br>') || 'Belum ada produk.'}</div>
    <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Riwayat Pembelian (${pos.length})</div>
    <div style="font-size:12px;">${pos.map(p => `• ${formatDateTime(p.date)} — <b>${formatRp(p.total)}</b> (${p.status.toUpperCase()})`).join('<br>') || 'Belum ada riwayat pembelian.'}</div>
  `;
  openModal('supplierDetailModal');
}

function openSupplierModal(id = '') {
  const s = id ? state.suppliers.find(x => x.id === id) : null;
  document.getElementById('supModalTitle').textContent = s ? 'Edit Supplier' : 'Tambah Supplier';
  document.getElementById('supId').value = s ? s.id : '';
  document.getElementById('supName').value = s ? s.name : '';
  document.getElementById('supPhone').value = s ? (s.phone || '') : '';
  document.getElementById('supAddress').value = s ? (s.address || '') : '';
  document.getElementById('supNote').value = s ? (s.note || '') : '';
  const chkEl = document.getElementById('supProductsChecklist');
  if (chkEl) {
    chkEl.innerHTML = state.products.map(p => `
      <label style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:13px;cursor:pointer;">
        <input type="checkbox" class="sup-prod-chk" value="${p.id}" ${(s && p.supplierId === s.id) ? 'checked' : ''} style="width:auto;" />
        <span>${escapeHtml(p.name)}</span>
      </label>
    `).join('') || '<div style="font-size:12px;color:var(--muted);">Belum ada produk.</div>';
  }
  openModal('supplierModal');
}

function saveSupplier() {
  const id = document.getElementById('supId').value;
  const name = document.getElementById('supName').value.trim();
  if (!name) return showToast('Nama supplier wajib diisi');
  const sup = {
    id: id || uid('sup'),
    name,
    phone: document.getElementById('supPhone').value.trim(),
    address: document.getElementById('supAddress').value.trim(),
    note: document.getElementById('supNote').value.trim()
  };
  if (id) {
    const idx = state.suppliers.findIndex(x => x.id === id);
    if (idx >= 0) state.suppliers[idx] = sup;
  } else {
    state.suppliers.unshift(sup);
  }
  const checkedIds = Array.from(document.querySelectorAll('.sup-prod-chk:checked')).map(el => el.value);
  state.products.forEach(p => {
    if (checkedIds.includes(p.id)) p.supplierId = sup.id;
    else if (p.supplierId === sup.id) p.supplierId = '';
  });
  saveState();
  closeModal('supplierModal');
  renderSuppliersList();
  showToast('Supplier disimpan');
}

function deleteSupplier(id) {
  state.suppliers = state.suppliers.filter(s => s.id !== id);
  saveState();
  renderSuppliersList();
}

function openPurchaseModal() {
  poDraftItems = [];
  document.getElementById('poSupplier').innerHTML = `<option value="">-- Pilih Supplier --</option>` +
    state.suppliers.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  document.getElementById('poItemSelect').innerHTML = `<option value="">-- Pilih Barang --</option>` +
    state.products.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  document.getElementById('poQty').value = 1;
  document.getElementById('poCost').value = '';
  document.getElementById('poExpired').value = '';
  document.getElementById('poPayMethod').value = 'cash';
  document.getElementById('poDpAmount').value = 0;
  document.getElementById('poDueDate').value = '';
  document.getElementById('poNote').value = '';
  togglePoPayFields();
  renderPoDraftItems();
  openModal('purchaseModal');
}

function onSelectPoSupplier() {
  const supId = document.getElementById('poSupplier')?.value || '';
  const linked = supId ? state.products.filter(p => p.supplierId === supId) : [];
  const list = linked.length ? linked : state.products;
  const sel = document.getElementById('poItemSelect');
  if (sel) {
    sel.innerHTML = `<option value="">-- Pilih Barang --</option>` +
      list.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  }
}

function onSelectPoProduct() {
  const pid = document.getElementById('poItemSelect').value;
  const p = state.products.find(x => x.id === pid);
  if (p) document.getElementById('poCost').value = fmtRibuan(p.cost || 0);
}

function addPoItem() {
  const pid = document.getElementById('poItemSelect').value;
  const p = state.products.find(x => x.id === pid);
  if (!p) return showToast('Pilih barang dahulu');
  const qty = Number(document.getElementById('poQty').value) || 1;
  const cost = parseRibuan(document.getElementById('poCost').value) || 0;
  const expired = document.getElementById('poExpired').value || '';
  poDraftItems.push({ prodId: p.id, name: p.name, qty, cost, subtotal: qty * cost, expired });
  renderPoDraftItems();
}

function renderPoDraftItems() {
  const el = document.getElementById('poItemsList');
  el.innerHTML = poDraftItems.map((it, idx) => `
    <div class="row-between" style="font-size:12px;padding:4px 0;border-bottom:1px dashed var(--border);">
      <span>${escapeHtml(it.name)} (${it.qty} × ${formatRp(it.cost)})</span>
      <span><b>${formatRp(it.subtotal)}</b> <button onclick="poDraftItems.splice(${idx},1);renderPoDraftItems()" style="border:none;background:none;color:var(--danger);cursor:pointer;">×</button></span>
    </div>
  `).join('') || '<div style="font-size:12px;color:var(--muted);">Belum ada item nota.</div>';
  const total = poDraftItems.reduce((s, it) => s + it.subtotal, 0);
  document.getElementById('poTotalDisplay').textContent = formatRp(total);
}

function togglePoPayFields() {
  const m = document.getElementById('poPayMethod').value;
  document.getElementById('poTempoFields').style.display = m === 'tempo' ? 'block' : 'none';
}

function savePurchaseOrder() {
  if (!poDraftItems.length) return showToast('Tambahkan minimal 1 barang');
  const supId = document.getElementById('poSupplier').value;
  const sup = state.suppliers.find(s => s.id === supId);
  const total = poDraftItems.reduce((s, it) => s + it.subtotal, 0);
  const payMethod = document.getElementById('poPayMethod').value;
  const dp = payMethod === 'tempo' ? (parseRibuan(document.getElementById('poDpAmount').value) || 0) : total;
  const status = dp >= total ? 'lunas' : 'tempo';

  // Update product stock & cost
  poDraftItems.forEach(it => {
    const p = state.products.find(x => x.id === it.prodId);
    if (p) {
      p.stock += it.qty;
      if (it.cost > 0) p.cost = it.cost;
      if (it.expired) p.expired = it.expired;
    }
  });

  state.purchases.unshift({
    id: uid('po'),
    date: nowISO(),
    supplierId: supId,
    supplierName: sup ? sup.name : 'Umum',
    items: poDraftItems,
    total,
    payMethod,
    paidAmount: dp,
    status,
    dueDate: document.getElementById('poDueDate').value || '',
    note: document.getElementById('poNote').value.trim()
  });

  saveState();
  closeModal('purchaseModal');
  renderPurchasesList();
  renderProductsList();
  renderDashboard();
  showToast('Nota belanja disimpan');
}

let currentPoFilter = 'all';

function setPoFilter(f) {
  currentPoFilter = f;
  document.getElementById('poFiltAll').className = f === 'all' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  document.getElementById('poFiltLunas').className = f === 'lunas' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  document.getElementById('poFiltTempo').className = f === 'tempo' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  renderPurchasesList();
}

function renderPurchasesList() {
  const all = state.purchases || [];
  const lunasCount = all.filter(p => p.status === 'lunas').length;
  const tempoCount = all.filter(p => p.status === 'tempo').length;
  const totalItems = all.reduce((s, p) => s + (p.items?.length || 0), 0);
  const totalAmount = all.reduce((s, p) => s + (p.total || 0), 0);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('poKpiTotal', all.length);
  setTxt('poKpiLunas', lunasCount);
  setTxt('poKpiTempo', tempoCount);
  setTxt('poKpiItems', totalItems);
  setTxt('poKpiAmount', formatRp(totalAmount));

  const q = (document.getElementById('poSearch')?.value || '').toLowerCase();
  const list = all.filter(p => {
    const matchF = currentPoFilter === 'all' || p.status === currentPoFilter;
    const matchQ = !q || p.id.toLowerCase().includes(q) || (p.supplierName || '').toLowerCase().includes(q) || (p.note || '').toLowerCase().includes(q);
    return matchF && matchQ;
  });

  const el = document.getElementById('purchaseList');
  if (!el) return;
  if (!list.length) {
    el.innerHTML = '<div class="card" style="text-align:center;color:var(--muted);font-size:13px;">Belum ada nota pembelian yang sesuai.</div>';
    return;
  }

  const desktopRows = list.map((p, idx) => {
    const sisa = Math.max(0, p.total - (p.paidAmount || 0));
    const badge = p.status === 'tempo'
      ? `<span style="padding:3px 10px;border-radius:999px;background:rgba(245,158,11,0.16);color:var(--warning);font-size:11px;font-weight:700;">Belum Lunas (${formatRp(sisa)})</span>`
      : `<span style="padding:3px 10px;border-radius:999px;background:rgba(16,185,129,0.16);color:var(--success);font-size:11px;font-weight:700;">✓ Lunas</span>`;
    return `
      <tr>
        <td>${idx + 1}</td>
        <td><span style="padding:3px 8px;border-radius:999px;border:1px solid var(--border);font-size:11px;font-weight:700;">${escapeHtml(p.id.slice(0, 10))}</span></td>
        <td><b>${escapeHtml(p.supplierName || 'Umum')}</b></td>
        <td style="color:var(--muted);font-size:12px;">${formatDateTime(p.date)}</td>
        <td>${p.items.length} item</td>
        <td><b>${formatRp(p.total)}</b></td>
        <td>${badge}</td>
        <td>
          ${p.status === 'tempo' ? `<button class="btn btn-sm btn-warning" style="min-height:44px;" onclick="openTempoPayModal('${p.id}')">Bayar</button>` : '<span style="color:var(--muted);font-size:12px;">-</span>'}
        </td>
      </tr>
    `;
  }).join('');

  const mobileCards = list.map(p => {
    const sisa = Math.max(0, p.total - (p.paidAmount || 0));
    return `
      <div class="card">
        <div class="row-between">
          <div>
            <div style="font-weight:700;">${escapeHtml(p.supplierName || 'Umum')}</div>
            <div style="font-size:12px;color:var(--muted);">${formatDateTime(p.date)} • ${p.items.length} item</div>
            <div style="font-size:13px;margin-top:4px;">Total: <b>${formatRp(p.total)}</b> ${p.status === 'tempo' ? `<span style="color:var(--warning);">(Sisa: ${formatRp(sisa)})</span>` : '<span style="color:var(--success);">(Lunas)</span>'}</div>
          </div>
          ${p.status === 'tempo' ? `<button class="btn btn-sm btn-warning" style="min-height:44px;" onclick="openTempoPayModal('${p.id}')">Bayar</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  el.innerHTML = `
    <div class="card inv-desktop-table" style="padding:0;overflow-x:auto;">
      <table class="inv-desktop-table">
        <thead><tr><th>No</th><th>No. PO</th><th>Supplier</th><th>Tanggal</th><th>Item</th><th>Total</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${desktopRows}</tbody>
      </table>
    </div>
    <div class="inv-mobile-cards">${mobileCards}</div>
  `;
}

function openTempoPayModal(poId) {
  const p = state.purchases.find(x => x.id === poId);
  if (!p) return;
  const sisa = Math.max(0, p.total - (p.paidAmount || 0));
  document.getElementById('tempoPoId').value = p.id;
  document.getElementById('tempoInfoText').textContent = `Supplier: ${p.supplierName} | Sisa hutang: ${formatRp(sisa)}`;
  document.getElementById('tempoPayInput').value = fmtRibuan(sisa);
  openModal('tempoPayModal');
}

function fillFullTempo() {
  const p = state.purchases.find(x => x.id === document.getElementById('tempoPoId').value);
  if (p) document.getElementById('tempoPayInput').value = fmtRibuan(Math.max(0, p.total - (p.paidAmount || 0)));
}

function submitTempoPayment() {
  const p = state.purchases.find(x => x.id === document.getElementById('tempoPoId').value);
  if (!p) return;
  const amt = parseRibuan(document.getElementById('tempoPayInput').value) || 0;
  p.paidAmount = (p.paidAmount || 0) + amt;
  if (p.paidAmount >= p.total) p.status = 'lunas';
  saveState();
  closeModal('tempoPayModal');
  renderPurchasesList();
  renderDashboard();
  showToast('Pembayaran tempo dicatat');
}

// ================= POS MODE =================
function openPosMode() {
  if (!state.activeShift) {
    try { sessionStorage.removeItem('nexora_pos_open'); } catch (_) {}
    showToast('Buka shift terlebih dahulu sebelum membuka POS!');
    if (typeof openShiftModal === 'function') openShiftModal();
    return;
  }
  try { sessionStorage.setItem('nexora_pos_open', '1'); } catch (_) {}
  document.getElementById('posOverlay').classList.add('open');
  renderPosCategories();
  renderPosProducts();
  updatePosCartBar();
  renderInlinePosPanel();
}

function closePosMode() {
  try { sessionStorage.removeItem('nexora_pos_open'); } catch (_) {}
  document.getElementById('posOverlay').classList.remove('open');
}

function togglePosView() {
  posViewMode = posViewMode === 'grid' ? 'list' : 'grid';
  document.getElementById('posViewBtn').textContent = posViewMode === 'grid' ? '☰' : '⊞';
  renderPosProducts();
}

function renderPosCategories() {
  const cats = ['Semua', ...(state.categories || [])];
  document.getElementById('posCategoryChips').innerHTML = cats.map(c => `
    <button class="btn btn-sm ${posActiveCat === c ? 'btn-primary' : 'btn-outline'}" onclick="posActiveCat='${escapeHtml(c)}';renderPosCategories();renderPosProducts()">${escapeHtml(c)}</button>
  `).join('');
}

function renderPosProducts() {
  const q = (document.getElementById('posSearch')?.value || '').toLowerCase();
  const list = state.products.filter(p => {
    const matchQ = !q || p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
    const matchC = posActiveCat === 'Semua' || p.category === posActiveCat;
    return matchQ && matchC;
  });

  const area = document.getElementById('posProductArea');
  if (!list.length) {
    area.innerHTML = '<div style="text-align:center;padding:30px;color:var(--muted);">Produk tidak ditemukan.</div>';
    return;
  }

  if (posViewMode === 'grid') {
    area.innerHTML = `<div class="grid-2">${list.map(p => {
      const inCart = cart.find(c => c.prodId === p.id);
      const qtyBadge = inCart ? `<span style="position:absolute;top:6px;right:6px;background:var(--primary);color:#fff;font-size:11px;font-weight:800;min-width:22px;height:22px;border-radius:999px;display:flex;align-items:center;justify-content:center;padding:0 6px;box-shadow:0 2px 6px rgba(0,0,0,0.2);">${inCart.qty}</span>` : '';
      const borderStyle = inCart ? 'border:2px solid var(--primary);' : '';
      return `
      <div class="card" style="margin:0;cursor:pointer;padding:10px;position:relative;${borderStyle}" onclick="addToCart('${p.id}')">
        ${qtyBadge}
        ${p.photo
          ? `<img src="${p.photo}" alt="${escapeHtml(p.name)}" style="width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:8px;margin-bottom:6px;display:block;border:1px solid var(--border);" />`
          : `<div style="width:100%;aspect-ratio:1/1;border-radius:8px;margin-bottom:6px;background:var(--surface);border:1px dashed var(--border);display:flex;align-items:center;justify-content:center;"><img src="./src/design-kit/NEXORA_POS_Design_Kit_v1.0/NEXORA_POS_Design_Kit_v1.0/assets/icons/box.svg" width="32" height="32" alt="" style="opacity:0.55;" /></div>`
        }
        <div style="font-weight:700;font-size:13px;line-height:1.25;">${escapeHtml(p.name)}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;">Stok: ${p.stock} ${escapeHtml(p.unit || 'pcs')}</div>
        <div class="row-between" style="margin-top:6px;">
          <span style="font-weight:800;color:var(--primary);">${formatRp(p.sell)}</span>
          <div class="row" style="gap:6px;">
            ${inCart ? `<button type="button" onclick="event.stopPropagation();removeFromCart('${p.id}')" style="width:34px;height:34px;border-radius:999px;background:rgba(255,89,100,0.18);border:1px solid var(--danger);color:var(--danger);font-size:18px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;line-height:1;">−</button>` : ''}
            <span style="width:26px;height:26px;border-radius:999px;background:var(--primary-soft);border:1px solid var(--border);display:inline-flex;align-items:center;justify-content:center;"><img src="./src/design-kit/NEXORA_POS_Design_Kit_v1.0/NEXORA_POS_Design_Kit_v1.0/assets/icons/plus.svg" width="14" height="14" alt="+" /></span>
          </div>
        </div>
      </div>
    `; }).join('')}</div>`;
  } else {
    area.innerHTML = list.map(p => `
      <div class="card" style="margin-bottom:8px;cursor:pointer;padding:10px;" onclick="addToCart('${p.id}')">
        <div class="row-between">
          <div class="row" style="gap:10px;min-width:0;">
            ${p.photo
              ? `<img src="${p.photo}" alt="${escapeHtml(p.name)}" style="width:48px;height:48px;object-fit:cover;border-radius:8px;flex-shrink:0;border:1px solid var(--border);" />`
              : `<div style="width:48px;height:48px;border-radius:8px;flex-shrink:0;background:var(--surface);border:1px dashed var(--border);display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--muted);">📦</div>`
            }
            <div style="min-width:0;">
              <div style="font-weight:700;font-size:14px;">${escapeHtml(p.name)}</div>
              <div style="font-size:12px;color:var(--muted);">Stok: ${p.stock} ${escapeHtml(p.unit || 'pcs')}</div>
            </div>
          </div>
          <div style="font-weight:800;color:var(--primary);flex-shrink:0;">${formatRp(p.sell)}</div>
        </div>
      </div>
    `).join('');
  }
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch (_) {}
}

function removeFromCart(prodId) {
  const idx = cart.findIndex(c => c.prodId === prodId);
  if (idx < 0) return;
  if (cart[idx].qty > 1) cart[idx].qty--;
  else cart.splice(idx, 1);
  updatePosCartBar();
}

function addToCart(prodId) {
  const p = state.products.find(x => x.id === prodId);
  if (!p) return;
  const existing = cart.find(c => c.prodId === prodId);
  const nextQty = (existing ? existing.qty : 0) + 1;
  if (!state.settings.allowNegativeStock && nextQty > p.stock) {
    return showToast('Stok tidak mencukupi');
  }
  if (existing) existing.qty++;
  else cart.push({ prodId: p.id, name: p.name, sell: p.sell, cost: p.cost || 0, qty: 1 });
  playBeep();
  updatePosCartBar();
}

function updatePosCartBar() {
  const count = cart.reduce((s, c) => s + c.qty, 0);
  const total = cart.reduce((s, c) => s + (c.sell * c.qty), 0);
  document.getElementById('posCartBarCount').textContent = `${count} Item`;
  document.getElementById('posCartBarTotal').textContent = formatRp(total);
  document.getElementById('posHoldBadge').textContent = state.heldOrders.length;
  renderInlinePosPanel();
  renderPosProducts();
}

let inlinePayMethod = 'cash';

function togglePosDrawer() {
  const panel = document.getElementById('posCashierPanel');
  const arrow = document.getElementById('posDrawerArrow');
  if (!panel) return;
  const collapsed = panel.classList.toggle('collapsed');
  if (arrow) arrow.innerHTML = collapsed ? '&#9650; Panel Kasir' : '&#9660; Panel Kasir';
}

function getInlineTotals() {
  const subtotal = cart.reduce((s, c) => s + (c.sell * c.qty), 0);
  const rawDisc = Number(document.getElementById('posInlineDiscount')?.value) || 0;
  const discType = document.getElementById('posInlineDiscType')?.value || 'rp';
  const discount = discType === 'pct' ? Math.round(subtotal * Math.min(100, rawDisc) / 100) : rawDisc;
  const total = Math.max(0, subtotal - discount);
  return { subtotal, discount, total };
}

function renderInlinePosPanel() {
  const listEl = document.getElementById('posInlineCartList');
  if (!listEl) return;
  listEl.innerHTML = cart.map((c, i) => `
    <div class="row-between" style="padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;">
      <div style="min-width:0;flex:1;">
        <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.name)}</div>
        <div style="color:var(--muted);">${formatRp(c.sell)} × ${c.qty} = <b>${formatRp(c.sell * c.qty)}</b></div>
      </div>
      <div class="row" style="gap:3px;flex-shrink:0;align-items:center;">
        <button type="button" class="btn btn-sm btn-outline" style="padding:3px 7px;" onclick="changeCartQty(${i}, -1)">-</button>
        <input type="number" min="1" inputmode="numeric" value="${c.qty}" aria-label="Jumlah ${escapeHtml(c.name)}" style="width:44px;min-height:28px;padding:2px 4px;text-align:center;font-weight:700;font-size:12px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);" onchange="setCartQty(${i}, this.value)" onfocus="this.select()" />
        <button type="button" class="btn btn-sm btn-outline" style="padding:3px 7px;" onclick="changeCartQty(${i}, 1)">+</button>
        <button type="button" class="btn btn-sm btn-danger" style="padding:3px 7px;" onclick="changeCartQty(${i}, -${c.qty})">×</button>
      </div>
    </div>
  `).join('') || `<div style="text-align:center;color:var(--muted);font-size:12px;padding:18px 8px;">
    <img src="./src/design-kit/NEXORA_POS_Design_Kit_v1.0/NEXORA_POS_Design_Kit_v1.0/assets/icons/cart.svg" width="36" height="36" alt="" style="opacity:0.6;margin-bottom:6px;" />
    <div style="font-weight:700;color:var(--text);">Keranjang masih kosong</div>
    <div>Klik produk di sebelah kiri untuk menambahkan.</div>
  </div>`;

  const { total } = getInlineTotals();
  const totalEl = document.getElementById('posInlineTotal');
  if (totalEl) totalEl.textContent = formatRp(total);
  updateInlineChange();
}

function setInlinePayMethod(m) {
  inlinePayMethod = m;
  ['Cash', 'Qris', 'Kasbon'].forEach(k => {
    const btn = document.getElementById('posInlinePay' + k);
    if (btn) btn.className = k.toLowerCase() === m ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  });
  document.getElementById('posInlineCashSec').style.display = m === 'cash' ? 'block' : 'none';
  document.getElementById('posInlineKasbonSec').style.display = m === 'kasbon' ? 'block' : 'none';
}

function setInlineExactCash() {
  const { total } = getInlineTotals();
  document.getElementById('posInlineCashInput').value = total > 0 ? total.toLocaleString('id-ID') : '';
  updateInlineChange();
}

function setInlineCash(amt) {
  document.getElementById('posInlineCashInput').value = amt > 0 ? amt.toLocaleString('id-ID') : '';
  updateInlineChange();
}

function addInlineCash(amt) {
  const cur = parseRpInput(document.getElementById('posInlineCashInput').value);
  const next = cur + amt;
  document.getElementById('posInlineCashInput').value = next > 0 ? next.toLocaleString('id-ID') : '';
  updateInlineChange();
}

function updateInlineChange() {
  const { total } = getInlineTotals();
  const cash = parseRpInput(document.getElementById('posInlineCashInput')?.value);
  const diff = cash - total;
  const el = document.getElementById('posInlineChange');
  if (!el) return;
  el.textContent = formatRp(diff);
  el.style.color = diff < 0 ? 'var(--danger)' : 'var(--success)';
}

function completeInlineCheckout() {
  if (!cart.length) return showToast('Keranjang masih kosong');
  const { subtotal, discount, total } = getInlineTotals();
  const costTotal = cart.reduce((s, c) => s + ((c.cost || 0) * c.qty), 0);
  const profit = total - costTotal;

  let paidAmount = total;
  let status = 'lunas';
  let customerName = 'Umum';

  if (inlinePayMethod === 'cash') {
    const cash = parseRpInput(document.getElementById('posInlineCashInput')?.value);
    if (cash < total) return showToast('Uang diterima kurang dari total');
  } else if (inlinePayMethod === 'kasbon') {
    customerName = document.getElementById('posInlineCustName')?.value.trim() || '';
    if (!customerName) return showToast('Nama pelanggan wajib diisi untuk Kasbon');
    paidAmount = parseRpInput(document.getElementById('posInlineDp')?.value);
    status = paidAmount >= total ? 'lunas' : 'kasbon';
  }

  cart.forEach(c => {
    const p = state.products.find(x => x.id === c.prodId);
    if (p) p.stock -= c.qty;
  });

  const tx = {
    id: uid('trx'),
    date: nowISO(),
    cashier: state.activeShift?.cashier || state.settings.cashierName || 'Kasir',
    customerName,
    customerWa: '',
    items: [...cart],
    subtotal,
    discount,
    total,
    profit,
    paymentMethod: inlinePayMethod,
    paidAmount,
    status,
    note: ''
  };

  state.transactions.unshift(tx);
  cart = [];
  if (document.getElementById('posInlineDiscount')) document.getElementById('posInlineDiscount').value = '';
  if (document.getElementById('posInlineCashInput')) document.getElementById('posInlineCashInput').value = '';
  if (document.getElementById('posInlineCustName')) document.getElementById('posInlineCustName').value = '';
  if (document.getElementById('posInlineDp')) document.getElementById('posInlineDp').value = '';
  saveState();
  updatePosCartBar();
  renderDashboard();
  renderTransactions();
  openReceiptModal(tx.id);
  showToast('Transaksi berhasil');
}

function openCartModal() {
  renderCartModal();
  openModal('cartModal');
}

function renderCartModal() {
  const el = document.getElementById('cartItemsList');
  el.innerHTML = cart.map((c, i) => `
    <div class="row-between" style="padding:6px 0;border-bottom:1px solid var(--border);">
      <div>
        <div style="font-weight:600;font-size:13px;">${escapeHtml(c.name)}</div>
        <div style="font-size:12px;color:var(--muted);">${formatRp(c.sell)} × ${c.qty}</div>
      </div>
      <div class="row" style="gap:4px;align-items:center;">
        <button class="btn btn-sm btn-outline" onclick="changeCartQty(${i}, -1)">-</button>
        <input type="number" min="1" inputmode="numeric" value="${c.qty}" aria-label="Jumlah ${escapeHtml(c.name)}" style="width:48px;min-height:30px;padding:2px 4px;text-align:center;font-weight:700;font-size:13px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);" onchange="setCartQty(${i}, this.value)" onfocus="this.select()" />
        <button class="btn btn-sm btn-outline" onclick="changeCartQty(${i}, 1)">+</button>
      </div>
    </div>
  `).join('') || '<div style="text-align:center;color:var(--muted);padding:16px;">Keranjang kosong</div>';

  const subtotal = cart.reduce((s, c) => s + (c.sell * c.qty), 0);
  const disc = Number(document.getElementById('cartDiscount')?.value) || 0;
  const total = Math.max(0, subtotal - disc);
  document.getElementById('cartSubtotal').textContent = formatRp(subtotal);
  document.getElementById('cartTotal').textContent = formatRp(total);
}

function setCartQty(idx, rawVal) {
  const item = cart[idx];
  if (!item) return;
  const qty = Math.floor(Number(rawVal) || 0);
  if (qty <= 0) cart.splice(idx, 1);
  else item.qty = qty;
  renderCartModal();
  renderInlinePosPanel();
  updatePosCartBar();
}

function changeCartQty(idx, delta) {
  const item = cart[idx];
  if (!item) return;
  const next = item.qty + delta;
  if (next <= 0) cart.splice(idx, 1);
  else item.qty = next;
  renderCartModal();
  updatePosCartBar();
}

function clearCart() {
  cart = [];
  document.getElementById('cartDiscount').value = 0;
  renderCartModal();
  updatePosCartBar();
}

function holdCurrentCart() {
  if (!cart.length) return showToast('Keranjang masih kosong');
  state.heldOrders.push({ id: uid('hold'), date: nowISO(), items: [...cart] });
  cart = [];
  saveState();
  closeModal('cartModal');
  updatePosCartBar();
  showToast('Pesanan ditahan');
}

function openHeldOrdersModal() {
  const el = document.getElementById('heldOrdersList');
  el.innerHTML = state.heldOrders.map((h, i) => {
    const total = (h.items || []).reduce((s, it) => s + (it.sell * it.qty), 0);
    const summary = (h.items || []).map(it => `${escapeHtml(it.name)} ×${it.qty}`).join(', ');
    return `
      <div class="card">
        <div class="row-between" style="align-items:flex-start;gap:8px;">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:13px;">Pesanan #${i + 1} • ${formatRp(total)}</div>
            <div style="font-size:12px;color:var(--text);margin:3px 0;">${summary || '-'}</div>
            <div style="font-size:11px;color:var(--muted);">${formatDateTime(h.date)}</div>
          </div>
          <div class="row" style="gap:4px;flex-shrink:0;">
            <button class="btn btn-sm btn-primary" onclick="restoreHeldOrder(${i})">Lanjut</button>
            <button class="btn btn-sm btn-danger" onclick="state.heldOrders.splice(${i},1);saveState();updatePosCartBar();openHeldOrdersModal()">×</button>
          </div>
        </div>
      </div>
    `;
  }).join('') || '<div style="text-align:center;color:var(--muted);font-size:13px;">Tidak ada pesanan ditahan.</div>';
  openModal('heldModal');
}

function restoreHeldOrder(idx) {
  const h = state.heldOrders.splice(idx, 1)[0];
  if (h) cart = h.items;
  saveState();
  closeModal('heldModal');
  updatePosCartBar();
  openCartModal();
}

// Checkout
function openCheckoutModal() {
  if (!cart.length) return showToast('Keranjang masih kosong');
  closeModal('cartModal');
  const subtotal = cart.reduce((s, c) => s + (c.sell * c.qty), 0);
  const disc = Number(document.getElementById('cartDiscount')?.value) || 0;
  const total = Math.max(0, subtotal - disc);
  document.getElementById('payTotalDisplay').textContent = formatRp(total);
  document.getElementById('payCashAmount').value = fmtRibuan(total);
  document.getElementById('payCustomerName').value = '';
  document.getElementById('payCustomerWa').value = '';
  document.getElementById('payDpAmount').value = 0;
  document.getElementById('payNote').value = '';
  selectPayMethod('cash');
  updateCashChange();
  openModal('checkoutModal');
}

function selectPayMethod(m) {
  selectedPayMethod = m;
  ['Cash', 'Qris', 'Kasbon'].forEach(k => {
    const btn = document.getElementById('btnPay' + k);
    if (btn) btn.className = k.toLowerCase() === m ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  });
  document.getElementById('cashSection').style.display = m === 'cash' ? 'block' : 'none';
  document.getElementById('nonCashSection').style.display = m === 'qris' ? 'block' : 'none';
  document.getElementById('kasbonSection').style.display = m === 'kasbon' ? 'block' : 'none';
}

function setQuickCash(amt) {
  document.getElementById('payCashAmount').value = fmtRibuan(amt);
  updateCashChange();
}

function addQuickCash(amt) {
  const cur = parseRibuan(document.getElementById('payCashAmount').value) || 0;
  document.getElementById('payCashAmount').value = fmtRibuan(cur + amt);
  updateCashChange();
}

function updateCashChange() {
  const subtotal = cart.reduce((s, c) => s + (c.sell * c.qty), 0);
  const disc = Number(document.getElementById('cartDiscount')?.value) || 0;
  const total = Math.max(0, subtotal - disc);
  const cash = parseRibuan(document.getElementById('payCashAmount').value) || 0;
  document.getElementById('payChangeDisplay').textContent = formatRp(cash - total);
}

function completeCheckout() {
  const subtotal = cart.reduce((s, c) => s + (c.sell * c.qty), 0);
  const discount = Number(document.getElementById('cartDiscount')?.value) || 0;
  const total = Math.max(0, subtotal - discount);
  const costTotal = cart.reduce((s, c) => s + ((c.cost || 0) * c.qty), 0);
  const profit = total - costTotal;

  let paidAmount = total;
  let status = 'lunas';
  if (selectedPayMethod === 'cash') {
    const cash = parseRibuan(document.getElementById('payCashAmount').value) || 0;
    if (cash < total) return showToast('Uang tunai kurang');
  } else if (selectedPayMethod === 'kasbon') {
    paidAmount = parseRibuan(document.getElementById('payDpAmount').value) || 0;
    status = paidAmount >= total ? 'lunas' : 'kasbon';
  }

  // Deduct stock
  cart.forEach(c => {
    const p = state.products.find(x => x.id === c.prodId);
    if (p) p.stock -= c.qty;
  });

  const tx = {
    id: uid('trx'),
    date: nowISO(),
    cashier: state.activeShift?.cashier || state.settings.cashierName || 'Kasir',
    customerName: document.getElementById('payCustomerName').value.trim() || 'Umum',
    customerWa: document.getElementById('payCustomerWa').value.trim(),
    items: [...cart],
    subtotal,
    discount,
    total,
    profit,
    paymentMethod: selectedPayMethod,
    paidAmount,
    status,
    note: document.getElementById('payNote').value.trim()
  };

  state.transactions.unshift(tx);
  cart = [];
  document.getElementById('cartDiscount').value = 0;
  saveState();
  closeModal('checkoutModal');
  updatePosCartBar();
  renderDashboard();
  renderTransactions();
  openReceiptModal(tx.id);
  showToast('Transaksi berhasil');
}

// ================= BARCODE SCANNER (CAMERA) =================
let scannerTarget = 'kasir';
let scannerDevices = [];
let scannerDeviceIdx = -1;

async function switchScannerLens() {
  if (!scannerDevices.length) {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      scannerDevices = devs.filter(d => d.kind === 'videoinput');
    } catch (_) {}
  }
  if (scannerDevices.length < 2) {
    showToast('Hanya 1 kamera terdeteksi di perangkat ini');
    return;
  }
  scannerDeviceIdx = (scannerDeviceIdx + 1) % scannerDevices.length;
  const chosenId = scannerDevices[scannerDeviceIdx].deviceId;
  try { localStorage.setItem('nexora_preferred_camera_id', chosenId); } catch (_) {}
  if (scannerStream) {
    scannerStream.getTracks().forEach(t => t.stop());
    scannerStream = null;
  }
  clearInterval(scannerInterval);
  await openScanner(scannerTarget, chosenId);
}

async function openScanner(target = 'kasir', forcedDeviceId = null) {
  scannerTarget = target || 'kasir';
  openModal('scannerModal');
  const video = document.getElementById('scannerVideo');
  const status = document.getElementById('scannerStatus');
  if (status) status.textContent = 'Membuka kamera...';
  if (!navigator.mediaDevices?.getUserMedia) {
    if (status) status.textContent = 'Kamera tidak didukung di browser ini. Gunakan scanner Bluetooth/USB.';
    return;
  }
  try {
    const savedId = forcedDeviceId || (() => { try { return localStorage.getItem('nexora_preferred_camera_id') || null; } catch (_) { return null; } })();
    let stream;
    if (savedId) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: savedId }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      } catch (_) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    }
    scannerStream = stream;
    try {
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.applyConstraints === 'function') {
        await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
      }
      const devs = await navigator.mediaDevices.enumerateDevices();
      scannerDevices = devs.filter(d => d.kind === 'videoinput');
      const curId = track?.getSettings?.().deviceId;
      const foundIdx = scannerDevices.findIndex(d => d.deviceId === curId);
      if (foundIdx >= 0) scannerDeviceIdx = foundIdx;
    } catch (_) {}
    if (video) {
      video.setAttribute('playsinline', 'true');
      video.muted = true;
      video.srcObject = stream;
      try { await video.play(); } catch (_) {}
    }
    if ('BarcodeDetector' in window) {
      const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code'];
      let formats = ['ean_13', 'ean_8', 'code_128', 'qr_code'];
      try {
        if (typeof BarcodeDetector.getSupportedFormats === 'function') {
          const supported = await BarcodeDetector.getSupportedFormats();
          const filtered = wanted.filter(f => supported.includes(f));
          if (filtered.length) formats = filtered;
        }
      } catch (_) {}
      const detector = new BarcodeDetector({ formats });
      if (status) status.textContent = 'Arahkan kamera 10–15 cm ke barcode (pastikan cahaya cukup).';
      clearInterval(scannerInterval);
      scannerInterval = setInterval(async () => {
        if (!video || video.readyState < 2) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length && codes[0].rawValue) {
            const val = String(codes[0].rawValue).trim();
            if (navigator.vibrate) try { navigator.vibrate(80); } catch (_) {}
            closeScanner();
            handleBarcodeScanned(val);
          }
        } catch (_) {}
      }, 200);
    } else {
      if (status) status.textContent = 'Browser/WebView ini tidak mendukung BarcodeDetector. Gunakan Google Chrome atau scanner Bluetooth/USB.';
    }
  } catch (err) {
    if (status) status.textContent = 'Izin kamera ditolak atau kamera sedang dipakai aplikasi lain.';
  }
}

function closeScanner() {
  clearInterval(scannerInterval);
  scannerInterval = null;
  const video = document.getElementById('scannerVideo');
  if (video) video.srcObject = null;
  if (scannerStream) {
    scannerStream.getTracks().forEach(t => t.stop());
    scannerStream = null;
  }
  closeModal('scannerModal');
}

function handleBarcodeScanned(code) {
  if (scannerTarget === 'prodBarcode') {
    const el = document.getElementById('prodBarcode');
    if (el) el.value = code;
    showToast(`Barcode terisi: ${code}`);
    return;
  }
  if (scannerTarget === 'barangSearch') {
    const el = document.getElementById('barangSearch');
    if (el) { el.value = code; renderProductsList(); }
    showToast(`Mencari barcode: ${code}`);
    return;
  }
  if (scannerTarget === 'poScan') {
    const p = (state.products || []).find(x => x.barcode === code);
    const sel = document.getElementById('poProductSelect');
    if (p && sel) {
      sel.value = p.id;
      if (typeof onPoProductChange === 'function') onPoProductChange();
      showToast(`Produk dipilih: ${p.name}`);
    } else {
      showToast(`Barcode tidak ditemukan: ${code}`);
    }
    return;
  }
  const p = (state.products || []).find(x => x.barcode === code);
  if (p) {
    addToCart(p.id);
    if (typeof renderInlinePosPanel === 'function') renderInlinePosPanel();
    if (typeof updatePosCartBar === 'function') updatePosCartBar();
    showToast(`Ditambahkan: ${p.name}`);
  } else {
    showToast(`Barcode tidak ditemukan: ${code}`);
  }
}

// ================= TRANSACTIONS, KASBON, RECEIPT =================
function updateKasbonBadge() {
  const count = state.transactions.filter(t => t.status === 'kasbon').length;
  const el = document.getElementById('kasbonCountBadge');
  if (el) el.textContent = count;
}

function setTxFilter(f) {
  currentTxFilter = f;
  document.getElementById('filterAllTx').className = f === 'all' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  document.getElementById('filterKasbonTx').className = f === 'kasbon' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
  renderTransactions();
}

function renderTransactions() {
  const q = (document.getElementById('txSearch')?.value || '').toLowerCase();
  const list = state.transactions.filter(t => {
    const matchF = currentTxFilter === 'all' || t.status === 'kasbon';
    const matchQ = !q || t.id.toLowerCase().includes(q) || (t.customerName || '').toLowerCase().includes(q);
    return matchF && matchQ;
  });

  const el = document.getElementById('txList');
  if (!el) return;
  el.innerHTML = list.map(t => {
    const sisa = Math.max(0, t.total - (t.paidAmount || 0));
    return `
      <div class="card">
        <div class="row-between">
          <div style="cursor:pointer;" onclick="openReceiptModal('${t.id}')">
            <div style="font-weight:700;font-size:14px;">${escapeHtml(t.customerName || 'Umum')} • ${formatRp(t.total)}</div>
            <div style="font-size:12px;color:var(--muted);">${formatDateTime(t.date)} • ${t.paymentMethod.toUpperCase()}</div>
            ${t.status === 'kasbon' ? `<div style="font-size:12px;color:var(--danger);">Sisa Kasbon: ${formatRp(sisa)}</div>` : ''}
          </div>
          <div class="row" style="gap:4px;">
            ${t.status === 'kasbon' ? `<button class="btn btn-sm btn-warning" onclick="openKasbonPayModal('${t.id}')">Cicil</button>` : ''}
            <button class="btn btn-sm btn-outline" onclick="openReceiptModal('${t.id}')">Struk</button>
          </div>
        </div>
      </div>
    `;
  }).join('') || '<div class="card" style="text-align:center;color:var(--muted);font-size:13px;">Belum ada transaksi.</div>';
}

function openKasbonPayModal(txId) {
  const t = state.transactions.find(x => x.id === txId);
  if (!t) return;
  const sisa = Math.max(0, t.total - (t.paidAmount || 0));
  document.getElementById('kasbonTxId').value = t.id;
  document.getElementById('kasbonInfoText').textContent = `Pelanggan: ${t.customerName} | Sisa kasbon: ${formatRp(sisa)}`;
  document.getElementById('kasbonPayInput').value = fmtRibuan(sisa);
  openModal('kasbonPayModal');
}

function fillFullKasbon() {
  const t = state.transactions.find(x => x.id === document.getElementById('kasbonTxId').value);
  if (t) document.getElementById('kasbonPayInput').value = fmtRibuan(Math.max(0, t.total - (t.paidAmount || 0)));
}

function submitKasbonPayment() {
  const t = state.transactions.find(x => x.id === document.getElementById('kasbonTxId').value);
  if (!t) return;
  const amt = parseRibuan(document.getElementById('kasbonPayInput').value) || 0;
  t.paidAmount = (t.paidAmount || 0) + amt;
  if (t.paidAmount >= t.total) t.status = 'lunas';
  saveState();
  closeModal('kasbonPayModal');
  renderTransactions();
  renderDashboard();
  showToast('Pembayaran kasbon disimpan');
}

function buildReceiptHtml(tx) {
  const s = state.settings;
  const fontCss = (s.receiptFont === 'custom' && s.customFontData)
    ? "'CustomReceiptFont', monospace"
    : (s.receiptFont || 'monospace');
  return `
    <div style="font-family:${fontCss};font-size:12px;max-width:280px;margin:0 auto;">
      ${s.showLogo && s.logo ? `<div style="text-align:center;margin-bottom:6px;"><img src="${s.logo}" style="max-width:64px;max-height:64px;border-radius:8px;object-fit:contain;" /></div>` : ''}
      <div style="text-align:center;font-weight:bold;font-size:14px;">${escapeHtml(s.storeName)}</div>
      <div style="text-align:center;font-size:11px;">${escapeHtml(s.address)}<br>${escapeHtml(s.phone)}</div>
      ${s.showHeader && s.headerText ? `<div style="text-align:center;margin-top:4px;font-size:11px;">${escapeHtml(s.headerText)}</div>` : ''}
      <hr style="border:none;border-top:1px dashed #999;margin:6px 0;" />
      <div>Tgl: ${formatDateTime(tx.date)}</div>
      ${s.showCashier ? `<div>Kasir: ${escapeHtml(tx.cashier)}</div>` : ''}
      <div>Pelanggan: ${escapeHtml(tx.customerName || 'Umum')}</div>
      <hr style="border:none;border-top:1px dashed #999;margin:6px 0;" />
      ${(tx.items || []).map(it => `
        <div style="display:flex;justify-content:space-between;">
          <span>${escapeHtml(it.name)} x${it.qty}</span>
          <span>${formatRp(it.sell * it.qty)}</span>
        </div>
      `).join('')}
      <hr style="border:none;border-top:1px dashed #999;margin:6px 0;" />
      ${s.showDiscount && tx.discount ? `<div style="display:flex;justify-content:space-between;"><span>Diskon</span><span>-${formatRp(tx.discount)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:13px;"><span>TOTAL</span><span>${formatRp(tx.total)}</span></div>
      ${s.showStatus ? `<div>Status: ${tx.status.toUpperCase()} (${tx.paymentMethod.toUpperCase()})</div>` : ''}
      ${s.showFooter && s.footerText ? `<div style="text-align:center;margin-top:8px;font-size:11px;">${escapeHtml(s.footerText)}</div>` : ''}
    </div>
  `;
}

function openReceiptModal(txId) {
  const tx = state.transactions.find(x => x.id === txId);
  if (!tx) return;
  currentReceiptTxId = tx.id;
  document.getElementById('printArea').innerHTML = buildReceiptHtml(tx);
  openModal('receiptModal');
}

function sendCurrentWhatsApp() {
  const tx = state.transactions.find(x => x.id === currentReceiptTxId);
  if (!tx) return;
  const lines = [
    `*${state.settings.storeName}*`,
    `Tanggal: ${formatDateTime(tx.date)}`,
    `---`,
    ...(tx.items || []).map(i => `${i.name} x${i.qty} = ${formatRp(i.sell * i.qty)}`),
    `---`,
    `*TOTAL: ${formatRp(tx.total)}* (${tx.status.toUpperCase()})`
  ];
  const phone = (tx.customerWa || '').replace(/[^0-9]/g, '');
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
  window.open(url, '_blank');
}

// ================= BLUETOOTH THERMAL & SETTINGS =================
async function connectBluetoothPrinter() {
  if (!navigator.bluetooth) return showToast('Web Bluetooth tidak didukung di browser ini');
  try {
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb']
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
    const chars = await service.getCharacteristics();
    btCharacteristic = chars.find(c => c.properties.write || c.properties.writeWithoutResponse) || chars[0];
    document.getElementById('btDeviceInfo').textContent = `Terhubung: ${device.name || 'Printer Thermal'}`;
    showToast('Printer terhubung');
  } catch (e) {
    showToast('Gagal menghubungkan printer');
  }
}

async function printCurrentBluetooth() {
  if (!btCharacteristic) return showToast('Hubungkan printer Bluetooth di menu Atur terlebih dahulu');
  const tx = state.transactions.find(x => x.id === currentReceiptTxId);
  if (!tx) return;
  const text = `${state.settings.storeName}\n${formatDateTime(tx.date)}\n----------------\n` +
    tx.items.map(i => `${i.name} x${i.qty} ${formatRp(i.sell * i.qty)}`).join('\n') +
    `\n----------------\nTOTAL: ${formatRp(tx.total)}\n\n\n`;
  await btCharacteristic.writeValue(new TextEncoder().encode(text));
  showToast('Struk dikirim ke printer');
}

async function testBluetoothPrint() {
  if (!btCharacteristic) return showToast('Printer belum terhubung');
  await btCharacteristic.writeValue(new TextEncoder().encode(`${state.settings.storeName}\nTEST PRINT OK\n\n\n`));
  showToast('Test print dikirim');
}

function loadSettingsForm() {
  const s = state.settings;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };

  setVal('setStoreName', s.storeName);
  setVal('setPhone', s.phone);
  setVal('setAddress', s.address);
  setVal('setCashierName', s.cashierName);
  setChk('setPinEnabled', s.pinEnabled);
  setVal('setOwnerPin', s.ownerPin);
  setChk('setAllowNegativeStock', s.allowNegativeStock);
  setVal('setPaperWidth', s.paperWidth);
  setVal('setTemplateStyle', s.templateStyle);
  setVal('setHeaderText', s.headerText);
  setVal('setFooterText', s.footerText);
  setChk('setShowHeader', s.showHeader);
  setChk('setShowFooter', s.showFooter);
  setChk('setShowCashier', s.showCashier);
  setChk('setShowBarcode', s.showBarcode);
  setChk('setShowDiscount', s.showDiscount);
  setChk('setShowStatus', s.showStatus);
  setChk('setShowLogo', s.showLogo);
  setVal('setReceiptFont', s.receiptFont || 'monospace');
  const fnEl = document.getElementById('setFontName');
  if (fnEl) fnEl.textContent = s.customFontName ? `Font aktif: ${s.customFontName}` : 'Belum ada font kustom';
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('dbCountProducts', state.products.length);
  setTxt('dbCountSuppliers', state.suppliers.length);
  setTxt('dbCountPurchases', state.purchases.length);
  setTxt('dbCountTransactions', state.transactions.length);
  const prev = document.getElementById('setLogoPreview');
  if (prev) {
    if (s.logo) { prev.src = s.logo; prev.style.display = 'block'; }
    else { prev.style.display = 'none'; }
  }
}

function saveSettings() {
  const s = state.settings;
  const getVal = (id) => document.getElementById(id)?.value ?? '';
  const getChk = (id) => !!document.getElementById(id)?.checked;

  s.storeName = getVal('setStoreName').trim() || 'Kasir Retail Offline';
  s.phone = getVal('setPhone').trim();
  s.address = getVal('setAddress').trim();
  s.cashierName = getVal('setCashierName').trim() || 'Kasir 1';
  s.pinEnabled = getChk('setPinEnabled');
  s.ownerPin = getVal('setOwnerPin').trim() || '1234';
  s.allowNegativeStock = getChk('setAllowNegativeStock');
  s.paperWidth = getVal('setPaperWidth');
  s.templateStyle = getVal('setTemplateStyle');
  s.headerText = getVal('setHeaderText');
  s.footerText = getVal('setFooterText');
  s.showHeader = getChk('setShowHeader');
  s.showFooter = getChk('setShowFooter');
  s.showCashier = getChk('setShowCashier');
  s.showBarcode = getChk('setShowBarcode');
  s.showDiscount = getChk('setShowDiscount');
  s.showStatus = getChk('setShowStatus');
  s.showLogo = getChk('setShowLogo');
  s.receiptFont = getVal('setReceiptFont') || 'monospace';

  saveState();
  updateOwnerLockUI();
  updateHeaderBrand();
  showToast('Pengaturan disimpan');
}

// ================= ONBOARDING & LOGO =================
function updateHeaderBrand() {
  const storeName = (state.settings.storeName && state.settings.storeName !== 'Toko Kasir Offline') ? state.settings.storeName : 'NEXORA';
  const hdr = document.getElementById('headerStoreName');
  if (hdr) hdr.textContent = storeName;
  const sbTitle = document.getElementById('sidebarBrandTitle');
  if (sbTitle) sbTitle.textContent = storeName;
  const logoEl = document.getElementById('headerLogo');
  if (logoEl) {
    if (state.settings.logo) {
      logoEl.src = state.settings.logo;
      logoEl.style.display = 'block';
    } else {
      logoEl.style.display = 'none';
    }
  }
  const sbLogo = document.getElementById('sidebarBrandLogo');
  if (sbLogo) {
    if (state.settings.logo) {
      sbLogo.src = state.settings.logo;
      sbLogo.classList.remove('nexora-brand-logo');
    } else {
      sbLogo.src = './icon-192.png';
      sbLogo.classList.add('nexora-brand-logo');
    }
  }
}

function checkOnboarding() {
  if (state.settings.isConfigured === true) return;
  tempOnboardingLogo = state.settings.logo || '';
  document.getElementById('onbStoreName').value = state.settings.storeName || '';
  document.getElementById('onbAddress').value = state.settings.address || '';
  document.getElementById('onbPhone').value = state.settings.phone || '';
  document.getElementById('onbCashierName').value = state.settings.cashierName || 'Kasir 1';
  const prev = document.getElementById('onbLogoPreview');
  if (prev) prev.style.display = tempOnboardingLogo ? 'block' : 'none';
  openModal('onboardingModal');
}

function handleLogoUpload(event, target) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxDim = 200;
      let w = img.width, h = img.height;
      if (w > h && w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
      else if (h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; }
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/png', 0.85);
      if (target === 'onboarding') {
        tempOnboardingLogo = dataUrl;
        const p = document.getElementById('onbLogoPreview');
        if (p) { p.src = dataUrl; p.style.display = 'block'; }
      } else {
        state.settings.logo = dataUrl;
        saveState();
        updateHeaderBrand();
        const p = document.getElementById('setLogoPreview');
        if (p) { p.src = dataUrl; p.style.display = 'block'; }
        previewSettingsReceipt();
        showToast('Logo toko diperbarui');
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearLogo(target) {
  if (target === 'onboarding') {
    tempOnboardingLogo = '';
    const inp = document.getElementById('onbLogoInput');
    const prev = document.getElementById('onbLogoPreview');
    if (inp) inp.value = '';
    if (prev) prev.style.display = 'none';
  } else {
    state.settings.logo = '';
    saveState();
    updateHeaderBrand();
    const inp = document.getElementById('setLogoInput');
    const prev = document.getElementById('setLogoPreview');
    if (inp) inp.value = '';
    if (prev) prev.style.display = 'none';
    previewSettingsReceipt();
    showToast('Logo toko dihapus');
  }
}

function saveOnboarding() {
  const name = document.getElementById('onbStoreName').value.trim();
  if (!name) return showToast('Nama Toko wajib diisi');
  state.settings.storeName = name;
  state.settings.address = document.getElementById('onbAddress').value.trim();
  state.settings.phone = document.getElementById('onbPhone').value.trim();
  state.settings.cashierName = document.getElementById('onbCashierName').value.trim() || 'Kasir 1';
  state.settings.logo = tempOnboardingLogo || '';
  state.settings.isConfigured = true;
  saveState();
  updateHeaderBrand();
  loadSettingsForm();
  closeModal('onboardingModal');
  showToast('Setup toko selesai!');
}

function skipOnboarding() {
  state.settings.isConfigured = true;
  saveState();
  closeModal('onboardingModal');
}

// ================= CUSTOM RECEIPT FONT =================
function applyCustomFont() {
  let styleEl = document.getElementById('customReceiptFontStyle');
  if (!state.settings.customFontData) {
    if (styleEl) styleEl.remove();
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'customReceiptFontStyle';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@font-face { font-family: 'CustomReceiptFont'; src: url('${state.settings.customFontData}'); font-display: swap; }`;
}

function handleFontUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('Ukuran font maksimal 2 MB agar penyimpanan tetap ringan');
    event.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    state.settings.customFontData = e.target.result;
    state.settings.customFontName = file.name;
    state.settings.receiptFont = 'custom';
    saveState();
    applyCustomFont();
    loadSettingsForm();
    previewSettingsReceipt();
    showToast(`Font "${file.name}" diterapkan`);
  };
  reader.readAsDataURL(file);
}

function clearCustomFont() {
  state.settings.customFontData = '';
  state.settings.customFontName = '';
  if (state.settings.receiptFont === 'custom') state.settings.receiptFont = 'monospace';
  const inp = document.getElementById('setFontInput');
  if (inp) inp.value = '';
  saveState();
  applyCustomFont();
  loadSettingsForm();
  previewSettingsReceipt();
  showToast('Font kustom dihapus');
}

// ================= PELANGGAN & KAS BANK =================
let selectedCustomerName = '';

function renderCustomersPage() {
  const el = document.getElementById('pelangganList');
  if (!el) return;
  const map = {};
  state.transactions.forEach(t => {
    const name = t.customerName || 'Umum';
    if (!map[name]) map[name] = { name, phone: t.customerWa || '-', txCount: 0, total: 0, kasbon: 0, lastDate: t.date };
    map[name].txCount++;
    map[name].total += (t.total || 0);
    if (t.customerWa) map[name].phone = t.customerWa;
    if (t.date > map[name].lastDate) map[name].lastDate = t.date;
    if (t.status === 'kasbon') map[name].kasbon += Math.max(0, (t.total || 0) - (t.paidAmount || 0));
  });

  const all = Object.values(map);
  const totalKasbon = all.reduce((s, c) => s + c.kasbon, 0);
  const totalTx = state.transactions.length;
  const setTxt = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
  setTxt('custKpiTotal', all.length);
  setTxt('custKpiActive', all.filter(c => c.txCount > 0).length);
  setTxt('custKpiKasbon', formatRp(totalKasbon));
  setTxt('custKpiTx', totalTx);

  const q = (document.getElementById('custSearch')?.value || '').toLowerCase();
  const filt = document.getElementById('custFilter')?.value || 'all';
  const sort = document.getElementById('custSort')?.value || 'name';

  let list = all.filter(c => {
    const matchQ = !q || c.name.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q);
    const matchF = filt === 'all' || (filt === 'kasbon' && c.kasbon > 0) || (filt === 'lunas' && c.kasbon === 0);
    return matchQ && matchF;
  });

  list.sort((a, b) => {
    if (sort === 'tx') return b.txCount - a.txCount;
    if (sort === 'total') return b.total - a.total;
    if (sort === 'kasbon') return b.kasbon - a.kasbon;
    return a.name.localeCompare(b.name);
  });

  const custIcon = (n) => `./src/design-kit/NEXORA_Customer_Design_Kit_v1.0/NEXORA_Customer_Design_Kit_v1.0/assets/icons/${n}.svg`;
  if (!list.length) {
    el.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);padding:28px;">
      <img src="${custIcon('users')}" width="36" height="36" alt="" style="opacity:0.5;margin-bottom:8px;" />
      <div style="font-weight:700;color:var(--text);">Pelanggan tidak ditemukan</div>
      <div style="font-size:12px;">Transaksi POS &amp; Kasbon akan otomatis mencatat pelanggan di sini.</div>
    </div>`;
    return;
  }

  const desktopRows = list.map((c, idx) => {
    const init = c.name.charAt(0).toUpperCase();
    return `
      <tr style="cursor:pointer;" onclick="selectCustomer('${escapeHtml(c.name)}')">
        <td>${idx + 1}</td>
        <td>
          <div class="row" style="gap:10px;">
            <span style="width:32px;height:32px;border-radius:999px;background:var(--primary-soft);color:var(--primary);font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${init}</span>
            <b>${escapeHtml(c.name)}</b>
          </div>
        </td>
        <td style="color:var(--muted);">${escapeHtml(c.phone || '-')}</td>
        <td>${c.txCount}</td>
        <td><b>${formatRp(c.total)}</b></td>
        <td style="color:${c.kasbon > 0 ? 'var(--danger)' : 'var(--muted)'};font-weight:700;">${formatRp(c.kasbon)}</td>
        <td><span style="padding:3px 10px;border-radius:999px;background:rgba(16,185,129,0.14);color:var(--success);font-size:11px;font-weight:700;">✓ Aktif</span></td>
        <td><button class="btn btn-sm btn-outline" style="min-height:44px;min-width:44px;" onclick="event.stopPropagation();selectCustomer('${escapeHtml(c.name)}')" title="Detail"><img src="${custIcon('eye')}" width="16" height="16" alt="Detail" /></button></td>
      </tr>
    `;
  }).join('');

  const mobileCards = list.map(c => `
    <div class="card" onclick="selectCustomer('${escapeHtml(c.name)}')">
      <div class="row-between">
        <div>
          <div style="font-weight:700;">${escapeHtml(c.name)}</div>
          <div style="font-size:12px;color:var(--muted);">${c.txCount} transaksi • Total: ${formatRp(c.total)}</div>
        </div>
        ${c.kasbon > 0 ? `<span style="color:var(--danger);font-weight:700;font-size:12px;">Kasbon: ${formatRp(c.kasbon)}</span>` : '<span style="color:var(--success);font-size:12px;">Lunas</span>'}
      </div>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="card inv-desktop-table" style="padding:0;overflow-x:auto;">
      <table class="inv-desktop-table">
        <thead><tr><th>No</th><th>Nama Pelanggan</th><th>No. HP</th><th>Transaksi</th><th>Total Belanja</th><th>Kasbon</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${desktopRows}</tbody>
      </table>
    </div>
    <div class="inv-mobile-cards">${mobileCards}</div>
  `;

  if (selectedCustomerName && map[selectedCustomerName]) selectCustomer(selectedCustomerName);
  else if (list.length) selectCustomer(list[0].name);
}

function selectCustomer(name) {
  selectedCustomerName = name;
  const panel = document.getElementById('customerDetailPanel');
  if (!panel) return;
  const txs = state.transactions.filter(t => (t.customerName || 'Umum') === name);
  const total = txs.reduce((s, t) => s + (t.total || 0), 0);
  const kasbon = txs.filter(t => t.status === 'kasbon').reduce((s, t) => s + Math.max(0, (t.total || 0) - (t.paidAmount || 0)), 0);
  const lastDate = txs[0]?.date ? formatDateTime(txs[0].date) : '-';
  const phone = txs.find(t => t.customerWa)?.customerWa || '-';
  const custIcon = (n) => `./src/design-kit/NEXORA_Customer_Design_Kit_v1.0/NEXORA_Customer_Design_Kit_v1.0/assets/icons/${n}.svg`;

  panel.innerHTML = `
    <div style="font-weight:800;font-size:13px;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px;">Ringkas Pelanggan</div>
    <div class="row" style="gap:10px;margin-bottom:14px;">
      <span style="width:42px;height:42px;border-radius:999px;background:var(--primary-soft);color:var(--primary);font-weight:800;font-size:17px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${escapeHtml(name.charAt(0).toUpperCase())}</span>
      <div>
        <div style="font-weight:800;font-size:15px;">${escapeHtml(name)}</div>
        <div style="font-size:12px;color:var(--muted);">${escapeHtml(phone)}</div>
      </div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;margin-bottom:14px;">
      <div class="row-between"><span style="color:var(--muted);">Total Belanja</span><b>${formatRp(total)}</b></div>
      <div class="row-between"><span style="color:var(--muted);">Jumlah Transaksi</span><b>${txs.length}</b></div>
      <div class="row-between"><span style="color:var(--muted);">Saldo Kasbon</span><b style="color:${kasbon > 0 ? 'var(--danger)' : 'var(--success)'};">${formatRp(kasbon)}</b></div>
      <div class="row-between"><span style="color:var(--muted);">Transaksi Terakhir</span><span style="font-size:11px;">${lastDate}</span></div>
    </div>
    <button class="btn btn-outline btn-block" style="min-height:44px;" onclick="switchPage('struk');setTxFilter('${kasbon > 0 ? 'kasbon' : 'all'}')"><img src="${custIcon('history')}" width="16" height="16" alt="" /> Lihat Riwayat Transaksi</button>
  `;
}

function renderKasBankPage() {
  if (!Array.isArray(state.manualCash)) state.manualCash = [];
  const cashSales = state.transactions.filter(t => t.paymentMethod === 'cash').reduce((s, t) => s + (t.total || 0), 0);
  const bankSales = state.transactions.filter(t => t.paymentMethod === 'qris').reduce((s, t) => s + (t.total || 0), 0);
  const poOut = state.purchases.reduce((s, p) => s + (p.paidAmount || 0), 0);
  const manIn = state.manualCash.filter(m => m.type === 'in').reduce((s, m) => s + m.amount, 0);
  const manOut = state.manualCash.filter(m => m.type === 'out').reduce((s, m) => s + m.amount, 0);
  const net = (cashSales + bankSales + manIn) - (poOut + manOut);

  document.getElementById('kbCashIn').textContent = formatRp(cashSales + manIn);
  document.getElementById('kbBankIn').textContent = formatRp(bankSales);
  document.getElementById('kbCashOut').textContent = formatRp(poOut + manOut);
  document.getElementById('kbNet').textContent = formatRp(net);

  const kbChart = document.getElementById('kbChart');
  if (kbChart) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('id-ID', { weekday: 'short' });
      const dayIn = state.transactions.filter(t => (t.date || '').slice(0, 10) === key && t.paymentMethod !== 'kasbon').reduce((s, t) => s + (t.total || 0), 0)
        + state.manualCash.filter(m => (m.date || '').slice(0, 10) === key && m.type === 'in').reduce((s, m) => s + m.amount, 0);
      days.push({ label, val: dayIn });
    }
    const maxV = Math.max(10000, ...days.map(d => d.val));
    kbChart.innerHTML = days.map(d => {
      const h = Math.max(6, Math.round((d.val / maxV) * 75));
      return `<div class="chart-col" title="${formatRp(d.val)}">
        <div class="chart-bar" style="height:${h}px;width:100%;background:linear-gradient(180deg,var(--primary),var(--primary-dark));border-radius:6px 6px 0 0;"></div>
        <div style="font-size:10px;color:var(--muted);margin-top:4px;">${d.label}</div>
      </div>`;
    }).join('');
  }

  const el = document.getElementById('kbManualList');
  if (!el) return;
  el.innerHTML = state.manualCash.map(m => `
    <div style="padding:8px 0;border-bottom:1px solid var(--border);">
      <div class="row-between">
        <div>
          <div style="font-weight:700;font-size:13px;">${escapeHtml(m.note || '-')}</div>
          <div style="font-size:11px;color:var(--muted);">${formatDateTime(m.date)}</div>
        </div>
        <b style="color:${m.type === 'in' ? 'var(--success)' : 'var(--danger)'};">${m.type === 'in' ? '+' : '-'}${formatRp(m.amount)}</b>
      </div>
    </div>
  `).join('') || '<div style="text-align:center;color:var(--muted);font-size:12px;padding:16px 0;">Belum ada mutasi kas manual.</div>';
}

function parseRibuan(val) {
  return Number(String(val ?? '').replace(/\D/g, '')) || 0;
}
function fmtRibuan(val) {
  const n = Number(val);
  return (val === '' || val == null || isNaN(n)) ? '' : n.toLocaleString('id-ID');
}
function formatRibuanInput(el) {
  const raw = String(el.value || '').replace(/\D/g, '');
  el.value = raw ? Number(raw).toLocaleString('id-ID') : '';
}

function saveManualCash() {
  if (!Array.isArray(state.manualCash)) state.manualCash = [];
  const type = document.getElementById('kbManualType').value;
  const amount = Number(String(document.getElementById('kbManualAmt').value || '').replace(/\D/g, '')) || 0;
  const note = document.getElementById('kbManualNote').value.trim();
  if (amount <= 0) return showToast('Nominal harus lebih dari 0');
  state.manualCash.unshift({ id: uid('kb'), date: nowISO(), type, amount, note });
  saveState();
  document.getElementById('kbManualAmt').value = '';
  document.getElementById('kbManualNote').value = '';
  renderKasBankPage();
  showToast('Catatan kas disimpan');
}

function previewSettingsReceipt() {
  const dummy = {
    id: 'PREVIEW',
    date: nowISO(),
    cashier: state.settings.cashierName,
    customerName: 'Pelanggan Contoh',
    items: [{ name: 'Contoh Produk', qty: 2, sell: 15000 }],
    discount: 0,
    total: 30000,
    paymentMethod: 'cash',
    status: 'lunas'
  };
  document.getElementById('settingsReceiptPreview').innerHTML = buildReceiptHtml(dummy);
}

// ================= BACKUP & RESTORE JSON =================
function updateBackupReminderBanner() {
  const el = document.getElementById('dashBackupBanner');
  if (!el || typeof todayStr !== 'function') return;
  const doneToday = localStorage.getItem('nexora_last_backup_date') === todayStr();
  el.style.display = doneToday ? 'none' : 'block';
  if (typeof updateNotifBadge === 'function') updateNotifBadge();
}

function exportBackupJSON() {
  downloadFile(`backup_kasir_${todayStr()}.json`, JSON.stringify(state, null, 2), 'application/json');
  try { localStorage.setItem('nexora_last_backup_date', todayStr()); } catch (_) {}
  updateBackupReminderBanner();
  showToast('Backup JSON diunduh');
}

function importBackupJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.products)) {
        return showToast('Format file backup tidak valid');
      }
      state = { ...defaultState(), ...parsed };
      saveState();
      initAppFeatures();
      showToast('Data berhasil di-restore');
    } catch (_) {
      showToast('Gagal membaca file JSON');
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

// ================= STOK ONLY PAGE + MODE STOCK OPNAME =================
let stokOpnameMode = false;
let stokOpnameCounts = {};

function toggleStockOpnameMode(force) {
  stokOpnameMode = typeof force === 'boolean' ? force : !stokOpnameMode;
  if (stokOpnameMode) {
    stokOpnameCounts = {};
    (state.products || []).forEach(p => { stokOpnameCounts[p.id] = Number(p.stock || 0); });
  }
  const btn = document.getElementById('stokOpnameToggleBtn');
  const bar = document.getElementById('stokOpnameBar');
  if (btn) btn.style.display = stokOpnameMode ? 'none' : 'inline-flex';
  if (bar) bar.style.display = stokOpnameMode ? 'flex' : 'none';
  renderStokOnlyPage();
}

function updateOpnameCount(id, val) {
  const num = Math.max(0, Number(val) || 0);
  stokOpnameCounts[id] = num;
  const p = (state.products || []).find(x => x.id === id);
  const diffEl = document.getElementById('opDiff-' + id);
  if (p && diffEl) {
    const diff = num - Number(p.stock || 0);
    diffEl.textContent = diff > 0 ? `+${diff}` : String(diff);
    diffEl.style.color = diff === 0 ? 'var(--muted)' : (diff > 0 ? '#10b981' : '#ef4444');
  }
}

function saveStockOpname() {
  const changes = [];
  (state.products || []).forEach(p => {
    const phys = stokOpnameCounts[p.id];
    const sys = Number(p.stock || 0);
    if (typeof phys === 'number' && phys !== sys) {
      changes.push({ p, sys, phys, diff: phys - sys });
    }
  });
  if (changes.length === 0) {
    showToast('Tidak ada selisih stok untuk disimpan');
    toggleStockOpnameMode(false);
    return;
  }
  if (!confirm(`Simpan hasil stock opname untuk ${changes.length} produk yang berubah?`)) return;
  const note = (document.getElementById('opnameNoteInput')?.value || '').trim() || 'Stock Opname';
  if (!Array.isArray(state.mutations)) state.mutations = [];
  changes.forEach(c => {
    c.p.stock = c.phys;
    state.mutations.unshift({
      id: uid('mut'),
      date: nowISO(),
      productId: c.p.id,
      productName: c.p.name,
      type: 'opname',
      qty: c.diff,
      note: `${note} (${c.sys} → ${c.phys})`
    });
  });
  saveState();
  const noteEl = document.getElementById('opnameNoteInput');
  if (noteEl) noteEl.value = '';
  renderProductsList();
  renderDashboard();
  toggleStockOpnameMode(false);
  showToast(`Stock opname disimpan (${changes.length} produk diperbarui)`);
}

function renderStokOnlyPage() {
  const listEl = document.getElementById('stokOnlyList');
  const sumEl = document.getElementById('stokSummaryGrid');
  if (!listEl) return;
  const q = (document.getElementById('stokSearchInput')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('stokFilterStatus')?.value || 'all';
  const prods = (state.products || []).filter(p => {
    const matchQ = !q || (p.name || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
    const low = (p.stock || 0) <= (p.minStock || 0);
    const matchS = statusFilter === 'all' || (statusFilter === 'low' ? low : !low);
    return matchQ && matchS;
  });
  const totalSku = (state.products || []).length;
  const lowCount = (state.products || []).filter(p => (p.stock || 0) <= (p.minStock || 0)).length;
  const totalUnit = (state.products || []).reduce((s, p) => s + (Number(p.stock) || 0), 0);
  const totalAsset = (state.products || []).reduce((s, p) => s + ((Number(p.stock) || 0) * (Number(p.cost) || 0)), 0);
  if (sumEl) {
    sumEl.innerHTML = `
      <div class="stat-card"><div class="stat-label">Total Produk (SKU)</div><div class="stat-val">${totalSku.toLocaleString('id-ID')}</div></div>
      <div class="stat-card"><div class="stat-label">Total Unit Stok</div><div class="stat-val" style="color:var(--primary);">${totalUnit.toLocaleString('id-ID')}</div></div>
      <div class="stat-card"><div class="stat-label">Stok Menipis</div><div class="stat-val" style="color:var(--danger,#ef4444);">${lowCount.toLocaleString('id-ID')}</div></div>
      <div class="stat-card"><div class="stat-label">Nilai Aset Stok</div><div class="stat-val" style="color:#10b981;">${formatRp(totalAsset)}</div></div>
    `;
  }
  if (prods.length === 0) {
    listEl.innerHTML = `<div style="text-align:center;color:var(--muted);padding:20px;">Produk tidak ditemukan.</div>`;
    return;
  }
  listEl.innerHTML = `<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;">
    <thead><tr style="border-bottom:1px solid var(--border);text-align:left;">
      <th style="padding:8px;">Produk</th>
      <th style="padding:8px;">Stok Sistem</th>
      ${stokOpnameMode ? `<th style="padding:8px;">Stok Fisik</th><th style="padding:8px;">Selisih</th>` : `<th style="padding:8px;">Min. Stok</th><th style="padding:8px;">Status</th>`}
    </tr></thead>
    <tbody>${prods.map(p => {
      const low = (p.stock || 0) <= (p.minStock || 0);
      const sys = Number(p.stock || 0);
      const phys = stokOpnameCounts[p.id] ?? sys;
      const diff = phys - sys;
      return `<tr style="border-bottom:1px solid var(--border);">
        <td style="padding:10px 8px;"><b>${escapeHtml(p.name)}</b><div style="font-size:11px;color:var(--muted);">${escapeHtml(p.barcode || '-')}</div></td>
        <td style="padding:10px 8px;font-weight:800;color:${low ? '#ef4444' : 'var(--text)'};">${sys.toLocaleString('id-ID')} ${escapeHtml(p.unit || 'pcs')}</td>
        ${stokOpnameMode ? `
          <td style="padding:8px;"><input type="number" min="0" value="${phys}" style="width:90px;padding:6px 8px;font-weight:700;" oninput="updateOpnameCount('${p.id}', this.value)" /></td>
          <td style="padding:10px 8px;font-weight:800;" id="opDiff-${p.id}"><span style="color:${diff === 0 ? 'var(--muted)' : (diff > 0 ? '#10b981' : '#ef4444')};">${diff > 0 ? '+' + diff : diff}</span></td>
        ` : `
          <td style="padding:10px 8px;color:var(--muted);">${Number(p.minStock || 0).toLocaleString('id-ID')}</td>
          <td style="padding:10px 8px;"><span style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;background:${low ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.14)'};color:${low ? '#ef4444' : '#10b981'};">${low ? 'Menipis' : 'Aman'}</span></td>
        `}
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

// ================= NOTIFIKASI MODAL =================
function collectNotifications() {
  const items = [];
  (state.products || []).forEach(p => {
    if ((p.stock || 0) <= (p.minStock || 0)) {
      items.push({ type: 'warn', text: `Stok menipis: <b>${escapeHtml(p.name)}</b> (sisa ${p.stock || 0} ${escapeHtml(p.unit || 'pcs')})` });
    }
    if (p.expired) {
      const days = Math.ceil((new Date(p.expired) - new Date()) / 86400000);
      if (days <= 30) {
        items.push({ type: 'danger', text: `Mendekati expired: <b>${escapeHtml(p.name)}</b> (${days <= 0 ? 'sudah lewat' : days + ' hari lagi'})` });
      }
    }
  });
  const kasbonTotal = (state.transactions || []).filter(t => t.payMethod === 'kasbon' && !t.paid).reduce((s, t) => s + Math.max(0, (t.total || 0) - (t.paidAmount || 0)), 0);
  if (kasbonTotal > 0) items.push({ type: 'info', text: `Kasbon pelanggan belum lunas: <b>${formatRp(kasbonTotal)}</b>` });
  const tempoTotal = (state.purchases || []).filter(p => p.payMethod === 'tempo' && !p.paid).reduce((s, p) => s + Math.max(0, (p.total || 0) - (p.paidAmount || 0)), 0);
  if (tempoTotal > 0) items.push({ type: 'info', text: `Hutang tempo supplier belum lunas: <b>${formatRp(tempoTotal)}</b>` });
  if (typeof todayStr === 'function' && localStorage.getItem('nexora_last_backup_date') !== todayStr()) {
    items.push({ type: 'warn', text: `Pengingat: Anda belum melakukan <b>backup data</b> hari ini.` });
  }
  return items;
}

function updateNotifBadge() {
  const badge = document.getElementById('notifBadge');
  if (!badge) return;
  const count = collectNotifications().length;
  badge.style.display = count > 0 ? 'inline-block' : 'none';
  badge.textContent = count > 9 ? '9+' : String(count);
}

function openNotifModal() {
  const listEl = document.getElementById('notifList');
  const items = collectNotifications();
  if (listEl) {
    listEl.innerHTML = items.length === 0
      ? `<div style="text-align:center;color:var(--muted);padding:18px;">Tidak ada notifikasi saat ini. Semua aman.</div>`
      : items.map(it => {
          const col = it.type === 'danger' ? '#ef4444' : it.type === 'warn' ? '#f59e0b' : 'var(--primary)';
          return `<div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border);border-left:3px solid ${col};font-size:13px;background:var(--surface);">${it.text}</div>`;
        }).join('');
  }
  updateNotifBadge();
  openModal('notifModal');
}
