# 7NAN — Sevens: Deal with the Devil

Game kartu **Sevens (7nan)** multiplayer berbasis web dengan sistem **Create Room & Join Room menggunakan Kode 5 Karakter**.

Terinspirasi dari estetika:
- **Persona 5** (tombol miring/skewed, kontras merah–hitam–krem, star burst & cut-in panel)
- **Deal with the Devil Casino** (meja crimson gelap, serif dramatis, halftone texture)
- **Manga Action & Artistic Cards** (efek cut-in speedlines, kartu ivory dengan aura warna per suit)

## Fitur Utama
- **Room Code Multiplayer (2–6 pemain)** — buat room, bagikan kode 5 huruf atau link undangan (`?room=KODE`).
- **Auto Reconnect** — refresh browser tidak akan mengeluarkanmu dari room/game.
- **AI Bot** — host bisa menambahkan Bot di lobby untuk bermain sendiri atau mengisi kursi kosong.
- **2 Mode Permainan**:
  - **Classic**: pass bebas saat tidak ada kartu yang bisa dimainkan.
  - **Devil's Deal**: maksimal **3× PASS** — pass ke-4 langsung **GUGUR** dan seluruh kartumu terbuka ke meja! Tersedia juga opsi *Pass Strategis*.
- **Kartu Awal Configurable**: `7♠`, `7♦`, `7♥`, atau `7♣`.
- **Manga Cut-In FX & Web Audio SFX** (tanpa asset audio eksternal).
- **Quick Taunts/Emotes**: `NICE!`, `CEPAT!`, `DEVIL!`, `PANIK?`, `GG!`.

## Cara Menjalankan

```bash
cd C:\Importante\Task\College\Code\7nan-gemini
npm install
npm start
```

Lalu buka di browser:
- **Lokal**: `http://localhost:3000`
- **Satu WiFi / LAN**: buka alamat `LAN` yang tampil di terminal saat server menyala (misal `http://192.168.1.x:3000`).

> Untuk bermain dengan teman di luar jaringan WiFi yang sama, jalankan server lalu expose port `3000` menggunakan Cloudflare Tunnel / ngrok atau deploy ke layanan Node.js seperti Render / Railway.

## Kontrol Cepat
- Klik kartu yang menyala (terangkat) untuk memainkannya.
- Tekan tombol **PASS** atau shortcut keyboard **`P`** jika tidak ada kartu yang cocok.
