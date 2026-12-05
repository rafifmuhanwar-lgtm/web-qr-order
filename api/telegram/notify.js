export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const body = req.body || {};
    const chatId = process.env.TELEGRAM_CHAT_ID || body.chatId;

    if (!botToken) {
        return res.status(200).json({
            success: false,
            skipped: true,
            error: 'TELEGRAM_BOT_TOKEN belum dikonfigurasi di Environment Variables server.',
        });
    }

    if (!chatId) {
        return res.status(200).json({
            success: false,
            skipped: true,
            error: 'TELEGRAM_CHAT_ID belum diisi di Environment Variables atau Pengaturan Platform.',
        });
    }

    const message = String(body.message || '').trim();
    const photoUrl = body.photoUrl ? String(body.photoUrl).trim() : '';

    if (!message && !photoUrl) {
        return res.status(400).json({ success: false, error: 'Pesan notifikasi kosong' });
    }

    try {
        if (photoUrl) {
            const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    photo: photoUrl,
                    caption: message.slice(0, 1024),
                    parse_mode: 'HTML',
                }),
            });
            const tgJson = await tgRes.json();
            if (!tgJson.ok) {
                throw new Error(tgJson.description || 'Telegram sendPhoto gagal');
            }
            return res.status(200).json({ success: true, result: tgJson.result });
        }

        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text: message.slice(0, 4096),
                parse_mode: 'HTML',
                disable_web_page_preview: true,
            }),
        });
        const tgJson = await tgRes.json();
        if (!tgJson.ok) {
            throw new Error(tgJson.description || 'Telegram sendMessage gagal');
        }

        return res.status(200).json({ success: true, result: tgJson.result });
    } catch (err) {
        return res.status(500).json({
            success: false,
            error: err.message || 'Gagal mengirim pesan Telegram',
        });
    }
}
