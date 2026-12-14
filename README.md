# Kalkulator skema kerja sama aset PLN (berbasis lokasi)

Versi web dari workbook **Kalkulator Pembanding Skema Kerja Sama PLN**. Kalkulator ini membandingkan tiga skema pendayagunaan aset properti PLN, yaitu **Sewa**, **Pinjam Pakai**, dan **Kemitraan (bagi hasil)**. Acuannya Perlak PLN 0004.SPo/DIR/2025 dan 0031.SPo/DIR/2025. Bedanya dengan Excel, asumsi pasar dan biaya di sini menyesuaikan **lokasi aset**.

> Alat bantu kajian. Hasilnya bukan pengganti penilaian KJPP, kajian HBU, atau keputusan pejabat berwenang.

## Cara membuka

- **Paling mudah:** buka alamat GitHub Pages repositori ini (Settings → Pages → Deploy from branch → `main` / root). Fitur peta dan analisis lokasi hanya jalan dari alamat web seperti ini.
- **Tanpa internet/GitHub:** unduh repositori (Code → Download ZIP), ekstrak, lalu klik dua kali `index.html`. Semua perhitungan tetap jalan. Pencarian lokasi otomatis membutuhkan koneksi internet.

Isian tersimpan otomatis di browser masing-masing pengguna. Tombol **Isi contoh** memuat data contoh dari workbook (Jl. Sulawesi 17, Surabaya).

## Cara pakai singkat

1. **Lokasi aset:** ketik alamat atau koordinat (mis. `-7.2769, 112.7460`), atau klik titik di peta. Provinsi dan kab/kota terisi sendiri. Kalkulator lalu menghitung pesaing dan pembangkit keramaian di sekitar titik, dan mengusulkan **indeks lokasi**. Tekan *Pakai indeks* untuk memakainya.
2. **Data aset:** luas, kondisi, nilai SAP/NJOP, dan nilai sewa pasar bila ada.
3. **Rencana usaha & calon mitra:** jenis usaha, durasi, kategori mitra, dan pengalaman mitra.
4. Hasil muncul langsung di kanan: rekomendasi, tabel perbandingan, matriks risiko, model usaha mitra, catatan regulasi, dan arus kas PLN.

## Data yang otomatis mengikuti lokasi

| Data | Sumber | Biaya |
|---|---|---|
| Titik lokasi, provinsi, kab/kota | OpenStreetMap Nominatim | Gratis, tanpa kunci API |
| Jumlah pesaing sejenis dalam radius 500 m / 1 km | OpenStreetMap Overpass | Gratis, tanpa kunci API |
| Pembangkit keramaian (kantor, sekolah/kampus, RS/klinik, mal/pasar, halte/stasiun, hotel, hunian, kelas jalan) | OpenStreetMap Overpass | Gratis, tanpa kunci API |
| Upah minimum daerah | Tabel UMK 2026 dari workbook; UMK 2027 untuk daerah yang sudah ditetapkan | Tertanam di aplikasi |
| Indeks tarif & indeks biaya konstruksi | Turunan upah minimum daerah × faktor logistik provinsi | Tertanam di aplikasi |

**Tetap diisi manual:** nilai SAP/NJOP, nilai tanah ZNT ([peta BHUMI ATR/BPN](https://bhumi.atrbpn.go.id), tanpa API), nilai sewa pasar/appraisal, dan IKK BPS (opsional, terbit tahunan dalam PDF).

**Opsi lanjutan yang butuh izin/biaya (belum dipakai):** Google Places API untuk data pesaing yang lebih lengkap (butuh akun billing Google), dan BPS WebAPI untuk kepadatan penduduk (gratis, perlu mendaftar untuk mendapat key).

## Perubahan dari versi Excel

1. **Sewa/Pinjam Pakai tidak otomatis "Layak".** Kompensasi tahun ke-1 dibandingkan dengan kemampuan bayar model usaha mitra. Kemampuan bayar adalah pembayaran tertinggi yang masih membuat NPV usaha mitra ≥ 0 pada WACC + 2%. Pada data contoh, mitra cafe hanya mampu ±Rp299 jt/th, sedangkan Formula I menghasilkan Rp711 jt.
2. **Skor finansial memakai nilai setara per tahun.** NPV arus kas PLN dianualisasi, sehingga skema 3 tahun dan 5 tahun sebanding. Excel membandingkan total nominal tanpa diskonto.
3. **Bagi hasil Kemitraan berupa persen omzet**, bukan nominal tetap. Kalkulator mencari persen tertinggi yang masih layak bagi mitra. Bisa ditambah jaminan minimum.
4. **Risiko Kemitraan dihitung** dari porsi penerimaan yang bergantung omzet. Excel menguncinya di 100% (Kemitraan!Y35).
5. **Porsi non-tunai Pinjam Pakai dipakai** dalam nilai penerimaan dan kebutuhan pengawasan. Di Excel sel ini tidak dipakai (G19).
6. **Satu aturan kategori mitra "metode cepat"**. Di Excel, Sewa merujuk Referensi!D43 dan Pinjam Pakai merujuk D41. Default di sini adalah *Instansi/Lembaga Pemerintah* dan bisa diganti. **Perlu dikonfirmasi ke Perlak 0031 Pasal 7 ayat 4.**
7. **Skor Pinjam Pakai tidak lagi ditimpa** menjadi skor Sewa + 0,1. Prioritas Pinjam Pakai hanya ditampilkan sebagai catatan regulasi.
8. **Model usaha mitra memakai PPh Badan 22%** (dengan kompensasi rugi) dan **nilai sisa** peralatan di akhir kontrak.
9. **Lokasi mempengaruhi jumlah pengunjung** lewat indeks lokasi.

Tanpa pajak dan nilai sisa, mesin hitung menghasilkan angka yang sama dengan Excel. Contohnya, sharing optimal Kemitraan Rp340.330.614 dan tarif Sewa Rp711.480.479.

## Asumsi yang perlu diperhatikan

- Profil usaha (kapasitas per m², belanja per tamu, okupansi, HPP, rasio staf, biaya per m²) berasal dari tabel Referensi workbook yang dikalibrasi untuk Kota Surabaya 2026.
- Acuan indeks lokasi adalah **kalibrasi awal**. Sebaiknya diuji pada beberapa aset yang kinerja usahanya sudah diketahui, lalu angka `D_REF` dan `C_REF` di `js/app.js` disesuaikan.
- Kelengkapan data OpenStreetMap berbeda-beda. Data di kota besar umumnya baik, tetapi di kabupaten sering kurang.
- Model khusus SPKLU dari workbook belum dipindahkan. SPKLU saat ini memakai profil umum.

## Struktur file

```
index.html      halaman utama
css/style.css   tampilan
js/data.js      tabel referensi dari sheet Referensi (UMK, profil usaha, WACC, staf, payback, logistik)
js/model.js     mesin hitung (Formula I/II, model usaha mitra, kelayakan, skor)
js/app.js       formulir, peta, analisis lokasi, tampilan hasil
```

Memperbarui UMK: ubah kolom ketiga di `REF.wil` (`js/data.js`) atau tambahkan ke `window.UMK2027`.
