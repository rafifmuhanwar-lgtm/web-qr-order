import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { getMenusByStore, addMenu, updateMenu, deleteMenu, uploadMenuImage } from '../../services/menuService';
import { getCategoriesByStore } from '../../services/categoryService';
import { getStore, updateStore } from '../../services/storeService';
import { supabase } from '../../config/supabase';
import { Plus, Pencil, Trash2, ImagePlus, UtensilsCrossed, Flame, Package, Layers } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ImageEditorModal from '../../components/ui/ImageEditorModal';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import toast from 'react-hot-toast';

const initialForm = {
    name: '',
    price: '',
    description: '',
    categoryId: '',
    isAvailable: true,
    imageUrl: '',
    isBundle: false,
    bundleItemsText: '',
    isBestSeller: false,
    variants: [],
};

export default function MenuManagePage() {
    const { storeId } = useAuth();
    const [menus, setMenus] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState(initialForm);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [pendingImageFile, setPendingImageFile] = useState(null);
    const [menuMeta, setMenuMeta] = useState({});

    const fetchData = useCallback(async () => {
        try {
            const [menuData, catData, storeData] = await Promise.all([
                getMenusByStore(storeId),
                getCategoriesByStore(storeId),
                getStore(storeId),
            ]);
            setMenus(menuData);
            setCategories(catData);
            setMenuMeta(storeData?.menuMeta || {});
        } catch {
            toast.error('Gagal memuat data');
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        if (storeId) fetchData();
    }, [storeId, fetchData]);

    const openAdd = () => {
        setForm(initialForm);
        setEditingId(null);
        setModalOpen(true);
    };

    const openEdit = (menu) => {
        const meta = menuMeta[menu.id] || {};
        setForm({
            name: menu.name,
            price: menu.price.toString(),
            description: menu.description || '',
            categoryId: menu.categoryId || '',
            isAvailable: menu.isAvailable !== false,
            imageUrl: menu.imageUrl || menu.image || '',
            isBundle: Boolean(meta.isBundle),
            bundleItemsText: meta.bundleItemsText || '',
            isBestSeller: Boolean(meta.isBestSeller),
            variants: Array.isArray(meta.variants) ? meta.variants : [],
        });
        setEditingId(menu.id);
        setModalOpen(true);
    };

    // Variant Builder Helpers
    const addVariantGroup = () => {
        setForm((prev) => ({
            ...prev,
            variants: [
                ...prev.variants,
                {
                    id: `vg_${Date.now()}`,
                    name: '',
                    required: false,
                    options: [{ id: `vo_${Date.now()}`, name: '', price: 0 }],
                },
            ],
        }));
    };

    const updateVariantGroup = (gIdx, field, val) => {
        setForm((prev) => {
            const next = [...prev.variants];
            next[gIdx] = { ...next[gIdx], [field]: val };
            return { ...prev, variants: next };
        });
    };

    const removeVariantGroup = (gIdx) => {
        setForm((prev) => ({
            ...prev,
            variants: prev.variants.filter((_, idx) => idx !== gIdx),
        }));
    };

    const addVariantOption = (gIdx) => {
        setForm((prev) => {
            const next = [...prev.variants];
            next[gIdx] = {
                ...next[gIdx],
                options: [
                    ...(next[gIdx].options || []),
                    { id: `vo_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: '', price: 0 },
                ],
            };
            return { ...prev, variants: next };
        });
    };

    const updateVariantOption = (gIdx, oIdx, field, val) => {
        setForm((prev) => {
            const next = [...prev.variants];
            const opts = [...(next[gIdx].options || [])];
            opts[oIdx] = { ...opts[oIdx], [field]: val };
            next[gIdx] = { ...next[gIdx], options: opts };
            return { ...prev, variants: next };
        });
    };

    const removeVariantOption = (gIdx, oIdx) => {
        setForm((prev) => {
            const next = [...prev.variants];
            next[gIdx] = {
                ...next[gIdx],
                options: (next[gIdx].options || []).filter((_, idx) => idx !== oIdx),
            };
            return { ...prev, variants: next };
        });
    };

    const processAndUploadImage = async (fileToUpload) => {
        setUploading(true);
        try {
            const url = await uploadMenuImage(fileToUpload);
            setForm((prev) => ({ ...prev, imageUrl: url }));
            toast.success('Foto berhasil diupload');
        } catch {
            toast.error('Gagal upload foto');
        } finally {
            setUploading(false);
        }
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            toast.error('Ukuran file maks 10MB');
            return;
        }
        if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
            await processAndUploadImage(file);
            return;
        }
        setPendingImageFile(file);
    };

    const handleConfirmEditedImage = async (editedFile) => {
        setPendingImageFile(null);
        await processAndUploadImage(editedFile);
    };

    const handleSave = async () => {
        if (!form.name || !form.price) {
            toast.error('Nama dan harga wajib diisi');
            return;
        }
        setSaving(true);
        try {
            const data = {
                storeId,
                name: form.name,
                price: Number(form.price),
                description: form.description,
                categoryId: form.categoryId || null,
                isAvailable: form.isAvailable,
                imageUrl: form.imageUrl,
            };

            let targetId = editingId;
            if (editingId) {
                await updateMenu(editingId, data);
                toast.success('Menu diperbarui');
            } else {
                targetId = await addMenu(data);
                toast.success('Menu ditambahkan');
            }

            // Clean & save variants/bundle/bestSeller metadata in store config (100% schema-safe)
            if (targetId) {
                const cleanedVariants = (form.variants || [])
                    .filter((g) => g.name && g.name.trim())
                    .map((g) => ({
                        id: g.id,
                        name: g.name.trim(),
                        required: Boolean(g.required),
                        options: (g.options || [])
                            .filter((o) => o.name && o.name.trim())
                            .map((o) => ({
                                id: o.id,
                                name: o.name.trim(),
                                price: Math.max(0, Number(o.price) || 0),
                            })),
                    }))
                    .filter((g) => g.options.length > 0);

                const nextMenuMeta = {
                    ...menuMeta,
                    [targetId]: {
                        isBundle: Boolean(form.isBundle),
                        bundleItemsText: form.isBundle ? (form.bundleItemsText || '').trim() : '',
                        isBestSeller: Boolean(form.isBestSeller),
                        variants: cleanedVariants,
                    },
                };
                await updateStore(storeId, { menuMeta: nextMenuMeta });
                setMenuMeta(nextMenuMeta);
            }

            setModalOpen(false);
            fetchData();
        } catch {
            toast.error('Gagal menyimpan menu');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id, name) => {
        if (!confirm(`Hapus menu "${name}"?`)) return;
        try {
            await deleteMenu(id);
            toast.success('Menu dihapus');
            fetchData();
        } catch {
            toast.error('Gagal menghapus menu');
        }
    };

    const toggleAvailability = async (menu) => {
        const nextVal = menu.isAvailable === false;
        setMenus((prev) => prev.map((m) => (m.id === menu.id ? { ...m, isAvailable: nextVal } : m)));
        try {
            await updateMenu(menu.id, { isAvailable: nextVal });
            toast.success(nextVal ? 'Menu tersedia kembali' : 'Menu ditandai HABIS');
        } catch {
            setMenus((prev) => prev.map((m) => (m.id === menu.id ? { ...m, isAvailable: !nextVal } : m)));
            toast.error('Gagal mengubah status stok');
        }
    };

    const handleAutoDetectBestSeller = async () => {
        const toastId = toast.loading('Menganalisis menu terlaris dari penjualan...');
        try {
            const { data: paidOrders } = await supabase
                .from('orders')
                .select('items')
                .eq('storeId', storeId)
                .eq('paymentStatus', 'paid');

            const counts = {};
            (paidOrders || []).forEach((o) => {
                (o.items || []).forEach((item) => {
                    const mId = item.menuId || item.id;
                    if (mId) counts[mId] = (counts[mId] || 0) + (Number(item.quantity) || 1);
                });
            });

            const topIds = Object.entries(counts)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([id]) => id);

            if (topIds.length === 0) {
                toast('Belum ada riwayat pesanan lunas untuk analisis Best Seller', { id: toastId, icon: 'ℹ️' });
                return;
            }

            const nextMeta = { ...menuMeta };
            menus.forEach((m) => {
                nextMeta[m.id] = {
                    ...(nextMeta[m.id] || {}),
                    isBestSeller: topIds.includes(m.id),
                };
            });

            await updateStore(storeId, { menuMeta: nextMeta });
            setMenuMeta(nextMeta);
            toast.success(`${topIds.length} menu terlaris otomatis ditandai Best Seller!`, { id: toastId });
        } catch {
            toast.error('Gagal menganalisis Best Seller', { id: toastId });
        }
    };

    const formatPrice = (price) => {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(price);
    };

    if (loading) return <Spinner />;

    return (
        <div className="animate-fade-in space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-secondary">Manajemen Menu</h1>
                    <p className="text-slate-500 text-sm">{menus.length} menu terdaftar</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleAutoDetectBestSeller}>
                        <Flame className="w-4 h-4 text-orange-500" /> Auto Best Seller
                    </Button>
                    <Button onClick={openAdd}>
                        <Plus className="w-4 h-4" /> Tambah Menu
                    </Button>
                </div>
            </div>

            {menus.length === 0 ? (
                <EmptyState icon={UtensilsCrossed} title="Belum ada menu" description="Tambahkan menu pertama Anda" />
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {menus.map((menu) => (
                        <div key={menu.id} className="bg-white rounded-2xl border border-border overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                            <div className="aspect-video bg-slate-100 relative overflow-hidden">
                                {menu.imageUrl ? (
                                    <img src={menu.imageUrl} alt={menu.name} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                        <UtensilsCrossed className="w-10 h-10 text-slate-300" />
                                    </div>
                                )}
                                <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                                    {menuMeta[menu.id]?.isBestSeller && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500 text-white shadow-xs">
                                            <Flame className="w-3 h-3" /> Best Seller
                                        </span>
                                    )}
                                    {menuMeta[menu.id]?.isBundle && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white shadow-xs">
                                            <Package className="w-3 h-3" /> Paket Hemat
                                        </span>
                                    )}
                                </div>
                                <div className="absolute top-2 right-2">
                                    <Badge status={menu.isAvailable !== false ? 'available' : 'unavailable'} />
                                </div>
                            </div>
                            <div className="p-4">
                                <div className="flex items-start justify-between gap-2">
                                    <h3 className="font-bold text-secondary">{menu.name}</h3>
                                    {menuMeta[menu.id]?.variants?.length > 0 && (
                                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                            {menuMeta[menu.id].variants.length} Varian
                                        </span>
                                    )}
                                </div>
                                <p className="text-primary font-bold mt-1">{formatPrice(menu.price)}</p>
                                {menuMeta[menu.id]?.isBundle && menuMeta[menu.id]?.bundleItemsText && (
                                    <p className="text-[11px] text-indigo-700 bg-indigo-50 px-2 py-1 rounded-lg mt-1.5 font-medium">
                                        Isi: {menuMeta[menu.id].bundleItemsText}
                                    </p>
                                )}
                                {menu.description && (
                                    <p className="text-slate-400 text-xs mt-1 line-clamp-2">{menu.description}</p>
                                )}
                                <div className="flex items-center gap-2 mt-4">
                                    <button
                                        onClick={() => toggleAvailability(menu)}
                                        className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1.5
                      ${menu.isAvailable !== false ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200' : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'}`}
                                        title="Klik untuk ubah stok Tersedia / Habis"
                                    >
                                        <span className={`w-2 h-2 rounded-full ${menu.isAvailable !== false ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                        {menu.isAvailable !== false ? 'Stok Tersedia' : 'Stok Habis'}
                                    </button>
                                    <button onClick={() => openEdit(menu)} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer">
                                        <Pencil className="w-4 h-4 text-slate-600" />
                                    </button>
                                    <button onClick={() => handleDelete(menu.id, menu.name)} className="p-2 rounded-lg bg-red-50 hover:bg-red-100 cursor-pointer">
                                        <Trash2 className="w-4 h-4 text-red-500" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Add/Edit Modal */}
            <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Menu' : 'Tambah Menu'}>
                <div className="space-y-4">
                    <Input
                        label="Nama Menu"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Nasi Goreng"
                    />
                    <Input
                        label="Harga (Rp)"
                        type="number"
                        value={form.price}
                        onChange={(e) => setForm({ ...form, price: e.target.value })}
                        placeholder="25000"
                    />
                    <div className="space-y-1.5">
                        <label className="block text-sm font-medium text-slate-700">Kategori</label>
                        <select
                            value={form.categoryId}
                            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-border bg-white text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                        >
                            <option value="">Pilih Kategori</option>
                            {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>{cat.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="space-y-1.5">
                        <label className="block text-sm font-medium text-slate-700">Deskripsi</label>
                        <textarea
                            value={form.description}
                            onChange={(e) => setForm({ ...form, description: e.target.value })}
                            placeholder="Deskripsi singkat menu..."
                            className="w-full p-3 rounded-xl border border-border text-sm resize-none h-20 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="block text-sm font-medium text-slate-700">Foto Menu</label>
                        {form.imageUrl && (
                            <img src={form.imageUrl} alt="preview" className="w-full h-32 object-cover rounded-xl mb-2" />
                        )}
                        <label className="flex items-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-border hover:border-primary/30 cursor-pointer transition-colors">
                            <ImagePlus className="w-5 h-5 text-slate-400" />
                            <span className="text-sm text-slate-500">{uploading ? 'Mengupload...' : 'Pilih & edit foto (maks 10MB)'}</span>
                            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                        </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 pt-1">
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.isAvailable}
                                onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
                                className="w-4 h-4 accent-primary"
                            />
                            <span className="text-xs font-medium text-slate-700">Stok Tersedia</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.isBestSeller}
                                onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                                className="w-4 h-4 accent-orange-500"
                            />
                            <span className="text-xs font-medium text-slate-700">Tandai Best Seller</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.isBundle}
                                onChange={(e) => setForm({ ...form, isBundle: e.target.checked })}
                                className="w-4 h-4 accent-indigo-600"
                            />
                            <span className="text-xs font-medium text-slate-700">Paket Bundling / Hemat</span>
                        </label>
                    </div>

                    {form.isBundle && (
                        <Input
                            label="Rincian Isi Paket Bundling"
                            value={form.bundleItemsText}
                            onChange={(e) => setForm({ ...form, bundleItemsText: e.target.value })}
                            placeholder="Contoh: 1x Nasi Goreng + 1x Es Teh Manis"
                        />
                    )}

                    {/* Varian & Topping Builder */}
                    <div className="border-t border-border pt-3 space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <Layers className="w-4 h-4 text-primary" />
                                <span className="text-xs font-bold text-secondary">Varian & Topping (Opsional)</span>
                            </div>
                            <button
                                type="button"
                                onClick={addVariantGroup}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-secondary cursor-pointer"
                            >
                                + Tambah Grup
                            </button>
                        </div>

                        {form.variants.map((group, gIdx) => (
                            <div key={group.id} className="p-3 rounded-xl border border-border bg-slate-50/70 space-y-2.5">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        placeholder="Nama grup (misal: Level Pedas / Topping)"
                                        value={group.name}
                                        onChange={(e) => updateVariantGroup(gIdx, 'name', e.target.value)}
                                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-border bg-white text-xs font-semibold outline-none focus:border-primary"
                                    />
                                    <label className="flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer shrink-0">
                                        <input
                                            type="checkbox"
                                            checked={group.required}
                                            onChange={(e) => updateVariantGroup(gIdx, 'required', e.target.checked)}
                                            className="accent-primary"
                                        />
                                        Wajib
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => removeVariantGroup(gIdx)}
                                        className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>

                                <div className="space-y-1.5 pl-2">
                                    {(group.options || []).map((opt, oIdx) => (
                                        <div key={opt.id} className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                placeholder="Opsi (misal: Level 3 / +Telur)"
                                                value={opt.name}
                                                onChange={(e) => updateVariantOption(gIdx, oIdx, 'name', e.target.value)}
                                                className="flex-1 px-2.5 py-1 rounded-lg border border-border bg-white text-xs outline-none focus:border-primary"
                                            />
                                            <div className="flex items-center rounded-lg border border-border bg-white overflow-hidden w-28">
                                                <span className="px-1.5 text-[10px] text-slate-400 bg-slate-50 border-r border-border py-1">+Rp</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={opt.price}
                                                    onChange={(e) => updateVariantOption(gIdx, oIdx, 'price', e.target.value)}
                                                    className="w-full px-1.5 py-1 text-xs font-mono outline-none"
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => removeVariantOption(gIdx, oIdx)}
                                                className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => addVariantOption(gIdx)}
                                        className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                                    >
                                        + Tambah Opsi
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="flex gap-3 pt-2">
                        <Button variant="ghost" onClick={() => setModalOpen(false)} className="flex-1">Batal</Button>
                        <Button onClick={handleSave} loading={saving} className="flex-1">
                            {editingId ? 'Perbarui' : 'Simpan'}
                        </Button>
                    </div>
                </div>
            </Modal>

            <ImageEditorModal
                isOpen={!!pendingImageFile}
                file={pendingImageFile}
                onClose={() => setPendingImageFile(null)}
                onConfirm={handleConfirmEditedImage}
                title="Edit Foto Produk"
                defaultAspect="1:1"
                aspectOptions={['free', '1:1', '4:3', '16:9']}
            />
        </div>
    );
}
