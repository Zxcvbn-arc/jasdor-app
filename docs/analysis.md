# Analisis Website & Spesifikasi Rebuild Frontend: `https://nugraha.jasdor.page/`

**Status Dokumen**: Fase 1 — Analisis Saja (tanpa penulisan kode atau instalasi paket)  
**Target URL**: `https://nugraha.jasdor.page/`  
**Rencana Stack**: Next.js (App Router), TypeScript, Tailwind CSS  

> **Catatan Metodologi & Keterbatasan Akses:**
> - Setiap temuan ditandai secara eksplisit dengan **`[Terverifikasi]`** (diamati langsung dari DOM, stylesheet terkompilasi, network request, atau interaksi browser) atau **`[Asumsi]`** (inferensi arsitektur/rekomendasi implementasi).
> - **Elemen/Halaman yang Tidak Dapat Diakses / Tidak Dijalankan:**
>   1. `https://nugraha.jasdor.page/sitemap.xml` mengembalikan **HTTP 404** (tidak ada sitemap XML).
>   2. `robots.txt` (`HTTP 200`) tidak mencantumkan direktif `Sitemap:`.
>   3. Evaluasi JS runtime (`window.getComputedStyle()`, `document.fonts`, `img.naturalWidth`/`naturalHeight`) tidak didukung di sandbox browser runner (`evaluate` unavailable). Seluruh token desain diverifikasi langsung dari CSS stylesheet yang dimuat (`/_next/static/css/e4772f5ad7305a13.css`, `/_next/static/css/9824a535d9288b26.css`, `/_next/static/css/b16bca7d9eea7d45.css`), inline `<style data-href="jasdor-tema-manis-mint">`, request font `.woff2`, atribut HTML, dan pengukuran `boundingBox()`.
>   4. **Geolokasi (`Lokasi` / `Lokasi saya`)**: Klik tombol memicu skeleton loading (`aria-busy="true"`), tetapi koordinat geolokasi tidak tersedia di headless browser sehingga daftar outlet terdekat tidak termuat.
>   5. **Submit Order Nyata (`/kirim`)**: Sengaja dihentikan sebelum membuka WhatsApp/mengirim pesanan asli; hanya validasi field wajib (`Nama`) yang diuji.
>   6. **Hasil Pelacakan Pesanan Valid (`/pesanan`)**: Hanya empty-state dan validasi form kosong yang teramati karena tidak ada kode pesanan aktif yang valid.

---

## 1. Sitemap, Rute, Jenis Template & Prioritas

Sumber penemuan rute: pengecekan `sitemap.xml` (404), `robots.txt`, navigasi/utility bar beranda, tombol brand, flow keranjang/checkout, dan footer.

| URL | Status HTTP | Sumber Penemuan | Jenis Template | Prioritas Rebuild | Status |
| :--- | :---: | :--- | :--- | :---: | :---: |
| `/` | 200 | Entry URL | **Storefront Home** (`Masthead` + `Utility Table` + `Brand Grid` + `Nearby` + `Contact` + `WiFi` + `Callout` + `How-to`) | **P0 (Kritis)** | `[Terverifikasi]` |
| `/outlet` | 200 | Klik brand card di `/` atau `"Ubah"` outlet di `/cart` | **Split Directory & Search** (`Sticky Headbar + Search` + `2-Col Split`: daftar outlet & sidebar info) | **P0 (Kritis)** | `[Terverifikasi]` |
| `/menu` | 200 | Klik outlet berstatus `BUKA` di `/outlet` atau `"Tambah menu lagi"` di `/cart` | **Catalog & Customizer** (`Sticky Headbar + Search + Category Tabs` + `Product Grid` + `Floating Cart Bar` + `Modal Customizer`) | **P0 (Kritis)** | `[Terverifikasi]` |
| `/cart` | 200 | Klik CTA `"Keranjang"` pada floating bar `/menu` | **Split Cart Summary** (`Headbar` + `2-Col Split`: daftar item + stepper & ringkasan harga) | **P0 (Kritis)** | `[Terverifikasi]` |
| `/ubah?edit=...&from=cart` | 200 | Klik tombol `"Ubah"` pada item di `/cart` | **Item Customizer Screen** (menggunakan ulang template `.j-screen` 2-kolom dari modal `/menu`) | **P1 (Tinggi)** | `[Terverifikasi]` |
| `/kirim` | 200 | Klik CTA `"Lanjut kirim pesanan"` di `/cart` | **Split Checkout Form** (`<form>` membungkus `Headbar` + `2-Col Split`: form data pemesan & accordion rincian + CTA WhatsApp) | **P0 (Kritis)** | `[Terverifikasi]` |
| `/pesanan` | 200 | Link `PESANAN` di utility bar `/` | **Order Lookup & Active List** (`Headbar` + `Panel Form Pencarian` + `Active Orders` + `Callout`) | **P1 (Tinggi)** | `[Terverifikasi]` |
| `/testimoni` | 200 | Link `TESTIMONI` di utility bar `/` | **Masonry Gallery + Lightbox** (`Headbar` + `CSS Columns Grid` + `Fullscreen Snap Lightbox`) | **P2 (Sedang)** | `[Terverifikasi]` |
| `/sitemap.xml` (dan rute tak dikenal) | 404 | Cek `sitemap.xml` | **Custom 404 Shell** (`Halaman tidak ditemukan` + CTA kembali ke `/`) | **P2 (Sedang)** | `[Terverifikasi]` |

### Pengelompokan Template
1. **Storefront Home** (`/`): Halaman tunggal utama. `[Terverifikasi]`
2. **Split Two-Column Layout (`.j-split`)**: Dipakai bersama oleh `/outlet`, `/cart`, dan `/kirim` (desktop/tablet `>=720px` 2 kolom dengan sidebar sticky; mobile 1 kolom). `[Terverifikasi]`
3. **Catalog + Tabs + Floating Bar (`/menu`)**: Grid produk responsif (2/4/5 kolom) dengan tab kategori dan floating bar. `[Terverifikasi]`
4. **Product Customizer (`.j-screen`)**: Dipakai sebagai modal overlay di `/menu` dan halaman terdedikasi di `/ubah`. `[Terverifikasi]`
5. **Single-Column Utility / Gallery (`/pesanan`, `/testimoni`, `404`)**: Shell `.j-frame` standar dengan `.j-headbar`. `[Terverifikasi]`

---

## 2. Section di Tiap Halaman (Berurutan dari Atas ke Bawah)

### 2.1 Beranda (`/`) `[Terverifikasi]`
Tidak ada `<nav>` header atau menu hamburger. Seluruh konten berada di dalam `.j-frame`:
1. **Masthead (`.j-masthead`)**: Logo toko `44×44px` (`order: -1`, rotasi `-6deg`), `h1.j-masthead-title` (`"jasdor nugraha"`), dan subjudul deskripsi toko.
2. **Top Utility Bar (`.j-table`)**: 4 kolom sejajar (desktop/tablet) / 4 baris bertumpuk (mobile):
   - `STATUS`: Indikator titik hijau berdenyut (`.j-dot-open`) + `"Buka · melayani pesanan"`.
   - `BAGIKAN` (`<button>`): `"Kirim link toko ini ke teman"` + ikon chevron (menyalin URL & memunculkan toast).
   - `PESANAN` (`<a>` -> `/pesanan`): `"Lacak pesanan yang sudah kamu kirim"` + ikon chevron.
   - `TESTIMONI` (`<a>` -> `/testimoni`): `"Lihat 22 testimoni pembeli"` + ikon chevron.
3. **Brand Picker (`h2.j-section-label` `"Pilih brand"` + `.j-grid2`)**: Grid kartu brand berwarna pastel bergantian (4 kolom `>=1024px`, 2 kolom `>=720px`, 1 kolom `<720px`). Teramati 5 brand: `Kopi Kenangan` (status trouble/readonly, tetap bisa diklik ke `/outlet`), `Tomoro` (`583 outlet buka`), `Janji Jiwa` (`Voucher habis`), `Fore` (`400 outlet buka`), `Chatime` (`407 outlet buka` / dinamis dari API).
4. **Nearest Outlet (`section` `"Outlet terdekat"`)**: Kartu `.j-table` tunggal berisi tombol `LOKASI` (`"Pakai lokasiku untuk mencari outlet terdekat"`).
5. **Contact & Pickup Bar (`.j-table`)**: 3 kolom: `WHATSAPP` (`https://wa.me/6285137243763...`), `CHANNEL` (`https://whatsapp.com/channel/...`), dan `AMBIL` (`"Diambil sendiri di outlet"`).
6. **WiFi Outlet (`h2.j-section-label` `"WiFi outlet"` + `.j-table.j-wifi-table`)**: 3 kolom (`kopikenangan`, `Tomoro Coffee`, `Fore Guest`) dengan pil logo putih, SSID, password, dan ikon salin.
7. **Service Fee Notice (`.j-note.j-callout[data-tone="info"]`)**: Info bahwa harga sudah termasuk biaya layanan dan pemesanan diselesaikan via WhatsApp.
8. **How It Works (`section.j-how`)**: Pil `"Panduan singkat"`, `h2` `"Empat langkah sampai kopimu siap."`, grid 2×2 langkah bernomor `01`–`04`, dan catatan bawah `aside.j-how-note` (`"Perlu diingat"`).
9. **Footer (`footer.j-shell-foot`)**: Teks statis `"Pesanan diproses oleh jasdor nugraha."` (tanpa tautan).

### 2.2 Pilih Outlet (`/outlet`) `[Terverifikasi]`
1. **Sticky Header & Search (`.j-sticky`)**:
   - `.j-headbar`: Tombol `Kembali` (`/`), kicker `"Pilih outlet"`, logo brand, jumlah outlet (mis. `583`), dan tombol refresh status.
   - `.j-search`: Input `"Cari outlet atau alamat"` + tombol `"Lokasi saya"`.
2. **Split Main (`.j-split-main` -> `.j-olist`)**: Daftar baris outlet (`.j-orow`, 2 kolom di `>=1024px`, 1 kolom di `<1024px`), masing-masing berisi badge `BUKA`/`TUTUP`, nama outlet, alamat, dan penanda `OUTLET TERPILIH` jika aktif. Baris `TUTUP` berstatus `disabled`.
3. **Split Side (`.j-split-side`)**: Info callout sticky (`"Cari yang paling dekat"`, serta callout peringatan brand jika sedang tutup/trouble).

### 2.3 Katalog Menu (`/menu`) `[Terverifikasi]`
1. **Sticky Header, Search & Tabs (`.j-sticky`)**:
   - `.j-headbar`: Tombol `Kembali` (`/outlet`), nama outlet & brand, tombol ganti outlet/info aturan brand.
   - `.j-search`: Input pencarian menu (tombol `"Hapus"` muncul saat ada query).
   - **Category Tablist**: Tab horizontal yang dapat di-scroll dengan indikator aktif `.j-tab-ink`.
2. **Brand Alert / Rules Banner** *(kondisional)*: Callout peringatan & tombol `"Lihat aturan Kopi Kenangan"` saat brand sedang gangguan/tutup.
3. **Product Grid (`--j-tile-cols`: 2/4/5 kolom)**: Kartu menu (`.j-tile`) dengan gambar produk (atau kolase 2×2 untuk `PAKET`), nama menu, harga/badge `Habis`, dan indikator `.j-tile-in` (`"N di keranjang"`) jika sudah masuk keranjang.
4. **Floating Cart Bar (`.j-bar`)** *(kondisional jika keranjang > 0)*: Menampilkan ringkasan `"N item · perkiraan Rp ..."` dan tombol `"Keranjang"` (`/cart`). Pada mobile `<720px`, menempel penuh di bawah dan menyembunyikan `.j-shell-foot`.
5. **Customizer Modal (`.j-screen`)** *(saat klik item)*: Dialog 2 kolom (`920px` di `>=1024px`, `600px` di `>=720px`, fullscreen di mobile) berisi hero produk, grup opsi radio (`wajib · pilih 1`), grup checkbox collapsible (`Syrup`/`Topping`), input `Catatan`, stepper jumlah, dan CTA `"Tambah · Rp ..."` (atau `"Toko lagi tutup"` disabled).

### 2.4 Keranjang (`/cart`) `[Terverifikasi]`
1. **Headbar (`.j-headbar`)**: `Kembali` (`/menu`), kicker `"Pesanan kamu"`, judul `"Keranjang"`, tombol ghost `"Kosongkan"`.
2. **Split Main (`.j-split-main`)**:
   - Panel `"Ambil di"` outlet terpilih + tombol `"Ubah"` (`/outlet`).
   - Daftar kartu item (`.j-line`): nama, ringkasan opsi, harga diskon vs harga coret, `.j-stepper` (hapus/kurang/qty/tambah), dan link `"Ubah"` (`/ubah?edit=...&from=cart`).
   - Tombol sekunder `"Tambah menu lagi"` (`/menu`).
3. **Split Side (`.j-split-side`)**:
   - Ringkasan `.j-amounts` (`N item`, `Biaya layanan: Termasuk`, `Harga resmi outlet` coret, `.j-total` `Total bayar`).
   - Callout `"Bayar lewat WhatsApp"`.
   - CTA utama `"Lanjut kirim pesanan"` (`/kirim`).

### 2.5 Ubah Pesanan (`/ubah?edit=...&from=cart`) `[Terverifikasi]`
1. **Customizer Screen (`.j-screen`)**: Menggunakan layout 2-kolom yang sama dengan modal `/menu`, menampilkan kicker `UBAH PESANAN`, seluruh opsi varian/topping dengan state terpilih sebelumnya, stepper jumlah, dan CTA `"Simpan · Rp ..."`.

### 2.6 Kirim Pesanan (`/kirim`) `[Terverifikasi]`
Seluruh halaman dibungkus `<form class="contents">`:
1. **Headbar (`.j-headbar`)**: `Kembali` (`/cart`), kicker `"Langkah terakhir"`, judul `"Kirim pesanan"`.
2. **Split Main (`.j-split-main` -> `.j-panel`)**:
   - Input `Nama` (`#public-name`, `maxlength="18"`, wajib diisi).
   - Input `WhatsApp` (`#public-phone`, `maxlength="20"`, `inputmode="tel"`, opsional).
   - Baris read-only `Outlet` dan `Bayar` (`"Diurus jasdor nugraha lewat WhatsApp"`).
3. **Split Side (`.j-split-side`)**:
   - Accordion `.j-fold` (`"Lihat pesanan N item · Rp ..."` / `"Sembunyikan pesanan"`).
   - Ringkasan `.j-amounts` dan callout peringatan (`"WhatsApp terbuka setelah ini..."`).
   - Tombol submit `"Kirim lewat WhatsApp"`.

### 2.7 Pesanan Saya (`/pesanan`) `[Terverifikasi]`
1. **Headbar (`.j-headbar`)**: `Kembali` (`/`) + `"Lacak"` / `"Pesanan saya"`.
2. **Lookup Form (`<form class="j-panel">`)**: Input `Nomor` (`#shop-order-code`, placeholder `"K7QM-2XPA"`, `autocapitalize="characters"`) + tombol `"Cari pesanan"`.
3. **Active Orders Section**: Menampilkan empty-state callout `"Belum ada pesanan aktif di perangkat ini."` (atau daftar pesanan aktif `[Asumsi]`).
4. **Info Callout & Footer**: Penjelasan bahwa riwayat tersimpan di browser perangkat ini, diikuti `.j-shell-foot`.

### 2.8 Testimoni (`/testimoni`) `[Terverifikasi]`
1. **Headbar (`.j-headbar`)**: `Kembali` (`/`), `"jasdor nugraha"` / `"Testimoni"`, penghitung `"22 foto"`.
2. **Masonry Gallery (`<ul class="columns-2 gap-2 px-4 pb-6 pt-3 sm:columns-3">`)**: 22 tombol tile foto (`/testimoni/<hash>?m=732f1fc52acf`).
3. **Footer (`.j-shell-foot`)**.
4. **Lightbox Overlay** *(saat foto diklik)*: Galeri layar penuh gelap dengan tombol `X` dan scroll horizontal `snap-x snap-mandatory`.

---

## 3. Komponen Bersama (Shared Components)

| Nama Komponen | Varian / State | Props yang Diusulkan `[Asumsi]` | Dipakai di Halaman | Status |
| :--- | :--- | :--- | :--- | :---: |
| `StoreShell` (`.j-frame`) | Default (`max-w-[1200px]` di `>=720px`, `460px` di mobile); dengan/tanpa `.j-shell-foot` | `children`, `showFooter?: boolean`, `theme?: 'manis-mint'` | Semua halaman | `[Terverifikasi]` / `[Asumsi]` |
| `Headbar` (`.j-headbar`) | Sticky (`.j-sticky`), dengan `actions` kanan, dengan/tanpa `SearchBar` & `Tabs` | `backHref`, `kicker?`, `title`, `rightSlot?`, `sticky?` | `/outlet`, `/menu`, `/cart`, `/kirim`, `/pesanan`, `/testimoni` | `[Terverifikasi]` / `[Asumsi]` |
| `SearchBar` (`.j-search`) | Dengan tombol lokasi (`"Lokasi saya"`), dengan tombol `"Hapus"`, inline di `>=720px` | `value`, `onChange`, `placeholder`, `rightAction?` | `/outlet`, `/menu` | `[Terverifikasi]` / `[Asumsi]` |
| `TablePanel` (`.j-table` / `.j-panel`) | Multi-kolom horizontal (`>=720px`) -> baris vertikal (`<720px`); klik/salin/link | `items: { label, value, href?, onClick?, icon?, statusDot? }[]` | `/`, `/cart`, `/kirim`, `/pesanan` | `[Terverifikasi]` / `[Asumsi]` |
| `BrandCard` (`.j-cell`) | `.j-cell-live`, `.j-cell-readonly`, 4 pastel tint (`4n+1..4`) | `brand`, `statusText`, `tintIndex`, `onSelect`, `isReadonly?` | `/` | `[Terverifikasi]` / `[Asumsi]` |
| `Callout` (`.j-note.j-callout`) | `data-tone="info"`, alert (`.j-how-alert`), note dengan tail (`aside.j-how-note`) | `tone: 'info' \| 'warning' \| 'alert'`, `icon`, `title`, `description` | `/`, `/outlet`, `/menu`, `/cart`, `/kirim`, `/pesanan` | `[Terverifikasi]` / `[Asumsi]` |
| `PillButton` (`.j-btn` / `.j-iconbtn`) | Primary (`--j-accent`), Secondary, Ghost, Disabled, Icon-only (`44×44px`) | `variant`, `size`, `disabled`, `loading`, `leftIcon`, `rightIcon`, `onClick` | Semua halaman | `[Terverifikasi]` / `[Asumsi]` |
| `QuantityStepper` (`.j-stepper`) | `qty === 1` (ikon trash), `qty > 1` (ikon minus), batas stok | `quantity`, `min`, `max?`, `onIncrement`, `onDecrement`, `onRemove` | `/menu` (modal), `/ubah`, `/cart` | `[Terverifikasi]` / `[Asumsi]` |
| `ProductCustomizer` (`.j-screen`) | Modal dialog (di `/menu`) vs Full page (di `/ubah`), 2-kolom (`>=1024px`) vs 1-kolom | `item`, `initialSelection?`, `mode: 'modal' \| 'page'`, `isStoreClosed?`, `onSubmit`, `onClose` | `/menu`, `/ubah` | `[Terverifikasi]` / `[Asumsi]` |
| `AmountsSummary` (`.j-amounts`) | Dengan/tanpa harga coret outlet, dengan `.j-fold` collapsible | `itemCount`, `serviceFeeLabel`, `officialPrice?`, `totalPrice`, `collapsibleItems?` | `/cart`, `/kirim` | `[Terverifikasi]` / `[Asumsi]` |
| `FloatingCartBar` (`.j-bar`) | Floating bottom-right card (`>=720px`), full-width sticky bottom (`<720px`) | `itemCount`, `estimatedTotal`, `href` | `/menu` | `[Terverifikasi]` / `[Asumsi]` |
| `SkeletonLoader` (`.j-skel`) | Shimmer gradient (nonaktif saat `prefers-reduced-motion: reduce`) | `rows`, `variant` | `/` (Lokasi), `/outlet` `[Asumsi]` | `[Terverifikasi]` / `[Asumsi]` |
| `Toast` (Sonner) | Pill dark-green (`--j-toast-bg`), teks putih, ikon mint | `message` | `/`, `/menu`, `/cart` `[Asumsi]` | `[Terverifikasi]` / `[Asumsi]` |

---

## 4. Design Token

Seluruh nilai di bawah ini diambil langsung dari stylesheet terkompilasi dan `<style data-href="jasdor-tema-manis-mint">` untuk tema aktif `data-theme="manis" data-variant="manis-mint"` `[Terverifikasi]`.

### 4.1 Warna
| Token CSS | Nilai Hex / CSS | Penggunaan |
| :--- | :--- | :--- |
| `body` background | `#dff1ec` | Latar belakang luar frame |
| `--j-bg` | `#f2fcf8` | Latar belakang utama `.j-frame` (`theme-color`) |
| `--j-surface` | `#dbefe8` | Surface sekunder / kartu netral |
| `--j-card-bg` / `--j-input-bg` | `#ffffff` | Kartu putih, tabel, dan input field |
| `--j-text` / `--j-ink` | `#0f3b30` | Teks utama, ikon gelap, tombol lingkaran `.j-cell-go` |
| `--j-muted` | `#53756c` | Teks sekunder, subjudul, footer |
| `--j-quiet` | `#77948c` | Teks sangat redup / placeholder |
| `--j-divider` / `--j-hairline` | `#dbefe8` / `#e4f4ef` | Pemisah baris internal dan border input (`1.5px`) |
| `--j-accent` / `-600` / `-700` | `#08775c` / `#07664f` / `#065844` | Tombol utama, label key tabel, state aktif |
| `--j-on-accent` | `#ffffff` | Teks di atas warna aksen |
| `--j-hover` | `color-mix(in srgb, #08775c 6%, transparent)` | Hover state tombol, baris tabel, dan brand card |
| `--j-cell-tint-1` .. `-4` | `#d6f5e9`, `#fff1d6`, `#e0eeff`, `#ffe3ec` | Warna pastel bergantian kartu brand (`4n+1..4`) |
| `--j-toast-bg` / `-text` / `-icon` | `#0f3b30` / `#ffffff` / `#90c2b6` | Sonner toast pill |
| `.j-dot-open` | `#1f9d55` | Indikator status toko buka (+ glow 18%) |
| `.j-how-alert` | `#b42318` | Warna teks/ikon peringatan & validasi error |

### 4.2 Tipografi
- **Body (`--j-font-body`)**: `Nunito`, `system-ui`, `sans-serif` (weight `200–1000`, default bold `--j-bold: 800`, input `600`).
- **Display (`--j-font-display`)**: `Fredoka`, `system-ui`, `sans-serif` (weight `300–700`, `--j-display-weight: 600`).
- **Skala Ukuran**:
  - `h1.j-masthead-title`: `28px`, `line-height: 1.05`, `font-weight: 600`, display font.
  - `.j-bar-total`: `19px`, display font.
  - `.j-cell-name`: `16px`, `font-weight: 600`, display font.
  - `.j-field` (input): `16px`, `line-height: 1.5`, `font-weight: 600` (mencegah auto-zoom iOS).
  - `.j-headbar-title` & `h2.j-section-label`: `15px`, `line-height: 1.2`.
  - `.j-btn`: `14px`, `font-weight: 800`.
  - `.j-table` value & `.j-tile-name`: `13px`.
  - `.j-masthead-sub`: `12px`.
  - `.j-section-label span`, `.j-cell-meta`, `.j-shell-foot`: `11px`.
  - `.j-kicker` & `.j-tile-meta`: `10px` (`kicker`: uppercase, `letter-spacing: 0.12em`, `font-weight: 800`).
  - `.j-table` key: `9px` (uppercase, `letter-spacing: 0.14em`, `font-weight: 800`).

### 4.3 Spacing, Radius & Shadow
- **Spacing**: `--j-side: 18px`, `--j-tile-gap: 12px`, `--j-tile-pad: 8px`, `--j-frame-pad: 4px 18px 16px`, `.j-headbar` `min-height: 64px` (`padding: 10px 18px`), `.j-btn` `min-height: 44px` (`padding: 11px 16px`), `.j-iconbtn` `44×44px`, `.j-field` `min-height: 48px` (`padding: 11px 14px`).
- **Radius**:
  - `--j-frame-radius`: `28px` (mobile `>=481px`, hilang di `>=720px`)
  - `--j-card-radius`: `24px` (kartu, tabel, floating bar)
  - `--j-media-radius`: `18px`
  - `.j-masthead-mark`: `14px` (`44×44px`, rotasi `-6deg`)
  - Logo box di `.j-cell`: `12px` (`74×52px`)
  - `--j-btn-radius`, `--j-pill`, `--j-input-radius`, `--j-toast-radius`: `999px` (pill penuh)
- **Shadow**:
  - `--j-frame-shadow`: `0 8px 30px rgba(15, 59, 48, 0.12)`
  - `--j-card-shadow` / `--j-btn-shadow` / `--j-input-shadow`: `0 2px 10px rgba(15, 59, 48, 0.08)`
  - `--j-toast-shadow`: `0 10px 30px rgba(15, 59, 48, 0.25)`
  - `--j-bar-shadow`: `0 -6px 20px rgba(15, 59, 48, 0.06)`

### 4.4 Breakpoints (`@media`)
- `max-width: 360px`: Penyesuaian lebar kolom `.j-gutter-row` (`74px minmax(0,1fr)`).
- `max-width: 380px`: `.j-actions` menjadi `1fr`.
- `max-width: 480px` / `min-width: 481px`: Border-radius & shadow `.j-frame`.
- `min-width: 720px` (**Tablet / Small Desktop**): `.j-frame` `max-width: 1200px` borderless; `.j-table` menjadi kolom horizontal; `.j-grid2` 2 kolom; `--j-tile-cols` 4 kolom; `.j-split` 2 kolom (`minmax(0,1fr) minmax(300px,360px)`); search bar masuk sejajar ke `.j-headbar`; `.j-bar` menjadi floating card kanan bawah; `.j-screen-inner` menjadi modal `600px`.
- `min-width: 1024px` (**Desktop**): `.j-grid2` 4 kolom; `--j-tile-cols` 5 kolom; `.j-olist` 2 kolom; `.j-screen-inner` dengan hero menjadi modal 2 kolom `920px`.
- `prefers-reduced-motion: reduce`: Mematikan animasi shimmer, pulse, dan transisi.

---

## 5. Interaksi & Kebutuhan Client Component (`"use client"`)

| Fitur / Interaksi | Perilaku yang Diamati | Butuh Client Component? | Status |
| :--- | :--- | :---: | :---: |
| **Bagikan Toko & Salin WiFi** | `navigator.clipboard.writeText` + memicu Sonner toast | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Geolokasi Outlet Terdekat** | `navigator.geolocation` + state `aria-busy` skeleton + fetch API | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Pilihan Brand & Outlet** | Menyimpan state brand/outlet terpilih (client store/localStorage) & navigasi ke `/outlet` atau `/menu` | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Pencarian Live (`/outlet`, `/menu`)** | Filter daftar outlet/menu secara real-time + tombol `"Hapus"` | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Category Tabs (`/menu`)** | Ganti kategori aktif (`aria-current="true"`) + animasi indikator `.j-tab-ink` | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Modal Customizer & `/ubah`** | Pilihan radio/checkbox, validasi wajib/maksimal, disclosure `Syrup`/`Topping`, stepper qty, kalkulasi harga live | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Keranjang & Floating Bar** | Persistensi item keranjang (localStorage/context), stepper +/-/hapus, kosongkan keranjang | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Checkout Form (`/kirim`)** | Validasi input `Nama` (error inline), toggle accordion `.j-fold`, generate URL `wa.me` | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Pelacakan Pesanan (`/pesanan`)** | Validasi input `Nomor`, pembacaan riwayat pesanan lokal browser | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Lightbox Testimoni (`/testimoni`)** | Buka/tutup overlay layar penuh + horizontal snap scroll | **Ya** (`"use client"`) | `[Terverifikasi]` |
| **Shell, Masthead, Callout, How-To, Footer** | Konten statis/presentasional murni tanpa state browser | **Tidak** (Server Component) | `[Asumsi]` |

---

## 6. Daftar Aset & Font

### 6.1 Font (`/_next/static/media/*.woff2`) `[Terverifikasi]`
1. **Nunito** (`--font-jasdor-manis`): `5cc7ff84a6a272e2-s.woff2` (variable weight `200 1000`, `font-display: swap`, fallback `Arial`).
2. **Fredoka** (`--font-jasdor-manis-display`): `75fd644a71365107-s.woff2` (variable weight `300 700`, `font-display: swap`, fallback `Arial`).
3. **Preloaded font di `<head>`**: `2829ce62aa7187e9-s.p.woff2`.

### 6.2 Gambar, Ikon & Manifest `[Terverifikasi]`
- **Favicon & PWA**:
  - `/ikon/favicon?v=08c57a3e113eb7de2f41f85d&shape=2` (PNG)
  - `/ikon/apple?v=08c57a3e113eb7de2f41f85d`
  - `/manifest`
- **Logo Toko**: `/ikon/logo?v=08c57a3e113eb7de2f41f85d` (`88×88`).
- **Logo Brand** (via `next/image` `/_next/image`):
  - `/brands/kopken.png`
  - `/brands/tomoro.png`
  - `/brands/janjiw.png`
  - `/brands/fore.png`
  - `/brands/chatime.png`
- **Foto Produk (`/menu`)**: Gambar menu per brand/outlet (termasuk kolase 2×2 untuk item `PAKET`).
- **Foto Testimoni (`/testimoni`)**: 22 gambar pada `/testimoni/<hash>?m=732f1fc52acf`.
- **Ikon UI**: Inline **Lucide SVG** (`12px`–`22px`, `stroke="currentColor"`, `stroke-width: 2–2.25`) dan 1 ikon **WhatsApp SVG** filled (`12×12px`).

---

## 7. Struktur Folder yang Diusulkan (`[Asumsi]` — Arsitektur Rebuild Next.js App Router)

```text
src/
├── app/
│   ├── layout.tsx              # Root layout (Nunito & Fredoka via next/font/google, Toaster, CartProvider)
│   ├── globals.css             # Tailwind v4 + token CSS tema manis-mint (.jasdor / .j-*)
│   ├── not-found.tsx           # Halaman 404 kustom berbahasa Indonesia
│   ├── page.tsx                # Beranda (/)
│   ├── outlet/page.tsx         # Pilih outlet (/outlet)
│   ├── menu/page.tsx           # Katalog menu & modal customizer (/menu)
│   ├── cart/page.tsx           # Keranjang (/cart)
│   ├── ubah/page.tsx           # Edit item keranjang (/ubah)
│   ├── kirim/page.tsx          # Checkout form & kirim WhatsApp (/kirim)
│   ├── pesanan/page.tsx        # Lacak pesanan (/pesanan)
│   └── testimoni/page.tsx      # Galeri testimoni & lightbox (/testimoni)
├── components/
│   ├── layout/
│   │   ├── StoreShell.tsx      # Wrapper .j-frame & .j-shell-foot
│   │   ├── Headbar.tsx         # .j-headbar & .j-sticky
│   │   └── SplitLayout.tsx     # .j-split (main + sticky side)
│   ├── ui/
│   │   ├── PillButton.tsx      # .j-btn & .j-iconbtn
│   │   ├── Callout.tsx         # .j-note.j-callout
│   │   ├── TablePanel.tsx      # .j-table / .j-panel
│   │   ├── SearchBar.tsx       # .j-search
│   │   ├── QuantityStepper.tsx # .j-stepper
│   │   └── SkeletonLoader.tsx  # .j-skel
│   └── features/
│       ├── BrandGrid.tsx       # .j-grid2 & .j-cell (pastel tints)
│       ├── ProductCustomizer.tsx # .j-screen (dipakai di modal /menu & halaman /ubah)
│       ├── FloatingCartBar.tsx # .j-bar
│       ├── AmountsSummary.tsx  # .j-amounts & .j-fold
│       └── TestimoniLightbox.tsx
├── context/
│   └── CartContext.tsx         # State global keranjang, brand/outlet terpilih, & riwayat pesanan lokal
├── data/                       # Mock/static data atau adapter API publik (/api/public/outlets, dll.)
└── types/
    └── store.ts                # Definisi TypeScript (Brand, Outlet, MenuItem, OptionGroup, CartItem, Order)
```

---

## 8. Urutan Pengerjaan yang Disarankan (`[Asumsi]`)

1. **Fondasi & Design System**: Setup Next.js App Router, TypeScript, Tailwind CSS, konfigurasi font `Nunito` + `Fredoka` (`next/font/google`), dan definisi CSS variables tema `manis-mint` di `globals.css` termasuk breakpoint `720px` dan `1024px`.
2. **Komponen UI Dasar & Layout**: Bangun `StoreShell`, `Headbar`, `SplitLayout`, `TablePanel`, `Callout`, `PillButton`, `SearchBar`, `QuantityStepper`, dan integrasi `sonner` toast.
3. **State Management (`CartContext`) & Tipe Data**: Implementasi tipe `Brand`, `Outlet`, `MenuItem`, `CartItem` serta persistensi `localStorage` untuk outlet terpilih dan keranjang.
4. **Halaman Beranda (`/`) & Custom 404**: Implementasi masthead, utility bar (status, share, link pesanan/testimoni), `BrandGrid`, tombol lokasi, kontak/WiFi copy, dan panduan singkat.
5. **Flow Pemesanan Inti (`/outlet` -> `/menu` -> `/cart` -> `/ubah` -> `/kirim`)**:
   - `/outlet`: Search + filter `BUKA`/`TUTUP` + pilih outlet.
   - `/menu`: Category tabs, grid produk 2/4/5 kolom, `ProductCustomizer` (modal), dan `FloatingCartBar`.
   - `/cart` & `/ubah`: Daftar item dengan stepper, edit opsi via `ProductCustomizer` mode halaman, dan `AmountsSummary`.
   - `/kirim`: Validasi form pemesan, accordion ringkasan, dan builder tautan `wa.me`.
6. **Halaman Pendukung (`/pesanan` & `/testimoni`)**: Form pelacakan pesanan lokal dan galeri masonry 22 foto beserta lightbox snap-scroll.
7. **Verifikasi Responsif & Aksesibilitas**: Uji ulang pada viewport `1440×900`, `768×1024`, dan `375×812`, serta `prefers-reduced-motion: reduce`.
