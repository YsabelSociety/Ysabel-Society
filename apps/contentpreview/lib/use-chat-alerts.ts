import { useCallback, useEffect, useRef, useState } from 'react';
import { CHAT_ENDPOINT, type ChatPeer, type ChatRole } from '@/lib/team-chat';

type Notice = { peer: ChatPeer; id: number; sender: ChatRole; count: number };
export type ChatUnread = Partial<Record<ChatPeer, number>>;
const endpoint = `${CHAT_ENDPOINT}/notifications`;

export function useChatAlerts(token: string, role: ChatRole | null, activePeer: ChatPeer | null) {
  const [unread, setUnread] = useState<ChatUnread>({});
  const [alert, setAlert] = useState<Notice | null>(null);
  const seen = useRef<Partial<Record<ChatPeer, number>>>({});
  const read = useRef<Partial<Record<ChatPeer, number>>>({});
  const active = useRef(activePeer);
  active.current = activePeer;
  const dismiss = useCallback(() => setAlert(null), []);

  useEffect(() => {
    seen.current = {};
    read.current = {};
    setUnread({});
    setAlert(null);
    if (!token || !role) return;
    const controller = new AbortController();
    let initialized = false;
    let busy = false;
    const poll = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch(endpoint, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json() as { notifications: Notice[] };
        if (controller.signal.aborted || !Array.isArray(data.notifications)) return;
        const next: ChatUnread = {};
        let newest: Notice | null = null;
        for (const item of data.notifications) {
          if (item.id <= (read.current[item.peer] || 0)) continue;
          next[item.peer] = item.count;
          if (initialized && item.peer !== active.current && item.id > (seen.current[item.peer] || 0) && (!newest || item.id > newest.id)) newest = item;
          seen.current[item.peer] = Math.max(seen.current[item.peer] || 0, item.id);
        }
        setUnread(next);
        if (newest) setAlert(newest);
        else setAlert(current => current && data.notifications.some(item => item.peer === current.peer && item.id >= current.id) ? current : null);
        initialized = true;
      } catch { /* Retry the next time the app checks for messages. */ }
      finally { busy = false; }
    };
    void poll();
    const timer = window.setInterval(poll, 5500);
    document.addEventListener('visibilitychange', poll);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [token, role]);

  useEffect(() => {
    if (!alert) return;
    const timer = window.setTimeout(dismiss, 8500);
    return () => window.clearTimeout(timer);
  }, [alert, dismiss]);

  const markRead = useCallback((peer: ChatPeer, latestId: number) => {
    if (!token || latestId <= (read.current[peer] || 0)) return;
    read.current[peer] = latestId;
    setUnread(current => {
      if ((seen.current[peer] || 0) > latestId || !current[peer]) return current;
      const next = { ...current }; delete next[peer]; return next;
    });
    setAlert(current => current?.peer === peer && current.id <= latestId ? null : current);
    void fetch(endpoint, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ peer, latestId }),
    }).then(response => { if (!response.ok) throw new Error(); }).catch(() => {
      if (read.current[peer] === latestId) delete read.current[peer];
    });
  }, [token]);

  return { unread, alert, dismiss, markRead };
}
