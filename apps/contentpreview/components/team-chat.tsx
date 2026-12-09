import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, LockKeyhole, MessageCircle, Reply, Send, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { calendarToday } from '@/lib/calendar-today';
import { CHAT_NAMES, CONTENT_LABEL, type ChatContent, type ChatContext, type ChatPeer, type ChatRole, type ContentRef } from '@/lib/team-chat';
import './team-chat.css';

type Message = { id: number; sender: ChatRole; body: string; createdAt: number; content: ChatContent | null; replyTo: number | null };
type Page = { messages: Message[]; before: number | null };
const endpoint = '/contentpreview/api/chat';
const dateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Tirane' });
const formatDay = (day: string) => dateLabel.format(new Date(day + 'T12:00:00Z'));

function ContextDetails({ content }: { content: ChatContext }) {
  return <><small>{CONTENT_LABEL[content.kind]}{content.date && ' · ' + formatDay(content.date)}{content.time && ' · ' + content.time}</small><strong>{content.title}</strong></>;
}

function Room({ token, role, peer, today, context, clearContext, onOpen, body, setBody }: {
  token: string; role: ChatRole; peer: ChatPeer; today: string; context: ChatContext | null;
  clearContext: () => void; onOpen: (ref: ContentRef) => void; body: string; setBody: (value: string) => void;
}) {
  const [recent, setRecent] = useState<Message[]>([]);
  const [older, setOlder] = useState<Message[]>([]);
  const [before, setBefore] = useState<number | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [paging, setPaging] = useState(false);
  const [readError, setReadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState<Message | null>(null);
  const revision = useRef(0);
  const paged = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scrollToEnd = useRef(true);
  const previousHeight = useRef<number | null>(null);
  const clientId = useRef<string | null>(null);
  const storyUnavailable = context?.kind === 'story' && peer === 'ereza';

  const fetchPage = useCallback(async (cursor: number | null, signal?: AbortSignal): Promise<Page> => {
    const query = new URLSearchParams({ chat: peer });
    if (cursor) query.set('before', String(cursor));
    const response = await fetch(`${endpoint}?${query}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store', signal });
    if (!response.ok) throw new Error('Could not load this conversation.');
    return response.json();
  }, [peer, token]);

  const refresh = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const version = ++revision.current;
    try {
      const page = await fetchPage(null, request.signal);
      if (version !== revision.current) return;
      const pane = scroller.current;
      if (!pane || pane.scrollHeight - pane.scrollTop - pane.clientHeight < 85) scrollToEnd.current = true;
      setRecent(page.messages);
      if (!paged.current) setBefore(page.before);
      setReadError('');
    } catch {
      if (version === revision.current && !request.signal.aborted) setReadError('Could not load this conversation.');
    } finally {
      if (version === revision.current) setHasLoaded(true);
    }
  }, [fetchPage]);

  useEffect(() => {
    void refresh();
    const check = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(check, 5000);
    document.addEventListener('visibilitychange', check);
    return () => { revision.current++; controller.current?.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [refresh]);

  const messages = [...new Map([...older, ...recent].map(item => [item.id, item])).values()].sort((a, b) => a.id - b.id);
  const messageById = new Map(messages.map(message => [message.id, message]));
  const days = new Map<string, Message[]>();
  for (const message of messages) {
    const day = calendarToday(new Date(message.createdAt));
    const existing = days.get(day);
    if (existing) existing.push(message);
    else days.set(day, [message]);
  }

  useLayoutEffect(() => {
    const pane = scroller.current;
    if (!pane) return;
    if (previousHeight.current !== null) {
      pane.scrollTop += pane.scrollHeight - previousHeight.current;
      previousHeight.current = null;
      scrollToEnd.current = false;
    } else if (scrollToEnd.current) { pane.scrollTop = pane.scrollHeight; scrollToEnd.current = false; }
  }, [recent, older]);

  async function loadEarlier() {
    if (!before || paging) return;
    setPaging(true);
    try {
      const page = await fetchPage(before);
      previousHeight.current = scroller.current?.scrollHeight ?? null;
      paged.current = true;
      setOlder(current => [...page.messages, ...current]);
      setBefore(page.before);
      setReadError('');
    } catch { setReadError('Could not load earlier messages.'); }
    finally { setPaging(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || sending || storyUnavailable) return;
    clientId.current ||= crypto.randomUUID();
    setSending(true);
    setSendError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ chat: peer, body, clientId: clientId.current, content: reply || !context ? null : { kind: context.kind, scope: context.scope, id: context.id }, replyTo: reply?.id }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || 'Could not send your message. Try again.');
      }
      clientId.current = null;
      setBody('');
      setReply(null);
      if (context) clearContext();
      scrollToEnd.current = true;
      await refresh();
      input.current?.focus();
    } catch (error) { setSendError(error instanceof Error ? error.message : 'Could not send your message.'); }
    finally { setSending(false); }
  }

  return <section className="chat-room" aria-label={`${CHAT_NAMES[peer]} conversation`}>
    <header className="chat-room-header"><div><h2>{peer === 'team' ? 'Ysabel team' : CHAT_NAMES[peer]}</h2><p>{peer === 'team' ? 'Arber, Baton and Ereza' : 'Private conversation'}</p></div><span>Prishtina time</span></header>
    <div ref={scroller} className="chat-history" role="log" aria-label="Messages">
      {before && <button type="button" className="chat-older" disabled={paging} onClick={() => void loadEarlier()}>{paging ? 'Loading…' : 'Earlier messages'}</button>}
      {readError && <p className="chat-feedback" role="status">{readError} <button type="button" onClick={() => void refresh()}>Retry</button></p>}
      {!readError && !messages.length && <div className="chat-empty"><MessageCircle aria-hidden="true" /><p>{hasLoaded ? 'Start the conversation' : 'Opening conversation…'}</p><time dateTime={today}>{formatDay(today)}</time></div>}
      {Array.from(days).map(([day, entries]) => <section key={day} className="chat-day" aria-label={formatDay(day)}>
        <h3>{day === today ? 'Today · ' : ''}<time dateTime={day}>{formatDay(day)}</time></h3>
        {entries.map(message => {
          const parent = message.replyTo ? messageById.get(message.replyTo) : undefined;
          const mine = message.sender === role;
          return <article key={message.id} className={'chat-message' + (mine ? ' is-mine' : '')}>
            <div className="chat-message-details"><strong>{mine ? 'You' : CHAT_NAMES[message.sender]}</strong><time dateTime={new Date(message.createdAt).toISOString()}>{clock.format(message.createdAt)}</time></div>
            {message.replyTo && <div className="chat-quote"><small>{parent ? 'Reply to ' + (parent.sender === role ? 'you' : CHAT_NAMES[parent.sender]) : 'Reply to an earlier message'}</small>{parent && <span>{parent.body}</span>}</div>}
            {message.content && (message.content.available
              ? <button type="button" className="chat-context-link" onClick={() => onOpen(message.content!)}><span><ContextDetails content={message.content} /></span><ArrowUpRight aria-hidden="true" /></button>
              : <div className="chat-context-link"><span><ContextDetails content={message.content} /></span></div>)}
            <p>{message.body}</p>
            <button type="button" className="chat-reply" disabled={sending} onClick={() => { if (context) clearContext(); setReply(message); clientId.current = null; input.current?.focus(); }}><Reply aria-hidden="true" />Reply</button>
          </article>;
        })}
      </section>)}
    </div>
    <form className="chat-compose" onSubmit={send}>
      {context && <div className="chat-compose-context"><span><ContextDetails content={context} /></span><button type="button" disabled={sending} aria-label="Remove content from reply" onClick={() => { clearContext(); clientId.current = null; }}><X aria-hidden="true" /></button></div>}
      {reply && <div className="chat-compose-context"><span><small>Reply to {reply.sender === role ? 'you' : CHAT_NAMES[reply.sender]}</small><strong>{reply.body}</strong></span><button type="button" disabled={sending} aria-label="Cancel reply" onClick={() => { setReply(null); clientId.current = null; }}><X aria-hidden="true" /></button></div>}
      {(sendError || storyUnavailable) && <p className="chat-feedback" role="alert">{storyUnavailable ? 'Choose Team or Baton for an Instagram Stories reply.' : sendError}</p>}
      <div className="chat-input-row"><textarea ref={input} value={body} aria-label="Write a message" placeholder="Write a message…" rows={2} maxLength={2000} readOnly={sending}
        onChange={event => { setBody(event.target.value); clientId.current = null; }} />
        <Button type="submit" disabled={!body.trim() || sending || storyUnavailable}><Send aria-hidden="true" />{sending ? 'Sending…' : 'Send'}</Button></div>
    </form>
  </section>;
}

export default function TeamChat({ token, role, today, context, clearContext, onOpen, openError }: {
  token: string; role: ChatRole; today: string; context: ChatContext | null; clearContext: () => void; onOpen: (ref: ContentRef) => void;
  openError: string;
}) {
  const [peer, setPeer] = useState<ChatPeer>('team');
  const [drafts, setDrafts] = useState<Partial<Record<ChatPeer, string>>>({});
  const peers = (['team', 'admin', 'viewer', 'ereza'] as const).filter(item => item !== role);
  return <section className="team-chat">
    <header className="team-chat-title"><h1>Chat</h1><p>Talk through the content with your team.</p>{openError && <p role="alert">{openError}</p>}</header>
    <div className="team-chat-layout">
      <nav className="chat-conversations" aria-label="Conversations">{peers.map(item => <button key={item} type="button" aria-pressed={item === peer} onClick={() => setPeer(item)}>
        {item === 'team' ? <Users aria-hidden="true" /> : <LockKeyhole aria-hidden="true" />}{CHAT_NAMES[item]}
      </button>)}</nav>
      <Room key={peer} token={token} role={role} peer={peer} today={today} context={context} clearContext={clearContext} onOpen={onOpen}
        body={drafts[peer] || ''} setBody={value => setDrafts(current => ({ ...current, [peer]: value }))} />
    </div>
  </section>;
}
