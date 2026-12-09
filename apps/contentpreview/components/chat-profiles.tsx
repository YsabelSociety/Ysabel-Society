import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CHAT_ENDPOINT, CHAT_NAMES, type ChatPeer, type ChatRole } from '@/lib/team-chat';

const endpoint = `${CHAT_ENDPOINT}/profiles`;
const roles: ChatRole[] = ['admin', 'viewer', 'ereza'];
export type ChatProfiles = Partial<Record<ChatRole, string | null>>;

export function ChatAvatar({ profile, profiles }: { profile: ChatPeer; profiles: ChatProfiles }) {
  const brand = profile === 'team';
  const version = brand ? null : profiles[profile];
  const src = brand ? '/contentpreview-app/ysabel-instagram-profile.jpg'
    : version ? `${endpoint}?profile=${profile}&v=${encodeURIComponent(version)}` : null;
  const [failed, setFailed] = useState<string | null>(null);
  return <span className={`chat-avatar chat-avatar--${profile}`} aria-hidden="true">
    {src && src !== failed ? <img src={src} alt="" width="96" height="96" decoding="async" onError={() => setFailed(src)} /> : CHAT_NAMES[profile].charAt(0)}
  </span>;
}

export function useChatProfiles(token: string) {
  const [profiles, setProfiles] = useState<ChatProfiles>({});
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch(endpoint, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal, cache: 'no-store' });
        if (response.ok) {
          const data = await response.json() as { profiles: ChatProfiles };
          if (!controller.signal.aborted) setProfiles(data.profiles);
        }
      } catch { /* Initials remain available when a profile image cannot load. */ }
      finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [token]);
  return { profiles, setProfiles };
}

async function prepareAvatar(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const draw = canvas.getContext('2d');
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!draw || !side) throw new Error('Choose a photo the browser can open.');
    draw.fillStyle = '#f4f0e6';
    draw.fillRect(0, 0, 320, 320);
    draw.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .88));
    if (!blob) throw new Error('Could not prepare the photo.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

export function ChatProfileEditor({ token, profiles, onSaved }: { token: string; profiles: ChatProfiles; onSaved: (role: ChatRole, version: string) => void }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<ChatRole | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const selected = useRef<ChatRole>('admin');

  async function save(file: File) {
    const role = selected.current;
    setSaving(role);
    setStatus('');
    setError('');
    try {
      const photo = await prepareAvatar(file);
      const response = await fetch(`${endpoint}?profile=${role}`, {
        method: 'PUT', body: photo, headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.version !== 'string') throw new Error(data?.error || 'Could not save this profile photo.');
      onSaved(role, data.version);
      setStatus(`${CHAT_NAMES[role]}’s photo updated.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save this profile photo.'); }
    finally { setSaving(null); }
  }

  return <>
    <Button type="button" variant="outline" size="sm" onClick={() => { setStatus(''); setError(''); setOpen(true); }}><Camera />Profile photos</Button>
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DialogContent className="chat-profile-editor">
        <DialogHeader><DialogTitle>Chat profile photos</DialogTitle><DialogDescription>Choose a photo for each person. Photos are centered and cropped to a circle.</DialogDescription></DialogHeader>
        <input hidden type="file" ref={input} accept="image/*" onChange={event => {
          const photo = event.target.files?.[0];
          event.target.value = '';
          if (photo) void save(photo);
        }} />
        <ul>{roles.map(role => <li key={role}><ChatAvatar profile={role} profiles={profiles} /><strong>{CHAT_NAMES[role]}</strong>
          <Button type="button" variant="outline" size="sm" disabled={Boolean(saving)} aria-label={`Choose photo for ${CHAT_NAMES[role]}`} onClick={() => {
            selected.current = role; input.current?.click();
          }}><ImagePlus />{saving === role ? 'Saving…' : 'Choose photo'}</Button>
        </li>)}</ul>
        {status && <p role="status">{status}</p>}{error && <p className="chat-feedback" role="alert">{error}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
