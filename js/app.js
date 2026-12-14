/* Antarmuka kalkulator: formulir, peta & data lokasi (OpenStreetMap), dan tampilan hasil. */
{
  const REF = window.REF, M = window.Model;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = (x) => (x == null || !isFinite(x)) ? '–' : 'Rp ' + Math.round(x).toLocaleString('id-ID');
  const jt = (x) => (x == null || !isFinite(x)) ? '–' : 'Rp ' + (x / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' jt';
  const pct = (x, d = 1) => (x == null || !isFinite(x)) ? '–' : (x * 100).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d }) + '%';
  const dec = (x, d = 2) => (x == null || !isFinite(x)) ? '–' : x.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d });

  const provList = Object.keys(REF.ump);
  const KONDISI = ['Layak', 'Rusak Ringan', 'Rusak Sedang', 'Rusak Berat', 'Tanah Kosong (tanpa bangunan)', 'Lainnya'];
  const YT = ['Ya', 'Tidak'];

  /* ---------- definisi isian ---------- */
  // t: text | money | num | pct | sel ; s: section ; a: placeholder saat otomatis
  const F = [
    { id: 'prov', l: 'Provinsi', t: 'sel', o: () => provList, s: 'lokasi' },
    { id: 'kab', l: 'Kabupaten / kota', t: 'sel', o: (v) => REF.wil.filter((w) => w[0] === v.prov).map((w) => w[1]), s: 'lokasi', h: 'Menentukan UMK, indeks tarif, dan faktor wilayah kabupaten.' },
    { id: 'indeksLokasi', l: 'Indeks lokasi (pengali jumlah pengunjung)', t: 'num', s: 'lokasi', step: 0.01, a: '1,00 = lokasi kota pada umumnya', h: 'Terisi otomatis setelah titik lokasi dianalisis (versi web). Boleh diisi manual: 0,8 lokasi sepi, 1,2 lokasi sangat ramai.' },
    { id: 'alamat', l: 'Alamat aset', t: 'text', s: 'aset' },
    { id: 'LT', l: 'Luas tanah (m²)', t: 'num', s: 'aset', half: 1 },
    { id: 'LB', l: 'Luas bangunan (m²)', t: 'num', s: 'aset', half: 1 },
    { id: 'kondisi', l: 'Kondisi aset', t: 'sel', o: () => KONDISI, s: 'aset' },
    { id: 'sapT', l: 'Nilai SAP tanah', t: 'money', s: 'aset', half: 1 },
    { id: 'sapB', l: 'Nilai SAP bangunan', t: 'money', s: 'aset', half: 1 },
    { id: 'njopT', l: 'NJOP tanah', t: 'money', s: 'aset', half: 1 },
    { id: 'njopB', l: 'NJOP bangunan', t: 'money', s: 'aset', half: 1 },
    { id: 'pasar', l: 'Nilai sewa pasar / appraisal per tahun', t: 'money', s: 'aset', h: 'Harga sewa pasar tidak tersedia sebagai data terbuka: isi dari appraisal KJPP atau pembanding iklan sekitar. Cek nilai tanah di <a href="https://bhumi.atrbpn.go.id" target="_blank" rel="noopener">peta BHUMI ATR/BPN</a> (lapisan Zona Nilai Tanah).' },
    { id: 'basis', l: 'Basis nilai untuk tarif', t: 'sel', o: () => ['SAP', 'NJOP', 'Tertinggi', 'Nilai Pasar/Appraisal'], s: 'aset', h: 'SAP/NJOP = rumus Perlak dengan nilai itu. Tertinggi = terbesar antara rumus Perlak dan nilai pasar. Nilai Pasar = pakai isian nilai sewa pasar.' },
    { id: 'usaha', l: 'Jenis usaha calon mitra', t: 'sel', o: () => Object.keys(REF.usaha), s: 'usaha' },
    { id: 'sub', l: 'Sub jenis usaha', t: 'sel', o: (v) => v.usaha === 'Restoran/Cafe' ? Object.keys(REF.resto) : v.usaha === 'Sarana Olahraga' ? Object.keys(REF.olahraga) : ['-'], s: 'usaha' },
    { id: 'kegiatan', l: 'Jenis kegiatan (Faktor Penyesuai)', t: 'sel', o: () => ['Bisnis', 'Non Bisnis', 'Kegiatan Sosial'], s: 'usaha', h: 'FP: Bisnis 100%, Non Bisnis 80%, Sosial 50%.' },
    { id: 'durasi', l: 'Durasi kerja sama (tahun)', t: 'num', s: 'usaha', half: 1, h: 'Sewa dibatasi 5 th, Pinjam Pakai 3 th.' },
    { id: 'mulai', l: 'Tahun mulai', t: 'num', s: 'usaha', half: 1 },
    { id: 'bangunBaru', l: 'Ada pembangunan bangunan baru oleh mitra?', t: 'sel', o: () => ['Tidak', 'Ya'], s: 'usaha' },
    { id: 'investasi', l: 'Nilai investasi calon mitra', t: 'money', s: 'usaha', a: 'otomatis dari luas × biaya per m² × indeks daerah' },
    { id: 'mitra', l: 'Nama calon mitra', t: 'text', s: 'mitra' },
    { id: 'kategori', l: 'Kategori calon mitra', t: 'sel', o: () => M.KATEGORI, s: 'mitra' },
    { id: 'pengS', l: 'Pengalaman usaha sejenis, mitra Sewa (th)', t: 'num', s: 'mitra', half: 1 },
    { id: 'pengP', l: 'Pengalaman, mitra Pinjam Pakai (th)', t: 'num', s: 'mitra', half: 1 },
    { id: 'pengK', l: 'Pengalaman, mitra Kemitraan (th)', t: 'num', s: 'mitra' },
    { id: 'tawarS', l: 'Penawaran mitra Sewa th-1 (opsional)', t: 'money', s: 'mitra', half: 1 },
    { id: 'tawarP', l: 'Penawaran mitra Pinjam Pakai th-1 (opsional)', t: 'money', s: 'mitra', half: 1 },
    { id: 'bobot', l: 'Bobot aspek finansial dalam skor', t: 'pct', s: 'lanjut', half: 1 },
    { id: 'wacc', l: 'WACC jenis usaha', t: 'pct', s: 'lanjut', half: 1, a: 'otomatis' },
    { id: 'diskontoPLN', l: 'Tingkat diskonto PLN', t: 'pct', s: 'lanjut', half: 1, a: '= WACC' },
    { id: 'pajak', l: 'Tarif PPh Badan mitra', t: 'pct', s: 'lanjut', half: 1 },
    { id: 'nilaiSisa', l: 'Nilai sisa investasi mitra di akhir', t: 'pct', s: 'lanjut', half: 1, a: 'otomatis', h: '' },
    { id: 'umk', l: 'Upah minimum daerah (Rp/bln)', t: 'money', s: 'lanjut', half: 1, a: 'otomatis dari tabel' },
    { id: 'indeksKonstruksi', l: 'Indeks biaya konstruksi (1,00 = Surabaya)', t: 'num', step: 0.01, s: 'lanjut', a: 'otomatis', h: 'Bisa diisi dari <a href="https://www.bps.go.id/id/publication/2026/10/01/b37430e50df8d88d771bb79c/indeks-kemahalan-konstruksi-provinsi-dan-kabupaten-kota-2026.html" target="_blank" rel="noopener">IKK BPS</a>: IKK daerah ÷ IKK Kota Surabaya.' },
    { id: 'biayaPersiapan', l: 'Biaya persiapan PLN tahun ke-0', t: 'money', s: 'lanjut' },
    { id: 'supS', l: 'Pengawasan PLN/th: Sewa', t: 'money', s: 'lanjut', half: 1 },
    { id: 'supP', l: 'Pengawasan PLN/th: Pinjam Pakai', t: 'money', s: 'lanjut', half: 1 },
    { id: 'supK', l: 'Pengawasan PLN/th: Kemitraan', t: 'money', s: 'lanjut', h: 'Kemitraan butuh verifikasi omzet, jadi biaya awalnya lebih tinggi (asumsi).' },
    { id: 'nonTunai', l: 'Porsi kompensasi non-tunai Pinjam Pakai', t: 'pct', s: 'lanjut', half: 1 },
    { id: 'nilaiNonTunai', l: 'Nilai manfaat non-tunai yang diakui', t: 'pct', s: 'lanjut', half: 1, h: 'Mis. 80%: pemeliharaan senilai Rp100 dihitung Rp80 bagi PLN.' },
    { id: 'sharePct', l: 'Bagi hasil Kemitraan (% omzet)', t: 'pct', s: 'lanjut', half: 1, a: 'otomatis (maks. layak)' },
    { id: 'minGaransi', l: 'Jaminan minimum Kemitraan (Rp/th)', t: 'money', s: 'lanjut', half: 1 },
    { id: 'hbu', l: 'Kajian HBU sudah tersedia?', t: 'sel', o: () => ['Tidak', 'Ya'], s: 'lanjut' },
    { id: 'ikutS', l: 'Bandingkan Sewa?', t: 'sel', o: () => YT, s: 'lanjut', third: 1 },
    { id: 'ikutP', l: 'Bandingkan Pinjam Pakai?', t: 'sel', o: () => YT, s: 'lanjut', third: 1 },
    { id: 'ikutK', l: 'Bandingkan Kemitraan?', t: 'sel', o: () => YT, s: 'lanjut', third: 1 },
    { id: 'kategoriCepat', l: 'Kategori "metode cepat" (Perlak 0031 Ps. 7 ayat 4)', t: 'sel', o: () => M.KATEGORI, s: 'lanjut', h: 'Excel memakai dua kategori berbeda. Pastikan ke teks Perlak 0031.' }
  ];
  const CONTOH = {
    prov: 'Jawa Timur', kab: 'Kota Surabaya', indeksLokasi: '', alamat: 'Jalan Sulawesi No. 17, Kel. Gubeng, Kec. Gubeng, Kota Surabaya',
    LT: 749, LB: 353, kondisi: 'Rusak Sedang', sapT: 20973686889, sapB: 196637137, njopT: 14675495000, njopB: 360000000, pasar: 351700000, basis: 'SAP',
    usaha: 'Restoran/Cafe', sub: 'Cafe / coffee shop (specialty)', kegiatan: 'Bisnis', durasi: 5, mulai: 2027, bangunBaru: 'Tidak', investasi: '',
    mitra: 'PT Contoh Mitra', kategori: 'Swasta (pihak lain)', pengS: 8, pengP: 3, pengK: 4, tawarS: '', tawarP: '',
    bobot: 0.6, wacc: '', diskontoPLN: '', pajak: 0.22, nilaiSisa: '', umk: '', indeksKonstruksi: '', biayaPersiapan: 25000000, supS: 10000000, supP: 10000000, supK: 15000000,
    nonTunai: 0.5, nilaiNonTunai: 0.8, sharePct: '', minGaransi: '', hbu: 'Tidak', ikutS: 'Ya', ikutP: 'Ya', ikutK: 'Ya', kategoriCepat: M.KATEGORI_CEPAT_DEFAULT,
    lat: -7.27693, lng: 112.74603
  };
  const KOSONG = Object.assign({}, CONTOH, { alamat: '', LT: '', LB: '', sapT: '', sapB: '', njopT: '', njopB: '', pasar: '', mitra: '', pengS: '', pengP: '', pengK: '', lat: null, lng: null });

  const KEY = 'kalk-pln-v1';
  let V = load();
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.prov) return Object.assign({}, CONTOH, s); } catch (e) {} return Object.assign({}, CONTOH); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch (e) {} }

  /* ---------- render formulir ---------- */
  const fmtIn = (f, v) => {
    if (v === '' || v == null) return '';
    if (f.t === 'money') return Number(v).toLocaleString('id-ID');
    if (f.t === 'pct') return String(+(v * 100).toFixed(4)).replace('.', ',');
    if (f.t === 'num') return String(v).replace('.', ',');
    return v;
  };
  const parseIn = (f, s) => {
    s = String(s).trim();
    if (f.t === 'text' || f.t === 'sel') return s;
    if (s === '') return '';
    if (f.t === 'money') { const n = Number(s.replace(/[^\d,-]/g, '').replace(',', '.')); return isFinite(n) ? n : ''; }
    const n = Number(s.replace(/\s/g, '').replace(',', '.'));
    if (!isFinite(n)) return '';
    return f.t === 'pct' ? n / 100 : n;
  };
  function fieldHTML(f) {
    let ctl;
    if (f.t === 'sel') {
      const opts = f.o(V);
      if (opts.indexOf(V[f.id]) < 0) V[f.id] = opts[0];
      ctl = `<select id="${f.id}">${opts.map((o) => `<option${o === V[f.id] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else {
      const im = f.t === 'text' ? 'text' : 'decimal';
      ctl = `<input id="${f.id}" type="text" inputmode="${im}" value="${esc(fmtIn(f, V[f.id]))}"${f.a ? ` class="auto" placeholder="${esc(f.a)}"` : ''}>`;
    }
    const unit = f.t === 'pct' ? ' (%)' : f.t === 'money' ? ' (Rp)' : '';
    return `<div class="fld"><label for="${f.id}">${esc(f.l)}${unit}</label>${ctl}${f.h ? `<div class="help" id="h-${f.id}">${f.h}</div>` : `<div class="help" id="h-${f.id}"></div>`}</div>`;
  }
  function renderForm() {
    ['lokasi', 'aset', 'usaha', 'mitra', 'lanjut'].forEach((s) => {
      const fs = F.filter((f) => f.s === s);
      let html = '', buf = [];
      const flush = () => { if (buf.length) { html += `<div class="pair">${buf.join('')}</div>`; buf = []; } };
      fs.forEach((f) => { if (f.half || f.third) { buf.push(fieldHTML(f)); if (buf.length === 2) flush(); } else { flush(); html += fieldHTML(f); } });
      flush();
      $('f-' + s).innerHTML = html;
    });
  }
  const byId = Object.fromEntries(F.map((f) => [f.id, f]));
  $('form').addEventListener('input', (e) => {
    const f = byId[e.target.id]; if (!f || f.t === 'sel') return;
    V[f.id] = parseIn(f, e.target.value); save(); schedule();
  });
  $('form').addEventListener('change', (e) => {
    const f = byId[e.target.id]; if (!f) return;
    V[f.id] = parseIn(f, e.target.value);
    if (f.t !== 'sel') e.target.value = fmtIn(f, V[f.id]);
    if (f.id === 'prov' || f.id === 'usaha') { renderForm(); }
    if (f.id === 'usaha' && LOK.hasil) tampilLokasi();
    save(); schedule();
  });
  $('form').addEventListener('submit', (e) => e.preventDefault());

  /* ---------- hasil ---------- */
  let H = null, tmr = 0;
  function schedule() { clearTimeout(tmr); tmr = setTimeout(update, 120); }
  const stCls = (s) => s === 'Layak' ? 'ok' : s === 'Tidak layak' ? 'bad' : 'na';

  function update() {
    const I = Object.assign({}, V);
    if (I.sub === '-') I.sub = '';
    if (I.indeksLokasi === '' || I.indeksLokasi == null) I.indeksLokasi = 1;
    try { H = M.hitung(REF, I); } catch (err) { $('verdict').innerHTML = '<h2>Periksa isian</h2><p>' + esc(err.message) + '</p>'; return; }
    const L = H.list, R = H.rekomendasi, K = H.skema.K, U = H.usaha;
    // placeholder otomatis
    setPh('wacc', pct(H.wacc, 2) + ' (jenis usaha)');
    setPh('diskontoPLN', '= WACC ' + pct(H.wacc, 2));
    setPh('umk', rp(U.upah.umk26) + ' · ' + U.upah.sumber);
    setPh('indeksKonstruksi', dec(U.idxKons) + ' (UMK × logistik provinsi)');
    setPh('investasi', rp(U.investasiEstimasi) + ' (estimasi otomatis)');
    setPh('sharePct', pct(K.sPakai, 1) + ' (maks. layak ' + pct(K.sMaks, 2) + ')');
    setPh('nilaiSisa', pct(Math.max(0, 1 - Math.min(+V.durasi || 5, 30) / 10) * 0.4, 0) + ' (40% peralatan × sisa umur 10 th)');

    // verdict
    const v = $('verdict');
    if (R) {
      v.className = 'verdict';
      const extra = R.kode === 'K' ? `bagi hasil ${pct(R.sPakai)} dari omzet mitra` : `kompensasi tahun ke-1 ${jt(R.kompTh1)}, naik 5%/th`;
      v.innerHTML = `<h2>Rekomendasi: ${esc(R.nama)}</h2><p>${esc(extra)} selama ${R.T} tahun. ${esc(R.alasan)}</p>
      <div class="figs"><div><b>${jt(R.kompTh1)}</b>penerimaan th-1</div><div><b>${jt(R.eaa)}</b>nilai setara per tahun</div><div><b>${dec(R.skorTotal, 0)}</b>skor total dari 100</div></div>`;
    } else {
      v.className = 'verdict none';
      v.innerHTML = `<h2>Belum ada skema yang layak</h2><p>Pada asumsi saat ini tidak ada skema yang lolos uji kelayakan. Tinjau tarif, durasi, jenis usaha, atau minta penawaran mitra.</p>`;
    }

    // tabel banding
    const best = (fn) => { const xs = L.filter((x) => x.status === 'Layak'); if (!xs.length) return null; return xs.reduce((a, b) => fn(b) > fn(a) ? b : a).kode; };
    const row = (lbl, fn, cls, win) => `<tr class="${cls || ''}"><td>${lbl}</td>${L.map((x) => `<td class="${win && win === x.kode ? 'win' : ''}">${fn(x)}</td>`).join('')}</tr>`;
    const mampu = (x) => x.kode === 'K' ? (x.sMaks > 0 ? pct(x.sMaks, 2) + ' omzet' : 'tidak ada') : (x.mampuBayar > 0 ? jt(x.mampuBayar) : 'tidak ada');
    $('tblBanding').innerHTML = `<thead><tr><th>Parameter</th>${L.map((x) => `<th>${esc(x.nama)}${x.kode === 'K' ? ' <span class="muted small">(bagi hasil)</span>' : ''}</th>`).join('')}</tr></thead><tbody>
      ${row('Status', (x) => `<span class="st ${stCls(x.status)}">${esc(x.status)}</span><span class="why">${esc(x.alasan)}</span>`, 'key')}
      ${row('Durasi dihitung', (x) => x.T + ' th')}
      ${row('Penerimaan tahun ke-1', (x) => jt(x.kompTh1) + (x.kode === 'K' ? `<span class="why">${pct(x.sPakai)} × omzet ${jt(x.usaha.th[0].rev)}</span>` : `<span class="why">${esc(x.K.dasar)}</span>`))}
      ${row('Kemampuan bayar mitra (th-1)', mampu)}
      ${row('Total penerimaan (nominal)', (x) => jt(x.total))}
      ${row('NPV arus kas PLN', (x) => jt(x.npvPLN))}
      ${row('Nilai setara per tahun', (x) => jt(x.eaa), 'key', best((x) => x.eaa))}
      ${row('Skor finansial', (x) => dec(x.skorFinansial, 0))}
      ${row('Skor risiko', (x) => dec(x.skorRisiko, 0), '', best((x) => x.skorRisiko))}
      ${row('Skor total', (x) => x.skorTotal == null ? '–' : dec(x.skorTotal, 1), 'key', R && R.kode)}
      ${row('Peringkat', (x) => x.peringkat ? '#' + x.peringkat : '–')}
      ${row('Usaha mitra: NPV / IRR', (x) => `${jt(x.mitra.npv)}<span class="why">IRR ${x.mitra.irr == null ? 'tidak terhitung' : pct(x.mitra.irr)} · WACC ${pct(H.wacc)}</span>`)}
    </tbody>`;

    // bars
    $('bars').innerHTML = L.map((x) => {
      const s = x.skorTotal == null ? 0 : x.skorTotal, off = x.status !== 'Layak';
      return `<div class="bar ${R && R.kode === x.kode ? 'best' : ''} ${off ? 'off' : ''}"><span>${esc(x.nama)}</span><div class="tr"><div class="fl" style="width:${Math.max(0, Math.min(100, s))}%"></div></div><span>${x.skorTotal == null ? '–' : dec(s, 0)}</span></div>`;
    }).join('');
    $('barsNote').textContent = `Bobot ${pct(H.bobot, 0)} finansial : ${pct(1 - H.bobot, 0)} risiko. Batang arsir = tidak layak, tidak bisa direkomendasikan.`;

    // risiko
    const RA = [['ketidakpastian', 'Ketidakpastian penerimaan', (x) => 'Porsi variabel ' + pct(x.porsiVariabel, 0)],
      ['kemampuanBayar', 'Kemampuan bayar mitra', (x) => x.kode === 'K' ? `Bagi hasil ${pct(x.sPakai)} vs maks. ${pct(x.sMaks)}` : `Tarif ${jt(x.kompTh1)} vs mampu ${x.mampuBayar > 0 ? jt(x.mampuBayar) : 'tidak ada'}`],
      ['pengawasan', 'Kebutuhan pengawasan', (x) => x.kode === 'K' ? 'Verifikasi omzet' : x.nonTunai ? 'Non-tunai ' + pct(x.nonTunai, 0) : 'Tagihan tetap'],
      ['rekamJejak', 'Rekam jejak mitra', (x) => 'Pengalaman ' + ({ S: V.pengS, P: V.pengP, K: V.pengK }[x.kode] || 0) + ' th']];
    $('tblRisiko').innerHTML = `<thead><tr><th>Aspek</th>${L.map((x) => `<th>${esc(x.nama)}</th>`).join('')}</tr></thead><tbody>
      ${RA.map((a) => `<tr><td>${a[1]}</td>${L.map((x) => `<td><span class="lv ${x.risiko[a[0]]}">${x.risiko[a[0]]}</span><span class="why">${esc(a[2](x))}</span></td>`).join('')}</tr>`).join('')}
      <tr class="key"><td>Skor risiko (100 = paling aman)</td>${L.map((x) => `<td>${dec(x.skorRisiko, 0)}</td>`).join('')}</tr></tbody>`;

    // usaha mitra
    const pf = U.profil.p;
    $('usahaRingkas').innerHTML = `<div class="kv">
      <div><b>${U.cap.toLocaleString('id-ID')} ${esc(pf.unit)}</b>kapasitas dari ${U.luas.toLocaleString('id-ID')} m²</div>
      <div><b>${U.volume.toLocaleString('id-ID')}</b>${esc(pf.vsat)} per ${esc(pf.psat)}</div>
      <div><b>${rp(U.tarif)}</b>${esc(pf.tsat)} · indeks ${dec(U.idxTarif)}</div>
      <div><b>${dec(U.idxVolume)}</b>indeks volume (lokasi ${dec(U.idxLokasi)}${U.isKab ? ' × kabupaten 0,85' : ''})</div>
      <div><b>${jt(U.th[0].rev)}</b>omzet tahun ke-1 (okupansi ${pct(U.th[0].occ, 0)})</div>
      <div><b>${U.orang} orang</b>rata-rata ${jt(U.biayaOrang)}/bln termasuk BPJS & THR</div>
      <div><b>${rp(U.upah.umk26)}</b>upah minimum · ${esc(U.upah.sumber)}${U.upah.umk27 ? ' · UMK 2027 ' + rp(U.upah.umk27) : ''}</div>
      <div><b>${jt(U.investasi)}</b>investasi mitra · indeks konstruksi ${dec(U.idxKons)}</div>
    </div>`;
    const kr = K.mitra.rows;
    $('tblUsaha').innerHTML = `<p class="muted small">Proyeksi untuk skema Kemitraan (bagi hasil ${pct(K.sPakai)}), ${K.T} tahun.</p><table><thead><tr><th>Tahun</th>${kr.map((r) => `<th>${r.t}</th>`).join('')}</tr></thead><tbody>
      ${[['Omzet', 'rev'], ['HPP & bahan', 'hpp'], ['Gaji', 'gaji'], ['Utilitas & lain', 'util'], ['Bagi hasil PLN', 'bayar'], ['Pajak', 'pajak'], ['Nilai sisa', 'sisa'], ['Arus kas bersih', 'cf']].map((a) => `<tr><td>${a[0]}</td>${kr.map((r) => `<td>${(r[a[1]] / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 0 })}</td>`).join('')}</tr>`).join('')}
      </tbody></table><p class="muted small">Dalam juta rupiah. Investasi tahun ke-0: ${jt(U.investasi)}.</p>`;

    // catatan
    $('catatan').innerHTML = L.map((x) => `<h3>${esc(x.nama)}</h3><ul class="cat"><li>${esc(x.metode)}</li>${x.catatan.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`).join('');

    // arus kas PLN
    const maxT = Math.max(...L.map((x) => x.cfPLN.length));
    const ths = Array.from({ length: maxT }, (_, i) => i);
    $('tblPLN').innerHTML = `<table><thead><tr><th>Tahun ke</th>${ths.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${L.map((x) => `<tr><td>${esc(x.nama)}</td>${ths.map((t) => `<td>${x.cfPLN[t] == null ? '' : (x.cfPLN[t] / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 0 })}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="muted small">Juta rupiah, setelah biaya persiapan dan pengawasan PLN. Diskonto PLN ${pct(H.dPLN, 2)}. Pinjam Pakai: bagian non-tunai dihitung ${pct(+V.nilaiNonTunai || 0, 0)} dari nilainya.</p>`;

    renderAsumsi(U);
  }
  function setPh(id, txt) { const el = $(id); if (el) el.placeholder = txt; }

  function renderAsumsi(U) {
    const lok = LOK.hasil;
    $('asumsiIsi').innerHTML = `<ul class="cat">
      <li>Profil usaha (kapasitas per m², belanja per tamu, okupansi, HPP, rasio staf, biaya per m²) dari tabel Referensi workbook, dikalibrasi untuk Kota Surabaya 2026.</li>
      <li>Indeks tarif = (upah minimum daerah ÷ UMK Surabaya 2026)<sup>0,5</sup>, dibatasi 0,7–1,4. Kabupaten mendapat faktor volume 0,85.</li>
      <li>Indeks lokasi (versi web) = kepadatan pembangkit keramaian dalam radius terpilih ÷ acuan kota, pangkat 0,35, × kelas jalan × tekanan pesaing; dibatasi 0,65–1,30. <b>Acuan ini kalibrasi awal</b> dan perlu diuji pada beberapa aset yang kinerjanya diketahui.</li>
      <li>Upah: UMK 2026 dari tabel workbook (107 dari 514 daerah terisi, sisanya memakai UMP provinsi), dinaikkan 5% ke 2027. Bila UMK 2027 sudah ditetapkan (saat ini Surabaya, Gresik, Sidoarjo), angka 2027 dipakai langsung.</li>
      <li>Kemampuan bayar mitra: pembayaran tertinggi yang membuat NPV usaha mitra = 0 pada WACC + 2%, setelah PPh Badan ${pct(+V.pajak || 0.22, 0)} dan nilai sisa.</li>
      <li>Nilai setara per tahun = NPV arus kas PLN × anuitas pada tingkat diskonto PLN. Ini mengasumsikan aset dapat dikerjasamakan lagi setelah kontrak pendek berakhir.</li>
      <li>Sumber data lokasi: Nominatim & Overpass API (OpenStreetMap), gratis tanpa kunci API. Kelengkapan data OSM bervariasi, terutama di kabupaten.</li>
    </ul>${lok ? `<p class="small muted">Analisis lokasi terakhir: radius ${lok.r} m, ${new Date(lok.waktu).toLocaleString('id-ID')}.</p>` : ''}`;
  }

  /* ---------- salin ringkasan ---------- */
  $('btnSalin').addEventListener('click', async () => {
    if (!H) return;
    const R = H.rekomendasi;
    const t = [`Kajian skema kerja sama aset: ${V.alamat || '-'} (${V.kab}, ${V.prov})`, `Usaha: ${V.usaha}${V.sub && V.sub !== '-' ? ' – ' + V.sub : ''}, durasi ${V.durasi} th, mulai ${V.mulai}`, ''];
    H.list.forEach((x) => t.push(`${x.nama}: ${x.status}. Th-1 ${jt(x.kompTh1)}${x.kode === 'K' ? ' (' + pct(x.sPakai) + ' omzet)' : ''}; nilai setara/th ${jt(x.eaa)}; skor ${x.skorTotal == null ? '-' : dec(x.skorTotal, 1)}. ${x.alasan}`));
    t.push('', R ? `Rekomendasi: ${R.nama}.` : 'Belum ada skema yang layak pada asumsi saat ini.');
    try { await navigator.clipboard.writeText(t.join('\n')); $('salinInfo').textContent = 'Ringkasan disalin.'; }
    catch (e) { $('salinInfo').textContent = 'Browser menolak menyalin otomatis.'; }
  });
  $('btnContoh').addEventListener('click', () => { V = Object.assign({}, CONTOH); LOK.hasil = null; save(); renderForm(); update(); setMarker(); $('lokasiHasil').innerHTML = ''; });
  $('btnKosong').addEventListener('click', () => { V = Object.assign({}, KOSONG); LOK.hasil = null; save(); renderForm(); update(); setMarker(); $('lokasiHasil').innerHTML = ''; });

  /* ---------- lokasi: peta, Nominatim, Overpass ---------- */
  const LOK = { online: null, map: null, marker: null, circle: null, hasil: null };
  const NOM = 'https://nominatim.openstreetmap.org';
  const OVP = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

  const KAT = [ // id, label, filter Overpass, bobot keramaian
    ['food', 'Kafe & resto', 'nwr[amenity~"^(cafe|restaurant|fast_food|food_court|bar)$"]', 0.3],
    ['mini', 'Minimarket & supermarket', 'nwr[shop~"^(convenience|supermarket)$"]', 0.5],
    ['mall', 'Mal & pasar', 'nwr[shop~"^(mall|department_store)$"];nwr[amenity=marketplace]', 4],
    ['office', 'Kantor', 'nwr[office];nwr[building~"^(office|commercial)$"]', 1],
    ['edu', 'Sekolah & kampus', 'nwr[amenity~"^(school|university|college)$"]', 2],
    ['health', 'RS & klinik', 'nwr[amenity~"^(hospital|clinic|doctors)$"]', 1.5],
    ['transit', 'Halte & stasiun', 'node[highway=bus_stop];nwr[public_transport=station];nwr[railway~"^(station|halt)$"];nwr[amenity=bus_station]', 1],
    ['hotel', 'Hotel & penginapan', 'nwr[tourism~"^(hotel|guest_house|hostel|motel)$"]', 1.5],
    ['wisata', 'Wisata & taman', 'nwr[tourism~"^(attraction|museum)$"];nwr[leisure=park]', 1],
    ['shop', 'Toko (semua)', 'nwr[shop]', 0.3],
    ['ibadah', 'Tempat ibadah', 'nwr[amenity=place_of_worship]', 0.5],
    ['rumah', 'Bangunan hunian', 'way[building~"^(residential|house|apartments|terrace|dormitory)$"]', 0.05],
    ['fitness', 'Gym & sarana olahraga', 'nwr[leisure~"^(fitness_centre|sports_centre)$"]', 0],
    ['charge', 'SPKLU / charging', 'nwr[amenity=charging_station]', 0]
  ];
  const PESAING = { 'Restoran/Cafe': 'food', 'Ritel/Minimarket': 'mini', 'Sarana Olahraga': 'fitness', 'Fasilitas Kesehatan': 'health', 'Hospitality (Hotel/Penginapan)': 'hotel', 'SPKLU/Fasilitas Kendaraan Listrik': 'charge', 'Pendidikan': 'edu', 'UMKM': 'shop' };
  // acuan radius 500 m (kalibrasi awal: kawasan komersial kota sedang-besar)
  const D_REF = 80;
  const C_REF = { food: 25, mini: 4, fitness: 2, health: 5, hotel: 4, charge: 1, edu: 8, shop: 60 };
  const ROAD = { motorway: 1.05, trunk: 1.1, primary: 1.1, secondary: 1.05, tertiary: 1, unclassified: 0.95, residential: 0.95, service: 0.9, living_street: 0.9 };

  async function cekOnline() {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(NOM + '/status?format=json', { signal: ctl.signal }); clearTimeout(tm);
      LOK.online = r.ok;
    } catch (e) { LOK.online = false; }
    if (LOK.online) { $('modeInfo').textContent = ''; initMap(); }
    else {
      $('peta').classList.add('mati'); $('btnCari').disabled = true;
      $('modeInfo').innerHTML = 'Pencarian lokasi otomatis tidak tersedia di tampilan ini (koneksi ke OpenStreetMap diblokir). Pilih provinsi dan kab/kota, lalu isi indeks lokasi secara manual. Buka versi web (GitHub Pages) untuk analisis lokasi otomatis.';
    }
  }
  function initMap() {
    if (!window.L) return;
    const c = V.lat != null ? [V.lat, V.lng] : [-2.5, 117];
    LOK.map = L.map('peta', { scrollWheelZoom: false }).setView(c, V.lat != null ? 16 : 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(LOK.map);
    LOK.map.on('click', (e) => pilihTitik(e.latlng.lat, e.latlng.lng, true));
    setMarker();
  }
  function setMarker() {
    if (!LOK.map) return;
    if (LOK.marker) { LOK.marker.remove(); LOK.marker = null; }
    if (LOK.circle) { LOK.circle.remove(); LOK.circle = null; }
    if (V.lat == null) return;
    const r = (LOK.hasil && LOK.hasil.r) || 500;
    LOK.circle = L.circle([V.lat, V.lng], { radius: r, color: '#c8371e', weight: 1, fillOpacity: 0.06 }).addTo(LOK.map);
    LOK.marker = L.circleMarker([V.lat, V.lng], { radius: 8, color: '#fff', weight: 2, fillColor: '#c8371e', fillOpacity: 1 }).addTo(LOK.map);
    LOK.map.setView([V.lat, V.lng], Math.max(LOK.map.getZoom(), 15));
  }

  function parseKoordinat(s) {
    let m = s.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{2,3}\.\d+)/) || s.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{2,3}\.\d+)/) || s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/^\s*(-?\d{1,2}[.,]\d+)\s*[,;\s]\s*(-?\d{2,3}[.,]\d+)\s*$/);
    if (!m) return null;
    const lat = parseFloat(m[1].replace(',', '.')), lng = parseFloat(m[2].replace(',', '.'));
    return (lat > -12 && lat < 7 && lng > 94 && lng < 142) ? { lat, lng } : null;
  }
  $('btnCari').addEventListener('click', cari);
  $('cariLokasi').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); cari(); } });
  async function cari() {
    const s = $('cariLokasi').value.trim(), info = $('cariInfo');
    if (!s) return;
    const k = parseKoordinat(s);
    if (k) return pilihTitik(k.lat, k.lng, true);
    if (/goo\.gl|maps\.app/.test(s)) { info.textContent = 'Tautan pendek Google Maps tidak bisa dibaca otomatis. Buka tautannya, klik kanan titik aset, lalu salin angka koordinat (mis. -7.2795, 112.7456) ke kolom ini.'; return; }
    info.textContent = 'Mencari alamat…';
    try {
      const r = await fetch(`${NOM}/search?format=jsonv2&countrycodes=id&limit=1&accept-language=id&q=${encodeURIComponent(s)}`);
      const j = await r.json();
      if (!j.length) { info.textContent = 'Alamat tidak ditemukan. Coba tulis lebih umum (nama jalan + kota) atau klik langsung di peta.'; return; }
      if (!V.alamat) V.alamat = s;
      pilihTitik(+j[0].lat, +j[0].lon, true);
    } catch (e) { info.textContent = 'Pencarian gagal: ' + e.message; }
  }

  async function pilihTitik(lat, lng, analisis) {
    V.lat = +lat.toFixed(6); V.lng = +lng.toFixed(6); save(); setMarker();
    $('cariInfo').textContent = `Titik: ${V.lat}, ${V.lng}. Membaca wilayah…`;
    try { await isiWilayah(); } catch (e) { $('cariInfo').textContent = 'Wilayah tidak terbaca otomatis, pilih manual. (' + e.message + ')'; }
    if (analisis) analisisLokasi();
  }

  const norm = (s) => String(s || '').toLowerCase().replace(/daerah khusus ibukota|daerah khusus/g, 'dki').replace(/daerah istimewa/g, 'di').replace(/\b(provinsi|kota adm\.|kab\. adm\.|kabupaten administrasi|kota administrasi|kabupaten|kab\.|kota|city|regency|adm\.)\s*/g, '').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
  async function isiWilayah() {
    const r = await fetch(`${NOM}/reverse?format=jsonv2&lat=${V.lat}&lon=${V.lng}&zoom=10&addressdetails=1&accept-language=id`);
    const j = await r.json(), a = j.address || {};
    const prov = provList.find((p) => norm(p) === norm(a.state) || norm(p) === norm(a.province)) || provList.find((p) => norm(a.state).includes(norm(p)));
    if (!prov) throw new Error('provinsi "' + (a.state || '?') + '"');
    const raw = [a.city, a.county, a.municipality, a.regency, a.state_district, a.town].filter(Boolean);
    const kabs = REF.wil.filter((w) => w[0] === prov).map((w) => w[1]);
    let kab = null;
    for (const s of raw) {
      const c = kabs.filter((k) => norm(k) === norm(s));
      if (c.length === 1) { kab = c[0]; break; }
      if (c.length > 1) { const kota = /kota|city/i.test(s) || (s === a.city && !/kab/i.test(s)); kab = c.find((k) => kota ? /^Kota/.test(k) : /^Kab/.test(k)) || c[0]; break; }
    }
    V.prov = prov; if (kab) V.kab = kab;
    if (!V.alamat && j.display_name) V.alamat = j.display_name;
    save(); renderForm(); update();
    $('cariInfo').textContent = `Titik: ${V.lat}, ${V.lng} · ${kab || '(kab/kota belum cocok, pilih manual)'}, ${prov}.`;
  }

  async function overpass(q) {
    let err;
    for (const url of OVP) {
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        if (r.ok) return await r.json();
        err = new Error(r.status === 429 ? 'server sibuk' : 'HTTP ' + r.status);
      } catch (e) { err = e; }
    }
    throw err;
  }
  async function analisisLokasi() {
    const box = $('lokasiHasil');
    const r0 = (LOK.hasil && LOK.hasil.r) || 500;
    box.innerHTML = `<p class="muted small">Menghitung pesaing & pembangkit keramaian dalam radius ${r0} m… (bisa 10–30 detik)</p>`;
    const at = `(around:${r0},${V.lat},${V.lng})`;
    const parts = KAT.map((k) => `(${k[2].split(';').map((x) => x.replace(/^(nwr|node|way)/, '$1' + at)).join(';')};);out count;`).join('\n');
    const q = `[out:json][timeout:40];\n${parts}\nway(around:40,${V.lat},${V.lng})[highway];out tags;`;
    try {
      const j = await overpass(q);
      const counts = j.elements.filter((e) => e.type === 'count').map((e) => +e.tags.total);
      const roads = j.elements.filter((e) => e.type === 'way').map((e) => e.tags.highway);
      const n = Object.fromEntries(KAT.map((k, i) => [k[0], counts[i] || 0]));
      LOK.hasil = { r: r0, n, roads, waktu: Date.now() };
      tampilLokasi();
    } catch (e) {
      box.innerHTML = `<p class="note">Analisis lokasi gagal (${esc(e.message)}). Server OpenStreetMap mungkin sibuk; coba lagi sebentar lagi atau isi indeks lokasi manual.</p>`;
    }
  }
  function hitungIndeks() {
    const h = LOK.hasil; if (!h) return null;
    const skala = Math.pow(h.r / 500, 2);
    const kp = PESAING[V.usaha];
    let D = 0; KAT.forEach((k) => { if (k[0] !== kp) D += k[3] * h.n[k[0]]; });
    const fDem = Math.min(1.25, Math.max(0.75, Math.pow(D / (D_REF * skala), 0.35)));
    const jalan = h.roads.reduce((a, r) => (ROAD[r] || 0) > (ROAD[a] || 0) ? r : a, h.roads[0] || null);
    const best = ROAD[jalan] || 0.95;
    const C = kp ? h.n[kp] : 0, Cr = kp ? C_REF[kp] * skala : 0;
    const fKomp = kp && C > Cr ? Math.max(0.75, 1 - 0.12 * Math.log(C / Cr)) : 1;
    const idx = Math.round(Math.min(1.3, Math.max(0.65, fDem * best * fKomp)) * 100) / 100;
    return { D, fDem, road: best, jalan, C, Cr, fKomp, idx, kp };
  }
  function tampilLokasi() {
    const h = LOK.hasil, x = hitungIndeks(); if (!h || !x) return;
    const kpLbl = x.kp ? KAT.find((k) => k[0] === x.kp)[1] : null;
    $('lokasiHasil').innerHTML = `
      <div class="chips">${KAT.filter((k) => h.n[k[0]] > 0 || k[0] === x.kp).map((k) => `<span class="chip ${k[0] === x.kp ? 'k' : ''}">${esc(k[1])} <b>${h.n[k[0]].toLocaleString('id-ID')}</b></span>`).join('')}</div>
      <div class="kv">
        <div><b>${dec(x.fDem)}</b>keramaian (skor ${dec(x.D, 0)} vs acuan ${dec(D_REF * Math.pow(h.r / 500, 2), 0)})</div>
        <div><b>${dec(x.road)}</b>kelas jalan terdekat terbaik (${esc(x.jalan || 'tidak terdeteksi')})</div>
        <div><b>${dec(x.fKomp)}</b>tekanan pesaing${kpLbl ? ` (${x.C} ${esc(kpLbl.toLowerCase())}, acuan ${dec(x.Cr, 0)})` : ' (tidak relevan)'}</div>
        <div><b>${dec(x.idx)}</b>indeks lokasi usulan</div>
      </div>
      <div class="row2"><select id="radius" aria-label="Radius analisis"><option value="500"${h.r === 500 ? ' selected' : ''}>Radius 500 m</option><option value="1000"${h.r === 1000 ? ' selected' : ''}>Radius 1 km</option></select>
      <button type="button" id="btnTerap">Pakai indeks ${dec(x.idx)}</button></div>
      <p class="muted small">Sumber: OpenStreetMap (Overpass). Hitungan bisa kurang lengkap di daerah yang belum banyak dipetakan.</p>`;
    $('btnTerap').onclick = () => { V.indeksLokasi = x.idx; save(); renderForm(); update(); };
    $('radius').onchange = (e) => { LOK.hasil.r = +e.target.value; setMarker(); analisisLokasi(); };
  }

  renderForm();
  update();
  cekOnline();
}
