/* Mesin hitung kalkulator pembanding skema kerja sama aset PLN.
   Diturunkan dari workbook "Kalkulator Pembanding Skema Kerja Sama PLN" dengan perbaikan logika
   (lihat README bagian "Perubahan dari versi Excel"). Fungsi murni: input -> hasil. */
(function (root) {
  'use strict';

  var P = {
    FVT: 0.0333, FVB: 0.0664, ESK: 0.05,            // Perlak 0004 Formula I & II
    MAX_SEWA: 5, MAX_PP: 3, MAX_KEM: 30,
    AMBANG_PENILAI: 10e9,                            // nilai buku > Rp10 M wajib penilai independen
    PL_PENDAPATAN: 30e9, PL_ASET: 100e9, PL_DURASI: 15, // Perlak 0031 3.6.2.2 g.2
    FP: { 'Bisnis': 1, 'Non Bisnis': 0.8, 'Kegiatan Sosial': 0.5 },
    UMK_ACUAN: 5288796,                              // Kota Surabaya 2026, basis kalibrasi profil usaha
    EL_TARIF: 0.5, TARIF_MIN: 0.7, TARIF_MAX: 1.4,
    EL_KONS: 0.3, KONS_MIN: 0.85, KONS_MAX: 1.6,
    FAKTOR_KAB: 0.85, KDB: 0.6,
    BPJS: 0.1024, THR: 1 / 12,
    MARGIN: 0.02,                                    // IRR target mitra = WACC + margin
    MASA_UNTUNG: 2
  };

  var KATEGORI = [
    'Sub Holding/Anak Perusahaan PLN', 'Afiliasi PLN', 'BUMN lain (termasuk Anak/Afiliasi BUMN, LPI)',
    'Perusahaan milik DP-PLN/YPK-PLN', 'Instansi/Lembaga Pemerintah', 'Swasta (pihak lain)', 'Perorangan'
  ];
  var KATEGORI_PL = KATEGORI.slice(0, 4);
  // Satu acuan untuk "metode cepat" (Perlak 0031 Pasal 7 ayat 4). Di Excel, Sewa merujuk
  // "Perorangan" sementara Pinjam Pakai merujuk "Instansi/Lembaga Pemerintah". PERLU DIKONFIRMASI.
  var KATEGORI_CEPAT_DEFAULT = 'Instansi/Lembaga Pemerintah';
  var KATEGORI_PRIORITAS_PP = ['Sub Holding/Anak Perusahaan PLN', 'BUMN lain (termasuk Anak/Afiliasi BUMN, LPI)', 'Instansi/Lembaga Pemerintah'];

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function round(x, d) { var m = Math.pow(10, -d); return Math.round(x / m) * m; }
  function num(x, def) { var n = Number(x); return isFinite(n) && x !== '' && x !== null && x !== undefined ? n : def; }

  function npv(r, cf) { var s = 0; for (var t = 0; t < cf.length; t++) s += cf[t] / Math.pow(1 + r, t); return s; }
  function irr(cf) {
    var lo = -0.99, hi = 5, flo = npv(lo, cf), fhi = npv(hi, cf);
    if (!(flo * fhi < 0)) return null;
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2, f = npv(mid, cf);
      if (Math.abs(f) < 1) return mid;
      if (f * flo > 0) { lo = mid; flo = f; } else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function payback(cf) {
    var cum = cf[0];
    for (var t = 1; t < cf.length; t++) {
      var prev = cum; cum += cf[t];
      if (prev < 0 && cum >= 0) return t - 1 + (-prev) / cf[t];
    }
    return cum >= 0 ? 0 : null;
  }
  function anuitas(n, r, T) { if (T <= 0) return 0; if (r === 0) return n / T; return n * r / (1 - Math.pow(1 + r, -T)); }
  function level(x, tinggi, sedang) { return x >= tinggi ? 'Tinggi' : x >= sedang ? 'Sedang' : 'Rendah'; }
  var NILAI_LEVEL = { Rendah: 100, Sedang: 50, Tinggi: 0 };

  /* ---------- wilayah ---------- */
  function cariWilayah(REF, prov, kab) {
    for (var i = 0; i < REF.wil.length; i++) if (REF.wil[i][0] === prov && REF.wil[i][1] === kab) return REF.wil[i];
    return null;
  }
  function upahDaerah(REF, I) {
    var w = cariWilayah(REF, I.prov, I.kab);
    var ump = REF.ump[I.prov] || 0;
    var umk26 = w && w[2] ? w[2] : ump;
    var sumber = w && w[2] ? 'UMK 2026 (tabel workbook)' : (ump ? 'UMP ' + I.prov + ' 2026 (UMK daerah belum ada di tabel)' : 'tidak ditemukan');
    var umk27 = root.UMK2027 && root.UMK2027[I.kab] ? root.UMK2027[I.kab] : 0;
    if (num(I.umk, 0) > 0) { umk26 = num(I.umk, 0); umk27 = 0; sumber = 'isian manual'; }
    return { umk26: umk26, umk27: umk27, sumber: sumber };
  }

  /* ---------- profil usaha (gabungan tabel 7, 8, 10, 11) ---------- */
  function profil(REF, I) {
    var base = REF.usaha[I.usaha] || REF.usaha['Lainnya'];
    var p = Object.assign({}, base), staf, utilTetap = null, mkt = 0, subPakai = '-';
    var u = I.usaha;
    if (u === 'Restoran/Cafe') {
      var rk = REF.resto[I.sub] ? I.sub : 'Cafe / coffee shop (specialty)';
      var r = REF.resto[rk]; subPakai = rk;
      Object.assign(p, r);
      staf = [['Store manager', 1.5, 0, 1, 1], ['Kasir', 1, r.qKasir, 0, 1], ['Waiter / pramusaji', 1, r.qWaiter, 0, 1]];
      if (r.qCook > 0) staf.push(['Cook / juru masak', 1.2, r.qCook, 0, 1]);
      if (r.qBarista > 0) staf.push(['Barista / bartender', 1.1, r.qBarista, 0, 1]);
    } else if (u === 'Sarana Olahraga') {
      var sk = REF.olahraga[I.sub] ? I.sub : 'Gym / fitness center';
      var s = REF.olahraga[sk]; subPakai = sk;
      Object.assign(p, s);
      staf = [['Manajer venue', 1.4, 0, 1, 1], [s.staffNames[0], 1, s.qAdm, 0, 1], [s.staffNames[1], 1.1, s.qOps, 0, 1]];
      if (s.qTek > 0) staf.push([s.staffNames[2], 1.1, s.qTek, 0, 1]);
      staf.push(['Security', 1, 0, 1, 1]);
      utilTetap = { perUnit: s.listrik + s.rawat, tetap: s.tetap };
      mkt = s.mkt || 0;
    } else {
      staf = (REF.staf[u] || REF.staf['Lainnya']).filter(function (x) { return x[0] !== '-'; });
    }
    var key = u + (subPakai !== '-' ? '|' + subPakai : '');
    var pb = REF.payback[key] || REF.payback[u] || [3.5, 4, 4.5, 5, 6];
    return { p: p, staf: staf, utilTetap: utilTetap, mkt: mkt, sub: subPakai, paybackTabel: pb };
  }

  /* ---------- model usaha calon mitra ---------- */
  function usahaMitra(REF, I, T) {
    var pr = profil(REF, I), p = pr.p;
    var w = upahDaerah(REF, I);
    var k = num(I.kenaikan, P.ESK);
    var tanahKosong = I.kondisi === 'Tanah Kosong (tanpa bangunan)';
    var bangunBaru = tanahKosong && p.basis === 'Bangunan';
    var luas = bangunBaru ? Math.round(num(I.LT, 0) * P.KDB) : (p.basis === 'Tanah' ? num(I.LT, 0) : num(I.LB, 0));
    var cap = Math.floor(luas * p.eff / p.m2u);
    var isKab = /^Kab\./.test(I.kab || '');
    var idxTarif = w.umk26 ? clamp(Math.pow(w.umk26 / P.UMK_ACUAN, P.EL_TARIF), P.TARIF_MIN, P.TARIF_MAX) : 1;
    var idxLokasi = num(I.indeksLokasi, 1);
    var idxVolume = (isKab ? P.FAKTOR_KAB : 1) * idxLokasi;
    var volume = Math.round(Math.round(cap * p.vol) * idxVolume);
    var tarif = round(p.tarif * idxTarif, -2);
    // tenaga kerja
    var rinci = pr.staf.map(function (s) {
      var n = cap === 0 ? 0 : (s[2] > 0 ? Math.ceil(cap / s[2]) : s[3]) * s[4];
      return { jabatan: s[0], orang: n, gaji: round(w.umk26 * s[1], -3), pengali: s[1] };
    }).filter(function (x) { return x.orang > 0; });
    var orang = rinci.reduce(function (a, x) { return a + x.orang; }, 0);
    var rata = orang ? rinci.reduce(function (a, x) { return a + x.orang * x.gaji; }, 0) / orang : 0;
    var tahunMulai = num(I.mulai, 2027);
    var faktorUpah;
    if (w.umk27) faktorUpah = (w.umk27 / w.umk26) * Math.pow(1 + k, Math.max(0, tahunMulai - 2027));
    else faktorUpah = Math.pow(1 + k, Math.max(1, tahunMulai - 2026));
    var biayaOrang = rata * faktorUpah * (1 + P.BPJS + P.THR);
    // biaya utilitas & lain
    var util = pr.utilTetap ? pr.utilTetap.perUnit * cap + pr.utilTetap.tetap : round(luas * p.util, -5);
    var hpp = p.hpp + pr.mkt;
    // investasi
    var luasEfektif = p.eff > 0 ? Math.min(luas, cap * p.m2u / p.eff) : luas;
    var idxKons;
    if (num(I.indeksKonstruksi, 0) > 0) idxKons = num(I.indeksKonstruksi, 1);
    else idxKons = (w.umk26 ? clamp(Math.pow(w.umk26 / P.UMK_ACUAN, P.EL_KONS), P.KONS_MIN, P.KONS_MAX) : 1) * (REF.logi[I.prov] || 1);
    var invEst = round(luasEfektif * ((p.inv || 0) + (bangunBaru ? (p.build || 0) : 0)) * idxKons, -6);
    var inv = num(I.investasi, 0) > 0 ? num(I.investasi, 0) : invEst;
    // proyeksi tahun 1..T sebelum pembayaran ke PLN, pajak, dan nilai sisa
    var th = [];
    for (var t = 1; t <= T; t++) {
      var occ = t === 1 ? p.o1 : t === 2 ? p.o2 : p.o3;
      var g = Math.pow(1 + k, t - 1);
      var rev = volume * p.per * tarif * occ * g;
      th.push({ t: t, occ: occ, rev: rev, hpp: rev * hpp, gaji: orang * biayaOrang * 12 * g, util: util * 12 * g });
    }
    var tierIdx = inv < 2e9 ? 0 : inv < 3e9 ? 1 : inv < 5e9 ? 2 : inv < 10e9 ? 3 : 4;
    var pbStd = pr.paybackTabel[tierIdx];
    return {
      profil: pr, upah: w, luas: luas, bangunBaru: bangunBaru, cap: cap, volume: volume, tarif: tarif,
      idxTarif: idxTarif, idxVolume: idxVolume, idxLokasi: idxLokasi, isKab: isKab,
      staf: rinci, orang: orang, biayaOrang: biayaOrang, util: util, hppPct: hpp,
      investasi: inv, investasiEstimasi: invEst, idxKons: idxKons, luasEfektif: luasEfektif,
      th: th, paybackStd: pbStd, durasiMinWajar: Math.ceil(pbStd + P.MASA_UNTUNG)
    };
  }

  /* arus kas mitra untuk aliran pembayaran ke PLN tertentu */
  function arusMitra(U, T, bayar, opt) {
    var pajak = opt.pajak, sisa = opt.nilaiSisa, inv = U.investasi;
    var dep = inv * (1 - sisa) / T, rugi = 0, cf = [-inv], rows = [];
    for (var t = 1; t <= T; t++) {
      var y = U.th[t - 1], b = bayar(t, y);
      var ebitda = y.rev - y.hpp - y.gaji - y.util - b;
      var ebt = ebitda - dep, kenaPajak = 0;
      if (ebt < 0) rugi += -ebt; else { var pakai = Math.min(rugi, ebt); rugi -= pakai; kenaPajak = ebt - pakai; }
      var tax = kenaPajak * pajak;
      var ns = t === T ? inv * sisa : 0;
      var c = ebitda - tax + ns;
      cf.push(c);
      rows.push({ t: t, rev: y.rev, hpp: y.hpp, gaji: y.gaji, util: y.util, bayar: b, pajak: tax, sisa: ns, cf: c });
    }
    return { cf: cf, rows: rows };
  }

  /* cari nilai x terbesar sehingga NPV mitra (pada r) >= 0; npvOf menurun terhadap x */
  function cariMaks(npvOf, hi) {
    if (npvOf(0) < 0) return 0;
    var lo = 0;
    while (npvOf(hi) >= 0 && hi < 1e15) { lo = hi; hi *= 2; }
    for (var i = 0; i < 80; i++) { var m = (lo + hi) / 2; if (npvOf(m) >= 0) lo = m; else hi = m; }
    return lo;
  }

  /* ---------- nilai dasar & Formula I/II ---------- */
  function nilaiDasar(I) {
    var LT = num(I.LT, 0), LB = num(I.LB, 0);
    var ntS = LT ? num(I.sapT, 0) / LT : 0, ntN = LT ? num(I.njopT, 0) / LT : 0;
    var nbS = LB ? num(I.sapB, 0) / LB : 0, nbN = LB ? num(I.njopB, 0) / LB : 0;
    var NT, NB;
    if (I.basis === 'NJOP') { NT = ntN; NB = nbN; }
    else if (I.basis === 'Tertinggi') { NT = Math.max(ntS, ntN); NB = Math.max(nbS, nbN); }
    else { NT = ntS; NB = nbS; }
    return { NT: NT, NB: NB, nilaiBuku: num(I.sapT, 0) + num(I.sapB, 0), nilaiAset: NT * LT + NB * LB };
  }
  function kompensasiTh1(I, D, penawaran) {
    var fp = P.FP[I.kegiatan] || 1;
    var formula = (P.FVT * D.NT * num(I.LT, 0) + P.FVB * D.NB * num(I.LB, 0)) * fp;
    var pasar = num(I.pasar, 0), tawar = num(penawaran, 0), pakai, dasar;
    if (I.basis === 'Nilai Pasar/Appraisal' && pasar > 0) { pakai = Math.max(pasar, tawar); dasar = 'nilai pasar/appraisal'; }
    else if (I.basis === 'Tertinggi') { pakai = Math.max(formula, pasar, tawar); dasar = 'tertinggi (Formula vs pasar)'; }
    else { pakai = Math.max(formula, tawar); dasar = 'Formula Perlak, basis ' + (I.basis || 'SAP'); }
    if (tawar > 0 && tawar >= pakai) dasar = 'penawaran mitra';
    return { formula: formula, pasar: pasar, tawar: tawar, pakai: pakai, dasar: dasar, fp: fp };
  }

  function metodeMitra(kategori, nKriteria, kategoriCepat) {
    if (!kategori) return 'Isi kategori calon mitra';
    if (KATEGORI_PL.indexOf(kategori) >= 0) return 'Penunjukan Langsung dimungkinkan (Perlak 0031 butir 3.6.2.2)';
    if (kategori === kategoriCepat) return 'Penunjukan Langsung metode cepat (Perlak 0031 Pasal 7 ayat 4) — kategori perlu dikonfirmasi';
    if (nKriteria >= 3) return 'Penunjukan Langsung dimungkinkan: memenuhi ' + nKriteria + ' dari 4 kriteria pihak lain (butir 3.6.2.2 g.2)';
    return 'Kerja Sama Langsung, min. 2 calon mitra (kriteria PL pihak lain hanya terpenuhi ' + nKriteria + ' dari 4)';
  }

  /* ---------- hitung semua ---------- */
  function hitung(REF, I) {
    var D = nilaiDasar(I);
    var wacc = num(I.wacc, REF.wacc[I.usaha] || REF.wacc['Lainnya']);
    var dPLN = num(I.diskontoPLN, wacc);
    var k = P.ESK;
    var durasi = Math.max(1, Math.round(num(I.durasi, 5)));
    var pajak = num(I.pajak, 0.22);
    var target = wacc + P.MARGIN;
    var bobot = num(I.bobot, 0.6);
    var kategoriCepat = I.kategoriCepat || KATEGORI_CEPAT_DEFAULT;
    var prep = num(I.biayaPersiapan, 25e6);
    var pengalaman = { S: num(I.pengS, 0), P: num(I.pengP, 0), K: num(I.pengK, 0) };
    var hasil = { dasar: D, wacc: wacc, dPLN: dPLN, target: target, skema: {} };

    function nilaiSisaPct(T) { return num(I.nilaiSisa, NaN) >= 0 ? num(I.nilaiSisa, 0) : Math.max(0, 1 - T / 10) * 0.4; }
    function regCek(nilaiPasarAda) {
      var c = [];
      if (D.nilaiBuku > P.AMBANG_PENILAI && !nilaiPasarAda) c.push('Nilai buku > Rp10 M: tarif wajib dari penilai independen yang ditunjuk PLN (Formula I/II huruf B)');
      return c;
    }
    function nKriteria(total, T) {
      return (total < P.PL_PENDAPATAN ? 1 : 0) + (D.nilaiAset < P.PL_ASET ? 1 : 0) + (I.bangunBaru !== 'Ya' ? 1 : 0) + (T < P.PL_DURASI ? 1 : 0);
    }

    /* --- Sewa & Pinjam Pakai (kompensasi tetap) --- */
    function skemaTetap(kode, nama, Tmax, penawaran, supervisi, nonTunai, nilaiNonTunai, dipertimbangkan) {
      var T = Math.min(durasi, Tmax);
      var K = kompensasiTh1(I, D, penawaran);
      var U = usahaMitra(REF, I, T);
      var opt = { pajak: pajak, nilaiSisa: nilaiSisaPct(T) };
      var npvMitra = function (A) { return npv(target, arusMitra(U, T, function (t) { return A * Math.pow(1 + k, t - 1); }, opt).cf); };
      var mampu = cariMaks(npvMitra, Math.max(1e8, U.th[0].rev));
      var AM = arusMitra(U, T, function (t) { return K.pakai * Math.pow(1 + k, t - 1); }, opt);
      var cfPLN = [-prep], terima = [], total = 0, tunai = 0;
      for (var t = 1; t <= T; t++) {
        var c = K.pakai * Math.pow(1 + k, t - 1);
        var diakui = c * (1 - nonTunai) + c * nonTunai * nilaiNonTunai;
        terima.push(c); total += c; tunai += c * (1 - nonTunai);
        cfPLN.push(diakui - supervisi);
      }
      var npvPLN = npv(dPLN, cfPLN);
      var catatan = regCek(K.pasar > 0 && (I.basis === 'Nilai Pasar/Appraisal' || I.basis === 'Tertinggi'));
      var status, alasan;
      if (!dipertimbangkan) { status = 'Tidak dipertimbangkan'; alasan = 'Dikecualikan oleh pengguna.'; }
      else if (K.pakai <= 0) { status = 'Tidak layak'; alasan = 'Kompensasi tahun ke-1 nol.'; }
      else if (K.tawar > 0 && K.tawar >= K.pakai) { status = 'Layak'; alasan = 'Ada penawaran mitra setinggi kompensasi yang dipakai.'; }
      else if (K.pakai <= mampu) { status = 'Layak'; alasan = 'Kompensasi masih dalam kemampuan bayar model usaha mitra.'; }
      else { status = 'Tidak layak'; alasan = 'Kompensasi tahun ke-1 melebihi kemampuan bayar model usaha mitra (selisih Rp ' + Math.round((K.pakai - mampu) / 1e6).toLocaleString('id-ID') + ' jt). Butuh bukti penawaran mitra atau usaha lain.'; }
      var rasioBayar = mampu > 0 ? K.pakai / mampu : Infinity;
      var risiko = {
        ketidakpastian: 'Rendah',
        kemampuanBayar: rasioBayar <= 0.8 ? 'Rendah' : rasioBayar <= 1 ? 'Sedang' : 'Tinggi',
        pengawasan: nonTunai >= 0.5 ? 'Sedang' : 'Rendah',
        rekamJejak: pengalaman[kode] >= 5 ? 'Rendah' : pengalaman[kode] >= 2 ? 'Sedang' : 'Tinggi'
      };
      var nK = nKriteria(total, T);
      return {
        kode: kode, nama: nama, T: T, K: K, kompTh1: K.pakai, terima: terima, total: total, tunai: tunai,
        cfPLN: cfPLN, npvPLN: npvPLN, eaa: anuitas(npvPLN, dPLN, T), mampuBayar: mampu, rasioBayar: rasioBayar,
        usaha: U, mitra: { cf: AM.cf, rows: AM.rows, npv: npv(wacc, AM.cf), irr: irr(AM.cf), payback: payback(AM.cf) },
        porsiVariabel: 0, nonTunai: nonTunai, status: status, alasan: alasan, risiko: risiko, catatan: catatan,
        metode: metodeMitra(I.kategori, nK, kategoriCepat), nKriteria: nK, dipertimbangkan: dipertimbangkan
      };
    }

    var S = skemaTetap('S', 'Sewa', P.MAX_SEWA, I.tawarS, num(I.supS, 10e6), 0, 1, I.ikutS !== 'Tidak');
    var PP = skemaTetap('P', 'Pinjam Pakai', P.MAX_PP, I.tawarP, num(I.supP, 10e6), clamp(num(I.nonTunai, 0.5), 0, 1), clamp(num(I.nilaiNonTunai, 0.8), 0, 1), I.ikutP !== 'Tidak');
    if (KATEGORI_PRIORITAS_PP.indexOf(I.kategori) >= 0) PP.catatan.push('Mitra termasuk kategori yang diprioritaskan untuk Pinjam Pakai (catatan regulasi, tidak menambah skor)');

    /* --- Kemitraan (bagi hasil % omzet) --- */
    var Tk = Math.min(durasi, P.MAX_KEM);
    var Uk = usahaMitra(REF, I, Tk);
    var pfK = Uk.profil.p;
    var dibuka = I.kegiatan === 'Bisnis' && pfK.kem === 'Ya';
    var ikutK = dibuka && I.ikutK !== 'Tidak';
    var minG = num(I.minGaransi, 0);
    var optK = { pajak: pajak, nilaiSisa: nilaiSisaPct(Tk) };
    var bayarK = function (s) { return function (t, y) { return Math.max(s * y.rev, minG * Math.pow(1 + k, t - 1)); }; };
    var npvK = function (s) { return npv(target, arusMitra(Uk, Tk, bayarK(s), optK).cf); };
    var sMaks = npvK(0) < 0 ? 0 : (function () { var lo = 0, hi = 1; if (npvK(hi) >= 0) return 1; for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (npvK(m) >= 0) lo = m; else hi = m; } return lo; })();
    var sPakai = num(I.sharePct, 0) > 0 ? num(I.sharePct, 0) : Math.floor(sMaks * 200) / 200;
    var AMk = arusMitra(Uk, Tk, bayarK(sPakai), optK);
    var cfK = [-prep], terimaK = [], totalK = 0, pvVar = 0, pvTot = 0, supK = num(I.supK, 15e6);
    for (var t = 1; t <= Tk; t++) {
      var b = AMk.rows[t - 1].bayar, g = Math.min(b, minG * Math.pow(1 + k, t - 1));
      terimaK.push(b); totalK += b;
      pvVar += (b - g) / Math.pow(1 + dPLN, t); pvTot += b / Math.pow(1 + dPLN, t);
      cfK.push(b - supK);
    }
    var vK = pvTot > 0 ? pvVar / pvTot : 0;
    var npvPLNk = npv(dPLN, cfK);
    var mitraK = { cf: AMk.cf, rows: AMk.rows, npv: npv(wacc, AMk.cf), irr: irr(AMk.cf), payback: payback(AMk.cf) };
    var statusK, alasanK;
    if (!dibuka) { statusK = 'Tidak dipertimbangkan'; alasanK = I.kegiatan !== 'Bisnis' ? 'Kemitraan hanya untuk kegiatan Bisnis.' : 'Jenis usaha ini tidak dibuka untuk Kemitraan (tabel profil usaha).'; }
    else if (!ikutK) { statusK = 'Tidak dipertimbangkan'; alasanK = 'Dikecualikan oleh pengguna.'; }
    else if (sMaks <= 0) { statusK = 'Tidak layak'; alasanK = 'Tanpa bagi hasil pun usaha mitra belum mencapai IRR = WACC + ' + (P.MARGIN * 100) + '%.'; }
    else if (sPakai > sMaks + 1e-9 || mitraK.npv < 0) { statusK = 'Tidak layak'; alasanK = 'Porsi bagi hasil yang diisi melebihi kemampuan usaha mitra (maks. ' + (sMaks * 100).toFixed(1).replace('.', ',') + '% omzet).'; }
    else { statusK = 'Layak'; alasanK = 'Usaha mitra tetap layak (NPV ≥ 0, IRR ≥ WACC) pada bagi hasil ' + (sPakai * 100).toFixed(1).replace('.', ',') + '% omzet.'; }
    var rasioK = sMaks > 0 ? sPakai / sMaks : Infinity;
    var catK = regCek(false).slice(0, 0);
    if (I.hbu !== 'Ya') catK.push('Kajian HBU belum tersedia (wajib untuk Kemitraan, butir 6.1.3.2)');
    if (terimaK[0] < S.kompTh1) catK.push('Bagi hasil tahun ke-1 di bawah tarif Sewa Formula I: perlu justifikasi manfaat optimal bagi PLN (butir 5.4.3)');
    if (I.bangunBaru === 'Ya') catK.push('Ada bangunan baru (BGS/BSG): nilai aset yang diserahkan ke PLN di akhir perlu dihitung');
    if (Tk < Uk.durasiMinWajar) catK.push('Durasi ' + Tk + ' th di bawah durasi minimum wajar ' + Uk.durasiMinWajar + ' th (payback standar ' + String(Uk.paybackStd).replace('.', ',') + ' th + 2 th masa untung)');
    var nKk = nKriteria(totalK, Tk);
    var K = {
      kode: 'K', nama: 'Kemitraan', T: Tk, kompTh1: terimaK[0] || 0, terima: terimaK, total: totalK, cfPLN: cfK,
      npvPLN: npvPLNk, eaa: anuitas(npvPLNk, dPLN, Tk), sMaks: sMaks, sPakai: sPakai, minGaransi: minG,
      usaha: Uk, mitra: mitraK, porsiVariabel: vK, status: statusK, alasan: alasanK,
      risiko: {
        ketidakpastian: level(vK, 0.5, 0.2),
        kemampuanBayar: rasioK <= 0.8 ? 'Rendah' : rasioK <= 1 + 1e-9 ? 'Sedang' : 'Tinggi',
        pengawasan: vK >= 0.5 ? 'Tinggi' : vK > 0 ? 'Sedang' : 'Rendah',
        rekamJejak: pengalaman.K >= 5 ? 'Rendah' : pengalaman.K >= 2 ? 'Sedang' : 'Tinggi'
      },
      catatan: catK, metode: metodeMitra(I.kategori, nKk, kategoriCepat), nKriteria: nKk, dipertimbangkan: ikutK,
      mampuBayar: sMaks
    };

    var list = [S, PP, K];
    /* skor finansial: nilai setara tahunan (NPV dianualisasi) agar durasi berbeda sebanding */
    var pembanding = list.filter(function (x) { return x.dipertimbangkan; });
    var maxEaa = Math.max.apply(null, pembanding.map(function (x) { return x.eaa; }).concat([0]));
    list.forEach(function (x) {
      var r = x.risiko;
      x.skorRisiko = (NILAI_LEVEL[r.ketidakpastian] + NILAI_LEVEL[r.kemampuanBayar] + NILAI_LEVEL[r.pengawasan] + NILAI_LEVEL[r.rekamJejak]) / 4;
      x.skorFinansial = x.dipertimbangkan && maxEaa > 0 ? Math.max(0, x.eaa) / maxEaa * 100 : 0;
      x.skorTotal = x.dipertimbangkan ? bobot * x.skorFinansial + (1 - bobot) * x.skorRisiko : null;
    });
    var layak = list.filter(function (x) { return x.status === 'Layak'; }).sort(function (a, b) { return b.skorTotal - a.skorTotal; });
    layak.forEach(function (x, i) { x.peringkat = i + 1; });
    list.forEach(function (x) { if (!x.peringkat) x.peringkat = null; });
    hasil.skema = { S: S, P: PP, K: K };
    hasil.list = list;
    hasil.rekomendasi = layak[0] || null;
    hasil.bobot = bobot;
    hasil.usaha = Uk;
    return hasil;
  }

  root.Model = { hitung: hitung, P: P, KATEGORI: KATEGORI, KATEGORI_CEPAT_DEFAULT: KATEGORI_CEPAT_DEFAULT, upahDaerah: upahDaerah, npv: npv, irr: irr };
})(typeof window !== 'undefined' ? window : globalThis);
