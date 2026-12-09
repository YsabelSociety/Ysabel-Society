export type ChatRole = 'admin' | 'viewer' | 'ereza';
export type ChatPeer = ChatRole | 'team';
export type ContentRef = { kind: 'post' | 'story' | 'review'; scope: string; id: string };
export type ChatContext = ContentRef & { title: string; date: string | null; time?: string };
export type ChatContent = ChatContext & { available: boolean };
export const CHAT_NAMES: Record<ChatPeer, string> = { team: 'Team', admin: 'Arber', viewer: 'Baton', ereza: 'Ereza' };
export const CONTENT_LABEL: Record<ContentRef['kind'], string> = { post: 'Instagram post', story: 'Instagram story', review: 'Ereza Story / Reel' };
