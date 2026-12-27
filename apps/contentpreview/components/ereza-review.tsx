import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, CirclePlay, Clock3, Download, MessageCircle, RefreshCw, Trash2, Upload, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useMediaVisibility } from '@/components/media-preview';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { UploadProgress } from '@/components/upload-status';
import { shortDate, storyDate, storyDayLabel, weekOf, weekTitle, STORY_DAYS } from '@/lib/stories';
import { captureVideoCover } from '@/lib/video-cover';
import { playbackCopyThreshold } from '@/lib/video-preview';
import { chatFrame, seekChatFrame, type ChatRole, type ContentRef } from '@/lib/team-chat';
import PreviewReply, { PreviewReplyButton } from '@/components/preview-reply';
import './ereza-review.css';

type ReviewFormat = 'Story' | 'Reel';
type Review = { id: string; title: string; uploader: string; uploadedAt: number; expiresAt: number; plannedDate?: string | null; format?: ReviewFormat | null };
type ScheduleItem = { id: string; date: string; time: string; venue: string; title: string; format: string; status: string };
type Submission = { file: File; title: string; plannedDate: string; format: ReviewFormat };
type UploadTask = Submission & { prepared?: File; cover?: Promise<Blob | null>; id?: string; partBytes?: number; parts: { partNumber: number; etag: string }[] };
type Progress = { title: string; phase: string; index: number; total: number; percent?: number };
const path = '/contentpreview/api/ereza-review';
const production = ['ysabelsociety.com', 'www.ysabelsociety.com'];
const uploadPath = () => production.includes(location.hostname) ? 'https://ysabel-society-media-preview.arberhalili1.chatgpt.site/api/ereza-review' : path;
const reviewQuery = (reels: boolean, params = '') => reels ? '?space=reels' + (params ? '&' + params : '') : params ? '?' + params : '';
const reviewSource = (id: string, reels: boolean, params?: string) => path + '/' + id + reviewQuery(reels, params);
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Tirane' });
const day = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Tirane' });
const dayTitle = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const postingLabel = (value: string) => dayTitle.format(new Date(value + 'T12:00:00Z'));
function ReviewCover({ id, reels }: { id: string; reels: boolean }) {
  const { ref, visible } = useMediaVisibility(true);
  const [missing, setMissing] = useState(false);
  const [frame, setFrame] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (visible) setSeen(true); }, [visible]);
  useEffect(() => {
    if (!missing || !seen) return;
    const controller = new AbortController();
    let url: string | undefined;
    void captureVideoCover(reviewSource(id, reels), controller.signal).then(image => {
      if (!image || controller.signal.aborted) return;
      url = URL.createObjectURL(image);
      setFrame(url);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, reels, missing, seen]);
  const source = missing ? frame : reviewSource(id, reels, 'variant=poster');
  return <span ref={ref} className="ereza-review-poster">
    {seen && source && <img src={source} alt="" decoding="async" onError={() => setMissing(true)} />}
    <CirclePlay aria-hidden="true" />
  </span>;
}

function ReviewPlayer({ id, title, token, role, reels, startFrame, startReply }: {
  id: string; title: string; token: string; role: ChatRole; reels: boolean; startFrame?: number; startReply: boolean;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(startFrame !== undefined);
  const [starting, setStarting] = useState(false);
  const kind = reels ? 'reel' : 'review';
  const [reply, setReply] = useState<ContentRef | null>(() => startReply ? { kind, scope: '', id } : null);
  const [error, setError] = useState('');
  const showError = () => { setStarting(false); setError('This video could not be played. Please try again.'); };
  return <>
    <div className="ereza-review-player">
      <video ref={player} src={reviewSource(id, reels)} poster={startFrame === undefined ? reviewSource(id, reels, 'variant=poster') : undefined}
        aria-label={title} aria-hidden={!started} tabIndex={started ? 0 : -1} controls={started} playsInline preload="auto"
        onLoadedMetadata={event => seekChatFrame(event.currentTarget, startFrame)}
        onPlaying={() => { setStarted(true); setStarting(false); setError(''); }} onError={showError} />
      {!started && <button type="button" className="ereza-review-play" aria-label={'Play ' + title} aria-busy={starting} disabled={starting} onClick={() => {
        setError('');
        setStarting(true);
        if (player.current?.error) player.current.load();
        void player.current?.play().catch(showError);
      }}>{starting ? <span role="status">Loading video…</span> : <CirclePlay aria-hidden="true" />}</button>}
    </div>
    {error && <p className="ereza-review-error" role="alert">{error}</p>}
    {reply ? <PreviewReply token={token} role={role} target={reply} onClose={() => setReply(null)} /> :
      reels ? <Button variant="outline" onClick={openReply}><MessageCircle />{role === 'admin' ? 'Send to Baton for review' : 'Comment to Arber'}</Button> :
        <PreviewReplyButton className="ereza-review-reply" label="Reply to this video" onClick={openReply} />}
  </>;

  function openReply() {
    const atMs = started ? chatFrame(player.current) : undefined;
    setReply({ kind, scope: '', id, anchor: atMs === undefined ? undefined : { atMs } });
  }
}

function sendPart(url: string, token: string, chunk: Blob, onProgress: (bytes: number) => void) {
  return new Promise<UploadTask['parts'][number]>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.responseType = 'json';
    request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.upload.onprogress = event => onProgress(Math.min(chunk.size, event.loaded));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300 && request.response?.etag) { onProgress(chunk.size); resolve(request.response); }
      else reject(new Error(request.response?.error || 'The upload could not reach the server.'));
    };
    request.onerror = () => reject(new Error('Connection interrupted. Retry to resume the upload.'));
    request.send(chunk);
  });
}

export default function ErezaReview({ token, canUpload, active, today, prepareVideo, role, chatTarget, onTargetHandled, reels = false, onOpenChat }: {
  token: string; canUpload: boolean; active: boolean; today: string; prepareVideo: (file: File) => Promise<File>;
  role: ChatRole; chatTarget: ContentRef | null; onTargetHandled: () => void; reels?: boolean; onOpenChat?: () => void;
}) {
  const [videos, setVideos] = useState<Review[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [browsingWeek, setBrowsingWeek] = useState<'current' | 'next' | 'other'>('current');
  const [selected, setSelected] = useState<Review | null>(null);
  const [startFrame, setStartFrame] = useState<number>();
  const [startReply, setStartReply] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [drafts, setDrafts] = useState<Submission[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<UploadTask[]>([]);
  const uploading = useRef(false);
  const listRevision = useRef(0);
  const currentWeek = weekOf(today);
  const allowedDays = Array.from({ length: 14 }, (_, index) => storyDate(currentWeek, index));
  const validDrafts = drafts.length > 0 && drafts.every(item => item.title.trim() && (reels || allowedDays.includes(item.plannedDate)));
  const read = useCallback(async () => {
    const revision = ++listRevision.current;
    try {
      const response = await fetch(path + reviewQuery(reels), { cache: 'no-store', headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw Error();
      const data = await response.json();
      const reviews = data.reviews as Review[];
      if (revision === listRevision.current) {
        setVideos(reviews);
        setSchedule(Array.isArray(data.schedule) ? data.schedule : []);
        setLoadError('');
      }
      return reviews;
    } catch { if (revision === listRevision.current) setLoadError('Could not load review videos. Please retry.'); }
    finally { if (revision === listRevision.current) setLoading(false); }
  }, [reels, token]);
  useEffect(() => {
    if (!active) { setSelected(null); setBrowsingWeek('current'); return; }
    if (chatTarget?.kind !== (reels ? 'reel' : 'review')) void read();
    const tick = window.setInterval(() => {
      const now = Date.now();
      setVideos(current => current.filter(video => video.expiresAt > now));
      setSelected(current => current && current.expiresAt > now ? current : null);
    }, 15000);
    const onFocus = () => { if (!document.hidden) void read(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => { window.clearInterval(tick); document.removeEventListener('visibilitychange', onFocus); };
  }, [active, read, reels, chatTarget?.kind]);
  useEffect(() => {
    if (!active || chatTarget?.kind !== (reels ? 'reel' : 'review')) return;
    let cancelled = false;
    void read().then(reviews => {
      if (cancelled) return;
      const clip = reviews?.find(video => video.id === chatTarget.id && video.expiresAt > Date.now());
      if (clip) {
        const week = clip.plannedDate && weekOf(clip.plannedDate);
        setBrowsingWeek(week === currentWeek ? 'current' : week === storyDate(currentWeek, 7) ? 'next' : 'other');
        setStartFrame(chatTarget.anchor?.atMs);
        setStartReply(false);
        setSelected(clip);
      } else if (reviews) setLoadError('This review video is no longer available.');
      onTargetHandled();
    });
    return () => { cancelled = true; };
  }, [active, chatTarget, currentWeek, onTargetHandled, read, reels]);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  async function send(suffix: string, body: unknown, method: 'POST' | 'DELETE' = 'POST') {
    const response = await fetch(uploadPath() + suffix + reviewQuery(reels), {
      method, cache: 'no-store',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The upload could not reach the server.');
    return data;
  }
  async function remove() {
    if (!canUpload || !deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await send('/' + deleteTarget.id, undefined, 'DELETE');
      listRevision.current++;
      setVideos(current => current.filter(video => video.id !== deleteTarget.id));
      setSelected(current => current?.id === deleteTarget.id ? null : current);
      setDeleteTarget(null);
      setMessage('Video deleted');
    } catch (error) { setDeleteError(error instanceof Error ? error.message : 'Could not delete the video.'); }
    finally { setDeleting(false); }
  }
  async function upload() {
    if (!canUpload || uploading.current) return;
    uploading.current = true;
    setBusy(true);
    setMessage('');
    setUploadError('');
    try {
      let done = 0;
      const total = pending.current.length;
      while (pending.current.length) {
        const task = pending.current[0];
        const { title, format, plannedDate } = task;
        const index = done + 1;
        const status = (phase: string, percent?: number) => setProgress(current =>
          current?.index === index && current?.phase === phase && current?.percent === percent
            ? current : { title, phase, index, total, percent });
        status('Preparing video');
        if (!task.prepared) {
          const compatible = await isCompatibleMp4(task.file);
          if (compatible && task.file.size < playbackCopyThreshold) task.prepared = task.file;
          else {
            try {
              status('Optimizing for playback');
              const copy = await prepareVideo(task.file);
              task.prepared = compatible && task.file.size <= copy.size ? task.file : copy;
            } catch {
              if (!compatible) throw new Error(`This device could not convert “${title}”. Try a desktop browser or export an H.264 MP4.`);
              task.prepared = task.file;
            }
          }
        }
        if (!task.cover) {
          const url = URL.createObjectURL(task.prepared);
          task.cover = captureVideoCover(url).finally(() => URL.revokeObjectURL(url));
        }
        if (!task.id) {
          const session = await send('', { title, plannedDate, format, size: task.prepared.size });
          task.id = session.id;
          task.partBytes = session.partBytes;
        }
        const size = task.partBytes!;
        for (let offset = task.parts.length * size; offset < task.prepared.size; offset += size) {
          const part = Math.floor(offset / size) + 1;
          const chunk = task.prepared.slice(offset, offset + size);
          const percent = (bytes: number) => Math.min(99, Math.floor(100 * (offset + bytes) / task.prepared!.size));
          status('Uploading video', percent(0));
          task.parts.push(await sendPart(uploadPath() + `/${task.id}` + reviewQuery(reels, `part=${part}`), token, chunk,
            bytes => status('Uploading video', percent(bytes))));
        }
        status('Saving for review');
        const { review } = await send('/' + task.id, task.parts);
        const cover = await task.cover;
        if (cover) {
          // Older or unavailable cover endpoints fall back to a frame from the video.
          await fetch(uploadPath() + `/${task.id}` + reviewQuery(reels, 'variant=poster'), {
            method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': cover.type },
            body: cover, signal: AbortSignal.timeout(5000),
          }).catch(() => undefined);
        }
        listRevision.current++;
        setVideos(current => [review, ...current.filter(video => video.id !== review.id)]);
        setBrowsingWeek(plannedDate >= storyDate(currentWeek, 7) ? 'next' : 'current');
        pending.current.shift();
        done++;
      }
      setMessage(done === 1 ? 'Video ready for review' : `${done} videos ready for review`);
    } catch (error) {
      setMessage('');
      setUploadError(error instanceof Error ? error.message : 'Upload failed. Please retry.');
    } finally {
      setProgress(null);
      uploading.current = false;
      setBusy(false);
    }
  }
  const weekStart = storyDate(currentWeek, browsingWeek === 'next' ? 7 : 0);
  const endOfWeek = storyDate(weekStart, 6);
  const outsideDates = videos.some(video => !video.plannedDate || !allowedDays.includes(video.plannedDate));
  const groups = new Map<string, { plans: ScheduleItem[]; clips: Review[] }>();
  const groupFor = (key: string) => {
    let group = groups.get(key);
    if (!group) { group = { plans: [], clips: [] }; groups.set(key, group); }
    return group;
  };
  for (const plan of schedule) {
    if (browsingWeek !== 'other' && plan.date >= weekStart && plan.date <= endOfWeek) groupFor(plan.date).plans.push(plan);
  }
  for (const video of videos) {
    const key = video.plannedDate;
    if (reels || (browsingWeek === 'other' ? !key || !allowedDays.includes(key) : key && key >= weekStart && key <= endOfWeek)) {
      groupFor(reels ? '' : key || '').clips.push(video);
    }
  }
  const formatWeek = (date: string) => {
    const week = weekOf(date);
    return `${weekTitle(week, currentWeek)} · ${shortDate(week)}–${shortDate(storyDate(week, 6))}`;
  };
  return <section className={reels ? 'ereza-review reel-review' : 'ereza-review'}>
    <header className="ereza-review-header">
      <div><h1>{reels ? 'Reel Videos' : 'Ereza Stories/ Reels'}</h1><p>{reels ? 'Private review · Arber and Baton' : 'Videos are available for review for seven days after upload.'}</p></div>
      <div className="ereza-review-actions">
        <Button variant="outline" size="icon" aria-label="Refresh review videos" onClick={() => void read()}><RefreshCw /></Button>
        {onOpenChat && <Button variant="outline" onClick={onOpenChat}><MessageCircle />Private chat</Button>}
        {canUpload && <><input ref={input} type="file" accept="video/*,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.mpeg,.mpg,.3gp,.3g2,.ogv" multiple hidden onChange={event => {
          const files = Array.from(event.target.files || []);
          event.target.value = '';
          if (!files.length || uploading.current) return;
          setDrafts(files.map(file => ({ file, title: (file.name.replace(/\.[^.]+$/, '') || 'Review video').slice(0, 180), plannedDate: today, format: 'Reel' })));
        }} /><Button disabled={busy} onClick={() => input.current?.click()}><Upload />{reels ? 'Upload reels' : 'Upload videos'}</Button></>}
      </div>
    </header>
    {progress && <div className="ereza-review-upload">
      <div className="ereza-review-upload-icon"><Upload size={18} /></div>
      <div className="ereza-review-upload-details">
        <div><strong role="status">{progress.phase}{progress.total > 1 && ` · ${progress.index} of ${progress.total}`}</strong>{progress.percent !== undefined && <span aria-hidden="true">{progress.percent}%</span>}</div>
        <small>{progress.title}</small>
        <UploadProgress label={progress.phase} percent={progress.percent} />
      </div>
    </div>}
    {message && <p className="ereza-review-status" role="status"><Check size={16} />{message}</p>}
    {loadError && <p className="ereza-review-error" role="alert">{loadError}</p>}
    {uploadError && <div className="ereza-review-error" role="alert"><p>{uploadError}</p><Button disabled={busy} variant="outline" onClick={() => void upload()}>Retry upload</Button></div>}
    {!reels && <div className="ereza-review-week">
      <div role="group" aria-label="Review schedule week">
        <button type="button" aria-pressed={browsingWeek === 'current'} onClick={() => setBrowsingWeek('current')}>This week</button>
        <button type="button" aria-pressed={browsingWeek === 'next'} onClick={() => setBrowsingWeek('next')}>Next week</button>
        {(outsideDates || browsingWeek === 'other') && <button type="button" aria-pressed={browsingWeek === 'other'} onClick={() => setBrowsingWeek('other')}>Other videos</button>}
      </div>
      {browsingWeek !== 'other' && <p><CalendarDays size={16} />{shortDate(weekStart)}–{shortDate(endOfWeek)} · {endOfWeek.slice(0, 4)} · Prishtina time</p>}
    </div>}
    {loading ? <p className="ereza-review-empty" role="status">{reels ? 'Loading reels…' : 'Loading review schedule…'}</p> : !groups.size && !loadError && <div className="ereza-review-empty"><Video /><h2>{reels ? 'No reels to review yet' : browsingWeek === 'other' ? 'No other videos to review' : `Nothing planned ${browsingWeek === 'next' ? 'next' : 'this'} week`}</h2></div>}
    {Array.from(groups).sort(([a], [b]) => a.localeCompare(b)).map(([key, { plans, clips }]) => <section className="ereza-review-day" key={key}>
      {!reels && <h2>{key ? postingLabel(key) : 'No posting day set'}{key === today && <span className="ereza-review-today">Today</span>}</h2>}
      {plans.length > 0 && <ul className="ereza-review-plans" aria-label={'Calendar Plan for ' + postingLabel(key)}>{plans.map(plan => <li key={plan.id}>
        <span>{plan.time || 'Time TBD'}</span>
        <div><strong>{plan.title}</strong><small>{plan.venue} · {plan.format}</small></div>
        <small>{plan.status}</small>
      </li>)}</ul>}
      {clips.length > 0 && <div className="ereza-review-row">{clips.map(video => <article className="ereza-review-tile" key={video.id}>
        <button type="button" className="ereza-review-card" onClick={() => { if (video.expiresAt > Date.now()) { setStartFrame(undefined); setStartReply(false); setSelected(video); } }}>
          <ReviewCover id={video.id} reels={reels} /><strong>{video.title}</strong>
          <span><CalendarDays />{video.plannedDate ? `${video.format || 'Video'} · Planned ${postingLabel(video.plannedDate)}` : `Uploaded ${date.format(video.uploadedAt)}`}</span>
          {!reels && <span><Clock3 />Expires {date.format(video.expiresAt)}</span>}
        </button>
        {reels ? <Button className="reel-review-comment" size="sm" variant="outline" onClick={() => { setStartFrame(undefined); setStartReply(true); setSelected(video); }}><MessageCircle />{canUpload ? 'Send for review' : 'Comment'}</Button> :
          <PreviewReplyButton label={'Reply to ' + video.title} onClick={() => { if (video.expiresAt > Date.now()) { setStartFrame(undefined); setStartReply(true); setSelected(video); } }} />}
        {canUpload && <button type="button" className="ereza-review-delete" aria-label={'Delete ' + video.title} title="Delete video" onClick={() => { setDeleteError(''); setDeleteTarget(video); }}><Trash2 size={16} /></button>}
      </article>)}</div>}
    </section>)}
    <Dialog open={drafts.length > 0} onOpenChange={open => { if (!open) setDrafts([]); }}>
      <DialogContent className="ereza-review-submit">
        <DialogHeader><DialogTitle>Prepare for review</DialogTitle><DialogDescription>{reels ? 'Give each reel a title before adding it to the private review space.' : 'Give each video a title and tell Baton and the admin when it’s planned to go out.'}</DialogDescription></DialogHeader>
        <form onSubmit={event => {
          event.preventDefault();
          if (!validDrafts || busy) return;
          pending.current = drafts.map(item => ({ ...item, title: item.title.trim(), parts: [] }));
          setDrafts([]);
          void upload();
        }}>
          {drafts.map((draft, index) => {
            const change = (updates: Partial<Submission>) => setDrafts(current => current.map((item, position) => position === index ? { ...item, ...updates } : item));
            return <fieldset key={index} className="ereza-review-fields">
              <legend>{draft.file.name}</legend>
              <label>Video title<Input required maxLength={180} value={draft.title} onChange={event => change({ title: event.target.value })} /></label>
              {!reels && <><label>Format<select value={draft.format} onChange={event => change({ format: event.target.value as ReviewFormat })}><option>Reel</option><option>Story</option></select></label>
              <label>Planned posting day<select required value={draft.plannedDate} onChange={event => change({ plannedDate: event.target.value })}>
                {!allowedDays.includes(draft.plannedDate) && <option disabled value={draft.plannedDate}>Choose a new day</option>}
                {[0, 7].map(offset => <optgroup key={offset} label={offset === 0 ? 'This week' : 'Next week'}>
                  {STORY_DAYS.map((_, index) => <option key={index} value={allowedDays[offset + index]}>{storyDayLabel(currentWeek, offset + index)}{allowedDays[offset + index] === today ? ' · Today' : ''}</option>)}
                </optgroup>)}
              </select></label></>}
            </fieldset>;
          })}
          <div className="ereza-review-submit-actions"><Button type="button" variant="outline" onClick={() => setDrafts([])}>Cancel</Button><Button type="submit" disabled={!validDrafts || busy}><Upload />Upload for review</Button></div>
        </form>
      </DialogContent>
    </Dialog>
    <AlertDialog open={Boolean(deleteTarget)} onOpenChange={open => { if (!open && !deleting) setDeleteTarget(null); }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete video?</AlertDialogTitle><AlertDialogDescription>{deleteTarget?.title} will be removed from {reels ? 'Reel Videos' : 'Ereza Stories/ Reels'}.</AlertDialogDescription></AlertDialogHeader>
        {deleteError && <p role="alert" className="ereza-review-error">{deleteError}</p>}
        <AlertDialogFooter><AlertDialogCancel disabled={deleting}>Keep video</AlertDialogCancel><Button variant="destructive" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Deleting…' : 'Delete video'}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}>
      {selected && <DialogContent className="ereza-review-dialog"><DialogHeader><DialogTitle>{selected.title}</DialogTitle><DialogDescription>{reels ? 'Private reel review' : `${selected.plannedDate ? `${selected.format || 'Video'} · ${postingLabel(selected.plannedDate)} · ${formatWeek(selected.plannedDate)} · ` : ''}Expires ${date.format(selected.expiresAt)}`}</DialogDescription></DialogHeader>
        <ReviewPlayer key={selected.id} id={selected.id} title={selected.title} token={token} role={role} reels={reels} startFrame={startFrame} startReply={startReply} />
        {(role === 'admin' || canUpload) && <a className="media-download-link" href={reviewSource(selected.id, reels, 'download=1')} download={`${selected.title}.mp4`}><Download aria-hidden="true" />Download video</a>}
      </DialogContent>}
    </Dialog>
  </section>;
}

async function isCompatibleMp4(file: File) {
  if (!/\.m(p4|4v)$/i.test(file.name)) return false;
  // Require an AVC video sample entry and AAC or no audio. HEVC and other
  // phone codecs inside an MP4 container still need a portable review copy.
  const windowBytes = 1024 * 1024;
  const head = new Uint8Array(await file.slice(0, windowBytes).arrayBuffer());
  if (String.fromCharCode(...head.slice(4, 8)) !== 'ftyp') return false;
  const decoder = new TextDecoder('latin1');
  return [decoder.decode(head), decoder.decode(await file.slice(Math.max(windowBytes, file.size - windowBytes)).arrayBuffer())]
    .some(metadata => /avc[13]/.test(metadata) && !/(?:Opus|ac-3|ec-3|alac|fLaC|dts[c-hl])/.test(metadata));
}
