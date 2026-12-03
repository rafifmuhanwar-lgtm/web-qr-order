import { useState } from 'react';
import { X, Wrench, Megaphone, MessageCircle } from 'lucide-react';
import { buildWhatsappLink } from '../../services/platformService';

export function MaintenanceLockScreen({ settings, isPreview = false, onClosePreview }) {
    const waLink = buildWhatsappLink(
        settings?.helpdeskWhatsapp,
        'Halo Admin eMakan, saya ingin menanyakan info pemeliharaan sistem.'
    );

    return (
        <div className={`${isPreview ? 'fixed inset-0 z-[80]' : 'min-h-screen'} bg-slate-50 flex items-center justify-center p-4`}>
            <div className="max-w-md w-full bg-white border border-border rounded-3xl shadow-xl p-7 text-center space-y-5 animate-fade-in relative">
                {isPreview && onClosePreview && (
                    <button
                        type="button"
                        onClick={onClosePreview}
                        className="absolute top-4 right-4 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                        Tutup Preview
                    </button>
                )}

                <div className="flex flex-col items-center gap-3">
                    <img
                        src="/logo.png"
                        alt="eMakan"
                        className="w-16 h-16 rounded-2xl object-contain shadow-md border border-slate-100 bg-white p-1.5"
                    />
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Sedang Pemeliharaan Sistem</span>
                    </div>
                </div>

                <div className="space-y-2">
                    <h1 className="text-xl font-extrabold text-secondary">
                        Pemesanan Sementara Ditutup
                    </h1>
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {settings?.maintenanceMessage ||
                            'Sistem eMakan sedang dalam pemeliharaan berkala. Mohon maaf atas ketidaknyamanannya.'}
                    </p>
                </div>

                {waLink && (
                    <a
                        href={waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                    >
                        <MessageCircle className="w-4 h-4" />
                        <span>Hubungi Helpdesk eMakan</span>
                    </a>
                )}

                <p className="text-[11px] text-slate-400">
                    eMakan POS • Platform Pemesanan Restoran
                </p>
            </div>
        </div>
    );
}

export function PlatformAnnouncementOverlay({
    settings,
    audience = 'customer', // 'customer' | 'admin'
    isPreview = false,
    onClosePreview,
}) {
    const [dismissedKey, setDismissedKey] = useState(() => {
        try {
            return sessionStorage.getItem('emakan_dismissed_announcement') || '';
        } catch {
            return '';
        }
    });

    if (!isPreview && !settings?.announcementEnabled) return null;

    const target = settings?.announcementTarget || 'all';
    if (!isPreview && target !== 'all' && target !== audience) return null;

    const currentHash = `${settings?.announcementTitle || ''}_${settings?.updatedAt || ''}`;
    if (!isPreview && dismissedKey === currentHash) return null;

    const handleDismiss = () => {
        if (isPreview && onClosePreview) {
            onClosePreview();
            return;
        }
        setDismissedKey(currentHash);
        try {
            sessionStorage.setItem('emakan_dismissed_announcement', currentHash);
        } catch {
            // ignore
        }
    };

    if (settings?.announcementDisplayMode === 'banner') {
        return (
            <div className={`${isPreview ? 'fixed top-4 left-4 right-4 z-[80] max-w-xl mx-auto' : 'sticky top-0 z-40'} bg-amber-50 border-b border-amber-200 px-4 py-2.5 shadow-xs`}>
                <div className="max-w-5xl mx-auto flex items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <Megaphone className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-amber-950 truncate">
                                {settings.announcementTitle}
                            </p>
                            <p className="text-[11px] text-amber-800 line-clamp-2">
                                {settings.announcementMessage}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleDismiss}
                        className="p-1 rounded-lg hover:bg-amber-200/60 text-amber-800 shrink-0 cursor-pointer"
                        title="Tutup pengumuman"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs" onClick={handleDismiss} />
            <div className="relative bg-white rounded-3xl shadow-2xl border border-border w-full max-w-md max-h-[88vh] flex flex-col overflow-hidden animate-fade-in">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-slate-50/70">
                    <div className="flex items-center gap-2.5">
                        <img
                            src="/logo.png"
                            alt="eMakan"
                            className="w-8 h-8 rounded-xl object-contain bg-white border border-slate-200 p-0.5"
                        />
                        <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-primary block">
                                Pengumuman Resmi eMakan
                            </span>
                            <h3 className="text-sm font-bold text-secondary leading-snug">
                                {settings?.announcementTitle || 'Informasi Penting'}
                            </h3>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleDismiss}
                        className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                    {settings?.announcementMessage}
                </div>

                <div className="px-5 py-3.5 border-t border-border bg-slate-50/50 flex justify-end">
                    <button
                        type="button"
                        onClick={handleDismiss}
                        className="px-5 py-2 rounded-xl bg-secondary hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                        {isPreview ? 'Tutup Preview' : 'Saya Mengerti'}
                    </button>
                </div>
            </div>
        </div>
    );
}
