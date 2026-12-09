import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, FileText, Image, Play } from 'lucide-react';
import { useMediaVisibility } from '@/components/media-preview';
import { captureVideoCover } from '@/lib/video-cover';
import { CHAT_ENDPOINT, type ChatAttachment, type ChatContent } from '@/lib/team-chat';

function ChatVisual({ source, poster, video = false, fallbackFrame = false, label }: {
  source: string; poster?: string; video?: boolean; fallbackFrame?: boolean; label: string;
}) {
  const { ref, visible } = useMediaVisibility(true);
  const [seen, setSeen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState<string | null>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => { if (visible) setSeen(true); }, [visible]);
  useEffect(() => {
    if (!seen || !video || !fallbackFrame || (poster && !failed) || play) return;
    const controller = new AbortController();
    let url: string | undefined;
    void captureVideoCover(source, controller.signal).then(blob => {
      if (!blob || controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setFrame(url);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [seen, failed, fallbackFrame, play, poster, source, video]);
  const image = failed || !poster ? (video ? frame : source) : poster;
  return <span className="chat-visual" ref={ref}>
    {video ? (play
      ? <video src={source} controls autoPlay playsInline preload="metadata" aria-label={label} />
      : <button type="button" aria-label={'Play ' + label} onClick={() => setPlay(true)}>
        {seen && image && <img src={image} alt="" decoding="async" onError={() => setFailed(true)} />}
        <span className="chat-play"><Play fill="currentColor" aria-hidden="true" /></span>
      </button>) : seen && <img src={image ?? source} alt={label} decoding="async" onError={() => setFailed(true)} />}
  </span>;
}

export function ChatContentMedia({ content }: { content: ChatContent }) {
  const [slide, setSlide] = useState(0);
  const media = content.media || [];
  const item = media[slide] || media[0];
  if (!content.available || !item) return null;
  const api = content.kind === 'review' ? 'ereza-review' : 'media';
  const source = item.publicPath ? '/contentpreview-app' + item.publicPath : `/contentpreview/api/${api}/${encodeURIComponent(item.id)}`;
  const variant = content.kind === 'review' ? 'poster' : 'thumbnail';
  const poster = item.publicPath ? (item.video ? undefined : source) : source + '?variant=' + variant;
  return <div className="chat-content-media">
    <ChatVisual key={item.id} source={source} poster={poster} video={item.video} fallbackFrame label={content.title} />
    {media.length > 1 && <div className="chat-slides" aria-label="Post slides">
      <button type="button" disabled={slide === 0} aria-label="Previous slide" onClick={() => setSlide(value => value - 1)}><ArrowLeft /></button>
      <span>{slide + 1} / {media.length}</span>
      <button type="button" disabled={slide >= media.length - 1} aria-label="Next slide" onClick={() => setSlide(value => value + 1)}><ArrowRight /></button>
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
