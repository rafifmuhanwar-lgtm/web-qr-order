import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { THEME_COLORS, COLOR_OPTIONS, applyThemeColor } from '../../utils/themeUtils';
import { parseStoreConfig } from '../../utils/deliveryUtils';
import { getStore, updateStore } from '../../services/storeService';
import { uploadMenuImage } from '../../services/menuService';
import { Store, Palette, Save, Check, Pipette, MessageSquare, Receipt, Upload, Bike, MapPin, Phone, Layers, LayoutGrid, Sparkles, Clock, ImageIcon, Tag, Trash2, Plus, Lock, AlertTriangle } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Spinner from '../../components/ui/Spinner';
import MapPicker from '../../components/ui/MapPicker';
import ImageEditorModal from '../../components/ui/ImageEditorModal';
import toast from 'react-hot-toast';

export default function SettingsPage() {
    const { storeId, refreshStore } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [storeName, setStoreName] = useState('');
    const [address, setAddress] = useState('');
    const [themeColor, setThemeColor] = useState('orange');
    const [customColor, setCustomColor] = useState('#6366f1');

    // Delivery & Location settings
    const [storeLat, setStoreLat] = useState(-6.2088);
    const [storeLng, setStoreLng] = useState(106.8456);
    const [freeDistanceKm, setFreeDistanceKm] = useState('5');
    const [editorState, setEditorState] = useState(null);
    const [feePerKm, setFeePerKm] = useState('2500');
    const [maxDistanceKm, setMaxDistanceKm] = useState('15');
    const [whatsapp, setWhatsapp] = useState('');

    // New fields
    const [logoUrl, setLogoUrl] = useState('');
    const [bannerUrl, setBannerUrl] = useState('');
    const [welcomeMessage, setWelcomeMessage] = useState('');
    const [receiptFooter, setReceiptFooter] = useState('');
    const [menuLayout, setMenuLayout] = useState('banner');
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [uploadingBanner, setUploadingBanner] = useState(false);

    // Operational Hours
    const [open24Hours, setOpen24Hours] = useState(true);
    const [openTime, setOpenTime] = useState('08:00');
    const [closeTime, setCloseTime] = useState('22:00');
    const [vouchers, setVouchers] = useState([]);
    const [newVoucherCode, setNewVoucherCode] = useState('');
    const [newVoucherType, setNewVoucherType] = useState('fixed'); // fixed | percent
    const [newVoucherValue, setNewVoucherValue] = useState('');
    const [newVoucherMinOrder, setNewVoucherMinOrder] = useState('');
    const [newVoucherQuota, setNewVoucherQuota] = useState('');
    const [newVoucherExpiry, setNewVoucherExpiry] = useState('');
    const [ownerPin, setOwnerPin] = useState('');
    const [staffModeEnabled, setStaffModeEnabled] = useState(false);
    const [savedSnapshot, setSavedSnapshot] = useState(null);

    const buildSnapshot = (s) => JSON.stringify({
        storeName: s.storeName || '',
        address: s.address || '',
        themeColor: s.themeColor || 'orange',
        customColor: s.customColor || '#6366f1',
        storeLat: Number(s.storeLat) || 0,
        storeLng: Number(s.storeLng) || 0,
        freeDistanceKm: String(s.freeDistanceKm ?? '5'),
        feePerKm: String(s.feePerKm ?? '2500'),
        maxDistanceKm: String(s.maxDistanceKm ?? '15'),
        whatsapp: s.whatsapp || '',
        logoUrl: s.logoUrl || '',
        bannerUrl: s.bannerUrl || '',
        welcomeMessage: s.welcomeMessage || '',
        receiptFooter: s.receiptFooter || '',
        menuLayout: s.menuLayout || 'banner',
        open24Hours: Boolean(s.open24Hours),
        openTime: s.openTime || '08:00',
        closeTime: s.closeTime || '22:00',
        vouchers: s.vouchers || [],
        ownerPin: s.ownerPin || '',
        staffModeEnabled: Boolean(s.staffModeEnabled),
    });

    useEffect(() => {
        const fetchStore = async () => {
            try {
                const data = await getStore(storeId);
                if (data) {
                    setStoreName(data.name || '');
                    setThemeColor(data.themeColor || 'orange');
                    setCustomColor(data.customColor || '#6366f1');
                    setLogoUrl(data.logoUrl || '');
                    setBannerUrl(data.bannerUrl || '');
                    setWelcomeMessage(data.welcomeMessage || '');
                    setReceiptFooter(data.receiptFooter || '');
                    setMenuLayout(data.menuLayout || 'banner');
                    setVouchers(Array.isArray(data.vouchers) ? data.vouchers : []);
                    setOwnerPin(data.ownerPin || '');
                    setStaffModeEnabled(Boolean(data.staffModeEnabled));

                    if (data.operationalHours) {
                        setOpen24Hours(data.operationalHours.open24 ?? true);
                        setOpenTime(data.operationalHours.openTime || '08:00');
                        setCloseTime(data.operationalHours.closeTime || '22:00');
                    }

                    const cfg = parseStoreConfig(data);
                    setAddress(cfg.address || '');
                    if (cfg.lat) setStoreLat(cfg.lat);
                    if (cfg.lng) setStoreLng(cfg.lng);
                    setFreeDistanceKm(String(cfg.freeDistanceKm ?? 5));
                    setFeePerKm(String(cfg.feePerKm ?? 2500));
                    setMaxDistanceKm(String(cfg.maxDistanceKm ?? 15));
                    setWhatsapp(cfg.whatsapp || '');

                    setSavedSnapshot(buildSnapshot({
                        storeName: data.name || '',
                        address: cfg.address || '',
                        themeColor: data.themeColor || 'orange',
                        customColor: data.customColor || '#6366f1',
                        storeLat: cfg.lat || -6.2088,
                        storeLng: cfg.lng || 106.8456,
                        freeDistanceKm: String(cfg.freeDistanceKm ?? 5),
                        feePerKm: String(cfg.feePerKm ?? 2500),
                        maxDistanceKm: String(cfg.maxDistanceKm ?? 15),
                        whatsapp: cfg.whatsapp || '',
                        logoUrl: data.logoUrl || '',
                        bannerUrl: data.bannerUrl || '',
                        welcomeMessage: data.welcomeMessage || '',
                        receiptFooter: data.receiptFooter || '',
                        menuLayout: data.menuLayout || 'banner',
                        open24Hours: data.operationalHours?.open24 ?? true,
                        openTime: data.operationalHours?.openTime || '08:00',
                        closeTime: data.operationalHours?.closeTime || '22:00',
                        vouchers: Array.isArray(data.vouchers) ? data.vouchers : [],
                        ownerPin: data.ownerPin || '',
                        staffModeEnabled: Boolean(data.staffModeEnabled),
                    }));
                }
            } catch {
                toast.error('Gagal memuat data toko');
            } finally {
                setLoading(false);
            }
        };
        if (storeId) fetchStore();
    }, [storeId]);

    const currentSnapshot = useMemo(() => buildSnapshot({
        storeName,
        address,
        themeColor,
        customColor,
        storeLat,
        storeLng,
        freeDistanceKm,
        feePerKm,
        maxDistanceKm,
        whatsapp,
        logoUrl,
        bannerUrl,
        welcomeMessage,
        receiptFooter,
        menuLayout,
        open24Hours,
        openTime,
        closeTime,
        vouchers,
        ownerPin,
        staffModeEnabled,
    }), [
        storeName, address, themeColor, customColor, storeLat, storeLng,
        freeDistanceKm, feePerKm, maxDistanceKm, whatsapp, logoUrl, bannerUrl,
        welcomeMessage, receiptFooter, menuLayout, open24Hours, openTime,
        closeTime, vouchers, ownerPin, staffModeEnabled,
    ]);

    const hasUnsavedChanges = Boolean(savedSnapshot && currentSnapshot !== savedSnapshot);

    useEffect(() => {
        window.__emakanSettingsDirty = hasUnsavedChanges;
        const handleBeforeUnload = (e) => {
            if (!hasUnsavedChanges) return;
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.__emakanSettingsDirty = false;
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [hasUnsavedChanges]);

    const processAndUploadLogo = async (fileToUpload) => {
        setUploadingLogo(true);
        try {
            const url = await uploadMenuImage(fileToUpload);
            setLogoUrl(url);
            toast.success('Logo berhasil diupload');
        } catch {
            toast.error('Gagal upload logo');
        } finally {
            setUploadingLogo(false);
        }
    };

    const processAndUploadBanner = async (fileToUpload) => {
        setUploadingBanner(true);
        try {
            const url = await uploadMenuImage(fileToUpload);
            setBannerUrl(url);
            toast.success('Banner toko berhasil diupload');
        } catch {
            toast.error('Gagal upload banner toko');
        } finally {
            setUploadingBanner(false);
        }
    };

    const handleUploadLogo = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            toast.error('Ukuran file maks 10MB');
            return;
        }
        if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
            await processAndUploadLogo(file);
            return;
        }
        setEditorState({ type: 'logo', file });
    };

    const handleUploadBanner = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            toast.error('Ukuran file maks 10MB');
            return;
        }
        if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
            await processAndUploadBanner(file);
            return;
        }
        setEditorState({ type: 'banner', file });
    };

    const handleConfirmEditedMedia = async (editedFile) => {
        const currentType = editorState?.type;
        setEditorState(null);
        if (currentType === 'logo') {
            await processAndUploadLogo(editedFile);
        } else if (currentType === 'banner') {
            await processAndUploadBanner(editedFile);
        }
    };

    const handleAddVoucher = () => {
        const cleanCode = newVoucherCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        const val = Math.max(0, Number(newVoucherValue) || 0);
        const minOrd = Math.max(0, Number(newVoucherMinOrder) || 0);
        if (!cleanCode || val <= 0) {
            toast.error('Kode promo & nominal/persen diskon wajib diisi');
            return;
        }
        if (newVoucherType === 'percent' && val > 100) {
            toast.error('Diskon persen maksimal 100%');
            return;
        }
        if (vouchers.some((v) => v.code === cleanCode)) {
            toast.error('Kode promo sudah ada');
            return;
        }
        setVouchers((prev) => [
            ...prev,
            {
                id: `vc_${Date.now()}`,
                code: cleanCode,
                type: newVoucherType,
                value: val,
                minOrder: minOrd,
                quota: Math.max(0, Number(newVoucherQuota) || 0),
                usedCount: 0,
                expiresAt: newVoucherExpiry || '',
                active: true,
            },
        ]);
        setNewVoucherCode('');
        setNewVoucherValue('');
        setNewVoucherMinOrder('');
        setNewVoucherQuota('');
        setNewVoucherExpiry('');
        toast.success(`Voucher ${cleanCode} ditambahkan (klik Simpan Pengaturan)`);
    };

    const handleToggleVoucher = (id) => {
        setVouchers((prev) => prev.map((v) => (v.id === id ? { ...v, active: !v.active } : v)));
    };

    const handleDeleteVoucher = (id) => {
        setVouchers((prev) => prev.filter((v) => v.id !== id));
    };

    const handleSave = async () => {
        if (staffModeEnabled && (!ownerPin || ownerPin.length < 4)) {
            toast.error('PIN Owner minimal 4 digit angka untuk mengaktifkan Mode Staf');
            return;
        }
        setSaving(true);
        try {
            const operationalHours = {
                open24: open24Hours,
                openTime: open24Hours ? '00:00' : openTime,
                closeTime: open24Hours ? '23:59' : closeTime,
                days: 'Setiap Hari',
            };

            const deliveryConfig = {
                address,
                lat: storeLat,
                lng: storeLng,
                freeDistanceKm: Number(freeDistanceKm) || 0,
                feePerKm: Number(feePerKm) || 0,
                maxDistanceKm: Number(maxDistanceKm) || 15,
                whatsapp,
                themeColor,
                customColor: themeColor === 'custom' ? customColor : null,
                welcomeMessage,
                receiptFooter,
                menuLayout,
                bannerUrl,
                operationalHours,
                vouchers,
                ownerPin: ownerPin.replace(/[^0-9]/g, ''),
                staffModeEnabled: Boolean(staffModeEnabled && ownerPin.replace(/[^0-9]/g, '').length >= 4),
            };

            await updateStore(storeId, {
                name: storeName,
                address: JSON.stringify(deliveryConfig),
                logoUrl,
                bannerUrl,
                operationalHours,
                vouchers,
                ownerPin: ownerPin.replace(/[^0-9]/g, ''),
                staffModeEnabled: Boolean(staffModeEnabled && ownerPin.replace(/[^0-9]/g, '').length >= 4),
                themeColor,
                customColor: themeColor === 'custom' ? customColor : null,
                welcomeMessage,
                receiptFooter,
                menuLayout,
            });
            await refreshStore();
            setSavedSnapshot(currentSnapshot);
            toast.success('Pengaturan toko & lokasi berhasil disimpan');
        } catch (err) {
            console.error('Save settings error:', err);
            toast.error(err.message || 'Gagal menyimpan pengaturan');
        } finally {
            setSaving(false);
        }
    };

    // Preview theme color on selection (before saving)
    const handleColorSelect = (colorKey) => {
        setThemeColor(colorKey);
        applyThemeColor(colorKey, customColor);
    };

    // Preview custom color on change
    const handleCustomColorChange = (hex) => {
        setCustomColor(hex);
        if (themeColor === 'custom') {
            applyThemeColor('custom', hex);
        }
    };

    if (loading) return <Spinner />;

    return (
        <div className="animate-fade-in space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-secondary">Pengaturan Toko</h1>
                <p className="text-slate-500 text-sm">Kelola informasi toko, pembayaran, dan tampilan</p>
            </div>

            {/* Store Info */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-2">
                    <Store className="w-5 h-5 text-primary" />
                    <h2 className="font-bold text-secondary">Informasi Toko</h2>
                </div>
                <Input
                    label="Nama Toko"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="Nama toko kamu"
                />
                <Input
                    label="Alamat"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Alamat toko"
                />

                {/* Logo Upload */}
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Logo Toko</label>
                    {logoUrl ? (
                        <div className="flex items-center gap-4">
                            <img
                                src={logoUrl}
                                alt="Logo Toko"
                                className="w-20 h-20 rounded-xl object-cover border border-border shadow-sm"
                            />
                            <div className="space-y-2">
                                <p className="text-xs text-slate-400">Logo akan muncul di halaman menu customer & struk</p>
                                <button
                                    onClick={() => setLogoUrl('')}
                                    className="px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 cursor-pointer"
                                >
                                    Hapus Logo
                                </button>
                            </div>
                        </div>
                    ) : (
                        <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-all">
                            {uploadingLogo ? (
                                <div className="text-center">
                                    <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                                    <p className="text-sm text-slate-500">Mengupload...</p>
                                </div>
                            ) : (
                                <>
                                    <Upload className="w-8 h-8 text-slate-400 mb-1" />
                                    <p className="text-sm font-medium text-slate-600">Upload Logo Toko</p>
                                    <p className="text-xs text-slate-400 mt-0.5">PNG, JPG (maks 5MB)</p>
                                </>
                            )}
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={handleUploadLogo}
                                disabled={uploadingLogo}
                            />
                        </label>
                    )}
                </div>

                {/* Banner Header Upload */}
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Banner Header Toko (Cover)</label>
                    {bannerUrl ? (
                        <div className="space-y-2">
                            <div className="relative w-full max-h-52 rounded-xl overflow-hidden border border-border shadow-sm bg-slate-100">
                                <img
                                    src={bannerUrl}
                                    alt="Banner Toko"
                                    className="w-full h-auto max-h-52 object-contain block mx-auto"
                                />
                            </div>
                            <div className="flex items-center justify-between">
                                <p className="text-xs text-slate-400">Banner ini akan tampil di bagian atas menu web pelanggan</p>
                                <button
                                    onClick={() => setBannerUrl('')}
                                    className="px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 cursor-pointer"
                                >
                                    Hapus Banner
                                </button>
                            </div>
                        </div>
                    ) : (
                        <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-all">
                            {uploadingBanner ? (
                                <div className="text-center">
                                    <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                                    <p className="text-sm text-slate-500">Mengupload Banner...</p>
                                </div>
                            ) : (
                                <>
                                    <ImageIcon className="w-8 h-8 text-slate-400 mb-1" />
                                    <p className="text-sm font-medium text-slate-600">Upload Banner Header Toko</p>
                                    <p className="text-xs text-slate-400 mt-0.5">Rasio lebar (Landscape, maks 5MB)</p>
                                </>
                            )}
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={handleUploadBanner}
                                disabled={uploadingBanner}
                            />
                        </label>
                    )}
                </div>
            </div>

            {/* Jam Operasional Resto */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-1">
                    <Clock className="w-5 h-5 text-primary" />
                    <div>
                        <h2 className="font-bold text-secondary">Jam Operasional Toko</h2>
                        <p className="text-xs text-slate-400">Atur jadwal operasional yang tampil pada info outlet pelanggan</p>
                    </div>
                </div>

                <div className="space-y-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={open24Hours}
                            onChange={(e) => setOpen24Hours(e.target.checked)}
                            className="w-4 h-4 rounded text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                        />
                        <span className="text-sm font-semibold text-slate-700">Buka 24 Jam Setiap Hari</span>
                    </label>

                    {!open24Hours && (
                        <div className="grid grid-cols-2 gap-3 pt-1 animate-fade-in">
                            <Input
                                type="time"
                                label="Jam Buka"
                                value={openTime}
                                onChange={(e) => setOpenTime(e.target.value)}
                            />
                            <Input
                                type="time"
                                label="Jam Tutup"
                                value={closeTime}
                                onChange={(e) => setCloseTime(e.target.value)}
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* Delivery & Map Settings */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-1">
                    <Bike className="w-5 h-5 text-primary" />
                    <div>
                        <h2 className="font-bold text-secondary">Lokasi Resto & Aturan Ongkos Kirim</h2>
                        <p className="text-xs text-slate-400">Tentukan titik resto dan skema tarif delivery mandiri</p>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-primary" /> Titik Peta Resto (Untuk Menghitung Jarak Pelanggan)
                    </label>
                    <MapPicker
                        initialLat={storeLat}
                        initialLng={storeLng}
                        onLocationSelect={({ lat, lng, address: addr }) => {
                            setStoreLat(lat);
                            setStoreLng(lng);
                            if (addr) setAddress(addr);
                        }}
                        height="240px"
                    />

                    {/* Live Selected Address Feedback Box */}
                    <div className="mt-2.5 p-3.5 bg-slate-50 border border-slate-200/90 rounded-xl flex items-start justify-between gap-3 text-xs">
                        <div className="flex-1 space-y-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                Alamat & Titik Resto Terpilih:
                            </span>
                            <p className="font-semibold text-slate-800 leading-snug">
                                {address || 'Geser pin atau klik "Lokasi Saya" untuk mendeteksi alamat'}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono pt-0.5">
                                Koordinat: {storeLat.toFixed(5)}, {storeLng.toFixed(5)}
                            </p>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0">
                            ✓ Siap Disimpan
                        </span>
                    </div>

                    <p className="text-xs text-slate-400 mt-1">
                        Geser pin atau klik &apos;Lokasi Saya&apos; agar sistem mengetahui titik awal pengantaran resto.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <Input
                        label="Nomor WhatsApp Resto"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="Contoh: 081234567890"
                        helperText="Untuk pelanggan menghubungi pihak resto via WhatsApp"
                    />
                    <Input
                        label="Batas Jarak Gratis Ongkir (Km)"
                        type="number"
                        min="0"
                        value={freeDistanceKm}
                        onChange={(e) => setFreeDistanceKm(e.target.value)}
                        placeholder="5"
                        helperText="Misal 5 Km: Jarak 0 - 5 km gratis ongkir"
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Tarif Ongkir per Km Tambahan (Rp)"
                        type="number"
                        min="0"
                        step="500"
                        value={feePerKm}
                        onChange={(e) => setFeePerKm(e.target.value)}
                        placeholder="2500"
                        helperText="Dikenakan per km jika melebihi batas gratis"
                    />
                    <Input
                        label="Jangkauan Maksimal Pengantaran (Km)"
                        type="number"
                        min="1"
                        value={maxDistanceKm}
                        onChange={(e) => setMaxDistanceKm(e.target.value)}
                        placeholder="15"
                        helperText="Order delivery ditolak jika melebihi batas ini"
                    />
                </div>

                <div className="bg-orange-50/70 border border-orange-200/60 rounded-xl p-3 text-xs text-orange-950">
                    <span className="font-bold">Ringkasan Skema:</span> Pengantaran dalam jarak{' '}
                    <span className="font-semibold text-orange-600">0 - {freeDistanceKm || 0} km</span>{' '}
                    gratis (Rp 0). Di atas {freeDistanceKm || 0} km dikenakan{' '}
                    <span className="font-semibold text-orange-600">
                        Rp {Number(feePerKm || 0).toLocaleString('id-ID')}/km
                    </span>
                    . Jangkauan antar maksimal <span className="font-semibold text-orange-600">{maxDistanceKm || 15} km</span>.
                </div>

                <div className="pt-1 flex justify-end">
                    <Button onClick={handleSave} loading={saving} size="sm" variant="outline">
                        <Save className="w-3.5 h-3.5" /> Simpan Lokasi & Ongkir
                    </Button>
                </div>
            </div>

            {/* Welcome Message & Receipt Footer */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-2">
                    <MessageSquare className="w-5 h-5 text-primary" />
                    <h2 className="font-bold text-secondary">Pesan & Struk</h2>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Pesan Sambutan</label>
                    <textarea
                        value={welcomeMessage}
                        onChange={(e) => setWelcomeMessage(e.target.value)}
                        placeholder="Contoh: Selamat datang di Toko Gacoan!"
                        className="w-full p-3 rounded-xl border border-border text-sm resize-none h-16 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                        maxLength={100}
                    />
                    <p className="text-xs text-slate-400 mt-1">Muncul di halaman menu customer ({welcomeMessage.length}/100)</p>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        <Receipt className="w-3.5 h-3.5 inline mr-1" />
                        Footer Struk
                    </label>
                    <textarea
                        value={receiptFooter}
                        onChange={(e) => setReceiptFooter(e.target.value)}
                        placeholder="Contoh: Promo 10% setiap hari Jumat!"
                        className="w-full p-3 rounded-xl border border-border text-sm resize-none h-16 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                        maxLength={120}
                    />
                    <p className="text-xs text-slate-400 mt-1">Teks kustom di bagian bawah struk ({receiptFooter.length}/120)</p>
                </div>
            </div>

            {/* Theme Color */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-2">
                    <Palette className="w-5 h-5 text-primary" />
                    <h2 className="font-bold text-secondary">Warna Tema</h2>
                </div>
                <p className="text-sm text-slate-500">
                    Pilih warna utama untuk tampilan website toko kamu. Warna ini juga akan terlihat oleh customer.
                </p>

                {/* Preset Colors */}
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
                    {COLOR_OPTIONS.map((option) => (
                        <button
                            key={option.key}
                            onClick={() => handleColorSelect(option.key)}
                            className="group flex flex-col items-center gap-1.5 cursor-pointer"
                            title={option.label}
                        >
                            <div
                                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200 shadow-md hover:scale-110
                                    ${themeColor === option.key
                                        ? 'ring-3 ring-offset-2 ring-slate-400 scale-110'
                                        : 'hover:shadow-lg'
                                    }`}
                                style={{ backgroundColor: option.color }}
                            >
                                {themeColor === option.key && (
                                    <Check className="w-5 h-5 text-white drop-shadow-md" />
                                )}
                            </div>
                            <span className={`text-xs font-medium transition-colors
                                ${themeColor === option.key ? 'text-secondary' : 'text-slate-400'}`}>
                                {option.label}
                            </span>
                        </button>
                    ))}
                </div>

                {/* Custom Color Picker */}
                <div className="border-t border-border pt-4 mt-2">
                    <button
                        onClick={() => handleColorSelect('custom')}
                        className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all cursor-pointer
                            ${themeColor === 'custom'
                                ? 'border-primary bg-primary/5 shadow-sm'
                                : 'border-border hover:border-slate-300'
                            }`}
                    >
                        <div
                            className={`w-12 h-12 rounded-full flex items-center justify-center shadow-md flex-shrink-0 transition-all
                                ${themeColor === 'custom' ? 'ring-3 ring-offset-2 ring-slate-400' : ''}`}
                            style={{ backgroundColor: customColor }}
                        >
                            {themeColor === 'custom' ? (
                                <Check className="w-5 h-5 text-white drop-shadow-md" />
                            ) : (
                                <Pipette className="w-5 h-5 text-white drop-shadow-md" />
                            )}
                        </div>
                        <div className="flex-1 text-left">
                            <p className={`text-sm font-semibold ${themeColor === 'custom' ? 'text-secondary' : 'text-slate-600'}`}>
                                Warna Custom
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">Pilih warna sesuai keinginanmu</p>
                        </div>
                    </button>

                    {themeColor === 'custom' && (
                        <div className="mt-3 flex items-center gap-4 p-4 bg-slate-50 rounded-xl animate-fade-in">
                            <label className="relative cursor-pointer group">
                                <input
                                    type="color"
                                    value={customColor}
                                    onChange={(e) => handleCustomColorChange(e.target.value)}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                />
                                <div
                                    className="w-14 h-14 rounded-xl shadow-lg group-hover:scale-105 transition-transform border-2 border-white"
                                    style={{ backgroundColor: customColor }}
                                />
                            </label>
                            <div className="flex-1">
                                <label className="block text-xs font-medium text-slate-500 mb-1">Kode Warna (HEX)</label>
                                <input
                                    type="text"
                                    value={customColor}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) {
                                            setCustomColor(val);
                                            if (val.length === 7) {
                                                handleCustomColorChange(val);
                                            }
                                        }
                                    }}
                                    placeholder="#6366f1"
                                    className="w-full px-3 py-2 rounded-lg border border-border text-sm font-mono
                                        focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                                    maxLength={7}
                                />
                            </div>
                            <div
                                className="hidden sm:flex flex-col gap-1 items-center"
                            >
                                <div className="w-8 h-8 rounded-lg shadow-sm border border-border" style={{ backgroundColor: customColor }} />
                                <span className="text-[10px] text-slate-400">Preview</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Tampilan Menu Pelanggan (Layout Mode) */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-1">
                    <Layers className="w-5 h-5 text-primary" />
                    <div>
                        <h2 className="font-bold text-secondary">Tampilan Menu Pelanggan</h2>
                        <p className="text-xs text-slate-400">Pilih format visual menu yang dilihat pelanggan saat scan QR meja / pesan online</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    {/* Mode Banner Kategori (Foto 2) */}
                    <button
                        type="button"
                        onClick={() => setMenuLayout('banner')}
                        className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer relative flex flex-col justify-between ${
                            menuLayout === 'banner'
                                ? 'border-primary bg-primary/5 shadow-xs'
                                : 'border-border bg-white hover:border-slate-300'
                        }`}
                    >
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <span className="font-bold text-sm text-secondary flex items-center gap-1.5">
                                    <Sparkles className="w-4 h-4 text-orange-500" />
                                    Mode Banner Kategori
                                </span>
                                {menuLayout === 'banner' && (
                                    <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center">
                                        <Check className="w-3.5 h-3.5" />
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed mb-3">
                                Menampilkan kartu banner visual per kategori dengan foto makanan menggugah selera. Tampilan modern, bersih, dan interaktif.
                            </p>
                        </div>
                        {/* Mini Visual Preview */}
                        <div className="p-2.5 rounded-lg bg-neutral-100/90 border border-neutral-200 flex items-center justify-between">
                            <div className="space-y-1">
                                <div className="w-20 h-2.5 bg-neutral-400 rounded-full" />
                                <div className="w-12 h-1.5 bg-neutral-300 rounded-full" />
                            </div>
                            <div className="w-9 h-9 rounded-lg bg-orange-200/80 border border-orange-300/60" />
                        </div>
                    </button>

                    {/* Mode Grid Biasa */}
                    <button
                        type="button"
                        onClick={() => setMenuLayout('grid')}
                        className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer relative flex flex-col justify-between ${
                            menuLayout === 'grid'
                                ? 'border-primary bg-primary/5 shadow-xs'
                                : 'border-border bg-white hover:border-slate-300'
                        }`}
                    >
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <span className="font-bold text-sm text-secondary flex items-center gap-1.5">
                                    <LayoutGrid className="w-4 h-4 text-slate-600" />
                                    Mode Grid Standar
                                </span>
                                {menuLayout === 'grid' && (
                                    <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center">
                                        <Check className="w-3.5 h-3.5" />
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed mb-3">
                                Menampilkan langsung daftar menu dalam kotak grid 2 kolom standar tanpa banner kategori (tampilan klasik eMakan).
                            </p>
                        </div>
                        {/* Mini Visual Preview */}
                        <div className="p-2.5 rounded-lg bg-neutral-100/90 border border-neutral-200 grid grid-cols-2 gap-2">
                            <div className="h-9 rounded-lg bg-neutral-300" />
                            <div className="h-9 rounded-lg bg-neutral-300" />
                        </div>
                    </button>
                </div>
            </div>

            {/* Voucher & Kode Promo Warung */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-1">
                    <Tag className="w-5 h-5 text-primary" />
                    <div>
                        <h2 className="font-bold text-secondary">Voucher & Kode Promo Warung</h2>
                        <p className="text-xs text-slate-400">Buat kode diskon yang bisa dipakai pelanggan saat checkout QRIS</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <input
                        type="text"
                        placeholder="Kode (misal: MAKAN10)"
                        value={newVoucherCode}
                        onChange={(e) => setNewVoucherCode(e.target.value.toUpperCase())}
                        className="px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono font-bold uppercase outline-none focus:border-primary"
                    />
                    <select
                        value={newVoucherType}
                        onChange={(e) => setNewVoucherType(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-border bg-white text-xs font-semibold outline-none focus:border-primary"
                    >
                        <option value="fixed">Potongan Rp (Nominal)</option>
                        <option value="percent">Diskon % (Persen)</option>
                    </select>
                    <input
                        type="number"
                        min={1}
                        placeholder={newVoucherType === 'percent' ? 'Persen (1-100)' : 'Nominal Rp (misal: 5000)'}
                        value={newVoucherValue}
                        onChange={(e) => setNewVoucherValue(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono outline-none focus:border-primary"
                    />
                    <input
                        type="number"
                        min={0}
                        placeholder="Min. Belanja Rp"
                        value={newVoucherMinOrder}
                        onChange={(e) => setNewVoucherMinOrder(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono outline-none focus:border-primary"
                    />
                    <input
                        type="number"
                        min={0}
                        placeholder="Kuota (0 = Bebas)"
                        value={newVoucherQuota}
                        onChange={(e) => setNewVoucherQuota(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-border bg-white text-xs font-mono outline-none focus:border-primary"
                    />
                    <div className="flex gap-2">
                        <input
                            type="date"
                            title="Berlaku sampai tanggal (opsional)"
                            value={newVoucherExpiry}
                            onChange={(e) => setNewVoucherExpiry(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-lg border border-border bg-white text-xs outline-none focus:border-primary"
                        />
                        <button
                            type="button"
                            onClick={handleAddVoucher}
                            className="px-3 py-2 rounded-lg bg-secondary hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Buat</span>
                        </button>
                    </div>
                </div>

                {vouchers.length > 0 && (
                    <div className="divide-y divide-slate-100 border border-border rounded-xl overflow-hidden">
                        {vouchers.map((v) => (
                            <div key={v.id} className="flex items-center justify-between gap-3 px-4 py-3 bg-white text-xs">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono font-bold text-secondary bg-slate-100 px-2 py-0.5 rounded">
                                            {v.code}
                                        </span>
                                        <span className="font-bold text-emerald-700">
                                            {v.type === 'percent'
                                                ? `Diskon ${v.value}%`
                                                : `Potongan Rp ${Number(v.value).toLocaleString('id-ID')}`}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Min. belanja: Rp {Number(v.minOrder || 0).toLocaleString('id-ID')}
                                        {' • '}
                                        {Number(v.quota) > 0
                                            ? `Terpakai: ${Number(v.usedCount) || 0}/${v.quota}`
                                            : `Terpakai: ${Number(v.usedCount) || 0}x (Tanpa batas)`}
                                        {v.expiresAt ? ` • Exp: ${v.expiresAt}` : ''}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => handleToggleVoucher(v.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                            v.active
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                                        }`}
                                    >
                                        {v.active ? 'Aktif' : 'Nonaktif'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteVoucher(v.id)}
                                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Keamanan Akses Staf / Mode Kasir (PIN Owner) */}
            <div className="bg-white rounded-2xl border border-border p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-1">
                    <Lock className="w-5 h-5 text-primary" />
                    <div>
                        <h2 className="font-bold text-secondary">Keamanan Akses Staf (PIN Owner)</h2>
                        <p className="text-xs text-slate-400">
                            Kunci menu sensitif (Saldo &amp; Penarikan, Laporan Omset, Langganan, Pengaturan) saat kasir dipakai karyawan
                        </p>
                    </div>
                </div>

                <label className="flex items-center gap-2.5 p-3.5 rounded-xl border border-border bg-slate-50 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={staffModeEnabled}
                        onChange={(e) => setStaffModeEnabled(e.target.checked)}
                        className="w-4 h-4 accent-primary"
                    />
                    <span className="text-xs font-bold text-secondary">
                        Aktifkan Mode Pembatasan Staf (Wajib PIN Owner untuk menu sensitif)
                    </span>
                </label>

                <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                        PIN Owner (4–6 digit angka)
                    </label>
                    <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={ownerPin}
                        onChange={(e) => setOwnerPin(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="Masukkan 4-6 digit PIN Owner"
                        className="w-full sm:w-64 px-3.5 py-2.5 rounded-xl border border-border text-sm font-mono tracking-widest outline-none focus:border-primary"
                    />
                    <p className="text-[11px] text-slate-400">
                        Saat aktif, karyawan tetap bisa mengakses Dashboard, Kasir (POS), Pesanan, Live Chat, Menu, Kategori, Meja, &amp; QR Online.
                    </p>
                </div>
            </div>

            {/* Save Button */}
            <Button onClick={handleSave} loading={saving} className="w-full">
                <Save className="w-4 h-4" /> Simpan Pengaturan
            </Button>

            {/* Sticky Unsaved Changes Warning Bar */}
            {hasUnsavedChanges && (
                <div className="sticky bottom-4 z-30 bg-amber-50 border border-amber-300 rounded-2xl p-3.5 sm:px-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                    <div className="flex items-center gap-2.5 text-amber-950">
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                        <div>
                            <p className="text-xs font-bold">Ada perubahan yang belum disimpan!</p>
                            <p className="text-[11px] text-amber-800">
                                Klik Simpan Pengaturan agar perubahan toko, logo, voucher, atau PIN tidak hilang.
                            </p>
                        </div>
                    </div>
                    <Button onClick={handleSave} loading={saving} size="sm" className="shrink-0">
                        <Save className="w-3.5 h-3.5" /> Simpan Sekarang
                    </Button>
                </div>
            )}

            <ImageEditorModal
                isOpen={!!editorState}
                file={editorState?.file || null}
                onClose={() => setEditorState(null)}
                onConfirm={handleConfirmEditedMedia}
                title={editorState?.type === 'logo' ? 'Edit Logo Warung' : 'Edit Banner Warung'}
                defaultAspect={editorState?.type === 'logo' ? '1:1' : '16:9'}
                aspectOptions={editorState?.type === 'logo' ? ['1:1', 'free', '4:3'] : ['16:9', '3:1', '4:3', 'free']}
            />
        </div>
    );
}
