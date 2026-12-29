# NEXORA by AXIRON — Retail Lite (Offline-First PWA)

Aplikasi manajemen toko & kasir POS **100% offline-first** berbasis **HTML5, CSS3, ES Modules, Vite, Dexie.js (IndexedDB), dan PWA**.

## Fitur Utama (9 Modul)
1. **Dashboard** — Omzet, laba kotor/bersih, jumlah struk, kasbon, hutang supplier, grafik 7 hari, peringatan stok, produk terlaris.
2. **Penjualan (POS)** — Split-screen tablet, barcode scanner (USB/Kamera), keranjang, diskon, hold/resume, tunai/QRIS/kasbon, cetak struk & WhatsApp.
3. **Produk & Stok** — CRUD produk, auto-crop foto 1:1, kategori, mutasi/opname stok, import/export CSV.
4. **Pembelian (PO)** — Nota belanja multi-item, pembayaran tunai/tempo, pelunasan hutang supplier.
5. **Pelanggan** — Daftar pelanggan otomatis & riwayat kasbon/cicilan.
6. **Supplier** — Master data supplier & hutang tempo.
7. **Laporan** — Penjualan, laba rugi, arus kas, filter periode, export CSV.
8. **Kas & Bank** — Kas tunai, QRIS/Bank, catatan kas masuk/keluar manual.
9. **Pengaturan** — Profil toko, logo, custom font struk (`.ttf`/`.woff2`), PIN Owner, backup/restore JSON.

## Pengembangan Lokal
```bash
npm install
npm run dev      # Jalankan dev server
npm run build    # Build produksi ke dist/
```
