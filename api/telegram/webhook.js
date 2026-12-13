import { createClient } from '@supabase/supabase-js';
import { sendStoreFcmPush } from '../fcm/send.js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://swzbcxyaaqcmlqwbagbz.supabase.co';
const SUPABASE_KEY =
    process.env.VITE_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3emJjeHlhYXFjbWxxd2JhZ2J6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1MDkyODAsImV4cCI6MjEwNjA4NTI4MH0.hp_lz6JMmhLhWphmlqm3A3KYVrNzr_TbIMY5eSWdVdo';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const BOT_COMMANDS = [
    { command: 'start', description: 'Menu utama & daftar perintah bot' },
    { command: 'ringkasan', description: 'Ringkasan platform & omset hari ini' },
    { command: 'omset', description: 'Laporan omset hari ini, 7 hari & bulan ini' },
    { command: 'pending', description: 'Cek pesanan menunggu verifikasi bukti' },
    { command: 'verif', description: 'Verifikasi lunas order (/verif id_order)' },
    { command: 'order', description: 'Cek detail pesanan (/order id_order)' },
    { command: 'withdraw', description: 'Cek antrean penarikan saldo merchant' },
    { command: 'toko', description: 'Daftar merchant & status aktif' },
    { command: 'approval', description: 'Cek merchant menunggu persetujuan' },
    { command: 'setujui', description: 'Setujui merchant baru (/setujui id_toko)' },
    { command: 'maintenance', description: 'Atur mode pemeliharaan (on / off)' },
    { command: 'pengumuman', description: 'Atur pop-up pengumuman (on / off)' },
    { command: 'ping', description: 'Cek status server & database' },
    { command: 'myid', description: 'Lihat Chat ID Telegram Anda' },
];

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function rp(val) {
    return `Rp ${(Number(val) || 0).toLocaleString('id-ID')}`;
}

function parseJsonSafe(raw) {
    if (!raw || typeof raw !== 'string' || !raw.startsWith('{')) return {};
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

async function sendTelegramReply(botToken, chatId, text) {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text: text.slice(0, 4096),
            parse_mode: 'HTML',
            disable_web_page_preview: true,
        }),
    });
}

function getWibStartOfDay(daysAgo = 0) {
    const now = new Date();
    const wibMs = now.getTime() + 7 * 60 * 60 * 1000;
    const wibDate = new Date(wibMs);
    wibDate.setUTCHours(0, 0, 0, 0);
    wibDate.setUTCDate(wibDate.getUTCDate() - daysAgo);
    return new Date(wibDate.getTime() - 7 * 60 * 60 * 1000);
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const allowedChatId = process.env.TELEGRAM_CHAT_ID;

    if (!botToken) {
        return res.status(200).json({
            success: false,
            error: 'TELEGRAM_BOT_TOKEN belum dikonfigurasi di Environment Variables Vercel.',
        });
    }

    // Setup Webhook & Bot Menu Commands
    const isSetup =
        req.query?.action === 'setup' ||
        (req.method === 'POST' && req.body?.action === 'setup');

    if (isSetup) {
        try {
            const origin =
                req.body?.origin ||
                (req.headers.host ? `https://${req.headers.host}` : 'https://emakan.biz.id');
            const webhookUrl = `${origin.replace(/\/$/, '')}/api/telegram/webhook`;

            const [whRes, cmdRes] = await Promise.all([
                fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: webhookUrl }),
                }).then((r) => r.json()),
                fetch(`https://api.telegram.org/bot${botToken}/setMyCommands`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ commands: BOT_COMMANDS }),
                }).then((r) => r.json()),
            ]);

            return res.status(200).json({
                success: Boolean(whRes.ok && cmdRes.ok),
                webhookUrl,
                webhookResult: whRes,
                commandsResult: cmdRes,
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: err.message });
        }
    }

    if (req.method === 'GET') {
        return res.status(200).json({
            success: true,
            service: 'e makan Telegram Command Webhook',
            commandsCount: BOT_COMMANDS.length,
        });
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    const update = req.body || {};
    const message = update.message || update.edited_message;
    if (!message || !message.chat) {
        return res.status(200).json({ ok: true });
    }

    const chatId = String(message.chat.id);
    const rawText = String(message.text || '').trim();
    if (!rawText.startsWith('/')) {
        return res.status(200).json({ ok: true });
    }

    const parts = rawText.split(/\s+/);
    const cmd = parts[0].split('@')[0].toLowerCase();
    const arg = parts.slice(1).join(' ').trim();

    // /myid is always allowed so owner can discover their Chat ID
    if (cmd === '/myid') {
        await sendTelegramReply(
            botToken,
            chatId,
            `🆔 <b>Info Akun Telegram Anda:</b>\n• <b>Chat ID:</b> <code>${escapeHtml(chatId)}</code>\n• <b>Username:</b> @${escapeHtml(message.from?.username || '-')}`
        );
        return res.status(200).json({ ok: true });
    }

    // Strict Internal Authorization Check
    if (allowedChatId && chatId !== String(allowedChatId)) {
        await sendTelegramReply(
            botToken,
            chatId,
            '⛔ <b>Akses Ditolak.</b>\nBot ini hanya untuk kontrol internal Admin <b>e makan</b>.'
        );
        return res.status(200).json({ ok: true });
    }

    try {
        if (cmd === '/start' || cmd === '/help') {
            const helpText = [
                '🍽️ <b>BOT KONTROL INTERNAL e makan (RESTO &amp; MORE)</b>',
                '',
                '<b>📊 Monitoring &amp; Laporan:</b>',
                '• /ringkasan — Ringkasan platform &amp; omset hari ini',
                '• /omset — Laporan omset (Hari ini, 7 hari, Bulan ini)',
                '• /toko — Daftar merchant terdaftar',
                '• /withdraw — Antrean penarikan saldo merchant',
                '',
                '<b>💳 Verifikasi &amp; Pesanan:</b>',
                '• /pending — Pesanan menunggu verifikasi bukti bayar',
                '• /order <code>id</code> — Detail pesanan (contoh: <code>/order a0dfba</code>)',
                '• /verif <code>id</code> — Verifikasi lunas pesanan langsung',
                '',
                '<b>🛡️ Kontrol Platform &amp; Approval:</b>',
                '• /approval — Merchant menunggu persetujuan',
                '• /setujui <code>id</code> — Setujui merchant baru',
                '• /maintenance <code>on|off</code> — Kunci/buka order publik',
                '• /pengumuman <code>on|off</code> — Nyalakan/matikan pop-up info',
                '• /ping — Cek koneksi server &amp; Supabase',
                '• /myid — Lihat Chat ID Telegram',
            ].join('\n');
            await sendTelegramReply(botToken, chatId, helpText);
        } else if (cmd === '/ping') {
            const t0 = Date.now();
            const { error } = await supabase.from('stores').select('id').limit(1);
            const ms = Date.now() - t0;
            await sendTelegramReply(
                botToken,
                chatId,
                error
                    ? `⚠️ <b>Server Online</b>, tapi koneksi DB error: ${escapeHtml(error.message)}`
                    : `🟢 <b>e makan Server &amp; Supabase ONLINE!</b>\n• Latensi DB: <b>${ms} ms</b>\n• Domain: https://emakan.biz.id`
            );
        } else if (cmd === '/ringkasan') {
            const todayStart = getWibStartOfDay(0);
            const [storesRes, ordersRes] = await Promise.all([
                supabase.from('stores').select('id, name, address'),
                supabase
                    .from('orders')
                    .select('id, totalPrice, paymentStatus, status, createdAt, orderType')
                    .order('createdAt', { ascending: false })
                    .limit(500),
            ]);

            const stores = storesRes.data || [];
            const orders = ordersRes.data || [];
            const validPaid = orders.filter(
                (o) =>
                    o.paymentStatus === 'paid' &&
                    o.status !== 'cancelled' &&
                    o.orderType !== 'customer_chat' &&
                    o.orderType !== 'inquiry'
            );
            const todayPaid = validPaid.filter((o) => new Date(o.createdAt) >= todayStart);
            const todayOmset = todayPaid.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
            const pendingVerif = orders.filter(
                (o) => o.status === 'pending_verification' && o.paymentStatus !== 'paid'
            ).length;
            const pendingApproval = stores.filter(
                (s) => parseJsonSafe(s.address).approvalStatus === 'pending_approval'
            ).length;

            const reply = [
                '📊 <b>RINGKASAN PLATFORM e makan</b>',
                '',
                `• <b>Total Merchant:</b> ${stores.length} resto`,
                `• <b>Menunggu Approval:</b> ${pendingApproval} resto`,
                `• <b>Order Lunas Hari Ini:</b> ${todayPaid.length} pesanan`,
                `• <b>Omset Hari Ini:</b> <b>${rp(todayOmset)}</b>`,
                `• <b>Menunggu Verifikasi Bukti:</b> ${pendingVerif} pesanan`,
            ].join('\n');
            await sendTelegramReply(botToken, chatId, reply);
        } else if (cmd === '/omset') {
            const todayStart = getWibStartOfDay(0);
            const weekStart = getWibStartOfDay(6);
            const monthStart = getWibStartOfDay(29);

            const { data: orders } = await supabase
                .from('orders')
                .select('totalPrice, paymentStatus, status, createdAt, orderType')
                .eq('paymentStatus', 'paid')
                .gte('createdAt', monthStart.toISOString())
                .limit(1000);

            const paid = (orders || []).filter(
                (o) => o.status !== 'cancelled' && o.orderType !== 'customer_chat' && o.orderType !== 'inquiry'
            );
            const sumSince = (start) =>
                paid
                    .filter((o) => new Date(o.createdAt) >= start)
                    .reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
            const countSince = (start) => paid.filter((o) => new Date(o.createdAt) >= start).length;

            const reply = [
                '💰 <b>LAPORAN OMSET GLOBAL e makan</b>',
                '',
                `• <b>Hari Ini:</b> <b>${rp(sumSince(todayStart))}</b> (${countSince(todayStart)} order)`,
                `• <b>7 Hari Terakhir:</b> <b>${rp(sumSince(weekStart))}</b> (${countSince(weekStart)} order)`,
                `• <b>30 Hari Terakhir:</b> <b>${rp(sumSince(monthStart))}</b> (${countSince(monthStart)} order)`,
            ].join('\n');
            await sendTelegramReply(botToken, chatId, reply);
        } else if (cmd === '/toko') {
            const { data: stores } = await supabase
                .from('stores')
                .select('id, name, address, created_at')
                .order('created_at', { ascending: false })
                .limit(20);

            if (!stores || stores.length === 0) {
                await sendTelegramReply(botToken, chatId, 'Belum ada merchant terdaftar.');
            } else {
                const lines = stores.map((s, idx) => {
                    const extra = parseJsonSafe(s.address);
                    const status =
                        extra.approvalStatus === 'pending_approval'
                            ? '⏳ Pending'
                            : extra.subscriptionStatus === 'suspended'
                            ? '⛔ Suspend'
                            : '✅ Aktif';
                    return `${idx + 1}. <b>${escapeHtml(s.name)}</b> (${status})\n   ID: <code>${escapeHtml(s.id.slice(0, 8))}</code>`;
                });
                await sendTelegramReply(
                    botToken,
                    chatId,
                    `🏪 <b>DAFTAR MERCHANT (${stores.length})</b>\n\n${lines.join('\n')}`
                );
            }
        } else if (cmd === '/pending') {
            const { data: orders } = await supabase
                .from('orders')
                .select('id, customerName, totalPrice, status, paymentStatus, createdAt, notes')
                .neq('paymentStatus', 'paid')
                .neq('status', 'cancelled')
                .order('createdAt', { ascending: false })
                .limit(25);

            const list = (orders || []).filter(
                (o) => o.status === 'pending_verification' || parseJsonSafe(o.notes).paymentProofUrl
            );

            if (list.length === 0) {
                await sendTelegramReply(
                    botToken,
                    chatId,
                    '✅ Tidak ada pesanan yang sedang menunggu verifikasi bukti transfer.'
                );
            } else {
                const lines = list.map((o) => {
                    const shortId = o.id.slice(0, 8);
                    return `• <code>#${shortId}</code> — <b>${escapeHtml(o.customerName)}</b> (${rp(o.totalPrice)})\n  👉 Verifikasi: <code>/verif ${shortId}</code>`;
                });
                await sendTelegramReply(
                    botToken,
                    chatId,
                    `📸 <b>MENUNGGU VERIFIKASI BUKTI (${list.length})</b>\n\n${lines.join('\n\n')}`
                );
            }
        } else if (cmd === '/order') {
            if (!arg) {
                await sendTelegramReply(botToken, chatId, 'Format: <code>/order id_pendek</code>\nContoh: <code>/order a0dfba</code>');
            } else {
                const { data: orders } = await supabase
                    .from('orders')
                    .select('*')
                    .order('createdAt', { ascending: false })
                    .limit(200);
                const found = (orders || []).find(
                    (o) => o.id === arg || o.id.toLowerCase().startsWith(arg.toLowerCase())
                );
                if (!found) {
                    await sendTelegramReply(botToken, chatId, `❌ Order <code>${escapeHtml(arg)}</code> tidak ditemukan.`);
                } else {
                    const notes = parseJsonSafe(found.notes);
                    const itemsText = (found.items || [])
                        .map((i) => `  - ${i.quantity}x ${escapeHtml(i.name)} (${rp(i.price)})`)
                        .join('\n');
                    const reply = [
                        `🧾 <b>DETAIL ORDER #${escapeHtml(found.id.slice(0, 8))}</b>`,
                        `• <b>Pelanggan:</b> ${escapeHtml(found.customerName)}`,
                        `• <b>Tipe:</b> ${escapeHtml(found.orderType)} ${found.tableNumber ? `(Meja ${found.tableNumber})` : ''}`,
                        `• <b>Total:</b> <b>${rp(found.totalPrice)}</b>`,
                        `• <b>Bayar:</b> ${found.paymentStatus === 'paid' ? '✅ Lunas' : '⏳ Belum Bayar'}`,
                        `• <b>Status Dapur:</b> <code>${escapeHtml(found.status)}</code>`,
                        itemsText ? `\n<b>Menu:</b>\n${itemsText}` : '',
                        notes.paymentProofUrl ? `\n📸 Bukti: ${notes.paymentProofUrl}` : '',
                    ]
                        .filter(Boolean)
                        .join('\n');
                    await sendTelegramReply(botToken, chatId, reply);
                }
            }
        } else if (cmd === '/verif') {
            if (!arg) {
                await sendTelegramReply(botToken, chatId, 'Format: <code>/verif id_pendek</code>\nContoh: <code>/verif a0dfba</code>');
            } else {
                const { data: orders } = await supabase
                    .from('orders')
                    .select('*')
                    .order('createdAt', { ascending: false })
                    .limit(200);
                const found = (orders || []).find(
                    (o) => o.id === arg || o.id.toLowerCase().startsWith(arg.toLowerCase())
                );
                if (!found) {
                    await sendTelegramReply(botToken, chatId, `❌ Order <code>${escapeHtml(arg)}</code> tidak ditemukan.`);
                } else if (found.paymentStatus === 'paid') {
                    await sendTelegramReply(botToken, chatId, `ℹ️ Order <code>#${found.id.slice(0, 8)}</code> sudah berstatus LUNAS.`);
                } else {
                    const parsed = parseJsonSafe(found.notes);
                    parsed.amountPaid = parsed.payAmount || found.totalPrice;
                    parsed.paidAt = new Date().toISOString();
                    parsed.payhookVerified = true;

                    const updatePayload = {
                        paymentStatus: 'paid',
                        paymentMethod: 'qris',
                        notes: JSON.stringify(parsed),
                    };
                    if (
                        found.status === 'waiting_payment' ||
                        found.status === 'pending_verification' ||
                        !found.status
                    ) {
                        updatePayload.status = 'pending';
                    }

                    const { error } = await supabase
                        .from('orders')
                        .update(updatePayload)
                        .eq('id', found.id);

                    if (error) throw error;

                    try {
                        await supabase.channel('order-sync-global').send({
                            type: 'broadcast',
                            event: 'order_change',
                            payload: { orderId: found.id, paymentStatus: 'paid', type: 'telegram_verification' },
                        });
                    } catch {
                        // ignore
                    }

                    if (found.storeId) {
                        try {
                            await sendStoreFcmPush({
                                storeId: found.storeId,
                                title: '🔔 Pesanan QRIS Lunas (Terverifikasi)',
                                body: `${found.customerName || 'Pelanggan'} • ${rp(found.totalPrice)}`,
                                url: '/admin/orders',
                            });
                        } catch {
                            // non-blocking FCM error
                        }
                    }

                    await sendTelegramReply(
                        botToken,
                        chatId,
                        `✅ <b>Order #${found.id.slice(0, 8)} BERHASIL DIVERIFIKASI LUNAS!</b>\nPelanggan: ${escapeHtml(found.customerName)}\nNominal: <b>${rp(found.totalPrice)}</b>\nPesanan otomatis diteruskan ke antrean dapur.`
                    );
                }
            }
        } else if (cmd === '/withdraw') {
            const { data: stores } = await supabase.from('stores').select('id, name, address');
            const pendingList = [];
            (stores || []).forEach((s) => {
                const extra = parseJsonSafe(s.address);
                (extra.withdrawals || []).forEach((w) => {
                    if (w.status === 'pending') {
                        pendingList.push({ ...w, storeName: s.name });
                    }
                });
            });

            if (pendingList.length === 0) {
                await sendTelegramReply(botToken, chatId, '✅ Tidak ada pengajuan penarikan saldo yang pending.');
            } else {
                const lines = pendingList.map(
                    (w) =>
                        `• <b>${escapeHtml(w.storeName)}</b> — <b>${rp(w.amount)}</b>\n  ${escapeHtml(w.bankName)} <code>${escapeHtml(w.accountNumber)}</code> (a.n. ${escapeHtml(w.accountHolder)})`
                );
                await sendTelegramReply(
                    botToken,
                    chatId,
                    `🏦 <b>ANTREAN PENARIKAN SALDO (${pendingList.length})</b>\n\n${lines.join('\n\n')}\n\n👉 Proses di https://emakan.biz.id/master-portal`
                );
            }
        } else if (cmd === '/approval') {
            const { data: stores } = await supabase.from('stores').select('id, name, address');
            const pendingStores = (stores || []).filter(
                (s) => parseJsonSafe(s.address).approvalStatus === 'pending_approval'
            );

            if (pendingStores.length === 0) {
                await sendTelegramReply(botToken, chatId, '✅ Tidak ada merchant yang menunggu persetujuan.');
            } else {
                const lines = pendingStores.map(
                    (s) =>
                        `• <b>${escapeHtml(s.name)}</b>\n  👉 Setujui: <code>/setujui ${s.id.slice(0, 8)}</code>`
                );
                await sendTelegramReply(
                    botToken,
                    chatId,
                    `🛡️ <b>MERCHANT MENUNGGU APPROVAL (${pendingStores.length})</b>\n\n${lines.join('\n\n')}`
                );
            }
        } else if (cmd === '/setujui') {
            if (!arg) {
                await sendTelegramReply(botToken, chatId, 'Format: <code>/setujui id_toko</code>');
            } else {
                const { data: stores } = await supabase.from('stores').select('id, name, address');
                const found = (stores || []).find(
                    (s) => s.id === arg || s.id.toLowerCase().startsWith(arg.toLowerCase())
                );
                if (!found) {
                    await sendTelegramReply(botToken, chatId, `❌ Merchant <code>${escapeHtml(arg)}</code> tidak ditemukan.`);
                } else {
                    const extra = parseJsonSafe(found.address);
                    extra.approvalStatus = 'approved';
                    const { error } = await supabase
                        .from('stores')
                        .update({ address: JSON.stringify(extra) })
                        .eq('id', found.id);
                    if (error) throw error;
                    await sendTelegramReply(
                        botToken,
                        chatId,
                        `✅ Merchant <b>${escapeHtml(found.name)}</b> berhasil disetujui &amp; aktif!`
                    );
                }
            }
        } else if (cmd === '/maintenance' || cmd === '/pengumuman') {
            const val = arg.toLowerCase();
            if (val !== 'on' && val !== 'off') {
                await sendTelegramReply(
                    botToken,
                    chatId,
                    `Format: <code>${cmd} on</code> atau <code>${cmd} off</code>`
                );
            } else {
                const enabled = val === 'on';
                const { data: row } = await supabase
                    .from('platform_settings')
                    .select('config')
                    .eq('id', 'global')
                    .maybeSingle();

                const nextConfig = {
                    ...(row?.config || {}),
                    ...(cmd === '/maintenance'
                        ? { maintenanceMode: enabled }
                        : { announcementEnabled: enabled }),
                    updatedAt: new Date().toISOString(),
                };

                const { error } = await supabase.from('platform_settings').upsert(
                    { id: 'global', config: nextConfig, updated_at: nextConfig.updatedAt },
                    { onConflict: 'id' }
                );
                if (error) throw error;

                try {
                    await supabase.channel('emakan-platform-settings-sync').send({
                        type: 'broadcast',
                        event: 'platform_settings_updated',
                        payload: nextConfig,
                    });
                } catch {
                    // ignore
                }

                const label = cmd === '/maintenance' ? 'Mode Pemeliharaan' : 'Pengumuman Global';
                await sendTelegramReply(
                    botToken,
                    chatId,
                    `${enabled ? '🔴' : '🟢'} <b>${label}</b> sekarang <b>${enabled ? 'DIAKTIFKAN (ON)' : 'DIMATIKAN (OFF)'}</b>!`
                );
            }
        } else {
            await sendTelegramReply(
                botToken,
                chatId,
                '❓ Perintah tidak dikenal. Ketik /help untuk melihat daftar perintah.'
            );
        }
    } catch (err) {
        await sendTelegramReply(
            botToken,
            chatId,
            `⚠️ Terjadi kesalahan saat memproses perintah: ${escapeHtml(err.message)}`
        );
    }

    return res.status(200).json({ ok: true });
}
