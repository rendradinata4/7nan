"""Kompres audio game 7NAN. Jalankan dari folder utama proyek:

    python kompres_audio.py            kompres public/assets/audio
    python kompres_audio.py --cek      hanya melihat perkiraan hasil, tidak mengubah apa pun

File asli disalin ke folder audio_asli/ (di luar public). Nama file tidak berubah.
Butuh FFmpeg: https://ffmpeg.org/download.html
"""
import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def mb(byte):
    return f"{byte / 1024 / 1024:.2f} MB"


def kompres(sumber, hasil, bitrate):
    if sumber.suffix.lower() == ".mp3":
        opsi = ["-codec:a", "libmp3lame", "-b:a", bitrate, "-ar", "44100"]
    else:  # WAV efek pendek: cukup mono 22 kHz
        opsi = ["-codec:a", "pcm_s16le", "-ar", "22050", "-ac", "1"]
    # -vn dan -map_metadata -1 membuang gambar sampul dan tag yang ikut memberatkan
    perintah = ["ffmpeg", "-y", "-v", "error", "-i", str(sumber), "-vn", "-map_metadata", "-1", *opsi, str(hasil)]
    subprocess.run(perintah, check=True)


def main():
    p = argparse.ArgumentParser(description="Kompres file audio game")
    p.add_argument("folder", nargs="?", default="public/assets/audio")
    p.add_argument("--bitrate", default="96k", help="bitrate MP3 (default 96k)")
    p.add_argument("--cek", action="store_true", help="hanya simulasi")
    a = p.parse_args()

    if not shutil.which("ffmpeg"):
        sys.exit("FFmpeg belum terpasang. Windows: winget install ffmpeg  (lalu buka ulang terminal)")
    folder = Path(a.folder)
    if not folder.is_dir():
        sys.exit(f"Folder tidak ditemukan: {folder.resolve()}")
    cadangan = Path("audio_asli")

    total_lama = total_baru = 0
    with tempfile.TemporaryDirectory() as tmp:
        for file in sorted(folder.iterdir()):
            if file.suffix.lower() not in (".mp3", ".wav"):
                continue
            lama = file.stat().st_size
            hasil = Path(tmp) / file.name
            try:
                kompres(file, hasil, a.bitrate)
            except subprocess.CalledProcessError:
                print(f"GAGAL    {file.name} (dibiarkan apa adanya)")
                continue
            baru = hasil.stat().st_size
            total_lama += lama
            # Hemat di bawah 10% tidak sebanding dengan turunnya kualitas
            if baru > lama * 0.9:
                total_baru += lama
                print(f"LEWATI   {file.name}: sudah kecil ({mb(lama)})")
                continue
            total_baru += baru
            print(f"KOMPRES  {file.name}: {mb(lama)} -> {mb(baru)}")
            if not a.cek:
                cadangan.mkdir(exist_ok=True)
                asli = cadangan / file.name
                if not asli.exists():  # jangan timpa cadangan pertama
                    shutil.copy2(file, asli)
                shutil.copyfile(hasil, file)

    if not total_lama:
        sys.exit("Tidak ada file MP3 atau WAV di folder itu.")
    print(f"\nTotal: {mb(total_lama)} -> {mb(total_baru)} (hemat {100 - total_baru * 100 / total_lama:.0f}%)")
    print("Mode cek: tidak ada file yang diubah." if a.cek else f"File asli ada di {cadangan.resolve()}")


if __name__ == "__main__":
    main()