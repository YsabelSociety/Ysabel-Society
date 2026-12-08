import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CirclePlay, GripVertical, Images, Pause, Play, Plus, Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ProgressiveImage } from '@/components/media-preview';
import MediaFileDrop from '@/components/media-file-drop';
import { moveStory, shortDate, STORY_DAYS, storyDate, weekOf, weekTitle, type StoryItem } from '@/lib/stories';
import './instagram-stories.css';

type Media = { id: string; name: string; url: string; mimeType: string; archived?: boolean; publicPath?: string };
type Snapshot = { items: StoryItem[]; assets: Media[] };
type Week = { weekStart: string; items: StoryItem[]; published: Snapshot | null; publishedAt: number | null };
type WeekSummary = { weekStart: string; count: number; publishedAt: number | null };
const blankWeek = (weekStart: string): Week => ({ weekStart, items: [], published: null, publishedAt: null });
const video = (asset: Media) => asset.mimeType?.startsWith('video/');
function source(asset: Media, token: string, variant?: string) {
  if (asset.publicPath) return '/contentpreview-app' + asset.publicPath;
  if (asset.url?.startsWith('blob:')) return asset.url;
  return '/contentpreview/api/media/' + encodeURIComponent(asset.id) + '?access_token=' + encodeURIComponent(token) + (variant ? '&variant=' + variant : '');
}
function StoryMedia({ asset, token, fit = 'cover', full = false, onReady, onEnded }: { asset: Media; token: string; fit?: 'cover' | 'contain'; full?: boolean; onReady?: () => void; onEnded?: () => void }) {
  if (video(asset)) return full
    ? <video key={asset.id} style={{ objectFit: fit }} src={source(asset, token)} poster={source(asset, token, 'thumbnail')} controls autoPlay playsInline preload="metadata" onEnded={onEnded} onLoadedData={onReady} />
    : <><img src={source(asset, token, 'thumbnail')} alt={asset.name} loading="lazy" decoding="async" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} /><span className="story-video-mark"><Play size={18} />Video</span></>;
  if (full) return <img src={source(asset, token, 'display')} alt={asset.name} style={{ objectFit: fit }} onLoad={onReady} onError={event => { const img = event.currentTarget; if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = source(asset, token); } }} />;
  return <ProgressiveImage thumbnail={source(asset, token, 'thumbnail')} alt={asset.name} style={{ objectFit: fit }} recover={async () => ({ thumbnail: source(asset, token, 'display'), display: source(asset, token, 'display') })} />;
}

export function StoryPlayer({ items, assets, token, start, onClose }: { items: StoryItem[]; assets: Media[]; token: string; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start), [paused, setPaused] = useState(false), [ready, setReady] = useState(false);
  const swipe = useRef<number | null>(null);
  const item = items[index]; const asset = assets.find(media => media.id === item?.mediaId);
  const next = () => { if (index < items.length - 1) setIndex(index + 1); else onClose(); };
  useEffect(() => { setReady(false); }, [index]);
  useEffect(() => {
    if (!ready || paused || !asset || video(asset)) return;
    let timer: number | undefined;
    const schedule = () => { window.clearTimeout(timer); if (!document.hidden) timer = window.setTimeout(next, (item.duration || 5) * 1000); };
    schedule(); document.addEventListener('visibilitychange', schedule);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', schedule); };
  }, [ready, paused, index, item?.duration, asset?.id]);
  if (!item) return null;
  return <Dialog open onOpenChange={open => !open && onClose()}><DialogContent className="story-player-dialog" showCloseButton={false} onKeyDown={event => { if (event.key === 'ArrowRight') next(); if (event.key === 'ArrowLeft') setIndex(Math.max(0, index - 1)); }}>
    <DialogHeader className="sr-only"><DialogTitle>Ysabel Instagram story</DialogTitle><DialogDescription>Use the next and previous buttons, arrow keys, or swipe to see the stories.</DialogDescription></DialogHeader>
    <div className="story-player" onPointerDown={event => { if (!(event.target as HTMLElement).closest('button,video')) swipe.current = event.clientX; }} onPointerUp={event => { if (swipe.current !== null) { const distance = event.clientX - swipe.current; if (distance < -45) next(); if (distance > 45) setIndex(Math.max(0, index - 1)); } swipe.current = null; }} onPointerCancel={() => { swipe.current = null; }}>
      <div className="story-progress" aria-label={`Story ${index + 1} of ${items.length}`}>{items.map((story, i) => <span key={story.id} className={i <= index ? 'seen' : ''} />)}</div>
      <header><img src="/contentpreview-app/ysabel-instagram-profile.jpg" alt="Ysabel Society" /><strong>ysabelsociety</strong><span>{index + 1} / {items.length}</span>{asset && !video(asset) && <button aria-label={paused ? 'Play stories' : 'Pause stories'} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>}<button aria-label="Close story preview" onClick={onClose}><X /></button></header>
      {asset ? <StoryMedia key={item.id} asset={asset} token={token} fit={item.fit} full onReady={() => setReady(true)} onEnded={next} /> : <p className="story-unavailable">This media is no longer available.</p>}
      {item.caption && <p className="story-caption-overlay">{item.caption}</p>}
      <div className="story-player-controls"><button aria-label="Previous story" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft /></button><span>Swipe to explore</span><button aria-label="Next story" onClick={next}><ChevronRight /></button></div>
    </div>
  </DialogContent></Dialog>;
}

export default function InstagramStories({ assets, token, canEdit, onUpload, onFiles }: { assets: Media[]; token: string; canEdit: boolean; onUpload: () => void; onFiles: (files: File[]) => void }) {
  const currentWeek = weekOf();
  const [week, setWeek] = useState<Week>(() => blankWeek(currentWeek)), [weeks, setWeeks] = useState<WeekSummary[]>([]);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [editing, setEditing] = useState(false);
  const [error, setError] = useState(''), [saveState, setSaveState] = useState('Saved'), [selected, setSelected] = useState<string | null>(null);
  const [picker, setPicker] = useState(false), [choices, setChoices] = useState<string[]>([]), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [preview, setPreview] = useState<number | null>(null), [day, setDay] = useState<number | null>(null);
  const latest = useRef(week); latest.current = week;
  const timer = useRef<number | undefined>(undefined), queue = useRef<Promise<unknown>>(Promise.resolve()), dirty = useRef(false), loadingId = useRef(0), revision = useRef(0);
  const drag = useRef<number | null>(null);
  const request = async (path: string, payload?: unknown) => {
    const response = await fetch('/contentpreview/api/stories' + path, { method: payload ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', headers: { authorization: `Bearer ${token}`, ...(payload ? { 'content-type': 'application/json' } : {}) }, ...(payload ? { body: JSON.stringify(payload) } : {}) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to connect. Please retry.'); return data;
  };
  const save = () => {
    window.clearTimeout(timer.current);
    if (!dirty.current || !canEdit) return queue.current;
    const snapshot = latest.current, version = revision.current;
    const task = queue.current.catch(() => undefined).then(() => request('', { action: 'save', weekStart: snapshot.weekStart, items: snapshot.items }));
    queue.current = task;
    void task.then(() => { if (revision.current === version) { dirty.current = false; setSaveState('Saved'); setError(''); } }).catch(reason => { setSaveState('Not saved'); setError(reason.message); });
    return task;
  };
  const loadWeek = async (value: string, choosePublished = false) => {
    const id = ++loadingId.current; setLoading(true); setError('');
    try {
      await save();
      let data = await request('?week=' + value); if (id !== loadingId.current) return;
      if (choosePublished && !canEdit && !data.week.published && data.weeks.length) {
        const publishedWeeks = (data.weeks as WeekSummary[]).filter(item => item.publishedAt).map(item => item.weekStart).sort();
        const nearest = publishedWeeks.find(item => item >= value) || publishedWeeks.at(-1);
        if (nearest) data = await request('?week=' + nearest);
        if (id !== loadingId.current) return;
      }
      latest.current = data.week; setWeek(data.week); setWeeks(data.weeks); setSelected(null); setDay(null); setPreview(null); dirty.current = false; setSaveState('Saved'); setEditing(canEdit && !data.week.published);
    } catch (reason) { setError((reason as Error).message); }
    finally { if (id === loadingId.current) setLoading(false); }
  };
  useEffect(() => { void loadWeek(currentWeek, true); return () => { loadingId.current++; window.clearTimeout(timer.current); }; }, [token]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty.current) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const update = (items: StoryItem[]) => {
    if (!canEdit || busy || loading) return;
    const next = { ...latest.current, items }; latest.current = next; setWeek(next); dirty.current = true; revision.current++; setSaveState('Saving…');
    window.clearTimeout(timer.current); timer.current = window.setTimeout(() => { void save().catch(() => undefined); }, 500);
  };
  const publish = async () => {
    setBusy(true); setError('');
    try {
      await save(); const data = await request('', { action: 'publish', weekStart: week.weekStart, items: latest.current.items });
      const next = { ...latest.current, published: data.published, publishedAt: data.publishedAt }; latest.current = next; setWeek(next); setEditing(false); setSelected(null);
      setWeeks(current => [{ weekStart: week.weekStart, count: next.items.length, publishedAt: data.publishedAt }, ...current.filter(item => item.weekStart !== week.weekStart)]);
    } catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  };
  const activeItems = editing && canEdit ? week.items : week.published?.items || [];
  const activeAssets = editing && canEdit ? assets : week.published?.assets || [];
  const visible = activeItems.filter(item => day === null || item.day === day);
  const selectedItem = week.items.find(item => item.id === selected);
  const library = useMemo(() => assets.filter(asset => !asset.archived && !asset.id.startsWith('local-') && asset.name.toLowerCase().includes(query.toLowerCase())), [assets, query]);
  const pages = Math.max(1, Math.ceil(library.length / 24)), visiblePage = Math.min(page, pages - 1);
  const selectWeek = (value: string) => { if (!busy && !loading) void loadWeek(value); };
  const patch = (change: Partial<StoryItem>) => update(week.items.map(item => item.id === selected ? { ...item, ...change } : item));
  const add = () => {
    const additions: StoryItem[] = choices.slice(0, 100 - week.items.length).map(mediaId => ({ id: crypto.randomUUID(), mediaId, title: '', caption: '', day: day ?? 0, time: '', fit: 'cover', duration: 5 }));
    update([...week.items, ...additions]); setPicker(false); setChoices([]); setSelected(additions[0]?.id || null);
  };
  return <MediaFileDrop className={'stories-workspace' + (!canEdit ? ' stories--viewer' : '')} onFiles={files => { if (canEdit) { onFiles(files); setEditing(true); setPicker(true); } }} disabled={!canEdit}>
    <header className="stories-heading"><div><span className="page-kicker">YSABEL SOCIETY · WEEKLY DIRECTION</span><h1>Instagram Stories</h1><p>{canEdit ? 'Plan the moments between the posts.' : 'A week in the world of Ysabel.'}</p></div><div className="stories-header-actions">
      {!!activeItems.length && <Button variant="outline" aria-label="Play stories" onClick={() => setPreview(0)}><CirclePlay /><span>Play stories</span></Button>}
      {canEdit && <><span className="stories-save" role="status">{busy ? 'Publishing…' : editing ? saveState : 'Published'}</span><div className="sequence-view-toggle"><button aria-pressed={!editing} disabled={busy} onClick={() => { setEditing(false); setSelected(null); }}>Published</button><button aria-pressed={editing} disabled={busy} onClick={() => setEditing(true)}>Edit</button></div>{editing && <Button disabled={busy || loading} onClick={() => void publish()}><Upload />Publish week</Button>}</>}
    </div></header>
    <div className="stories-weekbar"><div className="stories-week-switch"><button aria-label="Previous story week" disabled={busy || loading} onClick={() => selectWeek(storyDate(week.weekStart, -7))}><ChevronLeft /></button><div><h2>{weekTitle(week.weekStart)}</h2><span>{shortDate(week.weekStart)} – {shortDate(storyDate(week.weekStart, 6))} · {week.weekStart.slice(0, 4)}</span></div><button aria-label="Next story week" disabled={busy || loading} onClick={() => selectWeek(storyDate(week.weekStart, 7))}><ChevronRight /></button></div>
      <div className="stories-week-shortcuts"><button disabled={busy || loading} aria-pressed={week.weekStart === currentWeek} onClick={() => selectWeek(currentWeek)}>This week</button><button disabled={busy || loading} aria-pressed={week.weekStart === storyDate(currentWeek, 7)} onClick={() => selectWeek(storyDate(currentWeek, 7))}>Next week</button><label>Choose date<input aria-label="Choose story week by date" type="date" value={week.weekStart} disabled={busy || loading} onChange={event => { if (event.target.value) selectWeek(weekOf(new Date(event.target.value + 'T12:00:00'))); }} /></label>{weeks.length > 0 && <select aria-label="Saved story weeks" value={weeks.some(item => item.weekStart === week.weekStart) ? week.weekStart : ''} disabled={busy || loading} onChange={event => event.target.value && selectWeek(event.target.value)}><option value="">Saved weeks</option>{weeks.map(item => <option key={item.weekStart} value={item.weekStart}>{shortDate(item.weekStart)} {item.weekStart.slice(0, 4)} · {item.count} stories{item.publishedAt ? ' · Published' : ' · Draft'}</option>)}</select>}</div>
    </div>
    <nav className="stories-days" aria-label="Filter stories by day"><button aria-pressed={day === null} onClick={() => setDay(null)}>All stories <span>{activeItems.length}</span></button>{STORY_DAYS.map((name, index) => <button key={name} aria-pressed={day === index} onClick={() => setDay(index)}><span>{name.slice(0, 3)}</span><strong>{shortDate(storyDate(week.weekStart, index))}</strong><small>{activeItems.filter(item => item.day === index).length} stories</small></button>)}</nav>
    {error && <div className="stories-error" role="alert"><span>{error}</span><Button variant="outline" onClick={() => { if (dirty.current) void save().catch(() => undefined); else void loadWeek(week.weekStart); }}>Retry</Button></div>}
    {editing && canEdit && <div className="stories-edit-toolbar"><span>Drag to reorder · Select a story to set its day and time</span><div><Button variant="outline" disabled={busy || loading || week.items.length >= 100} onClick={() => { setChoices([]); setPicker(true); }}><Images />Add from library</Button><Button variant="outline" disabled={busy || loading} onClick={() => { setPicker(true); onUpload(); }}><Upload />Upload stories</Button></div></div>}
    {loading ? <div className="stories-empty" role="status">Opening your story week…</div> : <div className="stories-layout"><div className="story-feed">{visible.map(item => {
      const asset = activeAssets.find(media => media.id === item.mediaId), index = activeItems.indexOf(item);
      return <article key={item.id} className={'story-card' + (selected === item.id ? ' is-selected' : '')} draggable={editing && canEdit && !busy} onDragStart={event => { drag.current = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('application/x-ysabel-story', item.id); }} onDragOver={event => { if (editing && drag.current !== null) event.preventDefault(); }} onDrop={event => { if (editing && drag.current !== null) { event.preventDefault(); update(moveStory(week.items, drag.current, index)); drag.current = null; } }} onDragEnd={() => { drag.current = null; }}>
        <button className="story-card-image" aria-label={(editing ? 'Edit story: ' : 'Preview story: ') + (item.title || STORY_DAYS[item.day] + ' ' + (index + 1))} onClick={() => editing ? setSelected(item.id) : setPreview(index)}>{asset ? <StoryMedia asset={asset} token={token} fit={item.fit} /> : <span>Media unavailable</span>}<span className="story-card-count">{String(index + 1).padStart(2, '0')}</span></button>
        <div className="story-card-meta"><strong>{item.title || 'Ysabel moment'}</strong><span>{STORY_DAYS[item.day]}{item.time ? ' · ' + item.time : ''}</span></div>
        {editing && <div className="story-card-tools"><button aria-label="Move story earlier" disabled={index === 0 || busy} onClick={() => update(moveStory(week.items, index, index - 1))}><ChevronLeft /></button><GripVertical aria-hidden="true" /><button aria-label="Preview this story" onClick={() => setPreview(index)}><Play /></button><button aria-label="Move story later" disabled={index === week.items.length - 1 || busy} onClick={() => update(moveStory(week.items, index, index + 1))}><ChevronRight /></button></div>}
      </article>;
    })}{!visible.length && <div className="stories-empty"><CirclePlay /><h3>{editing ? 'Begin the week’s story.' : 'No stories published yet.'}</h3><p>{editing ? 'Add photography and video, then give each moment its place.' : 'Published stories will appear here when the direction is ready.'}</p>{editing && <Button onClick={() => setPicker(true)}><Plus />Add stories</Button>}</div>}</div>
    {editing && selectedItem && <aside className="story-editor"><header><h3>Story details</h3><button aria-label="Close story details" onClick={() => setSelected(null)}><X /></button></header><label>Title<Input value={selectedItem.title} disabled={busy} placeholder="An evening at Ysabel" onChange={event => patch({ title: event.target.value })} /></label><label>Day<select value={selectedItem.day} disabled={busy} onChange={event => patch({ day: Number(event.target.value) })}>{STORY_DAYS.map((name, index) => <option key={name} value={index}>{name} · {shortDate(storyDate(week.weekStart, index))}</option>)}</select></label><label>Planned time<Input type="time" value={selectedItem.time} disabled={busy} onChange={event => patch({ time: event.target.value })} /></label><label>Preview text<textarea value={selectedItem.caption} disabled={busy} placeholder="Optional text over the story" onChange={event => patch({ caption: event.target.value })} /></label><label>Image framing<select value={selectedItem.fit} disabled={busy} onChange={event => patch({ fit: event.target.value as 'cover' | 'contain' })}><option value="cover">Fill story · 9:16</option><option value="contain">Show full image</option></select></label><label>Photo timing<select value={selectedItem.duration} disabled={busy} onChange={event => patch({ duration: Number(event.target.value) })}>{[5, 10, 15].map(seconds => <option key={seconds} value={seconds}>{seconds} seconds</option>)}</select></label><Button variant="outline" disabled={busy} onClick={() => { update(week.items.filter(item => item.id !== selected)); setSelected(null); }}><Trash2 />Remove from week</Button><small>The original stays in your media library.</small></aside>}</div>}
    {preview !== null && <StoryPlayer key={week.weekStart + ':' + preview} items={activeItems} assets={activeAssets} token={token} start={preview} onClose={() => setPreview(null)} />}
    {picker && canEdit && <Dialog open onOpenChange={setPicker}><DialogContent className="carousel-library-dialog stories-picker"><DialogHeader><DialogTitle>Add stories</DialogTitle><DialogDescription>Select photos and videos. Each becomes one story in this week.</DialogDescription></DialogHeader><div className="cover-picker-tools"><Input aria-label="Find story media" placeholder="Find media…" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /><Button variant="outline" onClick={onUpload}><Upload />Upload files</Button></div><p className="stories-picker-hint">Uploaded files appear here when ready. You can also drop files into this workspace.</p><div className="carousel-library-grid">{library.slice(visiblePage * 24, visiblePage * 24 + 24).map(asset => <button key={asset.id} className={choices.includes(asset.id) ? 'selected' : ''} aria-pressed={choices.includes(asset.id)} onClick={() => setChoices(current => current.includes(asset.id) ? current.filter(id => id !== asset.id) : [...current, asset.id])}><span className="carousel-library-thumb"><StoryMedia asset={asset} token={token} />{choices.includes(asset.id) && <i><Check /></i>}</span><strong>{asset.name}</strong></button>)}</div><div className="cover-picker-pages"><button aria-label="Previous story media" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)}><ChevronLeft /></button><span>{visiblePage + 1} / {pages}</span><button aria-label="Next story media" disabled={visiblePage === pages - 1} onClick={() => setPage(visiblePage + 1)}><ChevronRight /></button><Button disabled={!choices.length || busy || week.items.length >= 100} onClick={add}>Add {Math.min(choices.length, 100 - week.items.length) || ''} stories</Button></div></DialogContent></Dialog>}
  </MediaFileDrop>;
}
