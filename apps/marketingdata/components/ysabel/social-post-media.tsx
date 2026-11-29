'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ExternalLink,Film,Image as ImageIcon,Play,RotateCw,X} from 'lucide-react';
import {canonicalSocialUrl,platformName,type SocialItem} from '@/lib/social-sentiment';
import {socialAssetPath,socialEmbed,socialMediaSource} from '@/lib/social-media';
import styles from './social-sentiment.module.css';

export function SocialPortrait({item}:{item:SocialItem}){
 const [failed,setFailed]=useState(false),canFetch=!!item.author.avatar||item.platform==='instagram'&&!!item.author.username;
 useEffect(()=>setFailed(false),[item.id,item.author.avatar,item.author.username]);
 const name=item.author.name||item.author.username||'Commenter',photo=<span className={styles.portrait}>{canFetch&&!failed?<img src={socialAssetPath(item,'avatar')} alt={item.author.avatarIsPlaceholder?'Default profile picture supplied by '+platformName(item.platform):name+' profile picture'} loading="lazy" onError={()=>setFailed(true)}/>:<span aria-label={name+' · profile picture not supplied'}>{name==='Commenter'?'?':name.slice(0,1).toUpperCase()}</span>}</span>;
 const href=canonicalSocialUrl(item.author.profileUrl,item.platform);
 return href?<a className={styles.portraitLink} href={href} target="_blank" rel="noopener noreferrer" aria-label={'Open '+name+' profile'}>{photo}</a>:photo;
}
export function SocialAttachments({item}:{item:SocialItem}){
 if(!item.attachments?.length)return null;
 return <div className={styles.commentAttachments} aria-label="Original comment attachments">{item.attachments.map((asset,index)=>asset.kind==='image'?<img key={asset.url} src={socialAssetPath(item,'attachment',index)} alt={asset.alt||'Original comment image or sticker'} loading="lazy"/>:<video key={asset.url} src={asset.url} aria-label="Original comment video" controls playsInline preload="none"/>)}</div>;
}
export function SocialPostMedia({item,expanded=false}:{item:SocialItem;expanded?:boolean}){
 const source=socialMediaSource(item),embed=socialEmbed(source.url,source.platform,source.format),assets=source.media||[];
 const [index,setIndex]=useState(0),[active,setActive]=useState(false),[directFailed,setDirectFailed]=useState(false),[imageFailed,setImageFailed]=useState(false),[playerError,setPlayerError]=useState('');
 const frame=useRef<HTMLIFrameElement>(null),instance=useId();
 const asset=assets[index],video=asset?.kind==='video',isVideo=video||embed?.video||/reel|video/i.test(source.format),hasImage=!!source.image||!!asset?.poster||asset?.kind==='image',canPlay=video||isVideo&&embed?.kind!=='instagram';
 const poster=asset?.kind==='image'?socialAssetPath(source,'media',index):socialAssetPath(source,'poster');
 useEffect(()=>{setActive(false);setIndex(0);setImageFailed(false);setDirectFailed(false);setPlayerError('');},[source.id]);
 useEffect(()=>{const pause=(event:Event)=>{if((event as CustomEvent).detail!==instance)setActive(false);};window.addEventListener('ysabel-social-player',pause);return()=>window.removeEventListener('ysabel-social-player',pause);},[instance]);
 useEffect(()=>{if(!active||embed?.kind!=='tiktok')return;const message=(event:MessageEvent)=>{if(event.origin!=='https://www.tiktok.com'||event.source!==frame.current?.contentWindow||!event.data?.['x-tiktok-player'])return;if(event.data.type==='onPlayerError')setPlayerError('TikTok could not play this post here. The original source remains available.');};window.addEventListener('message',message);return()=>window.removeEventListener('message',message);},[active,embed?.kind]);
 const activate=()=>{window.dispatchEvent(new CustomEvent('ysabel-social-player',{detail:instance}));setPlayerError('');setActive(true);};
 const change=(value:number)=>{setIndex((value+assets.length)%assets.length);setActive(false);setImageFailed(false);setDirectFailed(false);setPlayerError('');};
 return <div className={styles.postMedia} data-expanded={expanded} data-playing={active}>
  <div className={styles.mediaStage} data-kind={active&&embed?.kind==='instagram'?'instagram':active&&isVideo?'video':active?'document':'preview'}>
   {active&&video&&!directFailed?<video src={asset.url} poster={hasImage?poster:undefined} aria-label={platformName(source.platform)+' video by '+(source.author.name||source.author.username||'Ysabel')} controls playsInline autoPlay preload="metadata" onError={()=>{setDirectFailed(true);if(!embed)setPlayerError('This video is no longer supplied by the source.');}}/>:active&&embed?<iframe ref={frame} src={embed.url} title={platformName(source.platform)+' '+(isVideo?'reel player':'post')+' · '+(source.author.name||source.author.username||'original source')} allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" onError={()=>setPlayerError('The platform could not load this embedded post.')}/>:<>
    {hasImage&&!imageFailed?<img className={styles.postPoster} src={poster} alt={'Original '+platformName(source.platform)+' post preview'} loading="lazy" onError={()=>setImageFailed(true)}/>:<div className={styles.mediaFallback}>{isVideo?<Film size={34}/>:<ImageIcon size={34}/>}<span>{platformName(source.platform)}</span></div>}
    {(embed||video)&&<button type="button" className={styles.playOverlay} onClick={activate} aria-label={(canPlay?'Play':'View')+' '+platformName(source.platform)+' '+(isVideo?'reel':'post')+' here'}><span>{canPlay?<Play size={22} fill="currentColor"/>:<ImageIcon size={22}/>}</span><b>{canPlay?'Play here':'View post here'}</b></button>}
   </>}
   {!active&&<span className={styles.mediaType}>{source.format}</span>}
   {active&&<button type="button" className={styles.closePlayer} onClick={()=>setActive(false)} aria-label="Close embedded player"><X size={17}/></button>}
   {!active&&assets.length>1&&<div className={styles.galleryControls}><button type="button" aria-label="Previous post image" onClick={()=>change(index-1)}><ChevronLeft size={17}/></button><span>{index+1} / {assets.length}</span><button type="button" aria-label="Next post image" onClick={()=>change(index+1)}><ChevronRight size={17}/></button></div>}
  </div>
  {playerError&&<div className={styles.playerError} role="status"><span>{playerError}</span><button type="button" onClick={()=>{setActive(false);setDirectFailed(false);setPlayerError('');}}><RotateCw size={14}/>Retry</button></div>}
  {active&&<div className={styles.playerFootnote}><span>{platformName(source.platform)} · original media</span><a href={source.url} target="_blank" rel="noopener noreferrer">Open source<ExternalLink size={13}/></a></div>}
  {active&&embed?.kind==='instagram'&&(!video||directFailed)&&<p className={styles.hint}>Instagram supplies this public preview. If playback opens Instagram, use its original-source link.</p>}
 </div>;
}
