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
test('only the lower seasonal sea ACE card remains, no duplicate top panel or per-storm labels',()=>{
 const modal=html.indexOf('<div class="modal" id="modalList"');
 const modalEnd=html.indexOf('<div class="modal" id="modalStorm"',modal);
 assert.ok(modal>=0 && modalEnd>modal);
 assert.equal(html.slice(modal,modalEnd).includes('wpacAcePanel'),false);
 assert.equal(html.includes('updateWpacRegionPanel'),false);
 assert.equal(html.includes('recordSeaBreakdown'),false);
 assert.equal(html.includes('海域贡献：'),false);
 assert.equal((html.match(/html \+= wpacRecordRegionsCard\(list,sk.start\)/g)||[]).length,1);
});
test('per-storm sea contributions count string/numeric year keys only once',()=>{
 const fixture=json('recordFixture()'),before=JSON.stringify(fixture);
 const regions=json('wpacRecordRegions(recordFixture())');
 assert.deepEqual(regions,{luzonEast:1,remote:2,scs:7,gulf:0,ecs:0,other:0,unlocated:0});
 assert.equal(JSON.stringify(json('recordFixture()')),before);
});
test('selected archived year takes only that year instead of the entire life',()=>{
 const year0=run('wpacRecordRegionsCard([recordFixture()],2000)'),year1=run('wpacRecordRegionsCard([recordFixture()],2001)');
 assert.ok(year0.includes('2000 年'));assert.ok(year0.includes('<b>3.00</b>'));
 assert.ok(year0.includes('<b>2.00</b>'));assert.equal(year0.includes('<b>7.00</b>'),false);
 assert.ok(year1.includes('2001 年'));assert.ok(year1.includes('<b>4.00</b>'));assert.equal(year1.includes('<b>7.00</b>'),false);
});
test('opening records does not add a top sea card, original total remains unchanged',()=>{
 const result=json(`(()=>{const storm=new Storm(128,16,50/MS2KT);Object.assign(storm,recordFixture());storms.push(storm);const before=basinAce('wpac');
  $('#modalList').hidden=true;openModal('modalList');return {open:!$('#modalList').hidden,
   review:$('#yrReview').innerHTML,total:basinAce('wpac'),before};})()`);
 assert.equal(result.open,true);assert.equal(result.total,6);assert.equal(result.total,result.before);
 assert.equal(result.review.includes('recordSeaAce'),false,'no archive yet, no fabricated regional card');
});

test('live storm keeps normal ACE but removes per-storm sea labels',()=>{
 const detail=run(`(()=>{env.basin='wpac';const s=new Storm(128,16,50/MS2KT);Object.assign(s,recordFixture());
 storms.push(s);selected=s;renderDetail();return $('#detail').innerHTML;})()`);
 assert.ok(detail.includes('ACE 贡献'));
 assert.equal(detail.includes('海域贡献：'),false);assert.equal(detail.includes('南海 ACE'),false);
 assert.equal(detail.includes('远洋（160°E–180°） ACE'),false);
});
test('history rows show normal storm ACE without the crossed-out sea text',()=>{
 const record=run(`(()=>{const s=storms[0];s.named=false;s.dead=true;archive(s);renderHistory(true);return $('#histList').innerHTML;})()`);
 assert.ok(record.includes('hitem'));assert.ok(record.includes('10.00'));
 assert.equal(record.includes('recordSeaBreakdown'),false);assert.equal(record.includes('南海 ACE'),false);
 assert.equal(record.includes('远洋（160°E–180°） ACE'),false);
});
test('real seasonal record renderer includes selected-year sea ACE',()=>{
 const review=run(`(()=>{_yrUserPicked=true;_yrSelK='N2000';_yrChart='off';
  renderYrReview(true);return $('#yrReview').innerHTML;})()`);
 assert.equal((review.match(/class="recordSeaAce"/g)||[]).length,1);assert.ok(review.includes('当前回顾的已归档记录'));
 assert.ok(review.includes('<b>3.00</b>'));assert.ok(review.includes('<b>2.00</b>'));
 assert.ok(review.indexOf('class="recordSeaAce"')>review.indexOf('死因：'));
});
test('header restores current simulation basin ACE / global ACE and follows basin changes',()=>{
 const result=json(`(()=>{storms.length=0;resetBasinAce();
  aceDoneByBasinYear[season.year]={wpac:11.77,natl:2.1,epac:49.36};
  const before=JSON.stringify(aceDoneByBasinYear),tags=[];
  for(const basin of ['wpac','natl','epac']){env.basin=basin;updateUI();tags.push($('#aceTag').textContent);}
  return {tags,global:totalAce(),unchanged:before===JSON.stringify(aceDoneByBasinYear)};})()`);
 assert.deepEqual(result.tags,['ACE 11.77 / 63.23','ACE 2.10 / 63.23','ACE 49.36 / 63.23']);
 assert.equal(result.global,63.23);assert.equal(result.unchanged,true);
});
console.log('wpac-records: '+pass+' passed');
