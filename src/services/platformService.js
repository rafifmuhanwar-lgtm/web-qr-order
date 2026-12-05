import { supabase } from '../config/supabase';

const STORAGE_KEY = 'emakan_platform_settings_cache';
const TABLE_NAME = 'platform_settings';
const GLOBAL_ROW_ID = 'global';
const SYNC_CHANNEL = 'emakan-platform-settings-sync';

export const DEFAULT_PLATFORM_SETTINGS = {
    maintenanceMode: false,
    maintenanceMessage:
        'Sistem eMakan sedang dalam pemeliharaan berkala untuk peningkatan layanan pembayaran. Pemesanan sementara ditutup dan akan segera dibuka kembali. Mohon maaf atas ketidaknyamanannya.',

    announcementEnabled: false,
    announcementTarget: 'all', // 'all' | 'customer' | 'admin'
    announcementDisplayMode: 'modal', // 'modal' | 'banner'
    announcementTitle: '🔧 Pemberitahuan Gangguan Layanan QRIS',
    announcementMessage:
        'Kami informasikan bahwa untuk sementara waktu, layanan pembayaran menggunakan QRIS pada eMakan sedang mengalami kendala dan belum dapat digunakan.\n\nSaat ini, tim kami sedang melakukan penanganan agar layanan pembayaran dapat kembali beroperasi secara normal.\n\nKami mohon maaf atas ketidaknyamanan yang ditimbulkan. Untuk sementara, silakan menunggu hingga layanan QRIS kembali tersedia.\n\nTerima kasih atas pengertian, kesabaran, dan kepercayaan Anda dalam menggunakan eMakan.\n\n- Tim eMakan 2026 -',

    minWithdrawalAmount: 20000,
    platformFeePerOrder: 0,

    registrationPolicy: 'instant', // 'instant' | 'approval'
    defaultTrialDays: 14,

    helpdeskWhatsapp: '+6282114060829',
    helpdeskEmail: 'noreply.emakanstudio@gmail.com',
    instagramUrl: 'https://instagram.com/emakan_',
    tiktokUrl: 'https://tiktok.com/@emakan_',
    telegramChatId: '',
    updatedAt: null,
};

export function getCachedPlatformSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            return { ...DEFAULT_PLATFORM_SETTINGS, ...JSON.parse(raw) };
        }
    } catch {
        // ignore storage errors
    }
    return { ...DEFAULT_PLATFORM_SETTINGS };
}

function setCachedPlatformSettings(settings) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // ignore storage errors
    }
}

export async function fetchPlatformSettings() {
    try {
        const { data, error } = await supabase
            .from(TABLE_NAME)
            .select('config, updated_at')
            .eq('id', GLOBAL_ROW_ID)
            .maybeSingle();

        if (!error && data?.config) {
            const merged = {
                ...DEFAULT_PLATFORM_SETTINGS,
                ...data.config,
                updatedAt: data.config.updatedAt || data.updated_at || null,
            };
            setCachedPlatformSettings(merged);
            return merged;
        }
    } catch {
        // fallback safely to cache if table is not created yet
    }
    return getCachedPlatformSettings();
}

export async function savePlatformSettings(nextSettings) {
    const payload = {
        ...DEFAULT_PLATFORM_SETTINGS,
        ...nextSettings,
        minWithdrawalAmount: Math.max(0, Number(nextSettings.minWithdrawalAmount) || 0),
        platformFeePerOrder: Math.max(0, Number(nextSettings.platformFeePerOrder) || 0),
        defaultTrialDays: Math.max(1, Number(nextSettings.defaultTrialDays) || 14),
        updatedAt: new Date().toISOString(),
    };

    setCachedPlatformSettings(payload);

    const { error } = await supabase
        .from(TABLE_NAME)
        .upsert(
            {
                id: GLOBAL_ROW_ID,
                config: payload,
                updated_at: payload.updatedAt,
            },
            { onConflict: 'id' }
        );

    if (error) {
        throw new Error(
            `Gagal menyimpan ke tabel ${TABLE_NAME}: ${error.message}. Pastikan tabel platform_settings sudah dibuat di Supabase.`
        );
    }

    try {
        const channel = supabase.channel(SYNC_CHANNEL);
        await channel.send({
            type: 'broadcast',
            event: 'platform_settings_updated',
            payload,
        });
    } catch {
        // ignore broadcast errors
    }

    return payload;
}

export function subscribeToPlatformSettings(callback) {
    let active = true;

    // 1. Immediate cached value
    callback(getCachedPlatformSettings());

    // 2. Fetch fresh from Supabase PostgreSQL table
    fetchPlatformSettings().then((fresh) => {
        if (active) callback(fresh);
    });

    // 3. Realtime broadcast & Postgres CDC listener
    const suffix = Math.random().toString(36).slice(2, 7);
    const channel = supabase
        .channel(`${SYNC_CHANNEL}_${suffix}`)
        .on('broadcast', { event: 'platform_settings_updated' }, (e) => {
            if (active && e.payload) {
                const merged = { ...DEFAULT_PLATFORM_SETTINGS, ...e.payload };
                setCachedPlatformSettings(merged);
                callback(merged);
            }
        })
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: TABLE_NAME,
                filter: `id=eq.${GLOBAL_ROW_ID}`,
            },
            (payload) => {
                if (active && payload.new?.config) {
                    const merged = {
                        ...DEFAULT_PLATFORM_SETTINGS,
                        ...payload.new.config,
                        updatedAt: payload.new.config.updatedAt || payload.new.updated_at || null,
                    };
                    setCachedPlatformSettings(merged);
                    callback(merged);
                }
            }
        )
        .subscribe();

    // 4. Refresh when tab regains focus
    const onFocus = () => {
        if (!document.hidden) {
            fetchPlatformSettings().then((fresh) => {
                if (active) callback(fresh);
            });
        }
    };
    document.addEventListener('visibilitychange', onFocus);

    return () => {
        active = false;
        document.removeEventListener('visibilitychange', onFocus);
        supabase.removeChannel(channel);
    };
}

export function buildWhatsappLink(rawPhone, text = '') {
    const cleaned = String(rawPhone || '').replace(/[^0-9]/g, '');
    if (!cleaned) return '';
    const encoded = text ? `?text=${encodeURIComponent(text)}` : '';
    return `https://wa.me/${cleaned}${encoded}`;
}
