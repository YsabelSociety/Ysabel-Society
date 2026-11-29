import {canonicalSocialUrl,localDay,type SocialItem,type SocialPlatform,type SocialPostPreview} from './social-sentiment';

const assetHosts=['cdninstagram.com','fbcdn.net','fbsbx.com','tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','byteoversea.com','ibytedtos.com','ibyteimg.com','muscdn.com','tiktokcdn-in.com'];
export function socialAssetUrl(value:unknown){
 if(typeof value!=='string'||value.length>6000)return '';
 try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443'||!assetHosts.some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))return '';
 if([...url.searchParams.keys()].some(key=>['access_token','oauth_token','authorization','auth_token'].includes(key.toLowerCase())))return '';
 url.hash='';return url.href;}catch{return '';}
}
export function socialEmbed(value:string,platform:SocialPlatform,format=''){
 const source=canonicalSocialUrl(value,platform);if(!source)return null;
 const url=new URL(source);
 if(platform==='tiktok'){
  const id=url.pathname.match(/^\/@[^/]+\/(?:video|photo)\/(\d{10,25})$/)?.[1];
  return id?{url:'https://www.tiktok.com/player/v1/'+id+'?controls=1&description=1&music_info=0&rel=0&autoplay=0',kind:'tiktok' as const,video:!url.pathname.includes('/photo/')}:null;
 }
 if(platform==='instagram'){
  const match=url.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]{4,64})(?:\/c\/\d+)?$/);
  return match?{url:'https://www.instagram.com/'+match[1]+'/'+match[2]+'/embed/captioned/',kind:'instagram' as const,video:match[1]!=='p'||/reel|video/i.test(format)}:null;
 }
 if(platform==='facebook'){
  const video=/\/(?:reel|videos)\//.test(url.pathname)||url.searchParams.has('v')||/reel|video/i.test(format);
  if(!/\/(?:posts|videos|reel)\//.test(url.pathname)&&!['v','story_fbid','fbid'].some(key=>url.searchParams.has(key)))return null;
  return {url:'https://www.facebook.com/plugins/'+(video?'video.php':'post.php')+'?'+new URLSearchParams({href:source,show_text:video?'false':'true',width:'500',...(video?{allowfullscreen:'true'}:{})}),kind:'facebook' as const,video};
 }
 return null;
}
export function socialMediaSource(item:SocialItem):SocialPostPreview{
 return item.kind==='comment'&&item.postPreview?item.postPreview:{id:item.id,platform:item.platform,url:item.postUrl||item.url,format:item.kind==='post'?item.format:'Post',image:item.kind==='post'?item.image:undefined,media:item.kind==='post'?item.media:undefined,author:item.author,postPublishedAt:item.postPublishedAt,postMonth:item.postMonth};
}
export function socialAssetIdentity(value:string){try{const url=new URL(value);const transforms=new URLSearchParams();for(const key of ['stp','width','height','format'])if(url.searchParams.has(key))transforms.set(key,url.searchParams.get(key)!);return url.hostname+url.pathname+'?'+transforms;}catch{return value;}}
export function socialAssetPath(item:Pick<SocialItem,'id'|'platform'|'postPublishedAt'|'postMonth'> & Partial<Pick<SocialItem,'author'|'image'|'media'|'attachments'>>,asset:'avatar'|'poster'|'media'|'attachment',index=0){
 const month=item.postMonth||localDay(item.postPublishedAt).slice(0,7);if(!month)return '';
 const value=asset==='avatar'?item.author?.avatar||item.author?.username:asset==='poster'?item.image||item.media?.[0]?.poster:asset==='media'?item.media?.[index]?.url:item.attachments?.[index]?.url;
 let version=2166136261;for(const char of socialAssetIdentity(value||''))version=Math.imul(version^char.charCodeAt(0),16777619);
 return '/marketingdata/api/social-sentiment-media?'+new URLSearchParams({month,platform:item.platform,id:item.id,asset,index:String(index),v:(version>>>0).toString(36)});
}
export const originalSocialText=(item:SocialItem)=>item.originalText??item.text;
export const emojiOnly=(text:string)=>!!text.trim()&&!/[\p{L}\p{N}]/u.test(text);
