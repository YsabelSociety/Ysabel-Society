self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

const names = { admin: 'Arber', viewer: 'Baton', ereza: 'Ereza' };
const validPeer = peer => peer === 'team' || Object.hasOwn(names, peer);
const isReviewId = id => typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id);

self.addEventListener('push', event => {
  let notice;
  try { notice = event.data?.json(); } catch { return; }
  if (notice?.kind === 'chat' && Object.hasOwn(names, notice.sender) && validPeer(notice.peer) && Number.isSafeInteger(notice.id)) {
    event.waitUntil(self.registration.showNotification('New message from ' + names[notice.sender], {
      body: notice.peer === 'team' ? 'Team chat · Ysabel Preview' : 'Private chat · Ysabel Preview',
      icon: '/contentpreview-icons/olive-silver-192.png',
      tag: 'ysabel-chat-' + notice.id,
      data: { target: 'chat=' + notice.peer },
    }));
  } else if (notice?.kind === 'review' && isReviewId(notice.id)) {
    event.waitUntil(self.registration.showNotification('Ereza uploaded a new video', {
      body: 'Ready to review in Ysabel Preview',
      icon: '/contentpreview-icons/olive-silver-192.png',
      tag: 'ysabel-review-' + notice.id,
      data: { target: 'review=' + notice.id },
    }));
  }
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = event.notification.data?.target;
  if (typeof target !== 'string' || !/^(chat=(team|admin|viewer|ereza)|review=[a-f0-9-]{36})$/i.test(target)) return;
  const url = new URL('/contentpreview#' + target, self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => {
      const current = new URL(client.url);
      return current.origin === url.origin && /^\/contentpreview\/?$/.test(current.pathname);
    });
    if (existing) {
      await existing.focus();
      existing.postMessage({ kind: 'ysabel-push-open', target });
    } else {
      await self.clients.openWindow(url.href);
    }
  })());
});
