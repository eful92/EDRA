import Shell from '../components/Shell';

export default function Help() {
  const topics = [
    ['Mulai cepat PIC', ['Masuk dengan email + kata sandi','Pilih jenis laporan di Beranda','Isi field wajib (bintang merah) + foto jika diminta','Tekan Kirim — menunggu review SPV']],
    ['Review SPV', ['Buka salah satu Review di menu samping','Klik tab "Menunggu"','Buka detail, baca data + foto + diskusi','Isi catatan (wajib jika menolak), Setujui atau Tolak']],
    ['Form Builder', ['Buka Template & Form','Pilih template, edit field (label, tipe, wajib)','Simpan field, lalu Aktifkan versi baru','PIC langsung lihat form terbaru']],
    ['Tindak Lanjut Abnormal', ['Buka Tindak Lanjut di menu samping','Klik Tindak lanjut baru dengan nomor laporan','Isi penanggung jawab, tenggat, akar masalah, tindakan','Status Selesai ditolak server jika akar/tindakan kosong']]
  ];
  const keys = [['Buka Dashboard', 'G lalu D'], ['Buka Laporan Muat', 'G lalu M'], ['Setujui laporan', 'A'], ['Tolak laporan', 'R'], ['Tutup panel', 'Esc']];
  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Panduan pengguna</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Petunjuk singkat per peran + shortcut.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        {topics.map(([title, steps]) => (
          <div key={title as string} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 15 }}>{title as string}</h2>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.6 }}>{(steps as string[]).map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14, background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
        <h2 style={{ margin: '0 0 10px', fontSize: 15 }}>Shortcut keyboard</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, fontSize: 13 }}>
          {keys.map(([d, k]) => (<div key={d} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: '#f7f9fc', borderRadius: 6 }}><span>{d}</span><kbd style={{ background: '#172536', color: '#fff', padding: '2px 8px', borderRadius: 4, fontFamily: 'ui-monospace,monospace', fontSize: 11 }}>{k}</kbd></div>))}
        </div>
      </div>
    </Shell>
  );
}
