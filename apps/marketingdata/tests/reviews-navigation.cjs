const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('../node_modules/typescript');
const file=path.join(__dirname,'../lib/reviews-navigation.ts');
const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={};new Function('exports',js)(mod);

test('saved report links open Reviews with the original SevenRooms venue and month',()=>{
 const href=mod.reviewsHref('sevenrooms',{venue:'garden',month:'2026-11'});
 const url=new URL(href,'https://ysabelsociety.com');
 assert.equal(url.hash,'#Reviews');
 assert.deepEqual(mod.reviewLocation(url.search),{source:'sevenrooms',venue:'garden',month:'2026-11'});
 assert.equal(url.searchParams.has('sr_tab'),false);
});

test('old SevenRooms review links move without redirecting ordinary reservation or Google pages',()=>{
 for(const tab of ['Reviews & Comments','Guest Feedback']){
  const search='?'+new URLSearchParams({sr_tab:tab,sr_venue:'italian'});
  assert.equal(mod.legacySevenRoomsReviews(search,'#Seven%20Rooms'),true);
  assert.equal(mod.legacySevenRoomsReviews(search,''),true);
  assert.equal(mod.legacySevenRoomsReviews(search,'#Google%20Business'),false);
  assert.equal(mod.legacySevenRoomsReviews(search+'&reviews_source=google','#Reviews'),false);
  assert.deepEqual(mod.reviewLocation(search),{source:'sevenrooms',venue:'italian',month:'latest'});
 }
 assert.equal(mod.legacySevenRoomsReviews('?sr_tab=Reservations','#Seven%20Rooms'),false);
 assert.equal(mod.legacySevenRoomsReviews('?sr_tab=Overview','#Seven%20Rooms'),false);
 assert.equal(mod.legacySevenRoomsReviews('?sr_tab=Reviews%20%26%20Comments','#bad%'),false);
});

test('source filters accept only known venues and valid reporting months',()=>{
 assert.deepEqual(mod.reviewLocation(''),{source:'google',venue:'all',month:'latest'});
 assert.deepEqual(mod.reviewLocation('?reviews_source=sevenrooms&reviews_venue=rooftop&reviews_month=2026-13'),{source:'sevenrooms',venue:'all',month:'latest'});
 assert.equal(mod.reviewLocation('?reviews_source=google&sr_tab=Guest+Feedback').source,'google');
 const url=new URL(mod.reviewsHref('sevenrooms',{venue:'https://outside.test',month:'2026-99'}),'https://ysabelsociety.com');
 assert.equal(url.searchParams.get('reviews_venue'),'all');
 assert.equal(url.searchParams.has('reviews_month'),false);
 assert.equal(mod.reviewsHref('google'),'/marketingdata?reviews_source=google#Reviews');
 assert.equal(mod.reviewLocation('?reviews_source=social').source,'social');
 assert.equal(mod.reviewsHref('social'),'/marketingdata?reviews_source=social#Reviews');
});
