# DSM Reset Arena

Game strategi rebut putri untuk 2–4 pemain: susun balok untuk membangun wilayah, tembakkan meriam, culik putri lawan, dan bawa pulang ke kastelmu. Bisa dimainkan sendiri melawan CPU, bergantian di satu perangkat, atau online lewat server sendiri.

- Tampilan 3D di browser, tanpa instalasi di sisi pemain.
- Server multiplayer satu berkas, tanpa dependensi (`node server.js`).
- Server memegang aturan, jadi klien tidak bisa curang.

---

## Daftar isi

1. [Mulai cepat](#mulai-cepat)
2. [Cara memainkan](#cara-memainkan)
3. [Main online](#main-online)
4. [Deploy](#deploy)
5. [Konfigurasi dan batasan server](#konfigurasi-dan-batasan-server)
6. [Struktur proyek](#struktur-proyek)
7. [Pemecahan masalah](#pemecahan-masalah)

---

## Mulai cepat

### Main sendiri (tanpa server)

Buka `index.html` langsung di browser. Mode **Lokal** (lawan CPU atau bergantian di satu perangkat) jalan penuh tanpa server dan tanpa internet.

### Main dengan server (wajib untuk mode Online)

Syarat: [Node.js](https://nodejs.org) terpasang. Server diuji di Node 25; kodenya hanya memakai modul bawaan sehingga seharusnya jalan di Node 18 ke atas.

**Windows:** klik dua kali `mulai-server.bat`. Server menyala dan browser terbuka di `http://localhost:8765`.

**Semua sistem operasi:**

```bash
cd dsm-reset-arena
node server.js
```

Lalu buka `http://localhost:8765`. Tidak perlu `npm install`.

Saat menyala, server mencetak alamat yang bisa dipakai perangkat lain di jaringan yang sama:

```
DSM Reset Arena berjalan di http://localhost:8765
  jaringan lokal: http://192.168.1.20:8765
```

---

## Cara memainkan

### Tujuan

Culik putri lawan dari kastelnya dan bawa pulang ke kastelmu. Pemain pertama yang berhasil, menang. Kalau ronde 20 habis, poin tertinggi menang: 1 per petak, 6 per penculikan, 3 per KO. Poin seri menambah satu ronde.

### Alur satu ronde

**Fase 1 — Balok.** Setiap pemain mendapat satu balok dan memilih tempatnya di petak kosong (boleh diputar). Setelah semua memilih, **semua balok jatuh bersamaan**:

- Petak yang ditimpa balok dua pemain sekaligus **hancur** (tidak jadi milik siapa pun).
- Petak lainnya menjadi wilayah pemiliknya.

**Fase 2 — Aksi.** Pemain beraksi bergantian. Dalam gilirannya seorang pemain boleh, dalam urutan apa pun:

- menjalankan pahlawan,
- menembakkan tiap meriamnya satu kali,
- memakai item,

lalu mengakhiri giliran. Pemain yang beraksi pertama bergeser tiap ronde.

### Aturan penting

| Hal | Aturan |
|---|---|
| **Berjalan** | Pahlawan hanya bisa berjalan di petak milik sendiri. 5 langkah per giliran (Pelari 7). Sambil menggendong putri: 4 (Pelari 6). |
| **Babak Penentuan** | Mulai ronde 8 (ronde 10 untuk 3-4 pemain), petak kosong bisa diseberangi dengan ongkos 2 langkah. Pahlawan di petak kosong bisa kena meriam atau tertimpa balok lawan (KO). |
| **Jurus** | Energi +1 tiap ronde, tiap kombo, tiap kali kena KO, dan saat putri diculik. Penuh di 6, lalu bisa dipakai sekali. |
| **Kombo** | 5 petak biasa milikmu dalam satu garis lurus (Tukang cukup 4) berubah menjadi **petak kuat** yang tahan 2 tembakan, dan kamu mendapat 1 item acak. |
| **Meriam** | Tiap meriam menembak 1× per giliran ke salah satu dari 4 arah. Peluru melewati petak kosong dan petakmu, lalu menghancurkan petak lawan pertama yang kena. Kastel menahan peluru. |
| **Menculik** | Berdiri tepat di samping kastel lawan, lalu klik kastelnya (1 langkah). |
| **Menang** | Masuk ke kastelmu sendiri sambil menggendong putri lawan. |
| **KO** | Pahlawan yang petaknya kena tembak atau bom, atau dihajar pahlawan lawan di petak sebelahnya (2 langkah), kembali ke kastel dan pingsan 1 giliran. Putri yang digendongnya terlepas di tempat. |
| **Putri terlepas** | Penculik bisa memungutnya lagi dengan berjalan ke petaknya. Pemiliknya bisa memulangkannya dengan menghancurkan petak di bawahnya, atau menyentuhnya dari petak sebelah (1 langkah). |
| **Peti "?"** | Muncul di petak kosong tiap 2 ronde. Tutup dengan balokmu untuk mendapat item. |
| **Pasokan** | Tiap 5 ronde semua pemain mendapat 1 item acak. |

### Item

| Item | Efek |
|---|---|
| **Meriam** | Pasang di petakmu; langsung bisa menembak. |
| **Bom** | Menghantam semua petak lawan dalam area 3×3. |
| **Teleport** | Pindah ke petakmu mana saja. Tidak bisa dipakai sambil menggendong putri atau saat pingsan. |
| **Sprint** | +3 langkah giliran ini. |
| **Balok ekstra** | Letakkan satu balok lagi saat itu juga. |

### Kelas pahlawan

| Kelas | Keunggulan | Jurus |
|---|---|---|
| **Tukang** | Kombo cukup 4 petak sebaris. | **Benteng**: petak di sekitar pahlawan dan kastel jadi petak kuat. |
| **Pelari** | 7 langkah per giliran, 6 saat menggendong putri. | **Kilat**: +3 langkah dan bisa menyeberangi petak kosong. |
| **Artileri** | Mulai dengan 2 meriam. | **Rentetan**: semua meriam terisi lagi, plus 1 meriam. |
| **Penyihir** | Mulai dengan Teleport dan Bom. | **Meteor**: 5 meteor menghantam petak lawan. |

Semua pemain mulai dengan 1 meriam di inventaris.

### Kontrol

| Tombol / aksi | Fungsi |
|---|---|
| Klik petak | Letakkan balok · berjalan · memilih sasaran |
| Klik meriam, lalu klik petak sebaris/sekolom | Menembak ke arah itu |
| Klik kastel lawan di sebelahmu | Menculik putri |
| Klik pahlawan lawan di sebelahmu | Menghajar (KO) |
| `R` atau klik kanan | Putar balok |
| `1` – `5` | Pakai item (Meriam, Bom, Teleport, Sprint, Balok ekstra) |
| `6` / `F` | Pakai jurus |
| `H` | Minta saran langkah (tidak ada di mode online) |
| `Z` | Urungkan jalan, pasang meriam, teleport, atau sprint (tidak ada di mode online) |
| `Spasi` / `Enter` | Akhiri giliran |
| `Esc` | Batalkan pilihan |
| `Q` / `E` | Putar kamera |
| Roda mouse | Zoom |
| `M` | Suara nyala/mati |

Di layar sentuh (ponsel/tablet):

| Gestur | Fungsi |
|---|---|
| Ketuk petak kosong, lalu tombol **Letakkan** | Taruh bayangan balok, lalu jatuhkan (ketuk petak lain untuk memindahkan bayangan; merah = tidak muat) |
| Ketuk petak, lalu ketuk petak yang sama lagi | Lihat area bom, lalu ledakkan |
| Tombol **Tampak atas** / **Tampak 3D** (atau `V`) | Ganti sudut pandang; tampak atas (tegak lurus) adalah bawaan di layar sentuh |
| Geser satu jari | Memindahkan bayangan balok · saat diperbesar: menggeser arena |
| Geser dua jari | Tampak 3D: putar kamera |
| Ketuk arena saat giliran CPU | Mempercepat CPU |
| Cubit dua jari | Zoom |
| Tombol **Batal** di samping petunjuk | Batalkan pilihan item / meriam |

Di ponsel tegak, tombol aksi memenuhi lebar layar di bawah arena; di ponsel mendatar, info pemain pindah ke kiri dan tombol aksi ke kanan sehingga arena tidak tertutup.

### Keseimbangan

Angka permainan ada di `TUNE` (`engine.js`), disetel dengan ratusan pertandingan CPU lawan CPU 2 pemain: median 15 ronde, semua pertandingan selesai, dan tiap kelas menang 44-58%. Untuk 3-4 pemain ada angka khusus di `TUNE.many`: Pelari 6 langkah (4 saat menggendong putri), Penyihir mulai dengan 2 Teleport dan jurusnya 12 meteor. Jalankan `node --test` setelah mengubahnya.

### Tips

- Bangun jalur menuju kastel lawan sambil mengejar kombo; petak kuat sulit ditembus.
- Pasang meriam sebaris atau sekolom dengan pagar kastel lawan untuk membuka jalan masuk.
- Jaga empat petak di sekeliling kastelmu; tanpa petak kosong di sana, lawan tidak bisa berdiri di samping kastel.
- Kalau putrimu diculik, penculik hanya punya 3 langkah per giliran. Tembak petak tempatnya berdiri.
- Di fase balok kamu bisa sengaja menimpa petak yang kemungkinan diincar lawan agar balok kalian sama-sama hancur.

---

## Main online

Mode online hanya tersedia bila halaman dibuka lewat server (`http://…`), bukan dari berkas langsung.

1. **Host** membuka game → **Game baru → Online** → isi nama dan kelas → pilih jumlah pemain → **Buat ruang**.
2. Host membagikan **kode 4 huruf** atau **tautan** yang tampil di lobi.
3. **Pemain lain** membuka tautan itu, atau membuka game → **Game baru → Online** → isi kode → **Gabung**.
4. Di lobi, host bisa mengisi kursi dengan CPU atau mengeluarkan pemain. Tiap pemain bisa mengganti kelasnya sendiri.
5. Host menekan **Mulai permainan**. Kursi yang masih kosong otomatis diisi CPU.

Selama permainan online:

- **Fase balok benar-benar serentak dan rahasia.** Pilihan lawan tidak dikirim ke perangkatmu sampai semua balok jatuh.
- **Tenggat waktu:** 60 detik untuk memilih balok, 90 detik per giliran aksi. Kalau habis, server memilihkan balok atau mengakhiri giliranmu.
- **Koneksi putus:** setelah 30 detik CPU menggantikan sementara. Muat ulang halaman di tab yang sama untuk kembali memegang kendali.
- **Keluar ruang:** pemain yang keluar di tengah permainan digantikan CPU. Kalau host yang keluar, ruang ditutup untuk semua.
- **Main lagi:** setelah ada pemenang, host bisa memulai pertandingan ulang dengan pemain yang sama.

---

## Deploy

Server adalah satu proses Node yang menyajikan berkas game sekaligus API ruang. Tidak ada basis data dan tidak ada langkah build.

### 1. Jaringan lokal (LAN / satu Wi-Fi)

```bash
node server.js
```

Bagikan alamat "jaringan lokal" yang dicetak server, misalnya `http://192.168.1.20:8765`. Di Windows, izinkan Node di Windows Firewall saat diminta (jaringan Privat) agar perangkat lain bisa menyambung.

### 2. Server Linux (VPS)

Salin folder proyek ke server, lalu jalankan sebagai layanan agar menyala otomatis.

`/etc/systemd/system/dsm-reset-arena.service`:

```ini
[Unit]
Description=DSM Reset Arena
After=network.target

[Service]
WorkingDirectory=/opt/dsm-reset-arena
ExecStart=/usr/bin/node server.js
Environment=PORT=8765
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now dsm-reset-arena
sudo systemctl status dsm-reset-arena
```

### 3. HTTPS lewat reverse proxy

Server ini berbicara HTTP biasa. Untuk dibuka ke internet, taruh di belakang reverse proxy yang mengurus HTTPS. Pembaruan permainan dikirim lewat **Server-Sent Events**, jadi proxy **tidak boleh menahan (buffer) respons** dan batas waktu bacanya harus panjang.

Contoh Nginx:

```nginx
server {
    listen 443 ssl;
    server_name arena.contoh.id;
    # ssl_certificate / ssl_certificate_key sesuai sertifikatmu

    location / {
        proxy_pass http://127.0.0.1:8765;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Connection "";
        proxy_buffering off;        # wajib untuk Server-Sent Events
        proxy_read_timeout 1h;      # koneksi pembaruan dibiarkan terbuka lama
    }
}
```

### 4. Docker

Proyek tidak menyertakan Dockerfile; ini contoh minimal bila dibutuhkan:

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY . .
ENV PORT=8765
EXPOSE 8765
CMD ["node", "server.js"]
```

```bash
docker build -t dsm-reset-arena .
docker run -d --restart unless-stopped -p 8765:8765 dsm-reset-arena
```

### 5. Layanan hosting Node

Layanan apa pun yang bisa menjalankan proses Node yang terus hidup bisa dipakai. Perintah start: `node server.js`. Server membaca port dari variabel lingkungan `PORT`, sesuai kebiasaan layanan semacam itu. Layanan "serverless" yang mematikan proses di antara permintaan **tidak cocok**, karena ruang disimpan di memori dan koneksi pembaruan harus tetap terbuka.

### 6. Hanya mode lokal (hosting statis)

Kalau tidak butuh mode online, cukup unggah `index.html`, `style.css`, `engine.js`, `scene3d.js`, `sfx.js`, `ui.js`, dan folder `assets/` ke hosting statis mana pun. Tab Online akan menampilkan keterangan bahwa server tidak tersedia.

> Catatan: contoh systemd, Nginx, dan Docker di atas adalah konfigurasi acuan dan belum diuji pada proyek ini. Yang sudah diuji adalah `node server.js` langsung di Windows.

---

## Konfigurasi dan batasan server

| Pengaturan | Nilai | Cara mengubah |
|---|---|---|
| Port | `8765` | Variabel lingkungan `PORT` |
| Tenggat memilih balok | 60 detik | `PLAN_MS` di `server.js` |
| Tenggat giliran aksi | 90 detik | `TURN_MS` di `server.js` |
| Tunggu pemain yang terputus | 30 detik | `AWAY_MS` di `server.js` |
| Jeda langkah CPU | 0,65 detik | `AI_MS` di `server.js` |
| Ruang kosong dihapus setelah | 15 menit tanpa koneksi | `IDLE_ROOM_MS` di `server.js` |
| Jumlah ruang maksimum | 500 | di fungsi `api` pada `server.js` |

Batasan yang perlu diketahui sebelum membukanya ke publik:

- **Keadaan disimpan di memori.** Semua ruang hilang saat server dimatikan atau dimulai ulang.
- **Satu proses saja.** Jangan dijalankan sebagai beberapa instans di belakang load balancer; pemain di satu ruang harus tersambung ke proses yang sama.
- **Tanpa akun.** Siapa pun yang tahu kode ruang bisa bergabung selama permainan belum dimulai. Identitas pemain hanya berupa token acak per ruang yang disimpan di tab browser.
- **Tanpa pembatas laju permintaan.** Untuk pemakaian publik, tambahkan pembatasan di reverse proxy.
- **Tanpa HTTPS bawaan.** Gunakan reverse proxy seperti pada bagian Deploy.

### API (untuk referensi)

| Metode & alamat | Fungsi |
|---|---|
| `GET /api/ping` | Cek server dan daftar alamat jaringan lokal |
| `POST /api/rooms` | Buat ruang (`name`, `cls`, `size`) → `code`, `token`, `seat` |
| `POST /api/rooms/KODE/join` | Gabung (`name`, `cls`) → `code`, `token`, `seat` |
| `GET /api/rooms/KODE/events?token=…` | Aliran pembaruan (Server-Sent Events) |
| `POST /api/rooms/KODE/cmd` | Perintah (`token`, `cmd`): `act`, `cls`, `seat`, `start`, `leave` |

---

## Struktur proyek

| Berkas | Isi |
|---|---|
| `index.html` | Halaman game, HUD, dan dialog |
| `style.css` | Tampilan dan tema |
| `engine.js` | Aturan permainan dan CPU. Dipakai browser dan server |
| `scene3d.js` | Arena 3D, model, animasi, efek |
| `sfx.js` | Efek suara sintetis |
| `ui.js` | Input, HUD, dan sesi lokal/online |
| `server.js` | Server multiplayer dan penyaji berkas |
| `mulai-server.bat` | Pintasan Windows: jalankan server dan buka browser |
| `assets/` | Logo dan pustaka 3D (Three.js, lisensi MIT) |

Mengubah aturan cukup di `engine.js`; server dan browser memakai berkas yang sama, jadi keduanya selalu sepakat. Setelah mengubahnya, mulai ulang server.

---

## Pemecahan masalah

| Gejala | Penyebab dan solusi |
|---|---|
| Tab Online menulis "butuh server" | Halaman dibuka dari berkas langsung. Jalankan `node server.js` dan buka `http://localhost:8765`. |
| `EADDRINUSE` saat menjalankan server | Port 8765 sedang dipakai. Tutup server lama, atau jalankan dengan port lain: `PORT=9000 node server.js` (PowerShell: `$env:PORT=9000; node server.js`). |
| Perangkat lain tidak bisa membuka alamatnya | Pastikan satu jaringan, pakai alamat "jaringan lokal" (bukan `localhost`), dan izinkan Node di firewall. |
| "Ruang tidak ditemukan" | Kode salah, ruang sudah ditutup host, atau server sempat dimulai ulang. |
| "Permainan di ruang ini sudah dimulai" | Tidak bisa bergabung di tengah permainan. Minta host membuat ruang baru. |
| Di belakang proxy, permainan terasa macet atau tertunda | Proxy menahan respons. Matikan buffering dan panjangkan batas waktu baca (lihat contoh Nginx). |
| Tidak ada suara | Browser baru mengizinkan suara setelah klik pertama di halaman. Periksa juga tombol **Suara** di kanan atas. |
| Animasi berhenti saat tab tidak aktif | Browser menjeda animasi di tab tersembunyi. Permainan tetap berjalan di server; tampilan menyusul saat tab dibuka lagi. |
| Layar hitam di area arena | Browser atau perangkat tidak mendukung WebGL. Coba browser lain atau aktifkan akselerasi hardware. |

---

© 2026 **DSM** · DSM Reset Arena — game strategi rebut putri: balok, meriam, dan pahlawan · [dsmulyo.co.id](https://dsmulyo.co.id)
