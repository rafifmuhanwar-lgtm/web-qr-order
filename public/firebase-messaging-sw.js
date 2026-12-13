/* global firebase, importScripts */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: 'AIzaSyCngcesWJAZ3ckirzwZWqin9Uda2qCwFIo',
    authDomain: 'notifikasipush-d43f4.firebaseapp.com',
    projectId: 'notifikasipush-d43f4',
    storageBucket: 'notifikasipush-d43f4.firebasestorage.app',
    messagingSenderId: '486185828137',
    appId: '1:486185828137:web:d3e36bc85dacf163880138',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    const title = payload?.notification?.title || 'e makan — Pesanan Baru!';
    const body = payload?.notification?.body || 'Silakan cek antrean pesanan kasir.';
    const targetUrl = payload?.data?.url || '/admin/orders';

    self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: payload?.data?.tag || `emakan-${Date.now()}`,
        renotify: true,
        vibrate: [200, 100, 200],
        data: { url: targetUrl },
    });
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = event.notification?.data?.url || '/admin/orders';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) {
                    client.navigate(targetUrl);
                    return client.focus();
                }
            }
            return self.clients.openWindow(targetUrl);
        })
    );
});
