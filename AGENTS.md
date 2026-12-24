<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project Context: jasdor

Storefront pemesanan minuman/F&B pickup (**jasdor**) berbasis **Next.js 16.5.3 (App Router, Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, dan **Prisma ORM** (MySQL/MariaDB XAMPP). Mendukung 6 merchant (`kopken`, `tomoro`, `janjiw`, `fore`, `chagee`, `mixue`) dengan integrasi **Kopsu API v1** (`docs/api-specs.md`) dan pembayaran di muka **Midtrans Snap**.

### Environment & Commands
- **Env:** `.env.local` (lihat `.env.example`) — wajib isi `MENU_API_KEY`, `DATABASE_URL`, `MIDTRANS_*` (`MIDTRANS_SIGNATURE_SECRET_KEY`), `CRON_SECRET`, `ADMIN_SESSION_SECRET` (server-side only kecuali `MIDTRANS_CLIENT_KEY` & `NEXT_PUBLIC_BASE_URL`).
- **Config:** `next.config.ts` mengaktifkan `cacheComponents: true`, `partialPrefetching: true`, dan `images.remotePatterns` untuk `https://kopsu.app/api/v1/img/**`.
- **Database:** `npx prisma generate` · `npx prisma migrate deploy` · `scripts/seed-admin.mjs`.
- **Checks:** `npx tsc --noEmit` · `npm run build` · `npm run lint` · `node --test tests/*.test.mjs`.

### Directory & File Map

#### Pages (`src/app/`)
- `/` (`page.tsx`) — Beranda: pilihan 6 brand, dropdown outlet terdekat, WiFi outlet, testimoni, kontak WhatsApp.
- `/outlet` (`outlet/page.tsx`) — Cari outlet per brand (`q`, `lat`/`lng` geolokasi) via `/api/menu`, fallback ke `OUTLETS` lokal.
- `/menu` (`menu/page.tsx`) — Daftar menu outlet live (`/api/menu` sudah ber-markup server-side) + kategori + modal kustomisasi.
- `/cart` (`cart/page.tsx`) — Ringkasan keranjang, ubah jumlah, hapus item, lanjut ke checkout.
- `/ubah` (`ubah/page.tsx`) — Edit opsi/catatan item keranjang (`ProductCustomizer` mode `"page"`).
- `/kirim` (`kirim/page.tsx`) — Checkout Midtrans Snap via `POST /api/checkout` (harga dari client diabaikan; WhatsApp hanya untuk bantuan).
- `/pesanan` (`pesanan/page.tsx`) — Lacak pesanan dari database via token akses acak (`/api/orders/[token]`) + form review saat `SELESAI`.
- `/testimoni` (`testimoni/page.tsx`) — Galeri testimoni pembeli.
- `/admin/login` (`admin/login/page.tsx`) & `/admin` (`admin/page.tsx`) — Login & dashboard admin (ringkasan KPI, grafik CSS, antrean bayar Kopsu/refund, transaksi, pelanggan, moderasi review, pengaturan markup).

#### Server API Routes (`src/app/api/`)
- `GET /api/menu?path=...` — Proxy whitelist `/menu/...` dengan transformasi markup server-side (harga modal **tidak pernah** dikirim ke client).
- `POST /api/checkout` — Validasi keranjang, hitung modal + markup server-side, cocokkan quote Kopsu, simpan DB transaksi atomik, buat Midtrans Snap.
- `POST /api/webhooks/midtrans` — Verifikasi `signature_key` (Signature Secret Key + `timingSafeEqual`), konfirmasi Get Status API, `SELECT ... FOR UPDATE`, dedup `payment_events`, dispatch ke Kopsu setelah commit.
- `GET /api/orders/[token]` & `POST /api/orders/[token]/review` — Status pesanan (customer-safe) & kirim ulasan (`SELESAI` saja).
- `GET /api/reviews` — Ulasan publik yang tampil.
- `POST /api/cron/reconcile` — Rekonsiliasi Midtrans/Kopsu (dilindungi `Authorization: Bearer <CRON_SECRET>`).
- `/api/admin/*` — Auth (`login`, `logout`, `me`), `dashboard`, `orders`, `orders/[id]`, `orders/[id]/action`, `customers`, `reviews`, `settings` (semua wajib sesi DB + CSRF untuk mutasi).
- `/api/shop/*` — **Ditutup dari akses publik** (wajib sesi admin + CSRF untuk `POST`).

#### Core Libraries & Components
- `prisma/schema.prisma` & `prisma/migrations/` — 12 tabel InnoDB `utf8mb4`, `BigInt` Rupiah, UTC `DateTime(3)`.
- `src/lib/prisma.ts`, `src/lib/adminCrypto.ts`, `src/lib/adminAuth.ts`, `src/proxy.ts` — Prisma singleton, `scrypt`/CSRF, sesi cookie `httpOnly`, redirect optimistik `/admin/*`.
- `src/lib/pricing.ts` & `src/lib/settingsServer.ts` — Rumus markup integer (dibulatkan ke atas Rp500), estimasi biaya QRIS (bps), transformasi menu/detail.
- `src/lib/orderState.ts` — Satu fungsi `transitionOrderStatus()` dengan validasi transisi & `order_status_history`.
- `src/lib/midtrans.ts` — Create Snap transaction, verifikasi signature, Get Status API, parser `gross_amount`.
- `src/lib/kopsuDispatch.ts` — Klaim atomik `DIBAYAR -> MENGIRIM_KE_KOPSU`, simpan `idempotency_key` sebelum panggil Kopsu, sinkron status.
- `src/lib/kopsu.ts`, `src/lib/kopsuServer.ts`, `src/lib/kopsuClient.ts` — Integrasi Kopsu API v1.
- `src/context/CartContext.tsx`, `src/components/features/ProductCustomizer.tsx`, `src/components/features/AdminDashboard.tsx`.

### Important Conventions & Caveats
1. **Jangan panggil `https://kopsu.app/api/v1` atau Midtrans langsung dari client** — selalu lewat route server agar secret tidak bocor.
2. **Harga modal, tagihan Kopsu, dan struk asli Kopsu tidak boleh dikirim ke client pelanggan.**
3. **Aturan Harga Satuan:** Gunakan `calculateKopsuUnitPrice` di `src/lib/kopsu.ts`, lalu `calculateSellPriceBigInt` di `src/lib/pricing.ts` (integer math, tanpa float).
4. **Pembayaran Kopsu:** Harga minuman dibayar per order (bukan saldo KR); order `awaiting_payment` masuk antrean admin **"Perlu dibayar ke Kopsu"**.
5. **Tampilan Pembayaran Kopsu (di Admin):** Selalu ikuti `order.payment.type` (`qris` -> `qr_image`, `link` -> `url`, `push` -> instruksi cek aplikasi OVO/blu).
6. **Spec Note:** Sebagian nama field request `/shop/quote` & `/shop/orders` di `docs/api-specs.md` bertanda **(turunan)** dan perlu diverifikasi saat uji coba sandbox/live dengan `MENU_API_KEY` aktif.
