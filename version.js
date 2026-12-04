/*
 * VERSI APLIKASI — satu-satunya tempat untuk menaikkan versi.
 * Setiap kali kamu mengubah file aplikasi (html/css/js), naikkan APP_VERSION
 * dan tulis catatannya. Perangkat karyawan akan melihat tombol "Perbarui".
 */
var APP_VERSION = '1.16.2';
var APP_RELEASE_DATE = '2026-12-04';
var APP_RELEASE_NOTES = [
  'Panduan di dalam aplikasi: menu Panduan berisi langkah yang benar untuk memperbarui aplikasi, lapor, dan memperbarui daftar channel. Kalau ada isian yang salah, aplikasi langsung menunjukkan caranya lewat tombol "Lihat caranya".', // 1.16.2: panduan
  'Laporan langsung dihitung KPI: tidak ada lagi status "belum diperiksa" dan tidak perlu persetujuan manager. Perbaikan: laporan sempat tidak bisa disimpan setelah versi 1.16.0 — sekarang sudah normal.',
  'Presensi pulang lebih mudah: di tiap pekerjaan sekarang ada kolom "Jumlah selesai". Isi angkanya di situ dan Output untuk KPI terisi otomatis. Isian generate & editing disembunyikan supaya form lebih ringkas.',
  'Pemeriksaan laporan: manager memeriksa sebagian laporan. Kalau ada yang diminta revisi, kamu melihat catatannya di Beranda; output laporan itu belum dihitung KPI sampai kamu memperbaikinya. Tempel link video di laporan supaya mudah diperiksa dan hasil videomu tercatat atas namamu.',
  'Kalender libur: tanggal merah tidak lagi dihitung hari kerja (tanpa target, tidak tercatat alpa). Pindah ke fase Shorts sekarang wajib melampirkan tangkapan layar jam tayang dari YouTube Studio.',
  'Presensi pulang: bagian "Output untuk KPI" sekarang WAJIB diisi untuk setiap channel / pekerjaan yang kamu pegang (isi 0 kalau memang belum ada yang selesai). Hanya angka di bagian itu yang masuk KPI; angka yang ditulis di teks to-do tidak dihitung.',
  'Periode penilaian mengikuti tanggal gajianmu: skor KPI, konsistensi, rekap absensi, denda, dan rapor dihitung dari tanggal gajian bulan lalu sampai sehari sebelum gajian (gajian tgl 10 → 10 s/d 9; tgl 23 → 23 s/d 22).',
  'Lupa absen: kalau kamu hadir tetapi lupa presensi, minta manager mengisinya. Maksimal 3× per periode tanpa denda; sesudah itu tiap lupa absen kena denda Rp 10.000.',
  'Milestone channel: di halaman tiap channel ada kartu "Milestone monetisasi" (jam tayang menuju 4.000 jam dan subscriber menuju 1.000). Isi jam tayang terbaru dari YouTube Studio lewat tombol "Update jam tayang".',
  'Fase Shorts: kalau channel yang kamu pegang sudah 4.000 jam tayang, pindahkan sendiri ke fase Shorts dari kartu itu. Langsung berlaku: target long-form di channel itu berhenti dan diganti minimal 4 Shorts per hari untuk channel itu (2 channel fase Shorts = 8, 3 channel = 12). Publish maksimal 3 Shorts per channel per hari.',
  'Ganti hari: saat mengajukan "Izin tidak masuk", kamu bisa mengisi tanggal ganti hari di hari libur (mis. Sabtu). Setelah disetujui, di tanggal itu berlaku seperti hari kerja biasa (presensi, laporan, target, denda terlambat), dan aplikasi mengingatkanmu sehari sebelumnya.',
  'Perbarui daftar channel sendiri: di Beranda → "Perbarui daftar", tempel link channel YouTube baru (boleh banyak sekaligus, boleh langsung tempel pesan berisi link) dan tandai channel yang sudah tidak jalan. Setelah disetujui manager, daftar channel & target KPI-mu langsung menyesuaikan.',
  'Untuk manager: semua usulan muncul di Admin → Channel dan bisa disetujui sekaligus dengan satu klik. Channel baru dibuat otomatis (nama dari YouTube), channel lama dilepas dengan riwayat sehingga KPI hari-hari sebelumnya tidak berubah.',
  'Absensi per periode gajian: di Absensi, pilih "Periode gajian" untuk melihat keterlambatan & denda dari tanggal gajian bulan lalu sampai sehari sebelum gajian berikutnya. Skor KPI tetap dihitung per bulan kalender.',
  'Konsistensi harian & streak: Beranda sekarang menampilkan berapa hari berturut-turut kamu capai target dan berapa hari capai target bulan ini. Konsistensi ikut dihitung di skor KPI (bobot awal 20%), jadi capai target setiap hari lebih bernilai daripada mengejar di akhir minggu.',
  'Pengingat lapor: sesudah jam 16.00, aplikasi mengingatkan bila kamu belum lapor atau belum capai target hari itu. Aktifkan notifikasinya di Pengaturan → Pengingat lapor. Bila emailmu didaftarkan manager, pengingat juga dikirim lewat email.',
  'Untuk manager: ringkasan harian lewat email setiap hari kerja jam 18.00 (siapa belum lapor, di bawah target, belum presensi, terlambat, cari footage), kolom Konsistensi di halaman KPI & Rapor, dan pengaturannya di Admin → Pengaturan.',
  'Izin cari footage: mau mencari footage sebelum ke kantor? Tulis "Izin cari footage" (Absensi → Izin, atau tombol di kartu presensi) SEBELUM presensi masuk, isi footage apa & untuk pekerjaan apa. Tidak perlu persetujuan. Tiba paling lambat jam 11.00 = tidak dihitung terlambat dan tanpa denda.',
  'Tiba lewat jam 11.00 tetap tercatat terlambat, kecuali kamu mengajukan "Izin terlambat" dengan alasannya dan disetujui manager. Tanpa izin cari footage, jam masuk tetap 09.00.',
  'Manager melihat siapa yang sedang cari footage hari ini, untuk pekerjaan apa, kapan izinnya ditulis, dan jumlah hari cari footage tiap orang di Rekap bulanan & Rapor.',
  'Tiga gaya tampilan baru di Pengaturan → Tampilan: Langit (langit & awan ala anime), Manga (komik hitam-putih dengan halftone), dan Minimalis. Semuanya punya versi terang & gelap.',
  'Pekerjaan baru OLTI (All-TTS Movie, bahasa Korea, 1–2 menit): Ardi, Aldis, Jati, Fahad & Tarissa fokus OLTI mulai 20 Oktober dengan target 3 video/hari. Lapor seperti biasa — pilih "OLTI — All-TTS Movie (Korea)", isi jumlah video selesai & tempel link Google Drive (folder namamu di Drive Zul).',
  'Riwayat penugasan: menambah, melepas, mengalihkan, atau mengubah target seseorang di channel kini berlaku mulai hari itu. KPI hari-hari sebelumnya tetap memakai penugasan lama (channel lama ditandai "s/d tanggal").',
  'Perbaikan: data sebelum tanggal go-live (12 Oktober 2026) adalah masa uji coba — sekarang tidak lagi ditampilkan atau dihitung di mana pun (riwayat & total laporan, absensi, proyek, pantauan, rapor). Hari-hari itu ditandai "Uji coba".',
  'Laporan harian lebih detail: selain jumlah video selesai, catat juga video yang di-generate (untuk hari ini / besok) dan video yang masih diedit beserta progresnya. Hanya video selesai yang dinilai; sisanya menjadi bukti kerja di detail KPI & rapor.',
  'Long-form AI drama (Gista) sekarang dinilai harian dari jumlah video selesai — bisa lebih dari 1 per hari — tanpa proyek per video. Long-form Kemal tetap memakai proyek.',
  'Daftar pekerjaan per karyawan (Admin → Karyawan → Pekerjaan): tambah / lepas tugas di channel dan beri tugas khusus di luar channel (mis. riset) dengan progres % + deadline atau target jumlah per hari. Tugas khusus ikut dihitung di KPI.',
  'Satu channel bisa dipegang beberapa orang dengan pekerjaan berbeda (mis. Ava = Shorts, Agista = AI Drama long-form). Siapa mengerjakan apa terlihat di daftar Channel, halaman channel, dan Struktur Tim.',
  'Halaman channel kini menampilkan "Tim & pembagian tugas" (target & capaian tiap orang) dan "Proyek video channel ini" (progres, deadline, riwayat progres) — termasuk long-form Kemal.',
  'Lebih tahan gangguan: isian laporan & presensi pulang tersimpan otomatis bila aplikasi tertutup atau sinyal putus, ada penanda offline, kirim ulang otomatis saat server sibuk, dan layar tidak lagi putih bila terjadi kesalahan.'
];
