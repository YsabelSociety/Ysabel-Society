import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, CirclePlay, GripVertical, Images, Pause, Play, Plus, Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MediaThumbnail, useMediaVisibility } from '@/components/media-preview';
import MediaFileDrop from '@/components/media-file-drop';
import { useCalendarToday } from '@/lib/calendar-today';
import { groupStoriesByDay, moveStory, shortDate, STORY_DAYS, storyDate, storyDayLabel, weekOf, weekTitle, type StoryItem } from '@/lib/stories';
import { storyWeekLoader, type StoryMediaAsset as Media, type StoryWeek as Week, type StoryWeekSummary as WeekSummary } from '@/lib/story-week-loader';
import { chatFrame, seekChatFrame, type ChatRole, type ContentRef } from '@/lib/team-chat';
import PreviewReply, { PreviewReplyButton } from '@/components/preview-reply';
import { videoPlaybackSource } from '@/lib/video-preview';
import './instagram-stories.css';
import './story-day-layout.css';

const blankWeek = (weekStart: string): Week => ({ weekStart, items: [], published: null, publishedAt: null });
const video = (asset: Media) => asset.mimeType?.startsWith('video/');
function source(asset: Media, variant?: string) {
  if (asset.publicPath) return '/contentpreview-app' + asset.publicPath;
  if (asset.url?.startsWith('blob:')) return asset.url;
  return '/contentpreview/api/media/' + encodeURIComponent(asset.id) + (variant ? '?variant=' + variant : '');
}
function StoryMedia({ asset, fit = 'cover', full = false, onReady, onEnded, atMs }: { asset: Media; fit?: 'cover' | 'contain'; full?: boolean; onReady?: () => void; onEnded?: () => void; atMs?: number }) {
  if (video(asset)) return full
    ? <video key={asset.id} style={{ objectFit: fit }} src={videoPlaybackSource(source(asset))} poster={atMs === undefined ? source(asset, 'thumbnail') : undefined} controls autoPlay={atMs === undefined} playsInline preload="auto" onEnded={onEnded} onLoadedData={onReady} onLoadedMetadata={event => seekChatFrame(event.currentTarget, atMs)} />
    : <><img src={source(asset, 'thumbnail')} alt={asset.name} loading="lazy" decoding="async" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} /><span className="story-video-mark"><Play size={18} />Video</span></>;
  if (full) return <img src={source(asset, 'display')} alt={asset.name} style={{ objectFit: fit }} onLoad={onReady} onError={event => { const img = event.currentTarget; if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = source(asset); } }} />;
  const thumbnail = source(asset, 'thumbnail');
  return <MediaThumbnail key={thumbnail} thumbnail={thumbnail} fallback={source(asset, 'display')} alt={asset.name} style={{ objectFit: fit }} />;
}

function StoryThumbnail({ asset, fit }: { asset: Media; fit: StoryItem['fit'] }) {
  const { ref, visible } = useMediaVisibility(true);
  return <span className="story-thumbnail" ref={ref}>{visible && <StoryMedia asset={asset} fit={fit} />}</span>;
}

function StoryAgenda({ days, weekStart, today, onPreview }: {
  days: ReturnType<typeof groupStoriesByDay>;
  weekStart: string;
  today: string;
  onPreview: (id: string) => void;
}) {
  return <div className="story-agenda-days">{days.map(group => {
    const date = storyDate(weekStart, group.day);
    const stories = group.items.map((item, index) => ({ item, title: item.title || `Story ${index + 1}` }))
      .sort((a, b) => (a.item.time || '24:00').localeCompare(b.item.time || '24:00'));
    return <section className="story-agenda-day" key={date}>
      <header>
        <h3>{group.name}{date === today && <span>Today</span>}</h3>
        <time dateTime={date}>{shortDate(date)}</time>
      </header>
      <ul>{stories.map(({ item, title }) => <li key={item.id}>
        <button type="button" onClick={() => onPreview(item.id)} aria-label={`Preview ${title}, ${group.name}${item.time ? ' at ' + item.time : ''}`}>
          {item.time ? <time dateTime={`${date}T${item.time}`}>{item.time}</time> : <span>Time TBD</span>}
          <strong>{title}</strong><CirclePlay aria-hidden="true" />
        </button>
      </li>)}</ul>
    </section>;
  })}</div>;
}

function StoryPlayer({ items, assetsById, start, date, dayName, nextDay, onClose, reply, atMs, startReply }: {
  items: StoryItem[];
  assetsById: ReadonlyMap<string, Media>;
  start: number;
  date: string;
  dayName: string;
  nextDay?: { name: string; open: () => void };
  onClose: () => void;
  reply?: { token: string; role: ChatRole; week: string };
  atMs?: number;
  startReply?: boolean;
}) {
  const [index, setIndex] = useState(start);
  const [paused, setPaused] = useState(false);
  const [readyId, setReadyId] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [target, setTarget] = useState<ContentRef | null>(() => startReply && reply && items[start]
    ? { kind: 'story', scope: reply.week, id: items[start].id } : null);
  const stage = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const item = items[index];
  const asset = item ? assetsById.get(item.mediaId) : undefined;
  const last = index === items.length - 1;
  const next = () => {
    if (finished) return;
    if (last) setFinished(true);
    else { setReadyId(null); setIndex(index + 1); }
  };
  const previous = () => {
    if (!finished && index === 0) return;
    setReadyId(null);
    if (finished) {
      setPaused(true);
      setFinished(false);
    } else setIndex(index - 1);
  };
  useEffect(() => {
    if (finished || readyId !== item?.id || paused || target || !asset || video(asset)) return;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(next, (item.duration || 5) * 1000);
    };
    schedule(); document.addEventListener('visibilitychange', schedule);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', schedule); };
  }, [readyId, paused, target, index, item?.id, item?.duration, asset?.id, finished, last]);
  if (!item) return null;
  return <Dialog open onOpenChange={open => !open && onClose()}><DialogContent className="story-player-dialog" showCloseButton={false} onKeyDown={event => {
    if (target || (event.target as HTMLElement).closest('video')) return;
    if (event.key === 'ArrowRight') next();
    if (event.key === 'ArrowLeft') previous();
  }}>
    <DialogHeader className="sr-only"><DialogTitle>Stories for {date}</DialogTitle><DialogDescription>Swipe or use the arrow buttons to move through this day’s stories.</DialogDescription></DialogHeader>
    <div
      className="story-player"
      ref={stage}
      onPointerDown={event => { if (!(event.target as HTMLElement).closest('button,video')) swipe.current = event.clientX; }}
      onPointerUp={event => {
        if (target || swipe.current === null) return;
        const distance = event.clientX - swipe.current;
        swipe.current = null;
        if (distance < -45) next();
        if (distance > 45) previous();
      }}
      onPointerCancel={() => { swipe.current = null; }}
    >
      <div className="story-progress" aria-label={`Story ${index + 1} of ${items.length}`}>{items.map((story, i) => <span key={story.id} className={i <= index ? 'seen' : ''} />)}</div>
      <header>
        <img src="/contentpreview-app/ysabel-instagram-profile.jpg" alt="Ysabel Society" />
        <div className="story-player-identity"><strong>ysabelsociety</strong><time>{date}{!finished && item.time ? ' · ' + item.time : ''}</time></div>
        <span>{index + 1} / {items.length}</span>
        {!finished && asset && !video(asset) && <button aria-label={paused ? 'Play stories' : 'Pause stories'} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>}
        {!finished && reply && <PreviewReplyButton disabled={Boolean(target)} label="Reply to this story" onClick={() => {
          const atMs = chatFrame(stage.current?.querySelector('video'));
          setTarget({ kind: 'story', scope: reply.week, id: item.id, anchor: atMs === undefined ? undefined : { atMs } });
        }} />}
        <button aria-label="Close story preview" onClick={onClose}><X /></button>
      </header>
      {finished ? (
        <div className="story-day-end">
          <p role="status">End of {dayName}</p>
          <button autoFocus className="story-day-next" onClick={nextDay?.open || onClose}>
            {nextDay ? 'View ' + nextDay.name : 'Back to stories'}<ArrowRight aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          {asset ? <StoryMedia key={item.id} asset={asset} fit={item.fit} full atMs={index === start ? atMs ?? (startReply ? 0 : undefined) : undefined} onReady={() => setReadyId(item.id)} onEnded={target ? undefined : next} /> : <p className="story-unavailable">This media is no longer available.</p>}
          {item.caption && <p className="story-caption-overlay">{item.caption}</p>}
        </>
      )}
      <div className="story-player-controls">
        <button aria-label={finished ? 'Return to last story' : 'Previous story'} disabled={Boolean(target) || (!finished && index === 0)} onClick={previous}><ChevronLeft /></button>
        <span>{finished ? 'Day complete' : last ? 'Last story of the day' : 'Swipe to explore'}</span>
        <button aria-label={last ? 'Finish day' : 'Next story'} disabled={finished || Boolean(target)} onClick={next}><ChevronRight /></button>
      </div>
    </div>
    {target && reply && <PreviewReply token={reply.token} role={reply.role} target={target} onClose={() => setTarget(null)} />}
  </DialogContent></Dialog>;
}

export default function InstagramStories({ assets, token, canEdit, mobile, onUpload, onFiles, chatTarget, onTargetHandled }: {
  assets: Media[]; token: string; canEdit: boolean; mobile: boolean; onUpload: () => void; onFiles: (files: File[]) => void;
  chatTarget: ContentRef | null; onTargetHandled: () => void;
}) {
  const today = useCalendarToday();
  const currentWeek = weekOf(today);
  const [week, setWeek] = useState<Week>(() => blankWeek(currentWeek)), [weeks, setWeeks] = useState<WeekSummary[]>([]);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [editing, setEditing] = useState(false);
  const [error, setError] = useState(''), [saveState, setSaveState] = useState('Saved'), [selected, setSelected] = useState<string | null>(null);
  const [picker, setPicker] = useState(false), [choices, setChoices] = useState<string[]>([]), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [preview, setPreview] = useState<string | null>(null), [day, setDay] = useState<number | null>(null);
  const [startFrame, setStartFrame] = useState<number>();
  const [startReply, setStartReply] = useState(false);
  const [viewerView, setViewerView] = useState<'schedule' | 'gallery'>('gallery');
  const showSchedule = !canEdit && viewerView === 'schedule';
  const latest = useRef(week); latest.current = week;
  const timer = useRef<number | undefined>(undefined), queue = useRef<Promise<unknown>>(Promise.resolve()), dirty = useRef(false), loadingId = useRef(0), revision = useRef(0);
  const drag = useRef<StoryItem | null>(null);
  const request = async (payload: unknown) => {
    const response = await fetch('/contentpreview/api/stories', { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to connect. Please retry.'); return data;
  };
  const save = () => {
    window.clearTimeout(timer.current);
    if (!dirty.current || !canEdit) return queue.current;
    const snapshot = latest.current, version = revision.current;
    const task = queue.current.catch(() => undefined).then(() => request({ action: 'save', weekStart: snapshot.weekStart, items: snapshot.items }));
    queue.current = task;
    void task.then(() => { if (revision.current === version) { dirty.current = false; setSaveState('Saved'); setError(''); } }).catch(reason => { setSaveState('Not saved'); setError(reason.message); });
    return task;
  };
  const loadWeek = async (value: string, storyId?: string, atMs?: number) => {
    const id = ++loadingId.current; setLoading(true); setError('');
    try {
      await save();
      const data = await storyWeekLoader.load(value, token); if (id !== loadingId.current) return;
      latest.current = data.week; setWeek(data.week); setWeeks(data.weeks); setSelected(null); setDay(null); setPreview(null); setStartFrame(atMs); dirty.current = false; setSaveState('Saved'); setEditing(canEdit && !data.week.published);
      if (storyId) {
        if (data.week.published?.items.some(item => item.id === storyId)) setPreview(storyId);
        else setError('This story is no longer available.');
      }
    } catch (reason) { setError((reason as Error).message); }
    finally { if (id === loadingId.current) setLoading(false); }
  };
  useEffect(() => { void loadWeek(currentWeek); return () => { loadingId.current++; window.clearTimeout(timer.current); }; }, [token]);
  useEffect(() => {
    if (chatTarget?.kind !== 'story') return;
    void loadWeek(chatTarget.scope, chatTarget.id, chatTarget.anchor?.atMs);
    onTargetHandled();
  }, [chatTarget]);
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
      await save(); const data = await request({ action: 'publish', weekStart: week.weekStart, items: latest.current.items });
      const next = { ...latest.current, published: data.published, publishedAt: data.publishedAt }; latest.current = next; setWeek(next); setEditing(false); setSelected(null);
      setWeeks(current => [{ weekStart: week.weekStart, count: next.items.length, publishedAt: data.publishedAt }, ...current.filter(item => item.weekStart !== week.weekStart)]);
    } catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  };
  const activeItems = editing && canEdit ? week.items : week.published?.items || [];
  const activeAssets = editing && canEdit ? assets : week.published?.assets;
  const assetsById = useMemo(() => new Map(activeAssets?.map(asset => [asset.id, asset])), [activeAssets]);
  const groups = groupStoriesByDay(activeItems);
  const visibleDays = groups.filter(group => group.items.length > 0 && (day === null || group.day === day));
  const isWeekAhead = day === null && week.weekStart === currentWeek;
  const agendaDays = isWeekAhead ? visibleDays.filter(group => storyDate(week.weekStart, group.day) >= today) : visibleDays;
  const earlierDays = isWeekAhead ? visibleDays.filter(group => storyDate(week.weekStart, group.day) < today) : [];
  const visibleItems = day === null ? activeItems : groups[day].items;
  const previewItem = activeItems.find(item => item.id === preview);
  const previewGroup = previewItem ? groups[previewItem.day] : null;
  const nextGroup = previewGroup && groups.find(group => group.day > previewGroup.day && group.items.length);
  const selectedItem = week.items.find(item => item.id === selected);
  const storyEditorRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mobile && editing && selected && storyEditorRef.current) {
      storyEditorRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [mobile, editing, selected, selectedItem?.day]);
  const library = useMemo(() => {
    if (!picker) return [];
    const search = query.toLowerCase();
    return assets.filter(asset => !asset.archived && !asset.id.startsWith('local-') && asset.name.toLowerCase().includes(search));
  }, [assets, query, picker]);
  const pages = Math.max(1, Math.ceil(library.length / 24)), visiblePage = Math.min(page, pages - 1);
  const selectWeek = (value: string) => { if (!busy && !loading) void loadWeek(value); };
  const patch = (change: Partial<StoryItem>) => {
    update(week.items.map(item => item.id === selected ? { ...item, ...change } : item));
    if (change.day !== undefined && day !== null) setDay(change.day);
  };
  const add = () => {
    const additions: StoryItem[] = choices.slice(0, 100 - week.items.length).map(mediaId => ({ id: crypto.randomUUID(), mediaId, title: '', caption: '', day: day ?? 0, time: '', fit: 'cover', duration: 5 }));
    update([...week.items, ...additions]); setPicker(false); setChoices([]); setSelected(additions[0]?.id || null);
  };
  const chooseDay = (value: number | null) => {
    setDay(value);
    if (value !== null && selectedItem?.day !== value) setSelected(null);
  };
  const openDay = (group: (typeof groups)[number]) => {
    if (day !== null) chooseDay(group.day);
    setStartFrame(undefined);
    setPreview(group.items[0].id);
  };
  const reorder = (from: StoryItem, to: StoryItem) => {
    if (mobile && from.day !== to.day) return;
    update(moveStory(week.items, week.items.indexOf(from), week.items.indexOf(to)));
  };
  const renderCard = (item: StoryItem, items: StoryItem[]) => {
    const index = items.indexOf(item);
    const asset = assetsById.get(item.mediaId);
    const label = item.title || 'Story ' + (index + 1);
    return (
      <article
        key={item.id}
        className={'story-card' + (selected === item.id ? ' is-selected' : '')}
        draggable={editing && canEdit && !busy}
        onDragStart={event => {
          drag.current = item;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('application/x-ysabel-story', item.id);
        }}
        onDragOver={event => {
          if (editing && drag.current && (!mobile || drag.current.day === item.day)) event.preventDefault();
        }}
        onDrop={event => {
          if (!editing || !drag.current) return;
          event.preventDefault();
          reorder(drag.current, item);
          drag.current = null;
        }}
        onDragEnd={() => { drag.current = null; }}
      >
        <button
          type="button"
          className="story-card-image"
          aria-label={`${editing ? 'Edit' : 'Preview'} ${label}, ${STORY_DAYS[item.day]}`}
          onClick={() => editing ? setSelected(item.id) : setPreview(item.id)}
        >
          {asset ? <StoryThumbnail asset={asset} fit={item.fit} /> : <span>Media unavailable</span>}
        </button>
        {!editing && asset && <PreviewReplyButton label={`Reply to ${label}, ${STORY_DAYS[item.day]}`} onClick={() => { setStartReply(true); setPreview(item.id); }} />}
        <div className="story-card-meta">
          <strong>{label}</strong>
          <time dateTime={storyDate(week.weekStart, item.day) + (item.time ? 'T' + item.time : '')}>
            {mobile ? item.time || (editing ? 'No time set' : '') : STORY_DAYS[item.day] + (item.time ? ' · ' + item.time : '')}
          </time>
        </div>
        {editing && <div className="story-card-tools">
          <button aria-label="Move story earlier" disabled={index === 0 || busy} onClick={() => reorder(item, items[index - 1])}><ChevronLeft /></button>
          <GripVertical aria-hidden="true" />
          <button aria-label={`Preview ${label}, ${STORY_DAYS[item.day]}`} onClick={() => setPreview(item.id)}><Play /></button>
          <button aria-label="Move story later" disabled={index === items.length - 1 || busy} onClick={() => reorder(item, items[index + 1])}><ChevronRight /></button>
        </div>}
      </article>
    );
  };
  const emptyFeed = (
    <div className="stories-empty">
      <h3>{day === null ? (editing ? 'Begin the week’s story.' : 'No stories published yet.') : 'No stories for ' + STORY_DAYS[day]}</h3>
      {editing && <Button onClick={() => setPicker(true)}><Plus />Add stories</Button>}
    </div>
  );
  return <MediaFileDrop className={'stories-workspace' + (!canEdit ? ' stories--viewer' : '') + (mobile ? ' stories--mobile' : '')} onFiles={files => { if (canEdit) { onFiles(files); setEditing(true); setPicker(true); } }} disabled={!canEdit}>
    <header className="stories-heading"><div><h1>Instagram Stories</h1></div><div className="stories-header-actions">
      {!showSchedule && !mobile && !loading && visibleDays[0] && <Button variant="outline" onClick={() => openDay(visibleDays[0])}><CirclePlay />Play {visibleDays[0].name}</Button>}
      {canEdit && <><span className="stories-save" role="status">{busy ? 'Publishing…' : editing ? saveState : 'Published'}</span><div className="sequence-view-toggle"><button aria-pressed={!editing} disabled={busy} onClick={() => { setEditing(false); setSelected(null); }}>Published</button><button aria-pressed={editing} disabled={busy} onClick={() => setEditing(true)}>Edit</button></div>{editing && <Button disabled={busy || loading} onClick={() => void publish()}><Upload />Publish week</Button>}</>}
    </div></header>
    <div className="stories-weekbar"><div className="stories-week-switch"><button aria-label="Previous story week" disabled={busy || loading} onClick={() => selectWeek(storyDate(week.weekStart, -7))}><ChevronLeft /></button><div><h2>{weekTitle(week.weekStart, currentWeek)}</h2><span>{shortDate(week.weekStart)} – {shortDate(storyDate(week.weekStart, 6))} · {week.weekStart.slice(0, 4)}</span></div><button aria-label="Next story week" disabled={busy || loading} onClick={() => selectWeek(storyDate(week.weekStart, 7))}><ChevronRight /></button></div>
      <div className="stories-week-shortcuts"><button disabled={busy || loading} aria-pressed={week.weekStart === currentWeek} onClick={() => selectWeek(currentWeek)}>This week</button><button disabled={busy || loading} aria-pressed={week.weekStart === storyDate(currentWeek, 7)} onClick={() => selectWeek(storyDate(currentWeek, 7))}>Next week</button><label>Choose date<input aria-label="Choose story week by date" type="date" value={week.weekStart} disabled={busy || loading} onChange={event => { if (event.target.value) selectWeek(weekOf(event.target.value)); }} /></label>{weeks.length > 0 && <select aria-label="Saved story weeks" value={weeks.some(item => item.weekStart === week.weekStart) ? week.weekStart : ''} disabled={busy || loading} onChange={event => event.target.value && selectWeek(event.target.value)}><option value="">Saved weeks</option>{weeks.map(item => <option key={item.weekStart} value={item.weekStart}>{shortDate(item.weekStart)} {item.weekStart.slice(0, 4)} · {item.count} stories{item.publishedAt ? ' · Published' : ' · Draft'}</option>)}</select>}</div>
    </div>
    <nav className="stories-days" aria-label="Filter stories by day">
      <button aria-pressed={day === null} onClick={() => chooseDay(null)}>All days{!mobile && activeItems.length > 0 && <span>{activeItems.length}</span>}</button>
      {groups.map(group => {
        const count = group.items.length;
        const date = storyDate(week.weekStart, group.day);
        const dateLabel = storyDayLabel(week.weekStart, group.day);
        const storyLabel = `${count} ${count === 1 ? 'story' : 'stories'}`;
        return (
          <button className="stories-day-button" key={group.day} aria-pressed={day === group.day} onClick={() => chooseDay(group.day)}
            aria-label={count > 0 ? `${dateLabel}, ${storyLabel}` : dateLabel}>
            <span>{group.name.slice(0, 3)}</span>
            <strong>{mobile ? Number(date.slice(-2)) : shortDate(date)}</strong>
            {count > 0 && <span className="stories-day-count" aria-hidden="true">{mobile ? count : storyLabel}</span>}
          </button>
        );
      })}
    </nav>
    {error && <div className="stories-error" role="alert"><span>{error}</span><Button variant="outline" onClick={() => { if (dirty.current) void save().catch(() => undefined); else void loadWeek(week.weekStart); }}>Retry</Button></div>}
    {!canEdit && <div className="story-view-toggle sequence-view-toggle" role="group" aria-label="Stories view">
      <button type="button" aria-pressed={!showSchedule} onClick={() => setViewerView('gallery')}>Story previews</button>
      <button type="button" aria-pressed={showSchedule} onClick={() => setViewerView('schedule')}>Schedule</button>
    </div>}
    {editing && canEdit && <div className="stories-edit-toolbar">
      {!mobile && <span>Drag to reorder · Select a story to set its day and time</span>}
      <div>
        <Button variant="outline" disabled={busy || loading || week.items.length >= 100} onClick={() => { setChoices([]); setPicker(true); }}><Images />Add from library</Button>
        <Button variant="outline" disabled={busy || loading} onClick={() => { setPicker(true); onUpload(); }}><Upload />{mobile ? 'Upload' : 'Upload stories'}</Button>
      </div>
    </div>}
    {loading ? <div className="stories-empty" role="status">Opening your story week…</div> : showSchedule ? (
      <section className="story-agenda" aria-labelledby="story-agenda-title">
        <header className="story-agenda-heading"><h2 id="story-agenda-title">{isWeekAhead ? 'Week ahead' : day === null ? 'Story schedule' : STORY_DAYS[day]}</h2><span>Prishtina time</span></header>
        {agendaDays.length ? <StoryAgenda days={agendaDays} weekStart={week.weekStart} today={today} onPreview={setPreview} /> :
          !error && <p className="story-agenda-empty">{isWeekAhead ? 'No stories scheduled for the rest of this week.' : day === null ? 'No stories published for this week.' : 'No stories scheduled for this day.'}</p>}
        {earlierDays.length > 0 && <details className="story-agenda-earlier"><summary>Earlier this week</summary>
          <StoryAgenda days={earlierDays} weekStart={week.weekStart} today={today} onPreview={setPreview} />
        </details>}
      </section>
    ) : (
      <div className="stories-layout">
        {mobile ? (
          <div className="story-day-list">
            {visibleDays.map(group => (
              <section className="story-day" key={group.day} aria-label={storyDayLabel(week.weekStart, group.day)}>
                <header className="story-day-heading">
                  <div>
                    <h3>{group.name}</h3>
                    <time dateTime={storyDate(week.weekStart, group.day)}>{shortDate(storyDate(week.weekStart, group.day))}</time>
                  </div>
                  <Button variant="outline" onClick={() => openDay(group)} aria-label={'Play ' + group.name}><Play aria-hidden="true" />Play</Button>
                </header>
                <div className={'story-feed' + (group.items.length === 1 ? ' story-feed--single' : '')} aria-label={group.name + ' story previews'}>
                  {group.items.map(item => renderCard(item, group.items))}
                </div>
              </section>
            ))}
            {!visibleDays.length && emptyFeed}
          </div>
        ) : (
          <div className="story-feed">
            {visibleItems.length ? visibleItems.map(item => renderCard(item, visibleItems)) : emptyFeed}
          </div>
        )}
        {editing && selectedItem && <aside className="story-editor" ref={storyEditorRef}><header><h3>Story details</h3><button aria-label="Close story details" onClick={() => setSelected(null)}><X /></button></header><label>Title<Input value={selectedItem.title} disabled={busy} placeholder="An evening at Ysabel" onChange={event => patch({ title: event.target.value })} /></label><label>Day<select value={selectedItem.day} disabled={busy} onChange={event => patch({ day: Number(event.target.value) })}>{STORY_DAYS.map((name, index) => <option key={name} value={index}>{name} · {shortDate(storyDate(week.weekStart, index))}</option>)}</select></label><label>Planned time<Input type="time" value={selectedItem.time} disabled={busy} onChange={event => patch({ time: event.target.value })} /></label><label>Preview text<textarea value={selectedItem.caption} disabled={busy} placeholder="Optional text over the story" onChange={event => patch({ caption: event.target.value })} /></label><label>Image framing<select value={selectedItem.fit} disabled={busy} onChange={event => patch({ fit: event.target.value as 'cover' | 'contain' })}><option value="cover">Fill story · 9:16</option><option value="contain">Show full image</option></select></label><label>Photo timing<select value={selectedItem.duration} disabled={busy} onChange={event => patch({ duration: Number(event.target.value) })}>{[5, 10, 15].map(seconds => <option key={seconds} value={seconds}>{seconds} seconds</option>)}</select></label><Button variant="outline" disabled={busy} onClick={() => { update(week.items.filter(item => item.id !== selected)); setSelected(null); }}><Trash2 />Remove from week</Button><small>The original stays in your media library.</small></aside>}
      </div>
    )}
    {previewItem && previewGroup && (
      <StoryPlayer
        key={week.weekStart + ':' + previewItem.id}
        items={previewGroup.items}
        assetsById={assetsById}
        start={previewGroup.items.indexOf(previewItem)}
        date={storyDayLabel(week.weekStart, previewGroup.day)}
        dayName={previewGroup.name}
        nextDay={nextGroup ? { name: nextGroup.name, open: () => openDay(nextGroup) } : undefined}
        onClose={() => { setPreview(null); setStartFrame(undefined); setStartReply(false); }}
        atMs={startFrame}
        startReply={startReply}
        reply={editing ? undefined : { token, role: canEdit ? 'admin' : 'viewer', week: week.weekStart }}
      />
    )}
    {picker && canEdit && <Dialog open onOpenChange={setPicker}><DialogContent className="carousel-library-dialog stories-picker"><DialogHeader><DialogTitle>Add stories</DialogTitle><DialogDescription>Select photos and videos. Each becomes one story in this week.</DialogDescription></DialogHeader><div className="cover-picker-tools"><Input aria-label="Find story media" placeholder="Find media…" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /><Button variant="outline" onClick={onUpload}><Upload />Upload files</Button></div><p className="stories-picker-hint">Uploaded files appear here when ready. You can also drop files into this workspace.</p><div className="carousel-library-grid">{library.slice(visiblePage * 24, visiblePage * 24 + 24).map(asset => <button key={asset.id} className={choices.includes(asset.id) ? 'selected' : ''} aria-pressed={choices.includes(asset.id)} onClick={() => setChoices(current => current.includes(asset.id) ? current.filter(id => id !== asset.id) : [...current, asset.id])}><span className="carousel-library-thumb"><StoryMedia asset={asset} />{choices.includes(asset.id) && <i><Check /></i>}</span><strong>{asset.name}</strong></button>)}</div><div className="cover-picker-pages"><button aria-label="Previous story media" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)}><ChevronLeft /></button><span>{visiblePage + 1} / {pages}</span><button aria-label="Next story media" disabled={visiblePage === pages - 1} onClick={() => setPage(visiblePage + 1)}><ChevronRight /></button><Button disabled={!choices.length || busy || week.items.length >= 100} onClick={add}>Add {Math.min(choices.length, 100 - week.items.length) || ''} stories</Button></div></DialogContent></Dialog>}
  </MediaFileDrop>;
}
