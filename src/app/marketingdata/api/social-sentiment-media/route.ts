import {createHash} from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {fetchPublicInstagramPhoto} from '@/lib/public-instagram-photo';
import {SOCIAL_PLATFORMS,type SocialItem} from '../../../../../apps/marketingdata/lib/social-sentiment';
import {socialAssetIdentity,socialAssetUrl} from '../../../../../apps/marketingdata/lib/social-media';

export const runtime='nodejs';
const upstream='https://ysabel-society-intelligence.arberhalili1.chatgpt.site/marketingdata/api/social-sentiment';
type AssetRecord=Pick<SocialItem,'id'|'platform'|'author'|'image'|'media'|'attachments'>;
type ImageData={bytes:string;type:string;savedAt:string};
type RequestAsset={record:AssetRecord;kind:'avatar'|'poster'|'media'|'attachment';index:number};
const manifestCache=new Map<string,{until:number;request:Promise<AssetRecord[]>}>(),memory=new Map<string,ImageData>(),inflight=new Map<string,Promise<ImageData|null>>(),misses=new Map<string,number>();
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const imageStore=()=>getStore({name:'ysabel-social-media',consistency:'strong'});
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
class AccessError extends Error{constructor(message:string,readonly status=400){super(message);}}
function scope(month:unknown,platform:unknown){if(typeof month!=='string'||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||typeof platform!=='string'||platform!=='all'&&!SOCIAL_PLATFORMS.includes(platform as typeof SOCIAL_PLATFORMS[number]))throw new AccessError('Choose a valid month and platform.');return {month,platform};}
async function records(req:Request,month:string,platform:string,refresh=false){
 const cookie=(req.headers.get('cookie')||'').split(';').map(value=>value.trim()).filter(value=>value.startsWith('ys_marketing_session=')).join('; ');if(!cookie)throw new AccessError('Sign in to view source images.',401);
 const key=hash(cookie)+':'+month+':'+platform;let entry=manifestCache.get(key);
 if(refresh||!entry||entry.until<Date.now()){
  entry={until:Date.now()+60000,request:(async()=>{const response=await fetch(upstream+'?'+new URLSearchParams({op:'assets',month,platform}),{headers:{cookie},cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(20000)});if(!response.ok)throw new AccessError(response.status===401?'Sign in to view source images.':'The source image list could not be read.',response.status===401?401:503);const value=await response.json();if(!Array.isArray(value.assets))throw new AccessError('The source image list was incomplete.',503);return value.assets as AssetRecord[];})()};
  if(manifestCache.size>=20)manifestCache.delete(manifestCache.keys().next().value!);manifestCache.set(key,entry);
 }
 return entry.request;
}
function source(asset:RequestAsset){const item=asset.record;return socialAssetUrl(asset.kind==='avatar'?item.author.avatar:asset.kind==='poster'?item.image||item.media?.[0]?.poster||item.media?.find(value=>value.kind==='image')?.url:asset.kind==='media'?item.media?.[asset.index]?.kind==='image'?item.media[asset.index].url:item.media?.[asset.index]?.poster:item.attachments?.[asset.index]?.kind==='image'?item.attachments[asset.index].url:undefined);}
function assetKey(asset:RequestAsset){const url=source(asset);return url?'image/'+hash(socialAssetIdentity(url)):asset.kind==='avatar'&&asset.record.platform==='instagram'&&asset.record.author.username?'profile/'+hash('instagram:'+asset.record.author.username.toLowerCase()+':'+new Date().toISOString().slice(0,10)):'';}
async function download(url:string):Promise<ImageData|null>{
 if(!socialAssetUrl(url))return null;
 const response=await fetch(url,{headers:{Accept:'image/avif,image/webp,image/png,image/jpeg,image/gif'},redirect:'manual',signal:AbortSignal.timeout(9000)});
 const type=(response.headers.get('content-type')||'').split(';')[0];if(!response.ok||!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(type)||Number(response.headers.get('content-length'))>3000000)return null;
 const reader=response.body?.getReader();if(!reader)return null;const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>3000000)return null;chunks.push(chunk.value);}}finally{await reader.cancel().catch(()=>{});}
 return {bytes:Buffer.concat(chunks).toString('base64'),type,savedAt:new Date().toISOString()};
}
async function load(asset:RequestAsset):Promise<ImageData|null>{
 const key=assetKey(asset);if(!key||misses.get(key)!>Date.now())return null;const existing=memory.get(key);if(existing)return existing;if(inflight.has(key))return inflight.get(key)!;
 const request=(async()=>{let value:ImageData|null=null;try{value=await imageStore().get(key,{type:'json'}) as ImageData|null;}catch{}
  if(!value){let url=source(asset);if(!url&&asset.kind==='avatar'&&asset.record.platform==='instagram'&&asset.record.author.username)url=await fetchPublicInstagramPhoto(asset.record.author.username,5000);if(url)value=await download(url);if(value)await imageStore().setJSON(key,value).catch(()=>{});}
  if(value){if(memory.size>=32)memory.delete(memory.keys().next().value!);memory.set(key,value);}else{if(misses.size>=500)misses.delete(misses.keys().next().value!);misses.set(key,Date.now()+300000);}return value;
 })().catch(()=>null).finally(()=>inflight.delete(key));inflight.set(key,request);return request;
}
function assets(items:AssetRecord[]){const values:RequestAsset[]=[];for(const item of items){if(item.author.avatar||item.platform==='instagram'&&item.author.username)values.push({record:item,kind:'avatar',index:0});if(item.image||item.media?.some(asset=>asset.kind==='image'||asset.poster))values.push({record:item,kind:'poster',index:0});for(const [index,asset]of(item.media||[]).entries())if(asset.kind==='image')values.push({record:item,kind:'media',index});for(const [index,asset]of(item.attachments||[]).entries())if(asset.kind==='image')values.push({record:item,kind:'attachment',index});}const unique=new Map(values.map(value=>[assetKey(value),value]));unique.delete('');return [...unique].sort(([a],[b])=>a.localeCompare(b)).map(([,value])=>value);}
export async function GET(req:Request){try{
 const q=new URL(req.url).searchParams,{month,platform}=scope(q.get('month'),q.get('platform'));if(platform==='all')throw new AccessError('Choose an image source.');
 const id=q.get('id')||'',kind=q.get('asset')||'',index=Number(q.get('index')||0);if(id.length>1800||!['avatar','poster','media','attachment'].includes(kind)||!Number.isInteger(index)||index<0||index>100)throw new AccessError('Invalid image reference.');
 const record=(await records(req,month,platform)).find(item=>item.id===id);if(!record)throw new AccessError('Image not found.',404);const data=await load({record,kind:kind as RequestAsset['kind'],index});
 if(!data)return new Response(null,{status:404,headers:{'Cache-Control':'private, max-age=120'}});
 return new Response(Buffer.from(data.bytes,'base64'),{headers:{'Content-Type':data.type,'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'}});
 }catch(error){return new Response(null,{status:error instanceof AccessError?error.status:503,headers:{'Cache-Control':'private, no-store'}});}}
export async function POST(req:Request){try{
 if(req.headers.get('origin')!==new URL(req.url).origin)throw new AccessError('This request could not be verified.',403);const text=await req.text();if(text.length>1000)throw new AccessError('Request too large.',413);
 const body=JSON.parse(text),{month,platform}=scope(body.month,body.platform),cursor=Number(body.cursor||0);if(!Number.isInteger(cursor)||cursor<0||cursor>50000)throw new AccessError('Invalid image continuation.');
 const all=assets(await records(req,month,platform,body.refresh===true&&cursor===0)),batch=all.slice(cursor,cursor+6);const result=await Promise.all(batch.map(load));const next=cursor+batch.length;
 return json({next,more:next<all.length,total:all.length,available:result.filter(Boolean).length,detail:next<all.length?'Saving available profile photos, post previews and stickers…':'Available profile photos, previews and stickers are saved for this account. Images not supplied by a platform keep their original-source link.'});
 }catch(error){return json({error:error instanceof AccessError?error.message:'Source images could not be refreshed.'},error instanceof AccessError?error.status:503);}}
