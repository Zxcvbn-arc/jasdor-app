<div align="center">

<h1>jasdor</h1>

<p>
  <strong>Storefront pemesanan minuman pickup dengan pembayaran di muka Midtrans Snap, integrasi Kopsu API v1, markup server-side, dan dashboard admin.</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16.5.3-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16.5.3" />
  <img src="https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&logoColor=000000" alt="React 19.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white" alt="Prisma 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
</p>

<p>
  <a href="#ringkasan">Ringkasan</a> ·
  <a href="#fitur-utama">Fitur</a> ·
  <a href="#alur-kerja">Alur Kerja</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#ringkasan-endpoint">API</a> ·
  <a href="docs/api-specs.md">Spesifikasi Kopsu API</a>
</p>

</div>

<!-- TODO: Tambahkan screenshot storefront / dashboard admin di sini jika sudah tersedia -->

---

## Ringkasan

**jasdor** adalah aplikasi web storefront berbasis **Next.js App Router** yang **mengkonsumsi Kopsu API v1** (bukan penyedia API) untuk melayani pemesanan minuman pickup dari 6 merchant: `kopken` (Kopi Kenangan), `tomoro` (Tomoro Coffee), `janjiw` (Janji Jiwa), `fore` (Fore Coffee), `chagee` (Chagee), dan `mixue` (Mixue).

- **Masalah yang diselesaikan:** Pelanggan dapat memilih outlet live, mengkustomisasi minuman, dan membayar di muka lewat **Midtrans Snap**; order baru diteruskan ke Kopsu **hanya setelah pembayaran terkonfirmasi di server**.
- **Untuk siapa:** Pelanggan pickup yang ingin pesan cepat dengan harga transparan, serta pemilik/operator jasdor yang mengelola markup, pembayaran tagihan Kopsu, refund, review, dan laporan laba bersih.

---

## Fitur Utama

- **Katalog & outlet live (6 merchant):** Pencarian outlet (`q`, geolokasi `lat`/`lng`), menu outlet, dan kustomisasi opsi/varian (`only_for`, `variants`, catatan) dengan fallback gambar lokal.
- **Harga jual ber-markup server-side:** Harga dihitung di server menggunakan integer `BigInt` (`modal × (1 + markup%)`, dibulatkan ke atas ke Rp500). Harga modal tidak pernah dikirim ke browser pelanggan.
- **Pembayaran di muka Midtrans Snap:** Validasi cart + verifikasi quote Kopsu sebelum membuat transaksi Snap; webhook diverifikasi dengan Signature Secret Key (SHA-512 timing-safe) dan Get Status API.
- **Dispatch Kopsu atomik & rekonsiliasi:** Klaim status `DIBAYAR → MENGIRIM_KE_KOPSU` secara atomik dengan `Idempotency-Key` persisten, penanganan `in_doubt`/timeout, serta cron rekonsiliasi (`POST /api/cron/reconcile`).
- **Pelacakan pesanan & review pelanggan:** Pelanggan melacak pesanan langsung dari database via token akses acak (48 karakter hex) dan mengirim ulasan setelah status `SELESAI`.
- **Dashboard admin terlindungi:** Login berbasis `scrypt` + sesi DB cookie `httpOnly` + CSRF token untuk memantau KPI/omzet/laba bersih, antrean **Perlu dibayar ke Kopsu**, antrean refund, pelanggan, moderasi review, dan pengaturan markup.

---

## Daftar Isi

- [Ringkasan](#ringkasan)
- [Fitur Utama](#fitur-utama)
- [Alur Kerja](#alur-kerja)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Contoh Pemakaian](#contoh-pemakaian)
- [Ringkasan Endpoint](#ringkasan-endpoint)
- [Struktur Proyek](#struktur-proyek)
- [Keamanan, Rate Limit, dan Penanganan Error](#keamanan-rate-limit-dan-penanganan-error)
- [Kontribusi dan Lisensi](#kontribusi-dan-lisensi)

---

## Alur Kerja

```mermaid
sequenceDiagram
  actor P as Pelanggan
  participant S as Next.js Server
  participant DB as MySQL / MariaDB
  participant M as Midtrans Snap
  participant K as Kopsu API v1
  actor A as Admin

  P->>S: Cari outlet & lihat menu (GET /api/menu)
  S->>K: Fetch /menu/* (X-API-Key di server)
  K-->>S: Data outlet & menu (harga modal)
  S-->>P: Menu ber-markup (tanpa harga modal)

  P->>S: Checkout (POST /api/checkout + checkoutKey)
  S->>K: Validasi outlet, detail produk, & POST /shop/quote
  K-->>S: Total modal terverifikasi
  S->>DB: Simpan order, items, payment (MENUNGGU_PEMBAYARAN)
  S->>M: Create Snap transaction (expiry eksplisit)
  M-->>S: snapToken & snapRedirectUrl
  S-->>P: Redirect ke Midtrans Snap

  M->>S: Webhook notifikasi pembayaran
  S->>M: Konfirmasi ulang via Get Status API
  S->>DB: Verifikasi signature & nominal, SELECT FOR UPDATE -> DIBAYAR
  S->>K: POST /shop/orders (Idempotency-Key persisten)
  K-->>S: odr_... (awaiting_payment / paid)
  S->>DB: Update status & simpan kopsu_payment_json (admin only)

  A->>S: Bayar tagihan Kopsu / tindak lanjuti di /admin
  P->>S: Lacak status & kirim review (GET/POST /api/orders/[token])
```

> [!NOTE]
> Harga minuman di Kopsu dibayar **per order** oleh pemilik (bukan dipotong dari saldo kredit `KR`). Order berstatus `awaiting_payment` masuk ke antrean admin **Perlu dibayar ke Kopsu** di `/admin`.

---

## Tech Stack

| Kategori | Teknologi |
| --- | --- |
| Framework | Next.js `16.5.3` (App Router, Turbopack, `cacheComponents`, `partialPrefetching`) |
| UI Library | React `19.3.1`, TypeScript `5`, Tailwind CSS `4` |
| Ikon & Notifikasi | `lucide-react`, `sonner` |
| Database & ORM | MySQL / MariaDB (diuji dengan XAMPP MariaDB `10.4.32`), Prisma ORM `6` |
| Integrasi Eksternal | Kopsu API v1 (`https://kopsu.app/api/v1`), Midtrans Snap & Status API |
| Kripto & Testing | Node.js built-in `node:crypto` (`scrypt`, SHA-512, `timingSafeEqual`) & `node:test` |

---

## Quick Start

### Prasyarat

- **Node.js** `>= 22` (diperlukan untuk menjalankan unit test TypeScript langsung via `node --test`)
- **MySQL 8** atau **MariaDB 10.4+** (misalnya dari XAMPP)
- **API Key Kopsu** (`MENU_API_KEY`) dengan izin order aktif untuk checkout live
- **Akun Midtrans Sandbox** (Server Key, Client Key, dan Signature Secret Key)

### 1. Instalasi & Database

```bash
npm install
```

Buat database kosong di MySQL/MariaDB (contoh di Windows XAMPP):

```powershell
c:\xampp\mysql\bin\mysql.exe -u root -e "CREATE DATABASE IF NOT EXISTS jasdor_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

### 2. Konfigurasi Environment

Salin [`.env.example`](.env.example) menjadi `.env` (untuk Prisma CLI) atau `.env.local` (untuk Next.js), lalu isi nilainya.

<details>
<summary>Lihat daftar environment variable</summary>

| Variable | Wajib | Keterangan |
| --- | --- | --- |
| `MENU_API_KEY` | Ya | API key Kopsu (server-side **only**, jangan beri prefix `NEXT_PUBLIC_`). |
| `DATABASE_URL` | Ya | Connection string MySQL/MariaDB, mis. `mysql://root:@localhost:3306/jasdor_db`. |
| `ADMIN_SESSION_SECRET` | Ya | String acak panjang (`>= 32` karakter) untuk keamanan sesi admin. |
| `CRON_SECRET` | Ya | Bearer token rahasia untuk `POST /api/cron/reconcile`. |
| `MIDTRANS_ENV` | Ya | `sandbox` atau `production`. |
| `MIDTRANS_SERVER_KEY` | Ya | Server Key Midtrans (server-side **only**). |
| `MIDTRANS_CLIENT_KEY` | Ya | Client Key Midtrans. |
| `MIDTRANS_SIGNATURE_SECRET_KEY` | Ya | Signature Secret Key untuk verifikasi webhook (wajib sejak 28 Oktober 2026). |
| `NEXT_PUBLIC_BASE_URL` | Ya | URL publik aplikasi, mis. `http://localhost:3000`. |
| `DEFAULT_MARKUP_PERCENT` | Opsional | Default markup global (`0`–`500`), contoh: `15`. |
| `QRIS_FEE_BPS` | Opsional | Estimasi biaya gateway dalam basis points (`5` = `0.05%`, `70` = `0.70%`). |

</details>

### 3. Migrasi Prisma & Seed Admin

```bash
npx prisma generate
npx prisma migrate deploy
```

Buat akun admin awal (PowerShell):

```powershell
$env:ADMIN_EMAIL="admin@jasdor.local"; $env:ADMIN_PASSWORD="GantiPasswordAman123"; $env:ADMIN_NAME="Owner"; node scripts/seed-admin.mjs
```

### 4. Jalankan Aplikasi & Verifikasi

```bash
# Development server (http://localhost:3000)
npm run dev

# Verifikasi kode
npx tsc --noEmit
npm run lint
node --test tests/*.test.mjs
npm run build
```

Halaman login admin tersedia di `http://localhost:3000/admin/login`.

<!-- TODO: Tambahkan panduan deploy produksi dan jadwal cron /api/cron/reconcile -->

---

## Contoh Pemakaian

Ambil daftar menu outlet melalui proxy server aplikasi (harga yang dikembalikan **sudah ber-markup**, tanpa mengekspos `MENU_API_KEY` atau harga modal Kopsu):

```bash
curl -s "http://localhost:3000/api/menu?path=/menu/kopken/outlets/out_CONTOH"
```

Contoh response JSON (berdasarkan skema di [`docs/api-specs.md`](docs/api-specs.md) setelah transformasi markup `15%` dibulatkan ke atas Rp500):

```json
{
  "merchant": "kopken",
  "outlet_id": "out_CONTOH",
  "groups": [
    {
      "name": "Kopi Susu",
      "products": [
        {
          "id": "101",
          "name": "Kopi Susu Gula Aren",
          "description": "Espresso, susu, gula aren",
          "price": 23000,
          "image": "https://kopsu.app/api/v1/img/CONTOH.webp",
          "sold_out": false,
          "has_options": true
        }
      ]
    }
  ]
}
```

---

## Ringkasan Endpoint

### Endpoint Aplikasi (Next.js Route Handlers)

| Method | Path | Akses | Fungsi |
| --- | --- | --- | --- |
| `GET` | `/api/menu?path=...` | Publik (same-origin) | Proxy whitelist `/menu/*` dengan cache & transformasi markup server-side |
| `POST` | `/api/checkout` | Publik | Validasi cart, cek quote Kopsu, simpan order atomik, buat Midtrans Snap |
| `POST` | `/api/webhooks/midtrans` | Midtrans Webhook | Verifikasi signature, Get Status API, kunci baris DB, dispatch ke Kopsu |
| `GET` | `/api/orders/[token]` | Publik (token acak) | Status pesanan pelanggan (tanpa modal, tagihan, atau struk asli Kopsu) |
| `POST` | `/api/orders/[token]/review` | Publik (token acak) | Kirim rating 1–5 & komentar untuk order `SELESAI` |
| `GET` | `/api/reviews` | Publik | Daftar ulasan yang ditampilkan (`is_visible = true`) |
| `POST` | `/api/cron/reconcile` | Bearer `CRON_SECRET` | Rekonsiliasi pembayaran tertinggal, dispatch `DIBAYAR`, & poll Kopsu |
| `POST`/`GET` | `/api/admin/*` | Sesi Admin + CSRF | Auth (`login`, `logout`, `me`), `dashboard`, `orders`, `customers`, `reviews`, `settings` |
| `GET`/`POST` | `/api/shop/*` | Sesi Admin + CSRF | Proxy langsung Kopsu (`/shop`, `/quote`, `/orders`, `/receipt`, `/cancel`) — **ditutup dari publik** |

Detail lengkap endpoint, parameter, dan kode error upstream Kopsu API v1 tersedia di [`docs/api-specs.md`](docs/api-specs.md).

<details>
<summary>Lihat transisi status pesanan</summary>

`MENUNGGU_PEMBAYARAN` → `DIBAYAR` → `MENGIRIM_KE_KOPSU` → (`MENUNGGU_BAYAR_KOPSU`) → `DIPROSES` → `SIAP_DIAMBIL` → `SELESAI`

Status cabang: `KEDALUWARSA`, `GAGAL_KOPSU`, `PERLU_REFUND`, `DIREFUND`, `DIBATALKAN`. Semua transisi divalidasi melalui satu fungsi `transitionOrderStatus()` di `src/lib/orderState.ts` dan dicatat ke tabel `order_status_history`.

</details>

---

## Struktur Proyek

```text
.
├── docs/
│   ├── analysis.md                # Catatan analisis proyek
│   └── api-specs.md               # Spesifikasi Kopsu API v1
├── prisma/
│   ├── schema.prisma              # 12 tabel MySQL/MariaDB (InnoDB, utf8mb4, BigInt IDR)
│   └── migrations/                # File migrasi SQL
├── public/
│   ├── brand-images/              # Logo 6 brand
│   └── menus-images/              # Aset gambar menu lokal
├── scripts/
│   └── seed-admin.mjs             # Script membuat akun admin awal
├── src/
│   ├── app/                       # Pages (/, /outlet, /menu, /cart, /ubah, /kirim, /pesanan, /testimoni, /admin)
│   │   └── api/                   # Route handlers (menu, checkout, webhooks, orders, cron, admin, shop)
│   ├── components/                # UI, layout, ProductCustomizer, AdminDashboard
│   ├── context/CartContext.tsx    # State keranjang & outlet terpilih
│   ├── data/                      # Data fallback lokal & manifest gambar menu
│   ├── lib/                       # prisma, adminAuth, adminCrypto, pricing, midtrans, orderState, kopsu*
│   └── proxy.ts                   # Redirect optimistik Next.js 16 untuk /admin/*
├── tests/                         # Unit test node:test (auth, pricing, midtrans, kopsu dispatch)
├── .env.example                   # Template environment variable (tanpa secret)
└── AGENTS.md                      # Konteks teknis & konvensi repo
```

---

## Keamanan, Rate Limit, dan Penanganan Error

> [!WARNING]
> **API Key & Secret hanya boleh disimpan di server.** Jangan pernah memanggil `https://kopsu.app/api/v1` atau Midtrans API langsung dari browser, dan jangan memberi prefix `NEXT_PUBLIC_` pada `MENU_API_KEY`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_SECRET_KEY`, `ADMIN_SESSION_SECRET`, atau `CRON_SECRET`.

- **Perlindungan endpoint:** `/api/shop/*` dan `/api/admin/*` wajib sesi database (`httpOnly`, `SameSite=Lax`, `Secure` di production). Semua mutasi admin wajib header `x-csrf-token`.
- **Anti-manipulasi harga & double order:** Harga dari client diabaikan penuh saat checkout; `checkout_key`, `idempotency_key`, `event_hash`, dan `refunds.order_id` dilindungi constraint `UNIQUE` serta row locking (`SELECT ... FOR UPDATE`).
- **Rate limit (sesuai `docs/api-specs.md` & kode):**
  - Login admin: dibatasi 5 percobaan gagal per 15 menit per IP/email (in-memory).
  - Kopsu API v1: 60 req/menit untuk `/menu`, 120 req/menit untuk `/shop`, 30 req/menit & 300 req/hari per pengunjung (`X-Visitor`).
- **Penanganan error penting:**
  - `in_doubt` / timeout `5xx` saat mengirim order ke Kopsu **tidak** memicu order baru atau refund otomatis; status ditahan di `MENGIRIM_KE_KOPSU` untuk dicek ulang memakai `Idempotency-Key` yang sama.
  - Pembayaran Midtrans yang masuk setelah order `KEDALUWARSA` atau `DIBATALKAN` otomatis masuk antrean `PERLU_REFUND` dan tidak dikirim ke Kopsu.
  - Redirect halaman "sukses" **bukan** bukti pembayaran lunas; status hanya berubah dari webhook terverifikasi atau rekonsiliasi Get Status API.

---

## Kontribusi dan Lisensi

- **Kontribusi:** <!-- TODO: Tambahkan panduan kontribusi (branching/PR) jika repo dibuka untuk kolaborator -->
- **Lisensi:** <!-- TODO: File LICENSE belum ditemukan di repository (package.json bertanda private: true) -->
