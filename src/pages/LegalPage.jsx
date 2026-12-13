import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';
import BrandLockup from '../components/ui/BrandLockup';
import {
    subscribeToPlatformSettings,
    DEFAULT_PLATFORM_SETTINGS,
    buildWhatsappLink,
} from '../services/platformService';

export default function LegalPage({ type = 'privacy' }) {
    const [platformSettings, setPlatformSettings] = useState(DEFAULT_PLATFORM_SETTINGS);
    const isPrivacy = type === 'privacy';

    useEffect(() => {
        window.scrollTo(0, 0);
        return subscribeToPlatformSettings(setPlatformSettings);
    }, [type]);

    const waUrl = buildWhatsappLink(
        platformSettings.helpdeskWhatsapp,
        'Halo Tim e makan, saya ingin menanyakan terkait Kebijakan Privasi / Syarat & Ketentuan.'
    );

    return (
        <div className="min-h-screen bg-[#FAFAFA] text-[#171717] font-sans antialiased">
            {/* Header */}
            <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-200/80">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Link to="/" className="hover:opacity-90 transition-opacity">
                        <BrandLockup size="sm" />
                    </Link>
                    <Link
                        to="/"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-black px-3 py-1.5 rounded-xl border border-neutral-200 bg-white"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Kembali ke Beranda</span>
                    </Link>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
                <div className="bg-white rounded-3xl border border-neutral-200/90 p-6 sm:p-10 shadow-xs space-y-6">
                    <div className="flex items-center gap-3 pb-5 border-b border-neutral-100">
                        <div className="w-11 h-11 rounded-2xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                            {isPrivacy ? <ShieldCheck className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-extrabold text-[#171717]">
                                {isPrivacy ? 'Kebijakan Privasi (Privacy Policy)' : 'Syarat & Ketentuan (Terms of Service)'}
                            </h1>
                            <p className="text-xs text-neutral-500 mt-0.5">
                                Berlaku untuk platform <strong>e makan</strong> (https://emakan.biz.id) • Pembaruan Terakhir: Desember 2026
                            </p>
                        </div>
                    </div>

                    {isPrivacy ? (
                        <div className="space-y-5 text-xs sm:text-sm text-neutral-700 leading-relaxed">
                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">1. Data yang Kami Kumpulkan</h2>
                                <p>
                                    Untuk menjalankan layanan Kasir POS, QR Meja, dan Pesan Antar Restoran secara akurat, kami mengumpulkan data berikut secara terbatas:
                                </p>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li><strong>Akun Merchant / Pemilik Resto:</strong> Nama, alamat email Google Sign-In, informasi profil toko, logo, banner, rekening tujuan pencairan saldo, serta daftar menu dan kategori.</li>
                                    <li><strong>Data Pelanggan Pemesan:</strong> Nama pemesan (opsional untuk Dine-In), nomor meja, rincian pesanan, titik koordinat/alamat pengantaran (khusus pesanan Delivery), serta bukti transfer (jika diunggah saat kendala pembayaran).</li>
                                    <li><strong>Data Teknis & Keamanan:</strong> Catatan transaksi pembayaran, waktu pesanan, dan penyimpanan sesi lokal browser untuk menjaga keranjang belanja tetap aman.</li>
                                </ul>
                            </section>

                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">2. Penggunaan &amp; Perlindungan Data</h2>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Data digunakan semata-mata untuk memproses pesanan pelanggan ke dapur restoran, menghitung ongkos kirim GPS, memverifikasi pembayaran QRIS, menyusun laporan omset restoran, dan memproses pencairan saldo merchant.</li>
                                    <li>Kami <strong>tidak pernah menjual, menyewakan, atau membagikan</strong> data pribadi merchant maupun pelanggan ke pihak ketiga untuk tujuan iklan.</li>
                                    <li>Seluruh data disimpan menggunakan infrastruktur cloud terenkripsi (HTTPS &amp; Supabase) dengan pemisahan akses antar toko.</li>
                                </ul>
                            </section>

                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">3. Hak Pengguna &amp; Penghapusan Data</h2>
                                <p>
                                    Pemilik restoran berhak memperbarui data toko, menghapus menu, atau mengajukan penghapusan akun/toko secara permanen melalui layanan bantuan resmi kami.
                                </p>
                            </section>
                        </div>
                    ) : (
                        <div className="space-y-5 text-xs sm:text-sm text-neutral-700 leading-relaxed">
                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">1. Ketentuan Umum Layanan</h2>
                                <p>
                                    <strong>e makan</strong> menyediakan perangkat lunak berbasis web untuk Kasir POS, pemesanan mandiri via QR Meja, dan pemesanan antar (Delivery) bagi restoran, kafe, maupun warkop. Dengan mendaftar atau bertransaksi, pengguna menyetujui syarat yang berlaku.
                                </p>
                            </section>

                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">2. Biaya Langganan &amp; Tanpa Komisi</h2>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Merchant baru mendapatkan masa uji coba gratis (Trial) sesuai kebijakan aktif platform sebelum memilih paket berlangganan flat bulanan/tahunan.</li>
                                    <li><strong>e makan tidak memungut potongan komisi persentase</strong> atas omset makanan/minuman merchant (kecuali biaya layanan transaksi apabila diaktifkan dan ditampilkan transparan saat checkout).</li>
                                </ul>
                            </section>

                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">3. Pembayaran QRIS, Tunai &amp; Pencairan Saldo (H+1)</h2>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Pembayaran QRIS Dinamis melalui platform masuk ke saldo escrow merchant dan dapat ditarik ke rekening bank/e-wallet terdaftar setelah melewati masa kliring/settlement <strong>H+1 (24 jam)</strong>.</li>
                                    <li>Pembayaran Tunai (Cash) melalui menu Kasir POS diterima langsung oleh kasir di lokasi restoran dan tidak masuk ke saldo escrow platform.</li>
                                    <li>Merchant bertanggung jawab penuh atas kelayakan makanan, harga menu, dan pemenuhan pesanan kepada pelanggan.</li>
                                </ul>
                            </section>

                            <section className="space-y-2">
                                <h2 className="font-bold text-neutral-900 text-sm sm:text-base">4. Pemeliharaan &amp; Keamanan Sistem</h2>
                                <p>
                                    Kami berhak melakukan pemeliharaan sistem berkala (*Maintenance Mode*) atau menangguhkan akun merchant apabila ditemukan pelanggaran hukum maupun penyalahgunaan sistem pembayaran.
                                </p>
                            </section>
                        </div>
                    )}

                    {/* Helpdesk Contact */}
                    <div className="pt-5 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-500">
                        <div>
                            <p className="font-bold text-neutral-800">Butuh Bantuan atau Pertanyaan?</p>
                            <p>Email: {platformSettings.helpdeskEmail || 'noreply.emakanstudio@gmail.com'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <Link
                                to={isPrivacy ? '/terms' : '/privacy'}
                                className="px-3.5 py-2 rounded-xl border border-neutral-200 hover:bg-neutral-50 font-semibold text-neutral-700"
                            >
                                {isPrivacy ? 'Baca Syarat & Ketentuan' : 'Baca Kebijakan Privasi'}
                            </Link>
                            {waUrl && (
                                <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                    WhatsApp CS
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
