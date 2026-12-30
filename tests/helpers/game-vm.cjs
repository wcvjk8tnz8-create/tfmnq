'use strict';
const fs = require('node:fs'), vm = require('node:vm');
const defaultSource=require('node:path').resolve(__dirname,'../../index.html');
function loadGame(source=defaultSource) {
  const html=fs.readFileSync(source,'utf8');
  const block=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(x=>x[1]).find(x=>x.includes('class Storm{') && x.includes('function makeStormSnap('));
  if(!block) throw Error('Game script not found');
  const noDraw='\nfunction render(){} function ensureGfx(){} function buildSprites(){}\n';
  const game=new vm.Script(block.replace(/data:(?:image|audio)\/[\w.+-]+;base64,[A-Za-z0-9+/=]+/g,'')+noDraw, {filename:'tfmnq-main.js'});
  return function open(){
    const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
    const run=(s,t=30000)=>vm.runInContext(s,ctx,{timeout:t});
    run(`
    const window=globalThis, self=window, innerWidth=800, innerHeight=600, devicePixelRatio=1;
    const noop=()=>{}, timer=()=>1; globalThis.console={log:noop,warn:noop,info:noop,error:noop,debug:noop};
    Object.assign(window,{addEventListener:noop,removeEventListener:noop,setTimeout:timer,clearTimeout:noop,setInterval:timer,clearInterval:noop,requestAnimationFrame:timer,cancelAnimationFrame:noop,matchMedia:()=>({matches:false,addEventListener:noop}),performance:{now:()=>0},screen:{width:800,height:600},navigator:{userAgent:'Offline QA',platform:'Linux',maxTouchPoints:0},location:{search:'',href:'about:blank',hash:''}});
    Date.now=()=>946684800000; let independent=1; Math.random=()=>(independent=(Math.imul(1664525,independent)+1013904223)>>>0)/4294967296;
    const cls={add:noop,remove:noop,toggle:noop,contains:()=>false};
    const canvasCtx=new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:5}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>k in o?o[k]:noop});
    const elements=new Map();
    function node(){let e={style:{setProperty:noop,getPropertyValue:()=>''},dataset:{},classList:cls,value:'',textContent:'',innerHTML:'',hidden:true,children:[],options:[],width:800,height:600,clientWidth:800,clientHeight:600,appendChild:noop,append:noop,prepend:noop,remove:noop,setAttribute:noop,getAttribute:()=>null,querySelectorAll:()=>[],querySelector:()=>null,addEventListener:noop,removeEventListener:noop,getBoundingClientRect:()=>({x:0,y:0,left:0,top:0,width:800,height:600}),getContext:()=>canvasCtx};return e;}
    function element(id){if(!elements.has(id))elements.set(id,node());return elements.get(id);}
    const document={readyState:'loading',getElementById:element,querySelector:element,querySelectorAll:()=>[],createTextNode:node,createElement:node,addEventListener:noop,removeEventListener:noop,body:node(),documentElement:node()};
    const getComputedStyle=()=>node().style; const Image=class {addEventListener(){}}, Audio=class {addEventListener(){} load(){} pause(){} play(){return Promise.resolve()}};
    const localStorage={getItem:()=>null,setItem:noop,removeItem:noop};
    if(typeof fetch!=='undefined' || typeof process!=='undefined' || typeof require!=='undefined' || typeof WebSocket!=='undefined')throw Error('unexpected host capability');
    `);
    // Only visual/audio callbacks are bypassed; seeded environment, land, naming, stepSim and archive stay intact.
    // Append declarations to the game script so they are hoisted before any UI first paint.
    game.runInContext(ctx,{timeout:30000});return run;
  };
}
module.exports={loadGame,defaultSource};
