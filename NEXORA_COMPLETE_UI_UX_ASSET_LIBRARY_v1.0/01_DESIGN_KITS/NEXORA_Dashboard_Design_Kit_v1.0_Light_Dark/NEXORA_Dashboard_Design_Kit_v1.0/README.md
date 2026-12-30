# NEXORA Dashboard Design Kit v1.0 — Light & Dark

Paket awal redesign Dashboard berdasarkan dua screenshot referensi user.

## Arah desain
- Light: putih bersih, permukaan lembut, border tipis, aksen merah/coral untuk identitas UI referensi saat ini; warna status tetap semantik.
- Dark: navy gelap, cyan/teal, kontras nyaman, glow sangat restrained.
- Keduanya memakai struktur komponen yang konsisten tetapi warna, elevasi, dan aksen disesuaikan per mode.

## Isi
- `css/theme-light.css` — token Light Mode.
- `css/theme-dark.css` — token Dark Mode.
- `css/dashboard-components.css` — layout responsif dan komponen dashboard.
- `assets/icons/*.svg` — ikon garis SVG.
- `assets/background/*.svg` — latar grid sangat halus.
- `js/theme-toggle-optional.js` — contoh helper toggle opsional. Jangan dipakai bila proyek sudah memiliki theme manager.
- `PROMPT_ANTIGRAVITY_DASHBOARD.txt` — prompt implementasi.

## Pemetaan dashboard
Header + navigasi; status shift; ringkasan 5 metrik; grafik 7 hari; peringatan penting; produk terlaris.

## Responsif
- 360–390px: ringkasan menjadi satu kolom pada layar sangat sempit, dua kolom bila ruang mencukupi; grafik dan panel bawah satu kolom.
- 768px: ringkasan 3 kolom.
- Desktop: ringkasan 5 kolom, panel bawah dua kolom.
- Tap target minimal 44px.
- Tidak mengandalkan zoom browser 67%.

## Integrasi aman
Asset ini adalah fondasi UI, bukan pengganti implementasi aplikasi. Antigravity wajib audit proyek dulu dan mengadaptasi selector/markup ke kode existing. Jangan mengubah database, schema, data, perhitungan, transaksi, shift, atau business logic.
