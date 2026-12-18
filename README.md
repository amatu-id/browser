# Amatu Browser

Browser ringan di dalam browser: https://amatu-id.github.io/browser/ (aplikasi Portal AMATU). Tanpa build, tanpa server sendiri.

## Cara kerja

| Bagian | Jalur |
| --- | --- |
| Halaman dan CSS | `r.jina.ai` membuka situsnya, `engine.js` membuang skrip, iklan, pelacak, lalu menampilkannya di `<iframe srcdoc>` |
| Gambar | `images.weserv.nl` (dikecilkan ke WebP), cadangan `wsrv.nl` |
| YouTube | server Invidious publik (`yt.js`): daftar dan videonya, tanpa iklan. Cadangan: pemutar YouTube biasa |
| Pencarian | Yahoo Indonesia, lalu SearXNG, lalu Bing. Hasil yang tidak cocok dengan kata kuncinya ditolak |
| PDF | `pdf.js` + html2canvas-pro, dipotong di baris kosong |

"VPN" di sini berlaku per halaman: situs melihat IP relay, bukan IP pengguna. Dokumen yang ditampilkan memakai CSP yang
hanya mengizinkan gambar dari relay, jadi halaman tidak bisa menghubungi situs aslinya. Ini bukan VPN perangkat.

## Batas

- Relay tanpa kunci: 20 permintaan per menit per IP. Kunci Jina sendiri bisa diisi di Pengaturan.
- Skrip situs tidak dijalankan: masuk akun, belanja, formulir kirim, dan aplikasi web dibuka lewat "Buka di browser asli".
- Sebagian situs menolak relay (misalnya Reddit).
- Jangan memindahkan relay ke Supabase atau Cloudflare Workers: ketentuan keduanya melarang layanan proxy/VPN, dan akun
  itu menyimpan data aplikasi lain.

## Data

Riwayat, unduhan, dan tab: `pt.br.*` di perangkat saja, terpisah per akun. Penanda dan pengaturan: `browser.*`, ikut sinkron portal.

`data/ads.txt` diturunkan dari StevenBlack/hosts (MIT). `lib/html2canvas-pro` (MIT).

Naikkan semua `?v=` di `index.html` setiap kali js/css berubah.
