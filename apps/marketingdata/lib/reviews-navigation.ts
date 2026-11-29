export type ReviewSource = 'google' | 'sevenrooms' | 'social';
export const reviewVenues = ['all', 'asian', 'italian', 'garden'] as const;
const legacyTabs = ['Reviews & Comments', 'Guest Feedback'];

export function reviewLocation(search: string) {
  const query = new URLSearchParams(search);
  const legacy = legacyTabs.includes(query.get('sr_tab') || '');
  const source: ReviewSource = query.get('reviews_source') === 'social' ? 'social' : query.get('reviews_source') === 'sevenrooms' ||
    (!query.has('reviews_source') && legacy) ? 'sevenrooms' : 'google';
  const selectedVenue = query.get('reviews_venue') || (legacy ? query.get('sr_venue') : '') || 'all';
  const venue = reviewVenues.includes(selectedVenue as typeof reviewVenues[number]) ? selectedVenue : 'all';
  const selectedMonth = query.get('reviews_month') || 'latest';
  const month = /^(?:all|latest|\d{4}-(?:0[1-9]|1[0-2]))$/.test(selectedMonth) ? selectedMonth : 'latest';
  return {source, venue, month};
}

export function legacySevenRoomsReviews(search: string, hash: string) {
  let section = '';
  try { section = decodeURIComponent(hash.replace(/^#/, '')); } catch { return false; }
  if (section === 'Reviews' && new URLSearchParams(search).has('reviews_source')) return false;
  return ['', 'Seven Rooms', 'Reviews'].includes(section) &&
    legacyTabs.includes(new URLSearchParams(search).get('sr_tab') || '');
}

export function reviewsHref(source: ReviewSource, options: {venue?: string; month?: string} = {}) {
  const query = new URLSearchParams({reviews_source: source});
  if (source === 'sevenrooms') {
    query.set('reviews_venue', reviewVenues.includes(options.venue as typeof reviewVenues[number]) ? options.venue! : 'all');
    if (options.month && /^(?:all|latest|\d{4}-(?:0[1-9]|1[0-2]))$/.test(options.month)) query.set('reviews_month', options.month);
  }
  return '/marketingdata?' + query + '#Reviews';
}
