export const playbackCopyThreshold = 12_000_000;
export const maxPlaybackCopySize = 48_000_000;

export function videoPlaybackSource(source: string) {
  if (!source.startsWith('/contentpreview/api/media/')) return source;
  return `${source}${source.includes('?') ? '&' : '?'}variant=playback`;
}

// Keep the preview decodable on phones and limit the amount of data a viewer
// must buffer per second. Put the MP4 index at the front for progressive play.
export const previewEncoding = [
  '-vf', "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
  '-c:v', 'libx264', '-preset', 'superfast', '-crf', '22', '-pix_fmt', 'yuv420p',
  '-fpsmax', '30', '-g', '48', '-maxrate', '2400k', '-bufsize', '3200k',
  '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart',
];
