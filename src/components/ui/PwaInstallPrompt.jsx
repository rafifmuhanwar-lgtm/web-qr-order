import { useState, useEffect } from 'react';
import { Download, X, Share } from 'lucide-react';

const DISMISS_KEY = 'emakan_pwa_prompt_dismissed_until';

function isDismissed() {
    try {
        const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
        return until > Date.now();
    } catch {
        return false;
    }
}

function isStandaloneMode() {
    if (typeof window === 'undefined') return true;
    return (
        window.matchMedia?.('(display-mode: standalone)').matches ||
        window.navigator?.standalone === true
    );
}

function isIosSafari() {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
    return isIos && isSafari;
}

export default function PwaInstallPrompt() {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showIosGuide, setShowIosGuide] = useState(() => !isStandaloneMode() && !isDismissed() && isIosSafari());
    const [dismissed, setDismissed] = useState(isDismissed);

    useEffect(() => {
        if (isStandaloneMode()) return undefined;

        const handleBeforeInstall = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
        };

        const handleAppInstalled = () => {
            setDeferredPrompt(null);
            setShowIosGuide(false);
            setDismissed(true);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstall);
        window.addEventListener('appinstalled', handleAppInstalled);
        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

    const handleDismiss = () => {
        setDismissed(true);
        setShowIosGuide(false);
        try {
            // Sembunyikan selama 7 hari agar tidak mengganggu
            localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
        } catch {
            // ignore
        }
    };

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        try {
            const { outcome } = await deferredPrompt.userChoice;
            if (outcome === 'accepted') {
                setDeferredPrompt(null);
                setDismissed(true);
            }
        } catch {
            // ignore
        }
    };

    if (isStandaloneMode() || dismissed) return null;
    if (!deferredPrompt && !showIosGuide) return null;

    return (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-40 animate-fade-in">
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-xl p-4 flex items-start gap-3">
                <img
                    src="/logo.png"
                    alt="e makan"
                    className="w-10 h-10 object-contain shrink-0 mt-0.5"
                />
                <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-neutral-900">
                            Install Aplikasi e makan
                        </h4>
                        <button
                            type="button"
                            onClick={handleDismiss}
                            className="p-0.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 cursor-pointer shrink-0"
                            title="Tutup"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {deferredPrompt ? (
                        <>
                            <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                                Pasang di layar utama HP/Laptop untuk akses Kasir POS lebih cepat.
                            </p>
                            <div className="mt-2.5 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleInstallClick}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-colors cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Install Sekarang</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDismiss}
                                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                                >
                                    Nanti
                                </button>
                            </div>
                        </>
                    ) : (
                        <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed">
                            Ketuk ikon <Share className="w-3 h-3 inline mx-0.5 text-blue-600" /> <b>Share</b> di Safari lalu pilih <b>Tambah ke Layar Utama</b>.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
