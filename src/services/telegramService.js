import { getCachedPlatformSettings } from './platformService';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function formatRupiah(amount) {
    return `Rp ${(Number(amount) || 0).toLocaleString('id-ID')}`;
}

export async function sendTelegramNotification({ message, photoUrl = '', chatIdOverride = '' }) {
    try {
        const cachedCfg = getCachedPlatformSettings();
        const chatId = chatIdOverride || cachedCfg?.telegramChatId || '';

        const res = await fetch('/api/telegram/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message,
                photoUrl,
                chatId,
            }),
        });
        return await res.json();
    } catch (err) {
        return { success: false, error: err?.message || 'Network error' };
    }
}

export function notifyPaymentProofUploaded({ orderId, storeId, customerName, amount, proofUrl }) {
    const msg = [
        '📸 <b>BUKTI TRANSFER BARU (PERLU VERIFIKASI)</b>',
        '',
        `• <b>Order ID:</b> <code>#${escapeHtml(String(orderId || '').slice(0, 8))}</code>`,
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}`,
        `• <b>Nominal:</b> <b>${formatRupiah(amount)}</b>`,
        `• <b>Store ID:</b> <code>${escapeHtml(storeId || '-')}</code>`,
        '',
        '👉 Cek & verifikasi di <b>emakan.biz.id/master-portal</b>',
    ].join('\n');

    return sendTelegramNotification({ message: msg, photoUrl: proofUrl || '' });
}

export function notifyQrisVerifiedManual({ orderId, customerName, amount }) {
    const msg = [
        '✅ <b>PEMBAYARAN QRIS DIVERIFIKASI ADMIN</b>',
        '',
        `• <b>Order ID:</b> <code>#${escapeHtml(String(orderId || '').slice(0, 8))}</code>`,
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}`,
        `• <b>Nominal:</b> <b>${formatRupiah(amount)}</b>`,
    ].join('\n');

    return sendTelegramNotification({ message: msg });
}

export function notifyWithdrawalRequested({ storeName, amount, bankName, accountNumber, accountHolder }) {
    const msg = [
        '🏦 <b>PENGAJUAN PENARIKAN SALDO (WITHDRAW)</b>',
        '',
        `• <b>Merchant:</b> ${escapeHtml(storeName || 'Restoran')}`,
        `• <b>Nominal:</b> <b>${formatRupiah(amount)}</b>`,
        `• <b>Tujuan:</b> ${escapeHtml(bankName)} - <code>${escapeHtml(accountNumber)}</code>`,
        `• <b>Atas Nama:</b> ${escapeHtml(accountHolder)}`,
        '',
        '👉 Proses pencairan di <b>emakan.biz.id/master-portal</b>',
    ].join('\n');

    return sendTelegramNotification({ message: msg });
}

export function notifyNewMerchantRegistered({ storeName, email, approvalStatus }) {
    const statusLabel =
        approvalStatus === 'pending_approval' ? '🛡️ Menunggu Persetujuan' : '⚡ Langsung Aktif';
    const msg = [
        '🏪 <b>MERCHANT / WARUNG BARU TERDAFTAR</b>',
        '',
        `• <b>Nama Warung:</b> ${escapeHtml(storeName || 'Resto eMakan')}`,
        `• <b>Email Owner:</b> ${escapeHtml(email || '-')}`,
        `• <b>Status:</b> ${statusLabel}`,
    ].join('\n');

    return sendTelegramNotification({ message: msg });
}

export function notifySubscriptionExtended({ storeName, planLabel, amount }) {
    const msg = [
        '👑 <b>PERPANJANGAN LANGGANAN MERCHANT</b>',
        '',
        `• <b>Merchant:</b> ${escapeHtml(storeName || 'Restoran')}`,
        `• <b>Paket:</b> ${escapeHtml(planLabel || 'Pro')}`,
        `• <b>Nominal:</b> <b>${formatRupiah(amount)}</b>`,
    ].join('\n');

    return sendTelegramNotification({ message: msg });
}

export function notifyMasterPinLocked({ attempts }) {
    const msg = [
        '🚨 <b>ALERT KEAMANAN MASTER PORTAL</b>',
        '',
        `Percobaan gagal Master PIN sebanyak <b>${attempts}x</b>.`,
        'Akses Master Portal dikunci otomatis selama <b>15 menit</b>.',
    ].join('\n');

    return sendTelegramNotification({ message: msg });
}
