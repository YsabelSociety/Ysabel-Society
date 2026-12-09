export function captureVideoCover(source: string, signal?: AbortSignal, seconds?: number): Promise<Blob | null> {
  if (signal?.aborted) return Promise.resolve(null);

  return new Promise(resolve => {
    const video = document.createElement('video');
    let target = 0;
    let capturing = false;
    let finished = false;
    const finish = (image: Blob | null) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(image);
    };
    const abort = () => finish(null);
    const timeout = window.setTimeout(abort, 8000);
    const capture = () => {
      if (capturing || video.seeking || video.readyState < 2 || !video.videoWidth || video.currentTime + 0.03 < target) return;
      capturing = true;
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) { finish(null); return; }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(finish, 'image/jpeg', 0.82);
      } catch { finish(null); }
    };

    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      target = Number.isFinite(video.duration)
        ? Math.min(Math.max(0, video.duration - 0.001), seconds ?? Math.min(0.8, video.duration * 0.15))
        : (seconds ?? 0);
      try { video.currentTime = target; } catch { target = 0; }
      capture();
    };
    video.onloadeddata = video.onseeked = capture;
    video.onerror = abort;
    signal?.addEventListener('abort', abort, { once: true });
    video.src = source;
    video.load();
  });
}
