// node tests/ts-llcc.cjs. All cases are synthetic unit tests, not observed tropical cyclones.
const A=require('node:assert/strict'),path=require('node:path');
const helper=require(process.argv[3]||'./helpers/game-vm.cjs'),run=helper.loadGame(process.argv[2]||helper.defaultSource)();
const r=run(`(()=>{const e=(n,sh,k=0,dt=1)=>{for(let i=0;i<n;i++)k=irTsLLCCStep({llccShearK:k},sh,dt);return k;};
const fixture={nature:'TROP',lat:16,lon:145,kt:50,eye:0,eyeForm:0,org:.18,structK:0,land:true,dryK:1};
const get=(data)=>stormGeom({...fixture,...data},640,480).exposeK;
const p=(kt,org,coreWarm=1,nature='TROP')=>postTropClass({formerTropical:true,v:kt/MS2KT,org,coreWarm,nature,exposeK:.95,basin:'natl'});
const m=new Storm(145,16,50/MS2KT);m.nature='TROP';m.v=50/MS2KT;let raw=e(12,22);m.llccShearK=raw;m.updateRadii();const live=m.exposeK,sn=makeStormSnap(m,false,''),g=stormGeom(sn,640,480);m.updateRadii();
const kt=[29,30,32,34,42,63.9,64,64.1,68,72,82],ktBuffer=kt.map(v=>[v,irTsLLCCWeight('TROP',v),get({kt:v,shearMag:10,exposeK:.85})]);
return {gates:[0,1,1.5,5,8,12,14,16,18,20,22,30].map(v=>[v,irTsShearGate(v)]),duration:[1,3,6,12,24].map(h=>[h,e(h,22)]),recover:[1,3,6,12,24].map(h=>[h,e(h,6,raw)]),
old:[{}, {shearMag:12,exposeK:.95},{shearMag:24,exposeK:.95},{shearMag:24},{exposeK:.95},{llccShearK:.59,shearMag:8,exposeK:.59},{kt:82,exposeK:.2,shearMag:5},{kt:50,nature:'SS',exposeK:.2,shearMag:5}].map(get),ktBuffer,
post:[p(50,.1,1),p(28,.65,1),p(28,undefined,1),p(28,.18,1),p(28,.6,.5),p(54,.6,.2,'XT')],semigroup:Math.abs(e(12,22)-e(48,22,0,.25)),actual:[live,m.exposeK,sn.llccShearK,g.exposeK,m._envDamageK],
cardinal:[0,Math.PI/2,Math.PI,-Math.PI/2].map(d=>[downshearSideName(d),shearTypeName(d)]),
asym:[5,12,18,22].map(sh=>shearAsymOf(sh,50))};})()`);
A(r.gates.slice(0,7).every(p=>p[1]===0));A.equal(r.gates[8][1],.5);A.equal(r.gates[10][1],1);A(r.duration[0][1]<.16&&r.duration[3][1]>.8);A(r.recover[3][1]<.06);A(r.semigroup<1e-12);A.deepEqual(Array.from(r.old),[0,0,.95,0,0,.59,.45,.45]);A.deepEqual(Array.from(r.post),[null,null,null,'remnant','remnant','extratropical']);A(r.actual.slice(0,4).every(k=>Math.abs(k-r.duration[3][1])<1e-12));A(r.actual[4]!==r.actual[0]);A(r.ktBuffer[7][1]>.999&&r.ktBuffer[5][1]===1&&r.ktBuffer[9][1]===0);
console.log(JSON.stringify(r,null,0));console.log('PASS LLCC gate, duration, history, weak shears, snapshots, boundaries and classifications');
