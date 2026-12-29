{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const INK='#17181b',BLUE='#1f5f9f',VIO='#7a4a98',HOT='#f0561d';
let seed=2718;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,j=a=>(rnd()-.5)*a;
/* run a frame loop only while the element is on screen */
const loop=(node,fn)=>{let on=false,last=0;const f=t=>{if(!on)return;fn(t,Math.min(100,t-last||16));last=t;requestAnimationFrame(f)};const io=new IntersectionObserver(e=>{const v=e[e.length-1].isIntersecting;if(v&&!on){on=true;last=performance.now();requestAnimationFrame(f)}else if(!v)on=false});io.observe(node)};
const fit=c=>{const r=Math.min(2,devicePixelRatio||1),w=Math.round(c.clientWidth*r),h=Math.round(c.clientHeight*r);if(c.width!==w||c.height!==h){c.width=w;c.height=h}return r};
/* CoA Brick Breaker. (c) Real Brother Inc. / AGI Lab.
   The game rules live in engine/brick-engine.js, which runs as a separate worker: actions out, positions back. */
class Engine{
  constructor(n){this.q=[];this.w=new Worker(BASE+'engine/brick-engine.js');
    this.w.onmessage=e=>{const f=this.q.shift();Object.assign(this,e.data);if(f)f()};
    this.w.onerror=()=>{$('msg').textContent=TXT.fail};
    this.at=new Int8Array(n*5);this.wall=new Uint8Array(n*30);this.score=new Int32Array(n);this.t=new Int32Array(n);this.over=new Uint8Array(n);this.done=new Uint8Array(n);this.ready=this.call({op:'init',n})}
  call(m){return this.closed?Promise.resolve():new Promise(r=>{this.q.push(r);this.w.postMessage(m)})}
  reset(i){return this.call({op:'reset',i})}
  /* the networks have six outputs; 1 is left, 3 is right, the rest mean stay */
  step(acts){return this.call({op:'step',acts:Int8Array.from(acts,a=>a===1?-1:a===3?1:0)})}
  active(i,noTrail){return inputs(this.at.subarray(i*5,i*5+5),this.wall.subarray(i*30,i*30+30),noTrail)}
  close(){this.closed=true;this.w.terminate();for(const f of this.q)f();this.q=[]}
}
/* one game, as the screen needs it */
const env={c:new Engine(1),br:new Uint8Array(100),pos:5,bx:0,by:5,lx:0,ly:5,score:0,t:0,term:false,ready:false,
  sync(){const c=this.c;[this.pos,this.bx,this.by,this.lx,this.ly]=c.at;this.br.fill(0);this.br.set(c.wall,10);this.score=c.score[0];this.t=c.t[0];this.term=!!c.over[0];this.ready=true},
  reset(){this.ready=false;return this.c.reset(0).then(()=>this.sync())},
  step(a){this.ready=false;return this.c.step([a]).then(()=>this.sync())}};
env.c.ready.then(()=>env.sync());

/* ---- networks: 600 inputs, 32 + 32 neurons, 6 outputs ---- */
/* positions and bricks -> indices of the active inputs (cell*6+channel) */
const inputs=(at,wall,noTrail)=>{const r=[(90+at[0])*6];for(let c=0;c<30;c++)if(wall[c])r.push((c+10)*6+2);r.push((at[2]*10+at[1])*6+3);if(!noTrail)r.push((at[4]*10+at[3])*6+4);return r};
const AIM=/^[FR][+-]\d$/,MEM=/^[IM][CR]$/,noMask=()=>({a:new Uint8Array(32),b:new Uint8Array(32)});
const sparse=(list,f)=>{const W=Array.from({length:600},()=>[]);for(const [i,j,v] of list)W[i].push(j,f?f(j,v):v);return W};
/* second and third layers have few links, so add up only those */
const links=(list,f)=>{const n=list.length,I=new Uint8Array(n),J=new Uint8Array(n),V=new Float64Array(n);list.forEach(([i,j,v],q)=>{I[q]=i;J[q]=j;V[q]=f?f(j,v):v});return (from,to)=>{for(let q=0;q<n;q++)to[J[q]]+=from[I[q]]*V[q]}};
const sig=x=>1/(1+Math.exp(-x));
/* a switched-off neuron never fires (-1); a memory neuron holds nothing (0) */
const offValue=s=>s.n1?s.n1.map(n=>MEM.test(n)?0:-1):Array(32).fill(-1);
function coaNet(s,k){
  const W1=sparse(s.w1,(j,v)=>v*s.G*s.t1[j]/Math.exp(s.a1[j])),W2=links(s.w2,(j,v)=>v*(s.G2??s.G)*s.t2[j]/Math.exp(s.a2[j])),W3=links(s.w3);
  const e1=s.a1.map((a,j)=>Math.exp(a)/s.t1[j]),e2=s.a2.map((a,j)=>Math.exp(a)/s.t2[j]),g1=s.g1.map(sig),g2=s.g2.map(sig),off=offValue(s);
  const h1=new Float64Array(32),h2=new Float64Array(32),lo=new Float64Array(6),p=new Float64Array(32);
  return {h1,h2,reset(){h1.fill(0);h2.fill(0)},fwd(act){p.fill(0);for(const i of act){const w=W1[i];for(let q=0;q<w.length;q+=2)p[w[q]]+=w[q+1]}
    for(let j=0;j<32;j++)h1[j]=k.a[j]?off[j]:g1[j]*h1[j]+(1-g1[j])*Math.tanh(e1[j]*p[j]);
    p.fill(0);W2(h1,p);for(let j=0;j<32;j++)h2[j]=k.b[j]?-1:g2[j]*h2[j]+(1-g2[j])*Math.tanh(e2[j]*p[j]);
    lo.set(s.b3);W3(h2,lo);return lo}}}
function plainNet(s,k){
  const W1=sparse(s.w1),W2=links(s.w2),W3=links(s.w3),h1=new Float64Array(32),h2=new Float64Array(32),lo=new Float64Array(6),p=new Float64Array(32);
  return {h1,h2,reset(){},fwd(act){for(let j=0;j<32;j++)h1[j]=s.b1[j];for(const i of act){const w=W1[i];for(let q=0;q<w.length;q+=2)h1[w[q]]+=w[q+1]}
    for(let j=0;j<32;j++)h1[j]=k.a[j]?-1:Math.tanh(h1[j]);
    p.set(s.b2);W2(h1,p);for(let j=0;j<32;j++)h2[j]=k.b[j]?-1:Math.tanh(p[j]);
    lo.set(s.b3);W3(h2,lo);return lo}}}
function sample(lo){let m=-Infinity,s=0;for(const v of lo)if(v>m)m=v;const p=Array.from(lo,v=>{const e=Math.exp(v-m);s+=e;return e});let u=Math.random()*s;for(let k=0;k<6;k++){u-=p[k];if(u<0)return k}return 5}

/* ---- continual learning: only the 17 aim neurons' brick weights learn, from the score ----
   reward = bricks broken in the next 120 steps, minus 50 if the ball is lost in that window */
const RATE=.005,LOSS=50,BASEL=.01,WINDOW=120,GAIN=80,SRC=DATA.coa,ALIST=[],AJ={};
SRC.n1.forEach((n,j)=>{if(AIM.test(n)){const s=n[1]==='+'?1:-1,a={j,name:n,s,sl:((s>0?0:1)*2+(n[0]==='R'?1:0))*10+ +n[2],gate:new Uint8Array(100).fill(1)};ALIST.push(a);AJ[j]=a}});
for(const [i,j] of SRC.w1)if(AJ[j]&&i%6===3)AJ[j].gate[i/6|0]=0;
const JD=SRC.n1.indexOf('DESC'),JR=SRC.n1.indexOf('RIGHT'),L={};
function learnReset(){Object.assign(L,{th:{},base:{},games:0,blocks:[],cur:[]});for(const a of ALIST){L.th[a.sl]=DATA.th0[a.sl].slice();L.base[a.sl]=0}}
learnReset();
function learnUpdate(d,G){const b=L.base[d.sl],g=RATE*(G-b)*(d.a-d.p),th=L.th[d.sl];L.base[d.sl]=b+BASEL*(G-b);for(let q=0;q<31;q++)th[q]+=g*d.f[q]}
function learnNet(s,k){
  const W1=sparse(s.w1.filter(w=>!AJ[w[1]]),(j,v)=>v*s.G*s.t1[j]/Math.exp(s.a1[j])),W2=links(s.w2,(j,v)=>v*(s.G2??s.G)*s.t2[j]/Math.exp(s.a2[j])),W3=links(s.w3);
  const e1=s.a1.map((a,j)=>Math.exp(a)/s.t1[j]),e2=s.a2.map((a,j)=>Math.exp(a)/s.t2[j]),g1=s.g1.map(sig),g2=s.g2.map(sig);
  const h1=new Float64Array(32),h2=new Float64Array(32),lo=new Float64Array(6),p=new Float64Array(32),f=new Float64Array(31);let did=0,was=false,lj=-1,ld=-1,la=0,q=[];
  return {h1,h2,reset(){h1.fill(0);h2.fill(0);did=0;was=false;lj=ld=-1;q=[]},
    fwd(act,explore,t,score){p.fill(0);f.fill(0);f[30]=1;let ball=0;
      for(const i of act){const w=W1[i];for(let x=0;x<w.length;x+=2)p[w[x]]+=w[x+1];const c=i/6|0,ch=i%6;if(ch===2&&c>=10&&c<40)f[c-10]=1;else if(ch===3)ball=c}
      for(let j=0;j<32;j++)if(!AJ[j])h1[j]=k.a[j]?-1:g1[j]*h1[j]+(1-g1[j])*Math.tanh(e1[j]*p[j]);
      const down=h1[JD]>0,side=h1[JR]>0?1:-1;if(down&&!was)did++;was=down;
      for(const a of ALIST){if(k.a[a.j]||!a.gate[ball]){h1[a.j]=-1;continue}
        const th=L.th[a.sl];let z=th[30];for(let x=0;x<30;x++)if(f[x])z+=th[x];
        if(explore&&down&&a.s===side&&ball<90){if(lj!==a.j||ld!==did){const pr=sig(z);la=Math.random()<pr?1:0;lj=a.j;ld=did;q.push({sl:a.sl,f:f.slice(),a:la,p:pr,t0:t,r0:score})}h1[a.j]=la?1:-1;continue}
        h1[a.j]=Math.tanh(GAIN*z)}
      p.fill(0);W2(h1,p);for(let j=0;j<32;j++)h2[j]=k.b[j]?-1:g2[j]*h2[j]+(1-g2[j])*Math.tanh(e2[j]*p[j]);
      lo.set(s.b3);W3(h2,lo);return lo},
    after(t,score){while(q.length&&q[0].t0+WINDOW<=t){const d=q.shift();learnUpdate(d,score-d.r0)}},
    end(score,lost){for(const d of q)learnUpdate(d,score-d.r0-(lost?LOSS:0));q=[]}}}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function learnDone(score){L.games++;L.cur.push(score);if(L.cur.length>=100){L.blocks.push(mean(L.cur));L.cur=[];store()}}
const KEY='coa-playground-learn-v2';
function store(){try{localStorage.setItem(KEY,JSON.stringify(L))}catch(e){}}
try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d&&d.th){const num=a=>Array.isArray(a)&&a.every(Number.isFinite);
  for(const a of ALIST){if(num(d.th[a.sl])&&d.th[a.sl].length===31)L.th[a.sl]=d.th[a.sl];if(Number.isFinite(d.base?.[a.sl]))L.base[a.sl]=d.base[a.sl]}
  L.games=d.games|0;if(num(d.blocks))L.blocks=d.blocks;if(num(d.cur))L.cur=d.cur}}catch(e){}

/* ---- state ---- */
const AI=['coa0','coa','learn','bk3','astra'],fresh=m=>m==='learn'?SRC:DATA[m],spec={},mask={},nets={},hurt={};
const make=(m,k=mask[m])=>(m==='learn'?learnNet:m==='astra'?plainNet:coaNet)(spec[m],k);
const frozen=m=>({a:mask[m].a.slice(),b:mask[m].b.slice()}); /* a copy, so changes made while measuring do not leak in */
const heal=m=>{spec[m]=fresh(m);mask[m]=noMask();hurt[m]='';nets[m]=make(m)};AI.forEach(heal);
let mode='coa',ai='coa',speed=1,run=!calm,hist=[],held=0,acc=0,last=0,over=0,busy=false,first=true;
const SPEED=[6,24,100,2000],blind=m=>m==='bk3';
/* what the network saw when it last chose, so the memory reading is compared with the same moment */
let seen=env;
function choose(){const net=nets[mode];seen={bx:env.bx,by:env.by,lx:env.lx,ly:env.ly};return sample(mode==='learn'?net.fwd(env.c.active(0),true,env.t,env.score):net.fwd(env.c.active(0,blind(mode))))}
function finish(lost){hist.push(env.score);if(mode==='learn'){nets.learn.end(env.score,lost);learnDone(env.score);learnUI()}}
function newGame(){over=0;for(const m of AI)nets[m].reset();return env.reset()}
async function pump(n){busy=true;const t0=performance.now();
  try{while(n-->0&&!env.term){if(env.t>=10000){finish(false);await newGame();break}
    const t=env.t,m=mode;last=m==='human'?held:choose();await env.step(last);if(m!==mode)break;if(m==='learn')nets.learn.after(t,env.score);if(performance.now()-t0>12)break}}finally{busy=false}}

/* ---- the game ---- */
const cv=$('game'),cx=cv.getContext('2d'),BRICK=['','#1f5f9f','#5488bb','#94b6d6'];
function drawGame(){fit(cv);const s=cv.width/10;cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);
  cx.strokeStyle='#e9ecf0';cx.lineWidth=Math.max(1,s*.02);cx.beginPath();for(let i=1;i<10;i++){cx.moveTo(i*s,0);cx.lineTo(i*s,10*s);cx.moveTo(0,i*s);cx.lineTo(10*s,i*s)}cx.stroke();
  for(let i=0;i<100;i++)if(env.br[i]){cx.fillStyle=BRICK[i/10|0]||BLUE;cx.fillRect((i%10+.04)*s,((i/10|0)+.08)*s,s*.92,s*.84)}
  const dot=(x,y,r,c)=>{cx.fillStyle=c;cx.beginPath();cx.arc((x+.5)*s,(y+.5)*s,r*s,0,7);cx.fill()};
  if(!blind(mode))dot(env.lx,env.ly,.17,'#f0561d55');dot(env.bx,env.by,.29,HOT);
  cx.fillStyle=mode==='human'?HOT:INK;cx.fillRect((env.pos+.03)*s,9.36*s,s*.94,s*.3);
  if(env.term){cx.fillStyle='#ffffffd0';cx.fillRect(0,4*s,10*s,2*s);cx.fillStyle=INK;cx.font=`600 ${s*.62}px system-ui,sans-serif`;cx.textAlign='center';cx.textBaseline='middle';cx.fillText(TXT.over,5*s,5*s)}}

/* ---- the network, drawn from its real weights ---- */
const nv=$('net'),nx=nv.getContext('2d');let lay=null;
const GROUPS=[['dir',n=>n==='DESC'||n==='RIGHT'],['mem',n=>MEM.test(n)],['down',n=>/^D[+-]/.test(n)],['up',n=>/^A[+-]/.test(n)],['aim',n=>AIM.test(n)],['rest',n=>n==='BIAS'||n==='SPARE']];
function layout(){const m=ai,w=nv.clientWidth,h=nv.clientHeight,s=fresh(m),key=m+w+h;if(lay&&lay.key===key)return lay;
  const wide=w>470,cols=wide?6:5,pitch=wide?31:26,r=wide?9:7.5,rows=[],one=[],two=[],labels=[];
  const gs=s.n1?GROUPS.map(([k,f])=>[k,s.n1.map((n,j)=>f(n)?j:-1).filter(j=>j>=0)]):[['layer1',Array.from({length:32},(_,j)=>j)]];
  let y=0;for(const [k,js] of gs)if(js.length){labels.push([TXT.g[k],y+15]);y+=25;js.forEach((j,i)=>{one[j]={x:r+3+(i%cols)*pitch,y:y+r+(i/cols|0)*pitch,g:k}});y+=Math.ceil(js.length/cols)*pitch+(wide?9:7)}
  const top=Math.max(0,(h-y)/2);one.forEach(n=>n.y+=top);labels.forEach(l=>l[1]+=top);
  const used=[...new Set(s.w3.map(x=>x[0]))].sort((a,b)=>a-b),step=Math.min(pitch,(h-20)/used.length),y2=(h-step*(used.length-1))/2;used.forEach((j,i)=>two[j]={x:w*(wide?.66:.68),y:y2+i*step});
  const out=[[3,TXT.right],[0,TXT.stay],[1,TXT.left]].map(([k,t],i)=>({k,t,x:w-(wide?86:64),y:h*(.28+.22*i)}));
  return lay={key,one,two,out,labels,r,w2:s.w2.filter(l=>two[l[1]]),w3:s.w3}}
const curve=(a,b)=>{const d=(b.x-a.x)*.5;nx.moveTo(a.x,a.y);nx.bezierCurveTo(a.x+d,a.y,b.x-d,b.y,b.x,b.y)};
function drawNet(){const q=fit(nv),l=layout(),net=nets[ai],k=mask[ai],live=mode!=='human',h1=net.h1,h2=net.h2,act=last===1?1:last===3?3:0;
  nx.setTransform(q,0,0,q,0,0);nx.clearRect(0,0,nv.clientWidth,nv.clientHeight);
  nx.lineWidth=1;nx.strokeStyle='#17181b17';nx.beginPath();for(const [i,j] of l.w2)curve(l.one[i],l.two[j]);for(const [i,o] of l.w3){const t=l.out.find(x=>x.k===o);if(t)curve(l.two[i],t)}nx.stroke();
  if(live){nx.lineWidth=1.6;nx.strokeStyle=HOT;nx.beginPath();for(const [i,j,v] of l.w2)if(h2[j]>0&&h1[i]*v>0&&Math.abs(h1[i])>.5&&h1[i]>0)curve(l.one[i],l.two[j]);for(const [i,o,v] of l.w3)if(h2[i]>0&&v>0&&o===act)curve(l.two[i],l.out.find(x=>x.k===o));nx.stroke()}
  const node=(n,on,off,c)=>{nx.beginPath();nx.arc(n.x,n.y,l.r,0,7);nx.fillStyle=off?'#e9ecf0':on?c:'#fff';nx.fill();nx.lineWidth=1.3;nx.strokeStyle=off?'#aab0b9':c;nx.stroke();if(off){const d=l.r*.5;nx.beginPath();nx.moveTo(n.x-d,n.y-d);nx.lineTo(n.x+d,n.y+d);nx.moveTo(n.x+d,n.y-d);nx.lineTo(n.x-d,n.y+d);nx.strokeStyle='#565b64';nx.stroke()}};
  l.one.forEach((n,j)=>node(n,live&&h1[j]>0,k.a[j],ai==='learn'&&n.g==='aim'?VIO:BLUE));l.two.forEach((n,j)=>node(n,live&&h2[j]>0,k.b[j],BLUE));
  nx.font='14px system-ui,sans-serif';nx.textBaseline='alphabetic';nx.fillStyle='#454a52';for(const [t,y] of l.labels)nx.fillText(t,2,y);
  nx.textBaseline='middle';nx.font='600 16px system-ui,sans-serif';for(const o of l.out){const on=live&&o.k===act;nx.fillStyle=on?HOT:'#8a919c';nx.beginPath();nx.arc(o.x,o.y,on?6:4,0,7);nx.fill();nx.fillStyle=on?INK:'#6b717b';nx.fillText(o.t,o.x+13,o.y)}
  let s=live?TXT.on.replace('#',Array.from(h1).filter(v=>v>0).length):'';
  if(mode==='bk3'){const n=DATA.bk3.n1,v=x=>h1[n.indexOf(x)],arw=(d,r)=>d?(r?'↘':'↙'):(r?'↗':'↖'),e=seen,py=e.ly===8?9:e.ly,px=e.lx===0?-1:e.lx===9?10:e.lx;s=TXT.mem.replace('#',arw(v('IR')>v('MR'),v('IC')>v('MC'))).replace('%',arw(e.by-py>=0,e.bx-px>0))}
  $('nread').textContent=s}
const near=e=>{const b=nv.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,l=layout();let best=null,d=17;[[l.one,'a'],[l.two,'b']].forEach(([a,w])=>a.forEach((n,j)=>{const q=Math.hypot(n.x-x,n.y-y);if(q<d){d=q;best=[w,j]}}));return best};
nv.addEventListener('pointermove',e=>nv.style.cursor=near(e)?'pointer':'default');
nv.addEventListener('click',e=>{const n=near(e);if(!n)return;const a=mask[ai][n[0]];a[n[1]]^=1;hurtUI()});
const count=()=>{const k=mask[ai];return [...k.a,...k.b].reduce((x,y)=>x+y,0)};
function hurtUI(){const n=count(),t=[];if(n)t.push(TXT.offn.replace('#',n));if(hurt[ai])t.push(hurt[ai]);$('state').textContent=TXT.name[ai]+': '+(t.join(' · ')||TXT.whole);$('state').classList.toggle('hot',!!t.length)}

/* ---- main loop ---- */
loop(cv,(t,dt)=>{if((run||first)&&env.ready&&!busy){first=false;
    if(env.term){over+=dt;if(over>(speed>1?150:900)){finish(true);newGame()}}
    else{acc+=dt*SPEED[speed]/1000;let n=acc|0;acc-=n;if(mode==='human')n=Math.min(n,2);if(n)pump(n)}}
  drawGame();$('score').textContent=env.score;$('games').textContent=hist.length;$('mean').textContent=hist.length?mean(hist).toFixed(0):'–'});
loop(nv,drawNet);

/* ---- controls ---- */
const press=(box,f)=>[...$(box).children].forEach(b=>b.setAttribute('aria-pressed',f(b.dataset.k)));
function sync(){press('who',k=>k===mode);press('speed',k=>+k===speed);$('pad').hidden=mode!=='human';$('run').textContent=run?TXT.pause:TXT.go;$('msg').textContent=TXT.say[mode];$('bench').textContent=benching?TXT.measuring:TXT.measure;$('bench').disabled=benching;$('aimoff').disabled=ai==='astra';hurtUI()}
let benching=false;
$('who').onclick=e=>{const k=e.target.dataset.k;if(!k)return;mode=k;if(k!=='human')ai=k;else if(speed>1)speed=0;hist=[];last=0;run=true;newGame();sync()};
$('speed').onclick=e=>{if(e.target.dataset.k){speed=+e.target.dataset.k;sync()}};
$('run').onclick=()=>{run=!run;sync()};
for(const [id,a] of [['bl',1],['br',3]]){$(id).addEventListener('pointerdown',e=>{e.preventDefault();held=a});for(const x of ['pointerup','pointerleave','pointercancel'])$(id).addEventListener(x,()=>{if(held===a)held=0})}
const KEYS={ArrowLeft:1,ArrowRight:3};
addEventListener('keydown',e=>{if(mode==='human'&&KEYS[e.key]){held=KEYS[e.key];e.preventDefault()}});addEventListener('keyup',e=>{if(held===KEYS[e.key])held=0});
$('aimoff').onclick=()=>{fresh(ai).n1.forEach((n,j)=>{if(AIM.test(n))mask[ai].a[j]=1});hurtUI()};
$('cut').onclick=()=>{const s=spec[ai],w1=s.w1.filter(()=>Math.random()>=.2);spec[ai]={...s,w1};hurt[ai]=TXT.cutn.replace('#',(fresh(ai).w1.length-w1.length).toLocaleString());nets[ai]=make(ai);hurtUI()};
$('heal').onclick=()=>{heal(ai);hurtUI()};

/* ---- measure 100 games ---- */
const REF=[['coa',690],['coa0',586],['bk3',566],['astra',495]];let runs=[];
function bars(){const mx=Math.max(700,...runs.map(r=>r[1])),row=(n,v,c)=>`<div><span>${n}</span><b>${v.toFixed(0)}</b><i style="width:${Math.max(.4,100*v/mx)}%;background:${c}"></i></div>`;
  $('bars').innerHTML=(runs.length?`<p>${TXT.yours}</p>`+runs.map(r=>row(r[0],r[1],HOT)).join(''):'')+`<p>${TXT.ref}</p>`+REF.map(([m,v])=>row(TXT.name[m],v,m==='astra'?'#9aa1ab':BLUE)).join('')}
$('bench').onclick=async()=>{const m=ai,N=100,K=N,sc=[],B=new Engine(K),bad=count()||hurt[m],km=frozen(m),ns=Array.from({length:K},()=>make(m,km));benching=true;sync();
  const label=TXT.name[m]+(m==='learn'?` (${TXT.gamesn.replace('#',L.games.toLocaleString())})`:'')+(bad?' · '+TXT.broken:'');
  await B.ready;let t0=performance.now();
  while(sc.length<N){const acts=new Int8Array(K);for(let i=0;i<K;i++)if(!B.done[i])acts[i]=sample(ns[i].fwd(B.active(i,blind(m))));await B.step(acts);
    for(let i=0;i<K;i++){if(B.done[i]||!(B.over[i]||B.t[i]>=10000))continue;sc.push(B.score[i]);B.done[i]=1}
    if(performance.now()-t0>25){$('prog').style.width=Math.max(sc.length,100*Math.max(...B.t)/10000)+'%';await new Promise(r=>setTimeout(r,0));t0=performance.now()}}
  B.close();$('prog').style.width='0';runs.unshift([label,mean(sc)]);runs=runs.slice(0,5);benching=false;bars();sync()};

/* ---- what learning changed ---- */
const NAMES=Object.keys(DATA.aim);let slot='F+8';
$('slot').innerHTML=NAMES.map((n,i)=>`<option value="${n}">${TXT.slot[(n[0]==='F'?0:2)+(n[1]==='+'?1:0)].replace('#',i+1)}</option>`).join('');$('slot').value=slot;$('slot').onchange=e=>{slot=e.target.value;grids()};
const mix=(c,a)=>`rgb(${c.map(x=>Math.round(255+(x-255)*a))})`;
const cell=(v,path)=>{const a=Math.min(1,Math.abs(v)/8);return `<span${path?' class="path"':''} style="background:${Math.abs(v)<.05?'#fff':mix(v>0?[240,86,29]:[31,95,159],.1+.9*a)};color:${a>.45?'#fff':INK}">${Math.abs(v)<.05?'':+v.toFixed(Math.abs(v)<9.95?1:0)}</span>`};
function grids(){const s=DATA.aim[slot],a=ALIST.find(x=>x.name===slot),put=(id,w)=>$(id).innerHTML=w.map((v,i)=>cell(v,s.w[i]!==0)).join('');put('g0',s.w);put('g1',s.l);put('g2',L.th[a.sl].slice(0,30));$('gn').textContent=TXT.now.replace('#',L.games.toLocaleString())}
const ch=$('chart'),gx=ch.getContext('2d');
function chart(){const q=fit(ch),W=ch.clientWidth,H=ch.clientHeight,B=L.blocks,lo=Math.min(520,...B)-15,hi=Math.max(720,...B)+15,y=v=>H-6-(H-12)*(v-lo)/(hi-lo),x=i=>10+(W-20)*(B.length>1?i/(B.length-1):.5);
  gx.setTransform(q,0,0,q,0,0);gx.clearRect(0,0,W,H);gx.font='14px system-ui,sans-serif';gx.textBaseline='alphabetic';gx.setLineDash([4,5]);
  for(const [m,v] of REF.slice(0,2)){gx.strokeStyle='#9aa1ab';gx.lineWidth=1;gx.beginPath();gx.moveTo(0,y(v));gx.lineTo(W,y(v));gx.stroke();gx.fillStyle='#565b64';gx.fillText(TXT.name[m]+' '+v,2,y(v)-6)}
  gx.setLineDash([]);if(!B.length)return;gx.strokeStyle=gx.fillStyle=HOT;gx.lineWidth=2;gx.beginPath();B.forEach((v,i)=>gx[i?'lineTo':'moveTo'](x(i),y(v)));gx.stroke();for(let i=0;i<B.length;i++)if(B.length<80||i===B.length-1){gx.beginPath();gx.arc(x(i),y(B[i]),3,0,7);gx.fill()}}
function learnUI(){const n=L.cur.length>19?mean(L.cur):L.blocks.at(-1);$('lg').textContent=L.games.toLocaleString();$('lm').textContent=n===undefined?'–':n.toFixed(0);grids();chart()}
let fast=false;
$('learn').onclick=async()=>{fast=!fast;$('learn').textContent=fast?TXT.stop:TXT.start;if(!fast)return;
  const K=50,B=new Engine(K),ns=Array.from({length:K},()=>make('learn')),acts=new Int8Array(K),tp=new Int32Array(K);await B.ready;let t0=performance.now(),shown=0;
  while(fast){for(let i=0;i<K;i++){tp[i]=B.t[i];acts[i]=sample(ns[i].fwd(B.active(i),true,B.t[i],B.score[i]))}await B.step(acts);
    for(let i=0;i<K;i++){ns[i].after(tp[i],B.score[i]);if(B.over[i]||B.t[i]>=10000){ns[i].end(B.score[i],!!B.over[i]);learnDone(B.score[i]);await B.reset(i);ns[i].reset()}}
    const t=performance.now();if(t-t0>30){if(t-shown>400){shown=t;learnUI()}await new Promise(r=>setTimeout(r,0));t0=performance.now()}}
  B.close();store();learnUI()};
$('forget').onclick=()=>{learnReset();store();nets.learn.reset();learnUI()};
new ResizeObserver(chart).observe(ch);
bars();sync();learnUI();
}
