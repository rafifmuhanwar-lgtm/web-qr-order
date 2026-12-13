import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://swzbcxyaaqcmlqwbagbz.supabase.co';
const SUPABASE_KEY =
    process.env.VITE_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3emJjeHlhYXFjbWxxd2JhZ2J6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1MDkyODAsImV4cCI6MjEwNjA4NTI4MH0.hp_lz6JMmhLhWphmlqm3A3KYVrNzr_TbIMY5eSWdVdo';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function base64UrlEncode(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

async function getGoogleAccessToken(clientEmail, rawPrivateKey) {
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const payload = {
        iss: clientEmail,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
    };

    const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    signer.end();
    const signature = signer
        .sign(privateKey, 'base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    const jwt = `${unsigned}.${signature}`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: jwt,
        }),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenJson.access_token) {
        throw new Error(tokenJson.error_description || 'Gagal mendapatkan Google OAuth access token');
    }
    return tokenJson.access_token;
}

export async function sendStoreFcmPush({ storeId, tokens: explicitTokens, broadcastAll = false, title, body, url = '/admin/orders' }) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;

    if (!projectId || !clientEmail || !privateKey) {
        return { success: false, skipped: true, reason: 'Firebase Admin Env Vars belum diset' };
    }

    let tokens = Array.isArray(explicitTokens) ? explicitTokens : [];
    let storeRow = null;
    let storeExtra = {};
    const broadcastStores = [];

    if (broadcastAll) {
        const { data: allStores } = await supabase.from('stores').select('id, address');
        const tokenSet = new Set();
        (allStores || []).forEach((s) => {
            if (s?.address && typeof s.address === 'string' && s.address.startsWith('{')) {
                try {
                    const parsed = JSON.parse(s.address);
                    if (Array.isArray(parsed.fcmTokens) && parsed.fcmTokens.length > 0) {
                        broadcastStores.push({ id: s.id, extra: parsed });
                        parsed.fcmTokens.forEach((t) => {
                            if (t) tokenSet.add(t);
                        });
                    }
                } catch {
                    // ignore malformed address JSON
                }
            }
        });
        tokens = Array.from(tokenSet);
    } else if (tokens.length === 0 && storeId) {
        const { data } = await supabase
            .from('stores')
            .select('id, address')
            .eq('id', storeId)
            .maybeSingle();
        storeRow = data;
        if (data?.address && typeof data.address === 'string' && data.address.startsWith('{')) {
            try {
                storeExtra = JSON.parse(data.address);
                if (Array.isArray(storeExtra.fcmTokens)) {
                    tokens = storeExtra.fcmTokens;
                }
            } catch {
                storeExtra = {};
            }
        }
    }

    if (tokens.length === 0) {
        return { success: true, sent: 0, reason: 'Belum ada perangkat terdaftar FCM' };
    }

    const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
    const deadTokens = [];
    let sentCount = 0;
    const pushTag = `emakan-${Date.now()}`;

    await Promise.all(
        tokens.map(async (token) => {
            try {
                const fcmRes = await fetch(
                    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
                    {
                        method: 'POST',
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            message: {
                                token,
                                notification: {
                                    title: String(title || 'e makan POS'),
                                    body: String(body || 'Ada pembaruan pesanan baru'),
                                },
                                webpush: {
                                    headers: {
                                        Urgency: 'high',
                                        TTL: '86400',
                                    },
                                    notification: {
                                        icon: '/icon-192.png',
                                        badge: '/icon-192.png',
                                        tag: pushTag,
                                        renotify: true,
                                        vibrate: [200, 100, 200],
                                    },
                                    fcm_options: {
                                        link: url,
                                    },
                                },
                                data: {
                                    url: String(url),
                                    storeId: String(storeId || ''),
                                    tag: pushTag,
                                },
                            },
                        }),
                    }
                );

                if (fcmRes.ok) {
                    sentCount += 1;
                } else {
                    const errJson = await fcmRes.json().catch(() => ({}));
                    const errCode = errJson?.error?.details?.[0]?.errorCode || errJson?.error?.status;
                    if (errCode === 'UNREGISTERED' || errCode === 'NOT_FOUND') {
                        deadTokens.push(token);
                    }
                }
            } catch {
                // ignore single token error
            }
        })
    );

    // Clean up expired/unregistered tokens safely
    if (deadTokens.length > 0) {
        if (broadcastAll && broadcastStores.length > 0) {
            await Promise.all(
                broadcastStores.map(async (bs) => {
                    const filtered = (bs.extra.fcmTokens || []).filter((t) => !deadTokens.includes(t));
                    if (filtered.length !== (bs.extra.fcmTokens || []).length) {
                        try {
                            bs.extra.fcmTokens = filtered;
                            await supabase
                                .from('stores')
                                .update({ address: JSON.stringify(bs.extra) })
                                .eq('id', bs.id);
                        } catch {
                            // ignore cleanup error
                        }
                    }
                })
            );
        } else if (storeRow) {
            try {
                storeExtra.fcmTokens = tokens.filter((t) => !deadTokens.includes(t));
                await supabase
                    .from('stores')
                    .update({ address: JSON.stringify(storeExtra) })
                    .eq('id', storeId);
            } catch {
                // ignore cleanup error
            }
        }
    }

    return { success: true, sent: sentCount, cleaned: deadTokens.length };
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    try {
        const result = await sendStoreFcmPush(req.body || {});
        return res.status(200).json(result);
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
}
