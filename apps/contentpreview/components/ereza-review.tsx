import { useCallback, useEffect, useRef, useState } from 'react';
import { CirclePlay, Clock3, RefreshCw, Upload, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import './ereza-review.css';

type Review = { id: string; title: string; uploader: string; uploadedAt: number; expiresAt: number };
type UploadTask = { file: File; prepared?: File; id?: string; partBytes?: number; parts: { partNumber: number; etag: string }[] };
const path = '/contentpreview/api/ereza-review';
const production = ['ysabelsociety.com', 'www.ysabelsociety.com'];
const uploadPath = () => production.includes(location.hostname) ? 'https://ysabel-society-media-preview.arberhalili1.chatgpt.site/api/ereza-review' : path;
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayTitle = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

export default function ErezaReview({ token, canUpload, active, prepareVideo }: { token: string; canUpload: boolean; active: boolean; prepareVideo: (file: File) => Promise<File> }) {
  const [videos, setVideos] = useState<Review[]>([]);
  const [selected, setSelected] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [loadError, setLoadError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<UploadTask[]>([]);
  const uploading = useRef(false);
  const read = useCallback(async () => {
    try {
      const response = await fetch(path, { cache: 'no-store', headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw Error();
      setVideos((await response.json()).reviews);
      setLoadError('');
    } catch { setLoadError('Could not load review videos. Please retry.'); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => {
    if (!active) { setSelected(null); return; }
    void read();
    const tick = window.setInterval(() => {
      const now = Date.now();
      setVideos(current => current.filter(video => video.expiresAt > now));
      setSelected(current => current && current.expiresAt > now ? current : null);
    }, 15000);
    const onFocus = () => { if (!document.hidden) void read(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => { window.clearInterval(tick); document.removeEventListener('visibilitychange', onFocus); };
  }, [active, read]);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  async function send(suffix: string, method: 'POST' | 'PUT', body: unknown) {
    const binary = body instanceof Blob;
    const response = await fetch(uploadPath() + suffix, {
      method, cache: 'no-store',
      headers: { authorization: `Bearer ${token}`, 'content-type': binary ? 'application/octet-stream' : 'application/json' },
      body: binary ? body : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The upload could not reach the server.');
    return data;
  }
  async function upload() {
    if (!canUpload || uploading.current) return;
    uploading.current = true;
    setBusy(true);
    setUploadError('');
    try {
      let done = 0;
      while (pending.current.length) {
        const task = pending.current[0];
        const title = task.file.name.replace(/\.[^.]+$/, '') || 'Review video';
        if (!task.prepared) {
          setMessage(`Preparing ${title}…`);
          if (await isCompatibleMp4(task.file)) task.prepared = task.file;
          else {
            try { task.prepared = await prepareVideo(task.file); }
            catch { throw new Error(`This device could not convert “${title}”. Try a desktop browser or export an H.264 MP4.`); }
          }
        }
        if (!task.id) {
          const session = await send('', 'POST', { title, size: task.prepared.size });
          task.id = session.id;
          task.partBytes = session.partBytes;
        }
        const size = task.partBytes!;
        for (let offset = task.parts.length * size; offset < task.prepared.size; offset += size) {
          const part = Math.floor(offset / size) + 1;
          const chunk = task.prepared.slice(offset, offset + size);
          setMessage(`Uploading ${title} · ${Math.floor(100 * offset / task.prepared.size)}%`);
          task.parts.push(await send(`/${task.id}?part=${part}`, 'PUT', chunk));
        }
        setMessage(`Finishing ${title}…`);
        const { review } = await send('/' + task.id, 'POST', task.parts);
        setVideos(current => [review, ...current.filter(video => video.id !== review.id)]);
        pending.current.shift();
        done++;
      }
      setMessage(done === 1 ? 'Video ready for review' : `${done} videos ready for review`);
    } catch (error) {
      setMessage('');
      setUploadError(error instanceof Error ? error.message : 'Upload failed. Please retry.');
    } finally {
      uploading.current = false;
      setBusy(false);
    }
  }
  const groups = new Map<string, Review[]>();
  for (const video of videos) {
    const key = day.format(video.uploadedAt);
    const items = groups.get(key);
    if (items) items.push(video);
    else groups.set(key, [video]);
  }
  return <section className="ereza-review">
    <header className="ereza-review-header">
      <div><h1>Ereza Stories/ Reels</h1><p>Videos are available for review for seven days after upload.</p></div>
      <div className="ereza-review-actions">
        <Button variant="outline" size="icon" aria-label="Refresh review videos" onClick={() => void read()}><RefreshCw /></Button>
        {canUpload && <><input ref={input} type="file" accept="video/*,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.mpeg,.mpg,.3gp,.3g2,.ogv" multiple hidden onChange={event => {
          const files = Array.from(event.target.files || []);
          event.target.value = '';
          if (!files.length || uploading.current) return;
          pending.current = files.map(file => ({ file, parts: [] }));
          void upload();
        }} /><Button disabled={busy} onClick={() => input.current?.click()}><Upload />Upload videos</Button></>}
      </div>
    </header>
    {message && <p className="ereza-review-status" role="status">{message}</p>}
    {loadError && <p className="ereza-review-error" role="alert">{loadError}</p>}
    {uploadError && <div className="ereza-review-error" role="alert"><p>{uploadError}</p><Button disabled={busy} variant="outline" onClick={() => void upload()}>Retry upload</Button></div>}
    {loading ? <p className="ereza-review-empty" role="status">Loading review videos…</p> : !videos.length && !loadError && <div className="ereza-review-empty"><Video /><h2>No videos to review yet</h2><p>{canUpload ? 'Upload a story or reel to share it with the review team.' : 'New uploads from Ereza will appear here.'}</p></div>}
    {Array.from(groups, ([key, items]) => <section className="ereza-review-day" key={key}>
      <h2>{dayTitle.format(items[0].uploadedAt)}</h2>
      <div className="ereza-review-row">{items.map(video => <button type="button" className="ereza-review-card" key={video.id} onClick={() => { if (video.expiresAt > Date.now()) setSelected(video); }}>
        <span className="ereza-review-poster"><CirclePlay /></span><strong>{video.title}</strong>
        <span><Clock3 /> Expires {date.format(video.expiresAt)}</span>
      </button>)}</div>
    </section>)}
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}>
      {selected && <DialogContent className="ereza-review-dialog"><DialogHeader><DialogTitle>{selected.title}</DialogTitle><DialogDescription>Expires {date.format(selected.expiresAt)}</DialogDescription></DialogHeader>
        <video key={selected.id} src={path + '/' + selected.id} controls autoPlay playsInline preload="metadata" onError={() => setLoadError('That video could not be played. It may have expired.')} />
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
