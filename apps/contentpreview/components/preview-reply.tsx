import { useRef, useState, type FormEvent } from 'react';
import { Check, MessageCircle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CHAT_NAMES, formatChatFrame, isInstagramReply, sendChatText, type ChatPeer, type ChatRole, type ContentRef } from '@/lib/team-chat';
import './preview-reply.css';

export function PreviewReplyButton({ label, onClick, className = '', disabled = false }: {
  label: string; onClick: () => void; className?: string; disabled?: boolean;
}) {
  return <button type="button" className={`preview-reply-icon ${className}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <MessageCircle aria-hidden="true" />
  </button>;
}

export default function PreviewReply({ token, role, target, slide, onClose }: {
  token: string; role: ChatRole; target: ContentRef; slide?: number; onClose: () => void;
}) {
  const privatePeer = target.kind === 'reel' ? (role === 'admin' ? 'viewer' : 'admin') :
    role === 'viewer' && isInstagramReply(target) ? 'admin' : null;
  const [recipient, setRecipient] = useState<ChatPeer>('team');
  const peer = privatePeer ?? recipient;
  const [body, setBody] = useState(target.kind === 'reel' && role === 'admin' ? 'Please review this reel.' : '');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const id = useRef<string | null>(null);
  const peers = (['team', 'admin', 'viewer', 'ereza'] as const).filter(item => item !== role && !(item === 'ereza' && target.kind === 'story'));
  const at = target.anchor?.atMs;
  const location = [slide && `Slide ${slide}`, at !== undefined && formatChatFrame(at)].filter(Boolean).join(' · ');

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || status === 'sending') return;
    id.current ||= crypto.randomUUID();
    setStatus('sending');
    setError('');
    try {
      await sendChatText(token, JSON.stringify({ chat: peer, body, clientId: id.current, content: target }));
      setStatus('sent');
    } catch (reason) {
      setStatus('idle');
      setError(reason instanceof Error ? reason.message : 'Could not send reply. Try again.');
    }
  }

  return <form className="preview-reply" onSubmit={send} aria-label="Reply from preview">
    <header><strong>{location || 'Reply'}</strong><button type="button" aria-label="Close reply" disabled={status === 'sending'} onClick={onClose}><X /></button></header>
    {status === 'sent' ? <div className="preview-reply-sent"><p role="status"><Check />Sent to {CHAT_NAMES[peer]}</p><Button type="button" size="sm" variant="outline" onClick={onClose}>Done</Button></div> : <>
      {privatePeer ? <p>Private message to <strong>{CHAT_NAMES[privatePeer]}</strong></p> : <label>To<select value={peer} disabled={status === 'sending'} onChange={event => { setRecipient(event.target.value as ChatPeer); id.current = null; }}>
        {peers.map(item => <option key={item} value={item}>{CHAT_NAMES[item]}</option>)}
      </select></label>}
      <div className="preview-reply-input"><textarea autoFocus aria-label="Write a reply" value={body} rows={2} maxLength={2000} readOnly={status === 'sending'}
        placeholder="Write a reply…" onChange={event => { setBody(event.target.value); id.current = null; }} />
        <Button type="submit" size="sm" disabled={!body.trim() || status === 'sending'}><Send />{status === 'sending' ? 'Sending…' : 'Send reply'}</Button></div>
      {error && <p role="alert">{error}</p>}
    </>}
  </form>;
}
