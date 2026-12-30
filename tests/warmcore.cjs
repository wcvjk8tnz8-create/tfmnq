// node tests/warmcore.cjs [path/to/MOTIS_dataset_260212.csv]
// Run the actual shipped diagnostic, not a reimplementation. No browser/network needed.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({}),run=code=>vm.runInContext(code,ctx);
run('const MS2KT=1.94384;'+html.slice(html.indexOf('/* WC:START'),html.indexOf('/* WC:END */')));
// Only the game IR renderer is stubbed here; integration with the complete game is tested separately.
run('const cloudRingProd=wcCloudRing; wcCloudRing=s=>Number.isFinite(s.testRing)?s.testRing:null;');
const diag=h=>run('warmCoreAnalysis('+JSON.stringify(h)+')');
const sn={kt:170,nature:'TROP',r34:480,rmw:27,eye:12.5,eyeDiaKm:25,spin:40,p:884.742888,testRing:-91.627388};
const h={peakSnap:sn,nature:'XT',minP:884.742888};
const a=diag(h);assert.ok(a.pWC>850&&a.pWC<925);assert.equal(a.pSame,sn.p);
assert.equal(diag({...h,nature:'TROP',coreWarm:0.01,peak:30,minP:972,peakSnap:{...sn,p:976}}).pWC,a.pWC);
assert.equal(new Set(a.cases.map(e=>e.row[0])).size,a.cases.length);
const ref=diag({...h,peakSnap:{...sn,nature:null,kt:null,p:null},vSeries:[{h:39,kt:100,p:959,nat:'SS'},{h:40,kt:170,p:882,nat:'TROP'}]});assert.equal(ref.pSame,882);assert.equal(ref.pWC,a.pWC);
assert.equal(diag({...h,peakSnap:{...sn,p:null},vSeries:[{h:39,kt:170,p:885,nat:'TROP'}]}).pSame,null);
assert.equal(diag({...h,peakSnap:{...sn,p:null},bt:[{t:40,v:170/1.94384,p:880,nat:'TROP'}]}).pSame,null);
for(const patch of [{nature:'XT'},{eye:0,eyeDiaKm:0},{kt:194},{testRing:null},{eyeHoleK:0.9},{exposeK:0.8},{coreWarm:0.1}])assert.equal(diag({...h,peakSnap:{...sn,...patch}}).pWC,null);
assert.equal(diag({nature:'TROP',peak:90,minP:null}).pWC,null); assert.equal(diag(null).pWC,null);
assert.equal(run('wcHydrostatic(1012,270,15,0).p'),1012);assert.equal(run('wcHydrostatic(1012,270,0,30).dp'),0);
assert.equal(run('wcHydrostatic(1012,0,15,30)'),null);assert.ok(Math.abs(run('wcHydrostatic(1012,270,15,20.5627808354).p')-884.7429)<.001);
assert.ok(run('wcHydrostatic(1012,270,15,21).p < wcHydrostatic(1012,270,12,21).p'));assert.ok(run('wcMotisPass([1,2])===null'));
const label=(r)=>run('WC_STORMS['+r[0]+'][0]')+':'+r[1]; const passes=run('WC_PASSES');
const haiyan=passes.find(r=>r[1]===201311071640 && label(r).startsWith('Haiyan:'));
assert.ok(haiyan);assert.ok(Math.abs(run('wcMotisPass('+JSON.stringify(haiyan)+').p')-885.531)<.09);
console.log('PASS: snapshot time/nature, independent pressure, missing/poor eye, dry column units, published Haiyan pass.');
if(process.argv[2]){
  const lines=fs.readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/);const hdr=lines.shift().split(',');
  const keys=['B24 dT','B36 dT','Upper dif','Mid dif','B27 dT','Eye size','B31-B32','B33 dT tr.','Aqua Bias','Terra Bias'];
  const source=new Map();let max=0;
  for(const l of lines){const f=l.split(','), v=k=>f[hdr.indexOf(k)],time=Number(v('Year')+v('Date').padStart(4,'0')+v('Time').padStart(4,'0'));
    const r=[0,time,0,0,+v('POCI'),+v('T CDO'),...keys.map(k=>+v(k))];const p=run('wcMotisPass('+JSON.stringify(r)+').p');max=Math.max(max,Math.abs(p-Number(v('P MOTIS'))));
    if(v('dP Obs').trim())source.set(v('Name')+':'+time, +v('POCI')-Number(v('dP Obs')));
  }
  assert.ok(max<0.09);console.log(lines.length+' published passes; largest rounding difference '+max.toFixed(4)+' hPa');
  const errors=[],high=[];let skip=0;
  for(const r of passes){const key=label(r);if(!source.has(key))continue;
    const m=run('wcAnalogPressure(wcAnalogRows('+[r[2],r[3],r[5],r[0]].join(',')+'),'+r[5]+')');if(!m){skip++;continue;}
    assert.ok(!m.cases.some(a=>a.row[0]===r[0])); const e=m.pWC-source.get(key); errors.push(e);if(source.get(key)<910)high.push(e);
  }
  for(const [k,es] of [['all',errors],['Pc < 910',high]])if(es.length){const mean=f=>es.reduce((s,v)=>s+f(v),0)/es.length;console.log(k,es.length,'held-storm-out, real CDO: MAE',mean(Math.abs).toFixed(2),'RMSE',Math.sqrt(mean(v=>v*v)).toFixed(2),'bias',mean(v=>v).toFixed(2));}
  console.log('out of coverage:',skip);
}
