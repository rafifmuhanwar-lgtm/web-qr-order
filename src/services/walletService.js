import { getStore, updateStore } from './storeService';
import { broadcastOrderChange } from './orderService';
import { fetchPlatformSettings, getCachedPlatformSettings } from './platformService';
import { notifyWithdrawalRequested } from './telegramService';
import { triggerStorePushNotification } from './fcmService';

export const POPULAR_BANKS = [
    { code: 'BCA', name: 'Bank Central Asia (BCA)', type: 'bank' },
    { code: 'MANDIRI', name: 'Bank Mandiri', type: 'bank' },
    { code: 'BRI', name: 'Bank Rakyat Indonesia (BRI)', type: 'bank' },
    { code: 'BNI', name: 'Bank Negara Indonesia (BNI)', type: 'bank' },
    { code: 'BSI', name: 'Bank Syariah Indonesia (BSI)', type: 'bank' },
    { code: 'CIMB', name: 'CIMB Niaga', type: 'bank' },
    { code: 'PERMATA', name: 'Bank Permata', type: 'bank' },
    { code: 'GOPAY', name: 'GoPay', type: 'ewallet' },
    { code: 'OVO', name: 'OVO', type: 'ewallet' },
    { code: 'DANA', name: 'DANA', type: 'ewallet' },
    { code: 'SHOPEEPAY', name: 'ShopeePay', type: 'ewallet' },
];

export const MIN_WITHDRAWAL_AMOUNT = 20000;
export const SETTLEMENT_HOLD_MS = 24 * 60 * 60 * 1000; // Settlement H+1 (24 jam)

function getPaidTimestampMs(order) {
    if (order?.notes && typeof order.notes === 'string' && order.notes.startsWith('{')) {
        try {
            const parsed = JSON.parse(order.notes);
            if (parsed.paidAt) {
                const t = new Date(parsed.paidAt).getTime();
                if (!isNaN(t)) return t;
            }
        } catch {
            // ignore
        }
    }
    const raw = order?.createdAt || order?.created_at;
    const t = raw ? new Date(raw).getTime() : 0;
    return isNaN(t) ? 0 : t;
}

/**
 * Hitung kalkulasi saldo Escrow dari pesanan dan penarikan (dengan aturan Settlement H+1 / 24 jam)
 */
export function calculateWalletSummary(orders = [], withdrawals = []) {
    // 1. Total Pemasukan HANYA dari pesanan QRIS yang sudah lunas (uang Cash POS diterima langsung di laci kasir)
    const paidOrders = orders.filter(
        (o) =>
            o.paymentStatus === 'paid' &&
            o.paymentMethod !== 'cash' &&
            o.status !== 'cancelled' &&
            o.orderType !== 'customer_chat' &&
            o.orderType !== 'inquiry'
    );

    const nowMs = Date.now();
    let grossRevenue = 0;
    let settledRevenue = 0;
    let pendingSettlement = 0;

    paidOrders.forEach((o) => {
        const price = Number(o.totalPrice) || 0;
        grossRevenue += price;
        const paidMs = getPaidTimestampMs(o);
        if (!paidMs || nowMs - paidMs >= SETTLEMENT_HOLD_MS) {
            settledRevenue += price;
        } else {
            pendingSettlement += price;
        }
    });

    // 2. Hitung penarikan
    const completedPayouts = withdrawals
        .filter((w) => w.status === 'completed')
        .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

    const pendingPayouts = withdrawals
        .filter((w) => w.status === 'pending')
        .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

    const availableBalance = Math.max(0, settledRevenue - completedPayouts - pendingPayouts);

    return {
        grossRevenue,
        settledRevenue,
        pendingSettlement,
        availableBalance,
        pendingBalance: pendingPayouts,
        totalWithdrawn: completedPayouts,
        paidOrdersCount: paidOrders.length,
    };
}

/**
 * Ambil data dompet dan riwayat penarikan toko
 */
export async function getStoreWallet(storeId, orders = []) {
    if (!storeId) return null;
    const store = await getStore(storeId);
    if (!store) return null;

    const withdrawals = Array.isArray(store.withdrawals) ? store.withdrawals : [];
    const summary = calculateWalletSummary(orders, withdrawals);

    return {
        ...summary,
        bankAccount: store.bankAccount || null,
        withdrawals: withdrawals.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
        storeName: store.name || 'Restoran',
    };
}

/**
 * Simpan rekening bank atau nomor e-wallet pencairan
 */
export async function saveStoreBankAccount(storeId, bankAccount) {
    if (!storeId) throw new Error('ID Toko tidak valid');
    if (!bankAccount?.bankName || !bankAccount?.accountNumber || !bankAccount?.accountHolder) {
        throw new Error('Informasi rekening belum lengkap');
    }

    const payload = {
        bankName: bankAccount.bankName.trim(),
        accountNumber: bankAccount.accountNumber.trim(),
        accountHolder: bankAccount.accountHolder.trim(),
        updatedAt: new Date().toISOString(),
    };

    await updateStore(storeId, { bankAccount: payload });
    return payload;
}

/**
 * Buat pengajuan penarikan saldo (Withdrawal Request)
 */
export async function submitWithdrawalRequest(storeId, { amount, bankAccount, notes }, orders = []) {
    if (!storeId) throw new Error('ID Toko tidak valid');

    const platformCfg = await fetchPlatformSettings().catch(() => getCachedPlatformSettings());
    const minWithdrawal = Math.max(0, Number(platformCfg?.minWithdrawalAmount ?? MIN_WITHDRAWAL_AMOUNT));

    const numAmount = parseInt(amount, 10);
    if (isNaN(numAmount) || numAmount < minWithdrawal) {
        throw new Error(`Minimal penarikan adalah Rp ${minWithdrawal.toLocaleString('id-ID')}`);
    }

    const store = await getStore(storeId);
    if (!store) throw new Error('Data toko tidak ditemukan');

    const currentWithdrawals = Array.isArray(store.withdrawals) ? store.withdrawals : [];
    const summary = calculateWalletSummary(orders, currentWithdrawals);

    if (numAmount > summary.availableBalance) {
        throw new Error(
            `Saldo siap tarik (Settlement H+1) tidak mencukupi (Tersedia: Rp ${summary.availableBalance.toLocaleString('id-ID')})`
        );
    }

    const targetBank = bankAccount || store.bankAccount;
    if (!targetBank?.bankName || !targetBank?.accountNumber || !targetBank?.accountHolder) {
        throw new Error('Rekening tujuan pencairan belum ditentukan');
    }

    const newWithdrawal = {
        id: `WD-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
        storeId,
        amount: numAmount,
        bankName: targetBank.bankName,
        accountNumber: targetBank.accountNumber,
        accountHolder: targetBank.accountHolder,
        status: 'pending', // pending, completed, rejected
        createdAt: new Date().toISOString(),
        completedAt: null,
        notes: notes?.trim() || 'Penarikan saldo escrow resto',
        adminFee: 0,
        netAmount: numAmount,
    };

    const updatedWithdrawals = [newWithdrawal, ...currentWithdrawals];

    await updateStore(storeId, {
        withdrawals: updatedWithdrawals,
        bankAccount: targetBank,
    });

    // Broadcast agar UI real-time terupdate
    broadcastOrderChange({
        storeId,
        type: 'withdrawal_request',
        withdrawalId: newWithdrawal.id,
        amount: numAmount,
    });

    notifyWithdrawalRequested({
        storeName: store.name,
        amount: numAmount,
        bankName: targetBank.bankName,
        accountNumber: targetBank.accountNumber,
        accountHolder: targetBank.accountHolder,
    });

    return newWithdrawal;
}

/**
 * Update status penarikan saldo (bisa dipanggil dari Portal Master Admin)
 */
export async function updateWithdrawalStatus(storeId, withdrawalId, status, rejectReason = '') {
    if (!storeId || !withdrawalId) throw new Error('Parameter tidak lengkap');

    const store = await getStore(storeId);
    if (!store) throw new Error('Data toko tidak ditemukan');

    const currentWithdrawals = Array.isArray(store.withdrawals) ? store.withdrawals : [];
    const targetWithdrawal = currentWithdrawals.find((w) => w.id === withdrawalId);
    const updatedWithdrawals = currentWithdrawals.map((w) => {
        if (w.id === withdrawalId) {
            return {
                ...w,
                status,
                completedAt: status === 'completed' ? new Date().toISOString() : w.completedAt,
                rejectReason: status === 'rejected' ? rejectReason : null,
            };
        }
        return w;
    });

    await updateStore(storeId, { withdrawals: updatedWithdrawals });

    broadcastOrderChange({
        storeId,
        type: 'withdrawal_status_change',
        withdrawalId,
        status,
    });

    const amountFormatted = Number(targetWithdrawal?.amount || 0).toLocaleString('id-ID');
    if (status === 'completed') {
        triggerStorePushNotification({
            storeId,
            title: '💸 Pencairan Saldo Disetujui',
            body: `Dana Rp ${amountFormatted} telah ditransfer ke rekening Anda.`,
            url: '/admin/wallet',
        });
    } else if (status === 'rejected') {
        triggerStorePushNotification({
            storeId,
            title: '❌ Pencairan Saldo Ditolak',
            body: `Pengajuan Rp ${amountFormatted} ditolak${rejectReason ? `: ${rejectReason}` : '.'}`,
            url: '/admin/wallet',
        });
    }

    return true;
}
