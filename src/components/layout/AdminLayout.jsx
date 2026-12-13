import { useState, useEffect, useRef, useMemo } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { logout } from '../../services/authService';
import { subscribeToOrders } from '../../services/orderService';
import { playNotificationSound } from '../../utils/soundUtils';
import {
    LayoutDashboard,
    UtensilsCrossed,
    FolderOpen,
    QrCode,
    Store,
    ClipboardList,
    BarChart3,
    LogOut,
    Menu,
    X,
    Settings,
    Shield,
    MessageSquare,
    Bell,
    Wallet,
    Crown,
    AlertTriangle,
    Calculator,
    Lock,
    Unlock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getSubscriptionDetails } from '../../services/subscriptionService';
import { subscribeToPlatformSettings, DEFAULT_PLATFORM_SETTINGS } from '../../services/platformService';
import { PlatformAnnouncementOverlay } from '../ui/PlatformBroadcastOverlay';
import PwaInstallPrompt from '../ui/PwaInstallPrompt';
import { isPushSupported, registerAdminFcmToken, unregisterAdminFcmToken, subscribeForegroundFcm, triggerStorePushNotification } from '../../services/fcmService';

const navItems = [
    { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', end: true },
    { to: '/admin/pos', icon: Calculator, label: 'Kasir (POS)' },
    { to: '/admin/wallet', icon: Wallet, label: 'Saldo & Penarikan' },
    { to: '/admin/subscription', icon: Crown, label: 'Langganan' },
    { to: '/admin/menu', icon: UtensilsCrossed, label: 'Menu' },
    { to: '/admin/categories', icon: FolderOpen, label: 'Kategori' },
    { to: '/admin/tables', icon: Store, label: 'Meja' },
    { to: '/admin/online-qr', icon: QrCode, label: 'QR Pesan Online' },
    { to: '/admin/orders', icon: ClipboardList, label: 'Pesanan' },
    { to: '/admin/chats', icon: MessageSquare, label: 'Live Chat' },
    { to: '/admin/reports', icon: BarChart3, label: 'Laporan' },
    { to: '/admin/settings', icon: Settings, label: 'Pengaturan' },
];

const pageNameMap = {
    '/admin': 'Dashboard Utama',
    '/admin/pos': 'Kasir (POS)',
    '/admin/wallet': 'Saldo & Penarikan',
    '/admin/subscription': 'Langganan',
    '/admin/menu': 'Menu',
    '/admin/categories': 'Kategori',
    '/admin/tables': 'Meja Resto',
    '/admin/online-qr': 'QR Online',
    '/admin/orders': 'Pesanan',
    '/admin/chats': 'Live Chat',
    '/admin/reports': 'Laporan',
    '/admin/settings': 'Pengaturan',
};

const OWNER_RESTRICTED_PATHS = [
    '/admin/wallet',
    '/admin/subscription',
    '/admin/reports',
    '/admin/settings',
];

export default function AdminLayout() {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);
    const [platformSettings, setPlatformSettings] = useState(DEFAULT_PLATFORM_SETTINGS);
    const [pinInput, setPinInput] = useState('');
    const [unlockNonce, setUnlockNonce] = useState(0);
    const [pushStatus, setPushStatus] = useState(() =>
        typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
    );
    const [enablingPush, setEnablingPush] = useState(false);
    const [pushDisabledLocal, setPushDisabledLocal] = useState(() => {
        try {
            return localStorage.getItem('emakan_fcm_disabled') === '1';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        return subscribeToPlatformSettings(setPlatformSettings);
    }, []);
    const { user, userData, storeData, storeId } = useAuth();

    // Auto-sync FCM token silently if permission already granted and not opted out locally
    useEffect(() => {
        if (!storeId || !isPushSupported() || Notification.permission !== 'granted' || pushDisabledLocal) return undefined;
        registerAdminFcmToken(storeId, false).catch(() => {});

        let cleanup = () => {};
        subscribeForegroundFcm(async (payload) => {
            const title = payload?.notification?.title || 'e makan';
            const body = payload?.notification?.body || 'Ada pembaruan baru.';
            const targetUrl = payload?.data?.url || '/admin/orders';
            const tag = payload?.data?.tag || `emakan-${Date.now()}`;

            playNotificationSound();
            toast(`${title}\n${body}`, { duration: 4500 });

            try {
                const regs = await navigator.serviceWorker.getRegistrations();
                const reg =
                    regs.find((r) => r.active?.scriptURL?.includes('firebase-messaging-sw.js')) ||
                    (await navigator.serviceWorker.ready);
                if (reg?.showNotification) {
                    await reg.showNotification(title, {
                        body,
                        icon: '/icon-192.png',
                        badge: '/icon-192.png',
                        tag,
                        renotify: true,
                        vibrate: [200, 100, 200],
                        data: { url: targetUrl },
                    });
                }
            } catch {
                // non-blocking
            }
        }).then((unsub) => {
            cleanup = unsub;
        });

        return () => cleanup();
    }, [storeId, pushStatus, pushDisabledLocal]);

    const handleEnablePush = async () => {
        if (!storeId || enablingPush) return;
        setEnablingPush(true);
        const toastId = toast.loading('Mengaktifkan Notifikasi Push...');
        try {
            try {
                localStorage.removeItem('emakan_fcm_disabled');
            } catch {
                // ignore
            }
            setPushDisabledLocal(false);
            const token = await registerAdminFcmToken(storeId, true);
            setPushStatus(Notification.permission);
            if (token) {
                const pushRes = await triggerStorePushNotification({
                    storeId,
                    title: '🔔 Notifikasi Push e makan Aktif!',
                    body: 'Perangkat ini siap menerima notifikasi pesanan masuk meski aplikasi ditutup.',
                    url: '/admin/orders',
                });
                if (pushRes?.sent > 0) {
                    toast.success(`Notif Push terkirim ke ${pushRes.sent} perangkat!`, { id: toastId });
                } else {
                    toast.error(pushRes?.reason || pushRes?.error || 'Token tersimpan, tapi push gagal terkirim', { id: toastId });
                }
            } else {
                toast.error('Gagal mendapatkan token perangkat', { id: toastId });
            }
        } catch (err) {
            setPushStatus(Notification.permission);
            toast.error(err?.message || 'Gagal mengaktifkan notifikasi', { id: toastId });
        } finally {
            setEnablingPush(false);
        }
    };

    const handleDisablePush = async () => {
        if (!storeId || enablingPush) return;
        setEnablingPush(true);
        const toastId = toast.loading('Menonaktifkan Notifikasi di HP ini...');
        try {
            await unregisterAdminFcmToken(storeId);
            try {
                localStorage.setItem('emakan_fcm_disabled', '1');
            } catch {
                // ignore
            }
            setPushDisabledLocal(true);
            toast.success('Notifikasi Push dimatikan untuk perangkat ini', { id: toastId });
        } catch {
            toast.error('Gagal menonaktifkan notifikasi', { id: toastId });
        } finally {
            setEnablingPush(false);
        }
    };
    const navigate = useNavigate();
    const location = useLocation();
    const storeName = storeData?.name || 'Admin Panel';
    const isMaster = user?.email === 'rafif.muh.anwar@gmail.com' || userData?.role === 'master_admin';

    const subscription = storeData ? getSubscriptionDetails(storeData) : null;

    const isInitialLoad = useRef(true);
    const knownOrderIds = useRef(new Set());

    const ownerUnlocked = useMemo(() => {
        void unlockNonce;
        if (!storeId) return false;
        try {
            return sessionStorage.getItem(`emakan_owner_unlocked_${storeId}`) === 'true';
        } catch {
            return false;
        }
    }, [storeId, unlockNonce]);

    const isStaffLockActive = Boolean(storeData?.staffModeEnabled && storeData?.ownerPin && !ownerUnlocked);
    const isCurrentRouteRestricted = isStaffLockActive && OWNER_RESTRICTED_PATHS.includes(location.pathname);

    const handleUnlockOwnerPin = (e) => {
        e.preventDefault();
        if (pinInput === String(storeData?.ownerPin)) {
            setPinInput('');
            try {
                sessionStorage.setItem(`emakan_owner_unlocked_${storeId}`, 'true');
            } catch {
                // ignore
            }
            setUnlockNonce((n) => n + 1);
            toast.success('Akses Owner dibuka');
        } else {
            setPinInput('');
            toast.error('PIN Owner salah!');
        }
    };

    const handleRelockStaffMode = () => {
        try {
            sessionStorage.removeItem(`emakan_owner_unlocked_${storeId}`);
        } catch {
            // ignore
        }
        setUnlockNonce((n) => n + 1);
        toast.success('Mode Staf Kasir dikunci kembali');
    };

    // Real-time Order Notification System across ALL admin pages
    useEffect(() => {
        if (!storeId) return;

        const unsubscribe = subscribeToOrders(
            storeId,
            (orders) => {
                const foodOrders = orders.filter(
                    (o) => o.orderType !== 'customer_chat' && 
                           o.orderType !== 'inquiry' && 
                           o.status !== 'waiting_payment' && 
                           o.paymentStatus === 'paid'
                );
                const pendingOrders = foodOrders.filter((o) => o.status === 'pending');
                setPendingCount(pendingOrders.length);

                // Initial snapshot: record existing paid IDs without triggering alerts
                if (isInitialLoad.current) {
                    knownOrderIds.current = new Set(
                        orders.filter((o) => o.paymentStatus === 'paid').map((o) => o.id)
                    );
                    isInitialLoad.current = false;
                    return;
                }

                // Detect newly arrived paid orders
                const newOrders = orders.filter(
                    (o) => !knownOrderIds.current.has(o.id) && 
                           o.paymentStatus === 'paid' && 
                           o.status !== 'waiting_payment'
                );
                if (newOrders.length > 0) {
                    newOrders.forEach((newOrd) => {
                        knownOrderIds.current.add(newOrd.id);

                        if (newOrd.orderType === 'customer_chat' || newOrd.orderType === 'inquiry') {
                            return;
                        }

                        // 1. Play crystal-clear chime sound
                        playNotificationSound();

                        // 2. Identify active page name
                        const activePage = pageNameMap[location.pathname] || 'Dashboard Admin';
                        const sourceDesc = newOrd.tableNumber
                            ? `Meja #${newOrd.tableNumber}`
                            : newOrd.orderType === 'delivery'
                                ? 'Delivery Antar ke Rumah'
                                : 'Take Away (Bungkus)';
                        const formattedPrice = new Intl.NumberFormat('id-ID', {
                            style: 'currency',
                            currency: 'IDR',
                            minimumFractionDigits: 0,
                        }).format(newOrd.totalPrice || 0);

                        // 3. Display interactive real-time toast
                        toast.custom(
                            (t) => (
                                <div
                                    className={`${
                                        t.visible ? 'animate-enter' : 'animate-leave'
                                    } max-w-md w-full bg-white shadow-2xl rounded-2xl pointer-events-auto flex ring-1 ring-black/5 p-4 border-l-4 border-primary`}
                                >
                                    <div className="flex-1 w-0">
                                        <div className="flex items-start gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                                                <Bell className="w-5 h-5 text-primary animate-pulse" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                                        Pesanan Masuk • {activePage}
                                                    </span>
                                                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200">
                                                        QRIS Lunas
                                                    </span>
                                                </div>
                                                <p className="text-sm font-bold text-secondary mt-1 truncate">
                                                    {sourceDesc} • {newOrd.customerName || 'Pelanggan'}
                                                </p>
                                                <p className="text-xs text-primary font-extrabold mt-0.5">
                                                    {formattedPrice}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center border-l border-slate-100 ml-3 pl-3">
                                        <button
                                            onClick={() => {
                                                toast.dismiss(t.id);
                                                navigate('/admin/orders');
                                            }}
                                            className="px-3 py-1.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap"
                                        >
                                            Lihat
                                        </button>
                                    </div>
                                </div>
                            ),
                            { duration: 8000 }
                        );
                    });
                }
            },
            (error) => {
                console.error('Admin order sync error:', error);
            }
        );

        return () => unsubscribe();
    }, [storeId, location.pathname, navigate]);

    // Update document title dynamically
    useEffect(() => {
        if (pendingCount > 0) {
            document.title = `(${pendingCount}) 🔔 Pesanan Baru! - ${storeName}`;
        } else {
            document.title = `${storeName} - eMakan POS`;
        }
    }, [pendingCount, storeName]);

    const handleLogout = async () => {
        if (window.__emakanSettingsDirty) {
            const ok = window.confirm('Pengaturan toko belum disimpan! Yakin ingin keluar tanpa menyimpan?');
            if (!ok) return;
        }
        try {
            await logout();
            toast.success('Berhasil keluar');
            navigate('/admin/login');
        } catch {
            toast.error('Gagal keluar');
        }
    };

    return (
        <div className="min-h-screen bg-slate-50">
            {/* Mobile Header */}
            <header className="lg:hidden fixed top-0 left-0 right-0 z-40 glass border-b border-border">
                <div className="flex items-center justify-between px-4 h-14">
                    <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer">
                        <Menu className="w-5 h-5 text-slate-700" />
                    </button>
                    <div className="flex items-center gap-2">
                        <img src="/logo.png" className="w-7 h-7 object-contain" alt="e makan" />
                        <span className="font-bold text-secondary truncate max-w-[160px]">{storeName}</span>
                    </div>
                    <button
                        onClick={() => navigate('/admin/orders')}
                        className="relative p-2 rounded-lg hover:bg-slate-100 cursor-pointer text-slate-700"
                        title="Daftar Pesanan"
                    >
                        <Bell className="w-5 h-5" />
                        {pendingCount > 0 && (
                            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary animate-ping" />
                        )}
                    </button>
                </div>
            </header>

            {/* Sidebar Overlay */}
            {sidebarOpen && (
                <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setSidebarOpen(false)}>
                    <div className="absolute inset-0 bg-black/50" />
                </div>
            )}

            {/* Sidebar */}
            <aside className={`
        fixed inset-y-0 left-0 z-50 w-64 bg-secondary flex flex-col justify-between
        transform transition-transform duration-300 ease-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:translate-x-0
      `}>
                {/* Brand Header */}
                <div className="flex items-start justify-between gap-2 p-5 border-b border-white/10 shrink-0">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                        <img src="/logo.png" className="w-10 h-10 object-contain shrink-0 mt-0.5" alt="e makan" />
                        <div className="min-w-0 flex-1">
                            <h1 className="text-white font-bold text-base leading-snug break-words whitespace-normal">{storeName}</h1>
                            <p className="text-orange-400 font-semibold text-[10px] tracking-wider uppercase mt-0.5">e makan • RESTO &amp; MORE</p>
                        </div>
                    </div>
                    <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0">
                        <X className="w-5 h-5 text-white" />
                    </button>
                </div>

                {/* Navigation Items (Scrollable when screen height is small) */}
                <nav className="p-3 space-y-1 flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                    {isMaster && (
                        <div className="mb-2 pb-2 border-b border-white/10">
                            <NavLink
                                to="/master-portal"
                                onClick={() => setSidebarOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500/20 to-purple-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition-all shadow-md group"
                            >
                                <Shield className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform shrink-0" />
                                <span className="truncate">Portal Master Admin</span>
                                <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 shrink-0">
                                    PRO
                                </span>
                            </NavLink>
                        </div>
                    )}
                    {navItems.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.end}
                            onClick={(e) => {
                                if (window.__emakanSettingsDirty && location.pathname === '/admin/settings' && item.to !== '/admin/settings') {
                                    const ok = window.confirm('Pengaturan toko belum disimpan! Yakin ingin pindah halaman tanpa menyimpan?');
                                    if (!ok) {
                                        e.preventDefault();
                                        return;
                                    }
                                }
                                setSidebarOpen(false);
                            }}
                            className={({ isActive }) => `
                flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium
                transition-all duration-200
                ${isActive
                                    ? 'bg-primary text-white shadow-md shadow-primary/30'
                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                }
              `}
                        >
                            <item.icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                            {item.to === '/admin/orders' && pendingCount > 0 && (
                                <span className="ml-auto px-2 py-0.5 text-[10px] font-extrabold rounded-full bg-primary text-white animate-pulse shadow-sm">
                                    {pendingCount}
                                </span>
                            )}
                            {isStaffLockActive && OWNER_RESTRICTED_PATHS.includes(item.to) && (
                                <Lock className="w-3.5 h-3.5 ml-auto text-slate-400 shrink-0" />
                            )}
                        </NavLink>
                    ))}
                </nav>

                {/* User Profile & Logout Footer */}
                <div className="p-3 border-t border-white/10 bg-secondary shrink-0">
                    <div className="px-3 py-1.5 mb-1 bg-white/5 rounded-xl border border-white/5">
                        <p className="text-white text-xs font-semibold truncate" title={user?.email}>{user?.email}</p>
                        <p className="text-slate-400 text-[10px]">Administrator</p>
                    </div>
                    {isPushSupported() && (
                        <div className="mb-2 space-y-1.5">
                            <button
                                type="button"
                                onClick={handleEnablePush}
                                disabled={enablingPush}
                                className={`flex items-center gap-2 w-full px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                    pushStatus === 'granted' && !pushDisabledLocal
                                        ? 'text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20'
                                        : 'text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border-sky-500/20'
                                }`}
                            >
                                <Bell className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                    {enablingPush
                                        ? 'Memproses...'
                                        : pushStatus === 'granted' && !pushDisabledLocal
                                        ? 'Notif Push Aktif (Test)'
                                        : 'Aktifkan Notif Push'}
                                </span>
                            </button>
                            {pushStatus === 'granted' && !pushDisabledLocal && (
                                <button
                                    type="button"
                                    onClick={handleDisablePush}
                                    disabled={enablingPush}
                                    className="flex items-center justify-center w-full px-2.5 py-1 rounded-lg text-[10px] font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                >
                                    Matikan Notif di HP Ini
                                </button>
                            )}
                        </div>
                    )}
                    {storeData?.staffModeEnabled && storeData?.ownerPin && ownerUnlocked && (
                        <button
                            type="button"
                            onClick={handleRelockStaffMode}
                            className="flex items-center gap-2 w-full px-3 py-2 mb-2 rounded-xl text-xs font-semibold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-colors cursor-pointer"
                        >
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>Kunci Mode Staf</span>
                        </button>
                    )}
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-xs font-semibold
              text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Keluar</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="lg:ml-64 pt-14 lg:pt-0 min-h-screen">
                <PlatformAnnouncementOverlay settings={platformSettings} audience="admin" />
                <div className="p-4 lg:p-8">
                    {storeData?.approvalStatus === 'pending_approval' && (
                        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <h4 className="text-xs font-bold uppercase tracking-wider">
                                    Akun Merchant Menunggu Persetujuan Master Admin
                                </h4>
                                <p className="text-xs mt-0.5 opacity-90">
                                    Anda sudah dapat mengatur menu, kategori, dan meja. Pemesanan QR pelanggan akan aktif setelah akun Anda disetujui oleh Master Admin eMakan.
                                </p>
                            </div>
                        </div>
                    )}
                    {/* SaaS Alert Banner */}
                    {subscription && (subscription.status === 'expired' || subscription.status === 'past_due' || subscription.isExpiringSoon) && location.pathname !== '/admin/subscription' && (
                        <div className={`mb-6 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
                            subscription.status === 'expired'
                                ? 'bg-rose-50 border-rose-200 text-rose-900'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}>
                            <div className="flex items-start gap-3">
                                <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${
                                    subscription.status === 'expired' ? 'text-rose-600' : 'text-amber-600'
                                }`} />
                                <div>
                                    <h4 className="text-xs font-bold uppercase tracking-wider">
                                        {subscription.status === 'expired'
                                            ? 'Masa Aktif Langganan Toko Berakhir'
                                            : subscription.status === 'past_due'
                                            ? 'Masa Tenggang Langganan (Grace Period)'
                                            : `Langganan Segera Berakhir (${subscription.remainingDays} Hari Lagi)`}
                                    </h4>
                                    <p className="text-xs mt-0.5 opacity-90">
                                        {subscription.status === 'expired'
                                            ? 'Pemesanan QR Meja & Online pelanggan dinonaktifkan sementara. Perpanjang sekarang agar resto kembali online normal.'
                                            : 'Perpanjang langganan (Rp 150.000 / bulan) agar operasional restoran & kasir tidak terhenti.'}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => navigate('/admin/subscription')}
                                className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer shadow-sm transition-all ${
                                    subscription.status === 'expired'
                                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                        : 'bg-amber-600 hover:bg-amber-700 text-white'
                                }`}
                            >
                                Perpanjang Sekarang
                            </button>
                        </div>
                    )}
                    {isCurrentRouteRestricted ? (
                        <div className="min-h-[65vh] flex items-center justify-center p-4">
                            <div className="max-w-sm w-full bg-white border border-border rounded-2xl p-6 shadow-sm text-center space-y-4">
                                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-secondary flex items-center justify-center mx-auto">
                                    <Lock className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-secondary">Halaman Khusus Owner</h3>
                                    <p className="text-xs text-slate-500 mt-1">
                                        Masukkan PIN Owner untuk membuka {pageNameMap[location.pathname] || 'halaman ini'}.
                                    </p>
                                </div>
                                <form onSubmit={handleUnlockOwnerPin} className="space-y-3">
                                    <input
                                        type="password"
                                        inputMode="numeric"
                                        maxLength={6}
                                        value={pinInput}
                                        onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, ''))}
                                        placeholder="••••••"
                                        autoFocus
                                        required
                                        className="w-full px-4 py-2.5 rounded-xl border border-border text-center text-lg font-mono tracking-[0.4em] outline-none focus:border-primary"
                                    />
                                    <button
                                        type="submit"
                                        className="w-full py-2.5 rounded-xl bg-secondary hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <Unlock className="w-3.5 h-3.5" />
                                        <span>Buka Akses Owner</span>
                                    </button>
                                </form>
                            </div>
                        </div>
                    ) : (
                        <Outlet />
                    )}
                </div>
            </main>
            <PwaInstallPrompt />
        </div>
    );
}
