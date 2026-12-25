# API Menu: outlet, menu, harga, dan foto merchant

Gunakan panduan ini sebagai referensi teknis untuk mengintegrasikan API ke web pemilik.

## Sebelum mulai
- Baca permintaan pemilik dan cek proyek yang sudah ada. Kalau tujuan web atau fitur yang diperlukan belum jelas, tanyakan hanya hal yang memengaruhi implementasi. Lanjutkan langsung jika sudah jelas.
- Pemilik menentukan konsep, desain, pengalaman pengguna, harga jual, promo, dan strategi bisnis. Ikuti keputusan mereka. Berikan alternatif beserta konsekuensinya hanya jika diminta. Jangan menetapkan aturan bisnis dari contoh di panduan ini.
- Implementasikan hanya fitur yang diminta. Akses order bersifat opsional. Jika pemilik ingin menerima pesanan, pastikan siapa yang membayar order dan bagaimana voucher dipilih. Gunakan bagian order hanya untuk fitur yang dipilih. Bedakan kemampuan API dari fitur yang harus dibuat di web sendiri.
- Untuk setiap fitur yang dipakai, ikuti aturan keamanan, cache, kuota, penanganan error, dan pengujian di bawah. Sesuaikan struktur kode dan tampilan dengan proyek pemilik.

## Cara menggunakan referensi ini
1. Petakan fitur yang diminta ke endpoint yang benar. Untuk tiap fitur, sebutkan data masukan, sumber ID, respons yang dibutuhkan, dan cara menangani data kosong atau gagal. Jika tidak ada endpoint yang sesuai, jelaskan batasannya kepada pemilik. Jangan mengarang endpoint, nilai respons, atau izin akses.
2. Bedakan contoh struktur dari JSON siap kirim. Ganti semua ID contoh dengan ID yang benar dari API. Pertahankan tipe data, termasuk ID dan nilai opsi berbentuk string. Jangan mengubah null menjadi nol, false, atau daftar kosong tanpa memeriksa arti field.
3. Simpan konfigurasi privat di server. Beri pemilik daftar nama variabel yang perlu diisi, lokasi pengaturan, dan cara memeriksa koneksi tanpa memperlihatkan nilainya. Jika kredensial belum tersedia, gunakan data simulasi yang dipisahkan dari data produksi dan laporkan bagian yang belum diverifikasi.
4. Saat menyajikan hasil, jelaskan apa yang sudah berfungsi, cara menjalankan dan menguji integrasi, serta keputusan yang masih perlu dibuat pemilik. Jangan menganggap contoh dalam dokumentasi sebagai pilihan bisnis pemilik.

## Urutan pengerjaan dan verifikasi (wajib)
1. Sebelum coding, cek struktur proyek, framework, rute server, komponen, dan tes yang sudah ada. Jelaskan singkat bagian yang bisa dipakai ulang dan rencana perubahan.
2. Pisahkan tanggung jawab klien API, cache katalog di server, logika order, dan tampilan. Ikuti pola proyek. Pusatkan autentikasi API dan penanganan error di klien server.
3. Gunakan ulang komponen untuk daftar outlet, kartu produk, dan kondisi memuat, kosong, atau gagal. Hindari menyalin logika yang sama untuk tiap merchant.
4. Kerjakan dan uji tiap tahap sebelum lanjut. Mulai dari daftar merchant, pencarian outlet, menu, lalu detail produk. Jika diminta membuat alur order, lanjutkan ke keranjang, akun dan voucher, quote terbaru, konfirmasi pembeli, pembuatan order, pembayaran, lalu status.
5. Jalankan tes dengan API simulasi. Hitung panggilan saat cache kosong, terisi, kedaluwarsa, dan saat ada permintaan bersamaan. Uji timeout, 429, 503, dan pemulihan setelah gagal. Simulasikan klik ganda dan koneksi putus. Pastikan satu transaksi hanya menghasilkan satu order, pengiriman ulang memakai Idempotency-Key yang sama, dan in_doubt tidak diulang otomatis. Jangan membuat transaksi nyata untuk tes.
6. Laporkan perubahan, perintah tes, hasil lulus atau gagal, dan apa yang belum diuji. Estimasikan request API menu per hari dan per 30 hari dari jumlah panggilan katalog yang sampai ke API setelah caching. Sertakan asumsi trafik, persentase permintaan yang dilayani cache, dan perbandingan tanpa cache. Bedakan estimasi dari hasil pengukuran. Laporkan jumlah order terpisah dari request menu dan kuota checkout.

## Dasar
- Alamat dasar: https://kopsu.app/api/v1
- Request menu semuanya GET, jawabannya JSON.
- Kirim kunci di header: `X-API-Key: ak_KUNCI_KAMU`. Itu kunci contoh. Minta pemilik mengatur MENU_API_KEY di environment server. Jangan minta kunci asli lewat chat atau memasukkannya ke kode browser.
- Panggil dari server (backend), JANGAN dari browser: kuncinya bakal keliatan pengunjung.
- Cache katalog di server sebelum menghubungkan tampilan. Ikuti aturan cache di bawah.
- Jatah: kunci pertama gratis 300 request per hari, reset 00.00 WIB. Berikutnya pakai kuota paket bersama per 30 hari, lalu saldo permanen kunci. Kunci lain langsung memakai paket lalu saldo permanen.
- Merchant: kopken (Kopi Kenangan), tomoro (Tomoro Coffee), janjiw (Janji Jiwa), fore (Fore Coffee), chagee (Chagee), mixue (Mixue). Daftar terbarunya dari GET /menu.

## Batas
- Request menu gratis: 300 per hari buat kunci pertama. Reset 00.00 WIB, ga numpuk.
- Paket API order: Starter 500 order + 10.000 request menu, Business 1.200 order + 30.000 request menu. Per 30 hari, dipakai bareng semua kunci.
- Kuota yang dibeli: Nempel di kuncinya, ga hangus. Kepakainya paling akhir, abis jatah gratis sama paket.
- Kecepatan: 60 request per menit per kunci buat data menu, 120 buat alamat /shop.
- Per pengunjung: 30 per menit, 300 per hari, kalau kamu ngirim header X-Visitor.
- Isi satu order: Maksimal 10 baris, totalnya 20 item. Tetep kehitung 1 order.
- Jalan barengan: Maksimal 3 order diproses barengan, 1 pembelian akun.
- Belanja KR: Sesuai batas harian yang kamu pasang di tiap kunci, bawaannya 20 KR.

## Biar webnya ga ditumpangin orang (WAJIB, kerjain semuanya)
Web lain suka nembak endpoint web ini buat numpang data, dan kuota pemilik web yang abis. Jadi di endpoint yang nerusin ke API:
1. Tolak yang bukan dari halaman web ini sendiri: cek header Sec-Fetch-Site harus "same-origin" (browser lama ga ngirim itu: cek Referer).
2. Kirim IP pengunjung di header X-Visitor. Ambil dari header yang dipasang hosting-nya (cf-connecting-ip di Cloudflare, x-real-ip di Vercel / Nginx), jangan dari x-forwarded-for mentah karena bisa dikarang. Satu pengunjung yang kebanyakan minta ditahan API-nya, kuota ga kepotong.
3. Teruskan hanya rute GET katalog yang dikenal dan batasi laju request per pengunjung.
4. Jangan bikin endpoint yang ngeluarin semua outlet atau semua menu sekaligus.

## Cache katalog dan hemat kuota (wajib diimplementasikan)
- Cache hanya GET katalog yang sukses. TTL: /menu 1 jam, pencarian outlet 60 detik, menu outlet 5 menit, detail produk 2 menit. Jangan cache /me, /shop, saldo, voucher, harga checkout, QR, status order, atau error.
- Kunci cache = identitas integrasi + merchant + outlet + produk + parameter pencarian terurut. Jangan taruh API key asli di nama cache atau log. Pisahkan lokasi berbeda. Jangan simpan IP atau header kuota bersama data katalog.
- Gabungkan permintaan identik yang masih berjalan. Uji dengan 20 pengunjung membuka menu outlet sama bersamaan: hanya 1 panggilan ke API, termasuk saat cache baru kedaluwarsa. Uji juga gagal lalu berhasil, dan dua outlet berbeda.
- Multi-instance/serverless: gunakan Redis/KV dengan TTL dan kunci sementara antar-instance. Map contoh hanya untuk satu proses. Batasi kapasitas, hapus data kedaluwarsa, jangan refresh di latar saat tak ada pembaca.
- Tunggu 350 ms setelah pengguna berhenti mengetik, minimal 2 karakter untuk pencarian teks. Batalkan pencarian lama. Filter menu di browser dari hasil outlet, ambil detail hanya ketika produk dibuka. Hindari prefetch massal dan polling katalog.
- Saat 429 ikuti Retry-After. Jika kuota habis hentikan percobaan otomatis. Jangan ulangi checkout karena cache atau gangguan jaringan. Konfirmasi stok dan harga lewat quote baru sebelum bayar bila memakai API order.

## Data menu
Outlet, menu, harga, sama pilihannya. Semua kunci bisa, ga butuh langganan.

### GET /menu
Daftar merchant. Merchant yang lagi bisa dipakai. id-nya kepake di semua alamat lain. Biaya: Gratis.
Isi jawaban:
- merchants[].id: Kode merchant buat dipasang di alamat.
- merchants[].name: Nama buat ditampilin.
Contoh 200 (Berhasil): {"merchants":[{"id":"kopken","name":"Kopi Kenangan"},{"id":"tomoro","name":"Tomoro Coffee"},{"id":"janjiw","name":"Janji Jiwa"},{"id":"fore","name":"Fore Coffee"},{"id":"chagee","name":"Chagee"},{"id":"mixue","name":"Mixue"}]}

### GET /menu/{merchant}/outlets?q=...&lat=...&lng=...
Cari outlet. Cari outlet dari nama daerah atau posisi pengunjung. Sekali minta dapet sekitar 20 outlet. Biaya: 1 request menu.
Isian di alamat:
- merchant (wajib): id merchant dari Daftar merchant.
- q: Nama outlet atau daerah, misal tebet.
- lat: Posisi pengunjung, misal -6.23. Isi bareng lng.
- lng: Misal 106.85. Kalau dua-duanya diisi, urutannya dari yang terdekat.
Isi jawaban:
- outlets[].id: Dipakai buat minta menu sama bikin order. Ga berubah-ubah, jadi boleh disimpen.
- outlets[].open: true = lagi buka.
- outlets[].hours: Jam buka dalam jam setempat. Bisa null.
- outlets[].distance_km: Jarak lurus dari lat dan lng. null kalau posisinya ga dikirim.
- outlets[].image: Foto outlet. null = ga ada fotonya.
Contoh 200 (Berhasil): {"merchant":"kopken","outlets":[{"id":"out_CONTOH","name":"Tebet Raya","address":"Jl. Tebet Raya No. 10, Jakarta Selatan","open":true,"hours":"07:00 - 22:00","lat":-6.2264,"lng":106.8531,"distance_km":0.4,"image":null}]}
Contoh 200 (Ga ketemu): {"merchant":"kopken","outlets":[]}
- Daftar kosong bukan error: artinya ga ada outlet yang cocok sama pencariannya.
Kode error khususnya: merchant_not_found, quota_exhausted, visitor_limited, temporarily_unavailable.

### GET /menu/{merchant}/outlets/{outlet_id}
Menu satu outlet. Semua menu di satu outlet, udah dikelompokin. Biaya: 1 request menu.
Isian di alamat:
- merchant (wajib): id merchant dari Daftar merchant.
- outlet_id (wajib): id outlet dari Cari outlet.
Isi jawaban:
- groups[].name: Kategori, misal Kopi Susu. Satu menu bisa muncul di beberapa kategori.
- products[].id: Dipakai buat minta detail sama bikin order.
- products[].price: Harga dalam rupiah, buat pilihan bawaan.
- products[].sold_out: true = lagi habis di outlet ini.
- products[].has_options: true = ada pilihan ukuran, gula, atau topping. Ambil lewat Detail satu menu.
- products[].image: Foto menunya, langsung taro di <img src>. null = ga ada fotonya.
Contoh 200 (Berhasil): {"merchant":"kopken","outlet_id":"out_CONTOH","groups":[{"name":"Kopi Susu","products":[{"id":"101","name":"Kopi Susu Gula Aren","description":"Espresso, susu, gula aren","price":20000,"image":"https://kopsu.app/api/v1/img/CONTOH.webp","sold_out":false,"has_options":true}]}]}
Contoh 404 (Outlet salah): {"error":{"code":"outlet_not_found","message":"Outlet ga ketemu."}}
- Web kamu ngebatesin alamat gambar (misal next/image)? Tambahin domain API ini ke daftarnya.
Kode error khususnya: merchant_not_found, outlet_not_found, not_found, quota_exhausted, visitor_limited, temporarily_unavailable.

### GET /menu/{merchant}/outlets/{outlet_id}/products/{product_id}
Detail satu menu. Satu menu lengkap sama pilihannya: ukuran, gula, topping, dan harga tiap kombinasi. Biaya: 1 request menu.
Isian di alamat:
- merchant (wajib): id merchant dari Daftar merchant.
- outlet_id (wajib): id outlet dari Cari outlet.
- product_id (wajib): id menu dari Menu satu outlet.
Isi jawaban:
- options[].key: Nama pilihannya. Kirim balik pas order, misal { "ukuran": "large" }.
- options[].default: Pilihan bawaan. Kepake kalau pembelinya ga milih.
- options[].choices[]: Isi pilihannya: value buat dikirim, label buat ditampilin, extra_price selisih harganya.
- options[].only_for: Kadang ada. Tampilin pilihannya cuma kalau yang disebut di sini lagi kepilih, misal ukuran cup dingin buat varian Iced. Yang ga tampil ga usah dikirim, dan harganya ga ikut dihitung.
- variants[]: Harga jadi tiap kombinasi yang ngubah harga, biasanya ukuran. Bisa kosong.
Contoh 200 (Berhasil): {"merchant":"kopken","outlet_id":"out_CONTOH","id":"101","name":"Kopi Susu Gula Aren","description":"Espresso, susu, gula aren","price":20000,"image":"https://kopsu.app/api/v1/img/CONTOH.webp","sold_out":false,"has_options":true,"options":[{"key":"ukuran","name":"Ukuran","default":"regular","choices":[{"value":"regular","label":"Regular","extra_price":0},{"value":"large","label":"Large","extra_price":5000}]},{"key":"topping","name":"Topping","default":"tanpa_topping","choices":[{"value":"tanpa_topping","label":"Tanpa Topping","extra_price":0},{"value":"boba","label":"Boba","extra_price":3000}]}],"variants":[{"options":{"ukuran":"regular"},"price":20000},{"options":{"ukuran":"large"},"price":25000}]}
Contoh 200 (Ada only_for): {"merchant":"fore","outlet_id":"out_CONTOH","id":"101","name":"Kopi Susu Gula Aren","description":"Espresso, susu, gula aren","price":20000,"image":"https://kopsu.app/api/v1/img/CONTOH.webp","sold_out":false,"has_options":true,"options":[{"key":"varian","name":"Varian","default":"iced","choices":[{"value":"iced","label":"Iced","extra_price":0},{"value":"hot","label":"Hot","extra_price":0}]},{"key":"ukuran_cup","name":"Ukuran Cup","default":"regular","only_for":{"varian":["iced"]},"choices":[{"value":"regular","label":"Regular","extra_price":0},{"value":"large","label":"Large","extra_price":5000}]}],"variants":[{"options":{"varian":"iced"},"price":20000},{"options":{"varian":"hot"},"price":20000}]}
- Harga satuan = price di variants yang cocok, ditambah extra_price dari pilihan yang key-nya ga disebut di variants. Contoh di atas: Large + Boba = Rp25.000 + Rp3.000 = Rp28.000.
- extra_price ukuran cuma buat tulisan di tombol (misal "+Rp5.000"). Jangan ditambahin lagi, harga variants udah termasuk itu.
- variants kosong = price menu + semua extra_price yang dipilih.
Kode error khususnya: merchant_not_found, outlet_not_found, product_not_found, quota_exhausted, visitor_limited, temporarily_unavailable.

### GET /me
Sisa jatah kunci. Kunci mana yang lagi dipakai, dan sisa jatah request menunya. Biaya: Gratis.
Isi jawaban:
- menu.free_left_today: Sisa jatah gratis hari ini. Cuma kunci pertama yang dapet (300 per hari).
- menu.bundle_left: Sisa request menu dari paket API order. 0 kalau ga langganan.
- menu.bought_left: Saldo permanen di kunci ini: kuota yang dibeli + bonus order.
- menu.daily_cap: Batas harian yang kamu pasang sendiri. null = ga dibatesin.
- menu.visitors_held_today: Request orang yang numpang di web kamu dan udah kami tahan hari ini.
- balance: Saldo KR kamu, di luar KR hasil jualan Pasar Voucher.
- used_today, prices: Ga kepake buat kunci member, lewatin aja.
Contoh 200 (Berhasil): {"label":"Web utama","key_prefix":"ak_CONTOH","scopes":["menu","shop"],"rate_per_min":60,"daily_quota":null,"used_today":0,"balance":12.5,"prices":{},"menu":{"free_per_day":300,"used_today":42,"free_left_today":258,"bought_left":1000,"bundle_left":9250,"unlimited":false,"daily_cap":null,"visitors_held_today":0}}
- Ga usah dipanggil tiap halaman kebuka. Tiap jawaban data menu udah bawa header x-quota-left, isinya sisa jatah kunci.

### Contoh perhitungan harga lokal
- Pilihan ukuran memakai key "ukuran". Varian dengan ukuran "large" sudah berharga Rp25.000. Tombol ukuran menampilkan selisih Rp5.000. Pilihan "topping" bernilai "boba" menambah Rp3.000 dan tidak termasuk dalam options varian.
- Harga satuan menjadi Rp25.000 + Rp3.000 = Rp28.000. Dua produk identik menjadi Rp56.000. Jangan menambahkan selisih ukuran Rp5.000 lagi.
- Jika variants terisi tetapi tidak ada kombinasi yang cocok, minta pengguna memperbaiki pilihan. Jangan diam-diam memakai harga varian pertama. Bedakan kombinasi yang tidak tersedia dari varian yang harganya memang nol.
- Gunakan merchant, outlet, ID produk dan pilihan opsi untuk membedakan produk. Produk yang sama bisa muncul di beberapa grup. Saat outlet berubah, abaikan respons outlet sebelumnya yang terlambat datang. Jangan membawa harga atau ketersediaan outlet sebelumnya ke outlet baru.

### Verifikasi integrasi katalog
- Uji dua pencarian yang selesai dalam urutan terbalik. Hanya hasil pencarian terakhir yang boleh tampil. Bedakan hasil kosong yang sukses dari timeout dan respons error.
- Uji produk tanpa opsi, produk dengan varian dan topping, produk sold_out, dan kombinasi yang tidak tersedia. Bandingkan hasil hitungan dengan contoh di atas. Jangan mengubah data cache bersama saat pengguna memilih opsi.
- Hitung request di titik backend memanggil API. Contoh untuk 20 pembaca yang meminta menu identik pada cache kosong secara bersamaan, kemudian 10 pembaca saat cache masih valid, hasilnya 30 permintaan ke web dan 1 panggilan ke API. Sesudah TTL habis, permintaan pertama berikutnya memicu 1 panggilan lagi.
- Jika panggilan pertama gagal, hapus penanda permintaan yang sedang berjalan. Jangan simpan error sebagai katalog kosong. Uji bahwa permintaan berikutnya dapat mengambil data lagi dan hasilnya tidak tercampur antar-outlet.

## Data
- Harga dalam rupiah, angka bulat.
- image = foto menu yang siap dipasang di <img src>, ukurannya udah pas buat web. null = tidak ada foto, tampilkan gambar pengganti. Alamatnya di domain API ini, jadi tambahkan domainnya kalau proyek membatasi asal gambar.
- Butuh foto ukuran penuh? Pemilik web bisa mengunduh pack foto (ZIP) dari Store. Nama filenya = nama menu, dan daftar-menu.json di dalamnya masangin nama menu ke file fotonya.

## Contoh katalog (JavaScript di server)
```js
// Taro di server web kamu, jangan di browser. Contoh Next.js: app/api/menu/route.js
const BASE = 'https://kopsu.app/api/v1';
const KEY = process.env.MENU_API_KEY; // ak_KUNCI_KAMU
// Satu proses, satu API key. Untuk beberapa instance pakai Redis/KV bersama.
const cache = new Map();
const pending = new Map();
const route = /^[/]menu(?:[/][a-z0-9_-]+[/]outlets(?:[/][a-zA-Z0-9_.-]{1,40}(?:[/]products[/][0-9]{1,16})?)?)?$/;

async function load(path, ip) {
  const res = await fetch(BASE + path, {
    headers: { 'X-API-Key': KEY, 'X-Visitor': ip },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  const data = await res.json();
  if (res.ok) {
    const ttl = path === '/menu' ? 3600 : path.includes('/products/') ? 120
      : path.split('?')[0].endsWith('/outlets') ? 60 : 300;
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(path, { data, until: Date.now() + ttl * 1000 });
  }
  return { data, status: res.status, retry: res.headers.get('retry-after') };
}

export async function GET(request) {
  // Terapkan juga rate limit di server. Header browser bukan autentikasi.
  const url = new URL(request.url);
  const raw = url.searchParams.get('path') ?? '';
  const [name, query = ''] = raw.split('?');
  if (request.headers.get('sec-fetch-site') !== 'same-origin' ||
      !route.test(name) || name.includes('..') || name.endsWith('/.') || raw.length > 300) {
    return Response.json({ error: 'Ditolak' }, { status: 403 });
  }
  const params = new URLSearchParams();
  if (name.endsWith('/outlets')) {
    const input = new URLSearchParams(query);
    const q = input.get('q')?.trim().toLowerCase().slice(0, 40);
    if (q) params.set('q', q);
    for (const k of ['lat', 'lng']) {
      const v = input.get(k);
      if (v && Number.isFinite(Number(v))) params.set(k, String(Number(v)));
    }
  }
  const path = name + (params.size ? '?' + params : '');
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return Response.json(hit.data);
  cache.delete(path);
  // Gunakan hanya header yang ditimpa proxy tepercaya di hosting kamu.
  const ip = request.headers.get('x-real-ip') ?? '';
  if (!pending.has(path)) {
    pending.set(path, load(path, ip).finally(() => pending.delete(path)));
  }
  try {
    const { data, status, retry } = await pending.get(path);
    return Response.json(data, { status, headers: retry ? { 'Retry-After': retry } : {} });
  } catch {
    return Response.json({ error: 'Menu belum tersedia' }, { status: 503 });
  }
}

// Di halaman web kamu:
// const isi = await fetch('/api/menu?path=' + encodeURIComponent('/menu/kopken/outlets?q=tebet'));
```

## Order: ambil akun, voucher, pesan, bayar, status
Kunci yang sama bisa dipakai bikin pesanan, asal izin order-nya udah dinyalain pemilik web di kuncinya (belum nyala = error scope_denied). Alamat dasar, header kunci, dan bentuk error-nya sama kayak di atas. Semua merchant pakai alamat dan bentuk jawaban yang sama, bedanya cuma isi "merchant".

### Aturan order (WAJIB)
- Kunci CUMA di server. Order makan KR (saldo) pemilik web, jadi JANGAN bikin endpoint yang nerusin /shop mentah dari browser. Bikin endpoint sendiri yang nyusun dan ngecek pesanannya di server.
- Error "in_doubt" = hasilnya ga ketauan, bisa aja ordernya jadi. JANGAN PERNAH diulang otomatis. Tandain pesanannya, minta pemilik web ngecek di Store.
- Error "outlet_warning" = outlet itu sering nolak pesanan. Tampilin "message"-nya ke pembeli. Kirim ulang dengan "outlet_ack": true HANYA kalau pembelinya setuju.
- POST /shop/orders dan POST /shop/accounts wajib memakai header Idempotency-Key. Buat ID unik per operasi dan pertahankan ID itu jika operasi yang sama perlu dikirim ulang. Ikuti prosedur pemulihan di bawah.
- Polling ikutin ritme di bawah, jangan lebih cepet.

### Biaya
- Langganan API order per 30 hari: Starter Rp100.000 (500 order + 10.000 request menu), Business Rp200.000 (1.200 order + 30.000 request menu). Dibayar pemilik web di Store, ga ada potongan otomatis. Kuotanya dipakai bareng semua kunci member, sisanya hangus pas periode abis.
- Bayar lagi selama periode masih jalan = jadi periode berikutnya, mulainya abis yang sekarang selesai. Jadi slot yang abis di tengah periode ga bisa ditambah. Slot penuh = order_quota_empty. Belum langganan atau udah abis = subscription_required, tapi liat status, akun, voucher, struk, dan batal tetep jalan.
- Cari outlet, menu, detail menu: 1 request menu tiap panggilan.
- Bikin order: 1 slot order. Gagal atau batal, slotnya balik.
- Order Kopi Kenangan: Tambah 1 kuota checkout (10 gratis per hari, dipakai bareng Store).
- Ambil akun: KR, harganya sama kayak di Store.
- Harga minuman: Di luar paket. Dibayar tiap order, lewat QRIS atau e-wallet yang ada di jawabannya.
- Sisanya: Gratis. Hitung harga butuh langganan aktif.
- Tiap order yang lunas nambah 20 request API menu ke kuncinya. Bonusnya masuk pas status order kebaca "paid", jadi tetep tanya status sampai lunas.

### Keranjang lokal dan checkout (wajib jika menerima pesanan)
- Simpan keranjang di browser per merchant dan outlet. Hitung estimasi dari menu dan varian yang sudah dimuat. Buka keranjang, tambah, kurangi, hapus, ganti opsi, voucher atau catatan harus menghasilkan 0 request ke server. Jangan pakai autosave, debounce, polling, atau efek reaktif untuk mengirim perubahan.
- Setelah keranjang lengkap dan pembeli menekan Checkout, kunci tombol selama proses berjalan. Siapkan akun jika diperlukan. Kirim seluruh keranjang sekali ke POST /shop/quote dengan "fresh": true untuk melewati cache quote 15 detik. Jangan kirim nomor pembayaran ke quote.
- Jika isi berubah, batalkan atau abaikan respons lama, hapus hasil quote dan tunggu klik Checkout berikutnya. Jangan membuat order dari quote lama atau gagal. Jika harga berubah, tampilkan selisih dan minta persetujuan ulang. Kalau produk habis, minta pembeli mengubah keranjang.
- Harga katalog bisa tertinggal. Quote tidak mengunci stok atau harga. Jika total null, labeli harga sebagai estimasi. Sesudah pembeli mengonfirmasi, kirim satu POST /shop/orders dengan pilihan yang sama dan Idempotency-Key tetap per transaksi. Periksa total di jawaban order sebelum menampilkan pembayaran. Jika berbeda, minta konfirmasi pihak yang membayar. Jangan buat order kedua.
- Uji dengan penghitung request. Simulasikan 20 perubahan keranjang, hasilnya 0 request. Klik Checkout dua kali saat proses berjalan harus menghasilkan 1 quote dan 0 order. Setelah konfirmasi, harus ada tepat 1 order. Uji juga respons lama yang datang setelah keranjang berubah.

### Menjaga satu transaksi tetap satu order
1. Sebelum mengirim POST, backend membuat ID transaksi internal dan menyimpan pemilik transaksi, versi keranjang, pilihan yang dikonfirmasi, serta status pengiriman. Gunakan ID berbeda untuk operasi ambil akun dan buat order. Contoh untuk transaksi yang sama adalah "akun-7341" dan "order-7341".
2. Gunakan ID operasi sebagai header Idempotency-Key. Cegah dua proses menjalankan operasi yang sama secara bersamaan di backend, termasuk saat pembeli membuka dua tab. Menonaktifkan tombol saja belum cukup.
3. Simpan ID job_... atau odr_... segera setelah API mengembalikannya. Jika pengguna memuat ulang halaman, lanjutkan pengecekan ID itu dengan kunci API semula. Pastikan pengguna yang meminta status memang pemilik transaksi di web kamu.
4. Kalau koneksi putus sebelum ada respons, jangan otomatis membuat transaksi baru. Jika perlu mengirim ulang untuk mendapatkan hasil, gunakan kunci API, Idempotency-Key dan isi permintaan yang sama. Jika API sudah menjawab in_doubt, hentikan pengiriman dan minta pemeriksaan manual.
5. Saat pengguna mengubah keranjang sebelum order dikirim, buang quote sebelumnya. Setelah order terkirim, selesaikan pemeriksaan order lama dahulu. Jangan menggunakan ID operasi lama untuk keranjang baru.

### Alur + ritme polling
1. Outlet, menu, dan pilihan: dari alamat /menu di atas.
2. Setelah klik Checkout, jika akun belum ada (cek GET /shop/accounts): POST /shop/accounts, terus GET /shop/account-jobs/{job_id} tiap 5–10 detik sampai "status" jadi "done" atau "failed". Biasanya 10 detik sampai 3 menit. fore ga perlu akun.
3. POST /shop/quote sekali untuk seluruh keranjang dengan "fresh": true. Tampilin total, potongan, pilihan kantong, cara bayar, dan jam ambil ke pembeli sebelum dia bayar.
4. Setelah konfirmasi, POST /shop/orders (pilihan pembeli ikut di body), terus GET /shop/orders/{order_id} tiap 3–5 detik sampai "awaiting_payment". Tampilkan "payment" hanya ke pihak yang membayar.
5. Tetep tanya status tiap 5–10 detik sampai "paid", baru tampilin "queue_number". Berhenti kalau "completed", "cancelled", atau "failed".
6. Struk buat kasir: "receipt_url" (link / iframe) atau GET /shop/orders/{order_id}/receipt (gambar).

Jalankan satu pemeriksaan status pada satu waktu per transaksi. Jadwalkan pemeriksaan berikutnya setelah respons sebelumnya selesai. Hentikan juga tahap pertama jika status langsung paid, completed, cancelled atau failed. Jangan menunggu awaiting_payment yang sudah terlewat. Jika mendapat 429, hormati Retry-After. Jika pengecekan gagal, pertahankan status terakhir dan lanjutkan pengecekan ID yang sama. Kegagalan membaca status tidak membuktikan order gagal.

### Arti status order
- processing: Lagi diproses. Biasanya beres dalam semenit. Tanya lagi tiap 3–5 detik.
- awaiting_payment: Ordernya jadi, tinggal dibayar. Tampilin payment, tanya lagi tiap 5–10 detik.
- paid: Udah dibayar, lagi dibikin outlet. Tampilin queue_number sama struknya.
- completed: Pesanan selesai. Berhenti nanya.
- cancelled: Batal, atau lewat batas waktu bayar. Berhenti nanya. Slotnya balik.
- failed: Gagal dibikin. Liat error.code. Slotnya balik.

### Cara bayar tiap merchant (yang paling depan = bawaan)
- kopken: "qris" (payment.type qris), "dana" (payment.type link), "ovo" (payment.type push), "blu" (payment.type link / push)
- tomoro: "shopeepay" (payment.type link), "gopay" (payment.type link), "dana" (payment.type link), "linkaja" (payment.type link), "ovo" (payment.type push)
- janjiw: "shopeepay" (payment.type link), "gopay" (payment.type link)
- fore: "qris" (payment.type qris)
- chagee: "qris" (payment.type qris)
- mixue: "qris" (payment.type qris)
- payment.type "qris": Tampilin payment.qr_image (langsung taro di <img src>), terus discan.
- payment.type "link": Bikin tombol yang ngebuka payment.url di HP yang bayar.
- payment.type "push": Ga ada QR atau link. Tagihannya muncul di aplikasi OVO atau blu, tinggal disetujuin.
Selalu ikutin payment.type di jawaban order, jangan nebak dari cara bayar yang dipilih.

### Pembayaran OVO dan blu
- Untuk POST /shop/orders, tambahkan "pay_with": "ovo" atau "blu" dan "payment_account": "081234567890" ke body order. Kirim nomor HP terdaftar sebagai string. Format 08…, 8… atau +628… diterima. Nomor kosong atau salah menghasilkan 400 invalid_payment_account. POST /shop/quote tidak perlu nomor. Pilih metode dari pay_with hasil quote. Jika payment_unavailable, minta pembayar memilih lagi.
- Tentukan siapa yang membayar order sebelum membuatnya. Kalau pembeli bayar langsung, minta nomor miliknya hanya saat memilih OVO atau blu. Minta konfirmasi sebelum mengirim tagihan.
- Jika pemilik yang membayar, ambil nomor dari konfigurasi privat di server sesuai metode yang dipilih. Pisahkan nomor OVO dan blu. Jangan izinkan browser pembeli menggantinya. Jangan masukkan nomor ke log, cache, atau respons pembeli.
- Jika web menagih pembeli lebih dulu, verifikasi ID, nominal dan status pembayaran di server sebelum POST /shop/orders. Tangani webhook ganda dengan Idempotency-Key yang sama. Pisahkan status pembayaran pembeli dari status order di API. Laporkan order gagal yang sudah dibayar untuk ditindaklanjuti sesuai kebijakan pemilik.
- Jika pemilik memilih notifikasi, web member mengirimnya sekali saat awaiting_payment lewat kanal privat pilihan pemilik. Sertakan ID order, merchant, nominal dan batas waktu jika ada. Lindungi halaman pembayaran pemilik dengan login. Jangan kirim QR, link bayar, atau tagihan kedua ke pembeli yang sudah membayar.
- Ikuti payment.type. Untuk push, tampilkan “Buka aplikasi OVO/blu dan setujui tagihan” sesuai pay_with. Tidak ada QR atau URL. Untuk link, tampilkan tombol buka payment.url di HP pembayar (blu dapat memberi deep link). Untuk qris, tampilkan payment.qr_image. Jangan minta PIN atau OTP. Pastikan lunas dari status API, jangan dari klik tombol.
- Uji dengan simulasi nomor salah, push tanpa URL, link blu, notifikasi ganda, dan pembayaran kedaluwarsa. Pastikan pembeli tidak bisa membuka halaman pembayaran pemilik.

### Cara menerapkan pilihan voucher
Gunakan mode yang diminta pemilik. API menerima pilihan voucher, sedangkan keputusan tentang siapa yang memilih dan kapan diskon ditawarkan ada pada pemilik web.

1. Mode otomatis. Kirim "voucher": "auto". Jika tidak memilih akun tertentu, biarkan account_id kosong dengan menghilangkan field tersebut. Gunakan account_id dari quote untuk order bila tersedia. Jangan menjanjikan bahwa auto selalu menghasilkan diskon terbesar.
2. Mode manual. Setelah pembeli masuk tahap checkout, baca akun merchant yang sesuai. Lewati akun yang sedang busy. Ringkasan vouchers di daftar akun hanya memuat nama dan masa berlaku. Untuk mendapatkan ID yang dapat dipilih, panggil GET /shop/accounts/{account_id}/vouchers?outlet_id=... untuk akun yang dipilih. Jangan memanggil endpoint ini untuk semua akun sekaligus.
3. Gunakan hanya entri dengan id yang terisi dan usable bernilai true. Jika valid_until tersedia dan sudah lewat, singkirkan entri tersebut. Jika valid_until null, masa berlakunya belum diketahui. Jangan menyusun ID dari nama voucher. Simpan pasangan account_id dan id voucher di server untuk transaksi ini.
4. Jika pengguna mengganti akun, merchant atau outlet, hapus pilihan voucher lama. Jika hanya jumlah atau opsi produk yang berubah, tandai diskon lama sebagai belum terverifikasi. Jangan menghubungi API saat mengedit. Hitung ulang saat pembeli menekan tombol untuk memeriksa keranjang yang sudah lengkap.
5. Khusus Fore, lewati pembelian dan pemilihan akun. Gunakan daftar vouchers dari quote pertama. Jika pengguna memilih voucher lain, tunggu konfirmasi pilihan sebelum meminta quote baru dengan id tersebut. Satu klik untuk satu versi keranjang hanya boleh memicu satu quote.
6. Mode tanpa voucher menggunakan "voucher": "none" jika didukung. Kopken dan Chagee menolak none. Pada kedua merchant itu, auto dengan allow_full_price true mengizinkan harga penuh jika diskon tidak diterapkan, tetapi voucher masih bisa digunakan. Jangan mengubah izin tersebut tanpa persetujuan.

Jika voucher_applies bernilai false dan diskon diwajibkan, hentikan proses. Jika null, jelaskan bahwa diskon belum terkonfirmasi. Jika true, periksa juga total dan discount. Khusus Tomoro, true hanya menunjukkan isi keranjang memenuhi kriteria dasar. Nilai null tidak boleh diubah menjadi Rp0. Setelah konfirmasi, kirim pilihan yang sama ke POST /shop/orders tanpa fresh, dengan Idempotency-Key. Jika voucher ditolak, kembalikan kendali ke pengguna. Jangan diam-diam mengganti akun, voucher, atau harga.

Semua ID berakhiran CONTOH di bawah cuma contoh. Ganti dengan nilai dari respons API untuk merchant dan outlet yang sama.

## Akun dan voucher
Butuh izin order di kuncinya. Yang butuh langganan aktif cuma Ambil akun.

### GET /shop
Langganan dan saldo. Status langganan, sisa slot order, saldo KR, sama merchant yang bisa dipesan. Biaya: Gratis.
Isi jawaban:
- subscription.active: false = ambil akun, hitung harga, sama bikin order ditolak.
- subscription.orders_remaining: Sisa slot order periode ini, udah dikurangi yang kepakai (orders_used) dan yang masih nunggu dibayar (orders_pending).
- subscription.menu_remaining: Sisa request menu dari paket, dipakai bareng semua kunci.
- subscription.menu_granted_to_key: Jatah menu yang udah dipindahin ke saldo permanen kunci. Udah dikeluarin dari menu_limit, jangan ditambahin lagi.
- checkout_quota: Sisa kuota checkout Kopi Kenangan, dipakai bareng sama Store. null = lagi ga dibatesin.
- spend_today, spend_cap: KR yang udah dibelanjain kunci ini hari ini, sama batasnya.
- merchants[].open: false = aksesnya belum dibuka buat akun Store kamu.
- merchants[].take_account: false = ga perlu ambil akun, langsung order (Fore).
- merchants[].account_price: Harga sekali ambil akun dalam KR. null = stoknya lagi kosong.
- merchants[].accounts_per_take: Sekali ambil dapet berapa akun.
- merchants[].needs_name: true = wajib kirim name pas ambil akun.
Contoh 200 (Langganan aktif): {"subscription":{"active":true,"until":"2027-01-20T03:15:00.000Z","price_rp":100000,"plan":"starter","order_limit":500,"orders_used":42,"menu_granted_to_key":0,"menu_limit":10000,"menu_used":1250,"menu_remaining":8750,"orders_pending":2,"orders_remaining":456,"period_end":"2027-01-20T03:15:00.000Z"},"balance":12.5,"checkout_quota":10,"spend_today":2,"spend_cap":20,"bonus_per_paid_order":20,"merchants":[{"id":"tomoro","name":"Tomoro","open":true,"take_account":true,"account_price":1.5,"accounts_per_take":2,"balance":12.5,"needs_name":true,"in_stock":true}]}
Contoh 200 (Belum langganan): {"subscription":{"active":false,"until":null,"price_rp":100000},"balance":12.5,"checkout_quota":10,"spend_today":0,"spend_cap":20,"bonus_per_paid_order":20,"merchants":[]}
- Rincian paket (plan sampai period_end) cuma ada selama periodenya jalan. Cek subscription.active dulu sebelum baca yang lain.
Kode error khususnya: scope_denied.

### GET /shop/accounts?merchant=...&limit=...&offset=...
Daftar akun. Semua akun punya kamu, termasuk yang diambil dari Store. Biaya: Gratis.
Isian di alamat:
- merchant: Saring satu merchant. Kosong = semua.
- limit: Jumlah per halaman, 1–100. Kosong = 50.
- offset: Mulai dari urutan ke berapa. Kosong = 0.
Isi jawaban:
- total: Jumlah semua akun yang cocok, bukan cuma di halaman ini.
- id: Kirim sebagai account_id pas order.
- name: Nama di akunnya. Nomor HP sama PIN ga pernah dikasih.
- busy: true = lagi dipakai order lain, tunggu sebentar.
- vouchers_available: Jumlah voucher yang kecatat. null = belum pernah dicek, bukan berarti kosong.
- vouchers[]: Nama sama masa berlakunya doang. Mau milih voucher tertentu? Ambil id-nya dari Voucher satu akun.
Contoh 200 (Berhasil): {"total":1,"accounts":[{"id":"acc_CONTOH","merchant":"tomoro","name":"Budi","taken_at":"2026-12-22T03:15:00.000Z","busy":false,"vouchers_available":1,"vouchers":[{"name":"Diskon 50%","valid_until":"2027-01-05T16:59:59.000Z"}]}]}
Kode error khususnya: scope_denied, merchant_not_found.

### GET /shop/accounts/{account_id}
Satu akun. Isinya sama kayak satu baris di Daftar akun. Biaya: Gratis.
Isian di alamat:
- account_id (wajib): id akun dari Daftar akun.
Isi jawaban:
- id: Kirim sebagai account_id pas order.
- name: Nama di akunnya. Nomor HP sama PIN ga pernah dikasih.
- busy: true = lagi dipakai order lain, tunggu sebentar.
- vouchers_available: Jumlah voucher yang kecatat. null = belum pernah dicek, bukan berarti kosong.
- vouchers[]: Nama sama masa berlakunya doang. Mau milih voucher tertentu? Ambil id-nya dari Voucher satu akun.
Contoh 200 (Berhasil): {"id":"acc_CONTOH","merchant":"tomoro","name":"Budi","taken_at":"2026-12-22T03:15:00.000Z","busy":false,"vouchers_available":1,"vouchers":[{"name":"Diskon 50%","valid_until":"2027-01-05T16:59:59.000Z"}]}
Contoh 404 (Ga ketemu): {"error":{"code":"account_not_found","message":"Akun ga ketemu."}}
Kode error khususnya: scope_denied, account_not_found.

### GET /shop/accounts/{account_id}/vouchers?outlet_id=...
Voucher satu akun. Voucher yang ada di satu akun, lengkap sama id buat dipilih. Biaya: Gratis.
Isian di alamat:
- account_id (wajib): id akun dari Daftar akun.
- outlet_id: Outlet tujuan, biar usable-nya pas buat outlet itu.
Isi jawaban:
- vouchers[].id: Kirim sebagai voucher pas order. null = kepasang otomatis, ga bisa dipilih.
- vouchers[].usable: true = bisa dipakai kalau isi pesanannya cocok. Belum tentu motong: pastiin lewat Hitung harga.
- vouchers[].valid_until: Berlaku sampai kapan. null = belum diketahui.
Contoh 200 (Berhasil): {"account_id":"acc_CONTOH","merchant":"tomoro","vouchers":[{"id":"vch_CONTOH","name":"Diskon 50%","valid_until":"2027-01-05T16:59:59.000Z","usable":true}]}
- Jawaban yang sama dipakai ulang 15 detik. Panggil buat akun yang dipilih aja, jangan semua akun sekaligus.
Kode error khususnya: scope_denied, account_not_found, outlet_not_found, temporarily_unavailable.

### POST /shop/accounts
Ambil akun. Beli akun baru pakai KR, sama kayak tombol Ambil Akun di Store. Jawabannya nomor pembelian, terus tanya hasilnya di Hasil ambil akun. Biaya: Motong KR.
Isi body:
- merchant (wajib): id merchant. Fore ga perlu ambil akun.
- name: Nama buat akunnya: huruf aja, 2–20 karakter. Wajib kalau needs_name true di Langganan dan saldo.
- qty: 1–3, cuma buat Tomoro. Kosong = 1.
- max_price: Total KR paling mahal yang kamu setujuin. Harganya naik lewat itu = ditolak, KR ga kepotong.
Contoh body: {"merchant":"tomoro","name":"Budi","qty":1,"max_price":2}
Isi jawaban:
- id: Nomor pembelian (job_...). Simpen, buat ditanyain di Hasil ambil akun.
- price: Total KR yang dijatahin.
Contoh 202 (Diterima): {"id":"job_CONTOH","merchant":"tomoro","status":"processing","price":1.5,"accounts":[],"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 409 (KR kurang): {"error":{"code":"insufficient_credits","message":"KR kurang, butuh 1.5 KR."}}
Contoh 409 (Harga naik): {"error":{"code":"price_changed","message":"Harganya sekarang 2.5 KR."}}
Contoh 402 (Belum langganan): {"error":{"code":"subscription_required","message":"Ambil akun sama bikin order lewat API butuh langganan API order. Bayarnya di Store, menu Foto & API Menu."}}
- Wajib header Idempotency-Key, isinya id unik per pembelian. Kiriman ulang pakai id yang sama ga bikin beli dua kali.
- Cuma satu pembelian yang jalan per member. Yang berikutnya nunggu yang ini kelar.
Kode error khususnya: scope_denied, subscription_required, idempotency_required, no_account_needed, invalid_qty, invalid_name, invalid_max_price, out_of_stock, price_changed, take_running, spend_cap, insufficient_credits, merchant_locked, restarting.

### GET /shop/account-jobs/{job_id}
Hasil ambil akun. Tanya tiap 5–10 detik sampai statusnya done atau failed. Biasanya 10 detik sampai 3 menit. Biaya: Gratis.
Isian di alamat:
- job_id (wajib): id (job_...) dari jawaban Ambil akun. Cuma keliatan dari kunci yang ngambil.
Isi jawaban:
- status: processing = masih jalan, done = akunnya dapet, failed = gagal.
- price: KR yang kepotong kalau status done.
- accounts[]: Akun yang didapet, langsung bisa dipakai order.
- error: Diisi kalau failed: { code, message }.
Contoh 200 (Masih jalan): {"id":"job_CONTOH","merchant":"tomoro","status":"processing","price":1.5,"accounts":[],"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 200 (Dapet): {"id":"job_CONTOH","merchant":"tomoro","status":"done","price":1.5,"accounts":[{"id":"acc_CONTOH","merchant":"tomoro","name":"Budi","taken_at":"2026-12-22T03:15:00.000Z","busy":false,"vouchers_available":1,"vouchers":[{"name":"Diskon 50%","valid_until":"2027-01-05T16:59:59.000Z"}]}],"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 200 (Gagal): {"id":"job_CONTOH","merchant":"tomoro","status":"failed","price":1.5,"accounts":[],"error":{"code":"out_of_stock","message":"Stok akun lagi kosong."},"created_at":"2026-12-22T03:15:00.000Z"}
Kode error khususnya: scope_denied, job_not_found, out_of_stock, price_changed, insufficient_credits, daily_share_full, take_failed, in_doubt.

## Order
Butuh izin order di kuncinya. Yang butuh langganan aktif: Hitung harga sama Bikin order.

### POST /shop/quote
Hitung harga. Cek total, potongan, dan pilihan bayar sebelum order. Ga bikin order, ga motong KR, slot, atau kuota checkout. Biaya: Gratis, butuh langganan.
Isi body:
- merchant (wajib): id merchant, misal "tomoro".
- outlet_id (wajib): id outlet dari Cari outlet.
- name (wajib): Nama pemesan yang dipanggil kasir. Kopi Kenangan 2–24 karakter, merchant lain huruf aja 2–20 karakter.
- items[] (wajib): Isi pesanan. Maksimal 10 baris, totalnya maksimal 20 item.
- items[].product_id (wajib): id menu dari Menu satu outlet.
- items[].quantity: Jumlah, 1–20. Kosong = 1.
- items[].options: Ukuran, gula, topping, misal { "ukuran": "large" }. Isinya dari Detail satu menu. Yang ga dikirim pakai pilihan bawaan.
- items[].note: Catatan per item, maksimal 60 karakter. Cuma Kopi Kenangan sama Janji Jiwa.
- account_id: Akun yang dipakai. Kosong = kami pilihin yang nganggur dan masih ada voucher. Fore ga butuh akun, jadi ini ga kepake.
- voucher: "auto" (bawaan), "none" = tanpa voucher, atau id vch_... yang kamu pilih. Kopi Kenangan sama CHAGEE ga nerima "none".
- allow_full_price: true = tetep jadi walau ga ada voucher yang kepakai (bayar harga penuh). Kalau ga dikirim, order tanpa voucher gagal: no_voucher.
- pay_with: Cara bayarnya, liat tabel Cara bayar. Kosong = yang paling depan di tabel.
- packaging: true = pakai kantong belanja. Cuma Kopi Kenangan, harganya keliatan di Hitung harga.
- pickup_time: Jam ambil "HH:MM", jam di outlet, hari ini doang. Cuma Kopi Kenangan. Kosong = ambil sekarang.
- points: Poin Kenangan yang dipakai, 1 poin = Rp1. Cuma Kopi Kenangan.
- fresh: true = hitung ulang. Kalau ga dikirim, isi yang sama persis dijawab pakai hitungan 15 detik terakhir.
Contoh body: {"merchant":"kopken","outlet_id":"out_CONTOH","name":"Budi","items":[{"product_id":"101","quantity":1}],"voucher":"auto","allow_full_price":true,"fresh":true}
Isi jawaban:
- account_id: Akun yang bakal dipakai. Kirim lagi pas order biar sama persis.
- subtotal, discount, total: Rupiah. null = harganya baru ketauan abis ordernya dibikin, bukan berarti gratis.
- voucher_applies: true = voucher kepakai. false = ga ada yang nempel. null = belum ketauan.
- pay_with: Cara bayar yang bisa dipilih buat order ini.
- packaging: Kantong belanja: ada atau ngga, sama harganya. Cuma Kopi Kenangan. available null = belum ketauan, boleh dicoba.
- points.balance: Poin Kenangan di akun itu. Cuma Kopi Kenangan.
- pickup: Zona waktu sama jam di outlet sekarang, buat ngisi pickup_time. Cuma Kopi Kenangan.
- vouchers[]: Voucher yang bisa dipilih buat Fore: id, name, discount, usable. Cuma Fore.
- outlet_warning: Diisi kalau outletnya sering nolak pesanan. Tampilin ke pembeli.
Contoh 200 (Kopi Kenangan): {"merchant":"kopken","outlet_id":"out_CONTOH","account_id":"acc_CONTOH","subtotal":30000,"discount":10000,"total":22000,"voucher":"Diskon 10rb","voucher_applies":true,"pay_with":["qris","dana","ovo","blu"],"packaging":{"available":true,"price":2000,"title":"Kantong Belanja","selected":true},"points":{"balance":5000,"used":0},"pickup":{"zone":"WIB","now":"14:05","pickup_time":null},"outlet_warning":null}
Contoh 200 (Tomoro): {"merchant":"tomoro","outlet_id":"out_CONTOH","account_id":"acc_CONTOH","subtotal":null,"discount":null,"total":null,"voucher":null,"voucher_applies":true,"pay_with":["shopeepay","gopay","dana","linkaja","ovo"],"outlet_warning":null}
Contoh 200 (Fore): {"merchant":"fore","outlet_id":"out_CONTOH","account_id":null,"subtotal":null,"discount":15000,"total":null,"voucher":"Diskon 15rb","voucher_applies":true,"pay_with":["qris"],"outlet_warning":null,"vouchers":[{"id":"vch_CONTOH","name":"Diskon 15rb","discount":15000,"usable":true}]}
Contoh 402 (Belum langganan): {"error":{"code":"subscription_required","message":"Ambil akun sama bikin order lewat API butuh langganan API order. Bayarnya di Store, menu Foto & API Menu."}}
- Panggil sekali pas pembeli neken Checkout, bukan tiap keranjangnya berubah.
- Angka lengkap: Kopi Kenangan, CHAGEE, Mixue. Janji Jiwa cuma subtotal, Fore cuma potongannya, Tomoro belum ada angka sama sekali.
- Harga sama stoknya ga dikunci. Angka finalnya ada di total punya ordernya.
Kode error khususnya: scope_denied, subscription_required, outlet_not_found, invalid_name, invalid_items, invalid_option, option_unavailable, product_not_found, no_account, invalid_voucher, wrong_merchant, note_unsupported, invalid_pay_with, invalid_packaging, packaging_unsupported, invalid_pickup_time, pickup_time_unsupported, invalid_points, points_unsupported, merchant_locked, no_voucher, voucher_rejected, sold_out, item_unavailable, store_closed, schedule_rejected, payment_unavailable, packaging_unavailable, points_insufficient, account_banned, account_busy, temporarily_unavailable, restarting.

### POST /shop/orders
Bikin order. Kirim pesanannya sekali, sisanya kami yang ngerjain. Jawaban pertama selalu processing, lanjut tanya di Status order. Biaya: 1 slot order. Kopi Kenangan juga 1 kuota checkout.
Isi body:
- merchant (wajib): id merchant, misal "tomoro".
- outlet_id (wajib): id outlet dari Cari outlet.
- name (wajib): Nama pemesan yang dipanggil kasir. Kopi Kenangan 2–24 karakter, merchant lain huruf aja 2–20 karakter.
- items[] (wajib): Isi pesanan. Maksimal 10 baris, totalnya maksimal 20 item.
- items[].product_id (wajib): id menu dari Menu satu outlet.
- items[].quantity: Jumlah, 1–20. Kosong = 1.
- items[].options: Ukuran, gula, topping, misal { "ukuran": "large" }. Isinya dari Detail satu menu. Yang ga dikirim pakai pilihan bawaan.
- items[].note: Catatan per item, maksimal 60 karakter. Cuma Kopi Kenangan sama Janji Jiwa.
- account_id: Akun yang dipakai. Kosong = kami pilihin yang nganggur dan masih ada voucher. Fore ga butuh akun, jadi ini ga kepake.
- voucher: "auto" (bawaan), "none" = tanpa voucher, atau id vch_... yang kamu pilih. Kopi Kenangan sama CHAGEE ga nerima "none".
- allow_full_price: true = tetep jadi walau ga ada voucher yang kepakai (bayar harga penuh). Kalau ga dikirim, order tanpa voucher gagal: no_voucher.
- pay_with: Cara bayarnya, liat tabel Cara bayar. Kosong = yang paling depan di tabel.
- packaging: true = pakai kantong belanja. Cuma Kopi Kenangan, harganya keliatan di Hitung harga.
- pickup_time: Jam ambil "HH:MM", jam di outlet, hari ini doang. Cuma Kopi Kenangan. Kosong = ambil sekarang.
- points: Poin Kenangan yang dipakai, 1 poin = Rp1. Cuma Kopi Kenangan.
- payment_account: Nomor HP yang terdaftar di OVO atau blu. Wajib kalau pay_with "ovo" atau "blu".
- outlet_ack: true = pembeli setuju lanjut di outlet yang kena outlet_warning.
Contoh body: {"merchant":"tomoro","outlet_id":"out_CONTOH","name":"Budi","items":[{"product_id":"102","quantity":1,"options":{"size":"large"}}],"account_id":"acc_CONTOH","voucher":"auto","allow_full_price":false,"pay_with":"shopeepay"}
Isi jawaban:
- id: Nomor order (odr_...). Langsung simpen, dipakai buat nanya Status order.
- status: Jawaban pertama selalu processing.
- total, voucher, payment: Masih null. Keisinya nyusul, liat Status order.
Contoh 202 (Diterima): {"id":"odr_CONTOH","status":"processing","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"shopeepay","packaging":false,"pickup_time":null,"points":0,"total":null,"voucher":null,"payment":null,"queue_number":null,"receipt_url":null,"stage":null,"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 409 (Outlet rawan): {"error":{"code":"outlet_warning","message":"Outlet ini sering nolak pesanan. Kalau pembelinya setuju, kirim ulang dengan outlet_ack: true."}}
Contoh 409 (Slot abis): {"error":{"code":"order_quota_empty","message":"Slot order API periode ini penuh. Cek pesanan yang masih menunggu pembayaran."}}
Contoh 402 (Belum langganan): {"error":{"code":"subscription_required","message":"Ambil akun sama bikin order lewat API butuh langganan API order. Bayarnya di Store, menu Foto & API Menu."}}
- Wajib header Idempotency-Key, isinya id transaksi di web kamu. Kiriman ulang pakai id yang sama ga bikin order baru, jawabannya order yang tadi. Mau pesan ulang? Pakai id baru.
- Maksimal 3 order diproses barengan per member.
- Koneksi putus sebelum dapet jawaban? Kirim ulang pakai Idempotency-Key dan isi yang sama, jangan bikin transaksi baru.
Kode error khususnya: scope_denied, subscription_required, outlet_not_found, invalid_name, invalid_items, invalid_option, option_unavailable, product_not_found, no_account, invalid_voucher, wrong_merchant, note_unsupported, invalid_pay_with, invalid_packaging, packaging_unsupported, invalid_pickup_time, pickup_time_unsupported, invalid_points, points_unsupported, merchant_locked, idempotency_required, invalid_payment_account, outlet_warning, order_quota_empty, checkout_quota_empty, account_busy, too_many_orders, restarting.

### GET /shop/orders/{order_id}
Status order. Tanya tiap 3–5 detik sampai awaiting_payment, terus tiap 5–10 detik sampai paid. Biaya: Gratis.
Isian di alamat:
- order_id (wajib): id order (odr_...) dari Bikin order.
Isi jawaban:
- status: Lagi sampai mana, liat tabel Status order.
- total: Harga final dalam rupiah. null selama ordernya masih diproses.
- voucher: Nama voucher yang kepakai. null = ga ada.
- payment: Cara bayarnya, ada cuma selama status awaiting_payment. Liat tabel Cara bayar.
- payment.expires_at: Batas waktu bayar. Lewat dari itu, ordernya batal sendiri.
- queue_number: Nomor antrean atau kode ambil. Munculnya abis dibayar, kadang nyusul beberapa detik.
- receipt_url: Halaman struk buat ditunjukin ke kasir, tanpa harga dan tanpa nomor akun. Ada abis dibayar, berlaku 24 jam.
- stage: Tulisan progres buat ditampilin ke pembeli, misal "Siap diambil". Logika web kamu ikutin status, jangan tulisan ini.
- error: Diisi kalau status failed: { code, message }. Artinya ada di tabel Kode error.
Contoh 200 (Nunggu bayar: QRIS): {"id":"odr_CONTOH","status":"awaiting_payment","merchant":"kopken","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"101","name":"Kopi Susu Gula Aren","quantity":1,"note":"less ice"}],"pay_with":"qris","packaging":true,"pickup_time":null,"points":0,"total":22000,"voucher":"Diskon 10rb","payment":{"type":"qris","qr_image":"data:image/svg+xml;base64,PHN2Zy...","qr_string":"00020101021226...","url":null,"expires_at":"2026-12-22T03:30:00.000Z"},"queue_number":null,"receipt_url":null,"stage":null,"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 200 (Nunggu bayar: link): {"id":"odr_CONTOH","status":"awaiting_payment","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"shopeepay","packaging":false,"pickup_time":null,"points":0,"total":12500,"voucher":"Diskon 50%","payment":{"type":"link","qr_image":null,"qr_string":null,"url":"https://bayar.contoh.com/abc123","expires_at":"2026-12-22T03:30:00.000Z"},"queue_number":null,"receipt_url":null,"stage":null,"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 200 (Nunggu bayar: OVO): {"id":"odr_CONTOH","status":"awaiting_payment","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"ovo","packaging":false,"pickup_time":null,"points":0,"total":12500,"voucher":"Diskon 50%","payment":{"type":"push","qr_image":null,"qr_string":null,"url":null,"expires_at":"2026-12-22T03:30:00.000Z"},"queue_number":null,"receipt_url":null,"stage":null,"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 200 (Lunas): {"id":"odr_CONTOH","status":"paid","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"shopeepay","packaging":false,"pickup_time":null,"points":0,"total":12500,"voucher":"Diskon 50%","payment":null,"queue_number":"A12","receipt_url":"https://struk.contoh.com/tomoro/receipt/odr_CONTOH?api=rcp_CONTOH","stage":"Pesanan lagi dibuat","error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 200 (Gagal): {"id":"odr_CONTOH","status":"failed","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"shopeepay","packaging":false,"pickup_time":null,"points":0,"total":null,"voucher":null,"payment":null,"queue_number":null,"receipt_url":null,"stage":null,"error":{"code":"no_voucher","message":"Ga ada voucher yang bisa dipakai buat order ini. Kirim allow_full_price: true buat bayar harga penuh."},"created_at":"2026-12-22T03:15:00.000Z"}
- Lunas atau belumnya liat dari status, bukan dari pembeli yang bilang udah bayar.
- Status gagal kebaca (koneksi putus, 5xx) bukan berarti ordernya gagal. Tanya lagi id yang sama.
- Order cuma keliatan dari kunci yang bikin.
Kode error khususnya: scope_denied, order_not_found, no_voucher, voucher_rejected, sold_out, item_unavailable, store_closed, schedule_rejected, payment_unavailable, packaging_unavailable, points_insufficient, account_banned, account_busy, order_failed, in_doubt.

### GET /shop/orders?limit=...
Daftar order. Order yang dibikin pakai kunci ini, yang terbaru duluan. Biaya: Gratis.
Isian di alamat:
- limit: 1–100. Kosong = 20.
Isi jawaban:
- orders[]: Isinya sama kayak Status order, statusnya yang terakhir kecatat. Mau yang paling baru? Buka Status order.
Contoh 200 (Berhasil): {"orders":[{"id":"odr_CONTOH","status":"paid","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"shopeepay","packaging":false,"pickup_time":null,"points":0,"total":12500,"voucher":"Diskon 50%","payment":null,"queue_number":"A12","receipt_url":"https://struk.contoh.com/tomoro/receipt/odr_CONTOH?api=rcp_CONTOH","stage":"Pesanan lagi dibuat","error":null,"created_at":"2026-12-22T03:15:00.000Z"}]}
Contoh 200 (Belum ada): {"orders":[]}
Kode error khususnya: scope_denied.

### GET /shop/orders/{order_id}/receipt
Struk. Struk order yang udah dibayar: link halamannya sama gambar yang udah jadi, buat semua merchant. Biaya: Gratis.
Isian di alamat:
- order_id (wajib): id order (odr_...) dari Bikin order.
Isi jawaban:
- url: Halaman struk, sama kayak receipt_url di Status order. Boleh dibuka di tab baru atau dipasang di <iframe>.
- image: Gambar PNG dalam bentuk teks, langsung taro di <img src>. Tanpa harga dan tanpa nomor akun.
Contoh 200 (Berhasil): {"order_id":"odr_CONTOH","url":"https://struk.contoh.com/tomoro/receipt/odr_CONTOH?api=rcp_CONTOH","image":"data:image/png;base64,iVBORw0KGgo..."}
Contoh 409 (Belum dibayar): {"error":{"code":"receipt_unavailable","message":"Struknya ada setelah ordernya dibayar."}}
- Bisa diambil maksimal 24 jam sejak order. Simpen sendiri kalau perlu dibuka lagi nanti.
Kode error khususnya: scope_denied, order_not_found, receipt_unavailable, temporarily_unavailable.

### POST /shop/orders/{order_id}/cancel
Batalin order. Cuma order yang belum dibayar. CHAGEE sama Fore ga bisa dibatalin dari sini: ga dibayar, batal sendiri. Biaya: Gratis, slotnya balik.
Isian di alamat:
- order_id (wajib): id order (odr_...) dari Bikin order.
Isi jawaban:
- status: cancelled = berhasil. Kolom lainnya sama kayak Status order.
Contoh 200 (Berhasil): {"id":"odr_CONTOH","status":"cancelled","merchant":"tomoro","account_id":"acc_CONTOH","outlet_id":"out_CONTOH","outlet_name":"Tebet Raya","name":"Budi","items":[{"product_id":"102","name":"Aren Latte","quantity":1,"note":null}],"pay_with":"shopeepay","packaging":false,"pickup_time":null,"points":0,"total":12500,"voucher":"Diskon 50%","payment":null,"queue_number":null,"receipt_url":null,"stage":null,"error":null,"created_at":"2026-12-22T03:15:00.000Z"}
Contoh 409 (Udah dibayar): {"error":{"code":"not_cancellable","message":"Cuma order yang belum dibayar yang bisa dibatalin."}}
Kode error khususnya: scope_denied, order_not_found, not_cancellable, cancel_failed.

## Contoh order (JavaScript di server)
```js
// Di server web kamu. Alurnya: hitung, pembeli setuju, bikin order, tunggu, tampilin cara bayar.
const BASE = 'https://kopsu.app/api/v1';
const KEY = process.env.MENU_API_KEY; // ak_KUNCI_KAMU, izin order-nya udah nyala

async function api(method, path, body, idTransaksi) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'X-API-Key': KEY,
      'Content-Type': 'application/json',
      ...(idTransaksi ? { 'Idempotency-Key': idTransaksi } : {})
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(60000)
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error.message), { code: data.error.code });
  return data;
}

// 1. Pas pembeli neken Checkout: sekali buat seluruh keranjang.
export const hitung = (keranjang) => api('POST', '/shop/quote', { ...keranjang, fresh: true });

// 2. Pembeli udah setuju. id = nomor transaksi di database kamu. Nomor yang sama ga bakal jadi dua order.
export async function pesan(id, keranjang, simpan) {
  let order = await api('POST', '/shop/orders', keranjang, 'order-' + id);
  await simpan(id, order.id); // simpen odr_... dulu, baru lanjut
  while (order.status === 'processing') {
    await new Promise((lanjut) => setTimeout(lanjut, 4000));
    order = await api('GET', '/shop/orders/' + order.id);
  }
  return order; // awaiting_payment: tampilin order.payment. failed: liat order.error.code
}

// 3. Panggil tiap 5-10 detik sampai statusnya paid, baru tampilin nomor antrean sama struknya.
export const cek = (orderId) => api('GET', '/shop/orders/' + orderId);
```

## Kode error
Bentuknya selalu { "error": { "code", "message" } }. Angka di dalam kurung = status HTTP. "order" atau "akun" = bukan jawaban gagal, tapi isi "error" di status order atau hasil ambil akun.

### Kunci dan alamat
- missing_key (401): Header X-API-Key ga kekirim. Pasang di tiap request.
- invalid_key (401): Kuncinya salah ketik atau udah diganti. Salin ulang. Kunci yang ilang diganti lewat tombol Ganti kunci.
- key_revoked (401): Kuncinya udah dihapus. Pakai kunci lain.
- account_disabled (403): Akses akun Store kamu lagi dicabut. Hubungi pereferal kamu.
- scope_denied (403): Izin order belum nyala di kunci ini. Nyalain di Foto & API Menu, bagian Kunci API.
- not_found (404): Alamatnya salah tulis, atau datanya udah ga ada. Cocokin sama daftar di halaman ini.
- method_not_allowed (405): GET sama POST-nya ketuker. Cek lagi di daftar alamat.
- invalid_json (400): Isi kiriman bukan JSON yang bener. Cek koma, kutip, sama kurung kurawalnya.
- body_too_large (413): Isi kiriman lebih dari 64 KB. Kirim yang perlu aja.
- menu_api_off (503): API-nya lagi dimatiin sementara. Coba lagi nanti.
- restarting (503): Server lagi dimuat ulang. Belum ada yang kepotong. Kirim ulang 10 detik lagi.
- internal_error (500): Server kami yang error. Coba lagi sebentar. Kalau terus-terusan, kabarin pereferal kamu.

### Jatah dan batas
- rate_limited (429): Kebanyakan request dalam semenit. Tunggu sesuai header retry-after (detik).
- quota_exhausted (429): Request menu abis: jatah gratis, paket, sama saldo permanennya. Tunggu jam 00.00 WIB atau beli kuota.
- daily_cap (429): Batas harian yang kamu pasang di kunci ini kesampean. Naikin di tombol Atur, Batas harian.
- visitor_limited (429): Satu pengunjung web kamu kebanyakan minta data. Jatah ga kepotong. Suruh pengunjungnya nunggu sebentar.
- subscription_required (402): Langganan API order belum aktif atau udah abis. Bayar di Foto & API Menu. Jangan diulang terus.
- order_quota_empty (409): Slot order paket periode ini abis. Cek orders_pending sama period_end di Langganan dan saldo.
- checkout_quota_empty (409): Kuota checkout Kopi Kenangan abis. Tambah di Store atau tunggu besok.
- spend_cap (429): Batas belanja KR harian kunci ini kesampean. Naikin di kuncinya, tombol Ubah batas.
- too_many_orders (429): Udah ada 3 order yang lagi diproses. Tunggu salah satunya kelar.
- merchant_locked (403): Akses merchant itu belum dibuka buat akun Store kamu. Minta dibukain ke pereferal kamu.

### Data menu
- merchant_not_found (404): id merchant-nya ga ada atau lagi ditutup. Ambil dari Daftar merchant.
- outlet_not_found (404): id outlet-nya salah, atau belum pernah muncul di pencarian. Cari dulu lewat Cari outlet.
- product_not_found (404): Menunya ga ada di outlet itu. Ambil dari Menu satu outlet, tiap outlet bisa beda.
- temporarily_unavailable (503): Lagi ga bisa diambil. Jatah ga kepotong. Coba lagi sebentar.

### Ambil akun
- idempotency_required (400): Header Idempotency-Key belum dikirim. Isi pakai id transaksi di web kamu.
- invalid_idempotency_key (400): Isinya kepanjangan atau ada karakter aneh. 1–64 karakter: huruf, angka, titik, garis bawah, titik dua, strip.
- no_account_needed (400): Fore ga butuh akun. Langsung bikin order.
- invalid_qty (400): qty-nya di luar 1–3, atau merchantnya cuma bisa satu. Kirim 1.
- invalid_name (400): Namanya kosong, kepanjangan, atau ditolak filter nama. Pakai nama orang biasa, huruf aja.
- invalid_max_price (400): max_price bukan angka. Isi angka KR, misal 2.
- out_of_stock (409, akun): Stok akunnya lagi kosong. Coba lagi nanti atau pakai akun yang ada.
- price_changed (409, akun): Harganya naik lewat max_price. KR ga kepotong. Cek harga baru di Langganan dan saldo.
- take_running (409, akun): Pembelian sebelumnya masih jalan. Tunggu kelar dulu.
- insufficient_credits (409, akun): KR kamu kurang. Top up di Store.
- daily_share_full (akun): Jatah ambil akun hari ini udah abis. Coba lagi besok.
- take_failed (akun): Gagal diambil. KR ga kepotong. Boleh dicoba lagi pakai Idempotency-Key baru.
- job_not_found (404): Nomor pembeliannya salah, atau dibikin dari kunci lain. Tanya pakai kunci yang ngambil.
- account_not_found (404): id akunnya salah atau akunnya udah ga ada. Ambil dari Daftar akun.

### Isi pesanan ditolak
- invalid_items (400): items kosong, lebih dari 10 baris, atau totalnya lebih dari 20 item. Pecah jadi beberapa order.
- invalid_option (400): Pilihan yang dikirim ga ada di menu itu. Ambil key sama value dari Detail satu menu.
- option_unavailable (409): Kombinasi pilihannya lagi ga ada. Minta pembeli ganti pilihan.
- note_unsupported (400): Merchantnya ga nerima catatan per item. Hapus note, pakai options.
- no_account (409): Ga ada akun yang siap: belum punya, vouchernya abis, atau lagi dipakai semua. Ambil akun dulu.
- wrong_merchant (400): Akunnya bukan punya merchant itu. Pilih akun merchant yang sama.
- invalid_voucher (400): Vouchernya bukan punya akun itu, atau merchantnya ga nerima "none". Pakai "auto", atau ambil id dari Voucher satu akun. Fore: dari Hitung harga.
- invalid_pay_with (400): Cara bayarnya ga ada di merchant itu. Liat tabel Cara bayar.
- invalid_payment_account (400): Nomor OVO atau blu kosong atau salah format. Isi nomor HP terdaftar, misal 081234567890.
- invalid_packaging (400): packaging bukan true atau false. Kirim true atau false.
- packaging_unsupported (400): Merchantnya ga nawarin kantong belanja. Hapus packaging.
- invalid_pickup_time (400): Formatnya bukan HH:MM, atau jamnya udah lewat. Pakai jam outlet hari ini.
- pickup_time_unsupported (400): Merchantnya cuma bisa ambil sekarang. Hapus pickup_time.
- invalid_points (400): points bukan angka bulat. Kirim angka bulat, misal 5000.
- points_unsupported (400): Merchantnya ga bisa bayar pakai poin. Hapus points.
- outlet_warning (409): Outletnya sering nolak pesanan. Ordernya belum dibikin. Tampilin pesannya. Pembeli setuju? Kirim ulang + outlet_ack: true.

### Order gagal
- no_voucher (409, order): Ga ada voucher yang kepakai, dan kamu ga ngizinin harga penuh. Ganti akun, atau kirim allow_full_price: true.
- voucher_rejected (409, order): Voucher pilihannya ga bisa dipakai buat pesanan ini. Minta pembeli milih voucher lain.
- sold_out (409, order): Ada menu yang habis. Minta pembeli ganti menu.
- item_unavailable (409, order): Ada item yang ga bisa dipesan di outlet itu. Minta pembeli ganti menu atau pilihannya.
- store_closed (409, order): Outletnya lagi tutup. Pilih outlet lain.
- schedule_rejected (409, order): Jam ambilnya ga tersedia. Pilih jam lain.
- payment_unavailable (409, order): Cara bayar itu lagi ga ditawarin buat order ini. Pilih dari pay_with di Hitung harga.
- packaging_unavailable (409, order): Outletnya ga nyediain kantong belanja. Kirim tanpa packaging.
- points_insufficient (409, order): Poin di akunnya kurang. Kurangin points.
- account_busy (409, order): Akunnya lagi dipakai order lain. Tunggu sebentar atau pakai akun lain.
- account_banned (409, order): Akunnya udah diblokir. Pakai akun lain.
- order_failed (order): Gagal dibikin, slotnya balik. Boleh dicoba lagi pakai Idempotency-Key baru.
- in_doubt (order, akun): Hasilnya ga ketauan. Bisa aja ordernya udah jadi atau akunnya udah dapet. JANGAN diulang otomatis. Cek dulu di Store.

### Status, struk, batal
- order_not_found (404): id ordernya salah, atau dibikin dari kunci lain. Tanya pakai kunci yang bikin.
- receipt_unavailable (409): Belum dibayar, atau udah lewat 24 jam. Tunggu status paid.
- not_cancellable (409): Udah dibayar, udah selesai, atau merchantnya ga bisa dibatalin dari sini. Ga dibayar = batal sendiri.
- cancel_failed (503): Belum berhasil dibatalin. Cek status dulu, terus coba lagi.
