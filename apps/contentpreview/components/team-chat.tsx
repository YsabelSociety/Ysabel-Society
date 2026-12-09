import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ArrowDown, ArrowUpRight, FileText, LockKeyhole, Paperclip, RefreshCw, Reply, Send, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { ChatContentMedia, formatFileSize, SharedFiles } from '@/components/chat-media';
import { ChatAvatar, ChatProfileEditor, useChatProfiles, type ChatProfiles } from '@/components/chat-profiles';
import { calendarToday } from '@/lib/calendar-today';
import { storyDate } from '@/lib/stories';
import { prependChatHistory, refreshChatHistory, type ChatPage } from '@/lib/chat-history';
import { CHAT_ENDPOINT as endpoint, CHAT_NAMES, CONTENT_LABEL, MAX_CHAT_BYTES, MAX_CHAT_FILES, deleteChatMessage, formatChatFrame, isInstagramReply, sendChatText, uploadChatMessage, type ChatAttachment, type ChatContent, type ChatContext, type ChatPeer, type ChatRole, type ContentRef } from '@/lib/team-chat';
import type { ChatUnread } from '@/lib/use-chat-alerts';
import './team-chat.css';

type Message = { id: number; sender: ChatRole; body: string; createdAt: number; content: ChatContent | null; replyTo: number | null; attachments?: ChatAttachment[] };
type Page = ChatPage<Message>;
const dateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Tirane' });
const formatDay = (day: string) => dateLabel.format(new Date(day + 'T12:00:00Z'));

function ContextDetails({ content }: { content: ChatContext }) {
  const slide = 'media' in content ? (content as ChatContent).media?.findIndex(item => item.id === content.anchor?.slideId) : undefined;
  return <><small>{CONTENT_LABEL[content.kind]}{content.date && ' · ' + formatDay(content.date)}{content.time && ' · ' + content.time}</small><strong>{content.title}</strong>
    {content.anchor && <small>{slide !== undefined && slide >= 0 ? `Slide ${slide + 1}` : content.anchor.slideId ? 'Selected slide' : ''}{content.anchor.atMs !== undefined && `${content.anchor.slideId ? ' · ' : ''}${formatChatFrame(content.anchor.atMs)}`}</small>}</>;
}

function MessageText({ body }: { body: string }) {
  return <p>{body.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, index) => {
    if (index % 2 === 0) return part;
    const link = part.replace(/[.,!?;:]+$/, '');
    return <span key={index}><a href={link} target="_blank" rel="noopener noreferrer">{link}</a>{part.slice(link.length)}</span>;
  })}</p>;
}

const replyText = (message: Message) => message.body || message.attachments?.[0]?.name || 'Attachment';

function ChatLoading({ children }: { children: string }) {
  return <span className="chat-loading-status" role="status">
    <span className="chat-loading-dots" aria-hidden="true"><i /><i /><i /></span>{children}
  </span>;
}

function ChatOpening() {
  return <div className="chat-opening">
    <ChatLoading>Opening conversation…</ChatLoading>
    <div className="chat-skeleton" aria-hidden="true">
      <div><i /><span><b /><b /></span></div>
      <div><i /><span><b /><b /></span></div>
      <div><i /><span><b /><b /></span></div>
    </div>
  </div>;
}

function Room({ token, role, peer, today, onOpen, body, setBody, markRead, profiles }: {
  token: string; role: ChatRole; peer: ChatPeer; today: string;
  onOpen: (ref: ContentRef) => void; body: string; setBody: (value: string) => void;
  markRead: (peer: ChatPeer, id: number) => void;
  profiles: ChatProfiles;
}) {
  const [history, setHistory] = useState<Page>({ messages: [], before: null });
  const { messages, before } = history;
  const [hasLoaded, setHasLoaded] = useState(false);
  const [paging, setPaging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const [readError, setReadError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [reply, setReply] = useState<Message | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const revision = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const earlierRequest = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const scrollToEnd = useRef(true);
  const scrollAnchor = useRef<{ id: string; top: number } | null>(null);
  const committedCursor = useRef(before);
  const oldestLoaded = useRef<number | undefined>(undefined);
  const deletedHere = useRef(new Set<number>());
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const clientId = useRef<string | null>(null);
  const canReplyTo = (message: Message) => role !== 'viewer' || (peer === 'admin' && isInstagramReply(message.content));
  const canCompose = role !== 'viewer' || Boolean(reply && canReplyTo(reply));
  const hasMessage = canCompose && Boolean(body.trim() || files.length);

  function addFiles(incoming: File[]) {
    if (!incoming.length || sending || !canCompose) return;
    const next = [...files, ...incoming];
    if (next.length > MAX_CHAT_FILES || next.reduce((sum, file) => sum + file.size, 0) > MAX_CHAT_BYTES || incoming.some(file => !file.size)) {
      setSendError('Choose up to 6 non-empty files, 40 MB total per message.');
      return;
    }
    clientId.current = null;
    setSendError('');
    setFiles(next);
  }

  function dropFiles(event: DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  const fetchPage = useCallback(async (cursor: number | null, signal?: AbortSignal): Promise<Page> => {
    const query = new URLSearchParams({ chat: peer });
    if (cursor) query.set('before', String(cursor));
    else if (oldestLoaded.current !== undefined) query.set('oldest', String(oldestLoaded.current));
    const response = await fetch(`${endpoint}?${query}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store', signal });
    if (!response.ok) throw new Error('Could not load this conversation.');
    const page: Page = await response.json();
    return { ...page, messages: page.messages.filter(message => !deletedHere.current.has(message.id)) };
  }, [peer, token]);

  const refresh = useCallback(async (explicit = false) => {
    if (!explicit && controller.current) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const version = ++revision.current;
    const indicator = window.setTimeout(() => setRefreshing(true), explicit ? 0 : 280);
    try {
      const page = await fetchPage(null, request.signal);
      if (version !== revision.current) return;
      const pane = scroller.current;
      const nearEnd = !pane || pane.scrollHeight - pane.scrollTop - pane.clientHeight < 85;
      if (nearEnd) scrollToEnd.current = true;
      setHistory(current => refreshChatHistory(current, page));
      setReply(current => {
        if (!current || page.deletedIds?.includes(current.id)) return null;
        return (page.before === null || current.id >= page.before) && !page.messages.some(message => message.id === current.id) ? null : current;
      });
      const latest = page.messages.at(-1);
      if (!document.hidden && latest && (nearEnd || scrollToEnd.current)) markRead(peer, latest.id);
      setReadError('');
    } catch {
      if (version === revision.current && !request.signal.aborted) setReadError('Could not load this conversation.');
    } finally {
      window.clearTimeout(indicator);
      if (version === revision.current) {
        controller.current = null;
        setHasLoaded(true);
        setRefreshing(false);
      }
    }
  }, [fetchPage, markRead, peer]);

  useEffect(() => {
    void refresh();
    const check = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(check, 5000);
    document.addEventListener('visibilitychange', check);
    return () => {
      revision.current++;
      controller.current?.abort();
      controller.current = null;
      earlierRequest.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refresh]);

  const messageById = useMemo(() => new Map(messages.map(message => [message.id, message])), [messages]);
  const days = useMemo(() => {
    const groups = new Map<string, Message[]>();
    for (const message of messages) {
      const day = calendarToday(new Date(message.createdAt));
      const existing = groups.get(day);
      if (existing) existing.push(message);
      else groups.set(day, [message]);
    }
    return groups;
  }, [messages]);
  const yesterday = storyDate(today, -1);

  useLayoutEffect(() => {
    committedCursor.current = before;
    oldestLoaded.current = messages[0]?.id;
    const pane = scroller.current;
    if (!pane) return;
    if (scrollAnchor.current) {
      const { id, top } = scrollAnchor.current;
      const row = pane.querySelector(`[data-chat-message="${id}"]`);
      if (row) pane.scrollTop += row.getBoundingClientRect().top - top;
      scrollAnchor.current = null;
      scrollToEnd.current = false;
    } else if (scrollToEnd.current) { pane.scrollTop = pane.scrollHeight; scrollToEnd.current = false; }
    setAwayFromLatest(pane.scrollHeight - pane.scrollTop - pane.clientHeight >= 85);
  }, [before, messages]);

  async function loadEarlier() {
    if (!before || earlierRequest.current) return;
    const request = new AbortController();
    earlierRequest.current = request;
    setPaging(true);
    setHistoryError('');
    try {
      const page = await fetchPage(before, request.signal);
      if (request.signal.aborted || committedCursor.current !== before) return;
      const pane = scroller.current;
      if (pane) {
        const edge = pane.getBoundingClientRect().top;
        const anchor = Array.from(pane.querySelectorAll<HTMLElement>('[data-chat-message]')).find(row => row.getBoundingClientRect().bottom > edge);
        if (anchor) scrollAnchor.current = { id: anchor.dataset.chatMessage!, top: anchor.getBoundingClientRect().top };
      }
      setHistory(current => prependChatHistory(current, page, before));
    } catch { if (!request.signal.aborted) setHistoryError('Could not load earlier messages.'); }
    finally { earlierRequest.current = null; if (!request.signal.aborted) setPaging(false); }
  }

  function onHistoryScroll() {
    const pane = scroller.current;
    if (!pane) return;
    const away = pane.scrollHeight - pane.scrollTop - pane.clientHeight >= 85;
    setAwayFromLatest(away);
    const latest = messages.at(-1);
    if (!away && !document.hidden && latest) markRead(peer, latest.id);
    if (away && pane.scrollTop < 72 && !historyError) void loadEarlier();
  }

  function jumpToLatest() {
    const pane = scroller.current;
    if (!pane) return;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    pane.scrollTo({ top: pane.scrollHeight, behavior });
  }

  async function removeMessage() {
    if (deletingId === null || deleting) return;
    const id = deletingId;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteChatMessage(token, peer, id);
      deletedHere.current.add(id);
      setHistory(current => ({ ...current, messages: current.messages.filter(message => message.id !== id) }));
      setReply(current => current?.id === id ? null : current);
      setDeletingId(null);
      await refresh(true);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete the message. Try again.');
    } finally { setDeleting(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!hasMessage || sending) return;
    clientId.current ||= crypto.randomUUID();
    setSending(true);
    setSendError('');
    try {
      const payload = JSON.stringify({ chat: peer, body, clientId: clientId.current, replyTo: reply?.id });
      if (files.length) {
        setProgress(0);
        await uploadChatMessage(token, payload, files, setProgress);
      } else await sendChatText(token, payload);
      clientId.current = null;
      setBody('');
      setFiles([]);
      setReply(null);
      scrollToEnd.current = true;
      await refresh(true);
      input.current?.focus();
    } catch (error) { setSendError(error instanceof Error ? error.message : 'Could not send your message.'); }
    finally { setSending(false); setProgress(null); }
  }

  return <section className={`chat-room${dragging ? ' is-dropping' : ''}`} aria-label={`${CHAT_NAMES[peer]} conversation`}
    onDragEnter={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); dragDepth.current++; if (!sending && canCompose) setDragging(true); } }}
    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = sending || !canCompose ? 'none' : 'copy'; } }}
    onDragLeave={event => { if (event.dataTransfer.types.includes('Files')) { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); } }}
    onDrop={dropFiles}>
    <header className="chat-room-header">
      <div className="chat-room-identity"><ChatAvatar profile={peer} profiles={profiles} /><div><h2>{peer === 'team' ? 'Ysabel team' : CHAT_NAMES[peer]}</h2>
        <p>{peer === 'team' ? 'Arber, Baton and Ereza' : <><LockKeyhole aria-hidden="true" />Private conversation</>}</p></div></div>
      <div className="chat-room-actions">
        <span>Prishtina time</span>
        <button type="button" className="chat-refresh" aria-label="Refresh conversation" title="Refresh conversation"
          disabled={refreshing || !hasLoaded} data-refreshing={refreshing} onClick={() => void refresh(true)}>
          <RefreshCw aria-hidden="true" />
        </button>
        {hasLoaded && refreshing && <span className="sr-only" role="status">Refreshing conversation…</span>}
      </div>
    </header>
    <div className="chat-history-pane">
    <div ref={scroller} className="chat-history" role="log" aria-label="Messages" aria-busy={!hasLoaded} tabIndex={0} onScroll={onHistoryScroll}>
      {before && <div className="chat-older-slot">
        {paging ? <ChatLoading>Loading earlier messages…</ChatLoading>
          : <button type="button" className="chat-older" onClick={() => void loadEarlier()}>{historyError ? 'Retry earlier messages' : 'Earlier messages'}</button>}
        {historyError && <p className="chat-feedback" role="status">{historyError}</p>}
      </div>}
      {readError && <p className="chat-feedback" role="status">{readError} <button type="button" onClick={() => void refresh(true)}>Retry</button></p>}
      {!hasLoaded && <ChatOpening />}
      {hasLoaded && !readError && !messages.length && !before && <div className="chat-empty"><ChatAvatar profile={peer} profiles={profiles} /><p>Start the conversation</p></div>}
      {Array.from(days).map(([day, entries]) => <section key={day} className="chat-day" aria-label={formatDay(day)}>
        <h3 className="chat-day-divider"><span data-today={day === today}>{day === today ? 'Today · ' : day === yesterday ? 'Yesterday · ' : ''}<time dateTime={day}>{formatDay(day)}</time></span></h3>
        {entries.map(message => {
          const parent = message.replyTo ? messageById.get(message.replyTo) : undefined;
          const mine = message.sender === role;
          return <div key={message.id} data-chat-message={message.id} className={'chat-message-row' + (mine ? ' is-mine' : '')}>
            <ChatAvatar profile={message.sender} profiles={profiles} />
            <article className="chat-message" data-sender={message.sender}>
            <div className="chat-message-details"><strong>{mine ? 'You' : CHAT_NAMES[message.sender]}</strong><time dateTime={new Date(message.createdAt).toISOString()}>{clock.format(message.createdAt)}</time></div>
            {message.replyTo && <div className="chat-quote"><small>{parent ? 'Reply to ' + (parent.sender === role ? 'you' : CHAT_NAMES[parent.sender]) : 'Reply to an earlier message'}</small>{parent && <span>{replyText(parent)}</span>}</div>}
            {message.content && <div className="chat-content-card">
              <ChatContentMedia key={`${message.content.kind}:${message.content.id}`} content={message.content} />
              {message.content.available
                ? <button type="button" className="chat-context-link" onClick={() => onOpen(message.content!)}><span><ContextDetails content={message.content} /></span><ArrowUpRight aria-hidden="true" /></button>
                : <div className="chat-context-link"><span><ContextDetails content={message.content} /></span></div>}
            </div>}
            {Boolean(message.attachments?.length) && <SharedFiles messageId={message.id} files={message.attachments!} />}
            {message.body && <MessageText body={message.body} />}
            <div className="chat-message-actions">
              {canReplyTo(message) && <button type="button" className="chat-reply" disabled={sending} onClick={() => {
                setReply(message); clientId.current = null;
                requestAnimationFrame(() => input.current?.focus());
              }}><Reply aria-hidden="true" />Reply</button>}
              {mine && <button type="button" className="chat-reply" aria-label="Delete message for everyone" title="Delete for everyone"
                onClick={event => { deleteTrigger.current = event.currentTarget; setDeleteError(''); setDeletingId(message.id); }}><Trash2 aria-hidden="true" /></button>}
            </div>
            </article>
          </div>;
        })}
      </section>)}
    </div>
    {awayFromLatest && <button type="button" className="chat-latest" onClick={jumpToLatest}><ArrowDown aria-hidden="true" />Latest messages</button>}
    </div>
    {!canCompose ? <p className="chat-compose chat-reply-guidance">Open an Instagram post or Story to send Arber a private reply.</p> :
    <form className="chat-compose" onSubmit={send}>
      {reply && <div className="chat-compose-context"><span><small>Reply to {reply.sender === role ? 'you' : CHAT_NAMES[reply.sender]}</small><strong>{replyText(reply)}</strong></span><button type="button" disabled={sending} aria-label="Cancel reply" onClick={() => { setReply(null); clientId.current = null; }}><X aria-hidden="true" /></button></div>}
      {files.length > 0 && <ul className="chat-file-queue" aria-label="Files to send">{files.map((file, index) => <li key={index}>
        <FileText aria-hidden="true" /><span><strong>{file.name}</strong><small>{formatFileSize(file.size)}</small></span>
        <button type="button" disabled={sending} aria-label={'Remove ' + file.name} onClick={() => { clientId.current = null; setFiles(current => current.filter((_, position) => position !== index)); }}><X aria-hidden="true" /></button>
      </li>)}</ul>}
      {progress !== null && <div className="chat-upload-progress"><div><span role="status">{progress === 100 ? 'Saving message…' : 'Uploading attachments'}</span><span>{progress}%</span></div><progress aria-label="Attachment upload progress" value={progress} max={100} /></div>}
      {sendError && <p className="chat-feedback" role="alert">{sendError}</p>}
      <div className="chat-input-row">
        <input type="file" ref={chooser} multiple hidden onChange={event => { addFiles(Array.from(event.target.files || [])); event.target.value = ''; }} />
        <Button type="button" variant="outline" size="icon" disabled={sending} aria-label="Attach files" title="Attach files" onClick={() => chooser.current?.click()}><Paperclip aria-hidden="true" /></Button>
        <textarea ref={input} value={body} aria-label="Write a message" placeholder="Write a message…" rows={1} maxLength={2000} readOnly={sending}
          onPaste={event => { const pasted = Array.from(event.clipboardData.files); if (pasted.length) { event.preventDefault(); addFiles(pasted); } }}
          onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
          onChange={event => { setBody(event.target.value); clientId.current = null; }} />
        <Button type="submit" disabled={!hasMessage || sending}><Send aria-hidden="true" />{sending ? 'Sending…' : 'Send'}</Button>
      </div>
    </form>}
    {dragging && canCompose && <div className="chat-drop-overlay"><Paperclip aria-hidden="true" /><strong>Drop files to attach</strong><span>Up to 6 files · 40 MB total</span></div>}
    <AlertDialog open={deletingId !== null} onOpenChange={open => { if (!open && !deleting) setDeletingId(null); }}>
      <AlertDialogContent finalFocus={() => {
        const trigger = deleteTrigger.current;
        return trigger?.isConnected ? trigger : scroller.current;
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this message for everyone?</AlertDialogTitle>
          <AlertDialogDescription>The message and its attachments will be removed from this conversation.</AlertDialogDescription>
        </AlertDialogHeader>
        {deleteError && <p className="chat-feedback" role="alert">{deleteError}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={deleting} onClick={() => void removeMessage()}>{deleting ? 'Deleting…' : 'Delete for everyone'}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}

export default function TeamChat({ token, role, today, onOpen, openError, peer, onPeer, unread, markRead }: {
  token: string; role: ChatRole; today: string; onOpen: (ref: ContentRef) => void;
  openError: string;
  peer: ChatPeer; onPeer: (peer: ChatPeer) => void; unread: ChatUnread; markRead: (peer: ChatPeer, id: number) => void;
}) {
  const [drafts, setDrafts] = useState<Partial<Record<ChatPeer, string>>>({});
  const { profiles, setProfiles } = useChatProfiles(token);
  const peers = (['team', 'admin', 'viewer', 'ereza'] as const).filter(item => item !== role);
  return <section className="team-chat">
    <header className="team-chat-title"><div><h1>Chat</h1>{openError && <p role="alert">{openError}</p>}</div>
      {role === 'admin' && <ChatProfileEditor token={token} profiles={profiles} onSaved={(role, version) => setProfiles(current => ({ ...current, [role]: version }))} />}
    </header>
    <div className="team-chat-layout">
      <nav className="chat-conversations" aria-label="Conversations">
        {peers.map(item => <button key={item} type="button" aria-pressed={item === peer} onClick={() => onPeer(item)}>
          <ChatAvatar profile={item} profiles={profiles} /><strong>{CHAT_NAMES[item]}</strong>{Boolean(unread[item]) && <span className="chat-unread" aria-label={unread[item] + ' unread messages'}>{unread[item]! > 99 ? '99+' : unread[item]}</span>}
        </button>)}
      </nav>
      <Room key={peer} token={token} role={role} peer={peer} today={today} onOpen={onOpen} markRead={markRead} profiles={profiles}
        body={drafts[peer] || ''} setBody={value => setDrafts(current => ({ ...current, [peer]: value }))} />
    </div>
  </section>;
}
