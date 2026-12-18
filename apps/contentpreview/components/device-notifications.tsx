import { useEffect, useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const endpoint = '/contentpreview/api/push';

function deviceWindow() {
  try {
    const top = window.top as (Window & typeof globalThis) | null;
    return top?.location.origin === location.origin ? top : window;
  } catch { return window; }
}

async function waitForWorker(registration: ServiceWorkerRegistration) {
  if (registration.active) return;
  const worker = registration.installing || registration.waiting;
  if (!worker) throw new Error('Could not start device notifications. Try again.');
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      if (!registration.active && worker.state !== 'redundant') return;
      worker.removeEventListener('statechange', check);
      window.clearTimeout(timer);
      if (registration.active) resolve();
      else reject(new Error('Could not start device notifications. Try again.'));
    };
    const timer = window.setTimeout(() => {
      worker.removeEventListener('statechange', check);
      reject(new Error('Notifications are taking longer to start. Try again.'));
    }, 8000);
    worker.addEventListener('statechange', check);
    check();
  });
}

async function request(token: string, method: string, payload?: object) {
  const response = await fetch(endpoint, {
    method,
    headers: { authorization: 'Bearer ' + token, ...(payload ? { 'content-type': 'application/json' } : {}) },
    body: payload && JSON.stringify(payload),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Could not update device notifications. Try again.');
  return result as { enabled?: boolean; publicKey?: string };
}

function decodePublicKey(value: string) {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='), character => character.charCodeAt(0));
}

export function DeviceNotifications({ token, admin }: { token: string; admin: boolean }) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [device, setDevice] = useState<{ registration: ServiceWorkerRegistration; publicKey: string; subscription: PushSubscription | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const top = deviceWindow();
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = top.matchMedia('(display-mode: standalone)').matches || Boolean((top.navigator as Navigator & { standalone?: boolean }).standalone);
  const needsInstall = ios && !standalone;
  const notifications = top.Notification;
  const serviceWorkers = top.navigator.serviceWorker;
  const supported = !needsInstall && Boolean(serviceWorkers && 'PushManager' in top && notifications);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void Promise.all([
      serviceWorkers.register('/contentpreview-push.js', { scope: '/contentpreview' }),
      request(token, 'GET'),
    ]).then(async ([registration, { publicKey }]) => {
      if (!publicKey) throw new Error('Device alerts are unavailable. Try again.');
      await waitForWorker(registration);
      const subscription = await registration.pushManager.getSubscription();
      const result = subscription && notifications.permission === 'granted'
        ? await request(token, 'POST', { endpoint: subscription.endpoint }) : { enabled: false };
      if (active) {
        setDevice({ registration, publicKey, subscription });
        setEnabled(Boolean(result.enabled));
      }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not start device alerts.'); });
    return () => { active = false; };
  }, [supported, notifications, serviceWorkers, retry, token]);

  async function toggle() {
    if (busy || !device) return;
    setBusy(true);
    setError('');
    try {
      const { registration, publicKey, subscription } = device;
      if (enabled) {
        if (subscription) {
          await request(token, 'DELETE', { endpoint: subscription.endpoint });
          if (await subscription.unsubscribe().catch(() => false)) setDevice({ ...device, subscription: null });
        }
        setEnabled(false);
        return;
      }
      // Initiate the subscription from the button gesture, including Safari’s permission prompt.
      const activeSubscription = subscription && notifications.permission === 'granted' ? subscription :
        await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodePublicKey(publicKey) });
      setDevice({ ...device, subscription: activeSubscription });
      await request(token, 'PUT', activeSubscription.toJSON());
      setEnabled(true);
    } catch (reason) {
      setError(notifications.permission === 'denied' ? 'Allow notifications for Ysabel Preview in your browser or device settings, then try again.' :
        reason instanceof Error ? reason.message : 'Could not update device notifications. Try again.');
    } finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button className="device-notifications-button" variant="ghost" size="icon-sm" aria-label="Device notifications" title="Device notifications" />}>
      {enabled ? <BellRing aria-hidden="true" /> : <Bell aria-hidden="true" />}
    </DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Device notifications</DialogTitle>
        <DialogDescription>{admin ? 'Get alerts from Ysabel Preview for new chat messages and completed uploads from Ereza.' : 'Get alerts from Ysabel Preview for new chat messages.'}</DialogDescription>
      </DialogHeader>
      {needsInstall ? <p>Open Ysabel Preview from your Home Screen to enable alerts on this device.</p> :
        supported ? <div className="device-notifications-controls">
          <span role="status">{enabled ? 'On for this device' : device ? 'Off for this device' : error ? 'Setup unavailable' : 'Preparing alerts…'}</span>
          {!device && error ? <Button onClick={() => { setError(''); setRetry(retry + 1); }}>Retry</Button> :
            <Button disabled={busy || !device} onClick={() => void toggle()}>{busy ? 'Updating…' : enabled ? 'Disable alerts' : 'Enable alerts'}</Button>}
        </div> : <p>Device alerts are unavailable in this browser.</p>}
      {error && <p role="alert" className="device-notifications-error">{error}</p>}
    </DialogContent>
  </Dialog>;
}
