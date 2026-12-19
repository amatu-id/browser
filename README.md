# Amatu Browser

Browser ringan di dalam browser: https://amatu-id.github.io/browser/ (aplikasi Portal AMATU). Tanpa build, tanpa server sendiri.

## Cara kerja

| Bagian | Jalur |
| --- | --- |
| Halaman dan CSS | `r.jina.ai` membuka situsnya, `engine.js` membuang skrip, iklan, pelacak, lalu menampilkannya di `<iframe srcdoc>` |
| Gambar | `images.weserv.nl` (dikecilkan ke WebP), cadangan `wsrv.nl` |
| YouTube | pemutar resmi (`youtube-nocookie.com`), mulai 2-3 detik. Daftar, judul, dan mode "Tanpa iklan" dari server Invidious publik (`yt.js`), lambat (sekitar 100 KB/detik) |
| Video lain | `play.js`: pemutar resmi Vimeo, Dailymotion, TikTok, Facebook, Twitch, X, Spotify, SoundCloud, dan lain-lain; file MP4/WebM/MP3; siaran HLS (`lib/hls.light` bila browser tidak bisa sendiri). Video yang hanya disebut di data halaman (JSON-LD, og:video) ikut ditemukan |
| Pencarian | Yahoo Indonesia, lalu SearXNG, lalu Bing. Hasil yang tidak cocok dengan kata kuncinya ditolak |
| PDF | `pdf.js` + html2canvas-pro, dipotong di baris kosong |

"VPN" di sini berlaku per halaman: situs melihat IP relay, bukan IP pengguna. Dokumen yang ditampilkan memakai CSP yang
hanya mengizinkan gambar dari relay, jadi halaman tidak bisa menghubungi situs aslinya. Ini bukan VPN perangkat.

## Batas

- Relay tanpa kunci: 20 permintaan per menit per IP. Kunci Jina sendiri bisa diisi di Pengaturan.
- Skrip situs tidak dijalankan: masuk akun, belanja, formulir kirim, dan aplikasi web dibuka lewat "Buka di browser asli".
- Tombol situs: `press()` menutup jendela konfirmasi dan membuka menu; sisanya ditawari "Buka langsung".
- Operator internet bisa memblokir situs (XL memblokir Vimeo); pemutarnya lalu kosong dan aplikasi menampilkan petunjuk.
- Sebagian situs menolak relay (misalnya Reddit).
- Jangan memindahkan relay ke Supabase atau Cloudflare Workers: ketentuan keduanya melarang layanan proxy/VPN, dan akun
  itu menyimpan data aplikasi lain.

## Data

Incognito adalah bawaan: riwayat, unduhan, dan tab hanya di `sessionStorage` (hilang saat aplikasi ditutup) dan gaya situs hanya
di memori. Incognito dimatikan: `pt.br.*` di `localStorage`, terpisah per akun. Di kedua mode tidak ada yang disimpan lebih dari 24 jam
(`sweep`, tiap 5 menit dan setiap aplikasi dibuka). Penanda dan pengaturan: `browser.*`, ikut sinkron portal.

`lib/hls.light.min.js` dari hls.js 1.7.3 (Apache-2.0).
`data/ads.txt` diturunkan dari StevenBlack/hosts (MIT). `lib/html2canvas-pro` (MIT).

Naikkan semua `?v=` di `index.html` setiap kali js/css berubah.
