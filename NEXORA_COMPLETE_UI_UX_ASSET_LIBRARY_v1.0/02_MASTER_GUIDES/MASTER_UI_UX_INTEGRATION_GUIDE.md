# NEXORA by AXIRON — Master UI/UX Asset Integration Guide
Version 1.0

## Tujuan
Paket ini menggabungkan seluruh design kit halaman NEXORA yang tersedia: Dashboard, POS, Produk & Stok, Pembelian, Pelanggan, Supplier, Laporan, Kas & Bank, Pengaturan, dan Sidebar global. Setiap kit asli dipertahankan agar file aset, CSS, referensi, dan prompt per modul tidak hilang.

## Aturan utama
1. Jangan menerapkan seluruh CSS sekaligus secara membabi buta. Audit struktur aplikasi dan petakan setiap modul terlebih dahulu.
2. Sidebar, header, theme manager, typography, spacing, card, form, button, modal, badge, table, chart, dan responsive rules harus menjadi Design System global.
3. CSS khusus modul hanya mengatur komposisi dan kebutuhan modul tersebut. Hindari duplikasi token global.
4. Kedua tema harus konsisten secara struktur: Light dan Dark memiliki layout, urutan, ukuran, dan hierarki yang sama; hanya token warna/effect yang berubah.
5. Pertahankan business logic, data, localStorage/IndexedDB keys, transaksi, kalkulasi, routing, printer, backup/restore, dan event handlers.
6. Jangan membuat tombol dekoratif atau data dummy permanen.
7. Jangan menghapus komponen existing sebelum dependensi dan handler dipetakan.
8. Jangan menggunakan screenshot sebagai background halaman. Screenshot hanya referensi visual; implementasi harus berupa HTML/CSS/SVG komponen nyata.
9. Jangan mengganti logo resmi NEXORA/AXIRON jika aset logo resmi sudah ada di project.
10. Jangan menyatakan selesai tanpa screenshot aktual Light/Dark dan pengujian interaksi.

## Isi design kits
- Dashboard — ringkasan operasional, KPI, grafik, alert, produk terlaris.
- POS — area katalog produk, keranjang, pembayaran, aksi transaksi.
- Inventory — stok, pencarian, kategori, kartu/daftar produk, aksi stok.
- Purchase Order — daftar pembelian dan alur pengadaan.
- Customer — daftar pelanggan dan ringkasan kasbon.
- Supplier — data supplier dan informasi tempo.
- Report — periode, KPI, arus kas, export, histori shift.
- Kas & Bank — saldo, pencatatan kas, mutasi.
- Settings — keamanan, printer, struk, master data, backup/restore.
- Sidebar — navigasi global, icon tiles, active state, offline panel, footer, background Light/Dark.

## Cara kerja yang wajib diikuti

### Tahap 0 — Persiapan dan baseline
- Buat branch Git baru atau checkpoint/backup project.
- Identifikasi entry point, file HTML/JS/CSS, modul, router, theme state, dan storage.
- Catat ukuran viewport dan breakpoint yang sudah dipakai.
- Petakan setiap tombol/form ke handler existing.
- Catat semua key localStorage/IndexedDB dan format backup.
- Jangan melakukan refactor business logic dalam pekerjaan UI.

### Tahap 1 — Audit seluruh asset
- Buka setiap ZIP dalam `01_DESIGN_KITS`.
- Baca README dan prompt yang ada di tiap kit.
- Buat daftar aset per modul: CSS, SVG, PNG/WebP, font, mockup, dan instruksi.
- Cek nama file dan konflik CSS/asset path.
- Jika ada versi dashboard lama v0.1, gunakan hanya sebagai riwayat/referensi; prioritas desain adalah Dashboard v1.0 Light/Dark.
- Jangan mengganti file aset asli secara diam-diam.

### Tahap 2 — Bangun Design System global dahulu
Buat struktur global terpusat, misalnya:
- `assets/nexora/icons/`
- `assets/nexora/backgrounds/`
- `styles/tokens.css`
- `styles/themes.css`
- `styles/components.css`
- `styles/layout.css`
- `styles/sidebar.css`

Standarkan:
- Warna Light/Dark
- Typography dan skala ukuran
- Spacing scale
- Border/radius/shadow
- Icon size dan icon tile
- Button variants
- Input/select/textarea
- Card/panel
- KPI/metric tile
- Table/list
- Badge/status
- Modal/drawer
- Chart container
- Empty/loading/error states
- Focus/hover/active/disabled states

Jangan mengubah identitas visual yang sudah disetujui: Light memakai dasar terang dengan aksen merah; Dark memakai navy gelap dengan teal/cyan. Gunakan warna spesifik dari masing-masing kit bila sudah ditentukan. Hindari mencampur aksen merah dan teal secara acak pada satu tema.

### Tahap 3 — Terapkan Sidebar dan Shell
- Terapkan Sidebar global dari Sidebar Visual Assets.
- Perbaiki logo/brand, icon tile, active indicator, offline panel, footer.
- Integrasikan dengan theme manager existing.
- Pertahankan routing dan drawer behavior.
- Pastikan sidebar tidak menduplikasi header.
- Uji seluruh sembilan navigasi dan active state.
- Uji encoding UTF-8 agar tidak muncul karakter rusak seperti `â—□`.

### Tahap 4 — Terapkan halaman satu per satu
Urutan implementasi yang disarankan:
1. Dashboard (halaman acuan komponen global)
2. Produk & Stok
3. POS
4. Pembelian (PO)
5. Pelanggan
6. Supplier
7. Laporan
8. Kas & Bank
9. Pengaturan

Untuk setiap modul:
- Baca prompt dan README kit modul.
- Terapkan asset CSS/SVG/mockup yang sesuai.
- Reuse komponen global, jangan membuat card/button baru yang tidak konsisten.
- Ubah layout dan styling, bukan alur bisnis.
- Pertahankan semua data binding dan event handler.
- Ambil screenshot Light dan Dark.
- Uji desktop, tablet, Android.
- Tunggu persetujuan sebelum pindah ke modul berikutnya.

### Tahap 5 — Responsive requirements
Uji minimal:
- Desktop 1366×768 dan 1440×900
- Tablet 768×1024
- Android 390×844 dan 360×800

Prinsip:
- Desktop dapat memakai multi-column layout sesuai modul.
- Tablet mengurangi jumlah kolom bila ruang tidak cukup.
- Android memakai satu kolom untuk form/list, kecuali POS yang memang memiliki komposisi khusus.
- Touch target minimal 44px.
- Tidak ada horizontal overflow yang tidak disengaja.
- Hindari font terlalu kecil dan jangan mengandalkan browser zoom 67%.
- Header dan sidebar/drawer harus usable di layar sempit.

### Tahap 6 — Validasi dan QA
Periksa:
- Semua tombol, link, filter, dropdown, tab, modal, form.
- Theme switch Light/Dark.
- Keyboard focus dan aksesibilitas dasar.
- Tidak ada error console.
- Tidak ada asset 404.
- Tidak ada broken image atau SVG.
- Tidak ada CSS cascade yang menimpa komponen baru.
- Tidak ada duplikasi event listener.
- Tidak ada perubahan data setelah UI-only refactor.
- Semua transaksi dan perhitungan tetap sama.
- Backup/restore tetap kompatibel.

## Definisi selesai
Sebuah modul hanya diterima jika:
- Screenshot aktual cocok dengan arah desain kit.
- Light dan Dark keduanya selesai.
- Responsive sesuai ukuran target.
- Semua interaksi existing lulus.
- Tidak ada regresi data/business logic.
- Antigravity menyerahkan daftar file berubah dan hasil tes.
- Pemilik aplikasi menyetujui screenshot.

## Jika implementasi meleset
Jangan menambahkan CSS patch acak. Lakukan:
1. Bandingkan screenshot target dan hasil.
2. Identifikasi elemen yang belum berubah.
3. Temukan selector/markup yang sebenarnya dirender.
4. Periksa CSS specificity, import order, dan theme class.
5. Perbaiki sumber masalah.
6. Kirim screenshot ulang.

