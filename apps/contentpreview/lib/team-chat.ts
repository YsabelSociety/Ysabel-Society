export type ChatRole = 'admin' | 'viewer' | 'ereza';
export type ChatPeer = ChatRole | 'team';
export type ContentRef = { kind: 'post' | 'story' | 'review'; scope: string; id: string };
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
export const CONTENT_LABEL: Record<ContentRef['kind'], string> = { post: 'Instagram post', story: 'Instagram story', review: 'Ereza Story / Reel' };
