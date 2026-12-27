'use client';

import {
  Archive, ArrowLeftRight, CalendarDays, CalendarHeart, Check, ChevronDown, ChevronLeft, ChevronRight,
  Compass, Copy, Download, Expand, Film, Grid3X3, Heart, Home, Images, Maximize2, Menu,
  MessageCircle, CirclePlay, MessagesSquare, Bell,
  ListChecks, LockKeyhole, LogOut, Monitor, MoreHorizontal, Move, NotebookPen, Pause, Play, Plus, Redo2,
  RotateCcw, Search, Send, Settings, SlidersHorizontal, Smartphone, Sparkles, Trash2, Undo2,
  Upload, UserRound, Video, Volume2, VolumeX, X,
} from 'lucide-react';
import { lazy, memo, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import YsabelLoginLogo from '@/components/ysabel-login-logo';
import YsabelLoginBackground from '@/components/ysabel-login-background';
import GalleryViewer from '@/components/gallery-viewer';
import SectionLoader from '@/components/section-loader';
import UploadStatus, { UploadBadge, UploadRetry } from '@/components/upload-status';
import MediaFileDrop from '@/components/media-file-drop';
import VirtualMediaGrid from '@/components/virtual-media-grid';
import SlideSequence from '@/components/slide-sequence';
import CoverPicker from '@/components/cover-picker';
import { DeviceNotifications } from '@/components/device-notifications';
import PreviewReply, { PreviewReplyButton } from '@/components/preview-reply';
import { saveCoverChange } from '@/lib/carousel-cover';
import { coverSize, dragCropPosition } from '@/lib/grid-framing';
import { mediaRequestError, validatePublishMedia, type UploadTask } from '@/lib/media-transfer';
import { LOGIN_SCENE } from '@/lib/login-scene-config';
import { loadPreview, MediaThumbnail, ProgressiveImage, useMediaVisibility } from '@/components/media-preview';
import { bindSlideVideoPlayback, currentGridVideo, pauseOtherPreviewVideos, playVideoWithSound, type SlideVideoPlayback } from '@/lib/slide-video-playback';
import { maxPlaybackCopySize, playbackCopyThreshold, previewEncoding, videoPlaybackSource } from '@/lib/video-preview';
import { usePreviewView } from '@/lib/use-preview-view';
import { bindFeedPointerDrag } from '@/lib/feed-pointer-drag';
import { createWorkspaceLoader } from '@/lib/workspace-loader';
import { restoreRememberedSession } from '@/lib/remembered-session';
import { storyWeekLoader } from '@/lib/story-week-loader';
import { weekOf } from '@/lib/stories';
import { calendarDays, shiftMonth, validMonth } from '@/lib/ereza-planning';
import { calendarToday, useCalendarToday } from '@/lib/calendar-today';
import { CHAT_NAMES, chatFrame, seekChatFrame, type ChatAnchor, type ChatPeer, type ContentRef } from '@/lib/team-chat';
import { useChatAlerts } from '@/lib/use-chat-alerts';
import { FEED_SIZE, emptyFeed, readStoredFeed, readStoredFeedRows, workspacePayload, writeStoredFeed } from '@/lib/feed-layout';

const loadOccasions = () => import('@/components/occasions-calendar');
const loadEreza = () => import('@/components/ereza-planning');
const loadStories = () => import('@/components/instagram-stories');
const loadReview = () => import('@/components/ereza-review');
const loadChat = () => import('@/components/team-chat');
const ErezaReview = lazy(loadReview);
const TeamChat = lazy(loadChat);
const InstagramStories = lazy(loadStories);
const OccasionsCalendar = lazy(loadOccasions);
const ErezaPlanning = lazy(loadEreza);
const preloadSection = (section: string) => {
  const load = section === 'stories' ? loadStories : section === 'occasions' ? loadOccasions : section === 'ereza' ? loadEreza : section === 'review' || section === 'reels' ? loadReview : section === 'chat' ? loadChat : null;
  if (load) void load().catch(() => undefined);
};

type ViewMode = 'mobile' | 'desktop' | 'grid';
type Section = 'feed' | 'stories' | 'media' | 'occasions' | 'notes' | 'captions' | 'ereza' | 'review' | 'reels' | 'chat' | 'archive' | 'settings';
type UserRole = 'admin' | 'viewer' | 'ereza' | 'captions';
function canOpenSection(role: UserRole, section: Section) {
  if (role === 'captions') return section === 'captions';
  if (section === 'reels') return role === 'admin' || role === 'viewer';
  return role === 'admin' || section === 'feed' || section === 'review' || section === 'chat' || (role === 'ereza' ? section === 'ereza' : section === 'stories');
}
type RearrangeMode = 'swap' | 'insert';
type DragSource = { type: 'grid' | 'library'; index?: number; id?: string };

type Asset = {
  id: string; name: string; fileName: string; mimeType: string; fileSize: number; url: string;
  format: string; category: string; status: string; plannedDate: string | null; caption: string;
  notes: string; slides: string[]; cropZoom: number; cropX: number; cropY: number; palette: string; archived: boolean;
  publicPath?: string; createdAt?: number; updatedAt?: number;
};

type Board = { id: string; name: string; archived: boolean; createdAt?: number; updatedAt?: number };
type Version = { id: string; boardId: string; name: string; snapshot: string; createdAt: number };
type CalendarNote = { boardId: string; noteDate: string; body: string; updatedAt: number };
type NoteSelection = { month: string; date: string; boardId?: string };
type Publication = { boardId: string; snapshot: string; publishedAt: number | string };
type CommunityCaption = { id: string; text: string };
type CaptionPool = { available: string[]; used: string[] };
type CaptionCatalog = Record<string, string>;
type CommunityCaptionStore = Record<string, CaptionPool>;
type CaptionLibrary = { captions: CaptionCatalog; pools: CommunityCaptionStore };
type WorkspaceData = {
  role?: UserRole; username?: string;
  defaultBoardId?: string | null;
  boards: Board[];
  media: (Asset & { publicPath?: string })[];
  positions: { boardId: string; position: number; mediaId: string | null }[];
  versions: Version[];
  notes: CalendarNote[];
  publications: Publication[];
};

const PREVIEW_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COMMUNITY_CAPTION_STORAGE_KEY = 'ysabel_community_captions_v1';
const CAPTIONS_ENDPOINT = '/contentpreview/api/captions';
const CAPTION_VIEW_ID = 'shared-captions';
const SESSION_TOKEN_KEY = 'ysabel_session_token';
const SESSION_TOKEN_PERSISTENT_KEY = 'ysabel_session_token_persistent';
const COMMUNITY_CAPTIONS_TEXTS = [
  'Monday night. Who did you think of when you saw Kipey’s name? Bring them. — Ysabel Garden · 21:00',
  'Tuesday night. Don’t just forward this. Add “come with me.” — Lab Sadiku · Ysabel Garden · 21:00',
  'We’d love to see you walk in this Wednesday. — Jeton Berisha · Ysabel Asian · 20:00',
  'Thursday night with Kreshatech. Come early enough to hear how it begins. — Ysabel Garden · 21:00',
  'Friday night. “I miss going out with you.” Send that part too. — Artan Ymeri · Ysabel Garden · 21:00',
  'Saturday night. The song you know by heart. The person who knows why. — Yll Megi · Ysabel Garden · 21:00',
  'Monday night. First time at Ysabel? Come say hello when you arrive. — Adrian Berisha · Ysabel Garden · 21:00',
  'Tuesday night with Yll Megi. Bring the person who got you into this music. — Ysabel Garden · 21:00',
  'If you’ve been meaning to come back, make it this Wednesday. — Kipey · Ysabel Garden · 21:00',
  'Thursday night. “I’ll come if you come.” We’re counting on both. — Dandara Sound · Ysabel Garden · 21:00',
  'Friday night with Firstmusix. Sometimes you know in the first ten seconds. — Ysabel Garden · 21:00',
  'Saturday night. Back in Prishtina? Come tell us where you’ve been. — Lab Sadiku · Ysabel Garden · 21:00',
  'Monday night. We’re here if you feel like going out. — Kipey · Ysabel Garden · 21:00',
  'Tuesday night. Ever heard a song and immediately wanted someone else to hear it? — Kreshatech · Ysabel Garden · 21:00',
  'Wednesday night with Dandara Sound. Who should be hearing this beside you? — Ysabel Garden · 21:00',
  'If someone’s back in town, bring them by this Thursday. — Artan Ymeri · Ysabel Garden · 21:00',
  'Friday night. Have you eaten? Jeton Berisha’s playing at eight. — Ysabel Asian · 20:00',
  'Saturday night. You can bring someone we haven’t met. We’d like that. — Adrian Berisha · Ysabel Garden · 21:00',
  'Monday night. Lab Sadiku at nine. This is us asking you properly. — Ysabel Garden · 21:00',
  'Tuesday night. Who knows your favourite song without having to ask? — Yll Megi · Ysabel Garden · 21:00',
  'Wednesday night with Kipey. Hear the whole set before choosing your favourite. — Ysabel Garden · 21:00',
  'Thursday night. Dinner can be the plan. The music’s already sorted. — Jeton Berisha · Ysabel Asian · 20:00',
  'Friday night. Come for an hour. We’d still be happy to see you. — Firstmusix · Ysabel Garden · 21:00',
  'Saturday night with Kipey. Tell us which track stays with you tomorrow. — Ysabel Garden · 21:00',
  'Monday night. “Do you remember this?” Better when they’re sitting beside you. — Lab Sadiku · Ysabel Garden · 21:00',
  'Tuesday night. Someone in Prishtina knows exactly why you’d love this. — Dandara Sound · Ysabel Garden · 21:00',
  'Wednesday night. Order something to share. Tell them what happened. — Jeton Berisha · Ysabel Asian · 20:00',
  'Thursday night. Which song would make you get up halfway through dinner? — Artan Ymeri · Ysabel Garden · 21:00',
  'Friday night with Adrian Berisha. We’d love your take on the set. — Ysabel Garden · 21:00',
  'Saturday night. Bring the person you’ve been sending songs to. — Firstmusix · Ysabel Garden · 21:00',
  'Monday night. The friend you keep sending songs to. Ask them along. — Kipey · Ysabel Garden · 21:00',
  'Tuesday night. Which friend are you calling first? — Yll Megi · Ysabel Garden · 21:00',
  'Wednesday night. Tell us you’re coming. We like having names to look out for. — Lab Sadiku · Ysabel Garden · 21:00',
  'Thursday night. First time hearing Kreshatech? Come close enough to watch. — Ysabel Garden · 21:00',
  'Friday night. “Tell me everything.” There’s time before the music starts. — Jeton Berisha · Ysabel Asian · 20:00',
  'Saturday night. Bring someone visiting Prishtina. Let them hear it for themselves. — Dandara Sound · Ysabel Garden · 21:00',
  'Monday night. Get ready together. We’ll see you both here. — Adrian Berisha · Ysabel Garden · 21:00',
  'Tuesday night. What did you listen to before you met them? — Artan Ymeri · Ysabel Garden · 21:00',
  'Wednesday night. Jeton Berisha at eight. Will you be here when we start? — Ysabel Asian · 20:00',
  'Thursday night. “We should do this again.” Tonight would work. — Kipey · Ysabel Garden · 21:00',
  'Friday night. An evening without rushing each other. Come sit down. — Dandara Sound · Ysabel Garden · 21:00',
  'Saturday night. We don’t need the short version. Come tell us everything. — Jeton Berisha · Ysabel Garden · 21:00',
  'Monday night. Bring someone who’s never heard Kipey. Watch what they notice. — Ysabel Garden · 21:00',
  'Tuesday night. “Thought you’d like this.” Sometimes that’s all it takes. — Yll Megi · Ysabel Garden · 21:00',
  'If your friend’s playing this Wednesday, let them see you there. — Kreshatech · Ysabel Garden · 21:00',
  'Thursday night with Firstmusix. Who’s joining us? — Ysabel Garden · 21:00',
  'Friday night. Dinner outside? Jeton Berisha’s playing. — Ysabel Garden · 21:00',
  'Saturday night. Who remembers where you first heard that song? — Lab Sadiku · Ysabel Garden · 21:00',
  'Monday night. “Can we catch up?” We’ve got somewhere in mind. — Artan Ymeri · Ysabel Garden · 21:00',
  'If we haven’t met yet, come say hello this Tuesday. — Adrian Berisha · Ysabel Garden · 21:00',
  'Wednesday night with Kipey. What would you love to hear? — Ysabel Garden · 21:00',
  'Thursday night. Bring whoever you’ve barely spoken to all week. — Dandara Sound · Ysabel Garden · 21:00',
  'Friday night. Your friend knows every track. We’d like to meet them. — Kreshatech · Ysabel Garden · 21:00',
  'Saturday night. “You’d love this.” Give them the chance to find out. — Lab Sadiku · Ysabel Garden · 21:00',
  'Monday night with Yll Megi. You don’t have to know the music yet. — Ysabel Garden · 21:00',
  'Tuesday night. A song comes on. Who’s the first person you look for? — Kipey · Ysabel Garden · 21:00',
  'Wednesday night. Keep us in mind when dinner ends. Lab Sadiku’s playing. — Ysabel Garden · 21:00',
  'Thursday night. Somebody’s first Ysabel night could be with you. — Firstmusix · Ysabel Garden · 21:00',
  'Friday night with Adrian Berisha. First visit? We’d love to meet you. — Ysabel Garden · 21:00',
  'Saturday night. When was the last time you heard them laugh in person? — Jeton Berisha · Ysabel Asian · 20:00',
  'Monday night with Artan Ymeri. Tell us what you’d play next. — Ysabel Garden · 21:00',
  'Tuesday night. “Come over. There’s someone I want you to hear.” — Kreshatech · Ysabel Garden · 21:00',
  'Wednesday night. Your favourite song was new to you once. — Dandara Sound · Ysabel Garden · 21:00',
  'Thursday night. You don’t have to wait until you have news. — Jeton Berisha · Ysabel Asian · 20:00',
  'Friday night. Got an hour before heading home? Kipey’s starting at nine. — Ysabel Garden · 21:00',
  'Saturday night. “Are you coming?” We’d love a yes. — Firstmusix · Ysabel Garden · 21:00',
  'Monday night. Tell us which song reminds you of your first night here. — Lab Sadiku · Ysabel Garden · 21:00',
  'Tuesday night with Dandara Sound. Start at the back. Come closer when you feel it. — Ysabel Garden · 21:00',
  'Wednesday night with Lab Sadiku. Come hear something you’ll want to share. — Ysabel Garden · 21:00',
  'Thursday night. That friend who lives nearby but you never see. Invite them. — Adrian Berisha · Ysabel Garden · 21:00',
  'Friday night. Will you remember the song or who you were with? — Kipey · Ysabel Garden · 21:00',
  'Saturday night. Invite someone you usually only see on a screen. — Jeton Berisha · Ysabel Asian · 20:00',
  'Monday night. “This one’s for you.” You know who to bring. — Yll Megi · Ysabel Garden · 21:00',
  'Tuesday night with Firstmusix. Come listen, then tell us what you think. — Ysabel Garden · 21:00',
  'Wednesday night. First night in Prishtina? We’d like to be part of it. — Artan Ymeri · Ysabel Garden · 21:00',
  'Thursday night. “How have you been?” Let’s ask that in person. — Adrian Berisha · Ysabel Garden · 21:00',
  'Friday night with Yll Megi. Let’s see how many opening notes you need. — Ysabel Garden · 21:00',
  'Saturday night. Dandara Sound at nine. Let’s introduce someone new to this music. — Ysabel Garden · 21:00',
  'Monday night. The person you keep sending songs to. Ask them along. — Kipey · Ysabel Garden · 21:00',
  'Tuesday night. Find us before you start asking where everyone went. — Kreshatech · Ysabel Garden · 21:00',
  'Wednesday night. Come on your own if you like. We’ll be happy to see you. — Artan Ymeri · Ysabel Garden · 21:00',
  'Thursday night. Been listening to anything good? Come tell Kipey. — Ysabel Garden · 21:00',
  'Friday night. “I was hoping you’d be here.” So were we. — Lab Sadiku · Ysabel Garden · 21:00',
  'Saturday night. Who are you saving the seat beside you for? — Jeton Berisha · Ysabel Asian · 20:00',
  'Monday night with Jeton Berisha. Come sit with us for the first track. — Ysabel Asian · 20:00',
  'Did a friend bring you here the first time? Thank them this Tuesday. — Dandara Sound · Ysabel Garden · 21:00',
  'Wednesday night. Is there someone you’d like to get to know better? — Yll Megi · Ysabel Garden · 21:00',
  'Thursday night with Adrian Berisha. Bring someone whose music taste you’re curious about. — Ysabel Garden · 21:00',
  'Friday night. Dinner in the Garden? Firstmusix is playing. — Ysabel Garden · 21:00',
  'Saturday night. “We haven’t done this in ages.” Come say it here. — Kipey · Ysabel Garden · 21:00',
  'Monday night. Watch who smiles when Kreshatech changes the track. — Ysabel Garden · 21:00',
  'There’s someone you’ve only met briefly. Invite them properly this Tuesday. — Lab Sadiku · Ysabel Garden · 21:00',
  'Wednesday night with Artan Ymeri. Tell us who introduced you to his music. — Ysabel Garden · 21:00',
  'Thursday night. Have you been to the Garden at this hour? — Dandara Sound · Ysabel Garden · 21:00',
  'Never heard Lab Sadiku play? Come this Friday. — Ysabel Garden · 21:00',
  'Saturday night. Bring your oldest friend. See which song you both remember. — Yll Megi · Ysabel Garden · 21:00',
  'Monday night. Pull up a chair. Tell us how your summer went. — Jeton Berisha · Ysabel Garden · 21:00',
  'Tuesday night. First time hearing Yll Megi, or back for another set? — Ysabel Garden · 21:00',
  'Wednesday night. Come tell us which part you’d bring someone back for. — Adrian Berisha · Ysabel Garden · 21:00',
  'Society, who are we finally seeing this Thursday? — Kipey · Ysabel Garden · 21:00',
];
const COMMUNITY_CAPTIONS = COMMUNITY_CAPTIONS_TEXTS.map((text, index) => ({ id: `caption-${index + 1}`, text }));

const DEFAULT_CAPTION_CATALOG: CaptionCatalog = COMMUNITY_CAPTIONS.reduce((memo, item) => {
  memo[item.id] = item.text;
  return memo;
}, {} as CaptionCatalog);

const DEFAULT_CAPTION_POOL: CaptionPool = {
  available: COMMUNITY_CAPTIONS.map((caption) => caption.id),
  used: [],
};
const MAX_BULK_CAPTION_INSERT = 100;

function parseCaptionRows(raw: string) {
  const rows = raw.split(/\r?\n/);
  const parsed: string[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const trimmed = row.trim();
    if (!trimmed) continue;
    const withoutPrefix = trimmed.replace(/^\s*(?:\d{1,4}\s*[.)-]?\s*|[-*]\s*)/u, '').trim();
    if (!withoutPrefix) continue;
    const normalized = withoutPrefix.replace(/\s+/g, ' ').trim();
    if (!normalized || seen.has(normalized.toLowerCase())) continue;
    seen.add(normalized.toLowerCase());
    parsed.push(normalized);
    if (parsed.length >= MAX_BULK_CAPTION_INSERT) break;
  }

  return parsed;
}

function dedupeOrdered(items: string[]) {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const item of items) {
    if (!seen.has(item)) {
      seen.add(item);
      output.push(item);
    }
  }
  return output;
}

function normalizeCaptionPool(value: unknown, catalog: CaptionCatalog): CaptionPool {
  const baseline: CaptionPool = { available: [...DEFAULT_CAPTION_POOL.available], used: [] };
  if (!value || typeof value !== 'object') return baseline;
  const input = value as { available?: unknown; used?: unknown };
  if (!Array.isArray(input.available) || !Array.isArray(input.used)) return baseline;
  const valid = input.available.filter((value): value is string => typeof value === 'string' && Boolean(catalog[value]));
  const validUsed = input.used.filter((value): value is string => typeof value === 'string' && Boolean(catalog[value]));
  const used = dedupeOrdered(validUsed);
  const usedSet = new Set(used);
  const available = dedupeOrdered(valid.filter((id) => !usedSet.has(id)));
  return { available, used };
}

function normalizeCaptionCatalog(raw: unknown): CaptionCatalog {
  const base = { ...DEFAULT_CAPTION_CATALOG };
  if (!raw || typeof raw !== 'object') return base;
  const input = raw as Record<string, unknown>;
  for (const [id, value] of Object.entries(input)) {
    if (typeof id !== 'string' || id.length < 4 || typeof value !== 'string') continue;
    base[id] = value;
  }
  return base;
}

function mergeCaptionStore(raw: unknown, boardIds: string[], catalog: CaptionCatalog) {
  const output: CommunityCaptionStore = {};
  const parsed = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {};
  for (const boardId of boardIds) output[boardId] = normalizeCaptionPool(parsed[boardId], catalog);
  return output;
}

function cloneCaptionPool(pool: CaptionPool): CaptionPool {
  return { available: [...pool.available], used: [...pool.used] };
}

function reconcileCaptionChanges(base: CaptionLibrary, local: CaptionLibrary, remote: CaptionLibrary): CaptionLibrary {
  const captions = { ...remote.captions };
  for (const [id, text] of Object.entries(local.captions)) if (base.captions[id] !== text) captions[id] = text;
  const pools = { ...remote.pools };
  for (const [boardId, localPool] of Object.entries(local.pools)) {
    const original = base.pools[boardId] || DEFAULT_CAPTION_POOL;
    if (JSON.stringify(original) === JSON.stringify(localPool)) continue;
    const statuses = ({ available, used }: CaptionPool) => new Map([
      ...available.map(id => [id, 'available'] as const), ...used.map(id => [id, 'used'] as const),
    ]);
    const before = statuses(original), after = statuses(localPool);
    const changed = new Set([...before.keys(), ...after.keys()].filter(id => before.get(id) !== after.get(id)));
    const shared = remote.pools[boardId] || DEFAULT_CAPTION_POOL;
    pools[boardId] = {
      available: [...shared.available.filter(id => !changed.has(id)), ...localPool.available.filter(id => changed.has(id))],
      used: [...shared.used.filter(id => !changed.has(id)), ...localPool.used.filter(id => changed.has(id))],
    };
  }
  return { pools, captions };
}

function readSessionToken() {
  let token = '';
  try { token = window.localStorage.getItem(SESSION_TOKEN_PERSISTENT_KEY) || ''; } catch { /* no-op */ }
  if (token) return token;
  try { token = window.sessionStorage.getItem(SESSION_TOKEN_KEY) || ''; } catch { /* no-op */ }
  return token;
}

function storeSessionToken(token: string) {
  try { window.localStorage.setItem(SESSION_TOKEN_PERSISTENT_KEY, token); } catch { /* no-op */ }
  try { window.sessionStorage.setItem(SESSION_TOKEN_KEY, token); } catch { /* no-op */ }
}

function clearSessionToken() {
  try { window.localStorage.removeItem(SESSION_TOKEN_PERSISTENT_KEY); } catch { /* no-op */ }
  try { window.sessionStorage.removeItem(SESSION_TOKEN_KEY); } catch { /* no-op */ }
}

function StartupScreen({ loadingText }: { loadingText: string }) {
  return <main className="workspace-startup" aria-busy="true" aria-live="polite"><div><BrandAvatar size="lg" /><span>{loadingText}</span><i /><span className="startup-dots" aria-hidden="true">•••</span></div></main>;
}

function moveCaptionBetweenPools(pool: CaptionPool, captionId: string, target: 'used' | 'available') {
  const available = dedupeOrdered(pool.available);
  const used = dedupeOrdered(pool.used);
  if (target === 'used') {
    if (!available.includes(captionId)) return pool;
    return {
      available: available.filter((id) => id !== captionId),
      used: [...used, captionId],
    };
  }
  if (!used.includes(captionId)) return pool;
  return {
    available: [...available, captionId],
    used: used.filter((id) => id !== captionId),
  };
}

function mediaUrl(asset: Pick<Asset, 'id' | 'url' | 'publicPath'>) {
  const incoming = asset.publicPath || asset.url || '/contentpreview/api/media/' + asset.id;
  const source = incoming.startsWith('/api/') ? '/contentpreview' + incoming
    : incoming.startsWith('/') && !incoming.startsWith('/contentpreview/') && !incoming.startsWith('/contentpreview-app/')
      ? '/contentpreview-app' + incoming : incoming;
  // Protected previews authenticate with the same-origin device cookie.
  return source.startsWith('/contentpreview/api/media/') ? source.split('?')[0] : source;
}

function mediaDownload(asset: Asset) {
  if (!asset.url.startsWith('/contentpreview/api/media/')) return undefined;
  return { href: `${asset.url}${asset.url.includes('?') ? '&' : '?'}download=1`, name: asset.fileName };
}

type MediaVariant = 'thumbnail' | 'display';
type OptimizedMedia = { thumbnail: Blob | null; display: Blob | null };
type VideoConverter = import('@ffmpeg/ffmpeg').FFmpeg;

const videoExtensions = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv', 'flv', 'mpeg', 'mpg', 'mts', 'm2ts', '3gp', '3g2', 'ogv']);
const directlyPlayableVideoExtensions = new Set(['mp4', 'm4v', 'webm']);
let videoConverterPromise: Promise<VideoConverter> | null = null;
let videoConversionQueue: Promise<unknown> = Promise.resolve();

function fileExtension(name: string) {
  return name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
}

function isVideoFile(file: Pick<File, 'name' | 'type'>) {
  return file.type.startsWith('video/') || videoExtensions.has(fileExtension(file.name));
}

function isVideoAsset(asset: Pick<Asset, 'fileName' | 'mimeType' | 'format'>) {
  // A still cover tagged "Reel" is an image, not an undecodable video.
  if (asset.mimeType.startsWith('image/')) return false;
  return asset.mimeType.startsWith('video/') || videoExtensions.has(fileExtension(asset.fileName)) || asset.format === 'Video' || asset.format === 'Reel';
}

function converterAssetUrl(name: string) {
  return `/contentpreview-app/ffmpeg/${name}`;
}

async function getVideoConverter() {
  if (!videoConverterPromise) {
    videoConverterPromise = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const converter = new FFmpeg();
      let wasmURL = '';
      try {
        const compressed = await fetch(converterAssetUrl('ffmpeg-core.wasm.gz'));
        if (!compressed.ok || !compressed.body || typeof DecompressionStream === 'undefined') throw new Error('Compressed video engine unavailable');
        const stream = compressed.body.pipeThrough(new DecompressionStream('gzip'));
        wasmURL = URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()], { type: 'application/wasm' }));
      } catch {
        const fallback = await fetch('https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm');
        if (!fallback.ok) throw new Error('Video engine unavailable');
        wasmURL = URL.createObjectURL(new Blob([await fallback.arrayBuffer()], { type: 'application/wasm' }));
      }
      await converter.load({
        coreURL: converterAssetUrl('ffmpeg-core.js'),
        wasmURL,
      });
      return converter;
    })().catch((error) => {
      videoConverterPromise = null;
      throw error;
    });
  }
  return videoConverterPromise;
}

async function transcodeVideo(file: File, preview = false) {
  const converter = await getVideoConverter();
  const token = crypto.randomUUID().replaceAll('-', '');
  const inputName = `input-${token}.${fileExtension(file.name) || 'video'}`;
  const mountPoint = `/video-${token}`;
  const outputName = `output-${token}.mp4`;
  let mounted = false;
  try {
    await converter.createDir(mountPoint);
    await converter.mount('WORKERFS' as import('@ffmpeg/ffmpeg').FFFSType, { blobs: [{ name: inputName, data: file }] }, mountPoint);
    mounted = true;
    const result = await converter.exec([
      '-i', mountPoint + '/' + inputName,
      '-map', '0:v:0', '-map', '0:a:0?',
      ...(preview ? previewEncoding : [
        '-vf', "scale=w='min(1920,iw)':h='min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart',
      ]),
      outputName,
    ], 15 * 60 * 1000);
    if (result !== 0) throw new Error('Video conversion failed');
    const output = await converter.readFile(outputName);
    if (typeof output === 'string') throw new Error('Video conversion produced invalid data');
    const bytes = new Uint8Array(output.byteLength); bytes.set(output);
    return new File([bytes], file.name.replace(/\.[^.]+$/, '') + '.mp4', { type: 'video/mp4', lastModified: file.lastModified });
  } finally {
    if (mounted) await converter.unmount(mountPoint).catch(() => undefined);
    await Promise.allSettled([converter.deleteDir(mountPoint), converter.deleteFile(outputName)]);
  }
}

function preparePlaybackVideo(file: File) {
  const task = videoConversionQueue.then(() => transcodeVideo(file, true));
  videoConversionQueue = task.then(() => undefined, () => undefined);
  return task;
}

function normalizeVideo(file: File, force = false) {
  if (!isVideoFile(file) || (!force && directlyPlayableVideoExtensions.has(fileExtension(file.name)))) return Promise.resolve(file);
  const task = videoConversionQueue.then(() => transcodeVideo(file));
  videoConversionQueue = task.then(() => undefined, () => undefined);
  return task;
}

function videoNeedsNormalization(file: File) {
  return isVideoFile(file) && !directlyPlayableVideoExtensions.has(fileExtension(file.name));
}

function mediaVariantUrl(source: string, variant: MediaVariant) {
  if (!source.startsWith('/contentpreview/api/media/')) return '';
  return `${source}${source.includes('?') ? '&' : '?'}variant=${variant}`;
}

function scaledPreviewSize(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function encodePreview(source: CanvasImageSource, width: number, height: number, maxEdge: number, quality: number) {
  const size = scaledPreviewSize(width, height, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = size.width; canvas.height = size.height;
  canvas.getContext('2d', { alpha: true })?.drawImage(source, 0, 0, size.width, size.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
}

async function createOptimizedMedia(file: Blob): Promise<OptimizedMedia> {
  const objectUrl = URL.createObjectURL(file);
  try {
    if (file.type.startsWith('image/')) {
      const image = document.createElement('img');
      image.decoding = 'async'; image.src = objectUrl;
      await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('Image preview failed')); });
      const [thumbnail, display] = await Promise.all([
        encodePreview(image, image.naturalWidth, image.naturalHeight, 900, 0.84),
        encodePreview(image, image.naturalWidth, image.naturalHeight, 1800, 0.9),
      ]);
      return { thumbnail, display };
    }
    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = objectUrl;
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Video preview timed out')), 6000);
        video.onloadeddata = () => { window.clearTimeout(timer); resolve(); };
        video.onerror = () => { window.clearTimeout(timer); reject(new Error('Video preview failed')); };
        video.load();
      });
      const thumbnail = await encodePreview(video, video.videoWidth, video.videoHeight, 900, 0.84);
      return { thumbnail, display: null };
    }
  } catch { /* The original still uploads if a browser cannot create a preview. */ }
  finally { URL.revokeObjectURL(objectUrl); }
  return { thumbnail: null, display: null };
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>) {
  const results = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }));
  return results;
}

type LocalVariantUrls = { thumbnail: string; display: string };
const variantBackfills = new Map<string, Promise<LocalVariantUrls | null>>();
let variantBackfillQueue: Promise<unknown> = Promise.resolve();

function ensureMediaVariants(asset: Asset) {
  const existing = variantBackfills.get(asset.url);
  if (existing) return existing;
  const task = variantBackfillQueue.then(async () => {
    try {
      const original = await fetch(asset.url, { cache: 'force-cache' });
      if (!original.ok) throw new Error('Original media unavailable');
      const optimized = await createOptimizedMedia(await original.blob());
      if (!optimized.thumbnail) throw new Error('Image optimization failed');
      const endpoint = `/contentpreview/api/media/${encodeURIComponent(asset.id)}/preview`;
      const form = new FormData();
      form.append('thumbnail', optimized.thumbnail, 'thumbnail.webp');
      if (optimized.display) form.append('display', optimized.display, 'display.webp');
      // The optimized local files can render immediately; persistence completes quietly in the background.
      void fetch(endpoint, { method: 'POST', body: form }).catch(() => undefined);
      const thumbnail = URL.createObjectURL(optimized.thumbnail);
      const display = URL.createObjectURL(optimized.display || optimized.thumbnail);
      return { thumbnail, display };
    } catch {
      return null;
    }
  });
  variantBackfillQueue = task.catch(() => undefined);
  variantBackfills.set(asset.url, task);
  // Do not retain every original's decoded derivatives for an entire session.
  if (variantBackfills.size > 40) {
    const oldest = variantBackfills.keys().next().value!;
    const result = variantBackfills.get(oldest);
    variantBackfills.delete(oldest);
    void result?.then((urls) => { if (urls) window.setTimeout(() => { URL.revokeObjectURL(urls.thumbnail); URL.revokeObjectURL(urls.display); }, 60000); });
  }
  return task;
}

type RecoveredVideo = { source: string; poster?: string };
const videoRecoveries = new Map<string, Promise<RecoveredVideo | null>>();

function recoverLegacyVideo(asset: Asset) {
  const existing = videoRecoveries.get(asset.id);
  if (existing) return existing;
  const task = (async () => {
    try {
      const response = await fetch(asset.url, { cache: 'force-cache' });
      if (!response.ok) throw new Error('Video unavailable');
      const original = new File([await response.blob()], asset.fileName || `${asset.name}.mov`, {
        type: asset.mimeType || 'application/octet-stream',
      });
      const converted = await normalizeVideo(original, true);
      const optimized = await createOptimizedMedia(converted);
      const endpoint = `/contentpreview/api/media/${encodeURIComponent(asset.id)}/video`;
      const form = new FormData(); form.append('file', converted);
      if (optimized.thumbnail) form.append('thumbnail', optimized.thumbnail, 'thumbnail.webp');
      const saved = await fetch(endpoint, { method: 'POST', body: form });
      if (!saved.ok) throw new Error('Converted video could not be saved');
      return {
        source: URL.createObjectURL(converted),
        poster: optimized.thumbnail ? URL.createObjectURL(optimized.thumbnail) : undefined,
      };
    } catch {
      videoRecoveries.delete(asset.id);
      return null;
    }
  })();
  videoRecoveries.set(asset.id, task);
  return task;
}

function readPublishedSnapshot(publication?: Publication) {
  if (!publication) return null;
  try {
    const parsed = JSON.parse(publication.snapshot) as { positions?: (string | null)[]; assets?: (Asset & { publicPath?: string })[] };
    const positions = readStoredFeed(parsed.positions || []);
    const assets = (parsed.assets || []).map((asset) => ({
      ...asset,
      slides: Array.isArray(asset.slides) ? asset.slides : [],
      url: mediaUrl(asset),
    }));
    return { positions, assets };
  } catch { return null; }
}

const formats = ['Photo', 'Video', 'Reel', 'Carousel', 'Campaign'];
const categories = ['Ysabel Society', 'Asian', 'Italian', 'Bar', 'Events', 'Society', 'Other'];
const statuses = ['Concept', 'Selected', 'Editing', 'Approved', 'Scheduled', 'Published'];
const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function getBoardCalendar(name?: string, fallbackDate = calendarToday()) {
  const monthFromName = monthNames.findIndex((month) => (name || '').toLowerCase().includes(month.toLowerCase()));
  const yearFromName = Number((name || '').match(/\b(?:19|20|21|22)\d{2}\b/)?.[0]);
  const month = monthFromName >= 0 ? monthFromName : Number(fallbackDate.slice(5, 7)) - 1;
  const year = yearFromName || Number(fallbackDate.slice(0, 4));
  return { year, month };
}
const noteDateLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
const instagramProfile = {
  username: 'ysabelsociety',
  name: 'Ysabel Society',
  posts: '86',
  followers: '56K',
  following: '144',
  category: '📞 Italian & Asian Restaurant',
  reservations: '038705000 - 048705000',
  location: 'Marriott Hotel - Prishtina',
  website: 'ysabelsociety.com',
};

declare global {
  interface Document {
    modelContext?: {
      registerTool(tool: {
        name: string; title?: string; description: string; inputSchema: object;
        annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean };
        execute(input: unknown): unknown | Promise<unknown>;
      }, options?: { signal?: AbortSignal }): void | Promise<void>;
    };
  }
}

function BrandAvatar({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return <span className={'brand-avatar brand-avatar--' + size}><img src="/contentpreview-app/ysabel-instagram-profile.jpg" alt="Ysabel Society official Instagram profile" /></span>;
}

export function WorkspaceNavigation({ section, onNavigate, role = 'admin', unread = 0 }: { section: Section; onNavigate: (section: Section) => void; role?: UserRole; unread?: number }) {
  const groups = ['Content', 'Planning', 'Community', 'Workspace'] as const;
  const navItems: { label: string; value: Section; icon: typeof Grid3X3; mobileLabel?: string; group?: typeof groups[number] }[] = [
    { label: 'Instagram Grid', value: 'feed', icon: Grid3X3, mobileLabel: 'Grid' },
    { label: 'Instagram Stories', value: 'stories', icon: CirclePlay, mobileLabel: 'Stories' },
    { label: 'Media Library', value: 'media', icon: Images, group: 'Content' },
    { label: 'Occasions', value: 'occasions', icon: CalendarHeart, group: 'Planning' },
    { label: 'Notes', value: 'notes', icon: NotebookPen, group: 'Planning' },
    { label: 'Community Captions', value: 'captions', icon: MessageCircle, mobileLabel: 'Captions', group: 'Community' },
    { label: 'Calendar Plan', value: 'ereza', icon: CalendarDays, mobileLabel: 'Plan', group: 'Planning' },
    { label: 'Ereza Stories/ Reels', value: 'review', icon: Video, mobileLabel: 'Ereza Reels', group: 'Content' },
    { label: 'Reel Videos', value: 'reels', icon: Film, mobileLabel: 'Reels' },
    { label: 'Chat', value: 'chat', icon: MessagesSquare, mobileLabel: 'Chat' },
    { label: 'Archive', value: 'archive', icon: Archive, group: 'Workspace' },
    { label: 'Settings', value: 'settings', icon: Settings, group: 'Workspace' },
  ];
  const viewer = role !== 'admin';
  const available = navItems.filter(item => canOpenSection(role, item.value));
  const moreItems = viewer ? [] : available.filter(item => item.group);
  const moreActive = moreItems.some(item => item.value === section);
  const navigate = (value: Section) => {
    if (value === section) return;
    preloadSection(value);
    onNavigate(value);
  };

  return (
    <aside className={viewer ? 'rail rail--viewer' : 'rail'}>
      <div className="rail-brand"><BrandAvatar size="sm" /><span className="rail-brand-name">YSABEL<small>SOCIETY · CONTENT STUDIO</small></span></div>
      <nav className="rail-nav" aria-label="Workspace navigation">
        {available.map(({ label, mobileLabel, value, icon: Icon, group }) => (
          <button
            type="button"
            className={['rail-link', !viewer && group && 'rail-desktop-link', value === 'settings' && 'rail-settings', section === value && 'active'].filter(Boolean).join(' ')}
            key={value}
            onPointerEnter={() => preloadSection(value)}
            onFocus={() => preloadSection(value)}
            onClick={() => navigate(value)}
            aria-current={section === value ? 'page' : undefined}
            aria-label={value === 'chat' && unread ? `${label}, ${unread} unread messages` : label}
            title={label}
          >
            <span className="rail-icon"><Icon aria-hidden="true" />{value === 'chat' && unread > 0 && <span className="rail-chat-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}</span>
            <span className="rail-label">{label}</span>
            {mobileLabel && <span className="rail-mobile-label">{mobileLabel}</span>}
          </button>
        ))}
        {moreItems.length > 0 && <div className="rail-more">
          <DropdownMenu>
            <DropdownMenuTrigger type="button" className={moreActive ? 'rail-link active' : 'rail-link'} aria-label="More categories" aria-current={moreActive ? 'true' : undefined}>
              <span className="rail-icon"><MoreHorizontal aria-hidden="true" /></span>
              <span className="rail-mobile-label">More</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={12} className="rail-more-menu" aria-label="More categories">
              {groups.map(group => {
                const items = moreItems.filter(item => item.group === group);
                if (!items.length) return null;
                return <DropdownMenuGroup key={group}>
                  <DropdownMenuLabel>{group}</DropdownMenuLabel>
                  {items.map(({ label, value, icon: Icon }) => <DropdownMenuItem key={value}
                    aria-current={section === value ? 'page' : undefined} onPointerEnter={() => preloadSection(value)}
                    onFocus={() => preloadSection(value)} onClick={() => navigate(value)}>
                    <Icon aria-hidden="true" /><span>{label}</span>{section === value && <Check className="rail-more-check" aria-hidden="true" />}
                  </DropdownMenuItem>)}
                </DropdownMenuGroup>;
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>}
      </nav>
    </aside>
  );
}

const AssetVisual = memo(function AssetVisual({ asset, contain = false, original = false, defer = false, playback = 'manual', warmVideo = false }: { asset: Asset; contain?: boolean; original?: boolean; defer?: boolean; playback?: SlideVideoPlayback; warmVideo?: boolean }) {
  const { ref, visible } = useMediaVisibility(defer);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVideo = isVideoAsset(asset);
  const isBrand = asset.id.includes('mark') || asset.id.includes('wordmark');
  const preferredVideo = videoPlaybackSource(asset.url);
  const [videoSource, setVideoSource] = useState(preferredVideo);
  const [videoPoster, setVideoPoster] = useState(mediaVariantUrl(asset.url, 'thumbnail') || undefined);
  const [videoRecovering, setVideoRecovering] = useState(false);
  const [videoPlaybackBlocked, setVideoPlaybackBlocked] = useState(false);
  useEffect(() => {
    setVideoSource(preferredVideo);
    setVideoPoster(mediaVariantUrl(asset.url, 'thumbnail') || undefined);
    setVideoRecovering(false);
  }, [asset.url, preferredVideo]);
  useEffect(() => {
    const video = videoRef.current;
    setVideoPlaybackBlocked(false);
    if (video && isVideo && visible) return bindSlideVideoPlayback(video, playback, document, () => setVideoPlaybackBlocked(true));
  }, [isVideo, visible, videoSource, playback]);
  const style = original ? {
    objectPosition: 'center',
    transform: 'none',
  } : {
    objectPosition: asset.cropX + '% ' + asset.cropY + '%',
    transformOrigin: asset.cropX + '% ' + asset.cropY + '%',
    transform: 'scale(' + asset.cropZoom / 100 + ')',
  };
  const thumbnail = mediaVariantUrl(asset.url, 'thumbnail') || asset.url;
  const display = mediaVariantUrl(asset.url, 'display') || asset.url;
  const recover = () => thumbnail !== asset.url ? ensureMediaVariants(asset) : Promise.resolve(null);
  if (isVideo) return (
    <span ref={ref} className={'video-visual' + (videoRecovering ? ' is-converting' : '')}>
      {visible && <video
        ref={videoRef} data-grid-video data-slide-playback={playback} src={videoSource} poster={videoPoster} loop playsInline controls={contain}
        onPlay={event => { setVideoPlaybackBlocked(false); pauseOtherPreviewVideos(event.currentTarget); }}
        preload={contain || playback === 'active' ? 'auto' : warmVideo ? 'metadata' : 'none'}
        className={'asset-media' + (original ? ' asset-media--original' : '')} style={style}
        onError={event => {
          if (videoSource === preferredVideo && preferredVideo !== asset.url) { setVideoSource(asset.url); return; }
          if (event.currentTarget.error?.code !== MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED || videoRecovering || videoSource !== asset.url || asset.id.startsWith('local-') || !asset.url.startsWith('/contentpreview/api/media/')) return;
          setVideoRecovering(true);
          void recoverLegacyVideo(asset).then((recovered) => {
            if (recovered) { setVideoSource(recovered.source); setVideoPoster(recovered.poster); }
            setVideoRecovering(false);
          });
        }}
      />}
      {videoRecovering && <span className="video-converting"><span />Preparing video</span>}
      {videoPlaybackBlocked && <button type="button" className="video-sound-prompt" onPointerDown={event => event.stopPropagation()} onClick={event => {
        event.preventDefault(); event.stopPropagation();
        if (videoRef.current) void playVideoWithSound(videoRef.current).catch(() => setVideoPlaybackBlocked(true));
      }}><Volume2 /><span>Play with sound</span></button>}
    </span>
  );
  return (
    <span ref={ref} className={'asset-visual ' + (isBrand ? 'asset-visual--brand ' : '') + (original ? 'asset-visual--original' : '')}>
      {visible && (contain
        ? <ProgressiveImage key={asset.url} thumbnail={thumbnail} display={display} alt={asset.name} style={style} recover={recover} />
        : <MediaThumbnail key={asset.url} thumbnail={thumbnail} fallback={display} alt={asset.name} style={style} recover={async () => (await recover())?.thumbnail || null} />)}
    </span>
  );
});

const CarouselVisual = memo(function CarouselVisual({ asset, assets, contain = false, defer = false, framing = false, reordering = false, instanceKey = asset.id, assetIndex, onActiveSlide, startSlide }: { asset: Asset; assets: Asset[]; contain?: boolean; defer?: boolean; framing?: boolean; reordering?: boolean; instanceKey?: string; assetIndex?: ReadonlyMap<string, Asset>; onActiveSlide?: (postId: string, id: string) => void; startSlide?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; startScroll: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const byId = useMemo(() => assetIndex || new Map(assets.map((item) => [item.id, item])), [assetIndex, assets]);
  const slides = useMemo(() => [asset, ...(asset.slides || []).map((id) => byId.get(id)).filter(Boolean) as Asset[]], [asset, byId]);
  const [active, setActive] = useState(() => Math.max(0, slides.findIndex(slide => slide.id === startSlide)));
  const activeRef = useRef(active);
  activeRef.current = active;
  const [hasNavigated, setHasNavigated] = useState(false);

  useEffect(() => { if (active >= slides.length) setActive(Math.max(0, slides.length - 1)); }, [active, slides.length]);
  const activeId = slides[active]?.id || asset.id;
  useEffect(() => { onActiveSlide?.(instanceKey, activeId); }, [instanceKey, activeId, onActiveSlide]);
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    // Keep the same slide when the device, view or library width changes.
    const observer = new ResizeObserver(() => { node.scrollLeft = activeRef.current * node.clientWidth; });
    observer.observe(node);
    return () => observer.disconnect();
  }, [slides.length]);

  const activate = (index: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, index));
    if (next !== active) { setActive(next); setHasNavigated(true); }
  };

  const settle = () => {
    const node = frame.current;
    if (!node?.clientWidth) return;
    const index = Math.max(0, Math.min(slides.length - 1, Math.round(node.scrollLeft / node.clientWidth)));
    node.scrollTo({ left: index * node.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    activate(index);
  };

  const goTo = (index: number) => {
    const node = frame.current;
    if (!node?.clientWidth) return;
    const next = Math.max(0, Math.min(slides.length - 1, index));
    node.scrollTo({ left: next * node.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // onScroll activates the slide actually in view, not the target while the
    // old slide is still passing through a smooth-scroll transition.
  };

  if (asset.format !== 'Carousel' || slides.length < 2) return <AssetVisual asset={asset} contain={contain} defer={defer} />;
  return (
    <span className={'carousel-visual' + (contain ? ' carousel-visual--contain' : '')}>
      <span
        className="carousel-track" ref={frame}
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          // In Edit / Move mode the parent owns this gesture for the whole post.
          if (framing || reordering) return;
          if (!event.isPrimary) return;
          event.stopPropagation();
          if ((event.target as HTMLElement).closest('video[controls]')) return;
          // Native touch scrolling preserves inertia and vertical page scrolling.
          if (event.pointerType !== 'mouse') return;
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          suppressClick.current = false;
          event.currentTarget.style.scrollSnapType = 'none';
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, startX: event.clientX, startScroll: event.currentTarget.scrollLeft, moved: false };
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (!current || current.pointerId !== event.pointerId) return;
          const distance = event.clientX - current.startX;
          if (Math.abs(distance) > 4) { current.moved = true; suppressClick.current = true; }
          if (current.moved) { event.preventDefault(); event.currentTarget.scrollLeft = current.startScroll - distance; }
        }}
        onPointerUp={(event) => {
          if (drag.current?.pointerId !== event.pointerId) return;
          drag.current = null; event.currentTarget.style.scrollSnapType = ''; settle();
          window.setTimeout(() => { suppressClick.current = false; }, 0);
        }}
        onPointerCancel={(event) => { if (drag.current?.pointerId !== event.pointerId) return; drag.current = null; event.currentTarget.style.scrollSnapType = ''; settle(); }}
        onScroll={(event) => { if (event.currentTarget.clientWidth) activate(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth)); }}
        onClick={(event) => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); } }}
      >
        {slides.map((slide, index) => {
          const warmVideo = contain && index === active + 1 && isVideoAsset(slide);
          return <span className="carousel-slide" data-active-slide={index === active} data-slide-id={slide.id} key={slide.id + '-' + index}>
            {Math.abs(index - active) <= 1 && <AssetVisual asset={slide} contain={contain && index === active} defer={!warmVideo && (defer || index !== active)}
              warmVideo={warmVideo} playback={index !== active ? 'inactive' : hasNavigated ? 'active' : 'manual'} />}
          </span>;
        })}
      </span>
      <span className="carousel-navigation" onPointerDown={event => event.stopPropagation()}>
        <button className="carousel-control carousel-control--previous" type="button" aria-label="Previous slide" disabled={active === 0} onClick={(event) => { event.stopPropagation(); goTo(active - 1); }}><ChevronLeft /></button>
        <button className="carousel-control carousel-control--next" type="button" aria-label="Next slide" disabled={active === slides.length - 1} onClick={(event) => { event.stopPropagation(); goTo(active + 1); }}><ChevronRight /></button>
      </span>
      <span className="carousel-position">{active + 1} / {slides.length}</span>
      <span className="carousel-progress" aria-hidden="true"><i style={{ width: `${((active + 1) / slides.length) * 100}%` }} /></span>
    </span>
  );
});

function InlineVideoControl() {
  const control = useRef<HTMLSpanElement>(null);
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const root = control.current?.parentElement;
    if (!root) return;
    const sync = () => {
      const video = currentGridVideo(root);
      setAvailable(Boolean(video)); setPlaying(Boolean(video && !video.paused));
      setMuted(Boolean(video && (video.muted || video.volume === 0)));
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-slide-playback'] });
    const events = ['play', 'pause', 'ended', 'emptied', 'volumechange'];
    events.forEach(event => root.addEventListener(event, sync, true));
    sync();
    return () => { observer.disconnect(); events.forEach(event => root.removeEventListener(event, sync, true)); };
  }, []);
  return (
    <span ref={control} className={'tile-video-controls' + (available ? ' is-available' : '')} style={available ? undefined : { display: 'none' }}>
    <button
      className="tile-video-control" type="button" aria-label={playing ? 'Pause video in grid' : 'Play video in grid'}
      title={playing ? 'Pause video' : 'Play with sound'}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.preventDefault(); event.stopPropagation();
        const video = currentGridVideo(control.current?.parentElement || null);
        if (!video) return;
        if (video.paused) void playVideoWithSound(video).catch(() => undefined);
        else video.pause();
      }}
    >{playing ? <Pause /> : <Play fill="currentColor" />}</button>
    <button className="tile-video-control" type="button" aria-label={muted ? 'Unmute video in grid' : 'Mute video in grid'} title={muted ? 'Turn sound on' : 'Turn sound off'} onPointerDown={event => event.stopPropagation()} onClick={event => {
      event.preventDefault(); event.stopPropagation();
      const video = currentGridVideo(control.current?.parentElement || null);
      if (!video) return;
      if (muted) void playVideoWithSound(video).catch(() => undefined);
      else video.muted = true;
    }}>{muted ? <VolumeX /> : <Volume2 />}</button>
    </span>
  );
}

function clearDropHighlight() {
  document.querySelectorAll('.feed-tile-wrap.is-drop-target').forEach((node) => node.classList.remove('is-drop-target'));
}

function highlightDrop(node: Element | null) {
  const tile = node?.closest('.feed-tile-wrap') || null;
  if (tile?.classList.contains('is-drop-target')) return;
  clearDropHighlight();
  tile?.classList.add('is-drop-target');
}

type FeedGridProps = {
  viewer?: boolean;
  positions: (string | null)[]; assets: Asset[]; edit: boolean; scale?: 'phone' | 'desktop' | 'large' | 'mini';
  grayscale?: boolean; colorRhythm?: boolean; similarity?: boolean; exchangeFirst: number | null;
  dropTarget?: number | null;
  onTile: (index: number, asset: Asset | null, slideId?: string) => void; onDragStart: (source: DragSource) => void;
  onReply?: (asset: Asset, anchor?: ChatAnchor) => void;
  onDragEnd: () => void;
  onPointerStart: (source: DragSource, pointer: { pointerId: number; x: number; y: number }) => void;
  onDrop: (index: number) => void; onDelete: (index: number) => void; onCrop: (asset: Asset) => void;
};

export function FeedGrid({
  positions, assets, edit, viewer = false, scale = 'phone', grayscale, colorRhythm, similarity, exchangeFirst,
  dropTarget, onTile, onReply, onDragStart, onDragEnd, onPointerStart, onDrop, onDelete, onCrop,
}: FeedGridProps) {
  const byId = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const cropDrag = useRef<{ pointerId: number; index: number; asset: Asset; latest: Asset; image: HTMLImageElement; startX: number; startY: number; width: number; height: number; renderedWidth: number; renderedHeight: number; moved: boolean } | null>(null);
  const suppressTileClick = useRef<number | null>(null);
  const prefetchTimer = useRef<number | undefined>(undefined);
  const [frameId, setFrameId] = useState<string | null>(null);
  const [swipeId, setSwipeId] = useState<string | null>(null);
  const [activeSlides, setActiveSlides] = useState<Record<string, string>>({});
  const rememberActiveSlide = useCallback((postId: string, slideId: string) => {
    setActiveSlides(current => current[postId] === slideId ? current : { ...current, [postId]: slideId });
  }, []);
  const positionKey = positions.join('|');
  useEffect(() => { setFrameId(null); setSwipeId(null); }, [edit, positionKey]);
  const gridRef = useRef<HTMLDivElement>(null);
  const previousRects = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const nextRects = new Map<string, DOMRect>();
    gridRef.current?.querySelectorAll<HTMLElement>('.feed-tile').forEach((node, index) => {
      const id = positions[index];
      if (!id) return;
      const rect = node.getBoundingClientRect();
      const previous = previousRects.current.get(id);
      if (previous && edit && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const x = previous.left - rect.left, y = previous.top - rect.top;
        if (x || y) node.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }], { duration: 200, easing: 'ease-out' });
      }
      nextRects.set(id, rect);
    });
    previousRects.current = nextRects;
  }, [positions, edit]);
  useEffect(() => () => window.clearTimeout(prefetchTimer.current), []);

  const beginCrop = (event: ReactPointerEvent<HTMLDivElement>, index: number, asset: Asset) => {
    if (!edit || isVideoAsset(asset)) return;
    // A second finger belongs to native pinch zoom, not a new crop gesture.
    if (!event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const image = event.currentTarget.querySelector<HTMLImageElement>('[data-active-slide="true"] img.asset-media') || event.currentTarget.querySelector<HTMLImageElement>('img.asset-media');
    if (!image?.naturalWidth || !image.naturalHeight) return;
    const rendered = coverSize(rect.width, rect.height, image.naturalWidth, image.naturalHeight);
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDrag.current = { pointerId: event.pointerId, index, asset, latest: asset, image, startX: event.clientX, startY: event.clientY, width: rect.width, height: rect.height, renderedWidth: rendered.width, renderedHeight: rendered.height, moved: false };
  };

  const moveCrop = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = cropDrag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - current.startX;
    const deltaY = event.clientY - current.startY;
    if (!current.moved && Math.hypot(deltaX, deltaY) < 4) return;
    current.moved = true; event.preventDefault();
    current.latest = { ...current.asset,
      cropX: dragCropPosition(current.asset.cropX, deltaX, current.width, current.renderedWidth, current.asset.cropZoom),
      cropY: dragCropPosition(current.asset.cropY, deltaY, current.height, current.renderedHeight, current.asset.cropZoom),
    };
    // Frame locally during the gesture; commit once on release, not per pixel.
    current.image.style.objectPosition = current.image.style.transformOrigin = `${current.latest.cropX}% ${current.latest.cropY}%`;
  };

  const endCrop = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = cropDrag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved) {
      if (event.type === 'pointercancel') {
        current.image.style.objectPosition = current.image.style.transformOrigin = `${current.asset.cropX}% ${current.asset.cropY}%`;
      } else onCrop(current.latest);
      suppressTileClick.current = current.index;
      window.setTimeout(() => { if (suppressTileClick.current === current.index) suppressTileClick.current = null; }, 0);
    }
    cropDrag.current = null;
  };

  return (
    <div ref={gridRef} className={'feed-grid feed-grid--' + scale + (grayscale ? ' is-grayscale' : '')}>
      {positions.slice(0, FEED_SIZE).map((id, index) => {
        const asset = id ? byId.get(id) || null : null;
        const isCarousel = Boolean(asset?.format === 'Carousel' && asset.slides?.length);
        const instanceKey = `${index}:${id}`;
        const activeSlideId = activeSlides[instanceKey];
        const visibleAsset = asset && isCarousel && activeSlideId && asset.slides.includes(activeSlideId) ? byId.get(activeSlideId) || asset : asset;
        const framing = Boolean(edit && asset && frameId === instanceKey);
        const swiping = Boolean(edit && isCarousel && !framing && swipeId === instanceKey);
        const similar = similarity && index > 0 && id && positions[index - 1] === id;
        return (
          <div className={'feed-tile-wrap' + (dropTarget === index ? ' is-drop-target' : '')} key={index} data-feed-index={index}>
            <div
              className={'feed-tile ' + (asset ? 'feed-tile--filled' : 'feed-tile--empty') + (edit && asset ? (framing ? ' is-crop-editable' : swiping ? ' is-carousel-interactive' : ' is-post-draggable') : '') + (exchangeFirst === index ? ' is-exchange-selected' : '')}
              role={!asset && viewer ? 'img' : 'button'} tabIndex={!asset && viewer ? -1 : 0}
              onKeyDown={event => { if (event.target !== event.currentTarget || framing) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onTile(index, asset, activeSlideId); } }}
              onDragStart={(event) => { if (edit) event.preventDefault(); }}
              onPointerDown={(event) => {
                if (!edit || !asset || !event.isPrimary || event.button !== 0) return;
                if (framing && visibleAsset) { beginCrop(event, index, visibleAsset); return; }
                if (swiping) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                onPointerStart({ type: 'grid', index }, { pointerId: event.pointerId, x: event.clientX, y: event.clientY });
              }}
              onPointerMove={moveCrop}
              onPointerUp={endCrop}
              onPointerCancel={endCrop}
              onPointerEnter={() => { if (!edit && asset && !isVideoAsset(asset)) { const source = mediaVariantUrl(asset.url, 'display'); if (source) prefetchTimer.current = window.setTimeout(() => { void loadPreview(source, true).catch(() => undefined); }, 180); } }}
              onPointerLeave={() => window.clearTimeout(prefetchTimer.current)}
              onDragOver={(event) => { if (edit) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; highlightDrop(event.currentTarget); } }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) clearDropHighlight(); }}
              onDrop={(event) => { event.preventDefault(); clearDropHighlight(); if (edit) onDrop(index); }}
              onClick={() => { if (framing) return; if (suppressTileClick.current === index) { suppressTileClick.current = null; return; } onTile(index, asset, activeSlideId); }}
              aria-label={asset ? 'Open position ' + (index + 1) + ': ' + asset.name : (viewer ? 'Empty position ' : 'Add media to position ') + (index + 1)}
            >
              {asset ? <CarouselVisual key={asset.id} asset={asset} assets={assets} assetIndex={byId} defer={index >= 6} framing={framing} reordering={edit && !swiping} instanceKey={instanceKey} onActiveSlide={rememberActiveSlide} /> : !viewer && <span className="empty-add"><Plus /><small>Add media</small></span>}
              {edit && <span className="position-number">{String(index + 1).padStart(2, '0')}</span>}
              {asset && isVideoAsset(asset) && <Video className="video-mark" />}
              {similar && <span className="similarity-note">Similar composition</span>}
              {edit && asset && <span className="crop-drag-hint"><Move />{framing ? 'Drag image to frame' : swiping ? 'Swipe to browse slides' : 'Drag to move post'}</span>}
            </div>
            {asset && (isVideoAsset(asset) || isCarousel) && <InlineVideoControl />}
            {asset && !edit && onReply && <PreviewReplyButton label={`Reply to post ${index + 1}`} onClick={() => {
              const stage = gridRef.current?.querySelector(`[data-feed-index="${index}"]`) ?? null;
              const atMs = chatFrame(currentGridVideo(stage));
              onReply(asset, activeSlideId || atMs !== undefined ? { slideId: activeSlideId, atMs } : undefined);
            }} />}
            {edit && isCarousel && !framing && <button className="tile-swipe-toggle" type="button" aria-label={swiping ? 'Move whole carousel post' : 'Swipe slides in grid'} aria-pressed={swiping} onPointerDown={event => event.stopPropagation()} onClick={() => setSwipeId(swiping ? null : instanceKey)}>{swiping ? <>Move<span className="swipe-toggle-post"> post</span></> : 'Swipe'}</button>}
            {edit && asset && visibleAsset && (!isVideoAsset(visibleAsset) || framing) && <button className="tile-frame-toggle" type="button" aria-label={framing ? 'Finish framing photo' : 'Adjust photo framing'} aria-pressed={framing} onClick={() => setFrameId(framing ? null : instanceKey)}>{framing ? 'Done' : 'Frame'}</button>}
            {framing && visibleAsset && !isVideoAsset(visibleAsset) && <div className="tile-crop-zoom" aria-label="Visible slide zoom">
              <button type="button" aria-label="Zoom out visible photo" disabled={visibleAsset.cropZoom <= 100} onClick={() => onCrop({ ...visibleAsset, cropZoom: Math.max(100, visibleAsset.cropZoom - 10) })}>−</button>
              <span>{visibleAsset.cropZoom}%</span>
              <button type="button" aria-label="Zoom in visible photo" disabled={visibleAsset.cropZoom >= 200} onClick={() => onCrop({ ...visibleAsset, cropZoom: Math.min(200, visibleAsset.cropZoom + 10) })}>+</button>
            </div>}
            {edit && asset && <button className="tile-drag-handle" type="button" aria-label={'Drag post at position ' + (index + 1) + ' to swap it'} title="Drag whole post" onDragStart={event => event.preventDefault()} onPointerDown={(event) => {
              event.stopPropagation();
              if (!event.isPrimary || event.button !== 0) return;
              event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
              onPointerStart({ type: 'grid', index }, { pointerId: event.pointerId, x: event.clientX, y: event.clientY });
            }}><Move /></button>}
            {edit && asset && <button className="tile-delete" type="button" aria-label={'Remove position ' + (index + 1)} title="Remove from feed" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onDelete(index); }}><Trash2 /></button>}
            {colorRhythm && asset && <div className="tile-palette">{asset.palette.split(',').map((color) => <i key={color} style={{ background: color }} />)}</div>}
          </div>
        );
      })}
    </div>
  );
}

function ProfileContent({ compact = false, viewer = false }: { compact?: boolean; viewer?: boolean }) {
  return (
    <section className={compact ? 'profile-block profile-block--compact' : 'profile-block'}>
      <div className="profile-line">
        <BrandAvatar size={compact ? 'lg' : 'xl'} />
        <div className="profile-stats">
          <span><strong>{instagramProfile.posts}</strong><small>posts</small></span>
          <span><strong>{instagramProfile.followers}</strong><small>followers</small></span>
          <span><strong>{instagramProfile.following}</strong><small>following</small></span>
        </div>
      </div>
      <div className="profile-copy">
        <strong>{instagramProfile.name}</strong><span>{instagramProfile.category}</span>
        <p>Reservations: {instagramProfile.reservations}<br />📍 {instagramProfile.location}</p>
        <b className="profile-link">{instagramProfile.website}</b>
      </div>
      <div className="profile-actions"><button>{viewer ? 'Follow' : 'Edit profile'}</button><button>{viewer ? 'Message' : 'Share profile'}</button>{!viewer && <button>+</button>}</div>
    </section>
  );
}

function MobilePreview(props: FeedGridProps) {
  return (
    <div className="phone-wrap">
      <div className="device">
        <div className="instagram-screen">
          <div className="status-bar"><span>9:41</span><span className="island" /><span>5G&nbsp; ◒</span></div>
          <header className="ig-mobile-header"><span className="ig-user">{instagramProfile.username}</span><ChevronDown /><span className="header-spacer" /><MoreHorizontal /></header>
          <ProfileContent compact viewer={props.viewer} />
          <nav className="ig-tabs" aria-label="Profile content"><Grid3X3 /><Play /><Images /></nav>
          <FeedGrid {...props} scale="phone" colorRhythm={false} />
        </div>
      </div>
      <p className="device-label"><ChevronDown />Scroll inside the phone to see all {FEED_SIZE} posts</p>
    </div>
  );
}

function DesktopPreview(props: FeedGridProps) {
  const nav = [Home, Search, Compass, Play, MessageCircle, Heart, Plus, UserRound];
  return (
    <div className="desktop-instagram">
      <aside className="desktop-ig-nav">
        <span className="ig-script">Instagram</span>
        {nav.map((Icon, i) => <button key={i} aria-label={'Instagram navigation ' + (i + 1)}><Icon /><span>{['Home','Search','Explore','Reels','Messages','Notifications','Create','Profile'][i]}</span></button>)}
        <button className="ig-more"><Menu /><span>More</span></button>
      </aside>
      <div className="desktop-ig-main">
        <div className="desktop-profile">
          <BrandAvatar size="xl" />
          <div>
            <div className="desktop-profile-title"><strong>{instagramProfile.username}</strong><button>{props.viewer ? 'Follow' : 'Edit profile'}</button><button>{props.viewer ? 'Message' : 'View archive'}</button><MoreHorizontal /></div>
            <div className="desktop-stats"><span><strong>{instagramProfile.posts}</strong> posts</span><span><strong>{instagramProfile.followers}</strong> followers</span><span><strong>{instagramProfile.following}</strong> following</span></div>
            <div className="desktop-bio"><strong>{instagramProfile.name}</strong><span>{instagramProfile.category}</span><p>Reservations: {instagramProfile.reservations}<br />📍 {instagramProfile.location}</p><b>{instagramProfile.website}</b></div>
          </div>
        </div>
        <div className="desktop-tabs"><span><Grid3X3 />Posts</span><span><Play />Reels</span><span><Images />Tagged</span></div>
        <FeedGrid {...props} scale="desktop" colorRhythm={false} />
      </div>
    </div>
  );
}

function GridPreview(props: FeedGridProps) {
  return <div className="grid-only"><div className="grid-only-title"><span>September direction</span><small>3 columns · {FEED_SIZE} positions</small></div><FeedGrid {...props} scale="large" /></div>;
}

function CarouselEditor({ asset, assets, onChange, onAddSlides, onReplaceCover, selectedId, onSelect }: {
  asset: Asset; assets: Asset[]; onChange: (asset: Asset) => void; onAddSlides: () => void;
  selectedId: string; onSelect: (id: string) => void; onReplaceCover: () => void;
}) {
  const slideIds = asset.slides || [];
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySelection, setLibrarySelection] = useState<string[]>([]);
  const remainingCapacity = Math.max(0, 39 - slideIds.length);
  const byId = new Map(assets.map(item => [item.id, item]));
  const availableLibraryAssets = assets.filter(item => item.id !== asset.id && !slideIds.includes(item.id) && !item.archived);
  const toggleLibraryAsset = (id: string) => {
    setLibrarySelection(current => current.includes(id) ? current.filter(item => item !== id)
      : current.length < remainingCapacity ? [...current, id] : current);
  };
  const addLibrarySlides = () => {
    if (!librarySelection.length) return;
    onChange({ ...asset, format: 'Carousel', slides: [...slideIds, ...librarySelection].slice(0, 39) });
    setLibrarySelection([]); setLibraryOpen(false);
  };
  return <div className="carousel-editor">
    <div className="carousel-editor-heading">
      <div><span className="panel-kicker">The sequence</span><h3>Your post, slide by slide <small>{1 + slideIds.length} / 40</small></h3></div>
      <div className="carousel-add-actions">
        <Button type="button" variant="outline" onClick={() => { setLibrarySelection([]); setLibraryOpen(true); }} disabled={!remainingCapacity}><Images />Media Library</Button>
        <Button type="button" variant="outline" onClick={onAddSlides} disabled={!remainingCapacity}><Upload />Upload files</Button>
      </div>
    </div>
    <SlideSequence
      items={[{ id: asset.id, name: asset.name }, ...slideIds.map(id => ({ id, name: byId.get(id)?.name || 'Media unavailable' }))]}
      selectedId={selectedId} onSelect={onSelect}
      onReplaceCover={onReplaceCover}
      onReorder={ids => onChange({ ...asset, format: 'Carousel', slides: ids.slice(1) })}
      onRemove={id => onChange({ ...asset, slides: slideIds.filter(slideId => slideId !== id) })}
      renderMedia={id => { const slide = id === asset.id ? asset : byId.get(id); return slide ? <AssetVisual asset={slide} defer /> : <span>Media unavailable</span>; }}
    />
    <Dialog open={libraryOpen} onOpenChange={(open) => { setLibraryOpen(open); if (!open) setLibrarySelection([]); }}>
      <DialogContent className="carousel-library-dialog">
        <DialogHeader><DialogTitle>Add slides from Media Library</DialogTitle><DialogDescription>Select multiple existing assets, then add them together to this post.</DialogDescription></DialogHeader>
        <div className="carousel-library-meta"><span>{librarySelection.length} selected</span><span>{remainingCapacity} spaces available</span></div>
        <div className="carousel-library-grid">{availableLibraryAssets.length ? availableLibraryAssets.map((item) => {
          const selected = librarySelection.includes(item.id);
          return <button key={item.id} type="button" className={selected ? 'selected' : ''} onClick={() => toggleLibraryAsset(item.id)} aria-pressed={selected}>
            <span className="carousel-library-thumb"><AssetVisual asset={item} />{selected && <i><Check /></i>}</span>
            <span><strong>{item.name}</strong><small>{item.format} · {item.category}</small></span>
          </button>;
        }) : <div className="carousel-library-empty"><Images /><p>No additional Media Library assets are available for this post.</p></div>}</div>
        <DialogFooter><Button variant="outline" onClick={() => setLibraryOpen(false)}>Cancel</Button><Button onClick={addLibrarySlides} disabled={!librarySelection.length}>Add {librarySelection.length || ''} slide{librarySelection.length === 1 ? '' : 's'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}

export function Inspector({ asset, assets, onChange, onClose, onRemove, onDuplicate, onReplace, onChooseCover, onAddSlides, initialCoverPicker = false }: {
  asset: Asset | null; assets: Asset[]; onChange: (asset: Asset) => void; onClose: () => void; onRemove: () => void;
  onDuplicate: () => void; onReplace: () => void; onChooseCover?: (id: string) => Promise<void>; onAddSlides: () => void; initialCoverPicker?: boolean;
}) {
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  useEffect(() => { setSelectedSlideId(null); setCoverPickerOpen(Boolean(asset) && initialCoverPicker); }, [asset?.id, initialCoverPicker]);
  if (!asset) return null;
  const sequence = [asset, ...(asset.slides || []).map(id => assets.find(item => item.id === id)).filter(Boolean) as Asset[]];
  const selectedSlide = sequence.find(item => item.id === selectedSlideId) || asset;
  const selectedIndex = sequence.indexOf(selectedSlide);
  const update = (field: keyof Asset, value: Asset[keyof Asset]) => onChange({ ...asset, [field]: value });
  const crop = (field: keyof Asset, value: number) => onChange({ ...selectedSlide, [field]: value });
  return (
    <Sheet open={Boolean(asset)} onOpenChange={open => !open && onClose()}>
      <SheetContent className="inspector-sheet" showCloseButton>
        <SheetHeader className="inspector-header">
          <p className="panel-kicker">Post studio</p><SheetTitle>{asset.name}</SheetTitle>
          <SheetDescription>Arrange your story. Select a slide to see it larger. Changes save automatically.</SheetDescription>
        </SheetHeader>
        <div className="inspector-scroll">
          <CarouselEditor key={asset.id} asset={asset} assets={assets} onChange={onChange} onAddSlides={onAddSlides} onReplaceCover={() => setCoverPickerOpen(true)} selectedId={selectedSlide.id} onSelect={setSelectedSlideId} />
          <div className="inspector-layout">
            <section className="inspector-stage" aria-label="Selected slide preview">
              <div className="inspector-preview-meta"><span>Slide {String(selectedIndex + 1).padStart(2, '0')} <small>/ {sequence.length}</small></span><div><Button variant="ghost" size="icon-sm" aria-label="Preview previous slide" disabled={selectedIndex === 0} onClick={() => setSelectedSlideId(sequence[selectedIndex - 1].id)}><ChevronLeft /></Button><Button variant="ghost" size="icon-sm" aria-label="Preview next slide" disabled={selectedIndex === sequence.length - 1} onClick={() => setSelectedSlideId(sequence[selectedIndex + 1].id)}><ChevronRight /></Button></div></div>
              <div className="inspector-preview"><AssetVisual key={selectedSlide.id} asset={selectedSlide} contain playback={selectedSlideId ? 'active' : 'manual'} /></div>
              <p className="inspector-file-info">{selectedSlide.fileName} · {selectedSlide.fileSize ? Math.max(0.1, selectedSlide.fileSize / 1024 / 1024).toFixed(1) + ' MB' : 'Preview'}</p>
              <details className="inspector-optional inspector-framing" key={selectedSlide.id}>
                <summary><SlidersHorizontal />Adjust this slide’s framing<ChevronDown /></summary>
                <div className="crop-section">
                  <div className="crop-heading"><span>Framing</span><button onClick={() => onChange({ ...selectedSlide, cropZoom: 100, cropX: 50, cropY: 50 })}><RotateCcw />Reset</button></div>
                  <label>Zoom <strong>{selectedSlide.cropZoom}%</strong><Slider min={100} max={180} value={[selectedSlide.cropZoom]} onValueChange={value => crop('cropZoom', Number(Array.isArray(value) ? value[0] : value))} /></label>
                  <label>Horizontal <strong>{selectedSlide.cropX}</strong><Slider min={0} max={100} value={[selectedSlide.cropX]} onValueChange={value => crop('cropX', Number(Array.isArray(value) ? value[0] : value))} /></label>
                  <label>Vertical <strong>{selectedSlide.cropY}</strong><Slider min={0} max={100} value={[selectedSlide.cropY]} onValueChange={value => crop('cropY', Number(Array.isArray(value) ? value[0] : value))} /></label>
                </div>
              </details>
            </section>
            <section className="inspector-details" aria-label="Post details">
              <div className="inspector-section-title"><span className="panel-kicker">The details</span><h3>Words & direction</h3></div>
              <label>Internal content name<Input value={asset.name} onChange={e => update('name', e.target.value)} /></label>
              <div className="inspector-two">
                <label>Format<Select value={asset.format} onValueChange={value => update('format', String(value))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{formats.map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></label>
                <label>Category<Select value={asset.category} onValueChange={value => update('category', String(value))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{categories.map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></label>
              </div>
              <label>Caption<Textarea value={asset.caption} onChange={e => update('caption', e.target.value)} placeholder="Write the future caption…" /></label>
              <details className="inspector-optional">
                <summary><NotebookPen />Scheduling & internal notes<ChevronDown /></summary>
                <div className="inspector-optional-body">
                  <div className="inspector-two">
                    <label>Status<Select value={asset.status} onValueChange={value => update('status', String(value))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{statuses.map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></label>
                    <label>Planned date<Input type="date" value={asset.plannedDate || ''} onChange={e => update('plannedDate', e.target.value)} /></label>
                  </div>
                  <label>Internal notes<Textarea value={asset.notes} onChange={e => update('notes', e.target.value)} placeholder="Art direction notes…" /></label>
                </div>
              </details>
              <div className="inspector-actions"><Button variant="outline" onClick={() => setCoverPickerOpen(true)}><Images />Change cover</Button><Button variant="outline" onClick={onDuplicate}><Copy />Duplicate post</Button><Button variant="ghost" onClick={onRemove}><Trash2 />Remove from feed</Button></div>
            </section>
          </div>
        </div>
        {coverPickerOpen && <CoverPicker items={assets.filter(item => item.id !== asset.id)} slideIds={asset.slides || []} onClose={() => setCoverPickerOpen(false)} onUpload={onReplace} onChoose={onChooseCover || (async () => { throw new Error('Choose Upload new cover.'); })} renderMedia={id => { const item = assets.find(media => media.id === id); return item ? <AssetVisual asset={item} defer /> : null; }} />}
      </SheetContent>
    </Sheet>
  );
}
export default function YsabelWorkspace() {
  const [workspaceLoader] = useState(() => createWorkspaceLoader<WorkspaceData>());
  const [authState, setAuthState] = useState<'checking' | 'login' | 'ready'>('checking');
  const [logoutError, setLogoutError] = useState('');
  const logoutInFlight = useRef(false);
  const [connectionError, setConnectionError] = useState('');
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [authToken, setAuthToken] = useState('');
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const canEdit = userRole === 'admin';
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginFocused, setLoginFocused] = useState(false);
  const [loginEntering, setLoginEntering] = useState(false);
  const loginRequestInFlight = useRef(false);
  const { view, setView, mobile: mobilePreviewOnly } = usePreviewView();
  const entryDuration = mobilePreviewOnly ? 180 : LOGIN_SCENE.entry.durationMs;
  useEffect(() => {
    if (!loginEntering) return;
    if (authState === 'login') { setLoginEntering(false); return; }
    if (!workspaceReady) return;
    const finish = () => setLoginEntering(false);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(finish, reduced || document.hidden ? 0 : entryDuration);
    const visibility = () => { if (document.hidden) finish(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); };
  }, [loginEntering, workspaceReady, authState, entryDuration]);
  const [section, setSection] = useState<Section>('feed');
  const [chatPeer, setChatPeer] = useState<ChatPeer>('team');
  const [postReply, setPostReply] = useState<ContentRef | null>(null);
  const [postStart, setPostStart] = useState<ChatAnchor>();
  const postMedia = useRef<HTMLDivElement>(null);
  const [chatTarget, setChatTarget] = useState<ContentRef | null>(null);
  const chatAlerts = useChatAlerts(authToken, userRole === 'captions' ? null : userRole, section === 'chat' ? chatPeer : null);
  const unreadChat = Object.values(chatAlerts.unread).reduce((sum, count) => sum + count, 0);
  const [chatOpenError, setChatOpenError] = useState('');
  const clearChatTarget = useCallback(() => setChatTarget(null), []);
  const [storiesOpened, setStoriesOpened] = useState(false);
  const [erezaOpened, setErezaOpened] = useState(false);
  const [reviewOpened, setReviewOpened] = useState(false);
  const [reelsOpened, setReelsOpened] = useState(false);
  const [editRequested, setEdit] = useState(false);
  const edit = canEdit && editRequested;
  const [presentation, setPresentation] = useState(false);
  const [artDirection, setArtDirection] = useState(false);
  const [grayscale, setGrayscale] = useState(false);
  const [colorRhythm, setColorRhythm] = useState(false);
  const [similarity, setSimilarity] = useState(true);
  const [rearrangeMode, setRearrangeMode] = useState<RearrangeMode>('swap');
  const [exchangeMode, setExchangeMode] = useState(false);
  const [exchangeFirst, setExchangeFirst] = useState<number | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [activeBoardId, setActiveBoardId] = useState('board-september-2026');
  const latestActiveBoardId = useRef(activeBoardId); latestActiveBoardId.current = activeBoardId;
  const [defaultBoardId, setDefaultBoardId] = useState<string | null>(null);
  const [monthsOpen, setMonthsOpen] = useState(false);
  const [monthYear, setMonthYear] = useState(new Date().getFullYear());
  const [monthBusy, setMonthBusy] = useState(false);
  const [monthMessage, setMonthMessage] = useState('');
  const [feeds, setFeeds] = useState<Record<string, (string | null)[]>>({});
  const [assets, setAssets] = useState<Asset[]>([]);
  const [notes, setNotes] = useState<CalendarNote[]>([]);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [captionStore, setCaptionStore] = useState<CommunityCaptionStore>({});
  const [captionCatalog, setCaptionCatalog] = useState<CaptionCatalog>({ ...DEFAULT_CAPTION_CATALOG });
  const [captionRevision, setCaptionRevision] = useState<number | null>(null);
  const [captionSyncError, setCaptionSyncError] = useState('');
  const [captionUpdating, setCaptionUpdating] = useState(false);
  const savedCaptionSnapshot = useRef('');
  const captionSaveBusy = useRef(false);
  const [captionActionMessage, setCaptionActionMessage] = useState('');
  const [selectedCaptionIds, setSelectedCaptionIds] = useState<string[]>([]);
  const [captionBulkText, setCaptionBulkText] = useState('');
  const today = useCalendarToday();
  const [noteSelection, setNoteSelection] = useState<NoteSelection | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openCoverForId, setOpenCoverForId] = useState<string | null>(null);
  const [galleryPreviewId, setGalleryPreviewId] = useState<string | null>(null);
  const [postId, setPostId] = useState<string | null>(null);
  const [sharedPost, setSharedPost] = useState<ContentRef | null>(null);
  const [saveState, setSaveState] = useState<'Saved' | 'Saving…' | 'Not saved — check connection'>('Saved');
  const [mediaProcessing, setMediaProcessing] = useState('');
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const uploadRecords = useRef(new Map<string, { file: File; boardId: string; replacementId: string | null; replacementSourceId?: string; carouselId: string | null }>());
  const activeUploads = useRef(new Set<string>());
  const latestAssets = useRef(assets); latestAssets.current = assets;
  const latestFeeds = useRef(feeds); latestFeeds.current = feeds;
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const dragSource = useRef<DragSource | null>(null);
  const [libraryDockOpen, setLibraryDockOpen] = useState(false);
  const [libraryDockSize, setLibraryDockSize] = useState({ width: 326, height: 520 });
  const [libraryPreviewMode, setLibraryPreviewMode] = useState<'original' | 'portrait'>('original');
  const [history, setHistory] = useState<(string | null)[][]>([]);
  const [future, setFuture] = useState<(string | null)[][]>([]);
  const [libraryFilter, setLibraryFilter] = useState('all');
  const [mediaSelectMode, setMediaSelectMode] = useState(false);
  const [mediaSelection, setMediaSelection] = useState<string[]>([]);
  const [mediaDeleteCount, setMediaDeleteCount] = useState(0);
  const [mediaDeleteFeedback, setMediaDeleteFeedback] = useState<{ message: string; failed: boolean } | null>(null);
  const mediaDeletionInFlight = useRef<Set<string> | null>(null);
  const deletedMediaIds = useRef(new Set<string>());
  const [autoPreview, setAutoPreview] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [autoIndex, setAutoIndex] = useState(0);
  const [autoTiming, setAutoTiming] = useState(4);
  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState('September — Direction B');
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const carouselInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const coverUploadTarget = useRef<{ id: string; boardId: string } | null>(null);
  const noteSaveTimers = useRef(new Map<string, number>());
  const latestNoteWrites = useRef(new Map<string, symbol>());
  const openingMonths = useRef(new Map<string, Promise<Board>>());
  const assetSaveTimers = useRef(new Map<string, number>());
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve());
  const saveRevision = useRef(0);
  const pointerDrag = useRef<{ source: DragSource; pointerId: number; startX: number; startY: number; active: boolean } | null>(null);
  const suppressDragClickUntil = useRef(0);
  const captionActionTimer = useRef<number | null>(null);
  const dockResize = useRef<{ node: HTMLElement; pointerId: number; startX: number; startY: number; startWidth: number; startHeight: number; maxWidth: number; maxHeight: number; nextWidth: number; nextHeight: number } | null>(null);
  const dockResizeFrame = useRef<number | null>(null);
  const positions = feeds[activeBoardId] || emptyFeed();
  const activeBoard = boards.find((board) => board.id === activeBoardId) || boards[0];
  const byId = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const selectedAsset = selectedId ? byId.get(selectedId) || null : null;
  const activePublication = publications.find((publication) => publication.boardId === activeBoardId);
  const publishedSnapshot = useMemo(() => readPublishedSnapshot(activePublication), [activePublication]);
  const displayPositions = edit ? positions : (publishedSnapshot?.positions || positions);
  const displayAssets = edit ? assets : (publishedSnapshot?.assets || assets);
  const publishedById = useMemo(() => publishedSnapshot && new Map(publishedSnapshot.assets.map(asset => [asset.id, asset])), [publishedSnapshot]);
  const displayById = edit ? byId : publishedById || byId;
  const sharedPublication = sharedPost ? publications.find(publication => publication.boardId === sharedPost.scope) : undefined;
  const sharedSnapshot = useMemo(() => readPublishedSnapshot(sharedPublication), [sharedPublication]);
  const postAssets = sharedPost ? sharedSnapshot?.assets || [] : displayAssets;
  const postAsset = sharedPost ? postAssets.find(asset => asset.id === sharedPost.id) ?? null :
    postId ? displayById.get(postId) || null : null;
  const postPreviewAnchor = sharedPost ? sharedPost.anchor : postStart;
  const used = useMemo(() => new Set(Object.values(feeds).flat().filter(Boolean)), [feeds]);
  const calendar = useMemo(() => getBoardCalendar(activeBoard?.name), [activeBoard?.name]);
  const notesMonth = noteSelection?.month || today.slice(0, 7);
  const notesMonthLabel = noteDateLabel(notesMonth + '-01', { month: 'long', year: 'numeric' });
  const matchingBoards = boards.filter(board => board.name.toLowerCase() === notesMonthLabel.toLowerCase());
  const monthlyNotesBoard = matchingBoards.find(board => !board.archived) || matchingBoards[0];
  const selectedNoteDate = noteSelection?.date || today;
  const savedNotes = useMemo(() => notes.filter(note => note.body.trim()).sort((left, right) =>
    Number(right.noteDate === today) - Number(left.noteDate === today) || right.updatedAt - left.updatedAt), [notes, today]);
  const datedNotes = useMemo(() => {
    const byDate = new Map<string, CalendarNote>();
    for (const note of notes) {
      if (note.noteDate === 'month') continue;
      const existing = byDate.get(note.noteDate);
      if (!existing || note.boardId === monthlyNotesBoard?.id ||
        (existing.boardId !== monthlyNotesBoard?.id && note.updatedAt > existing.updatedAt)) byDate.set(note.noteDate, note);
    }
    return byDate;
  }, [notes, monthlyNotesBoard?.id]);
  const selectedNoteBoardId = noteSelection?.boardId
    || (selectedNoteDate === 'month' ? undefined : datedNotes.get(selectedNoteDate)?.boardId)
    || monthlyNotesBoard?.id || `month-${notesMonth}`;
  const noteBody = notes.find(note => note.boardId === selectedNoteBoardId && note.noteDate === selectedNoteDate)?.body || '';
  const monthOverviewBoardId = monthlyNotesBoard?.id || `month-${notesMonth}`;

  const authFetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (authToken) headers.set('authorization', `Bearer ${authToken}`);
    return fetch(input, { ...init, headers });
  };

  useEffect(() => {
    if (authState !== 'checking') return;
    let cancelled = false;
    setConnectionError('');
    const previousToken = readSessionToken();
    restoreRememberedSession(previousToken, fetch, workspaceLoader.prime).then(token => {
      if (cancelled) return;
      if (token !== previousToken) workspaceLoader.clear();
      if (token) {
        storeSessionToken(token);
        setAuthToken(token);
        setAuthState('ready');
      } else {
        setAuthToken('');
        clearSessionToken();
        setAuthState('login');
      }
    }).catch(() => {
      if (!cancelled) {
        workspaceLoader.clear();
        setConnectionError('Unable to connect. Your saved sign-in is kept.');
      }
    });
    return () => { cancelled = true; };
  }, [authState, connectionAttempt, workspaceLoader]);

  useEffect(() => {
    if (authState !== 'ready') return;
    let cancelled = false;
    setConnectionError('');
    setWorkspaceReady(false);
    workspaceLoader.load(authToken).then(async (data) => {
      if (cancelled) return;
      setCaptionRevision(null);
      setCaptionSyncError('');
      savedCaptionSnapshot.current = '';
      const nextBoards = Array.isArray(data.boards) ? data.boards : [];
      setUserRole(data.role === 'admin' || data.role === 'ereza' || data.role === 'captions' ? data.role : 'viewer');
      setEdit(false); setSelectedId(null); setSection(data.role === 'captions' ? 'captions' : 'feed');
      if (data.role === 'captions') {
        setBoards([]); setAssets([]); setFeeds({}); setNotes([]); setPublications([]);
        setActiveBoardId(CAPTION_VIEW_ID); setDefaultBoardId(null);
        const response = await authFetch(CAPTIONS_ENDPOINT, { cache: 'no-store' });
        if (!response.ok) throw new Error('Caption library unavailable');
        const { pool, captions } = await response.json();
        if (cancelled) return;
        const catalog = normalizeCaptionCatalog(captions);
        setCaptionCatalog(catalog);
        setCaptionStore({ [CAPTION_VIEW_ID]: normalizeCaptionPool(pool, catalog) });
        setWorkspaceReady(true);
        return;
      }
      const nextAssets = Array.isArray(data.media) ? data.media.map((asset) => ({ ...asset, slides: Array.isArray(asset.slides) ? asset.slides : [], url: mediaUrl(asset) })) : [];
      setBoards(nextBoards);
      setAssets(nextAssets);
      const savedDefault = nextBoards.find(board => !board.archived && board.id === data.defaultBoardId)?.id || nextBoards.find(board => !board.archived)?.id || null;
      setDefaultBoardId(savedDefault);
      if (savedDefault) setActiveBoardId(savedDefault);
      if (Array.isArray(data.positions)) {
        const next: Record<string, (string | null)[]> = {};
        const rowsByBoard = new Map<string, WorkspaceData['positions']>();
        for (const item of data.positions) {
          const rows = rowsByBoard.get(item.boardId) || [];
          rows.push(item); rowsByBoard.set(item.boardId, rows);
        }
        for (const board of nextBoards) next[board.id] = readStoredFeedRows(rowsByBoard.get(board.id) || []);
        setFeeds(next);
      } else setFeeds({});
      setNotes(Array.isArray(data.notes) ? data.notes : []);
      setPublications(Array.isArray(data.publications) ? data.publications : []);
      if (data.role !== 'admin') { setWorkspaceReady(true); return; }
      const nextBoardIds = nextBoards.map(board => board.id);
      let local: CaptionLibrary = { pools: {}, captions: DEFAULT_CAPTION_CATALOG };
      let baseline: CaptionLibrary = { pools: {}, captions: DEFAULT_CAPTION_CATALOG };
      try {
        const raw = JSON.parse(window.localStorage.getItem(COMMUNITY_CAPTION_STORAGE_KEY) || '{}') as Record<string, unknown>;
        const envelope = raw && ('pools' in raw || 'captions' in raw || 'captionStore' in raw);
        const catalog = normalizeCaptionCatalog(envelope ? raw.captions || raw.catalog : raw);
        local = { captions: catalog, pools: mergeCaptionStore(envelope ? raw.pools || raw.captionStore : raw, nextBoardIds, catalog) };
        if (typeof raw.sharedBaseline === 'string' && raw.sharedBaseline) baseline = JSON.parse(raw.sharedBaseline) as CaptionLibrary;
      } catch { /* A fresh browser can start from the default library. */ }
      let shared = false;
      try {
        const response = await authFetch(CAPTIONS_ENDPOINT, { cache: 'no-store' });
        if (!response.ok) throw new Error('Caption library unavailable');
        const { library, revision } = await response.json() as { library: CaptionLibrary; revision: number };
        if (cancelled) return;
        if (revision > 0) {
          const remote = { pools: library.pools, captions: normalizeCaptionCatalog(library.captions) };
          const merged = reconcileCaptionChanges(baseline, local, remote);
          savedCaptionSnapshot.current = JSON.stringify(remote);
          setCaptionCatalog(merged.captions);
          setCaptionStore(merged.pools);
          shared = true;
        }
        if (!shared) savedCaptionSnapshot.current = JSON.stringify({ pools: {}, captions: DEFAULT_CAPTION_CATALOG });
        setCaptionRevision(revision);
      } catch { if (!cancelled) setCaptionSyncError('Shared captions are unavailable. Local changes are kept in this browser.'); }
      if (cancelled) return;
      if (!shared) {
        setCaptionCatalog(local.captions);
        setCaptionStore(local.pools);
      }
    setWorkspaceReady(true);
    }).catch(() => {
      if (!cancelled) {
        setWorkspaceReady(false);
        setLoginEntering(false);
        setConnectionError('Unable to load your workspace. Your saved sign-in is kept.');
      }
    });
    return () => { cancelled = true; };
  }, [authState, authToken, connectionAttempt]);

  useEffect(() => {
    if (!workspaceReady || !canEdit) return;
    const payload = { pools: captionStore, captions: captionCatalog, sharedBaseline: savedCaptionSnapshot.current };
    try { window.localStorage.setItem(COMMUNITY_CAPTION_STORAGE_KEY, JSON.stringify(payload)); } catch { /* localStorage can be restricted in some browser modes. */ }
  }, [captionStore, captionCatalog, captionRevision, workspaceReady, canEdit]);

  useEffect(() => {
    if (!workspaceReady || !canEdit || captionRevision === null || captionSyncError || captionSaveBusy.current) return;
    const snapshot = JSON.stringify({ pools: captionStore, captions: captionCatalog });
    if (snapshot === savedCaptionSnapshot.current) return;
    const timer = window.setTimeout(() => {
      captionSaveBusy.current = true;
      void authFetch(CAPTIONS_ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'save', revision: captionRevision, library: JSON.parse(snapshot) }),
      }).then(async response => {
        const data = await response.json();
        if (response.status === 409) {
          const latest = await authFetch(CAPTIONS_ENDPOINT, { cache: 'no-store' });
          if (!latest.ok) throw new Error('Could not reload shared captions.');
          const { library, revision } = await latest.json() as { library: CaptionLibrary; revision: number };
          const baseline = JSON.parse(savedCaptionSnapshot.current) as CaptionLibrary;
          const remote = { pools: library.pools, captions: normalizeCaptionCatalog(library.captions) };
          savedCaptionSnapshot.current = JSON.stringify(remote);
          setCaptionStore(current => reconcileCaptionChanges(baseline, { pools: current, captions: {} }, remote).pools);
          setCaptionCatalog(current => reconcileCaptionChanges(baseline, { pools: {}, captions: current }, remote).captions);
          setCaptionRevision(revision);
          return;
        }
        if (!response.ok) throw new Error(data.error || 'Could not share captions.');
        savedCaptionSnapshot.current = snapshot;
        setCaptionRevision(data.revision);
      }).catch((error: Error) => setCaptionSyncError(error.message)).finally(() => { captionSaveBusy.current = false; });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [workspaceReady, canEdit, captionRevision, captionSyncError, captionStore, captionCatalog, authToken]);

  useEffect(() => {
    if (section !== 'captions' || !workspaceReady || !canEdit || captionRevision === null || captionSyncError || captionSaveBusy.current) return;
    const current = JSON.stringify({ pools: captionStore, captions: captionCatalog });
    if (current !== savedCaptionSnapshot.current) return;
    const controller = new AbortController();
    void authFetch(CAPTIONS_ENDPOINT, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const { library, revision } = await response.json() as { library: CaptionLibrary; revision: number };
      if (controller.signal.aborted || revision <= captionRevision) return;
      const snapshot = { pools: library.pools, captions: normalizeCaptionCatalog(library.captions) };
      savedCaptionSnapshot.current = JSON.stringify(snapshot);
      setCaptionStore(snapshot.pools);
      setCaptionCatalog(snapshot.captions);
      setCaptionRevision(revision);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [section, workspaceReady, canEdit, captionRevision, captionSyncError, captionStore, captionCatalog, authToken]);

  useEffect(() => {
    setSelectedCaptionIds([]);
  }, [activeBoardId, section]);

  useEffect(() => () => {
    for (const timer of noteSaveTimers.current.values()) window.clearTimeout(timer);
    if (captionActionTimer.current) {
      window.clearTimeout(captionActionTimer.current);
      captionActionTimer.current = null;
    }
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('ysabel_library_dock') || '{}') as { width?: number; height?: number; preview?: string };
      if (Number.isFinite(saved.width) && Number.isFinite(saved.height)) setLibraryDockSize({ width: Number(saved.width), height: Number(saved.height) });
      if (saved.preview === 'portrait' || saved.preview === 'original') setLibraryPreviewMode(saved.preview);
    } catch { /* The default dock size remains available when storage is restricted. */ }
  }, []);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const current = dockResize.current;
      if (!current || current.pointerId !== event.pointerId) return;
      event.preventDefault();
      current.nextWidth = Math.round(Math.min(current.maxWidth, Math.max(250, current.startWidth + event.clientX - current.startX)));
      current.nextHeight = Math.round(Math.min(current.maxHeight, Math.max(300, current.startHeight + event.clientY - current.startY)));
      if (dockResizeFrame.current) return;
      dockResizeFrame.current = window.requestAnimationFrame(() => {
        const latest = dockResize.current;
        if (latest) { latest.node.style.width = `${latest.nextWidth}px`; latest.node.style.height = `${latest.nextHeight}px`; }
        dockResizeFrame.current = null;
      });
    };
    const end = (event: PointerEvent) => {
      const current = dockResize.current;
      if (!current || current.pointerId !== event.pointerId) return;
      const size = { width: current.nextWidth, height: current.nextHeight };
      setLibraryDockSize(size); dockResize.current = null;
      try { window.localStorage.setItem('ysabel_library_dock', JSON.stringify({ ...size, preview: libraryPreviewMode })); } catch { /* no-op */ }
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (dockResizeFrame.current) window.cancelAnimationFrame(dockResizeFrame.current);
    };
  }, [libraryPreviewMode]);

  useEffect(() => {
    if (!autoPreview || !autoPlaying) return;
    const timer = window.setInterval(() => setAutoIndex((index) => (index + 1) % Math.max(1, displayPositions.filter(Boolean).length)), autoTiming * 1000);
    return () => window.clearInterval(timer);
  }, [autoPreview, autoPlaying, autoTiming, displayPositions]);

  const persist = (payload: Record<string, unknown>) => {
    if (!canEdit) return Promise.reject(new Error('This account has view-only access.'));
    // Local previews must never become foreign-key references on the server.
    const localReference = (id: unknown) => typeof id === 'string' && id.startsWith('local-');
    const payloadAsset = payload.asset as Asset | undefined;
    if ((Array.isArray(payload.positions) && payload.positions.some(localReference)) || (payloadAsset && (localReference(payloadAsset.id) || payloadAsset.slides?.some(localReference)))) {
      setSaveState('Not saved — check connection');
      return Promise.resolve();
    }
    const revision = ++saveRevision.current;
    setSaveState('Saving…');
    // Preserve gesture order even if the connection completes requests out of order.
    const saved = persistenceQueue.current.catch(() => undefined).then(async () => {
      const removed = deletedMediaIds.current;
      if (payloadAsset && removed.has(payloadAsset.id)) return;
      const currentPayload = { ...payload };
      if (Array.isArray(payload.positions)) {
        currentPayload.positions = payload.positions.map(id => removed.has(id) ? null : id);
      }
      if (payloadAsset?.slides) {
        currentPayload.asset = { ...payloadAsset, slides: payloadAsset.slides.filter(id => !removed.has(id)) };
      }
      const response = await authFetch('/contentpreview/api/workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(workspacePayload(currentPayload)) });
      if (!response.ok) throw new Error('Save failed');
    });
    persistenceQueue.current = saved;
    void saved.then(() => {
      if (revision === saveRevision.current && !assetSaveTimers.current.size) setSaveState('Saved');
    }).catch(() => setSaveState('Not saved — check connection'));
    return saved;
  };

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (authState !== 'login' || loginEntering || loginRequestInFlight.current) return;
    loginRequestInFlight.current = true;
    setLoginBusy(true); setLoginError('');
    try {
      const response = await fetch('/contentpreview/api/auth/login', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword, remember: true }),
      });
      if (response.status === 401) { setLoginError('The username or password is incorrect.'); return; }
      if (!response.ok) throw new Error('Sign-in unavailable');
      const data = await response.json() as { authenticated?: boolean; token?: string };
      if (data.authenticated !== true || typeof data.token !== 'string' || !data.token) throw new Error('Invalid sign-in response');
      const token = data.token;
      setAuthToken(token);
      if (token) storeSessionToken(token);
      setLoginPassword(''); setLoginEntering(true); setAuthState('ready');
    } catch { setLoginError('Sign in is temporarily unavailable. Please try again.'); }
    finally { loginRequestInFlight.current = false; setLoginBusy(false); }
  };

  const logout = async () => {
    if (logoutInFlight.current) return;
    logoutInFlight.current = true;
    setLogoutError('');
    try {
      const response = await authFetch('/contentpreview/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out.');
    } catch {
      setLogoutError('Could not sign out. Please try again.');
      return;
    } finally {
      logoutInFlight.current = false;
    }
    if (mediaDeletionInFlight.current) await persistenceQueue.current.catch(() => undefined);
    setMediaSelectMode(false); setMediaSelection([]); setMediaDeleteFeedback(null); deletedMediaIds.current.clear();
    setUserRole(null); setEdit(false); setSection('feed'); setSelectedId(null); setPostId(null); setGalleryPreviewId(null); setErezaOpened(false); setStoriesOpened(false);
    setChatPeer('team'); setChatTarget(null); setChatOpenError(''); setPostReply(null); setPostStart(undefined); setSharedPost(null);
    setReviewOpened(false);
    setReelsOpened(false);
    workspaceLoader.clear();
    storyWeekLoader.clear();
    uploadRecords.current.clear();
    setUploadTasks([]);
    assetSaveTimers.current.forEach((timer) => window.clearTimeout(timer));
    assetSaveTimers.current.clear();
    setAuthToken('');
    clearSessionToken();
    setLoginPassword(''); setLoginError(''); setLoginFocused(false); setLoginEntering(false); setWorkspaceReady(false); setAuthState('login'); setPresentation(false);
    setAssets([]); setBoards([]); setFeeds({}); setNotes([]); setPublications([]);
  };

  const ensureMonthlyBoard = (key: string) => {
    const pending = openingMonths.current.get(key);
    if (pending) return pending;
    const [year, number] = key.split('-').map(Number);
    const request = (async () => {
      const response = await authFetch('/contentpreview/api/workspace', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'ensure-month', year, month: number - 1 }),
      });
      if (!response.ok) throw await mediaRequestError(response, 'Open month');
      const data = await response.json() as { board: Board; publication: Publication; positions: WorkspaceData['positions'] };
      setBoards(current => [data.board, ...current.filter(board => board.id !== data.board.id)]);
      setFeeds(current => ({ ...current, [data.board.id]: current[data.board.id] || readStoredFeedRows(data.positions) }));
      setPublications(current => current.some(item => item.boardId === data.board.id) ? current : [...current, data.publication]);
      setCaptionStore(current => ({ ...current, [data.board.id]: current[data.board.id] || { available: Object.keys(captionCatalog), used: [] } }));
      return data.board;
    })().finally(() => openingMonths.current.delete(key));
    openingMonths.current.set(key, request);
    return request;
  };

  const updateNote = (body: string) => {
    const boardId = selectedNoteBoardId, noteDate = selectedNoteDate, month = notesMonth;
    const key = boardId + ':' + noteDate;
    const write = Symbol();
    latestNoteWrites.current.set(key, write);
    const existingBoard = boards.some(board => board.id === boardId);
    const updatedAt = Date.now();
    setNotes((current) => {
      const next = { boardId, noteDate, body, updatedAt };
      return [...current.filter(note => note.boardId !== boardId || note.noteDate !== noteDate), next];
    });
    setSaveState('Saving…');
    window.clearTimeout(noteSaveTimers.current.get(key));
    noteSaveTimers.current.set(key, window.setTimeout(async () => {
      noteSaveTimers.current.delete(key);
      try {
        const target = existingBoard ? boardId : (await ensureMonthlyBoard(month)).id;
        if (latestNoteWrites.current.get(key) !== write) return;
        if (target !== boardId) setNotes(current => current.map(note =>
          note.boardId === boardId && note.noteDate === noteDate ? { ...note, boardId: target } : note));
        await persist({ action: 'save-note', boardId: target, noteDate, body });
      } catch { setSaveState('Not saved — check connection'); }
      finally {
        if (latestNoteWrites.current.get(key) === write) latestNoteWrites.current.delete(key);
      }
    }, 500));
  };

  const deleteNote = (boardId: string, noteDate: string) => {
    const key = boardId + ':' + noteDate;
    window.clearTimeout(noteSaveTimers.current.get(key));
    noteSaveTimers.current.delete(key);
    latestNoteWrites.current.delete(key);
    setNotes((current) => current.filter((note) => !(note.boardId === boardId && note.noteDate === noteDate)));
    if (boards.some(board => board.id === boardId)) void persist({ action: 'delete-note', boardId, noteDate });
  };

  const setCaptionPoolForBoard = (boardId: string, next: (pool: CaptionPool) => CaptionPool) => {
    setCaptionStore((current) => {
      const base = current[boardId] || DEFAULT_CAPTION_POOL;
      const updated = next(cloneCaptionPool(base));
      return { ...current, [boardId]: cloneCaptionPool(updated) };
    });
  };

  const publishCaptionMessage = (message: string) => {
    if (captionActionTimer.current) window.clearTimeout(captionActionTimer.current);
    setCaptionActionMessage(message);
    captionActionTimer.current = window.setTimeout(() => setCaptionActionMessage(''), 1400);
  };

  const clearCaptionSelection = () => setSelectedCaptionIds([]);

  const toggleCaptionSelection = (captionId: string) => {
    setSelectedCaptionIds((current) => (current.includes(captionId) ? current.filter((id) => id !== captionId) : [...current, captionId]));
  };

  const selectCaptionSet = (captions: CommunityCaption[]) => {
    setSelectedCaptionIds((current) => {
      const next = new Set(current);
      captions.forEach((caption) => next.add(caption.id));
      return [...next];
    });
  };

  const deselectCaptionSet = (captions: CommunityCaption[]) => {
    const ids = new Set(captions.map((caption) => caption.id));
    setSelectedCaptionIds((current) => current.filter((id) => !ids.has(id)));
  };

  const changeSharedCaption = async (id: string, action: 'use' | 'return') => {
    if (captionUpdating) return;
    setCaptionUpdating(true);
    try {
      const response = await authFetch(CAPTIONS_ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, id }),
      });
      const { pool, captions, error } = await response.json();
      if (!response.ok) throw new Error(error || 'Could not update caption.');
      const catalog = normalizeCaptionCatalog(captions);
      setCaptionCatalog(catalog);
      setCaptionStore({ [CAPTION_VIEW_ID]: normalizeCaptionPool(pool, catalog) });
      setCaptionSyncError('');
      publishCaptionMessage(action === 'use' ? 'Caption moved to used' : 'Caption returned to available');
    } catch (error) { setCaptionSyncError(error instanceof Error ? error.message : 'Could not update caption.'); }
    finally { setCaptionUpdating(false); }
  };

  const useCaption = (captionId: string) => {
    if (userRole === 'captions') { void changeSharedCaption(captionId, 'use'); return; }
    if (!activeBoardId) return;
    setCaptionPoolForBoard(activeBoardId, (pool) => moveCaptionBetweenPools(pool, captionId, 'used'));
    clearCaptionSelection();
    setCaptionActionMessage('');
    if (captionActionTimer.current) window.clearTimeout(captionActionTimer.current);
    publishCaptionMessage('Caption moved to used');
  };

  const removeUsedCaption = (captionId: string) => {
    if (userRole === 'captions') { void changeSharedCaption(captionId, 'return'); return; }
    if (!activeBoardId) return;
    setCaptionPoolForBoard(activeBoardId, (pool) => moveCaptionBetweenPools(pool, captionId, 'available'));
    clearCaptionSelection();
    setCaptionActionMessage('');
    if (captionActionTimer.current) window.clearTimeout(captionActionTimer.current);
    publishCaptionMessage('Caption returned to available');
  };

  const removeAllUsedCaptions = () => {
    if (!activeBoardId) return;
    setCaptionStore((current) => {
      const base = current[activeBoardId] || DEFAULT_CAPTION_POOL;
      const available = dedupeOrdered([...base.available, ...base.used]);
      return { ...current, [activeBoardId]: { available, used: [] } };
    });
    clearCaptionSelection();
    if (captionActionTimer.current) window.clearTimeout(captionActionTimer.current);
    publishCaptionMessage('All used captions returned to available');
  };

  const deleteCaption = (captionId: string) => {
    if (!activeBoardId) return;
    setCaptionStore((current) => {
      const base = current[activeBoardId] || DEFAULT_CAPTION_POOL;
      const pool = {
        available: base.available.filter((id) => id !== captionId),
        used: base.used.filter((id) => id !== captionId),
      };
      return { ...current, [activeBoardId]: pool };
    });
    setSelectedCaptionIds((current) => current.filter((id) => id !== captionId));
    if (captionActionTimer.current) window.clearTimeout(captionActionTimer.current);
    publishCaptionMessage('Caption removed from this board');
  };

  const addCaptionRows = () => {
    if (!activeBoardId) return;
    const parsed = parseCaptionRows(captionBulkText);
    if (!parsed.length) {
      publishCaptionMessage('Add at least one caption line first');
      return;
    }

    const catalogEntries: Array<[string, string]> = [];
    const existingText = new Set(Object.values(captionCatalog).map((caption) => caption.trim().toLowerCase()));
    for (const text of parsed) {
      const normalized = text.trim().toLowerCase();
      if (!existingText.has(normalized)) {
        catalogEntries.push([`caption-custom-${crypto.randomUUID()}`, text]);
        existingText.add(normalized);
      }
    }

    if (!catalogEntries.length) {
      publishCaptionMessage('No new unique captions to add');
      return;
    }

    const catalogIds = catalogEntries.map(([id]) => id);
    setCaptionCatalog((current) => {
      const nextCatalog = { ...current };
      for (const [id, text] of catalogEntries) nextCatalog[id] = text;
      return nextCatalog;
    });

    setCaptionStore((current) => {
      const nextState = { ...current };
      const boardIds = boards.length ? boards.map((board) => board.id) : [activeBoardId];
      for (const boardId of boardIds) {
        const base = cloneCaptionPool(current[boardId] || DEFAULT_CAPTION_POOL);
        const currentSet = new Set([...base.available, ...base.used]);
        const additions = catalogIds.filter((id) => !currentSet.has(id));
        if (additions.length > 0) {
          nextState[boardId] = { ...base, available: dedupeOrdered([...base.available, ...additions]) };
        } else if (!nextState[boardId]) {
          nextState[boardId] = base;
        }
      }
      return nextState;
    });

    const addedCount = catalogEntries.length;
    setCaptionBulkText('');
    publishCaptionMessage(`Added ${addedCount} caption${addedCount === 1 ? '' : 's'} to this community library`);
  };

  const deleteAllCaptions = () => {
    if (!activeBoardId) return;
    setCaptionStore((current) => ({ ...current, [activeBoardId]: { available: [], used: [] } }));
    clearCaptionSelection();
    if (captionActionTimer.current) window.clearTimeout(captionActionTimer.current);
    publishCaptionMessage('All captions cleared for this board');
  };

  const deleteSelectedCaptions = () => {
    if (!activeBoardId || selectedCaptionIds.length === 0) return;
    const removeSet = new Set(selectedCaptionIds);
    setCaptionStore((current) => {
      const base = current[activeBoardId] || DEFAULT_CAPTION_POOL;
      return {
        ...current,
        [activeBoardId]: {
          available: base.available.filter((id) => !removeSet.has(id)),
          used: base.used.filter((id) => !removeSet.has(id)),
        },
      };
    });
    const count = selectedCaptionIds.length;
    clearCaptionSelection();
    publishCaptionMessage(`${count} caption${count === 1 ? '' : 's'} removed`);
  };

  const copyCaption = async (captionId: string) => {
    const caption = captionCatalog[captionId];
    if (!caption) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(caption);
      else {
        const textarea = document.createElement('textarea');
        textarea.value = caption;
        textarea.style.position = 'fixed';
        textarea.style.left = '-99999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      publishCaptionMessage('Caption copied');
    } catch {
      publishCaptionMessage('Copy failed');
    }
  };

  const openSavedNote = (note: CalendarNote) => {
    const board = getBoardCalendar(boards.find(item => item.id === note.boardId)?.name, today);
    const month = note.noteDate === 'month' ? `${board.year}-${String(board.month + 1).padStart(2, '0')}` : note.noteDate.slice(0, 7);
    setNoteSelection({ month, date: note.noteDate, boardId: note.boardId });
    setSection('notes');
  };

  const browseNotesMonth = (month: string) => {
    if (!validMonth(month)) return;
    setNoteSelection(month === today.slice(0, 7) ? null : { month, date: month + '-01' });
  };

  const commitFeed = (next: (string | null)[]) => {
    setHistory((past) => [...past.slice(-29), positions]);
    setFuture([]);
    setFeeds((current) => ({ ...current, [activeBoardId]: next }));
    persist({ action: 'save', boardId: activeBoardId, positions: next });
  };

  const moveFeed = (from: number, to: number, mode = rearrangeMode) => {
    if (from === to || from < 0 || to < 0 || from >= FEED_SIZE || to >= FEED_SIZE) return;
    const next = [...positions];
    if (mode === 'swap') [next[from], next[to]] = [next[to], next[from]];
    else { const [item] = next.splice(from, 1); next.splice(to, 0, item); next.splice(FEED_SIZE); }
    commitFeed(next);
  };

  useEffect(() => {
    if (!canEdit) return;
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const report = () => undefined;
    const registrations = [
      context.registerTool({
        name: 'set_feed_view', title: 'Set feed view', description: 'Switch the visible Ysabel feed between mobile, desktop, and grid views.',
        inputSchema: { type: 'object', properties: { view: { type: 'string', enum: ['mobile', 'desktop', 'grid'] } }, required: ['view'], additionalProperties: false },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute(input) { const value = (input as { view?: string }).view; if (!['mobile','desktop','grid'].includes(String(value))) throw new Error('Invalid view'); setView(value as ViewMode); setSection('feed'); return { view: value }; },
      }, { signal: lifecycle.signal }),
      context.registerTool({
        name: 'rearrange_feed', title: 'Rearrange feed', description: `Move or swap one 1-based position with another in the active ${FEED_SIZE}-position feed.`,
        inputSchema: { type: 'object', properties: { fromPosition: { type: 'integer', minimum: 1, maximum: FEED_SIZE }, toPosition: { type: 'integer', minimum: 1, maximum: FEED_SIZE }, behavior: { type: 'string', enum: ['swap', 'insert'] } }, required: ['fromPosition','toPosition'], additionalProperties: false },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute(input) { const value = input as { fromPosition: number; toPosition: number; behavior?: RearrangeMode }; if (!Number.isInteger(value.fromPosition) || !Number.isInteger(value.toPosition)) throw new Error('Positions must be integers'); moveFeed(value.fromPosition - 1, value.toPosition - 1, value.behavior || 'swap'); return { moved: true, fromPosition: value.fromPosition, toPosition: value.toPosition, behavior: value.behavior || 'swap' }; },
      }, { signal: lifecycle.signal }),
    ];
    registrations.forEach((item) => void Promise.resolve(item).catch(report));
    return () => lifecycle.abort();
  }, [canEdit, activeBoardId, positions, rearrangeMode]);

  const onTile = (index: number, asset: Asset | null, slideId?: string) => {
    if (!asset) { if (edit) setLibraryDockOpen(true); return; }
    if (edit) {
      if (exchangeMode) {
        if (exchangeFirst === null) setExchangeFirst(index);
        else { moveFeed(exchangeFirst, index, 'swap'); setExchangeFirst(null); }
      } else setSelectedId(asset.id);
    } else { setPostStart(slideId ? { slideId } : undefined); setPostReply(null); setPostId(asset.id); }
  };

  const applyDrop = (source: DragSource, target: number) => {
    if (source.type === 'grid' && typeof source.index === 'number') moveFeed(source.index, target);
    if (source.type === 'library' && source.id) {
      if (source.id.startsWith('local-')) { setPublishError('Wait until this image shows Uploaded before placing it. Retry failed uploads in the upload summary.'); return; }
      const targetAsset = positions[target] ? byId.get(String(positions[target])) : null;
      if (targetAsset?.format === 'Carousel') {
        const slides = targetAsset.slides || [];
        if (source.id !== targetAsset.id && !slides.includes(source.id) && slides.length < 39) {
          const updated = { ...targetAsset, slides: [...slides, source.id] };
          setAssets((current) => current.map((item) => item.id === updated.id ? updated : item));
          persist({ action: 'save', boardId: activeBoardId, asset: updated });
        }
        return;
      }
      const next = [...positions]; next[target] = source.id; commitFeed(next);
    }
  };

  const onDrop = (target: number) => {
    if (!edit || !dragSource.current) return;
    applyDrop(dragSource.current, target);
    endMediaDrag();
  };

  const startMediaDrag = (source: DragSource) => { dragSource.current = source; };
  const endMediaDrag = () => { dragSource.current = null; clearDropHighlight(); };

  const removePosition = (index: number) => {
    if (!positions[index]) return;
    const removedId = positions[index];
    const next = [...positions]; next[index] = null;
    if (selectedId === removedId) setSelectedId(null);
    commitFeed(next);
  };

  const beginPointerDrag = (source: DragSource, pointer: { pointerId: number; x: number; y: number }) => {
    pointerDrag.current = { source, pointerId: pointer.pointerId, startX: pointer.x, startY: pointer.y, active: false };
  };

  const beginDockResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const dock = event.currentTarget.closest<HTMLElement>('.library-dock');
    const parent = dock?.parentElement;
    if (!dock || !parent) return;
    event.preventDefault(); event.stopPropagation();
    const dockRect = dock.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();
    dockResize.current = {
      node: dock,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: dockRect.width,
      startHeight: dockRect.height,
      maxWidth: Math.max(250, parentRect.width - 32),
      maxHeight: Math.max(300, parentRect.height - 32),
      nextWidth: dockRect.width,
      nextHeight: dockRect.height,
    };
  };

  const toggleLibraryPreview = () => {
    const preview = libraryPreviewMode === 'original' ? 'portrait' : 'original';
    setLibraryPreviewMode(preview);
    try { window.localStorage.setItem('ysabel_library_dock', JSON.stringify({ ...libraryDockSize, preview })); } catch { /* no-op */ }
  };

  useEffect(() => bindFeedPointerDrag({
    pointerDrag, suppressDragClickUntil, edit, applyDrop, highlightDrop, clearDropHighlight,
  }), [positions, rearrangeMode, activeBoardId, assets, edit]);

  const updateAsset = (asset: Asset) => {
    setAssets((current) => current.map((item) => item.id === asset.id ? asset : item));
    setSaveState('Saving…');
    window.clearTimeout(assetSaveTimers.current.get(asset.id));
    assetSaveTimers.current.set(asset.id, window.setTimeout(() => {
      assetSaveTimers.current.delete(asset.id);
      persist({ action: 'save', boardId: activeBoardId, asset });
    }, 450));
  };

  // Originals go straight to storage; previews never need to download the original.
  const uploadQueue = useRef<Promise<void>>(Promise.resolve());
  const runUpload = async (id: string) => {
    const record = uploadRecords.current.get(id);
    if (!record || activeUploads.current.has(id) || mediaDeletionInFlight.current?.has(id)) return;
    activeUploads.current.add(id);
    const phase = (value: UploadTask['phase'], error?: string, assetId?: string) =>
      setUploadTasks(current => current.map(task => task.id === id ? { ...task, phase: value, error, assetId } : task));
    try {
      phase('preparing');
      // The website cookie cannot accompany a cross-origin upload. Obtain its
      // verified bearer equivalent through our same-origin protected endpoint.
      const sessionResponse = await authFetch('/contentpreview/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
      if (!sessionResponse.ok) throw await mediaRequestError(sessionResponse, 'Sign-in verification');
      const session = await sessionResponse.json();
      if (!session.authenticated || !session.token) throw new Error('Your upload session could not be verified. Sign out and sign in again, then retry.');
      const uploadToken = session.token as string;
      if (record.file.size > 90_000_000) throw new Error('Maximum original file size is 90 MB. Export a smaller file and upload it again.');
      const file = await normalizeVideo(record.file);
      if (!uploadRecords.current.has(id)) return;
      if (file.size > 90_000_000) throw new Error('Converted video exceeds 90 MB. Export a smaller MP4.');
      const optimized = await createOptimizedMedia(file);
      if (!uploadRecords.current.has(id)) return;
      if (!isVideoFile(file) && (!optimized.thumbnail || !optimized.display)) {
        throw new Error('A fast image preview could not be prepared. Export this image as JPG and retry.');
      }
      const previousPreview = latestAssets.current.find(asset => asset.id === id)?.url;
      if (previousPreview?.startsWith('blob:')) URL.revokeObjectURL(previousPreview);
      const preview = URL.createObjectURL(isVideoFile(file) ? file : optimized.thumbnail!);
      const draft: Asset = {
        id, name: record.file.name.replace(/\.[^.]+$/, ''), fileName: file.name, mimeType: file.type,
        fileSize: file.size, url: preview, format: isVideoFile(file) ? 'Video' : 'Photo',
        category: 'Other', status: 'Concept', plannedDate: null, caption: '', notes: '', slides: [],
        cropZoom: 100, cropX: 50, cropY: 50, palette: '#1d3428,#bdbdb9,#2d2c2c', archived: false,
      };
      setAssets(current => [draft, ...current.filter(item => item.id !== id)]);
      const form = new FormData(); form.append('file', file);
      if (optimized.thumbnail) form.append('thumbnail', optimized.thumbnail, 'thumbnail.webp');
      if (optimized.display) form.append('display', optimized.display, 'display.webp');
      phase('uploading');
      const response = await fetch('https://ysabel-society-media-preview.arberhalili1.chatgpt.site/api/media', {
        method: 'POST', headers: { Authorization: 'Bearer ' + uploadToken }, body: form, credentials: 'omit',
      });
      if (!response.ok) throw await mediaRequestError(response, 'Upload');
      const saved = await response.json() as Asset;
      if (!uploadRecords.current.has(id)) { URL.revokeObjectURL(preview); return; }
      if (!saved.id || saved.id.startsWith('local-')) throw new Error('The server did not confirm this upload. Please retry.');
      if (isVideoFile(file) && file.size >= playbackCopyThreshold) {
        // The original is already durable. Keep compression and transfer off
        // the upload queue so a large video never delays the next file.
        const endpoint = `https://ysabel-society-media-preview.arberhalili1.chatgpt.site/api/media/${encodeURIComponent(saved.id)}/video?variant=playback`;
        void preparePlaybackVideo(file).then(copy => {
          if (copy.size >= file.size || copy.size > maxPlaybackCopySize) return;
          return fetch(endpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + uploadToken, 'Content-Type': 'video/mp4' }, body: copy });
        }).catch(() => undefined);
      }
      const normalized = { ...saved, url: mediaUrl({ ...saved, url: '/contentpreview/api/media/' + saved.id }) };
      if (record.replacementId) {
        const previous = latestAssets.current.find(item => item.id === record.replacementId);
        if (!previous) throw new Error('The original post is no longer available. Your uploaded cover is safe on the server.');
        validatePublishMedia([previous.id], latestAssets.current);
        const source = latestAssets.current.find(item => item.id === record.replacementSourceId);
        const coverMedia = source ? { ...normalized, cropX: source.cropX, cropY: source.cropY, cropZoom: source.cropZoom } : normalized;
        // Save the complete carousel before changing any grid reference. Failed
        // uploads/saves never remove the current post or its published snapshot.
        const { replacement, previousFeed, nextFeed } = await saveCoverChange({
          post: previous, media: coverMedia, sourceId: record.replacementSourceId,
          readFeed: () => latestFeeds.current[record.boardId] || emptyFeed(),
          saveAsset: asset => persist({ action: 'save', boardId: record.boardId, asset }),
          savePositions: positions => persist({ action: 'save', boardId: record.boardId, positions }),
        });
        const nextAssets = [replacement, ...latestAssets.current.filter(item => item.id !== id && item.id !== replacement.id)];
        latestAssets.current = nextAssets; setAssets(nextAssets);
        const nextFeeds = { ...latestFeeds.current, [record.boardId]: nextFeed };
        latestFeeds.current = nextFeeds; setFeeds(nextFeeds);
        if (latestActiveBoardId.current === record.boardId) {
          if (previousFeed.includes(previous.id)) { setHistory(current => [...current.slice(-29), previousFeed]); setFuture([]); }
          setOpenCoverForId(null);
          setSelectedId(current => current === previous.id || current === id ? replacement.id : current);
        }
        phase('uploaded', undefined, replacement.id);
        uploadRecords.current.delete(id); URL.revokeObjectURL(preview);
        return;
      }
      const remap = (positions: (string | null)[]) => positions.map(value => value === id ? saved.id : value);
      const changedParents = new Set(latestAssets.current.filter(item => item.slides?.includes(id)).map(item => item.id));
      const nextAssets = latestAssets.current.map(item => item.id === id ? normalized : {
        ...item, slides: (item.slides || []).map(value => value === id ? saved.id : value),
      });
      if (!nextAssets.some(item => item.id === saved.id)) nextAssets.unshift(normalized);
      const parent = record.carouselId ? nextAssets.find(item => item.id === record.carouselId) : null;
      if (parent) { parent.format = 'Carousel'; parent.slides = [...new Set([...(parent.slides || []), saved.id])].slice(0, 39); }
      latestAssets.current = nextAssets; setAssets(nextAssets);
      const nextFeeds = { ...latestFeeds.current };
      for (const [boardId, feed] of Object.entries(nextFeeds)) {
        const next = remap(feed);
        if (next.some((value, index) => value !== feed[index])) {
          nextFeeds[boardId] = next;
          void persist({ action: 'save', boardId, positions: next });
        }
      }
      latestFeeds.current = nextFeeds; setFeeds(nextFeeds);
      for (const asset of nextAssets) {
        if (asset === parent || changedParents.has(asset.id)) {
          void persist({ action: 'save', boardId: record.boardId, asset });
        }
      }
      setHistory(current => current.map(remap)); setFuture(current => current.map(remap));
      setSelectedId(current => current === id ? saved.id : current);
      phase('uploaded', undefined, saved.id);
      uploadRecords.current.delete(id);
      URL.revokeObjectURL(preview);
    } catch (error) {
      phase('failed', error instanceof Error ? error.message : 'Upload interrupted. Check your connection and retry.');
    } finally { activeUploads.current.delete(id); }
  };
  const queueUpload = (id: string) => {
    uploadQueue.current = uploadQueue.current.catch(() => undefined).then(() => runUpload(id));
    return uploadQueue.current;
  };
  const addUploads = async (files: FileList | File[] | null, carouselId: string | null = null, replacement?: { id: string; boardId: string; sourceId?: string }) => {
    if (!files?.length) return;
    const chosen = Array.from(files).slice(0, replacement ? 1 : carouselId ? Math.max(0, 39 - (latestAssets.current.find(a => a.id === carouselId)?.slides || []).length) : undefined);
    for (const [index, file] of chosen.entries()) {
      const id = 'local-' + crypto.randomUUID();
      uploadRecords.current.set(id, { file, boardId: replacement?.boardId || activeBoardId, replacementId: index === 0 ? replacement?.id || null : null, replacementSourceId: replacement?.sourceId, carouselId });
      setUploadTasks(current => [...current, { id, name: file.name, phase: 'preparing' }]);
      void queueUpload(id);
    }
    if (fileInput.current) fileInput.current.value = '';
    if (carouselInput.current) carouselInput.current.value = '';
    await uploadQueue.current;
  };
  const uploadFiles = (files: FileList | File[] | null) => addUploads(files);
  const uploadDroppedFiles = (files: File[]) => {
    // Replacement is explicit and confined to its own single-file input.
    setLibraryFilter('all');
    void uploadFiles(files);
  };
  const uploadCarouselFiles = (files: FileList | null, targetId: string | null) => addUploads(files, targetId);
  const uploadCoverFile = (files: FileList | null) => {
    const target = coverUploadTarget.current; coverUploadTarget.current = null;
    if (target && files?.length) void addUploads(Array.from(files), null, target);
    if (coverInput.current) coverInput.current.value = '';
  };
  const chooseLibraryCover = async (sourceId: string) => {
    if (!selectedAsset) throw new Error('Open a post first.');
    const target = { id: selectedAsset.id, boardId: activeBoardId, sourceId };
    const source = latestAssets.current.find(item => item.id === sourceId);
    if (!source || source.id.startsWith('local-')) throw new Error('Wait until this media is uploaded, then retry.');
    // A separate media record prevents changing a source used by another post.
    const response = await authFetch(source.url);
    if (!response.ok) throw await mediaRequestError(response, 'Load cover');
    const blob = await response.blob();
    await addUploads([new File([blob], source.fileName, { type: source.mimeType || blob.type })], null, target);
  };

  const toggleMediaSelection = (id: string) => {
    setMediaSelection((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const toggleMediaSelectMode = () => {
    setMediaSelectMode(!mediaSelectMode);
    setMediaSelection([]);
    setMediaDeleteFeedback(null);
  };

  const applyDeletedMedia = (ids: string[]) => {
    const removed = new Set(ids);
    ids.forEach(id => deletedMediaIds.current.add(id));
    const cleanFeed = (feed: (string | null)[]) => feed.map(id => id && removed.has(id) ? null : id);
    const cleanAssets = (current: Asset[]) => current
      .filter((asset) => !removed.has(asset.id))
      .map((asset) => asset.slides?.some(id => removed.has(id))
        ? { ...asset, slides: asset.slides.filter(id => !removed.has(id)) }
        : asset);
    const cleanFeeds = (current: typeof feeds) => Object.fromEntries(
      Object.entries(current).map(([boardId, feed]) => [boardId, cleanFeed(feed)]),
    );
    latestAssets.current = cleanAssets(latestAssets.current);
    latestFeeds.current = cleanFeeds(latestFeeds.current);
    setAssets(cleanAssets);
    setFeeds(cleanFeeds);
    setPublications((current) => current.map((publication) => {
      try {
        const snapshot = JSON.parse(publication.snapshot) as { positions?: (string | null)[]; assets?: Asset[] };
        return {
          ...publication,
          snapshot: JSON.stringify({
            ...snapshot,
            positions: cleanFeed(snapshot.positions || []),
            assets: cleanAssets(snapshot.assets || []),
          }),
        };
      } catch { return publication; }
    }));
    setSelectedId(current => current && removed.has(current) ? null : current);
    setPostId(current => current && removed.has(current) ? null : current);
    setGalleryPreviewId(current => current && removed.has(current) ? null : current);
    setHistory(current => current.map(cleanFeed));
    setFuture(current => current.map(cleanFeed));
    setMediaSelection((current) => current.filter((id) => !removed.has(id)));
  };

  const deleteMedia = async (requestedIds: string[]) => {
    if (!canEdit || mediaDeletionInFlight.current || publishing) return;
    const ids = [...new Set(requestedIds)].filter(id => !deletedMediaIds.current.has(id));
    if (!ids.length) return;
    if (ids.some(id => activeUploads.current.has(id))) {
      setMediaDeleteFeedback({ message: 'Wait for the upload to finish before deleting it.', failed: true });
      return;
    }
    mediaDeletionInFlight.current = new Set(ids);
    setMediaDeleteCount(ids.length);
    setMediaDeleteFeedback(null);
    const serverIds = ids.filter((id) => !id.startsWith('local-'));
    let completed = 0;
    const finish = (batch: string[]) => {
      if (!batch.length) return;
      const removed = new Set(batch);
      for (const asset of latestAssets.current) {
        if (removed.has(asset.id) && asset.url.startsWith('blob:')) URL.revokeObjectURL(asset.url);
      }
      batch.forEach(id => {
        uploadRecords.current.delete(id);
        window.clearTimeout(assetSaveTimers.current.get(id));
        assetSaveTimers.current.delete(id);
      });
      applyDeletedMedia(batch);
      setUploadTasks(current => current.filter(task => !removed.has(task.id) && !removed.has(task.assetId || '')));
      completed += batch.length;
    };
    const deletion = persistenceQueue.current.catch(() => undefined).then(async () => {
      finish(ids.filter(id => id.startsWith('local-')));
      // The endpoint accepts up to 100 IDs. Apply each result as it succeeds
      // so an interrupted large batch leaves only the remaining files selected.
      for (let offset = 0; offset < serverIds.length; offset += 100) {
        const batch = serverIds.slice(offset, offset + 100);
        const response = await authFetch('/contentpreview/api/media', {
          method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: batch }),
        });
        if (response.status === 401 || response.status === 403) throw new Error('Sign in again before retrying.');
        if (!response.ok) throw new Error('Please try again.');
        finish(batch);
      }
    });
    persistenceQueue.current = deletion;
    try {
      await deletion;
      setMediaDeleteFeedback({ message: `${completed} ${completed === 1 ? 'file' : 'files'} deleted.`, failed: false });
    } catch (error) {
      const result = completed ? `${completed} of ${ids.length} deleted.` : 'Could not delete the media.';
      const next = error instanceof Error && error.message === 'Sign in again before retrying.' ? error.message : 'Please try again.';
      setMediaDeleteFeedback({ message: `${result} ${next}`, failed: true });
    } finally {
      mediaDeletionInFlight.current = null;
      setMediaDeleteCount(0);
    }
  };

  const undo = () => {
    const previous = history.at(-1); if (!previous) return;
    setFuture((next) => [positions, ...next]); setHistory((past) => past.slice(0, -1));
    setFeeds((current) => ({ ...current, [activeBoardId]: previous })); persist({ action: 'save', boardId: activeBoardId, positions: previous });
  };
  const redo = () => {
    const next = future[0]; if (!next) return;
    setHistory((past) => [...past, positions]); setFuture((items) => items.slice(1));
    setFeeds((current) => ({ ...current, [activeBoardId]: next })); persist({ action: 'save', boardId: activeBoardId, positions: next });
  };

  const switchBoard = (id: string) => {
    setActiveBoardId(id); setHistory([]); setFuture([]); setPostId(null);
    setSelectedId(null); setExchangeFirst(null); setAutoIndex(0); setPublishError('');
  };

  const openChat = (peer: ChatPeer) => {
    setChatOpenError('');
    setChatPeer(peer);
    chatAlerts.dismiss();
    setSection('chat');
  };

  useEffect(() => {
    if (!workspaceReady || !userRole || userRole === 'captions') return;
    const openNotification = () => {
      try {
        const top = window.top;
        if (!top || top.location.origin !== location.origin) return;
        const hash = top.location.hash.slice(1);
        const chat = /^chat=(team|admin|viewer|ereza)$/.exec(hash);
        const upload = /^review=([a-f0-9-]{36})$/i.exec(hash);
        if (!chat && !upload) return;
        top.history.replaceState(top.history.state, '', top.location.pathname + top.location.search);
        if (chat && (chat[1] === 'team' || chat[1] !== userRole)) {
          setChatOpenError('');
          setChatPeer(chat[1] as ChatPeer);
          setSection('chat');
        } else if (upload && userRole === 'admin') {
          setChatTarget({ kind: 'review', scope: '', id: upload[1] });
          setReviewOpened(true);
          setSection('review');
        }
      } catch { /* The app can also run outside the branded page. */ }
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === window.parent && event.data?.kind === 'ysabel-push-open') openNotification();
    };
    window.addEventListener('message', onMessage);
    openNotification();
    return () => window.removeEventListener('message', onMessage);
  }, [workspaceReady, userRole]);

  const openChatContent = (target: ContentRef) => {
    setChatOpenError('');
    if (!userRole || (target.kind === 'story' && !canOpenSection(userRole, 'stories')) ||
      (target.kind === 'reel' && !canOpenSection(userRole, 'reels'))) return;
    if (target.kind === 'post') {
      const publication = publications.find(item => item.boardId === target.scope);
      const snapshot = readPublishedSnapshot(publication);
      if (!snapshot?.positions.includes(target.id) || !snapshot.assets.some(asset => asset.id === target.id) ||
        !boards.some(board => board.id === target.scope && !board.archived)) {
        setChatOpenError('This post is no longer available in your preview.');
        return;
      }
      setPostReply(null);
      setSharedPost(target);
      return;
    }
    setChatTarget(target);
    if (target.kind === 'story') { setStoriesOpened(true); setSection('stories'); }
    else if (target.kind === 'reel') { setReelsOpened(true); setSection('reels'); }
    else { setReviewOpened(true); setSection('review'); }
  };

  const chooseMonth = async (month: number) => {
    if (monthBusy) return;
    setMonthMessage('');
    const name = `${PREVIEW_MONTHS[month]} ${monthYear}`;
    const existing = boards.find(board => !board.archived && board.name.toLowerCase() === name.toLowerCase());
    if (existing) { switchBoard(existing.id); return; }
    setMonthBusy(true);
    try {
      const board = await ensureMonthlyBoard(`${monthYear}-${String(month + 1).padStart(2, '0')}`);
      switchBoard(board.id);
    } catch (error) { setMonthMessage(error instanceof Error ? error.message : 'Unable to open this month. Please retry.'); }
    finally { setMonthBusy(false); }
  };

  const saveDefaultMonth = async () => {
    if (monthBusy || !activeBoard || activeBoard.archived) return;
    setMonthBusy(true); setMonthMessage('');
    try {
      const response = await authFetch('/contentpreview/api/workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'set-default-board', boardId: activeBoard.id }) });
      if (!response.ok) throw await mediaRequestError(response, 'Save default month');
      const data = await response.json() as { defaultBoardId: string };
      setDefaultBoardId(data.defaultBoardId);
      setMonthMessage('Default saved. The app will open on this feed across your devices.');
    } catch (error) { setMonthMessage(error instanceof Error ? error.message : 'Unable to save the default. Please retry.'); }
    finally { setMonthBusy(false); }
  };

  const createBoard = async (duplicate = false) => {
    const name = newBoardName.trim() || 'Untitled Direction';
    const sourcePool = duplicate ? (captionStore[activeBoardId] || DEFAULT_CAPTION_POOL) : { available: dedupeOrdered(Object.keys(captionCatalog)), used: [] };
    const newCaptionPool = cloneCaptionPool(sourcePool);
    try {
      const response = await authFetch('/contentpreview/api/workspace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: duplicate ? 'duplicate-board' : 'create-board', name, sourceBoardId: duplicate ? activeBoardId : undefined }) });
      const responseData = await response.json() as Board & { publication?: Publication };
      const { publication, ...board } = responseData;
      setBoards((current) => [board, ...current]); setFeeds((current) => ({ ...current, [board.id]: duplicate ? [...positions] : emptyFeed() })); setActiveBoardId(board.id);
      setCaptionStore((current) => ({ ...current, [board.id]: cloneCaptionPool(newCaptionPool) }));
      if (publication) setPublications((current) => [publication, ...current]);
    } catch {
      const id = crypto.randomUUID();
      const fallbackPositions = duplicate ? [...positions] : emptyFeed();
      setBoards((current) => [{ id, name, archived: false }, ...current]); setFeeds((current) => ({ ...current, [id]: fallbackPositions })); setActiveBoardId(id);
      setPublications((current) => [{ boardId: id, snapshot: JSON.stringify({ positions: writeStoredFeed(fallbackPositions), assets }), publishedAt: Date.now() }, ...current]);
      setCaptionStore((current) => ({ ...current, [id]: cloneCaptionPool(newCaptionPool) }));
    }
    setNewBoardOpen(false);
  };

  const duplicateBoard = () => { setNewBoardName((activeBoard?.name || 'Direction') + ' — Experiment 02'); setNewBoardOpen(true); };
  const archiveBoard = () => {
    if (!activeBoard) return; setBoards((current) => current.map((board) => board.id === activeBoardId ? { ...board, archived: true } : board));
    persist({ action: 'archive-board', boardId: activeBoardId }); const next = boards.find((board) => !board.archived && board.id !== activeBoardId); if (next) setActiveBoardId(next.id);
  };
  const deleteBoard = () => {
    setBoards((current) => current.filter((board) => board.id !== activeBoardId)); persist({ action: 'delete-board', boardId: activeBoardId });
    const next = boards.find((board) => board.id !== activeBoardId && !board.archived); if (next) setActiveBoardId(next.id); setDeleteOpen(false);
    setCaptionStore((current) => { const nextState = { ...current }; delete nextState[activeBoardId]; return nextState; });
  };
  const renameBoard = () => {
    setBoards((current) => current.map((board) => board.id === activeBoardId ? { ...board, name: renameValue } : board));
    persist({ action: 'rename-board', boardId: activeBoardId, name: renameValue }); setRenameOpen(false);
  };

  const enterPublishedMode = () => {
    setEdit(false); setSelectedId(null); setLibraryDockOpen(false); setArtDirection(false); setExchangeFirst(null);
  };

  const enterEditMode = () => { setEdit(true); };

  const publishBoard = async () => {
    if (!activeBoard || publishing || mediaDeletionInFlight.current) return;
    setPublishing(true); setPublishError('');
    try {
      if ([...uploadRecords.current.values()].some(record => record.boardId === activeBoardId && record.replacementId)) {
        throw new Error('Your new cover is not ready yet. Wait for Uploaded, or retry the failed cover upload, before publishing.');
      }
      const referenced = validatePublishMedia(positions, assets);
      await persistenceQueue.current.catch(() => undefined);
      const check = await authFetch('/contentpreview/api/workspace', { cache: 'no-store' });
      if (!check.ok) throw await mediaRequestError(check, 'Media verification');
      const server = await check.json() as WorkspaceData;
      validatePublishMedia(positions, assets, new Set(server.media.map(asset => asset.id)));
      for (const id of referenced) {
        window.clearTimeout(assetSaveTimers.current.get(id));
        assetSaveTimers.current.delete(id);
      }
      const response = await authFetch('/contentpreview/api/workspace', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(workspacePayload({ action: 'publish-board', boardId: activeBoardId, positions, assets: assets.filter((asset) => referenced.has(asset.id)) })),
      });
      if (!response.ok) throw await mediaRequestError(response, 'Publish');
      const publication = await response.json() as Publication;
      setPublications((current) => [publication, ...current.filter((item) => item.boardId !== publication.boardId)]);
      setSaveState('Saved');
      enterPublishedMode();
    } catch (error) { setPublishError(error instanceof Error ? error.message : 'Publishing was interrupted. Your draft is unchanged; please retry.'); }
    finally { setPublishing(false); }
  };

  const commonGridProps: FeedGridProps = {
    positions, assets, edit, viewer: !canEdit, grayscale, colorRhythm, similarity, exchangeFirst,
    onTile, onDragStart: startMediaDrag, onDragEnd: endMediaDrag, onPointerStart: beginPointerDrag, onDrop, onDelete: removePosition, onCrop: updateAsset,
  };

  const replyToPost = (asset: Asset, anchor?: ChatAnchor) => {
    setPostId(asset.id);
    setPostStart(anchor);
    setPostReply({ kind: 'post', scope: activeBoardId, id: asset.id, anchor });
  };

  const renderPreview = (presentationView = false) => {
    const props = {
      ...commonGridProps, positions: displayPositions, assets: displayAssets,
      edit: presentationView ? false : edit, colorRhythm: presentationView ? false : colorRhythm,
      similarity: presentationView ? false : similarity, exchangeFirst: null,
      onReply: presentationView || edit || !userRole || userRole === 'captions' || !publishedSnapshot ? undefined : replyToPost,
    };
    if (view === 'desktop') return <DesktopPreview {...props} />;
    if (view === 'grid') return <GridPreview {...props} />;
    return <MobilePreview {...props} />;
  };

  const filteredAssets = useMemo(() => assets.filter((asset) => {
    if (libraryFilter === 'photo') return !isVideoAsset(asset);
    if (libraryFilter === 'video') return isVideoAsset(asset);
    if (libraryFilter === 'used') return used.has(asset.id);
    if (libraryFilter === 'unused') return !used.has(asset.id);
    if (libraryFilter === 'archived') return asset.archived;
    return !asset.archived;
  }), [assets, libraryFilter, used]);

  const selectedMediaIds = useMemo(() => new Set(mediaSelection), [mediaSelection]);
  const allFilteredSelected = filteredAssets.length > 0 && filteredAssets.every(asset => selectedMediaIds.has(asset.id));
  const mediaDeleteDisabled = mediaDeleteCount > 0 || publishing;
  const toggleFilteredSelection = () => {
    const filteredIds = new Set(filteredAssets.map(asset => asset.id));
    setMediaSelection(current => allFilteredSelected
      ? current.filter(id => !filteredIds.has(id))
      : [...new Set([...current, ...filteredIds])]);
  };

  const mediaDeleteNotice = mediaDeleteFeedback && (
    <span
      className={mediaDeleteFeedback.failed ? 'media-delete-error' : 'media-delete-success'}
      role={mediaDeleteFeedback.failed ? 'alert' : 'status'}
    >
      {mediaDeleteFeedback.message}
    </span>
  );

  const activeCaptionPool = captionStore[activeBoardId] || DEFAULT_CAPTION_POOL;
  const activeCaptionTextById = useMemo(() => {
    const map = new Map<string, string>(Object.entries(captionCatalog));
    return (captionId: string) => map.get(captionId);
  }, [captionCatalog]);
  const captionFromId = (captionId: string): CommunityCaption | null => {
    const text = activeCaptionTextById(captionId);
    return text ? { id: captionId, text } : null;
  };
  const availableCaptions = useMemo(() => activeCaptionPool.available
    .map((id) => captionFromId(id))
    .filter((caption): caption is CommunityCaption => caption !== null), [activeCaptionPool.available, activeCaptionTextById]);
  const usedCaptions = useMemo(() => activeCaptionPool.used
    .map((id) => captionFromId(id))
    .filter((caption): caption is CommunityCaption => caption !== null), [activeCaptionPool.used, activeCaptionTextById]);
  const captionBulkCount = useMemo(() => parseCaptionRows(captionBulkText).length, [captionBulkText]);

  if (connectionError) {
    return <main className="login-screen"><section className="login-panel" role="alert"><div className="login-identity"><YsabelLoginLogo /></div><p>{connectionError}</p><Button onClick={() => { setConnectionError(''); setConnectionAttempt((attempt) => attempt + 1); }}>Try again</Button></section></main>;
  }

  if (authState === 'checking') {
    return <StartupScreen loadingText="Opening your private workspace…" />;
  }

  if (authState === 'login' || loginEntering) {
    return (
      <main className={`login-screen${loginEntering && workspaceReady ? ' is-entering' : ''}`} style={{ '--entry-duration': `${entryDuration}ms` } as CSSProperties}>
        <YsabelLoginBackground focused={loginFocused} entering={loginEntering} />
        <form className="login-panel" onSubmit={submitLogin} aria-busy={loginBusy || loginEntering} onFocusCapture={() => setLoginFocused(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setLoginFocused(false); }}>
          <div className="login-identity"><YsabelLoginLogo /></div>
          <div className="login-copy">
            <span className="page-kicker">Private creative direction</span>
            <h1>Content Media Preview</h1>
            <p aria-live="polite">{loginEntering ? 'Opening your private workspace…' : 'Sign in to curate the next Ysabel Society content direction.'}</p>
          </div>
          <>
            <label>Username<Input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} value={loginUsername} disabled={authState !== 'login' || loginBusy || loginEntering} onChange={(event) => setLoginUsername(event.target.value)} /></label>
            <label>Password<Input name="password" required type="password" autoComplete="current-password" value={loginPassword} disabled={authState !== 'login' || loginBusy || loginEntering} onChange={(event) => setLoginPassword(event.target.value)} /></label>
            {loginError && <p className="login-error" role="alert">{loginError}</p>}
            <Button type="submit" disabled={authState !== 'login' || loginBusy || loginEntering || !loginUsername || !loginPassword}>{loginEntering ? 'Opening workspace…' : loginBusy ? 'Signing in…' : <><LockKeyhole />Enter workspace</>}</Button>
          </>
          <footer>YSABEL SOCIETY · INTERNAL USE</footer>
        </form>
      </main>
    );
  }

  if (!workspaceReady) {
    return <StartupScreen loadingText="Preparing your current direction" />;
  }

  if (presentation) {
    return (
      <main className="presentation-mode">
        <header><div className="presentation-brand"><BrandAvatar size="sm" /><span>YSABEL SOCIETY</span></div><Tabs value={view} onValueChange={(value) => setView(value as ViewMode)}><TabsList variant="line" className="presentation-tabs"><TabsTrigger value="mobile">Mobile</TabsTrigger>{!mobilePreviewOnly && <><TabsTrigger value="desktop">Desktop</TabsTrigger><TabsTrigger value="grid">Grid</TabsTrigger></>}</TabsList></Tabs><Button variant="ghost" onClick={() => setPresentation(false)}><X />Exit presentation</Button></header>
        <div className={'presentation-canvas presentation-canvas--' + view}>{renderPreview(true)}</div>
        <footer><span>{activeBoard?.name}</span><span>YSABEL SOCIETY · CONTENT DIRECTION</span></footer>
      </main>
    );
  }


  return (
    <main className="app-shell">
      <Dialog open={monthsOpen} onOpenChange={setMonthsOpen}>
        <DialogContent className="month-picker-dialog">
          <DialogHeader><DialogTitle>Your preview months</DialogTitle><DialogDescription>Choose any month. Set a default to keep it as the opening feed on every device.</DialogDescription></DialogHeader>
          <div className="month-year-control">
            <Button variant="ghost" size="icon" aria-label="Previous year" disabled={monthBusy || monthYear <= 1900} onClick={() => setMonthYear(year => year - 1)}><ChevronLeft /></Button>
            <label>Year<Input type="number" min={1900} max={2200} value={monthYear} disabled={monthBusy} onChange={event => { const year = Number(event.target.value); setMonthYear(year); }} /></label>
            <Button variant="ghost" size="icon" aria-label="Next year" disabled={monthBusy || monthYear >= 2200} onClick={() => setMonthYear(year => year + 1)}><ChevronRight /></Button>
          </div>
          <div className="month-choice-grid" aria-label="Choose preview month">
            {PREVIEW_MONTHS.map((month, index) => {
              const board = boards.find(item => item.name.toLowerCase() === `${month} ${monthYear}`.toLowerCase());
              return <button type="button" key={month} disabled={monthBusy || !Number.isInteger(monthYear) || monthYear < 1900 || monthYear > 2200} aria-pressed={Boolean(board && board.id === activeBoardId)} onClick={() => void chooseMonth(index)}>
                <strong>{month}</strong><small>{board?.archived ? 'Restore month' : board?.id === defaultBoardId ? 'Default preview' : board ? 'Open feed' : 'Create month'}</small>
              </button>;
            })}
          </div>
          <div className="month-default-row"><div><small>Selected feed</small><strong>{activeBoard?.name || 'Choose a month'}</strong></div><Button variant="outline" disabled={monthBusy || !activeBoard || activeBoard.archived || activeBoardId === defaultBoardId} onClick={() => void saveDefaultMonth()}>{monthBusy ? 'Saving…' : activeBoardId === defaultBoardId ? 'Default preview' : 'Make default'}</Button></div>
          <p className="month-picker-status" role="status">{monthMessage || 'Switch freely between months. Only “Make default” changes your opening feed.'}</p>
          <DialogFooter><Button onClick={() => setMonthsOpen(false)}>View feed</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      {canEdit && <><input ref={fileInput} className="sr-file" type="file" multiple accept="image/jpeg,image/png,image/webp,video/*,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.3gp,.3g2,.ogv" onChange={(event) => uploadFiles(event.target.files)} />
      <input ref={carouselInput} className="sr-file" type="file" multiple accept="image/jpeg,image/png,image/webp,video/*,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.3gp,.3g2,.ogv" onChange={(event) => uploadCarouselFiles(event.target.files, selectedId)} />
      <input ref={coverInput} className="sr-file" type="file" aria-label="Upload a replacement cover" accept="image/jpeg,image/png,image/webp,video/*,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.3gp,.3g2,.ogv" onChange={event => uploadCoverFile(event.target.files)} /></>}
      <div className="mobile-brand-header" aria-label="Ysabel Society Content Preview">
        <span className="mobile-brand-emblem"><BrandAvatar size="sm" /></span>
        <span className="mobile-brand-wordmark"><strong>YSABEL</strong><small>SOCIETY</small></span>
        <span className="mobile-brand-rule" aria-hidden="true" />
        <em>Content Preview</em>
      </div>
      {chatAlerts.alert && <aside className="workspace-chat-alert" aria-label="Chat notification">
        <button className="workspace-chat-alert-open" type="button" onClick={() => openChat(chatAlerts.alert!.peer)}>
          <Bell aria-hidden="true" /><span role="status"><strong>New message from {CHAT_NAMES[chatAlerts.alert.sender]}</strong><small>{chatAlerts.alert.peer === 'team' ? 'Team chat' : 'Private chat'}</small></span>
        </button>
        <button className="workspace-chat-alert-close" type="button" aria-label="Dismiss message alert" onClick={chatAlerts.dismiss}><X /></button>
      </aside>}
      <WorkspaceNavigation section={section} role={userRole || 'viewer'} unread={unreadChat} onNavigate={value => {
        if (!userRole || !canOpenSection(userRole, value)) return;
        if (value === 'stories' && !storiesOpened) {
          storyWeekLoader.prime(weekOf(), authToken);
          setStoriesOpened(true);
        }
        if (value === 'ereza') setErezaOpened(true);
        if (value === 'review') setReviewOpened(true);
        if (value === 'reels') setReelsOpened(true);
        if (value === 'notes') setNoteSelection(null);
        setSection(value);
      }} />

      <section className="workspace">
        <header className="topbar">
          {userRole === 'captions' ? <div className="board-title stories-topbar-title"><span className="board-eyebrow">Ysabel Society</span><span className="board-name">Community Captions</span></div> : section === 'chat' ? <div className="board-title"><span className="board-eyebrow">Ysabel Society</span><span className="board-name">Team workspace</span></div> : section === "stories" || section === 'notes' || section === 'ereza' ? <div className="board-title stories-topbar-title"><span className="board-eyebrow">{section === 'stories' ? 'Story direction' : 'Content planning'}</span><span className="board-name">{section === 'stories' ? 'Weekly planning' : section === 'notes' ? 'Notes' : 'Calendar Plan'}</span></div> : <DropdownMenu>
            <DropdownMenuTrigger className="board-title"><span className="board-eyebrow">Content direction</span><span className="board-name">{activeBoard?.name}<ChevronDown /></span></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="board-menu">
              <DropdownMenuGroup>
              <DropdownMenuLabel>Feed boards</DropdownMenuLabel>
              {canEdit && <DropdownMenuItem onClick={() => { setMonthYear(calendar.year); setMonthMessage(''); setMonthsOpen(true); }}><CalendarHeart />Choose month · Set default</DropdownMenuItem>}
              <DropdownMenuSeparator />
              {boards.filter((board) => !board.archived).map((board) => <DropdownMenuItem key={board.id} onClick={() => switchBoard(board.id)}>{board.name}{board.id === defaultBoardId && <span className="menu-current">Default</span>}{board.id === activeBoardId && <Check size={14} />}</DropdownMenuItem>)}
              </DropdownMenuGroup>
              {edit && <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => { setNewBoardName('September — Direction B'); setNewBoardOpen(true); }}><Plus />New board</DropdownMenuItem>
                <DropdownMenuItem onClick={duplicateBoard}><Copy />Duplicate feed</DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setRenameValue(activeBoard?.name || ''); setRenameOpen(true); }}>Rename feed</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={archiveBoard}><Archive />Archive feed</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 />Delete feed</DropdownMenuItem>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>}
          {section === 'feed' && <Tabs value={view} onValueChange={(value) => setView(value as ViewMode)} className="topbar-center"><TabsList variant="line" className="view-tabs"><TabsTrigger value="mobile"><Smartphone />Mobile</TabsTrigger>{!mobilePreviewOnly && <><TabsTrigger value="desktop"><Monitor />Desktop</TabsTrigger><TabsTrigger value="grid"><Grid3X3 />Grid</TabsTrigger></>}</TabsList></Tabs>}
          <div className="topbar-actions">
            {section === "feed" && <>
            {edit ? <span className="save-state">{mediaProcessing || `Draft · ${saveState}`}</span> : <span className="published-state" title={activePublication ? `Published ${new Date(activePublication.publishedAt).toLocaleString()}` : 'Published feed'}><Check />Live</span>}
            {edit && <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!history.length} onClick={undo}><Undo2 /></Button>}
            {edit && <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 /></Button>}
            <Button variant="ghost" size="sm" onClick={() => setAutoPreview(true)}><Play />Auto preview</Button>
            {canEdit && <fieldset className="workspace-mode"><legend className="sr-only">Workspace mode</legend>
              <button className={!edit ? 'active' : ''} onClick={enterPublishedMode}><Check />Published</button>
              <button className={edit ? 'active' : ''} onClick={enterEditMode}><SlidersHorizontal />Edit</button>
            </fieldset>}
            {publishError && <span className="publish-error" role="alert">{publishError}</span>}
            {edit && <Button className="publish-button" size="sm" disabled={publishing} onClick={publishBoard}><Upload /><span>{publishing ? 'Publishing…' : 'Publish changes'}</span></Button>}
            <Button variant="outline" size="sm" onClick={() => setPresentation(true)}><Maximize2 />Present</Button>
            </>}
            {userRole && userRole !== 'captions' && <DeviceNotifications key={authToken} token={authToken} admin={userRole === 'admin'} />}
            <Button className="logout-button" variant="ghost" size="icon-sm" aria-label="Log out" title="Log out" onClick={logout}><LogOut /></Button>
            {logoutError && <span className="publish-error" role="alert">{logoutError}</span>}
          </div>
        </header>

        {section === 'feed' && (
          <div className="workspace-body">
            <div className="canvas-meta">
              <div><span className="eyebrow">{edit ? 'Draft' : 'Published'} · {view}</span><span className="dot" />{displayPositions.slice(0, FEED_SIZE).filter(Boolean).length} of {FEED_SIZE} posts</div>
              {edit && <button className={artDirection ? 'active' : ''} onClick={() => setArtDirection(!artDirection)}><Sparkles />Art direction</button>}
            </div>
            <div className={'canvas canvas--' + view}>{renderPreview()}</div>
            {edit && <aside className="edit-dock"><SlidersHorizontal /><span>Drag posts directly</span><span className="dock-divider" /><button className={rearrangeMode === 'swap' ? 'active' : ''} onClick={() => setRearrangeMode('swap')}>Swap</button><button className={rearrangeMode === 'insert' ? 'active' : ''} onClick={() => setRearrangeMode('insert')}>Insert</button><span className="dock-divider" /><button className={exchangeMode ? 'active' : ''} onClick={() => { setExchangeMode(!exchangeMode); setExchangeFirst(null); }}><ArrowLeftRight />Exchange</button><button className={libraryDockOpen ? 'active' : ''} onClick={() => setLibraryDockOpen(!libraryDockOpen)}><Images />Library</button></aside>}
            {edit && libraryDockOpen && (
              <MediaFileDrop as="aside" onFiles={uploadDroppedFiles} className={'library-dock library-dock--' + libraryPreviewMode} style={{ width: libraryDockSize.width, height: libraryDockSize.height }}>
                <header>
                  <div><span>Media library</span><small>{filteredAssets.length} assets</small></div>
                  <button type="button" aria-label={mediaSelectMode ? 'Cancel selection' : 'Select media'} title={mediaSelectMode ? 'Cancel selection' : 'Select media'} aria-pressed={mediaSelectMode} disabled={mediaDeleteDisabled} onClick={toggleMediaSelectMode}><ListChecks /></button>
                  <button type="button" aria-label="Upload media" title="Upload media" onClick={() => fileInput.current?.click()}><Upload /></button>
                  <button type="button" aria-label="Close media library" title="Close" onClick={() => setLibraryDockOpen(false)}><X /></button>
                </header>
                <nav aria-label="Filter media">
                  {[['all', 'All'], ['unused', 'Unused'], ['photo', 'Photo'], ['video', 'Video']].map(([value, label]) => (
                    <button key={value} className={libraryFilter === value ? 'active' : ''} onClick={() => setLibraryFilter(value)}>{label}</button>
                  ))}
                </nav>
                <VirtualMediaGrid key={libraryFilter} items={filteredAssets} dock renderItem={(asset) => {
                  const selected = selectedMediaIds.has(asset.id);
                  return (
                    <article key={asset.id} className={selected ? 'selected' : ''}>
                      <button
                        className="library-dock-asset"
                        type="button"
                        draggable={!mediaSelectMode}
                        aria-label={mediaSelectMode ? 'Select ' + asset.name : 'Preview ' + asset.name}
                        aria-pressed={mediaSelectMode ? selected : undefined}
                        disabled={mediaSelectMode && mediaDeleteDisabled}
                        onClick={() => mediaSelectMode ? toggleMediaSelection(asset.id) : setGalleryPreviewId(asset.id)}
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = 'move';
                          event.dataTransfer.setData('text/plain', asset.id);
                          startMediaDrag({ type: 'library', id: asset.id });
                        }}
                        onDragEnd={endMediaDrag}
                      >
                        <AssetVisual asset={asset} original={libraryPreviewMode === 'original'} defer />
                        <UploadBadge id={asset.id} tasks={uploadTasks} />
                        {used.has(asset.id) && <i />}
                        {mediaSelectMode && <span className="library-selection-mark" aria-hidden="true">{selected && <Check />}</span>}
                      </button>
                      {!mediaSelectMode && (
                        <>
                          <button className="library-touch-drag" type="button" aria-label={'Drag ' + asset.name + ' into feed'} onPointerDown={(event) => {
                            event.preventDefault();
                            event.currentTarget.setPointerCapture(event.pointerId);
                            beginPointerDrag({ type: 'library', id: asset.id }, { pointerId: event.pointerId, x: event.clientX, y: event.clientY });
                          }}><Move /></button>
                          <button className="library-dock-delete" type="button" aria-label={'Delete ' + asset.name} title="Permanently delete file" disabled={mediaDeleteDisabled} onClick={() => void deleteMedia([asset.id])}><Trash2 /></button>
                          <UploadRetry id={asset.id} tasks={uploadTasks} onRetry={id => { void queueUpload(id); }} />
                        </>
                      )}
                    </article>
                  );
                }} />
                <footer>
                  {mediaSelectMode ? (
                    <>
                      <span role="status">{mediaDeleteCount ? 'Deleting…' : mediaSelection.length + ' selected'}</span>
                      <button type="button" disabled={mediaDeleteDisabled || !filteredAssets.length} onClick={toggleFilteredSelection}>{allFilteredSelected ? 'Deselect all' : 'Select all'}</button>
                      <button className="library-dock-bulk-delete" type="button" disabled={mediaDeleteDisabled || !mediaSelection.length} onClick={() => void deleteMedia(mediaSelection)}><Trash2 />Delete selected</button>
                    </>
                  ) : (
                    <>
                      <span title="Drop files from your computer here to upload. Drag a thumbnail to place it in the feed.">Drop files to upload · Drag to place</span>
                      <button type="button" onClick={toggleLibraryPreview} title="Change thumbnail framing"><Expand />{libraryPreviewMode === 'original' ? 'Original' : '4:5 crop'}</button>
                    </>
                  )}
                </footer>
                {(mediaDeleteCount > 0 && !mediaSelectMode || mediaDeleteNotice) && (
                  <div className="library-dock-notice">
                    {mediaDeleteCount ? <span role="status">Deleting…</span> : mediaDeleteNotice}
                    {mediaDeleteFeedback && <button type="button" aria-label="Dismiss deletion message" onClick={() => setMediaDeleteFeedback(null)}><X /></button>}
                  </div>
                )}
                <button className="library-dock-resize" type="button" aria-label="Resize media library" title="Drag to resize" onPointerDown={beginDockResize}><span /></button>
              </MediaFileDrop>
            )}
            {artDirection && <aside className="art-panel"><div className="art-panel-head"><div><span>Art direction</span><small>Visual continuity</small></div><button onClick={() => setArtDirection(false)}><X /></button></div><label><span><strong>Grayscale preview</strong><small>Read tonal balance</small></span><Switch checked={grayscale} onCheckedChange={setGrayscale} /></label><label><span><strong>Color rhythm</strong><small>Show dominant palettes</small></span><Switch checked={colorRhythm} onCheckedChange={setColorRhythm} /></label><label><span><strong>Similarity guidance</strong><small>Flag close compositions</small></span><Switch checked={similarity} onCheckedChange={setSimilarity} /></label><div className="direction-metric"><span>Average brightness <strong>42%</strong></span><i><b style={{ width: '42%' }} /></i></div><div className="direction-metric"><span>Visual density <strong>Balanced</strong></span><i><b style={{ width: '61%' }} /></i></div><div className="balance-row"><div><strong>83%</strong><span>Photography</span></div><div><strong>17%</strong><span>Video</span></div></div><div className="rhythm-strip">{['#1d3428','#a46e41','#d8c6a7','#8d1723','#1a1b19','#d8d4ca','#66523d','#1d3428'].map((color) => <i key={color} style={{ background: color }} />)}</div></aside>}
          </div>
        )}

        {(storiesOpened || section === 'stories') && <div style={{ display: section === 'stories' ? 'block' : 'none', minHeight: 0, flex: 1, overflow: 'auto' }}><SectionLoader><InstagramStories key={authToken} assets={assets} token={authToken} canEdit={canEdit} mobile={mobilePreviewOnly} onUpload={() => fileInput.current?.click()} onFiles={uploadDroppedFiles} chatTarget={chatTarget} onTargetHandled={clearChatTarget} /></SectionLoader></div>}
        {section === 'chat' && userRole && userRole !== 'captions' && <SectionLoader><TeamChat key={authToken} token={authToken} role={userRole} today={today}
          onOpen={openChatContent} openError={chatOpenError} peer={chatPeer} onPeer={setChatPeer} unread={chatAlerts.unread} markRead={chatAlerts.markRead} /></SectionLoader>}

        {canEdit && section === 'media' && (
          <MediaFileDrop className="library-page" onFiles={uploadDroppedFiles}>
            <header>
              <div>
                <span className="page-kicker">Independent collection</span>
                <h1>Media Library</h1>
                <p>Drag photos & videos from your computer anywhere here, or use Upload media.</p>
                <p>Originals up to 90 MB · Fast, lightweight previews · Wait for “Uploaded” before placing media.</p>
              </div>
              <div className="library-page-actions">
                <Button variant="outline" aria-pressed={mediaSelectMode} disabled={mediaDeleteDisabled} onClick={toggleMediaSelectMode}>
                  {mediaSelectMode ? <><X />Cancel selection</> : <><ListChecks />Select media</>}
                </Button>
                <Button variant="outline" onClick={() => { setSection('feed'); setEdit(true); setLibraryDockOpen(true); }}><Grid3X3 />Open beside feed</Button>
                <Button onClick={() => fileInput.current?.click()}><Upload />Upload media</Button>
              </div>
            </header>
            <Tabs value={libraryFilter} onValueChange={(value) => setLibraryFilter(String(value))}>
              <TabsList variant="line" className="library-tabs">
                {[['all', 'All'], ['photo', 'Photography'], ['video', 'Video'], ['used', 'Used'], ['unused', 'Unused'], ['archived', 'Archived']].map(([value, label]) => (
                  <TabsTrigger key={value} value={value}>{label}</TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            {(mediaSelectMode || mediaDeleteCount > 0 || mediaDeleteFeedback) && (
              <div className="library-selection-bar">
                <div className="library-selection-summary">
                  {mediaDeleteCount > 0 && <span role="status">Deleting {mediaDeleteCount}…</span>}
                  {mediaSelectMode && !mediaDeleteCount && <span role="status">{mediaSelection.length} selected</span>}
                  {mediaDeleteNotice}
                </div>
                <div className="library-selection-actions">
                  {mediaSelectMode && (
                    <>
                      <Button size="sm" variant="outline" disabled={mediaDeleteDisabled || !filteredAssets.length} onClick={toggleFilteredSelection}>
                        {allFilteredSelected ? 'Deselect all in view' : 'Select all in view'}
                      </Button>
                      <Button size="sm" variant="destructive" disabled={mediaDeleteDisabled || !mediaSelection.length} onClick={() => void deleteMedia(mediaSelection)}>
                        <Trash2 />Delete selected{mediaSelection.length > 0 ? ' (' + mediaSelection.length + ')' : ''}
                      </Button>
                    </>
                  )}
                  {mediaDeleteFeedback && <Button size="icon-sm" variant="ghost" aria-label="Dismiss deletion message" onClick={() => setMediaDeleteFeedback(null)}><X /></Button>}
                </div>
              </div>
            )}
            <VirtualMediaGrid key={libraryFilter} items={filteredAssets} renderItem={(asset) => {
              const selected = selectedMediaIds.has(asset.id);
              const download = mediaDownload(asset);
              return (
                <article key={asset.id} className={selected ? 'selected' : ''}>
                  <button
                    className="library-asset-button"
                    type="button"
                    draggable={!mediaSelectMode}
                    aria-label={mediaSelectMode ? 'Select ' + asset.name : 'Preview ' + asset.name}
                    aria-pressed={mediaSelectMode ? selected : undefined}
                    disabled={mediaSelectMode && mediaDeleteDisabled}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', asset.id);
                      startMediaDrag({ type: 'library', id: asset.id });
                    }}
                    onDragEnd={endMediaDrag}
                    onClick={() => mediaSelectMode ? toggleMediaSelection(asset.id) : setGalleryPreviewId(asset.id)}
                  >
                    <span className="library-thumb">
                      <AssetVisual asset={asset} defer />
                      <UploadBadge id={asset.id} tasks={uploadTasks} />
                      {used.has(asset.id) && <em>Used</em>}
                      {mediaSelectMode && <span className="library-selection-mark" aria-hidden="true">{selected && <Check />}</span>}
                    </span>
                    <strong>{asset.name}</strong>
                    <small>{asset.format} · {asset.category}</small>
                  </button>
                  {!mediaSelectMode && (
                    <>
                      <button className="library-delete-one" type="button" aria-label={'Delete ' + asset.name} title="Permanently delete file" disabled={mediaDeleteDisabled} onClick={() => void deleteMedia([asset.id])}><Trash2 /></button>
                      {download && <a className="library-download-one" href={download.href} download={download.name} aria-label={'Download ' + asset.name} title="Download file"><Download aria-hidden="true" /></a>}
                    </>
                  )}
                </article>
              );
            }} />
          </MediaFileDrop>
        )}

        {(canEdit || userRole === 'captions') && section === 'captions' && <section className={'captions-page' + (canEdit ? '' : ' captions-page--limited')}>
          <header><span className="page-kicker">Social direction writing</span><h1>Community Captions</h1><p>Keep one list of reusable caption suggestions and track what has already been used.</p></header>
          {canEdit && <div className="captions-import">
            <div className="captions-import-head">
              <div>
                <strong>Import captions in bulk</strong>
                <small>Paste one caption per row (you can keep row numbers).</small>
              </div>
              <Button size="icon" variant="ghost" onClick={() => setCaptionBulkText('')} disabled={!captionBulkText}><X /></Button>
            </div>
            <Textarea value={captionBulkText} onChange={(event) => setCaptionBulkText(event.target.value)} placeholder="1. Monday night...&#10;2. Tuesday night..." />
            <div className="captions-import-foot">
              <span>{captionBulkCount}/100 rows ready to add</span>
              <Button size="sm" onClick={addCaptionRows} disabled={!captionBulkText.trim()}><Plus />Insert rows</Button>
            </div>
          </div>}
          <div className="captions-toolbar">
            <div className="captions-status" role="status">{captionSyncError || captionActionMessage || 'Choose a caption to mark it as used.'}</div>
            {canEdit && <div className="captions-actions">
              {usedCaptions.length > 0 && <Button variant="outline" onClick={removeAllUsedCaptions}><Undo2 />Return used</Button>}
              {selectedCaptionIds.length > 0 && <Button variant="destructive" onClick={deleteSelectedCaptions}><Trash2 />Delete selected ({selectedCaptionIds.length})</Button>}
              <Button variant="destructive" onClick={deleteAllCaptions}><Trash2 />Delete all</Button>
            </div>}
          </div>
          <div className="captions-columns">
            <article className="captions-block">
              <header>
                <div>
                  <span>Available captions</span>
                  <p>{availableCaptions.length} remaining</p>
                </div>
                <div className="captions-block-actions">
                  {canEdit && availableCaptions.length > 0 && <Button size="sm" variant="outline" onClick={() => {
                    const selected = availableCaptions.filter((caption) => selectedCaptionIds.includes(caption.id)).length;
                    if (selected === availableCaptions.length) deselectCaptionSet(availableCaptions);
                    else selectCaptionSet(availableCaptions);
                  }}><Check />{availableCaptions.filter((caption) => selectedCaptionIds.includes(caption.id)).length === availableCaptions.length ? 'Clear selection' : 'Select all'}</Button>}
                </div>
              </header>
              <div className="caption-list">{availableCaptions.length ? availableCaptions.map((caption, index) => (
                <article key={caption.id} className={'caption-item' + (selectedCaptionIds.includes(caption.id) ? ' is-selected' : '')} style={{ '--caption-index': index } as CSSProperties}>
                  {canEdit && <label className="caption-select"><input type="checkbox" checked={selectedCaptionIds.includes(caption.id)} onChange={() => toggleCaptionSelection(caption.id)} /></label>}
                  <p>{caption.text}</p>
                  <div className="caption-item-actions"><Button size="sm" disabled={captionUpdating} onClick={() => useCaption(caption.id)}><Plus />Use</Button><Button size="icon-sm" variant="ghost" aria-label="Copy caption" onClick={() => copyCaption(caption.id)}><Copy /></Button>{canEdit && <Button size="icon-sm" variant="ghost" aria-label="Delete caption" onClick={() => deleteCaption(caption.id)}><Trash2 /></Button>}</div>
                </article>
              )) : <div className="caption-empty">No available captions. Promote one from used with Return.</div>}</div>
            </article>
            <article className="captions-block">
              <header>
                <div>
                  <span>Used captions</span>
                  <p>{usedCaptions.length} selected</p>
                </div>
                <div className="captions-block-actions">
                  {canEdit && usedCaptions.length > 0 && <Button size="sm" variant="outline" onClick={() => {
                    const selected = usedCaptions.filter((caption) => selectedCaptionIds.includes(caption.id)).length;
                    if (selected === usedCaptions.length) deselectCaptionSet(usedCaptions);
                    else selectCaptionSet(usedCaptions);
                  }}><Check />{usedCaptions.filter((caption) => selectedCaptionIds.includes(caption.id)).length === usedCaptions.length ? 'Clear selection' : 'Select all'}</Button>}
                </div>
              </header>
              <div className="caption-list">{usedCaptions.length ? usedCaptions.map((caption, index) => (
                <article key={caption.id} className={'caption-item caption-item--used' + (selectedCaptionIds.includes(caption.id) ? ' is-selected' : '')} style={{ '--caption-index': index } as CSSProperties}>
                  {canEdit && <label className="caption-select"><input type="checkbox" checked={selectedCaptionIds.includes(caption.id)} onChange={() => toggleCaptionSelection(caption.id)} /></label>}
                  <p>{caption.text}</p>
                  <div className="caption-item-actions"><Button size="sm" variant="outline" disabled={captionUpdating} onClick={() => removeUsedCaption(caption.id)}>Return</Button><Button size="icon-sm" variant="ghost" aria-label="Copy caption" onClick={() => copyCaption(caption.id)}><Copy /></Button>{canEdit && <Button size="icon-sm" variant="ghost" aria-label="Delete used caption" onClick={() => deleteCaption(caption.id)}><Trash2 /></Button>}</div>
                </article>
              )) : <div className="caption-empty">No used captions yet.</div>}</div>
            </article>
          </div>
        </section>}

        {canEdit && section === 'occasions' && <SectionLoader><OccasionsCalendar /></SectionLoader>}
        {(canEdit || userRole === 'ereza') && (erezaOpened || section === 'ereza') && <div style={{ display: section === 'ereza' ? 'grid' : 'none', minHeight: 0 }}><SectionLoader><ErezaPlanning token={authToken} isAdmin={canEdit} today={today} active={section === 'ereza'} /></SectionLoader></div>}
        {userRole && userRole !== 'captions' && (reviewOpened || section === 'review') && <div style={{ display: section === 'review' ? 'grid' : 'none', minHeight: 0 }}><SectionLoader><ErezaReview token={authToken} canUpload={userRole === 'ereza'} active={section === 'review'} today={today} prepareVideo={preparePlaybackVideo} role={userRole} chatTarget={chatTarget} onTargetHandled={clearChatTarget} /></SectionLoader></div>}
        {(userRole === 'admin' || userRole === 'viewer') && (reelsOpened || section === 'reels') && <div style={{ display: section === 'reels' ? 'grid' : 'none', minHeight: 0 }}>
          <SectionLoader><ErezaReview reels token={authToken} canUpload={userRole === 'admin'} active={section === 'reels'}
            today={today} prepareVideo={preparePlaybackVideo} role={userRole} chatTarget={chatTarget} onTargetHandled={clearChatTarget}
            onOpenChat={() => openChat(userRole === 'admin' ? 'viewer' : 'admin')} /></SectionLoader></div>}

        {canEdit && section === 'notes' && <section className="notes-page">
          <header><span className="page-kicker">Monthly creative record</span><h1>{notesMonthLabel} Notes</h1><p>Daily notes and monthly overviews are saved automatically.</p></header>
          <div className="notes-layout">
            <aside className="notes-calendar">
              <div className="notes-month-control">
                <Button variant="ghost" size="icon" aria-label="Previous notes month" disabled={notesMonth <= '1900-01'} onClick={() => browseNotesMonth(shiftMonth(notesMonth, -1))}><ChevronLeft /></Button>
                <Input aria-label="Notes month" type="month" min="1900-01" max="2200-12" value={notesMonth} onChange={event => browseNotesMonth(event.target.value)} />
                <Button variant="ghost" size="icon" aria-label="Next notes month" disabled={notesMonth >= '2200-12'} onClick={() => browseNotesMonth(shiftMonth(notesMonth, 1))}><ChevronRight /></Button>
                <Button variant="outline" onClick={() => setNoteSelection(null)}>Today</Button>
              </div>
              <button className={'notes-month-link ' + (selectedNoteDate === 'month' ? 'selected' : '')} onClick={() => setNoteSelection({ month: notesMonth, date: 'month' })}><NotebookPen /><span><strong>Month overview</strong><small>{notes.some(note => note.boardId === monthOverviewBoardId && note.noteDate === 'month' && note.body.trim()) ? 'Notes saved' : 'Add overall direction'}</small></span></button>
              <div className="notes-weekdays">{['M','T','W','T','F','S','S'].map((day, index) => <span key={day + index}>{day}</span>)}</div>
              <div className="notes-calendar-grid">{calendarDays(notesMonth).map((dateKey, index) => {
                if (!dateKey) return <span className="outside" key={index} />;
                const hasNote = Boolean(datedNotes.get(dateKey)?.body.trim());
                const hasMedia = assets.some(asset => asset.plannedDate === dateKey);
                return <button key={dateKey} aria-current={dateKey === today ? 'date' : undefined} aria-pressed={selectedNoteDate === dateKey}
                  aria-label={noteDateLabel(dateKey, { weekday: 'long', month: 'long', day: 'numeric' }) + (hasNote ? ', note saved' : '')}
                  className={(selectedNoteDate === dateKey ? 'selected ' : '') + (hasNote ? 'has-note' : '')}
                  onClick={() => setNoteSelection(dateKey === today ? null : { month: notesMonth, date: dateKey })}>
                  <span>{Number(dateKey.slice(-2))}</span><i>{hasNote && <b className="note-dot" />}{hasMedia && <b className="media-dot" />}</i>
                </button>;
              })}</div>
              <footer><span><i className="note-dot" />Note</span><span><i className="media-dot" />Planned post</span></footer>
            </aside>
            <div className="notes-editor">
              <header><div><span>{selectedNoteDate === 'month' ? 'Direction notes' : selectedNoteDate === today ? 'Today' : 'Daily notes'}</span><h2>{selectedNoteDate === 'month' ? `${notesMonthLabel} overview` : noteDateLabel(selectedNoteDate, { weekday: 'long', month: 'long', day: 'numeric' })}</h2></div><small>{saveState === 'Saved' ? 'Saved automatically' : saveState}</small></header>
              <Textarea aria-label={selectedNoteDate === 'month' ? 'Month overview' : 'Daily note'} value={noteBody} onChange={(event) => updateNote(event.target.value)} placeholder={selectedNoteDate === 'month' ? 'Write the visual direction, priorities, review feedback or reminders for this month…' : 'Write ideas, production details, caption thoughts or reminders for this day…'} />
            </div>
          </div>
          <section className="notes-history">
            <header><div><span className="page-kicker">Saved record</span><h2>All Notes</h2></div><strong>{savedNotes.length}</strong></header>
            <div>{savedNotes.length ? savedNotes.map((note) => {
              const board = boards.find((item) => item.id === note.boardId);
              const dateLabel = note.noteDate === 'month' ? 'Month overview' : new Date(note.noteDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
              return <article key={note.boardId + '-' + note.noteDate}>
                <button className="note-history-open" onClick={() => openSavedNote(note)}><NotebookPen /><span><strong>{dateLabel}</strong><small>{board?.name || 'Feed direction'} · Edited {new Date(note.updatedAt).toLocaleDateString()}</small><p>{note.body}</p></span><ChevronRight /></button>
                <button className="note-history-delete" title="Delete note" aria-label={'Delete note for ' + dateLabel} onClick={() => deleteNote(note.boardId, note.noteDate)}><Trash2 /></button>
              </article>;
            }) : <div className="notes-history-empty"><NotebookPen /><p>Your saved notes will appear here.</p></div>}</div>
          </section>
        </section>}


        {canEdit && section === 'archive' && <section className="archive-page"><header><span className="page-kicker">Stored directions</span><h1>Archive</h1><p>Paused feed concepts and media remain recoverable</p></header><div className="archive-list">{boards.filter((board) => board.archived).length ? boards.filter((board) => board.archived).map((board) => <div key={board.id}><Archive /><span><strong>{board.name}</strong><small>Feed board · {FEED_SIZE} positions</small></span><Button variant="outline" size="sm" onClick={() => { setBoards((current) => current.map((item) => item.id === board.id ? { ...item, archived: false } : item)); persist({ action: 'restore-board', boardId: board.id }); }}>Restore</Button></div>) : <div className="archive-empty"><Archive /><p>No archived feed boards.</p></div>}</div></section>}

        {canEdit && section === 'settings' && <section className="settings-page"><header><span className="page-kicker">Profile preview</span><h1>Ysabel Society Identity</h1><p>Profile information imported from the official Instagram account</p></header><div className="settings-content"><div className="identity-preview"><BrandAvatar size="xl" /><div><strong>Official Instagram artwork</strong><span>Current profile image · imported September 2026</span></div></div><label>Instagram username<Input defaultValue={instagramProfile.username} /></label><label>Profile name<Input defaultValue={instagramProfile.name} /></label><label>Biography<Textarea defaultValue={`${instagramProfile.category}\nReservations: ${instagramProfile.reservations}\n📍 ${instagramProfile.location}`} /></label><label>Location<Input defaultValue={instagramProfile.location} /></label><div className="settings-actions"><Button>Save profile details</Button><Button variant="outline" onClick={logout}><LogOut />Log out</Button></div></div></section>}
      </section>

      <UploadStatus tasks={uploadTasks} onRetry={id => { void queueUpload(id); }} onDismiss={() => setUploadTasks(current => current.filter(task => task.phase !== 'uploaded'))} />
      <Inspector asset={canEdit ? selectedAsset : null} assets={assets} initialCoverPicker={openCoverForId === selectedId && selectedId !== null} onClose={() => { setSelectedId(null); setOpenCoverForId(null); }} onChange={updateAsset} onChooseCover={chooseLibraryCover} onReplace={() => { if (!selectedAsset) return; coverUploadTarget.current = { id: selectedAsset.id, boardId: activeBoardId }; coverInput.current?.click(); }} onAddSlides={() => carouselInput.current?.click()} onDuplicate={() => { if (!selectedAsset) return; void authFetch(selectedAsset.url).then(async response => { if (!response.ok) throw await mediaRequestError(response, 'Duplicate'); const blob = await response.blob(); await uploadFiles([new File([blob], selectedAsset.fileName, { type: selectedAsset.mimeType })]); }).catch(error => setPublishError(error.message)); }} onRemove={() => { if (!selectedId) return; commitFeed(positions.map((id) => id === selectedId ? null : id)); setSelectedId(null); }} />

      {(() => {
        const asset = assets.find(item => item.id === galleryPreviewId);
        if (!asset) return null;
        const list = filteredAssets.some(item => item.id === asset.id) ? filteredAssets : assets;
        const next = (step: number) => setGalleryPreviewId(list[(list.findIndex(item => item.id === asset.id) + step + list.length) % list.length].id);
        return <GalleryViewer key={asset.id} name={asset.name} source={asset.url} thumbnail={mediaVariantUrl(asset.url, 'thumbnail') || asset.url} preview={mediaVariantUrl(asset.url, 'display') || asset.url}
          download={canEdit ? mediaDownload(asset) : undefined}
          video={isVideoAsset(asset) ? <AssetVisual asset={{ ...asset, cropZoom: 100 }} original contain /> : undefined}
          onClose={() => setGalleryPreviewId(null)} onPrevious={() => next(-1)} onNext={() => next(1)}
          onDetails={() => { setGalleryPreviewId(null); setSelectedId(asset.id); setEdit(true); }} />;
      })()}
      <Dialog open={Boolean(postAsset)} onOpenChange={open => {
        if (!open) { setPostId(null); setPostReply(null); setPostStart(undefined); setSharedPost(null); }
      }}>
        <DialogContent className="post-dialog" showCloseButton>
          <DialogHeader className="sr-only"><DialogTitle>Instagram post preview</DialogTitle><DialogDescription>Preview of the selected planned Instagram post.</DialogDescription></DialogHeader>
          {postAsset && <>
            <div className="post-layout">
              <div className="post-media" ref={postMedia} onLoadedMetadataCapture={event => {
                const target = event.target;
                if (!(target instanceof HTMLVideoElement) || postPreviewAnchor?.atMs === undefined) return;
                const slide = target.closest<HTMLElement>('[data-slide-id]')?.dataset.slideId || postAsset.id;
                if (!postPreviewAnchor.slideId || postPreviewAnchor.slideId === slide) seekChatFrame(target, postPreviewAnchor.atMs);
              }}>
                <CarouselVisual key={postAsset.id} asset={postAsset} assets={postAssets} startSlide={postPreviewAnchor?.slideId} contain />
              </div>
              <div className="post-copy-panel">
                <header><BrandAvatar size="sm" /><span><strong>{instagramProfile.username}</strong><small>{instagramProfile.location}</small></span><MoreHorizontal /></header>
                <div className="post-caption"><BrandAvatar size="sm" /><p><strong>{instagramProfile.username}</strong> {postAsset.caption || 'A study in taste, art and rhythm.'}</p></div>
                <div className="post-actions"><span><Heart /><MessageCircle /><Send /></span><Download /></div>
                <strong className="likes">Liked by the Ysabel Society team</strong>
                {!sharedPost && <small className="post-date">{postAsset.plannedDate ? new Date(postAsset.plannedDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'Date not assigned'}</small>}
              </div>
            </div>
            {postReply && userRole && userRole !== 'captions' ? <PreviewReply token={authToken} role={userRole} target={postReply} slide={postReply.anchor?.slideId ? [postAsset.id, ...postAsset.slides].indexOf(postReply.anchor.slideId) + 1 : undefined} onClose={() => setPostReply(null)} />
              : !presentation && (sharedPost || (!edit && publishedSnapshot?.positions.includes(postAsset.id))) && <div className="post-chat-reply">
                <PreviewReplyButton label="Reply to this post or slide" onClick={() => {
                  const stage = postMedia.current;
                  const slideId = stage?.querySelector<HTMLElement>('[data-active-slide="true"]')?.dataset.slideId;
                  const atMs = chatFrame(currentGridVideo(stage));
                  setPostReply({ kind: 'post', scope: sharedPost?.scope ?? activeBoardId, id: postAsset.id, anchor: slideId || atMs !== undefined ? { slideId, atMs } : undefined });
                }} />
              </div>}
            {canEdit && !presentation && !postReply && !sharedPost && <div className="post-edit-cover">
              <span>Change only the cover. Keep the rest of your carousel.</span>
              <Button variant="outline" onClick={() => { const id = postAsset.id; setPostId(null); setEdit(true); setSection('feed'); if (positions.includes(id) && byId.has(id)) { setSelectedId(id); setOpenCoverForId(id); } }}>{positions.includes(postAsset.id) ? 'Change cover' : 'Edit current draft'}</Button>
            </div>}
          </>}
        </DialogContent>
      </Dialog>

      <Dialog open={autoPreview} onOpenChange={setAutoPreview}><DialogContent className="auto-dialog" showCloseButton={false}><DialogHeader className="auto-head"><DialogTitle>Auto Preview</DialogTitle><DialogDescription>Cinematic sequence review · {activeBoard?.name}</DialogDescription></DialogHeader><div className="auto-stage">{(() => { const planned = displayPositions.filter(Boolean) as string[]; const asset = displayById.get(planned[autoIndex % Math.max(1, planned.length)]); return asset ? <CarouselVisual key={asset.id} asset={asset} assets={displayAssets} contain /> : <span>No planned media</span>; })()}</div><div className="auto-controls"><Button variant="ghost" size="icon" onClick={() => { const count = Math.max(1, displayPositions.filter(Boolean).length); setAutoIndex((autoIndex - 1 + count) % count); }}><ChevronLeft /></Button><Button className="auto-play" size="icon-lg" onClick={() => setAutoPlaying(!autoPlaying)}>{autoPlaying ? <Pause /> : <Play fill="currentColor" />}</Button><Button variant="ghost" size="icon" onClick={() => setAutoIndex((autoIndex + 1) % Math.max(1, displayPositions.filter(Boolean).length))}><ChevronRight /></Button><Select value={String(autoTiming)} onValueChange={(value) => setAutoTiming(Number(value))}><SelectTrigger size="sm"><SelectValue /></SelectTrigger><SelectContent>{[2,4,6].map((n) => <SelectItem key={n} value={String(n)}>{n} sec</SelectItem>)}</SelectContent></Select><Button variant="ghost" onClick={() => setAutoPreview(false)}>Close</Button></div></DialogContent></Dialog>

      <Dialog open={newBoardOpen} onOpenChange={setNewBoardOpen}><DialogContent className="small-dialog"><DialogHeader><DialogTitle>New feed direction</DialogTitle><DialogDescription>Create a clean board or duplicate the current arrangement.</DialogDescription></DialogHeader><label className="dialog-label">Board name<Input value={newBoardName} onChange={(e) => setNewBoardName(e.target.value)} /></label><DialogFooter><Button variant="outline" onClick={() => createBoard(false)}>Create empty</Button><Button onClick={() => createBoard(true)}><Copy />Duplicate current</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}><DialogContent className="small-dialog"><DialogHeader><DialogTitle>Rename feed</DialogTitle><DialogDescription>Update the board name without changing its arrangement.</DialogDescription></DialogHeader><label className="dialog-label">Feed name<Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} /></label><DialogFooter><Button onClick={renameBoard}>Rename</Button></DialogFooter></DialogContent></Dialog>
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this feed?</AlertDialogTitle><AlertDialogDescription>The feed board and its arrangement will be deleted. Media assets remain in the library.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={deleteBoard}>Delete feed</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>

    </main>
  );
}
