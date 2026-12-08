import type { StoryItem } from './stories';

export type StoryMediaAsset = { id: string; name: string; url: string; mimeType: string; archived?: boolean; publicPath?: string };
type Snapshot = { items: StoryItem[]; assets: StoryMediaAsset[] };
export type StoryWeek = { weekStart: string; items: StoryItem[]; published: Snapshot | null; publishedAt: number | null };
export type StoryWeekSummary = { weekStart: string; count: number; publishedAt: number | null };
type WeekResponse = { week: StoryWeek; weeks: StoryWeekSummary[] };

export function createStoryWeekLoader(request: typeof fetch = fetch) {
  const read = async (week: string, token: string): Promise<WeekResponse> => {
    const response = await request('/contentpreview/api/stories?week=' + encodeURIComponent(week), {
      cache: 'no-store', credentials: 'same-origin', headers: { authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to connect. Please retry.');
    return data;
  };
  let prepared: { week: string; token: string; promise: Promise<WeekResponse>; started: number } | null = null;
  return {
    prime(week: string, token: string) {
      if (prepared?.week === week && prepared.token === token && Date.now() - prepared.started < 15000) return;
      const promise = read(week, token);
      prepared = { week, token, promise, started: Date.now() };
      // The Stories screen can retry if its navigation request failed.
      void promise.catch(() => { if (prepared?.promise === promise) prepared = null; });
    },
    load(week: string, token: string) {
      const match = prepared;
      prepared = null;
      if (match?.week === week && match.token === token && Date.now() - match.started < 15000) return match.promise;
      return read(week, token);
    },
    clear() { prepared = null; },
  };
}

export const storyWeekLoader = createStoryWeekLoader();
