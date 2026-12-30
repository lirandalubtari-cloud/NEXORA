# NEXORA Dashboard Design Kit — v0.1

Kit ini disiapkan dari screenshot Dashboard "Toko Kasir Offline" yang dikirim.
Arah visual yang dituju: NEXORA Premium Futuristic — navy gelap, cyan/teal sebagai aksen,
kontras nyaman, tampilan rapi, modern, dan tetap ringan untuk perangkat Android/tablet.

## Isi
- `nexora-dashboard-tokens.css` — token warna, radius, bayangan, dan kelas permukaan awal.
- `assets/dashboard-atmosphere.svg` — tekstur latar sangat halus.
- `assets/icons/*.svg` — ikon garis sederhana untuk dashboard.

## Pemetaan komponen Dashboard
1. Header aplikasi: tombol menu, nama aplikasi, indikator/status, tombol tema.
2. Tab dashboard dan laporan/arus kas: segmented navigation, mudah disentuh.
3. Status shift: panel ringkas dengan status shift, nama kasir/kas, modal awal, tombol tutup shift.
4. Ringkasan hari ini: omzet, untung bersih, jumlah struk, kasbon pelanggan, hutang tempo supplier.
5. Grafik omzet 7 hari: panel chart dengan pilihan metrik; tetap tampil baik jika data kosong.
6. Peringatan penting: daftar alert stok rendah, gunakan warna warning dan teks yang jelas.
7. Produk terlaris: daftar ringkas, nama produk di kiri dan jumlah terjual di kanan.

## Prinsip responsif
- Jangan meniru zoom browser 67%. Buat layout yang nyaman pada zoom 100%.
- Desktop/tablet: ringkasan dapat 2 kolom; grafik dan daftar memakai lebar yang tersedia.
- Android portrait: ringkasan menjadi 1 kolom atau grid 2 kolom hanya jika setiap tile tetap terbaca;
  jika sempit, 1 kolom. Tombol sentuh minimal 44px.
- Hindari teks terlalu kecil, panel terlalu rapat, dan horizontal scrolling.
- Pertahankan urutan informasi: shift -> ringkasan -> grafik -> peringatan -> produk terlaris.

## Catatan
Asset ini adalah fondasi visual, bukan implementasi UI. Antigravity harus menyesuaikan asset
dengan struktur proyek yang sudah ada dan tidak mengganti data, fungsi, event, atau aturan bisnis.
