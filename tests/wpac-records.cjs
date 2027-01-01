// node tests/wpac-records.cjs; offline fixtures exercise the real record renderers.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {loadGame,defaultSource}=require('./helpers/game-vm.cjs');
const html=fs.readFileSync(defaultSource,'utf8'),run=loadGame()();
const json=s=>JSON.parse(JSON.stringify(run(s)));
let pass=0;
function test(name,f){f();pass++;console.log('PASS '+name);}
run(`
function recordFixture(){return {basin:'wpac',genYear:2000,ace:10,aceByYear:{2000:6,2001:4},
 aceByBasin:{wpac:10},aceByBasinYear:{2000:{wpac:6},2001:{wpac:4}},
 aceByWpacRegionYear:{2000:{scs:3,remote:2,luzonEast:1},2001:{scs:4}},
 acePoints:[{year:2000,lon:115,lat:15,ace:3,basin:'wpac'},{year:2001,lon:115,lat:15,ace:4,basin:'wpac'}]};}
storms.length=0;HIST.length=0;resetBasinAce();season.year=2000;
Object.assign(clock,{year:2000,month:7,day:1,hour:0});env.basin='wpac';
`);
test('sea ACE belongs inside the expanded records modal, not the lower map panel',()=>{
 const panel=html.indexOf('<section id="wpacAcePanel"');
 const modal=html.indexOf('<div class="modal" id="modalList"');
 const modalEnd=html.indexOf('<div class="modal" id="modalStorm"',modal);
 assert.ok(panel>modal && panel<modalEnd);
 const lower=html.slice(html.indexOf('<div class="dpanel" id="dLeft"'),html.indexOf('<div class="dpanel" id="dTR"'));
 assert.equal(lower.includes('wpacAcePanel'),false);
 for(const name of ['南海 ACE','远洋（160°E–180°） ACE','吕宋以东 ACE','泰国湾 ACE','东海 ACE'])assert.ok(html.slice(panel,modalEnd).includes(name),name);
 assert.equal(html.includes('<details id="wpacAcePanel"'),false);
});
test('per-storm sea contributions count string/numeric year keys only once',()=>{
 const fixture=json('recordFixture()'),before=JSON.stringify(fixture);
 const regions=json('wpacRecordRegions(recordFixture())');
 assert.deepEqual(regions,{luzonEast:1,remote:2,scs:7,gulf:0,ecs:0,other:0,unlocated:0});
 assert.equal(JSON.stringify(json('recordFixture()')),before);
 const text=run('wpacRecordRegionText(recordFixture())');
 assert.ok(text.includes('南海 ACE 7.00'));assert.ok(text.includes('远洋（160°E–180°） ACE 2.00'));
 assert.equal(text.includes('西北太平洋'),false);
});
test('selected archived year takes only that year instead of the entire life',()=>{
 const year0=run('wpacRecordRegionsCard([recordFixture()],2000)'),year1=run('wpacRecordRegionsCard([recordFixture()],2001)');
 assert.ok(year0.includes('2000 年'));assert.ok(year0.includes('<b>3.00</b>'));
 assert.ok(year0.includes('<b>2.00</b>'));assert.equal(year0.includes('<b>7.00</b>'),false);
 assert.ok(year1.includes('2001 年'));assert.ok(year1.includes('<b>4.00</b>'));assert.equal(year1.includes('<b>7.00</b>'),false);
});
test('opening list immediately shows current-year sea ACE, original total remains unchanged',()=>{
 const result=json(`(()=>{const storm=new Storm(128,16,50/MS2KT);Object.assign(storm,recordFixture());storms.push(storm);const before=basinAce('wpac');
  $('#modalList').hidden=true;openModal('modalList');return {open:!$('#modalList').hidden,
   sea:$('#wpacAce_scs').textContent,remote:$('#wpacAce_remote').textContent,
   luzon:$('#wpacAce_luzonEast').textContent,year:$('#wpacRegionYear').textContent,
   total:basinAce('wpac'),before};})()`);
 assert.equal(result.open,true);assert.equal(result.sea,'3.00');assert.equal(result.remote,'2.00');assert.equal(result.luzon,'1.00');assert.equal(result.total,6);assert.equal(result.total,result.before);
});
test('record window displays sea values even if map is set to a different basin',()=>{
 run("env.basin='natl';updateWpacRegionPanel()");
 assert.equal(run("$('#wpacAcePanel').hidden"),false);
 assert.equal(run("$('#wpacAce_scs').textContent"),'3.00');
});
test('record card refreshes while open and clears after reset without changing physics',()=>{
 const result=json(`(()=>{const seed=_seed;storms[0].aceByWpacRegionYear[2000].scs+=1;
  storms[0].aceByBasinYear[2000].wpac+=1;updateWpacRegionPanel();const changed=$('#wpacAce_scs').textContent;
  storms.length=0;resetBasinAce();updateWpacRegionPanel();return {changed,clear:$('#wpacAce_scs').textContent,remote:$('#wpacAce_remote').textContent,seed:_seed===seed};})()`);
 assert.equal(result.changed,'4.00');assert.equal(result.clear,'0.00');assert.equal(result.remote,'0.00');assert.equal(result.seed,true);
});
test('live storm detailed record exposes south China sea and remote contributions',()=>{
 const detail=run(`(()=>{env.basin='wpac';const s=new Storm(128,16,50/MS2KT);Object.assign(s,recordFixture());
 storms.push(s);selected=s;renderDetail();return $('#detail').innerHTML;})()`);
 assert.ok(detail.includes('海域贡献：'));assert.ok(detail.includes('南海 ACE 7.00'));
 assert.ok(detail.includes('远洋（160°E–180°） ACE 2.00'));
 assert.equal(detail.includes('分段：西北太平洋'),false);
});
test('archived storm list exposes sea contribution without another popup',()=>{
 const record=run(`(()=>{const s=storms[0];s.named=false;s.dead=true;archive(s);renderHistory(true);return $('#histList').innerHTML;})()`);
 assert.ok(record.includes('recordSeaBreakdown'));assert.ok(record.includes('南海 ACE 7.00'));
 assert.ok(record.includes('远洋（160°E–180°） ACE 2.00'));
});
test('real seasonal record renderer includes selected-year sea ACE',()=>{
 const review=run(`(()=>{_yrUserPicked=true;_yrSelK='N2000';_yrChart='off';
  renderYrReview(true);return $('#yrReview').innerHTML;})()`);
 assert.ok(review.includes('recordSeaAce'));assert.ok(review.includes('当前回顾的已归档记录'));
 assert.ok(review.includes('<b>3.00</b>'));assert.ok(review.includes('<b>2.00</b>'));
});
test('record window header shows combined ACE, sea rows remain separate',()=>{
 const result=json(`(()=>{const before=totalAce();updateUI();return {tag:$('#aceTag').textContent,
  sea:$('#wpacAce_scs').textContent,remote:$('#wpacAce_remote').textContent,total:totalAce(),before};})()`);
 assert.equal(result.tag,'ACE 合计 '+result.before.toFixed(2));assert.equal(result.total,result.before);
 assert.equal(result.sea,'3.00');assert.equal(result.remote,'2.00');
});
console.log('wpac-records: '+pass+' passed');
