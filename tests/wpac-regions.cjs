// node tests/wpac-regions.cjs [path/to/index.html]
// Synthetic accounting/geometry fixtures, not observed typhoons. Offline; execute shipped JS.
'use strict';
const A = require('node:assert/strict');
const helper = require('./helpers/game-vm.cjs');
const open = helper.loadGame(process.argv[2] || helper.defaultSource);
const run = open();
const js = code => JSON.parse(JSON.stringify(run(code, 10000)));
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + '\n' + e.stack); }
}
function near(actual, expected, label, eps = 1e-9) {
  A.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected}, got ${actual}`);
}

// Captured on the unmodified game, seed 7833, twelve Storm.step(1) calls.
// Do NOT replace with a newly generated expected snapshot when adding region accounting.
test('original physical trajectory, simulation RNG and discrete WPAC ACE are unchanged', () => {
  const baseline = open();
  const r = JSON.parse(JSON.stringify(baseline(`(()=>{
    _seed=7833; Object.assign(clock,{year:2000,month:7,day:1,hour:0}); env.month=7;
    const s=new Storm(145,16,50/MS2KT);
    for(let i=0;i<12;i++){clock.hour=i;s.step(1);}
    return {seed:_seed,lon:s.lon,lat:s.lat,v:s.v,p:s.p,spin:s.spin,ace:s.ace,
      nature:s.nature,basin:s.basin,dead:s.dead,points:s.acePoints,
      byYear:s.aceByYear,byBasin:s.aceByBasin,byBasinYear:s.aceByBasinYear,byMonth:s.aceByMonth};
  })()`,10000)));
  A.equal(r.seed,1785010140); A.equal(r.spin,12); A.equal(r.dead,false);
  A.equal(r.nature,'TROP'); A.equal(r.basin,'wpac'); A.equal(r.ace,.59);
  for(const [k,v] of Object.entries({lon:142.58727032035,lat:15.998687905535526,
    v:27.704953442706014,p:983.430918996267})) near(r[k],v,k);
  A.equal(r.points.length,2); A.deepEqual(r.points.map(p=>p.hour),[0,6]);
  near(r.points[0].ace,.2916,'first full report'); near(r.points[1].ace,.3025,'six-hour maximum');
  near(r.points[0].lon,144.79871831634648,'first booked longitude');
  near(r.points[0].lat,15.985290567148999,'first booked latitude');
  near(r.points[1].lon,143.59143428378923,'second booked longitude');
  near(r.points[1].lat,15.912531387203659,'second booked latitude');
  near(r.byYear[2000],.5941,'original annual ledger');
  near(r.byBasin.wpac,.5941,'original basin ledger');
  near(r.byBasinYear[2000].wpac,.5941,'original year/basin ledger');
  near(r.byMonth['2000-07'],.5941,'original monthly ledger');
});

test('original 180E/180W basin boundary is not changed by the civil date line', () => {
  A.deepEqual(js(`[179.999,180,-180,-179.999,540,-540,100,99.999].map(l=>basinOf(l,15))`),
    ['wpac','cpac','cpac','cpac','cpac','cpac','wpac','nind']);
});

const api = js(`({at:typeof wpacRegionAt,record:typeof wpacRegionsForRecord,
  totals:typeof wpacRegionTotals,path:typeof INTL_DATE_LINE_PATH,
  segments:typeof intlDateLineSegments,draw:typeof drawIntlDateLine,
  done:typeof aceDoneByWpacRegionYear})`);
test('shipped region accounting and international date-line APIs exist', () => {
  for(const k of ['at','record','totals','segments','draw']) A.equal(api[k],'function',k);
  A.notEqual(api.path,'undefined'); A.equal(api.done,'object');
});

if (api.at === 'function' && api.record === 'function' && api.totals === 'function') {
  run(`
  // Internal keys are discovered from geographically unambiguous interior anchors.
  // Boundaries below are deliberately limited to the existing basin/160E contract.
  const qaAnchors={east:[128,16],remote:[170,15],scs:[114,15],gulf:[102,10],ecs:[125,28],other:[145,42]};
  const qaKeys=Object.fromEntries(Object.entries(qaAnchors).map(([k,p])=>[k,wpacRegionAt(...p)]));
  function qaClear(){
    storms.length=0; HIST.length=0; resetBasinAce();
    Object.assign(clock,{year:2000,month:7,day:1,hour:0});season.year=2000;season.aceDone=0;
  }
  function qaRecord(byYear,byBasinYear,points,regions){
    const r={basin:'wpac',genYear:2000,ace:0,aceByYear:byYear,aceByBasinYear:byBasinYear,
      acePoints:points||[],dead:false};
    r.ace=Object.values(byYear).reduce((a,b)=>a+b,0);
    if(regions!==undefined)r.aceByWpacRegionYear=regions;
    return r;
  }
  function qaPoint(y,l,a,inc,b='wpac',r){
    const p={year:y,month:y===2000?12:1,day:1,hour:0,lon:l,lat:a,ace:inc,basin:b};
    if(r!==undefined)p.wpacRegion=r;return p;
  }
  `);
  const keys = js('qaKeys');
  function mapOf(raw) {
    // Accept the actual public result shape, but never manufacture missing ACE.
    if(Array.isArray(raw)) return Object.fromEntries(raw.map(r=>
      [r.key ?? r.id ?? r.region, r.ace ?? r.value ?? r.total]));
    if(raw && typeof raw==='object') {
      for(const k of ['regions','byRegion','values','totals']) if(raw[k] && typeof raw[k]==='object')return mapOf(raw[k]);
      return Object.fromEntries(Object.entries(raw).filter(([k,v])=>!['total','all','wpac','year'].includes(k) && typeof v==='number'));
    }
    A.fail('region API must return an ACE map or rows, got '+JSON.stringify(raw));
  }
  const record = (expr,y) => mapOf(js(`wpacRegionsForRecord(${expr},${y})`));
  const totals = y => mapOf(js(`wpacRegionTotals(${y})`));
  const sum = m => Object.values(m).reduce((a,b)=>a+b,0);
  const amount = (m,k) => m[k] ?? 0;
  const clear = () => run('qaClear()');

  test('five interior sea regions and remaining WPAC are distinct; classifier is periodic and pure', () => {
    A.equal(new Set(Object.values(keys)).size,6);
    for(const k of Object.values(keys)) A.ok(typeof k==='string' && k.length>0);
    const r=js(`(()=>{const seed=_seed,bs=JSON.stringify(storms),a=[];
      for(const p of Object.values(qaAnchors))for(const d of [-720,-360,0,360,720])a.push([wpacRegionAt(p[0]+d,p[1]),wpacRegionAt(...p)]);
      return {a,seed:_seed===seed,storms:JSON.stringify(storms)===bs};})()`);
    A.ok(r.seed && r.storms); for(const p of r.a) A.equal(p[0],p[1]);
  });
  test('actual sea-polygon edges, overlap priority and Luzon box boundaries', () => {
    const fixtures=[[[100.5,13.8],'gulf'],[[100.5,13.801],'other'],
      [[104.7,8.6],'gulf'],[[116,23],'scs'],[[116,23.001],'other'],
      [[125,34.5],'ecs'],[[125,34.501],'luzonEast'],[[125,35],'other'],
      [[121,5],'luzonEast'],[[121,4.999],'other'],[[159.999,34.999],'luzonEast'],
      [[159.999,35],'other'],[[160,35],'remote']];
    for(const [p,k] of fixtures)A.equal(run(`wpacRegionAt(${p})`),k,'boundary '+p);
    A.deepEqual(js(`[ [NaN,15],[Infinity,15],[128,NaN],[null,15],['128',15],[128,undefined] ].map(p=>wpacRegionAt(...p))`),
      Array(6).fill('unlocated'));
  });
  test('160E threshold and 180 meridian obey the original basin boundary', () => {
    A.equal(run('wpacRegionAt(160,15)'),keys.remote);
    A.equal(run('wpacRegionAt(179.999,15)'),keys.remote);
    A.notEqual(run('wpacRegionAt(159.999,15)'),keys.remote);
    for(const p of [[180,15],[-180,15],[-179.999,15],[99.999,15],[170,-1],[-60,20],[60,15]]) {
      const r=run(`wpacRegionAt(${p})`); A.ok(r===null || r===undefined || r==='','non-WPAC '+p+' returned '+r);
    }
  });
  test('empty annual totals contain all six geographical regions and one legacy bucket', () => {
    clear();const m=totals(2000);
    for(const k of Object.values(keys)) A.ok(Object.hasOwn(m,k),'missing '+k);
    const legacy=Object.keys(m).filter(k=>!Object.values(keys).includes(k));
    A.equal(legacy.length,1,'exactly one unlocated/legacy bucket'); near(sum(m),0,'empty sum');
  });
  test('display cent allocation preserves raw ACE and the unchanged WPAC total', () => {
    clear();run(`const qaFraction=qaRecord({2000:.0343},{2000:{wpac:.0343}},[],{
      2000:Object.fromEntries(WPAC_REGIONS.map(r=>[r.key,.0049]))});storms.push(qaFraction);`);
    const d=js('wpacRegionTotals()');A.equal(d.year,2000);A.equal(d.total,run(`basinAce('wpac')`));
    near(d.total,.03,'old rounded WPAC');near(sum(d.raw),.0343,'raw stays unrounded');
    A.deepEqual(d.regions,{luzonEast:.01,remote:.01,scs:.01,gulf:0,ecs:0,other:0,unlocated:0});
    A.equal(Object.values(d.regions).reduce((a,b)=>a+Math.round(b*100),0),Math.round(d.total*100));
    A.deepEqual(js('wpacRegionTotals()'),d,'repeated totals cannot mutate or grow');
    near(run('yearAce(2000)'),.03,'old total annual');near(run('totalAce()'),.03,'old all-basin');
  });
  test('a crossing storm splits ACE by booked point, never by its latest location', () => {
    clear();run(`const qaCross=qaRecord({2000:6},{2000:{wpac:6}},[
      qaPoint(2000,128,16,1),qaPoint(2000,170,15,2),qaPoint(2000,114,15,3)]);
      qaCross.lon=102;qaCross.lat=10;storms.push(qaCross);`);
    const m=totals(2000); near(amount(m,keys.east),1,'east');near(amount(m,keys.remote),2,'remote');
    near(amount(m,keys.scs),3,'south China sea');near(amount(m,keys.gulf),0,'current location not used');
    near(sum(m),6,'exactly one region per ACE');near(run(`basinAce('wpac')`),6,'old WPAC');
    A.deepEqual(totals(2000),m,'read API must not double-book');
  });
  test('natural-year split excludes both next-year ACE and non-WPAC basin ACE', () => {
    clear();run(`const qaYears=qaRecord({2000:11,2001:7},{2000:{wpac:3,cpac:8},2001:{wpac:7}},[
      qaPoint(2000,128,16,1),qaPoint(2000,170,15,2),qaPoint(2000,-179,15,8,'cpac'),
      qaPoint(2001,114,15,3),qaPoint(2001,102,10,4)]); storms.push(qaYears);`);
    const old=record('qaYears',2000),next=record('qaYears',2001);
    near(sum(old),3,'2000 WPAC');near(sum(next),7,'2001 WPAC');
    near(amount(next,keys.scs),3,'next scs');near(amount(next,keys.gulf),4,'next gulf');
    near(sum(totals(2000)),3,'2000 total');near(sum(totals(2001)),7,'2001 total');
    near(run('yearAce(2000)'),11,'old all-basin year');near(run(`basinAce('cpac')`),8,'old cpac');
    near(run('totalAce()'),11,'old all-basin total');run('season.year=2001');near(run(`basinAce('wpac')`),7,'old next-year WPAC');
  });
  test('stored region/year ledger takes precedence over historical points without adding them twice', () => {
    clear();run(`const qaStored=qaRecord({2000:5,2001:7},{2000:{wpac:5},2001:{wpac:7}},[
      qaPoint(2000,114,15,5),qaPoint(2001,102,10,7)],{
      2000:{[qaKeys.east]:5},2001:{[qaKeys.remote]:7}});storms.push(qaStored);`);
    const m=record('qaStored',2000);near(amount(m,keys.east),5,'stored east');
    near(amount(m,keys.scs),0,'fallback not additionally counted');near(sum(m),5,'stored sum');
    near(amount(record('qaStored',2001),keys.remote),7,'stored next year');
    const before=run('JSON.stringify(qaStored)');totals(2000);totals(2001);A.equal(run('JSON.stringify(qaStored)'),before,'reads mutate record');
  });
  test('a point with an already booked sea-region preserves that region after geometry changes', () => {
    clear();run(`const qaTagged=qaRecord({2000:2},{2000:{wpac:2}},[qaPoint(2000,114,15,2,'wpac',qaKeys.east)]);`);
    const m=record('qaTagged',2000);near(amount(m,keys.east),2,'tag');near(amount(m,keys.scs),0,'not reclassified');near(sum(m),2,'tagged sum');
  });
  test('old missing-location ACE remains visible only in the legacy bucket', () => {
    clear();run(`const qaOld=qaRecord({2000:9,2001:2},{2000:{wpac:9},2001:{wpac:2}},[]);
      qaOld.lon=128;qaOld.lat=16;storms.push(qaOld);`);
    const m=totals(2000),legacy=Object.keys(m).filter(k=>!Object.values(keys).includes(k));
    A.equal(legacy.length,1);near(amount(m,legacy[0]),9,'unlocated');
    for(const k of Object.values(keys))near(amount(m,k),0,'no fabricated location '+k);
    near(sum(totals(2001)),2,'legacy natural-year split');near(run(`basinAce('wpac')`),9,'legacy original WPAC');
  });
  test('partially located old points conserve the original WPAC annual ledger', () => {
    clear();run(`const qaPartial=qaRecord({2000:10},{2000:{wpac:10}},[
      qaPoint(2000,128,16,2),{year:2000,ace:3,basin:'wpac'}]);storms.push(qaPartial);`);
    const m=totals(2000),legacy=Object.keys(m).filter(k=>!Object.values(keys).includes(k));
    near(amount(m,keys.east),2,'located');near(sum(m),10,'unlocated/remainder not lost');
    near(amount(m,legacy[0]),8,'missing position plus unrecorded remainder');
  });
  test('older records without any year ledger fall back to generation year, not current position', () => {
    clear();run(`const qaAncient={basin:'wpac',genYear:1999,ace:4,lon:114,lat:15,dead:false};storms.push(qaAncient);`);
    near(sum(totals(1999)),4,'generation year');near(sum(totals(2000)),0,'not current year');
    const m=totals(1999);for(const k of Object.values(keys))near(amount(m,k),0,'no guessed region');
    near(run('yearAce(1999)'),4,'existing legacy year rule');
  });
  test('point basin tags exclude non-WPAC ACE even when longitude lies inside WPAC', () => {
    clear();run(`const qaBasinTag=qaRecord({2000:7},{2000:{wpac:2,cpac:5}},[
      qaPoint(2000,128,16,2),qaPoint(2000,114,15,5,'cpac')]);storms.push(qaBasinTag);`);
    near(sum(totals(2000)),2,'do not overwrite recorded basin');
    near(run(`basinAce('cpac')`),5,'unchanged CPAC');near(run('totalAce()'),7,'unchanged total');
  });
  test('archiving moves year/sea ledgers to done once; HIST is not also counted', () => {
    clear();run(`const qaArchive=new Storm(128,16,50/MS2KT);
      Object.assign(qaArchive,{genYear:2000,named:false,ace:12,aceByYear:{2000:5,2001:7},
        aceByBasin:{wpac:12},aceByBasinYear:{2000:{wpac:5},2001:{wpac:7}},
        acePoints:[qaPoint(2000,128,16,5),qaPoint(2001,170,15,7)],
        aceByWpacRegionYear:{2000:{[qaKeys.east]:5},2001:{[qaKeys.remote]:7}}});storms.push(qaArchive);`);
    const before0=totals(2000),before1=totals(2001);
    run('qaArchive.dead=true;archive(qaArchive)');
    A.deepEqual(totals(2000),before0);A.deepEqual(totals(2001),before1);
    near(run('aceDoneByWpacRegionYear[2000][qaKeys.east]'),5,'done east');
    near(run('aceDoneByWpacRegionYear[2001][qaKeys.remote]'),7,'done remote');
    A.deepEqual(js('HIST[0].aceByWpacRegionYear'),js('qaArchive.aceByWpacRegionYear'));
    near(sum(record('HIST[0]',2000)),5,'archive retains region ledger');
    run('archive(qaArchive);storms.length=0');
    A.deepEqual(totals(2000),before0);A.deepEqual(totals(2001),before1);
    near(run('aceDoneByYear[2000]'),5,'existing done year once');
    near(run('aceDoneByBasinYear[2001].wpac'),7,'existing done basin/year once');
    A.ok(run('HIST.length>=1'),'archive really executed');
  });
  test('old point-only archive gains the same done split and is not counted twice', () => {
    clear();run(`const qaPointArchive=new Storm(128,16,50/MS2KT);
      Object.assign(qaPointArchive,{genYear:2000,named:false,ace:6,aceByYear:{2000:6},
        aceByBasin:{wpac:6},aceByBasinYear:{2000:{wpac:6}},
        acePoints:[qaPoint(2000,128,16,1),qaPoint(2000,170,15,2),qaPoint(2000,114,15,3)]});
      delete qaPointArchive.aceByWpacRegionYear;storms.push(qaPointArchive);`);
    const before=totals(2000);run('qaPointArchive.dead=true;archive(qaPointArchive);storms.length=0');
    A.deepEqual(totals(2000),before);near(sum(totals(2000)),6,'old archive conserved');
    const first=totals(2000);run('archive(qaPointArchive)');A.deepEqual(totals(2000),first);
  });
  test('legacy done reconstruction, real HIST thinning and HIST removal do not lose ACE', () => {
    clear();run(`aceDoneByBasinYear[2000]={wpac:10};aceDoneByYear[2000]=10;
      HIST.push(qaRecord({2000:6},{2000:{wpac:6}},[qaPoint(2000,128,16,6)]));
      HIST[0].trackPath=Array.from({length:900},(_,i)=>[128+i/900,16]);
      HIST[0].trackT=Array.from({length:900},(_,i)=>i);`);
    const before=totals(2000);near(amount(before,keys.east),6,'located old done');
    near(before.unlocated,4,'missing HIST remainder');
    run('histTrimOldest()');A.ok(run('HIST[0].trackPath.length')<900,'real thinning occurred');
    A.deepEqual(totals(2000),before);run('HIST.length=0');A.deepEqual(totals(2000),before);
    near(run(`basinAce('wpac')`),10,'old done total unchanged');
  });
  test('reset clears new and existing done ledgers without leaking retained HIST', () => {
    run('storms.length=0;resetBasinAce()');
    A.deepEqual(js('aceDoneByWpacRegionYear'),{});A.deepEqual(js('aceDoneByYear'),{});
    A.deepEqual(js('aceDoneByBasinYear'),{});A.deepEqual(js('aceDoneByBasin'),{});
    near(sum(totals(2000)),0,'reset old year');near(sum(totals(2001)),0,'reset next year');
  });
  test('real Storm.step writes exactly one region and preserves six-hour report cadence', () => {
    const actual=open();const r=JSON.parse(JSON.stringify(actual(`(()=>{
      _seed=7833;Object.assign(clock,{year:2000,month:7,day:1,hour:0});env.month=7;
      const s=new Storm(145,16,50/MS2KT);for(let i=0;i<12;i++){clock.hour=i;s.step(1);}
      return {points:s.acePoints,regions:wpacRegionsForRecord(s,2000),ledger:s.aceByWpacRegionYear,
        expected:s.acePoints.map(p=>wpacRegionAt(p.lon,p.lat)),wpac:s.aceByBasinYear[2000].wpac};})()`,10000)));
    A.equal(r.points.length,2);A.deepEqual(r.points.map(p=>p.hour),[0,6]);
    for(let i=0;i<r.points.length;i++){
      A.equal(r.points[i].basin,'wpac');A.equal(r.points[i].wpacRegion,r.expected[i]);
    }
    const m=mapOf(r.regions);near(sum(m),r.wpac,'real ledger conserves WPAC');
    const byPoint={};for(const p of r.points)byPoint[p.wpacRegion]=(byPoint[p.wpacRegion]||0)+p.ace;
    for(const [k,v] of Object.entries(byPoint))near(amount(m,k),v,'each booked point '+k);
    const stored=mapOf(r.ledger[2000]);near(sum(stored),r.wpac,'stored ledger sum');
    for(const k of new Set([...Object.keys(stored),...Object.keys(m)]))
      near(amount(stored,k),amount(m,k),'stored/point ledger '+k);
  });
  test('real twelve-hour cross-year step keeps original year and monthly ledgers intact', () => {
    const actual=open();const r=JSON.parse(JSON.stringify(actual(`(()=>{
      _seed=7833;Object.assign(clock,{year:2000,month:12,day:31,hour:18});season.year=2000;env.month=12;
      const s=new Storm(145,16,50/MS2KT);storms.push(s);
      for(let i=0;i<12;i++){s.step(1);advanceClock(1);}
      return {clock,dead:s.dead,points:s.acePoints,regions:s.aceByWpacRegionYear,
        year:s.aceByYear,month:s.aceByMonth,basin:s.aceByBasinYear,
        old:wpacRegionTotals(2000),next:wpacRegionTotals(2001),total:totalAce()};})()`,10000)));
    A.equal(r.clock.year,2001);A.equal(r.clock.hour,6);A.equal(r.dead,false);
    A.deepEqual(r.points.map(p=>[p.year,p.month,p.hour]),[[2000,12,18],[2001,1,0]]);
    near(r.year[2000],.2916,'original December report');near(r.year[2001],.3025,'original January report');
    near(r.month['2000-12'],.2916,'December ledger');near(r.month['2001-01'],.3025,'January ledger');
    for(const y of [2000,2001])near(sum(r.regions[y]),r.basin[y].wpac,'year-region conservation '+y);
    near(r.old.total,.29,'old year display');near(r.next.total,.30,'new year display');near(r.total,.30,'original new-year total');
  });
  test('old unlocated active storm upgrades its raw ledger before the next real booking', () => {
    const actual=open();const r=JSON.parse(JSON.stringify(actual(`(()=>{
      _seed=7833;Object.assign(clock,{year:2000,month:7,day:1,hour:0});env.month=7;
      const s=new Storm(145,16,50/MS2KT);Object.assign(s,{ace:6,aceByYear:{2000:6},
        aceByBasin:{wpac:6},aceByBasinYear:{2000:{wpac:6}}});
      delete s.aceByWpacRegionYear;storms.push(s);s.step(1);
      return {record:wpacRegionsForRecord(s,2000),target:s.aceByBasinYear[2000].wpac,
        ledger:s.aceByWpacRegionYear[2000],points:s.acePoints,totals:wpacRegionTotals()};})()`,10000)));
    near(r.target,6.2916,'original ACE not altered');near(r.points[0].ace,.2916,'new report');
    near(r.record.unlocated,6,'old raw unlocated preserved');near(sum(r.record),r.target,'upgraded raw ledger conserves ACE');
    near(r.ledger.unlocated,6,'stored unlocated');
  });
} else console.error('Region behavior cases cannot run: implementation APIs are missing.');

if (api.path !== 'undefined' && api.segments === 'function' && api.draw === 'function') {
  const path=js('INTL_DATE_LINE_PATH');
  const points=path.map(p=>Array.isArray(p)?p:[p.lon ?? p.lng,p.lat]);
  test('date line is a continuous 0..360 polyline with Aleutian and Kiribati detours', () => {
    A.ok(points.length>=12,'date line cannot be a straight meridian');
    for(const [l,a] of points){A.ok(Number.isFinite(l)&&l>=0&&l<=360);A.ok(Number.isFinite(a)&&Math.abs(a)<=90);}
    A.ok(points.some(p=>p[0]>180),'needs longitude beyond +180');
    A.ok(points.some(p=>p[0]<180),'needs westward bend');
    A.ok(points.some(p=>p[1]>=45 && Math.abs(p[0]-180)>=5),'Aleutian detour');
    A.ok(points.some(p=>p[1]>=-20&&p[1]<=10&&p[0]>=200),'Kiribati detour');
    for(let i=1;i<points.length;i++) A.ok(Math.abs(points[i][0]-points[i-1][0])<90,'no artificial +/-180 jump');
  });
  test('date-line segments are clipped and never join across the screen seam', () => {
    const cases=[{clon:0,clat:0,spanLon:360},{clon:180,clat:0,spanLon:80},
      {clon:-180,clat:55,spanLon:60},{clon:180,clat:55,spanLon:60},
      {clon:205,clat:0,spanLon:60},{clon:132,clat:25,spanLon:52},
      {clon:175,clat:50,spanLon:12},{clon:-175,clat:0,spanLon:12}];
    function normalize(raw){
      A.ok(Array.isArray(raw),'segments must be an array');
      return raw.map(s=>Array.isArray(s)?(s.length===4?s:s.flat()):
        [s.x1 ?? s.a?.[0] ?? s.a?.x,s.y1 ?? s.a?.[1] ?? s.a?.y,
         s.x2 ?? s.b?.[0] ?? s.b?.x,s.y2 ?? s.b?.[1] ?? s.b?.y]);
    }
    const results=[];
    for(const v of cases){
      const segs=normalize(js(`(()=>{W=1000;H=500;Object.assign(view,${JSON.stringify(v)});
        return intlDateLineSegments((lo,la)=>[(lo-lon0())/view.spanLon*W,Y(la)],W,H);})()`));
      for(const s of segs){A.equal(s.length,4);A.ok(s.every(Number.isFinite),'finite projected endpoints');
        for(const i of [0,2])A.ok(s[i]>=-1e-6&&s[i]<=1000+1e-6,'x clipped: '+s);
        for(const i of [1,3])A.ok(s[i]>=-1e-6&&s[i]<=500+1e-6,'y clipped: '+s);
        // At narrow zoom the genuine 170E -> 180E Aleutian bend spans most of the plot.
        // In longitude units it is still a real <=32-degree source edge, never a 360-degree wrap.
        A.ok(Math.abs(s[2]-s[0])/1000*v.spanLon<=32+1e-6,
          'no artificial date-line connector '+JSON.stringify(v)+': '+s);
      }results.push(segs);
    }
    A.ok(results[0].length>0&&results[1].length>0&&results[2].length>0&&results[4].length>0,'detours visible');
    A.deepEqual(results[2],results[3],'180W and 180E projections agree');
    A.equal(results[5].length,0,'date line outside WPAC viewport must not spill onto plot');
  });
  test('date line respects a smaller annual-track plot clip box', () => {
    const r=js(`intlDateLineSegments((lo,la)=>[(lo-140)*10,250-la*5],1000,500,
      {left:200,top:100,right:700,bottom:400})`);
    A.ok(r.length>0);for(const segment of r)for(const [x,y] of segment){
      A.ok(x>=200-1e-6&&x<=700+1e-6);A.ok(y>=100-1e-6&&y<=400+1e-6);}
  });
  test('actual date-line draw calls balance save/restore and stay within the plot', () => {
    const r=js(`(()=>{W=1000;H=500;Object.assign(view,{clon:180,clat:0,spanLon:80});
      let depth=0,min=0,lines=[],last=null,strokes=0;
      const c=new Proxy({save(){depth++},restore(){depth--;min=Math.min(min,depth)},
        beginPath(){last=null},moveTo(x,y){last=[x,y]},lineTo(x,y){
          if(last)lines.push([...last,x,y]);last=[x,y]},stroke(){strokes++},
        measureText(){return {width:60}}},{get:(o,k)=>k in o?o[k]:()=>{}});
      const seed=_seed;drawIntlDateLine(c,W,H,(lo,la)=>[(lo-lon0())/view.spanLon*W,Y(la)],1);
      return {depth,min,lines,strokes,sameSeed:seed===_seed};})()`);
    A.equal(r.depth,0);A.equal(r.min,0);A.ok(r.sameSeed,'drawing must not consume simulation RNG');
    A.ok(r.strokes>0 && r.lines.length>0,'actual drawing happened');
    for(const s of r.lines){A.ok(s.every(Number.isFinite));
      A.ok(s[0]>=-1e-6&&s[0]<=1000+1e-6&&s[2]>=-1e-6&&s[2]<=1000+1e-6);
      A.ok(s[1]>=-1e-6&&s[1]<=500+1e-6&&s[3]>=-1e-6&&s[3]<=500+1e-6);
      A.ok(Math.abs(s[2]-s[0])<=500+1e-6,'draw must not reconnect clipped seam');
    }
  });
} else console.error('Date-line behavior cases cannot run: implementation APIs are missing.');

console.log(`wpac-regions: ${passed} passed, ${failed} failed`);
if(failed) process.exitCode=1;
