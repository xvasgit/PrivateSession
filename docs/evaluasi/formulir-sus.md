# Formulir Evaluasi Kegunaan PrivateSession

Dokumen ini berisi naskah untuk responden. Salin Bagian 1 sampai 4 ke Google Forms tanpa mengubah kalimatnya. Prosedur dan cara menghitung skor ada di [`usability-sus.md`](usability-sus.md).

**Pengaturan Google Forms:** jangan kumpulkan alamat email, jangan wajibkan login, dan jangan tambahkan pertanyaan nama atau NIM.

---

## Bagian 1. Penjelasan dan persetujuan

> Terima kasih sudah membantu. Anda akan mencoba PrivateSession, aplikasi web untuk menyimpan transkrip dan catatan rapat secara pribadi, lalu mengisi 10 pernyataan singkat. Waktunya sekitar 10 sampai 15 menit.
>
> - Yang dinilai adalah aplikasinya, bukan Anda. Tidak ada jawaban benar atau salah.
> - Gunakan hanya teks contoh yang disediakan. Jangan memasukkan data pribadi atau isi rapat sungguhan.
> - Kami tidak meminta nama, email, atau NIM. Jawaban tanpa identitas akan dimuat di laporan kuliah dan repository publik.
> - Anda boleh berhenti kapan saja tanpa alasan.

**1.1** Saya berusia 18 tahun atau lebih, memahami penjelasan di atas, dan bersedia ikut. _(wajib)_

- Ya, saya bersedia
- Tidak

**1.2** Kode responden dari pendamping, misalnya `R01`. _(wajib)_

## Bagian 2. Profil singkat

**2.1** Apa kegiatan utama Anda saat ini?

- Mahasiswa
- Bekerja
- Lainnya

**2.2** Seberapa sering Anda ikut rapat atau diskusi kelompok yang perlu dicatat?

- Kurang dari sekali sebulan
- 1 sampai 3 kali sebulan
- Sekali seminggu atau lebih

**2.3** Apakah Anda sekelas dengan pengembang di mata kuliah PAW, Kriptografi, atau KKS?

- Ya
- Tidak

**2.4** Perangkat apa yang Anda pakai untuk mencoba aplikasi?

- Laptop atau komputer
- Ponsel
- Tablet

**2.5** Pernahkah Anda memakai PrivateSession sebelumnya?

- Belum pernah
- Pernah

## Bagian 3. Tugas

> Buka <https://privatesession-three.vercel.app/> dan kerjakan tugas berikut secara berurutan. Tampilan aplikasi berbahasa Inggris. Pendamping tidak boleh memberi petunjuk. Jika Anda tidak menemukan caranya, lanjutkan ke tugas berikutnya.

**Tugas 1. Masuk.** Masuk dengan akun yang diberikan pendamping. Ganti kata sandi awalnya, lalu masuk kembali. Buat kata sandi baru yang **tidak** Anda pakai di tempat lain.

**Tugas 2. Buat rapat.** Buat satu rapat baru dengan judul `Rapat Kelompok Simulasi` dan kode `SIM-01`.

**Tugas 3. Simpan transkrip.** Tambahkan teks ini sebagai bagian nomor 1:

```text
Ani: Kita perlu menyelesaikan laporan minggu ini.
Budi: Saya kerjakan bab dua sampai hari Rabu.
Ani: Baik, saya periksa hari Kamis.
```

**Tugas 4. Tulis catatan rapat.** Isi ringkasan, hal penting, dan tindak lanjut dari rapat itu dengan kalimat Anda sendiri, lalu simpan.

**Tugas 5. Ambil bukti.** Pastikan catatan rapat tadi dinyatakan belum berubah sejak disimpan, lalu unduh berkas buktinya.

**Tugas 6. Cari templat.** Temukan templat agenda untuk bimbingan skripsi. Berapa menit durasinya?

**Tugas 7. Bersihkan.** Hapus rapat `Rapat Kelompok Simulasi` beserta seluruh isinya, lalu keluar dari aplikasi.

**3.1** Tugas mana yang berhasil Anda selesaikan **tanpa bantuan**? _(boleh pilih lebih dari satu)_

- Tugas 1
- Tugas 2
- Tugas 3
- Tugas 4
- Tugas 5
- Tugas 6
- Tugas 7

**3.2** Jawaban Tugas 6, dalam menit.

## Bagian 4. Kuesioner SUS

> Isi segera setelah tugas selesai. Pilih satu angka untuk setiap pernyataan, sesuai kesan pertama Anda. Jika ragu, pilih 3.
>
> 1 = Sangat tidak setuju · 2 = Tidak setuju · 3 = Ragu-ragu · 4 = Setuju · 5 = Sangat setuju

| No. | Pernyataan _(semuanya wajib, skala linier 1 sampai 5)_                              |
| --: | ----------------------------------------------------------------------------------- |
|   1 | Saya berpikir akan menggunakan sistem ini lagi.                                     |
|   2 | Saya merasa sistem ini rumit untuk digunakan.                                       |
|   3 | Saya merasa sistem ini mudah digunakan.                                             |
|   4 | Saya membutuhkan bantuan dari orang lain atau teknisi dalam menggunakan sistem ini. |
|   5 | Saya merasa fitur-fitur sistem ini berjalan dengan semestinya.                      |
|   6 | Saya merasa ada banyak hal yang tidak konsisten (tidak serasi) pada sistem ini.     |
|   7 | Saya merasa orang lain akan memahami cara menggunakan sistem ini dengan cepat.      |
|   8 | Saya merasa sistem ini membingungkan.                                               |
|   9 | Saya merasa tidak ada hambatan dalam menggunakan sistem ini.                        |
|  10 | Saya perlu membiasakan diri terlebih dahulu sebelum menggunakan sistem ini.         |

**4.1** Bagian mana yang paling membingungkan atau menghambat? _(opsional)_

---

## Lembar pendamping

Bagian ini untuk pendamping dan tidak ditampilkan kepada responden.

**Sebelum mulai**

- [ ] Akun responden sudah dibuat lewat halaman administrasi, misalnya `responden01@contoh.test`, dengan kata sandi awal acak minimal 12 karakter.
- [ ] Kode responden (`R01`, `R02`, dan seterusnya) sudah diberikan.
- [ ] Versi aplikasi sudah dicatat dan sama untuk semua responden.

**Selama tugas**, catat per responden: tugas yang selesai tanpa bantuan, tempat responden berhenti atau salah, dan bantuan yang diberikan. Jika catatan Anda berbeda dengan jawaban 3.1, pakai catatan pendamping dan tulis perbedaannya.

Kalimat yang boleh dipakai jika responden bertanya: _"Silakan coba menurut Anda sendiri dulu. Kalau tidak ketemu, lanjut ke tugas berikutnya."_

**Setelah selesai**

- [ ] Jawaban dipindahkan ke `docs/evaluasi/data/sus-respons.csv` tanpa identitas.
- [ ] Akun responden dinonaktifkan.

**Kunci:** durasi pada Tugas 6 adalah 30 menit (`Thesis consultation`).
