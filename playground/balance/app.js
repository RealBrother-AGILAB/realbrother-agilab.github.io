{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const INK='#17181b',BLUE='#1f5f9f',VIO='#7a4a98',HOT='#f0561d';
let seed=2718;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,j=a=>(rnd()-.5)*a;
/* run a frame loop only while the element is on screen */
const loop=(node,fn)=>{let on=false,last=0;const f=t=>{if(!on)return;fn(t,Math.min(100,t-last||16));last=t;requestAnimationFrame(f)};const io=new IntersectionObserver(e=>{const v=e[e.length-1].isIntersecting;if(v&&!on){on=true;last=performance.now();requestAnimationFrame(f)}else if(!v)on=false});io.observe(node)};
const fit=c=>{const r=Math.min(2,devicePixelRatio||1),w=Math.round(c.clientWidth*r),h=Math.round(c.clientHeight*r);if(c.width!==w||c.height!==h){c.width=w;c.height=h}return r};
/* Pole balancing with seven designed Alpha Neurons. (c) Real Brother Inc. / AGI Lab.
   Written from scratch: motion, network and page. */
/*CORE-START*/
/* a 1 kg cart on a 4.8 m track with a uniform 0.1 kg pole hinged on top, in steps of 0.02 s */
const DT=.02,MC=1,MP=.1,GRAV=9.8,FMAX=10,EDGE=2.4,FALL=1.2;
const fresh=(len=1,tilt=0)=>({x:0,v:0,a:tilt,w:0,len,t:0,push:0,over:0});
/* force: on the cart. s.push: sideways, on the tip of the pole. Both in newtons */
function advance(s,force){const l=s.len/2,D=DT/4;for(let k=0;k<4;k++){const c=Math.cos(s.a),n=Math.sin(s.a),q=MP*l*c,p=4/3*MP*l*l,F=force+s.push+MP*l*s.w*s.w*n,T=MP*GRAV*l*n+s.push*2*l*c,d=(MC+MP)*p-q*q;
    s.v+=D*(p*F-q*T)/d;s.w+=D*((MC+MP)*T-q*F)/d;s.x+=D*s.v;s.a+=D*s.w}s.t+=DT;if(Math.abs(s.a)>FALL)s.over=1;else if(Math.abs(s.x)>EDGE)s.over=2}
/* one gust every 2 seconds for 0.2 seconds. The top strength grows, and each gust is 50 to 100% of it */
const peak=k=>.05+.01*k,winds=r=>Array.from({length:600},()=>(r()<.5?-1:1)*(.5+.5*r())),wind=(t,W)=>{const k=Math.floor(t/2+1e-6);return k>0&&t-k*2<.2-1e-6?W[k%W.length]*peak(k):0};
/* seven Alpha Neurons, designed and never trained. In: place and tilt, no speeds. Out: one push on the cart.
   0 place, 1 tilt, 2 place memory, 3 tilt memory, 4 place speed, 5 tilt speed, 6 push */
const NEUR=7,GATE=.7,SEE=Math.exp(-1.5),LINK=[5.2,18,7.2,5];
class Balancer{constructor(){this.h=new Float64Array(NEUR);this.off=new Uint8Array(NEUR);this.reset()}
  reset(){this.h.fill(0);this.first=true}
  think(x,a){const h=this.h,o=this.off,set=(i,v)=>{h[i]=o[i]?0:Math.tanh(v)},keep=(i,now)=>{h[i]=o[i]?0:this.first?now:GATE*h[i]+(1-GATE)*now};
    set(0,SEE*.6*x);set(1,SEE*2*a);keep(2,h[0]);keep(3,h[1]);this.first=false;
    set(4,20*(h[0]-h[2]));set(5,20*(h[1]-h[3]));
    set(6,LINK[0]*h[0]+LINK[1]*h[1]+LINK[2]*h[4]+LINK[3]*h[5]);return h[6]}}
/*CORE-END*/
const LEN=[.5,1,2],HIST=300,POKE=.3,HAND=5,REACH=.9;
let who='ai',size=1,rate=1,s=fresh(1,.04),net=new Balancer(),W=winds(Math.random),hist=[],pull=0,key=0,aim=null,grip=0,poke=0,went=true,run=!calm,best=[0,0,0],bank=0,after=0,shown='';
const sec=t=>t.toFixed(1),put=(id,t)=>{const e=$(id);if(e.textContent!==t)e.textContent=t};
function begin(){s=fresh(LEN[size],(Math.random()<.5?-1:1)*(.02+Math.random()*.03));net.reset();W=winds(Math.random);hist=[];bank=after=poke=pull=0;aim=null;key=0;went=who==='ai';say()}
function say(){put('msg',s.over?(s.over===1?TXT.fell:TXT.edge).replace('#',sec(s.t)):who==='ai'?TXT.ai:went?TXT.me:TXT.wait);
  for(const [id,v] of [['who',who],['size',size],['rate',rate]])[...$(id).children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===String(v)));
  $('pad').hidden=who==='ai';put('play',run?$('play').dataset.on:$('play').dataset.off);const off=[...net.off].flatMap((v,i)=>v?[TXT.n[i]]:[]);put('state',off.length?TXT.off.replace('#',off.join(', ')):who==='me'?TXT.would:TXT.whole);$('state').className=off.length?'hot':'';$('heal').disabled=!off.length;
  [...$('cells').children].forEach((b,i)=>b.setAttribute('aria-pressed',!net.off[i]))}
function tick(){const u=net.think(s.x,s.a);if(who==='ai')pull=FMAX*u;else pull=key?HAND*key:aim===null?0:FMAX*clamp((aim-grip)/REACH,-1,1);
  s.push=wind(s.t,W)+(poke?Math.sign(poke)*POKE/Math.max(1,s.len):0);if(poke)poke-=Math.sign(poke);advance(s,pull);hist.push(net.h.slice());if(hist.length>HIST)hist.shift();
  if(s.over){if(who==='me')best[size]=Math.max(best[size],s.t);pull=0;after=0;s.x=clamp(s.x,-EDGE,EDGE);say()}}
/* after the end the cart stands still and the pole drops to the floor */
function drop(){s.push=0;s.w+=DT*1.5*GRAV/s.len*Math.sin(s.a);s.a+=DT*s.w;if(Math.abs(s.a)>Math.PI/2){s.a=Math.sign(s.a)*Math.PI/2;s.w*=-.25}}
function work(dt){if(!run||!went)return;bank=Math.min(bank+dt*rate/1000,.5);while(bank>=DT){bank-=DT;if(s.over)drop();else tick()}if(s.over){after+=dt;if(who==='ai'&&after>2400)begin()}}

/* ---- the track ---- */
const cv=$('scene'),g=cv.getContext('2d');let view=[1,0,0];
function scene(){const r=fit(cv),w=cv.width/r,H=cv.height/r,S=w/6,ox=w/2-S*.02,oy=H-S*.62,P=(x,y,z)=>[ox+(x+y*.32)*S,oy-(z+y*.36)*S],poly=(a,c)=>{g.beginPath();a.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fillStyle=c;g.fill()},line=(a,b,c,lw)=>{g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=c;g.lineWidth=lw;g.stroke()};view=[S,ox,oy];
  const box=(x0,x1,y0,y1,z0,z1,a,b,c)=>{poly([P(x1,y0,z0),P(x1,y1,z0),P(x1,y1,z1),P(x1,y0,z1)],c);poly([P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1)],a);poly([P(x0,y0,z0),P(x1,y0,z0),P(x1,y0,z1),P(x0,y0,z1)],b)};
  g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,H);g.lineCap='butt';const f=-.16;poly([P(-2.72,-.75,f),P(2.62,-.75,f),P(2.72,.75,f),P(-2.62,.75,f)],'#eef1f4');for(let i=-5;i<=5;i++)line(P(i*.5,-.75,f),P(i*.5,.75,f),'#dce1e6',1);
  box(-EDGE-.3,EDGE+.3,.1,.16,f,-.06,'#c3cad2','#a9b1bb','#8f98a3');for(const e of [-1,1])box(e>0?EDGE+.26:-EDGE-.34,e>0?EDGE+.34:-EDGE-.26,-.2,.2,f,.2,'#5a606a','#3c4149','#2a2d33');
  const X=s.x,Z=.24,len=s.len,wd=.24,h=net.h;poly([P(X-.3,-.24,f),P(X+.3,-.24,f),P(X+.3,.24,f),P(X-.3,.24,f)],'#17181b1c');
  const tipOf=(x,a,l=len)=>P(x+l*Math.sin(a),0,Z+l*Math.cos(a));
  box(X-wd,X+wd,-.17,.17,-.04,Z,'#4b83c0',BLUE,'#17497c');for(const x of [-.14,.14]){const c=P(X+x,-.17,-.06);g.fillStyle=INK;g.beginPath();g.arc(c[0],c[1],S*.065,0,7);g.fill();g.fillStyle='#8a919c';g.beginPath();g.arc(c[0],c[1],S*.025,0,7);g.fill()}
  box(-EDGE-.3,EDGE+.3,-.23,-.19,f,-.12,'#c3cad2','#a9b1bb','#8f98a3');
  /* what the two memory neurons still hold */
  if(!s.over&&!net.off[2]&&!net.off[3]&&!net.first){const mx=Math.atanh(clamp(h[2],-.99,.99))/SEE/.6,ma=Math.atanh(clamp(h[3],-.99,.99))/SEE/2;g.setLineDash([5,5]);line(P(mx,0,Z),tipOf(mx,ma),VIO,2);g.setLineDash([]);const m=tipOf(mx,ma);g.strokeStyle=VIO;g.lineWidth=2;g.beginPath();g.arc(m[0],m[1],S*.06,0,7);g.stroke()}
  const a=P(X,0,Z),b=tipOf(X,s.a);g.lineCap='round';line(a,b,INK,Math.max(6,S*.075));line([a[0]-S*.012,a[1]],[b[0]-S*.012,b[1]],'#6a717c',Math.max(1.5,S*.016));g.fillStyle='#8a919c';g.beginPath();g.arc(a[0],a[1],S*.05,0,7);g.fill();const q=g.createRadialGradient(b[0]-S*.03,b[1]-S*.035,1,b[0],b[1],S*.08);q.addColorStop(0,'#ffa27e');q.addColorStop(1,HOT);g.fillStyle=q;g.beginPath();g.arc(b[0],b[1],S*.08,0,7);g.fill();
  const arrow=(x,y,d,c,lw)=>{const n=Math.sign(d);line([x,y],[x+d,y],c,lw);g.beginPath();g.moveTo(x+d+n*lw*1.6,y);g.lineTo(x+d-n*lw*.6,y-lw*1.7);g.lineTo(x+d-n*lw*.6,y+lw*1.7);g.closePath();g.fillStyle=c;g.fill()};
  if(Math.abs(pull)>.25){const d=pull/FMAX*S*.75,y=P(0,-.17,Z/2)[1],x=P(X+Math.sign(d)*wd,-.17,0)[0];g.lineCap='butt';arrow(x+Math.sign(d)*5,y,d,HOT,5)}
  const gw=s.over?0:wind(s.t,W);if(gw){const n=Math.sign(gw),k=.35+Math.abs(gw)*1.5,p=(s.t%2)/.2;g.lineCap='round';g.globalAlpha=.85;for(let i=0;i<7;i++){const y=b[1]+(i-3)*S*.085,x=b[0]-n*S*(k+.25+(i*37%10)/22-p*.3);line([x,y],[x+n*S*k*.8,y],'#6fa3d6',2.5)}g.globalAlpha=1}
  if(poke){const n=Math.sign(poke);g.lineCap='butt';arrow(b[0]-n*S*.62,b[1],n*S*.42,VIO,6)}
  if(who==='me'&&aim!==null&&!s.over){const y=P(0,-.55,f)[1],a=ox+grip*S,b=ox+aim*S;line([a-REACH*S,y],[a+REACH*S,y],'#cfd3d9',2);line([a,y],[b,y],HOT,4);g.fillStyle=HOT;g.beginPath();g.arc(b,y,S*.07,0,7);g.fill()}}

/* ---- seven neurons over the last six seconds ---- */
TXT.n.forEach((t,i)=>{const b=document.createElement('button'),n=document.createElement('span'),c=document.createElement('canvas');b.type='button';n.textContent=t;b.append(n,c);b.onclick=()=>{net.off[i]^=1;say()};$('cells').append(b)});
const strips=[...$('cells').querySelectorAll('canvas')].map(c=>[c,c.getContext('2d')]);
function brain(){strips.forEach(([c,q],i)=>{const r=fit(c),w=c.width/r,H=c.height/r,m=H/2,z=i===4||i===5?.45:i===6?.95:i%2?.22:.3;q.setTransform(r,0,0,r,0,0);q.clearRect(0,0,w,H);q.strokeStyle='#cfd3d9';q.lineWidth=1;q.beginPath();q.moveTo(0,m);q.lineTo(w,m);q.stroke();const col=net.off[i]?'#aab1bb':i===6?HOT:i===2||i===3?VIO:BLUE,x=j=>w-9-(hist.length-1-j)*(w-9)/HIST,y=v=>m-(m-5)*clamp(v/z,-1,1);if(!hist.length)return;
  q.beginPath();hist.forEach((h,j)=>j?q.lineTo(x(j),y(h[i])):q.moveTo(x(j),y(h[i])));q.strokeStyle=col;q.lineWidth=2;q.lineJoin='round';q.stroke();q.lineTo(x(hist.length-1),m);q.lineTo(x(0),m);q.closePath();q.globalAlpha=.14;q.fillStyle=col;q.fill();q.globalAlpha=1;q.beginPath();q.arc(w-9,y(hist[hist.length-1][i]),4.5,0,7);q.fill()})}
function hud(){put('time',sec(s.t));put('gust',s.t<2?'0.00':peak(Math.floor(s.t/2+1e-6)).toFixed(2));put('best',best[size]?sec(best[size]):'–')}

/* ---- controls ---- */
const go=()=>{if(who!=='me')return false;if(s.over){if(after>500)begin();else return false}if(!went){went=true;run=true;say()}return true};
$('who').onclick=e=>{if(!e.target.dataset.k)return;who=e.target.dataset.k;rate=who==='me'?.25:1;run=true;begin()};
$('size').onclick=e=>{if(e.target.dataset.k===undefined)return;size=+e.target.dataset.k;begin()};
$('rate').onclick=e=>{if(!e.target.dataset.k)return;rate=+e.target.dataset.k;say()};
$('again').onclick=()=>{run=true;begin()};$('play').onclick=()=>{run=!run;say()};$('heal').onclick=()=>{net.off.fill(0);say()};
const at=e=>{const b=cv.getBoundingClientRect();return (e.clientX-b.left-view[1])/view[0]};
cv.addEventListener('pointerdown',e=>{if(who==='ai'){if(!s.over&&run)poke=(at(e)<s.x+s.len*Math.sin(s.a)?1:-1)*10;return}if(go()){grip=aim=at(e);cv.setPointerCapture(e.pointerId)}});
cv.addEventListener('pointermove',e=>{if(who==='me'&&aim!==null)aim=clamp(at(e),grip-REACH,grip+REACH)});for(const x of ['pointerup','pointercancel'])cv.addEventListener(x,()=>{aim=null});
const hold=(d,on)=>{if(on){if(go())key=d}else if(key===d)key=0};
for(const [id,d] of [['left',-1],['right',1]]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);hold(d,true)});for(const x of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(x,()=>hold(d,false))}
const KEYS={ArrowLeft:-1,ArrowRight:1};addEventListener('keydown',e=>{if(who==='me'&&KEYS[e.key]){e.preventDefault();if(!e.repeat)hold(KEYS[e.key],true)}});addEventListener('keyup',e=>{if(KEYS[e.key])hold(KEYS[e.key],false)});addEventListener('blur',()=>{key=0;aim=null});
begin();let seen=0;const frame=(t,dt)=>{if(t!==seen){seen=t;work(dt);hud()}};loop(cv,(t,dt)=>{frame(t,dt);scene()});loop($('cells'),(t,dt)=>{frame(t,dt);brain()});
window.PLAY={get s(){return {...s,who,size,rate,run,went,pull,best:best.slice(),off:[...net.off],h:[...net.h]}},fast(n){while(n--&&!s.over)tick();return s.t}};
}
