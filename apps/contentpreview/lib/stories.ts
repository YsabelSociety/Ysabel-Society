export type StoryItem = { id: string; mediaId: string; title: string; day: number; time: string; caption: string; fit: 'cover' | 'contain'; duration: number };
export const STORY_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export function weekOf(value = new Date()) {
  const date = new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}
export function storyDate(week: string, offset: number) {
  const date = new Date(week + 'T12:00:00Z'); date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function weekTitle(week: string, current = weekOf()) {
  return week === current ? 'This week' : week === storyDate(current, 7) ? 'Next week' : week === storyDate(current, -7) ? 'Last week' : 'Week of ' + shortDate(week);
}
export function shortDate(date: string) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}
export function storyDayLabel(week: string, day: number) {
  return new Date(storyDate(week, day) + 'T12:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
}
export function groupStoriesByDay(items: StoryItem[]) {
  const days = STORY_DAYS.map((name, day) => ({ name, day, items: [] as StoryItem[] }));
  for (const item of items) days[item.day]?.items.push(item);
  return days;
}
export function moveStory(items: StoryItem[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return items;
  const next = [...items]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next;
}
