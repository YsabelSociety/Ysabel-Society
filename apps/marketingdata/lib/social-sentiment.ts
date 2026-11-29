export const SOCIAL_PLATFORMS = ['instagram', 'facebook', 'tiktok'] as const;
export type SocialPlatform = typeof SOCIAL_PLATFORMS[number];
export const SENTIMENTS = ['positive', 'negative', 'mixed', 'neutral', 'review'] as const;
export type Sentiment = typeof SENTIMENTS[number];
export type SocialAuthor = {
  id?: string; username?: string; name?: string; profileUrl?: string; avatar?: string;
  avatarIsPlaceholder?: boolean;
  gender: 'male' | 'female' | 'not_provided' | 'organisation'; genderEvidence?: string;
};
export type SocialAnalysis = {
  sentiment: Sentiment; relevance: 'venue' | 'reaction' | 'promotion' | 'unclear';
  positive: string[]; negative: string[]; topics: string[]; reason: string;
  method: 'rules' | 'reviewed' | 'ai'; reviewedAt?: string; englishText?: string;
};
export type SocialAsset = {kind:'image'|'video';url:string;poster?:string;alt?:string};
export type SocialPostPreview = {id:string;platform:SocialPlatform;url:string;format:string;image?:string;media?:SocialAsset[];author:SocialAuthor;postPublishedAt:string|null;postMonth?:string};
export type SocialItem = {
  id: string; platform: SocialPlatform; kind: 'post' | 'comment'; postId: string;
  ownership: 'owned' | 'creator'; postPublishedAt: string | null; publishedAt: string | null;
  author: SocialAuthor; text: string; url: string; postUrl: string; format: string;
  image?: string; metrics?: { views?: number; likes?: number; comments?: number; shares?: number };
  origin: 'api' | 'public-research'; observedAt: string; analysis: SocialAnalysis;
  comments?: { state: 'not_checked' | 'complete' | 'partial' | 'blocked'; read: number; reported: number | null; detail: string };
  note?: string; textIsExcerpt?: boolean; summary?: string;
  postMonth?: string; publicationLabel?: string; postDatePrecision?: 'exact' | 'date' | 'relative';
  venueMatch?: 'confirmed' | 'needs_review';
  originalText?: string; attachments?: SocialAsset[]; media?: SocialAsset[]; postPreview?: SocialPostPreview; nativeCommentId?:string; commentDateLabel?:string;
};
export type SocialCoverage = {
  platform: SocialPlatform; month: string; state: 'not_started' | 'running' | 'complete' | 'partial' | 'blocked';
  detail: string; updatedAt: string | null; posts: number; comments: number; pending: number;
  errors: string[]; accountId?: string; publicResearch: { posts: number; comments: number; checkedAt: string | null };
};
export type SocialStats = ReturnType<typeof socialSummary>;
export type SocialView = {
  month: string; period: { start: string; end: string; today: string; inProgress: boolean };
  stats: SocialStats; rows: SocialItem[]; total: number; page: number; pages: number;
  coverage: SocialCoverage[]; refreshedAt: string | null; definition: string;
};
export const platformName = (value: string) => ({instagram:'Instagram',facebook:'Facebook',tiktok:'TikTok'}[value] || value);
export const sentimentName = (value: string) => ({positive:'Positive',negative:'Negative',mixed:'Mixed',neutral:'Neutral',review:'Needs review'}[value] || value);
export function localDay(time: string | null, timezone = 'Europe/Tirane') {
  if(!time)return '';
  const date = new Date(time);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type)?.value).join('-');
}
export function socialMonth(value: unknown, now = new Date()) {
  const current = localDay(now.toISOString()).slice(0,7);
  if (value == null || value === 'latest' || value === '') return current;
  if (typeof value !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(value) || value > current) throw new Error('INPUT:Choose an available month.');
  return value;
}
export function socialPeriod(month: string, now = new Date()) {
  const today = localDay(now.toISOString());
  const last = new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
  return {start:month+'-01',end:last > today ? today : last,today,inProgress:last >= today};
}
export function belongsToMonth(item: Pick<SocialItem,'postPublishedAt'|'postMonth'|'postDatePrecision'>, month: string) {
  if(item.postDatePrecision==='relative')return item.postMonth===month;
  return localDay(item.postPublishedAt).slice(0,7) === month;
}
export function canonicalSocialUrl(value: unknown, platform?: SocialPlatform) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./,'');
    if (url.protocol !== 'https:' || url.username || url.password || (platform && host !== platform+'.com')) return '';
    if (!['instagram.com','facebook.com','tiktok.com'].includes(host)) return '';
    url.hostname = 'www.'+host; url.hash = '';
    const identity = new URLSearchParams();
    for (const key of ['v','story_fbid','id','fbid','comment_id']) if (url.searchParams.has(key)) identity.set(key,url.searchParams.get(key)!);
    url.search = identity.toString();
    url.pathname = url.pathname.replace(/\/+$/,'') || '/';
    if(host==='instagram.com')url.pathname=url.pathname.replace(/^\/[^/]+\/(p|reels?|tv)\/([A-Za-z0-9_-]+)(?=\/|$)/,'/$1/$2').replace(/^\/reels\//,'/reel/');
    return url.toString();
  } catch { return ''; }
}
export function creatorKey(author: SocialAuthor, platform: SocialPlatform) {
  // A missing author is not an invented creator. Identities are never merged by display name.
  const identity = author.username?.trim().toLowerCase() || author.id || canonicalSocialUrl(author.profileUrl,platform);
  return identity ? platform+':'+identity : '';
}
export function safeAuthor(author: SocialAuthor): SocialAuthor {
  const gender = author.gender === 'organisation' || (['male','female'].includes(author.gender) && !!author.genderEvidence?.trim()) ? author.gender : 'not_provided';
  return {...author,gender,genderEvidence:gender==='not_provided'?undefined:author.genderEvidence};
}
export function socialPostIdentity(item: SocialItem) {
  const source = canonicalSocialUrl(item.postUrl || item.url, item.platform);
  let identity = source || item.postId;
  if (source) {
    const url = new URL(source);
    if (item.platform === 'instagram') identity = url.pathname.match(/^\/(?:p|reels?|tv)\/([^/]+)/)?.[1] || identity;
    if (item.platform === 'tiktok') identity = url.pathname.match(/\/(?:video|photo)\/(\d+)/)?.[1] || identity;
    if (item.platform === 'facebook') identity = url.pathname.match(/\/(?:posts|videos|reel)\/(?:[^/]+\/)?(\d+)$/)?.[1] || url.searchParams.get('story_fbid') || url.searchParams.get('v') || url.searchParams.get('fbid') || identity;
  }
  return item.platform + ':' + identity;
}
export function consolidateSocialPosts(items: SocialItem[]) {
  const posts = new Map<string, SocialItem>();
  for (const item of items) {
    let native=item.nativeCommentId;
    if(item.kind==='comment'&&!native){try{const url=new URL(item.url);native=url.searchParams.get('reply_comment_id')||url.searchParams.get('comment_id')||url.pathname.match(/\/c\/(\d+)/)?.[1];}catch{}if(!native&&/^comment:\d+(?:_\d+)?$/.test(item.id))native=item.id.replace(/^comment:/,'').split('_').at(-1);}
    const key=item.kind==='post'?'post:'+socialPostIdentity(item):'comment:'+item.platform+':'+(native||item.id.replace(/^comment:/,'')),prior=posts.get(key);
    if (!prior) { posts.set(key, item); continue; }
    const api = [prior, item].find(value => value.origin === 'api');
    const reviewed = [prior, item].find(value => value.analysis.method === 'reviewed');
    const latest = prior.observedAt > item.observedAt ? prior : item;
    const primary = api || latest, other = primary === prior ? item : prior;
    const author = {...other.author, ...Object.fromEntries(Object.entries(primary.author).filter(([,value]) => value != null && value !== ''))} as SocialAuthor;
    if (!primary.author.username && other.author.username) author.username = other.author.username;
    if (author.gender === 'not_provided' && other.author.genderEvidence) Object.assign(author, {gender:other.author.gender,genderEvidence:other.author.genderEvidence});
    const text = primary.text || other.text;
    const analysis = reviewed && [...reviewed.analysis.positive,...reviewed.analysis.negative].every(excerpt => text.includes(excerpt)) ? reviewed.analysis : primary.analysis;
    posts.set(key, {...other,...primary,author:safeAuthor(author),text,analysis,originalText:primary.originalText??other.originalText,attachments:primary.attachments?.length?primary.attachments:other.attachments,media:primary.media?.length?primary.media:other.media,summary:reviewed?.summary || primary.summary || other.summary,image:primary.image || other.image,observedAt:latest.observedAt,ownership:prior.ownership === 'owned' || item.ownership === 'owned' ? 'owned' : 'creator'});
  }
  return [...posts.values()];
}
const normalize = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const positivePattern = /\b(?:amazing|excellent|delicious|perfect|beautiful|wonderful|fantastic|recommend(?:ed)?|highly suggested|great (?:food|service|place|view|experience)|best (?:food|restaurant|place|view)|loved? (?:it|this|the|your)|shkelq\w*|mrekull\w*|perfekt\w*|rekomando\w*|shume (?:mire|bukur|kenaqur)|teper (?:mire|bukur)|sugjero\w*|buonissim\w*|bellissim\w*|wunderbar|ausgezeichnet)\b|(?:\b(?:10|11|12)\s*\/\s*10\b)/i;
const negativePattern = /\b(?:terrible|awful|horrible|disgusting|disappoint\w*|rude|unfriendly|unwelcoming|overpriced|overcharged|worst|poor (?:food|service|quality)|bad (?:food|service|experience)|slow (?:service|staff)|cold food|never again|not recommend|wouldn.t recommend|shtrenjt\w*|keq\w*|tmerr\w*|zhgenj\w*|skandal\w*|paprofesion\w*|mos shkoni|s.rekomando\w*|nuk (?:rekomando\w*|ia vlen)|priten\w*|prit\w* (?:gjate|shume)|arrogant\w*)\b/i;
const venuePattern = /\b(?:ysabel|food|dish|service|staff|waiter|waitress|restaurant|meal|dinner|lunch|view|rooftop|atmospher\w*|ambient\w*|ushqim\w*|sherbim\w*|kamarier\w*|restorant\w*|pamj\w*|cmim\w*|price|reservation|booking|rezervim\w*|recommend\w*|suggested)\b/i;
const topicPatterns: [string,RegExp][] = [
  ['Food',/\bfood|dish|meal|sushi|pasta|ushqim|kuzhin/i],['Service & hospitality',/service|staff|waiter|waitress|rude|unfriendly|hospitality|kamarier|sherbim|mirprit/i],
  ['Atmosphere & views',/atmospher|ambien|view|rooftop|music|pamj|muzik|decor/i],['Value',/price|expensive|overpriced|value|shtrenjt|cmim/i],['Reservations',/reserv|booking|table|rezerv|tavolin/i],
];
export function classifySocialText(text: string, options: {ownedPost?:boolean;promotion?:boolean} = {}): SocialAnalysis {
  if (options.ownedPost || options.promotion) return {sentiment:'neutral',relevance:'promotion',positive:[],negative:[],topics:[],reason:'Promotional content is kept in the archive and excluded from guest sentiment.',method:'rules'};
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(value=>value.trim()).filter(Boolean);
  const positive: string[] = [],negative: string[] = [];
  for (const sentence of sentences) {
    const normal = normalize(sentence).replace(/\b(?:not|never|isn.t|wasn.t)\s+(?:bad|rude|slow|expensive)\b/g,'').replace(/\bno complaints\b/g,'');
    if (negativePattern.test(normal)) negative.push(sentence);
    if (positivePattern.test(normal) && !/\b(?:not|isn.t|wasn.t|s.esht\w*|nuk)\s+(?:very\s+)?(?:good|great|beautiful|excellent|perfect|amazing|mire|bukur)\b/.test(normal)) positive.push(sentence);
  }
  const plain = normalize(text),hasWords = /[a-z]{3}/.test(plain.replace(/@[\w.]+|#[\w.]+/g,''));
  const sentiment: Sentiment = positive.length&&negative.length?'mixed':negative.length?'negative':positive.length?'positive':hasWords&&!venuePattern.test(plain)?'review':'neutral';
  return {sentiment,relevance:positive.length||negative.length||venuePattern.test(plain)?'venue':hasWords?'unclear':'reaction',positive,negative,
    topics:topicPatterns.filter(([,pattern])=>pattern.test(plain)).map(([label])=>label),method:'rules',
    reason:sentiment==='review'?'Meaning or relationship to Ysabel needs a contextual check.':positive.length||negative.length?'Suggested from explicit wording. Read the original before acting.':hasWords?'No explicit positive or negative venue feedback identified.':'Reaction or tag without a written venue assessment.'};
}
export function socialSummary(records: SocialItem[]) {
  const posts=records.filter(row=>row.kind==='post'),comments=records.filter(row=>row.kind==='comment');
  const creators=new Map<string,SocialAuthor>();
  for (const row of posts.filter(row=>row.ownership==='creator')) {const key=creatorKey(row.author,row.platform);if(key)creators.set(key,safeAuthor(row.author));}
  const feedback=records.filter(row=>row.venueMatch!=='needs_review'&&row.analysis.relevance==='venue' && !(row.kind==='post'&&row.ownership==='owned'));
  const sentiments=Object.fromEntries(SENTIMENTS.map(value=>[value,feedback.filter(row=>row.analysis.sentiment===value).length])) as Record<Sentiment,number>;
  const genders={male:0,female:0,organisation:0,not_provided:0};for(const author of creators.values())genders[author.gender]++;
  const platforms=SOCIAL_PLATFORMS.map(platform=>({platform,posts:posts.filter(row=>row.platform===platform).length,comments:comments.filter(row=>row.platform===platform).length,
    creatorPosts:posts.filter(row=>row.platform===platform&&row.ownership==='creator').length,
    ...Object.fromEntries(SENTIMENTS.map(value=>[value,feedback.filter(row=>row.platform===platform&&row.analysis.sentiment===value).length]))})) as {platform:SocialPlatform;posts:number;comments:number;creatorPosts:number;positive:number;negative:number;mixed:number;neutral:number;review:number}[];
  const days=new Map<string,number>();for(const row of posts){const date=localDay(row.postPublishedAt);if(date&&row.postDatePrecision!=='relative')days.set(date,(days.get(date)||0)+1);}
  return {posts:posts.length,ownedPosts:posts.filter(row=>row.ownership==='owned').length,creatorPosts:posts.filter(row=>row.ownership==='creator').length,comments:comments.length,creators:creators.size,
    unidentifiedCreators:posts.filter(row=>row.ownership==='creator'&&!creatorKey(row.author,row.platform)).length,feedback:feedback.length,
    positive:sentiments.positive+sentiments.mixed,negative:sentiments.negative+sentiments.mixed,sentiments,genders,platforms,undatedPosts:posts.filter(row=>!row.postPublishedAt||row.postDatePrecision==='relative').length,potentialMatches:posts.filter(row=>row.venueMatch==='needs_review').length,
    timeline:[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,posts])=>({date,posts}))};
}
export function socialMatches(row: SocialItem, filters: {platform?:string;sentiment?:string;view?:string;search?:string;kind?:string}) {
  if(filters.platform&&filters.platform!=='all'&&row.platform!==filters.platform)return false;
  if(filters.view==='creators'&&(row.kind!=='post'||row.ownership!=='creator'))return false;
  if(filters.view==='posts'&&row.kind!=='post')return false;
  if(filters.view==='comments'&&row.kind!=='comment')return false;
  if(filters.kind&&filters.kind!=='all'&&row.kind!==filters.kind)return false;
  if(filters.view==='feedback'&&(row.venueMatch==='needs_review'||row.analysis.relevance!=='venue'||row.kind==='post'&&row.ownership==='owned'))return false;
  if(filters.sentiment&&filters.sentiment!=='all'&&row.analysis.sentiment!==filters.sentiment&&!(row.analysis.sentiment==='mixed'&&['positive','negative'].includes(filters.sentiment)))return false;
  const search=normalize((filters.search||'').trim());return !search||normalize([row.author.name,row.author.username,row.originalText||row.text,...row.analysis.topics].join(' ')).includes(search);
}
