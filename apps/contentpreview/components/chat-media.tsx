import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Expand, FileText, Image, Play } from 'lucide-react';
import { useMediaVisibility } from '@/components/media-preview';
import { captureVideoCover } from '@/lib/video-cover';
import { videoPlaybackSource } from '@/lib/video-preview';
import { CHAT_ENDPOINT, seekChatFrame, type ChatAttachment, type ChatContent } from '@/lib/team-chat';

function ChatVisual({ source, poster, video = false, fallbackFrame = false, label, atMs, openPreview }: {
  source: string; poster?: string; video?: boolean; fallbackFrame?: boolean; label: string; atMs?: number; openPreview?: () => void;
}) {
  const { ref, visible } = useMediaVisibility(true);
  const [seen, setSeen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState<string | null>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => { if (visible) setSeen(true); }, [visible]);
  useEffect(() => {
    if (!seen || !video || !fallbackFrame || (poster && !failed && atMs === undefined) || play) return;
    const controller = new AbortController();
    let url: string | undefined;
    void captureVideoCover(source, controller.signal, atMs === undefined ? undefined : atMs / 1000).then(blob => {
      if (!blob || controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setFrame(url);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [seen, failed, fallbackFrame, play, poster, source, video, atMs]);
  const image = frame || (failed || !poster ? (video ? null : source) : poster);
  return <span className="chat-visual" ref={ref}>
    {openPreview ? <button type="button" className="chat-preview-trigger" aria-label={label} onClick={openPreview}>
      {seen && image && <img src={image} alt="" decoding="async" onError={() => setFailed(true)} />}
      <span className="chat-preview-expand">{video ? <Play aria-hidden="true" /> : <Expand aria-hidden="true" />}</span>
    </button> : video ? (play
      ? <video src={source} controls autoPlay playsInline preload="metadata" aria-label={label} onLoadedMetadata={event => seekChatFrame(event.currentTarget, atMs)} />
      : <button type="button" aria-label={'Play ' + label} onClick={() => setPlay(true)}>
        {seen && image && <img src={image} alt="" decoding="async" onError={() => setFailed(true)} />}
        <span className="chat-play"><Play fill="currentColor" aria-hidden="true" /></span>
      </button>) : seen && <img src={image ?? source} alt={label} decoding="async" onError={() => setFailed(true)} />}
  </span>;
}

export function ChatContentMedia({ content, openPost }: { content: ChatContent; openPost?: (slideId: string, atMs?: number) => void }) {
  const media = content.media || [];
  const anchorIndex = media.findIndex(item => item.id === content.anchor?.slideId);
  const [slide, setSlide] = useState<number | null>(null);
  const position = Math.min(Math.max(0, slide ?? anchorIndex), media.length - 1);
  const item = media[position];
  if (!content.available || !item) return null;
  const review = content.kind === 'review' || content.kind === 'reel';
  const api = review ? 'ereza-review' : 'media';
  const query = content.kind === 'reel' ? 'space=reels&' : '';
  const base = `/contentpreview/api/${api}/${encodeURIComponent(item.id)}`;
  const source = item.publicPath ? '/contentpreview-app' + item.publicPath : base + (query ? '?space=reels' : '');
  const variant = review ? 'poster' : 'thumbnail';
  const poster = item.publicPath ? (item.video ? undefined : source) : base + '?' + query + 'variant=' + variant;
  const atMs = content.anchor?.slideId ? (anchorIndex === position ? content.anchor.atMs : undefined) :
    (position === 0 ? content.anchor?.atMs : undefined);
  return <div className="chat-content-media">
    <ChatVisual key={item.id + '-' + position} source={item.video && !review ? videoPlaybackSource(source) : source} poster={poster} video={item.video} fallbackFrame
      label={openPost ? (media.length > 1 ? `Open post at slide ${position + 1} of ${media.length}` : 'Open shared post') : content.title}
      atMs={atMs} openPreview={openPost && (() => openPost(item.id, atMs))} />
    {media.length > 1 && <div className="chat-slides" aria-label="Post slides">
      <button type="button" disabled={position === 0} aria-label="Previous slide" onClick={() => setSlide(position - 1)}><ArrowLeft /></button>
      <span>{position + 1} / {media.length}</span>
      <button type="button" disabled={position >= media.length - 1} aria-label="Next slide" onClick={() => setSlide(position + 1)}><ArrowRight /></button>
    </div>}
  </div>;
}

export function formatFileSize(size: number) {
  return size >= 1048576 ? `${(size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(size / 1024))} KB`;
}

export function SharedFiles({ messageId, files }: { messageId: number; files: ChatAttachment[] }) {
  return <div className="chat-attachments">{files.map(file => {
    const source = `${CHAT_ENDPOINT}/files/${messageId}/${file.id}`;
    const image = file.mime.startsWith('image/');
    const video = file.mime.startsWith('video/');
    const audio = file.mime.startsWith('audio/');
    const Icon = image ? Image : FileText;
    return <div className="chat-attachment" key={file.id}>
      {(image || video) && <ChatVisual source={source} video={video} fallbackFrame label={file.name} />}
      {audio && <audio src={source} controls preload="none" aria-label={file.name} />}
      <a className="chat-file-link" href={source + '?download=1'} download={file.name} aria-label={'Download ' + file.name}>
        <Icon aria-hidden="true" /><span><strong>{file.name}</strong><small>{formatFileSize(file.size)}</small></span><Download aria-hidden="true" />
      </a>
    </div>;
  })}</div>;
}
