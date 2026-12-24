# Amatu Browser

Browser ringan di dalam browser: https://amatu-id.github.io/browser/ (aplikasi Portal AMATU). Tanpa build, tanpa server sendiri.

## Cara kerja

| Bagian | Jalur |
| --- | --- |
| Halaman dan CSS | `r.jina.ai` membuka situsnya, `engine.js` membuang skrip, iklan, pelacak, lalu menampilkannya di `<iframe srcdoc>` |
| Situs yang isinya dibuat skrip | HTML tanpa kunci datang sebelum skrip berjalan, jadi sering kosong. `load()` lalu meminta mode teks relay (Markdown, skrip dijalankan, `X-Timeout`) dan `fromText()` menjadikannya halaman sederhana |
| Gambar | `images.weserv.nl` (dikecilkan ke WebP), lalu `wsrv.nl`, lalu `i0.wp.com`. Pindah saat gagal atau macet lebih dari 6 detik (`nextPic`, pengawas di `bind`) |
| YouTube | tanpa iklan sebagai bawaan: video, daftar, dan judul dari server Invidious publik (`yt.js`). `feed()` mengambil potongan 128 KB lewat 5 sambungan ke MediaSource, sekitar 200-400 KB/detik, mulai 4-8 detik. `source()` mencoba dua bita videonya dulu dan meminta mesin lain bila satu mesin macet (dulu menunggu 25-40 detik). Pemutar resmi (ada iklan) hanya bila dipilih pengguna |
| Video lain | `play.js`: pemutar resmi Vimeo, Dailymotion, TikTok, Facebook, Twitch, X, Spotify, SoundCloud, dan lain-lain; file MP4/WebM/MP3; siaran HLS (`lib/hls.light` bila browser tidak bisa sendiri). Video yang hanya disebut di data halaman (JSON-LD, og:video) ikut ditemukan. Diputar di tempatnya di dalam halaman (`inpage` di `app.js`: pemutar melayang tepat di atas kartunya); alamat kedua di `data-amz-alt` dicoba bila yang pertama gagal |
| Mode tampilan | Tombol Desktop/Mobile di bilah (HP: bilah bawah). Mengubah UA relay, lebar halaman, dan tata letak YouTube/pencarian |
| Pencarian | Yahoo Indonesia, lalu SearXNG, lalu Bing. Hasil yang tidak cocok dengan kata kuncinya ditolak |
| PDF | `pdf.js` + html2canvas-pro, dipotong di baris kosong |

"VPN" di sini berlaku per halaman: situs melihat IP relay, bukan IP pengguna. Dokumen yang ditampilkan memakai CSP yang
hanya mengizinkan gambar dari relay, jadi halaman tidak bisa menghubungi situs aslinya. Ini bukan VPN perangkat.

## Batas

- Relay tanpa kunci: 20 permintaan per menit per IP. Kunci Jina sendiri bisa diisi di Pengaturan.
- Skrip situs tidak dijalankan: masuk akun, belanja, formulir kirim, dan aplikasi web dibuka lewat "Buka di browser asli".
- Tombol situs: `press()` menutup jendela konfirmasi dan membuka menu; sisanya ditawari "Buka langsung". `release()` melepas buram/kunci
  yang dipasang situs di belakang jendela, `wake()` memberi tulisan pada tombol yang hanya berisi lingkaran memuat, `again()` menutup jendela
  yang sama di halaman berikutnya (hanya di memori). Jendela usia selalu menunggu pengguna menekan sendiri; "di bawah 18" kembali ke halaman
  sebelumnya, dan situs yang meminta bukti identitas tidak dibuka lewat relay.
- Operator internet memblokir sebagian situs (XL: Vimeo, Reddit, Archive.org, DuckDuckGo). Teks dan gambar tetap lewat relay, tetapi tidak ada relay
  untuk video: aplikasi menawarkan pencarian di YouTube atau WARP (`barred`, `App.blocked`).
- Hanya satu server Invidious publik yang mengizinkan API dari situs lain. Bila ia mati, video tanpa iklan ikut berhenti; pengguna ditawari pemutar beriklan.
- Sebagian situs menolak relay (misalnya Reddit). Penolakan itu tidak diakali; pengguna ditawari salinan publik di Internet Archive (`archive`, langsung dari perangkat).
- Jangan memindahkan relay ke Supabase atau Cloudflare Workers: ketentuan keduanya melarang layanan proxy/VPN, dan akun
  itu menyimpan data aplikasi lain.

## Data

Incognito adalah bawaan: riwayat, unduhan, dan tab hanya di `sessionStorage` (hilang saat aplikasi ditutup) dan gaya situs hanya
di memori. Incognito dimatikan: `pt.br.*` di `localStorage`, terpisah per akun. Di kedua mode tidak ada yang disimpan lebih dari 24 jam
(`sweep`, tiap 5 menit dan setiap aplikasi dibuka). Penanda dan pengaturan: `browser.*`, ikut sinkron portal.

`lib/hls.light.min.js` dari hls.js 1.7.3 (Apache-2.0).
`data/ads.txt` diturunkan dari StevenBlack/hosts (MIT). `lib/html2canvas-pro` (MIT).

Naikkan semua `?v=` di `index.html` setiap kali js/css berubah.
