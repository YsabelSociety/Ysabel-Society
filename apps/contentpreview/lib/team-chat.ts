export type ChatRole = 'admin' | 'viewer' | 'ereza';
export type ChatPeer = ChatRole | 'team';
export type ChatAnchor = { slideId?: string; atMs?: number };
export type ContentRef = { kind: 'post' | 'story' | 'review' | 'reel'; scope: string; id: string; anchor?: ChatAnchor };
export type ChatContext = ContentRef & { title: string; date: string | null; time?: string };
export type ChatMedia = { id: string; video: boolean; publicPath?: string };
export type ChatContent = ChatContext & { available: boolean; media?: ChatMedia[] };
export type ChatAttachment = { id: string; name: string; mime: string; size: number };
export const CHAT_ENDPOINT = '/contentpreview/api/chat';
export const MAX_CHAT_FILES = 6;
export const MAX_CHAT_BYTES = 40 * 1024 * 1024;
const liveDomains = ['ysabelsociety.com', 'www.ysabelsociety.com'];

export function uploadChatMessage(token: string, message: string, files: File[], onProgress: (percent: number) => void) {
  const url = liveDomains.includes(location.hostname) ? 'https://ysabel-society-media-preview.arberhalili1.chatgpt.site/api/chat' : CHAT_ENDPOINT;
  const form = new FormData();
  form.set('message', message);
  for (const file of files) form.append('files', file);
  return new Promise<{ id: number }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.responseType = 'json';
    request.timeout = 180000;
    request.upload.onprogress = event => { if (event.lengthComputable) onProgress(Math.round(event.loaded * 100 / event.total)); };
    request.onload = () => request.status >= 200 && request.status < 300 && request.response?.id
      ? resolve(request.response) : reject(new Error(request.response?.error || 'Could not send these files. Try again.'));
    request.onerror = request.ontimeout = () => reject(new Error('The upload was interrupted. Try again.'));
    request.send(form);
  });
}
export const CHAT_NAMES: Record<ChatPeer, string> = { team: 'Team', admin: 'Arber', viewer: 'Baton', ereza: 'Ereza' };
export const CONTENT_LABEL: Record<ContentRef['kind'], string> = { post: 'Instagram post', story: 'Instagram story', review: 'Ereza Story / Reel', reel: 'Reel Videos' };

export function isInstagramReply(content: ContentRef | null) {
  return content?.kind === 'post' || content?.kind === 'story';
}

export function chatFrame(video?: HTMLVideoElement | null) {
  if (!video) return undefined;
  video.pause();
  return Number.isFinite(video.currentTime) ? Math.round(video.currentTime * 1000) : undefined;
}

export function seekChatFrame(video: HTMLVideoElement, atMs?: number) {
  if (atMs === undefined) return;
  const seconds = atMs / 1000;
  video.currentTime = Number.isFinite(video.duration) ? Math.min(seconds, video.duration) : seconds;
}

export function formatChatFrame(atMs: number) {
  const seconds = Math.floor(atMs / 1000);
  const fraction = Math.floor(atMs % 1000 / 100);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${fraction}`;
}

export async function sendChatText(token: string, message: string) {
  const response = await fetch(CHAT_ENDPOINT, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: message });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || 'Could not send your message. Try again.');
  }
}

export async function deleteChatMessage(token: string, peer: ChatPeer, id: number) {
  const query = new URLSearchParams({ chat: peer, id: String(id) });
  const response = await fetch(`${CHAT_ENDPOINT}?${query}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || 'Could not delete the message. Try again.');
  }
}
