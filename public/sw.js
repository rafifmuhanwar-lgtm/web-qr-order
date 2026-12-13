// Minimal pass-through Service Worker for PWA installability
// Intentionally does NOT cache API or Supabase responses so live orders stay 100% real-time.
self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
    // Pass through to network
});
