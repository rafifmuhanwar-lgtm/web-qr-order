import { getStore, updateStore } from './storeService';

const FIREBASE_WEB_CONFIG = {
    apiKey: 'AIzaSyCngcesWJAZ3ckirzwZWqin9Uda2qCwFIo',
    authDomain: 'notifikasipush-d43f4.firebaseapp.com',
    projectId: 'notifikasipush-d43f4',
    storageBucket: 'notifikasipush-d43f4.firebasestorage.app',
    messagingSenderId: '486185828137',
    appId: '1:486185828137:web:d3e36bc85dacf163880138',
};

const FIREBASE_VAPID_KEY =
    'BNmcsFZIu2-R0CznGOLWiqx2N8uhw442bQxbQ-2WxQFcNAF0zuRSaYv3JQHML4ASHRuoDdVYieCD3Wp71UskS24';

export function isPushSupported() {
    return (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        'serviceWorker' in navigator &&
        'PushManager' in window
    );
}

async function getFirebaseMessagingInstance() {
    const [{ initializeApp, getApps }, { getMessaging, isSupported }] = await Promise.all([
        import('firebase/app'),
        import('firebase/messaging'),
    ]);

    const supported = await isSupported();
    if (!supported) {
        throw new Error('Browser ini belum mendukung Web Push Notification');
    }

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_WEB_CONFIG);
    return getMessaging(app);
}

export async function registerAdminFcmToken(storeId, requestPermissionIfDefault = true) {
    if (!storeId || !isPushSupported()) return null;

    let permission = Notification.permission;
    if (permission === 'default' && requestPermissionIfDefault) {
        permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
        if (requestPermissionIfDefault) {
            throw new Error('Izin notifikasi ditolak oleh browser');
        }
        return null;
    }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
        scope: '/firebase-cloud-messaging-push-scope',
    });
    const messaging = await getFirebaseMessagingInstance();
    const { getToken } = await import('firebase/messaging');

    const token = await getToken(messaging, {
        vapidKey: FIREBASE_VAPID_KEY,
        serviceWorkerRegistration: registration,
    });

    if (!token) return null;

    // Simpan token ke metadata toko (maks 15 perangkat)
    const store = await getStore(storeId);
    const currentTokens = Array.isArray(store?.fcmTokens) ? store.fcmTokens : [];
    if (!currentTokens.includes(token)) {
        const nextTokens = [token, ...currentTokens].slice(0, 15);
        await updateStore(storeId, { fcmTokens: nextTokens });
    }

    return token;
}

export async function subscribeForegroundFcm(onPayload) {
    if (!isPushSupported() || Notification.permission !== 'granted') {
        return () => {};
    }
    let active = true;
    let unsubscribe = () => {};
    try {
        const messaging = await getFirebaseMessagingInstance();
        const { onMessage } = await import('firebase/messaging');
        if (!active) return () => {};
        unsubscribe = onMessage(messaging, (payload) => {
            if (typeof onPayload === 'function') {
                onPayload(payload);
            }
        });
    } catch {
        // non-blocking
    }
    return () => {
        active = false;
        unsubscribe();
    };
}

export async function unregisterAdminFcmToken(storeId) {
    if (!storeId || !isPushSupported()) return false;
    try {
        const regs = await navigator.serviceWorker.getRegistrations();
        const registration = regs.find((r) => r.active?.scriptURL?.includes('firebase-messaging-sw.js'));
        if (!registration) return false;

        const messaging = await getFirebaseMessagingInstance();
        const { getToken, deleteToken } = await import('firebase/messaging');
        const token = await getToken(messaging, {
            vapidKey: FIREBASE_VAPID_KEY,
            serviceWorkerRegistration: registration,
        }).catch(() => null);

        if (token) {
            const store = await getStore(storeId);
            const currentTokens = Array.isArray(store?.fcmTokens) ? store.fcmTokens : [];
            if (currentTokens.includes(token)) {
                await updateStore(storeId, {
                    fcmTokens: currentTokens.filter((t) => t !== token),
                });
            }
        }

        await deleteToken(messaging).catch(() => {});
        return true;
    } catch {
        return false;
    }
}

export async function triggerStorePushNotification({ storeId, title, body, url = '/admin/orders' }) {
    try {
        const res = await fetch('/api/fcm/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: true,
            body: JSON.stringify({ storeId, title, body, url }),
        });
        return await res.json();
    } catch {
        return { success: false };
    }
}

export async function triggerBroadcastPushNotification({ title, body, url = '/admin' }) {
    try {
        const res = await fetch('/api/fcm/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: true,
            body: JSON.stringify({ broadcastAll: true, title, body, url }),
        });
        return await res.json();
    } catch {
        return { success: false };
    }
}
