import { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../config/supabase';
import { getMenusByStore } from '../../services/menuService';
import { getCategoriesByStore } from '../../services/categoryService';
import { getTablesByStore } from '../../services/tableService';
import { getStore, updateStore, validateStoreVoucher, incrementVoucherUsage } from '../../services/storeService';
import { createOrder, deleteOrder, updateOrderStatus } from '../../services/orderService';
import { getPayhookConfig } from '../../services/payhookService';
import { generateDynamicQris, generateUniqueAmount, MASTER_QRIS_STATIC } from '../../utils/qrisUtils';
import { downloadReceiptPNG } from '../../utils/receiptGenerator';
import { playNotificationSound } from '../../utils/soundUtils';
import { QRCodeSVG } from 'qrcode.react';
import {
    Search,
    Plus,
    Minus,
    Trash2,
    UtensilsCrossed,
    ShoppingBag,
    Banknote,
    QrCode,
    CheckCircle2,
    Download,
    X,
    Clock,
    Copy,
    Sparkles,
    RefreshCw,
    Flame,
    Package,
    ChefHat,
} from 'lucide-react';
import Spinner from '../../components/ui/Spinner';
import Button from '../../components/ui/Button';
import toast from 'react-hot-toast';

export default function PosPage() {
    const { storeId, storeData } = useAuth();
    const [loading, setLoading] = useState(true);
    const [menus, setMenus] = useState([]);
    const [categories, setCategories] = useState([]);
    const [tables, setTables] = useState([]);
    const [storeMeta, setStoreMeta] = useState({ menuMeta: {}, vouchers: [], shifts: [] });

    // Shift / Closing Kasir State
    const [shiftModalOpen, setShiftModalOpen] = useState(false);
    const [shiftCashierName, setShiftCashierName] = useState('');
    const [openingCashInput, setOpeningCashInput] = useState('0');
    const [actualCashInput, setActualCashInput] = useState('');
    const [shiftNotesInput, setShiftNotesInput] = useState('');
    const [shiftStats, setShiftStats] = useState({ cashSales: 0, qrisSales: 0, orderCount: 0 });
    const [savingShift, setSavingShift] = useState(false);

    // POS Browser Filters
    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState('all');

    // POS Cart & Order State
    const [cart, setCart] = useState([]);
    const [orderType, setOrderType] = useState('take_away'); // 'take_away' | 'dine_in'
    const [selectedTable, setSelectedTable] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [autoCompleteOrder, setAutoCompleteOrder] = useState(false);

    // Promo Voucher
    const [promoInput, setPromoInput] = useState('');
    const [appliedVoucher, setAppliedVoucher] = useState(null);

    // Variant Picker Modal
    const [variantModalMenu, setVariantModalMenu] = useState(null);
    const [selectedVariants, setSelectedVariants] = useState({});
    const [variantNotes, setVariantNotes] = useState('');

    // Cash Payment Modal
    const [cashModalOpen, setCashModalOpen] = useState(false);
    const [cashReceived, setCashReceived] = useState('');
    const [submittingCash, setSubmittingCash] = useState(false);

    // QRIS Payment Modal
    const [qrisModalOpen, setQrisModalOpen] = useState(false);
    const [qrisPayload, setQrisPayload] = useState('');
    const [activeOrderId, setActiveOrderId] = useState(null);
    const [pendingQrisPayload, setPendingQrisPayload] = useState(null);
    const [qrisSecondsLeft, setQrisSecondsLeft] = useState(900);
    const [qrisExpired, setQrisExpired] = useState(false);
    const [checkingQris, setCheckingQris] = useState(false);
    const [submittingQris, setSubmittingQris] = useState(false);

    // Completed Receipt Modal
    const [completedOrder, setCompletedOrder] = useState(null);

    const loadPosData = useCallback(async () => {
        if (!storeId) return;
        try {
            const [menuList, catList, tableList, storeInfo] = await Promise.all([
                getMenusByStore(storeId),
                getCategoriesByStore(storeId),
                getTablesByStore(storeId),
                getStore(storeId),
            ]);
            setMenus(menuList || []);
            setCategories(catList || []);
            setTables(tableList || []);
            if (storeInfo) {
                setStoreMeta({
                    menuMeta: storeInfo.menuMeta || {},
                    vouchers: Array.isArray(storeInfo.vouchers) ? storeInfo.vouchers : [],
                    shifts: Array.isArray(storeInfo.shifts) ? storeInfo.shifts : [],
                });
            }
        } catch {
            toast.error('Gagal memuat data kasir');
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        loadPosData();
    }, [loadPosData]);

    const formatPrice = (price) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
        }).format(price || 0);

    const filteredMenus = useMemo(() => {
        return menus.filter((m) => {
            const matchCat = activeCategory === 'all' || m.categoryId === activeCategory;
            const matchSearch = m.name.toLowerCase().includes(search.toLowerCase());
            return matchCat && matchSearch;
        });
    }, [menus, activeCategory, search]);

    const subtotal = useMemo(
        () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
        [cart]
    );

    const discountAmount = useMemo(() => {
        if (!appliedVoucher) return 0;
        if (subtotal < (Number(appliedVoucher.minOrder) || 0)) return 0;
        if (appliedVoucher.type === 'percent') {
            return Math.min(subtotal, Math.round((subtotal * Number(appliedVoucher.value)) / 100));
        }
        return Math.min(subtotal, Number(appliedVoucher.value) || 0);
    }, [appliedVoucher, subtotal]);

    const finalTotal = useMemo(
        () => Math.max(0, subtotal - discountAmount),
        [subtotal, discountAmount]
    );

    const handleMenuClick = (menu) => {
        if (menu.isAvailable === false) {
            toast.error('Menu sedang ditandai HABIS');
            return;
        }
        const meta = storeMeta.menuMeta?.[menu.id] || {};
        const variants = Array.isArray(meta.variants) ? meta.variants : [];
        if (variants.length > 0) {
            setVariantModalMenu(menu);
            setSelectedVariants({});
            setVariantNotes('');
            return;
        }
        addDirectToCart(menu);
    };

    const addDirectToCart = (menu) => {
        setCart((prev) => {
            const existing = prev.find((i) => i.id === menu.id);
            if (existing) {
                return prev.map((i) => (i.id === menu.id ? { ...i, quantity: i.quantity + 1 } : i));
            }
            return [
                ...prev,
                {
                    id: menu.id,
                    menuId: menu.id,
                    name: menu.name,
                    price: Number(menu.price) || 0,
                    quantity: 1,
                    notes: '',
                },
            ];
        });
    };

    const toggleVariantOption = (group, option) => {
        setSelectedVariants((prev) => {
            const current = prev[group.id] || [];
            if (group.required) {
                return { ...prev, [group.id]: [option] };
            }
            const exists = current.some((o) => o.id === option.id);
            return {
                ...prev,
                [group.id]: exists ? current.filter((o) => o.id !== option.id) : [...current, option],
            };
        });
    };

    const variantExtraPrice = useMemo(
        () =>
            Object.values(selectedVariants)
                .flat()
                .reduce((s, o) => s + (Number(o.price) || 0), 0),
        [selectedVariants]
    );

    const handleConfirmVariantAdd = () => {
        if (!variantModalMenu) return;
        const meta = storeMeta.menuMeta?.[variantModalMenu.id] || {};
        const variants = Array.isArray(meta.variants) ? meta.variants : [];
        for (const group of variants) {
            if (group.required && (!selectedVariants[group.id] || selectedVariants[group.id].length === 0)) {
                toast.error(`Silakan pilih ${group.name}`);
                return;
            }
        }
        const chosen = Object.values(selectedVariants).flat();
        const optIds = chosen.map((o) => o.id).sort();
        const itemId = optIds.length > 0 ? `${variantModalMenu.id}__${optIds.join('_')}` : variantModalMenu.id;
        const suffix = chosen.length > 0 ? ` (${chosen.map((o) => o.name).join(', ')})` : '';
        const finalName = `${variantModalMenu.name}${suffix}`;
        const finalPrice = (Number(variantModalMenu.price) || 0) + variantExtraPrice;

        setCart((prev) => {
            const existing = prev.find((i) => i.id === itemId);
            if (existing) {
                return prev.map((i) =>
                    i.id === itemId
                        ? { ...i, quantity: i.quantity + 1, notes: variantNotes || i.notes }
                        : i
                );
            }
            return [
                ...prev,
                {
                    id: itemId,
                    menuId: variantModalMenu.id,
                    name: finalName,
                    price: finalPrice,
                    quantity: 1,
                    notes: variantNotes,
                },
            ];
        });
        setVariantModalMenu(null);
    };

    const updateCartQty = (id, delta) => {
        setCart((prev) =>
            prev
                .map((i) => (i.id === id ? { ...i, quantity: i.quantity + delta } : i))
                .filter((i) => i.quantity > 0)
        );
    };

    const handleApplyPromo = () => {
        const res = validateStoreVoucher(storeMeta.vouchers, promoInput, subtotal);
        if (!res.valid) {
            toast.error(res.message);
            return;
        }
        setAppliedVoucher(res.voucher);
        toast.success(`Voucher ${res.voucher.code} diterapkan`);
    };

    const resetTransaction = () => {
        setCart([]);
        setCustomerName('');
        setSelectedTable('');
        setAppliedVoucher(null);
        setPromoInput('');
        setCashReceived('');
        setCompletedOrder(null);
    };

    const buildBaseOrderPayload = () => {
        const tableLabel = orderType === 'dine_in' && selectedTable ? selectedTable : null;
        const voucherNote = appliedVoucher ? `[Voucher ${appliedVoucher.code}: -${formatPrice(discountAmount)}]` : '';
        const itemNotes = cart.map((i) => (i.notes ? `${i.name}: ${i.notes}` : '')).filter(Boolean).join(' | ');
        const combinedNotes = [voucherNote, itemNotes].filter(Boolean).join(' ');

        return {
            storeId,
            tableId: tableLabel,
            tableNumber: tableLabel ? String(tableLabel) : null,
            customerName:
                customerName.trim() ||
                (tableLabel ? `Tamu Meja ${tableLabel}` : 'Pelanggan Kasir'),
            items: cart.map((i) => ({
                menuId: i.menuId || i.id,
                name: i.name,
                price: i.price,
                quantity: i.quantity,
                notes: i.notes || '',
            })),
            baseTotal: finalTotal,
            totalPrice: finalTotal,
            notes: combinedNotes,
            userNotes: combinedNotes,
            orderType,
        };
    };

    // A. CASH PAYMENT FLOW
    const openCashModal = () => {
        if (cart.length === 0) {
            toast.error('Keranjang kasir masih kosong');
            return;
        }
        if (orderType === 'dine_in' && !selectedTable) {
            toast.error('Pilih nomor meja terlebih dahulu');
            return;
        }
        setCashReceived(String(finalTotal));
        setCashModalOpen(true);
    };

    const cashChange = useMemo(() => {
        const paid = parseInt(cashReceived, 10) || 0;
        return paid - finalTotal;
    }, [cashReceived, finalTotal]);

    const handleConfirmCashPayment = async (e) => {
        e.preventDefault();
        const paid = parseInt(cashReceived, 10) || 0;
        if (paid < finalTotal) {
            toast.error('Nominal uang diterima kurang dari total tagihan');
            return;
        }
        setSubmittingCash(true);
        try {
            const basePayload = buildBaseOrderPayload();
            const orderPayload = {
                ...basePayload,
                paymentMethod: 'cash',
                paymentStatus: 'paid',
                status: autoCompleteOrder ? 'completed' : 'pending',
                amountPaid: paid,
                changeAmount: paid - finalTotal,
            };
            const orderId = await createOrder(orderPayload);
            if (appliedVoucher?.code) {
                incrementVoucherUsage(storeId, appliedVoucher.code);
            }
            playNotificationSound();
            setCashModalOpen(false);
            setCompletedOrder({
                ...orderPayload,
                id: orderId,
                createdAt: new Date().toISOString(),
            });
            toast.success('Transaksi Tunai berhasil dicatat!');
        } catch (err) {
            console.error(err);
            toast.error('Gagal menyimpan transaksi tunai');
        } finally {
            setSubmittingCash(false);
        }
    };

    // B. QRIS PLATFORM PAYMENT FLOW
    const handleStartQrisPayment = async () => {
        if (cart.length === 0) {
            toast.error('Keranjang kasir masih kosong');
            return;
        }
        if (orderType === 'dine_in' && !selectedTable) {
            toast.error('Pilih nomor meja terlebih dahulu');
            return;
        }
        if (finalTotal <= 0) {
            toast.error('Total tagihan Rp 0, gunakan pembayaran tunai');
            return;
        }

        const payhookCfg = getPayhookConfig();
        let uniqueCode = 0;
        let payAmount = finalTotal;

        if (payhookCfg?.useUniqueCode !== false) {
            const uniqueInfo = generateUniqueAmount(finalTotal, `${storeId}_pos_${Date.now()}`);
            uniqueCode = uniqueInfo.uniqueCode;
            payAmount = uniqueInfo.totalAmount;
        }

        const basePayload = buildBaseOrderPayload();
        const orderPayload = {
            ...basePayload,
            uniqueCode,
            payAmount,
            paymentMethod: 'qris',
            paymentStatus: 'unpaid',
            status: 'waiting_payment',
        };

        const rawStatic = payhookCfg?.rawStaticQris || MASTER_QRIS_STATIC;
        const dynamicCode = generateDynamicQris(rawStatic, payAmount);

        setSubmittingQris(true);
        try {
            const orderId = await createOrder(orderPayload);
            setQrisPayload(dynamicCode);
            setActiveOrderId(orderId);
            setPendingQrisPayload({ ...orderPayload, id: orderId });
            setQrisSecondsLeft(900);
            setQrisExpired(false);
            setQrisModalOpen(true);
        } catch {
            toast.error('Gagal membuat kode QRIS');
        } finally {
            setSubmittingQris(false);
        }
    };

    const handleQrisPaidSuccess = useCallback(
        async (orderId) => {
            if (!orderId) return;
            if (autoCompleteOrder) {
                await updateOrderStatus(orderId, 'completed').catch(() => {});
            }
            if (appliedVoucher?.code) {
                incrementVoucherUsage(storeId, appliedVoucher.code);
            }
            playNotificationSound();
            setQrisModalOpen(false);
            setCompletedOrder({
                ...(pendingQrisPayload || {}),
                id: orderId,
                paymentStatus: 'paid',
                status: autoCompleteOrder ? 'completed' : 'pending',
                createdAt: new Date().toISOString(),
            });
            setActiveOrderId(null);
            toast.success('Pembayaran QRIS Lunas!');
        },
        [autoCompleteOrder, pendingQrisPayload, storeId, appliedVoucher]
    );

    // 15-Min QRIS Countdown
    useEffect(() => {
        if (!qrisModalOpen || qrisExpired) return undefined;
        const timer = setInterval(() => {
            setQrisSecondsLeft((prev) => {
                if (prev <= 1) {
                    setQrisExpired(true);
                    if (activeOrderId) deleteOrder(activeOrderId, storeId).catch(() => {});
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [qrisModalOpen, qrisExpired, activeOrderId, storeId]);

    // 3-Layer Real-time QRIS Listener
    useEffect(() => {
        if (!activeOrderId || !qrisModalOpen || qrisExpired) return undefined;
        let mounted = true;

        const broadcastChannel = supabase
            .channel(`pos-sync-${activeOrderId}`)
            .on('broadcast', { event: 'order_change' }, (e) => {
                if (e.payload?.orderId === activeOrderId && e.payload?.paymentStatus === 'paid') {
                    if (mounted) handleQrisPaidSuccess(activeOrderId);
                }
            })
            .subscribe();

        const postgresChannel = supabase
            .channel(`pos-pg-${activeOrderId}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${activeOrderId}` },
                (payload) => {
                    if (payload.new?.paymentStatus === 'paid' && mounted) {
                        handleQrisPaidSuccess(activeOrderId);
                    }
                }
            )
            .subscribe();

        const poll = setInterval(async () => {
            try {
                const { data } = await supabase
                    .from('orders')
                    .select('id, paymentStatus')
                    .eq('id', activeOrderId)
                    .single();
                if (data?.paymentStatus === 'paid' && mounted) {
                    handleQrisPaidSuccess(activeOrderId);
                }
            } catch {
                // ignore
            }
        }, 1500);

        return () => {
            mounted = false;
            clearInterval(poll);
            supabase.removeChannel(broadcastChannel);
            supabase.removeChannel(postgresChannel);
        };
    }, [activeOrderId, qrisModalOpen, qrisExpired, handleQrisPaidSuccess]);

    const handleCancelQris = async () => {
        const targetId = activeOrderId;
        setQrisModalOpen(false);
        setActiveOrderId(null);
        setPendingQrisPayload(null);
        if (targetId) {
            await deleteOrder(targetId, storeId).catch(() => {});
        }
    };

    const handleManualCheckQris = async () => {
        if (!activeOrderId || checkingQris) return;
        setCheckingQris(true);
        try {
            const { data } = await supabase
                .from('orders')
                .select('id, paymentStatus')
                .eq('id', activeOrderId)
                .single();
            if (data?.paymentStatus === 'paid') {
                handleQrisPaidSuccess(data.id);
            } else {
                toast('Pembayaran belum terdeteksi. Tunggu beberapa detik setelah scan.', { icon: '⏳' });
            }
        } catch {
            toast.error('Gagal cek status');
        } finally {
            setCheckingQris(false);
        }
    };

    const activeShift = useMemo(
        () => (storeMeta.shifts || []).find((s) => s.status === 'open') || null,
        [storeMeta.shifts]
    );

    const closedShifts = useMemo(
        () => (storeMeta.shifts || []).filter((s) => s.status === 'closed').slice(0, 10),
        [storeMeta.shifts]
    );

    const openShiftManager = async () => {
        setShiftModalOpen(true);
        if (activeShift) {
            try {
                const { data: shiftOrders } = await supabase
                    .from('orders')
                    .select('totalPrice, paymentMethod, paymentStatus, status, createdAt, orderType')
                    .eq('storeId', storeId)
                    .eq('paymentStatus', 'paid')
                    .gte('createdAt', activeShift.openedAt);

                const valid = (shiftOrders || []).filter(
                    (o) => o.status !== 'cancelled' && o.orderType !== 'customer_chat' && o.orderType !== 'inquiry'
                );
                const cashSales = valid
                    .filter((o) => o.paymentMethod === 'cash')
                    .reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
                const qrisSales = valid
                    .filter((o) => o.paymentMethod !== 'cash')
                    .reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);

                setShiftStats({ cashSales, qrisSales, orderCount: valid.length });
                setActualCashInput(String((Number(activeShift.openingCash) || 0) + cashSales));
            } catch {
                // ignore
            }
        }
    };

    const handleStartShift = async (e) => {
        e.preventDefault();
        setSavingShift(true);
        try {
            const newShift = {
                id: `SHF-${Date.now().toString(36).toUpperCase()}`,
                status: 'open',
                cashierName: shiftCashierName.trim() || 'Kasir',
                openedAt: new Date().toISOString(),
                openingCash: Math.max(0, Number(openingCashInput) || 0),
            };
            const nextShifts = [newShift, ...(storeMeta.shifts || [])].slice(0, 60);
            await updateStore(storeId, { shifts: nextShifts });
            setStoreMeta((prev) => ({ ...prev, shifts: nextShifts }));
            setShiftCashierName('');
            setOpeningCashInput('0');
            toast.success('Shift kasir dimulai!');
        } catch {
            toast.error('Gagal membuka shift');
        } finally {
            setSavingShift(false);
        }
    };

    const handleCloseShift = async (e) => {
        e.preventDefault();
        if (!activeShift) return;
        setSavingShift(true);
        try {
            const opening = Number(activeShift.openingCash) || 0;
            const expectedCash = opening + shiftStats.cashSales;
            const actualCash = Math.max(0, Number(actualCashInput) || 0);
            const variance = actualCash - expectedCash;

            const nextShifts = (storeMeta.shifts || []).map((s) =>
                s.id === activeShift.id
                    ? {
                          ...s,
                          status: 'closed',
                          closedAt: new Date().toISOString(),
                          cashSales: shiftStats.cashSales,
                          qrisSales: shiftStats.qrisSales,
                          orderCount: shiftStats.orderCount,
                          expectedCash,
                          actualCash,
                          variance,
                          notes: shiftNotesInput.trim(),
                      }
                    : s
            );
            await updateStore(storeId, { shifts: nextShifts });
            setStoreMeta((prev) => ({ ...prev, shifts: nextShifts }));
            setShiftNotesInput('');
            toast.success('Rekap Tutup Shift berhasil disimpan!');
        } catch {
            toast.error('Gagal menutup shift');
        } finally {
            setSavingShift(false);
        }
    };

    const formatCountdown = (sec) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    if (loading) return <Spinner text="Menyiapkan Kasir POS..." />;

    return (
        <div className="space-y-4">
            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                <div>
                    <h1 className="text-xl font-bold text-secondary tracking-tight">Kasir (POS)</h1>
                    <p className="text-xs text-slate-500">
                        Input transaksi langsung di kasir (Tunai atau QRIS Platform)
                    </p>
                </div>
                <div className="flex items-center gap-2 text-xs flex-wrap">
                    <button
                        type="button"
                        onClick={openShiftManager}
                        className={`px-3 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            activeShift
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-white text-secondary border-border hover:bg-slate-50'
                        }`}
                    >
                        <span className={`w-2 h-2 rounded-full ${activeShift ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                        <span>{activeShift ? `Shift Aktif (${activeShift.cashierName})` : 'Buka / Tutup Shift'}</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                        QRIS → Masuk Saldo Escrow H+1
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                        Tunai → Laci Kasir Resto
                    </span>
                </div>
            </div>

            {/* Split POS Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT: Menu Catalog */}
                <div className="lg:col-span-7 xl:col-span-8 space-y-4">
                    {/* Search & Category Pills */}
                    <div className="bg-white rounded-2xl border border-border p-3.5 shadow-xs space-y-3">
                        <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Cari menu makanan / minuman..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 rounded-xl border border-border text-sm outline-none focus:border-primary"
                            />
                        </div>

                        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                            <button
                                type="button"
                                onClick={() => setActiveCategory('all')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                    activeCategory === 'all'
                                        ? 'bg-secondary text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                                Semua
                            </button>
                            {categories.map((cat) => (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setActiveCategory(cat.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                        activeCategory === cat.id
                                            ? 'bg-secondary text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    {cat.name}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Menu Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {filteredMenus.map((menu) => {
                            const meta = storeMeta.menuMeta?.[menu.id] || {};
                            const isUnavailable = menu.isAvailable === false;
                            const hasVariants = Array.isArray(meta.variants) && meta.variants.length > 0;

                            return (
                                <button
                                    key={menu.id}
                                    type="button"
                                    onClick={() => handleMenuClick(menu)}
                                    disabled={isUnavailable}
                                    className={`text-left bg-white rounded-2xl border border-border overflow-hidden shadow-2xs transition-all flex flex-col justify-between ${
                                        isUnavailable
                                            ? 'opacity-50 cursor-not-allowed'
                                            : 'hover:border-primary/50 hover:shadow-sm cursor-pointer active:scale-[0.98]'
                                    }`}
                                >
                                    <div className="aspect-[4/3] bg-slate-100 relative w-full overflow-hidden">
                                        {menu.imageUrl ? (
                                            <img
                                                src={menu.imageUrl}
                                                alt={menu.name}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center">
                                                <ChefHat className="w-8 h-8 text-slate-300" />
                                            </div>
                                        )}
                                        <div className="absolute top-2 left-2 flex flex-col gap-1">
                                            {meta.isBestSeller && (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-orange-500 text-white">
                                                    <Flame className="w-2.5 h-2.5" /> Terlaris
                                                </span>
                                            )}
                                            {meta.isBundle && (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-600 text-white">
                                                    <Package className="w-2.5 h-2.5" /> Paket
                                                </span>
                                            )}
                                        </div>
                                        {isUnavailable && (
                                            <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                                                <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                                                    HABIS
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="p-3 w-full">
                                        <p className="font-bold text-xs sm:text-sm text-secondary truncate">
                                            {menu.name}
                                        </p>
                                        <div className="flex items-center justify-between mt-1">
                                            <span className="text-primary font-extrabold text-xs sm:text-sm">
                                                {formatPrice(menu.price)}
                                            </span>
                                            {hasVariants && (
                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                                    Varian
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* RIGHT: Active POS Order Cart */}
                <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl border border-border p-4 shadow-xs space-y-4 lg:sticky lg:top-6">
                    <div className="flex items-center justify-between pb-3 border-b border-border">
                        <h2 className="font-bold text-sm text-secondary flex items-center gap-2">
                            <ShoppingBag className="w-4 h-4 text-primary" />
                            <span>Pesanan Kasir ({cart.reduce((s, i) => s + i.quantity, 0)})</span>
                        </h2>
                        {cart.length > 0 && (
                            <button
                                type="button"
                                onClick={resetTransaction}
                                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                            >
                                Kosongkan
                            </button>
                        )}
                    </div>

                    {/* Order Type & Table */}
                    <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setOrderType('take_away')}
                                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                    orderType === 'take_away'
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-border bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                            >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>Take Away</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setOrderType('dine_in')}
                                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                    orderType === 'dine_in'
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-border bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                            >
                                <UtensilsCrossed className="w-3.5 h-3.5" />
                                <span>Dine-In</span>
                            </button>
                        </div>

                        {orderType === 'dine_in' && (
                            <select
                                value={selectedTable}
                                onChange={(e) => setSelectedTable(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-border bg-white text-xs font-semibold outline-none focus:border-primary"
                            >
                                <option value="">-- Pilih Nomor Meja --</option>
                                {tables.map((t) => (
                                    <option key={t.id} value={t.number}>
                                        Meja {t.number}
                                    </option>
                                ))}
                            </select>
                        )}

                        <input
                            type="text"
                            placeholder="Nama Pelanggan (opsional)"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-border text-xs outline-none focus:border-primary"
                        />
                    </div>

                    {/* Cart Items */}
                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border-t border-b border-slate-100 py-1">
                        {cart.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400">
                                Klik menu di sebelah kiri untuk menambahkan pesanan
                            </div>
                        ) : (
                            cart.map((item) => (
                                <div key={item.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-secondary leading-snug">{item.name}</p>
                                        <p className="text-slate-500 text-[11px]">{formatPrice(item.price)}</p>
                                        {item.notes && (
                                            <p className="text-amber-700 text-[10px] mt-0.5">"{item.notes}"</p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => updateCartQty(item.id, -1)}
                                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                                        >
                                            <Minus className="w-3 h-3" />
                                        </button>
                                        <span className="w-6 text-center font-bold">{item.quantity}</span>
                                        <button
                                            type="button"
                                            onClick={() => updateCartQty(item.id, 1)}
                                            className="w-6 h-6 rounded-md bg-primary/10 text-primary hover:bg-primary/20 flex items-center justify-center cursor-pointer"
                                        >
                                            <Plus className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Voucher Input */}
                    {storeMeta.vouchers.some((v) => v.active) && cart.length > 0 && (
                        <div>
                            {appliedVoucher ? (
                                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 text-xs">
                                    <span className="font-mono font-bold text-emerald-800">
                                        {appliedVoucher.code} (-{formatPrice(discountAmount)})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setAppliedVoucher(null);
                                            setPromoInput('');
                                        }}
                                        className="text-rose-600 font-semibold cursor-pointer"
                                    >
                                        Hapus
                                    </button>
                                </div>
                            ) : (
                                <div className="flex gap-1.5">
                                    <input
                                        type="text"
                                        placeholder="Kode voucher..."
                                        value={promoInput}
                                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                                        className="flex-1 px-3 py-1.5 rounded-xl border border-border text-xs font-mono uppercase outline-none focus:border-primary"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleApplyPromo}
                                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-secondary cursor-pointer"
                                    >
                                        Pakai
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Auto Complete Option */}
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={autoCompleteOrder}
                            onChange={(e) => setAutoCompleteOrder(e.target.checked)}
                            className="accent-primary w-3.5 h-3.5"
                        />
                        <span>Langsung Selesai (tanpa antrean masak dapur)</span>
                    </label>

                    {/* Totals */}
                    <div className="bg-slate-50 rounded-xl p-3 space-y-1 text-xs">
                        <div className="flex justify-between text-slate-500">
                            <span>Subtotal</span>
                            <span>{formatPrice(subtotal)}</span>
                        </div>
                        {discountAmount > 0 && (
                            <div className="flex justify-between text-emerald-700 font-semibold">
                                <span>Diskon ({appliedVoucher?.code})</span>
                                <span>-{formatPrice(discountAmount)}</span>
                            </div>
                        )}
                        <div className="flex justify-between font-extrabold text-sm text-secondary pt-1 border-t border-slate-200">
                            <span>Total Tagihan</span>
                            <span className="text-primary">{formatPrice(finalTotal)}</span>
                        </div>
                    </div>

                    {/* Payment Actions */}
                    <div className="grid grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            onClick={openCashModal}
                            disabled={cart.length === 0}
                            className="py-3 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                        >
                            <Banknote className="w-4 h-4" />
                            <span>Bayar Tunai</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleStartQrisPayment}
                            disabled={cart.length === 0 || submittingQris}
                            className="py-3 px-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 shadow-sm"
                        >
                            <QrCode className="w-4 h-4" />
                            <span>{submittingQris ? 'Memuat...' : 'Bayar QRIS'}</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Variant Modal */}
            {variantModalMenu && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-border space-y-4 max-h-[88vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                            <div>
                                <h3 className="font-bold text-sm text-secondary">{variantModalMenu.name}</h3>
                                <p className="text-xs font-bold text-primary">
                                    {formatPrice((Number(variantModalMenu.price) || 0) + variantExtraPrice)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setVariantModalMenu(null)}
                                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {(storeMeta.menuMeta?.[variantModalMenu.id]?.variants || []).map((group) => {
                            const selected = selectedVariants[group.id] || [];
                            return (
                                <div key={group.id} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-secondary">{group.name}</span>
                                        <span className="text-[10px] text-slate-500">
                                            {group.required ? 'Wajib pilih 1' : 'Opsional'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {(group.options || []).map((opt) => {
                                            const active = selected.some((o) => o.id === opt.id);
                                            return (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => toggleVariantOption(group, opt)}
                                                    className={`px-3 py-2 rounded-xl border text-xs text-left flex items-center justify-between cursor-pointer ${
                                                        active
                                                            ? 'border-primary bg-primary/10 text-primary font-bold'
                                                            : 'border-border bg-white text-slate-700'
                                                    }`}
                                                >
                                                    <span className="truncate">{opt.name}</span>
                                                    {Number(opt.price) > 0 && (
                                                        <span className="font-mono text-[10px] ml-1">
                                                            +{formatPrice(opt.price)}
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}

                        <input
                            type="text"
                            placeholder="Catatan item (opsional)"
                            value={variantNotes}
                            onChange={(e) => setVariantNotes(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-border text-xs outline-none focus:border-primary"
                        />

                        <Button onClick={handleConfirmVariantAdd} className="w-full">
                            Tambah ke Keranjang • {formatPrice((Number(variantModalMenu.price) || 0) + variantExtraPrice)}
                        </Button>
                    </div>
                </div>
            )}

            {/* Cash Calculator Modal */}
            {cashModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-border space-y-4">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                            <h3 className="font-bold text-sm text-secondary flex items-center gap-2">
                                <Banknote className="w-4 h-4 text-emerald-600" />
                                <span>Pembayaran Tunai (Cash)</span>
                            </h3>
                            <button
                                type="button"
                                onClick={() => setCashModalOpen(false)}
                                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="bg-slate-50 rounded-xl p-3.5 flex items-center justify-between">
                            <span className="text-xs text-slate-500 font-semibold">Total Tagihan:</span>
                            <span className="text-lg font-extrabold text-secondary font-mono">
                                {formatPrice(finalTotal)}
                            </span>
                        </div>

                        <form onSubmit={handleConfirmCashPayment} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                    Uang Diterima (Rp)
                                </label>
                                <input
                                    type="number"
                                    min={finalTotal}
                                    value={cashReceived}
                                    onChange={(e) => setCashReceived(e.target.value)}
                                    required
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-border text-base font-bold font-mono outline-none focus:border-primary"
                                />
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {[finalTotal, 20000, 50000, 100000]
                                        .filter((v, idx, arr) => v >= finalTotal && arr.indexOf(v) === idx)
                                        .map((amt) => (
                                            <button
                                                key={amt}
                                                type="button"
                                                onClick={() => setCashReceived(String(amt))}
                                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-secondary cursor-pointer"
                                            >
                                                {amt === finalTotal ? 'Uang Pas' : formatPrice(amt)}
                                            </button>
                                        ))}
                                </div>
                            </div>

                            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                                <span className="font-semibold text-emerald-800">Kembalian:</span>
                                <span className="text-base font-extrabold text-emerald-700 font-mono">
                                    {cashChange >= 0 ? formatPrice(cashChange) : 'Kurang'}
                                </span>
                            </div>

                            <Button type="submit" loading={submittingCash} className="w-full">
                                Konfirmasi Lunas (Tunai)
                            </Button>
                        </form>
                    </div>
                </div>
            )}

            {/* QRIS Payment Modal */}
            {qrisModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                    <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-border space-y-4">
                        {qrisExpired ? (
                            <div className="py-5 text-center space-y-4">
                                <h3 className="font-bold text-base text-secondary">Waktu QRIS Habis (15 Menit)</h3>
                                <p className="text-xs text-slate-500">Silakan buat QRIS baru untuk melanjutkan transaksi.</p>
                                <div className="flex gap-2">
                                    <Button variant="outline" onClick={handleCancelQris} className="flex-1">
                                        Tutup
                                    </Button>
                                    <Button onClick={handleStartQrisPayment} className="flex-1">
                                        Buat QRIS Baru
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                    <div>
                                        <h3 className="font-bold text-sm text-secondary">Scan QRIS Pelanggan</h3>
                                        <p className={`text-[11px] font-mono font-bold flex items-center gap-1 ${
                                            qrisSecondsLeft <= 120 ? 'text-rose-600' : 'text-slate-500'
                                        }`}>
                                            <Clock className="w-3 h-3" />
                                            <span>Berlaku {formatCountdown(qrisSecondsLeft)}</span>
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleCancelQris}
                                        className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="p-4 bg-white rounded-2xl border border-slate-200 text-center">
                                    <QRCodeSVG
                                        value={qrisPayload}
                                        size={200}
                                        level="M"
                                        includeMargin={true}
                                        className="mx-auto"
                                    />
                                </div>

                                <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 text-center space-y-1">
                                    <span className="text-[11px] text-orange-800 font-medium">Nominal Tagihan QRIS:</span>
                                    <div className="flex items-center justify-center gap-1.5">
                                        <span className="text-xl font-black text-orange-600 font-mono">
                                            {formatPrice(pendingQrisPayload?.payAmount || finalTotal)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                navigator.clipboard.writeText(String(pendingQrisPayload?.payAmount || finalTotal));
                                                toast.success('Nominal disalin');
                                            }}
                                            className="p-1 text-orange-600 hover:bg-orange-100 rounded cursor-pointer"
                                        >
                                            <Copy className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                    {pendingQrisPayload?.uniqueCode > 0 && (
                                        <p className="text-[10px] text-orange-700 flex items-center justify-center gap-1">
                                            <Sparkles className="w-3 h-3" />
                                            Termasuk kode unik +{pendingQrisPayload.uniqueCode}
                                        </p>
                                    )}
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={handleCancelQris}
                                        className="px-3 py-2 rounded-xl border border-border text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleManualCheckQris}
                                        disabled={checkingQris}
                                        className="flex-1 py-2 px-3 rounded-xl bg-secondary hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${checkingQris ? 'animate-spin' : ''}`} />
                                        <span>{checkingQris ? 'Memeriksa...' : 'Cek Status QRIS'}</span>
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Completed Receipt Modal */}
            {completedOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                    <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-border text-center space-y-4">
                        <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-8 h-8" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-secondary">Transaksi Berhasil!</h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Order #{completedOrder.id?.slice(0, 8)} •{' '}
                                {completedOrder.paymentMethod === 'cash' ? 'Tunai (Cash)' : 'QRIS Platform'}
                            </p>
                        </div>

                        <div className="bg-slate-50 rounded-2xl p-3.5 text-xs space-y-1.5">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Total Tagihan:</span>
                                <span className="font-bold text-secondary">{formatPrice(completedOrder.totalPrice)}</span>
                            </div>
                            {completedOrder.paymentMethod === 'cash' && (
                                <>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">Uang Diterima:</span>
                                        <span className="font-semibold">{formatPrice(completedOrder.amountPaid)}</span>
                                    </div>
                                    <div className="flex justify-between text-emerald-700 font-bold">
                                        <span>Kembalian:</span>
                                        <span>{formatPrice(completedOrder.changeAmount)}</span>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="flex flex-col gap-2 pt-1">
                            <Button
                                variant="outline"
                                onClick={() =>
                                    downloadReceiptPNG(
                                        completedOrder,
                                        storeData?.name || 'Resto eMakan',
                                        completedOrder.id,
                                        storeData?.address || '',
                                        storeData?.receiptFooter || '',
                                        storeData?.logoUrl || ''
                                    )
                                }
                                className="w-full"
                            >
                                <Download className="w-4 h-4" /> Download / Cetak Struk
                            </Button>
                            <Button onClick={resetTransaction} className="w-full">
                                Transaksi Baru
                            </Button>
                        </div>
                    </div>
                </div>
            )}
            {/* Shift & Closing Kasir Modal */}
            {shiftModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-border space-y-5 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                            <div>
                                <h3 className="font-bold text-base text-secondary">Rekap Shift &amp; Closing Kasir</h3>
                                <p className="text-xs text-slate-500">Cocokkan modal awal laci, penjualan tunai, dan QRIS</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShiftModalOpen(false)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {!activeShift ? (
                            <form onSubmit={handleStartShift} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                <p className="text-xs font-bold text-secondary">Buka Shift Baru</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Kasir</label>
                                        <input
                                            type="text"
                                            placeholder="Contoh: Budi"
                                            value={shiftCashierName}
                                            onChange={(e) => setShiftCashierName(e.target.value)}
                                            required
                                            className="w-full px-3 py-2 rounded-lg border border-border bg-white text-xs outline-none focus:border-primary"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Modal Awal Laci (Rp)</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={openingCashInput}
                                            onChange={(e) => setOpeningCashInput(e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono font-bold outline-none focus:border-primary"
                                        />
                                    </div>
                                </div>
                                <Button type="submit" loading={savingShift} className="w-full">
                                    Mulai Shift Kasir
                                </Button>
                            </form>
                        ) : (
                            <form onSubmit={handleCloseShift} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-secondary">
                                        Shift Aktif: {activeShift.cashierName}
                                    </span>
                                    <span className="text-[11px] text-slate-500">
                                        Mulai {new Date(activeShift.openedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>

                                <div className="bg-white rounded-xl border border-border p-3 space-y-1.5 text-xs">
                                    <div className="flex justify-between text-slate-600">
                                        <span>Modal Awal Laci:</span>
                                        <span className="font-mono font-semibold">{formatPrice(activeShift.openingCash)}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-600">
                                        <span>Penjualan Tunai ({shiftStats.orderCount} trx total):</span>
                                        <span className="font-mono font-semibold text-emerald-700">+{formatPrice(shiftStats.cashSales)}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-500">
                                        <span>Penjualan QRIS (ke Escrow):</span>
                                        <span className="font-mono">{formatPrice(shiftStats.qrisSales)}</span>
                                    </div>
                                    <div className="flex justify-between font-extrabold text-secondary pt-1.5 border-t border-slate-100">
                                        <span>Seharusnya Ada di Laci:</span>
                                        <span className="font-mono text-primary">
                                            {formatPrice((Number(activeShift.openingCash) || 0) + shiftStats.cashSales)}
                                        </span>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Uang Fisik Dihitung di Laci (Rp)
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={actualCashInput}
                                        onChange={(e) => setActualCashInput(e.target.value)}
                                        required
                                        className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm font-mono font-bold outline-none focus:border-primary"
                                    />
                                    {actualCashInput !== '' && (
                                        <p className="text-[11px] font-semibold mt-1">
                                            Selisih:{' '}
                                            {(() => {
                                                const diff = (Number(actualCashInput) || 0) - ((Number(activeShift.openingCash) || 0) + shiftStats.cashSales);
                                                if (diff === 0) return <span className="text-emerald-700">Pas (Rp 0)</span>;
                                                if (diff > 0) return <span className="text-blue-700">Lebih +{formatPrice(diff)}</span>;
                                                return <span className="text-rose-600">Kurang {formatPrice(diff)}</span>;
                                            })()}
                                        </p>
                                    )}
                                </div>

                                <input
                                    type="text"
                                    placeholder="Catatan closing (opsional)"
                                    value={shiftNotesInput}
                                    onChange={(e) => setShiftNotesInput(e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg border border-border bg-white text-xs outline-none focus:border-primary"
                                />

                                <Button type="submit" loading={savingShift} className="w-full">
                                    Tutup Shift &amp; Simpan Rekap
                                </Button>
                            </form>
                        )}

                        {closedShifts.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-xs font-bold text-secondary">Riwayat Closing Shift Terakhir</p>
                                <div className="divide-y divide-slate-100 border border-border rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                                    {closedShifts.map((s) => (
                                        <div key={s.id} className="p-3 bg-white text-xs flex items-center justify-between gap-2">
                                            <div>
                                                <p className="font-bold text-secondary">{s.cashierName}</p>
                                                <p className="text-[10px] text-slate-400">
                                                    {new Date(s.closedAt).toLocaleString('id-ID', {
                                                        day: '2-digit',
                                                        month: 'short',
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    })}
                                                    {' • '}Tunai: {formatPrice(s.cashSales)} • QRIS: {formatPrice(s.qrisSales)}
                                                </p>
                                            </div>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                    s.variance === 0
                                                        ? 'bg-emerald-50 text-emerald-700'
                                                        : s.variance > 0
                                                        ? 'bg-blue-50 text-blue-700'
                                                        : 'bg-rose-50 text-rose-700'
                                                }`}
                                            >
                                                {s.variance === 0 ? 'Pas' : s.variance > 0 ? `+${formatPrice(s.variance)}` : formatPrice(s.variance)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
