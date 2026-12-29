{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const INK='#17181b',BLUE='#1f5f9f',VIO='#7a4a98',HOT='#f0561d';
let seed=2718;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,j=a=>(rnd()-.5)*a;
/* run a frame loop only while the element is on screen */
const loop=(node,fn)=>{let on=false,last=0;const f=t=>{if(!on)return;fn(t,Math.min(100,t-last||16));last=t;requestAnimationFrame(f)};const io=new IntersectionObserver(e=>{const v=e[e.length-1].isIntersecting;if(v&&!on){on=true;last=performance.now();requestAnimationFrame(f)}else if(!v)on=false});io.observe(node)};
const fit=c=>{const r=Math.min(2,devicePixelRatio||1),w=Math.round(c.clientWidth*r),h=Math.round(c.clientHeight*r);if(c.width!==w||c.height!==h){c.width=w;c.height=h}return r};
/* Five in a row, played by a designed Alpha Neuron network. (c) Real Brother Inc. / AGI Lab.
   Written from scratch: rules, network and page. */
/*NET-START*/
const N=15,CELLS=N*N;
/* every straight run of five points */
const RUNS=[];for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]])for(let y=0;y<N;y++)for(let x=0;x<N;x++){const ex=x+4*dx,ey=y+4*dy;if(ex<0||ex>=N||ey<0||ey>=N)continue;RUNS.push([0,1,2,3,4].map(k=>(y+k*dy)*N+x+k*dx))}
const NR=RUNS.length,THRU=Array.from({length:CELLS},()=>[]);RUNS.forEach((r,i)=>r.forEach(c=>THRU[c].push(i)));
/* nine neurons watch each run: is it empty? do I hold at least 1, 2, 3, 4 of it with no enemy stone? does the enemy? */
const KIND=9,HID=NR*KIND,GAIN=6;
/* what one more stone in such a run is worth, for me and against me */
const VALUE={empty:2,mine:[12,300,6000,4e5],theirs:[6,120,700,4e4]};
const STEP=[VALUE.empty,...VALUE.mine.map((v,k)=>v-(k?VALUE.mine[k-1]:0)),...VALUE.theirs.map((v,k)=>v-(k?VALUE.theirs[k-1]:0))];
class Omok{constructor(){this.h=new Float64Array(HID);this.out=new Float64Array(CELLS);this.off=new Uint8Array(HID)}
  /* board: 0 empty, 1 my stone, 2 enemy stone. One pass: hidden neurons, then one score per point */
  think(b){const h=this.h;for(let i=0;i<NR;i++){let me=0,en=0;for(const c of RUNS[i]){if(b[c]===1)me++;else if(b[c]===2)en++}const o=i*KIND;h[o]=Math.tanh(GAIN*(.5-me-en));for(let k=1;k<5;k++){h[o+k]=Math.tanh(GAIN*(me-5*en-k+.5));h[o+4+k]=Math.tanh(GAIN*(en-5*me-k+.5))}}
    for(let j=0;j<HID;j++)if(this.off[j])h[j]=-1;
    for(let c=0;c<CELLS;c++){let s=0;for(const i of THRU[c])for(let k=0;k<KIND;k++)s+=STEP[k]*(h[i*KIND+k]+1)/2;this.out[c]=b[c]?-1e9:s}return this.out}
  best(rnd=Math.random){let m=-Infinity,L=[];for(let c=0;c<CELLS;c++){const v=this.out[c];if(v>m*1.0001+1e-9||m===-Infinity){if(v>m){m=v;L=[c]}}else if(Math.abs(v-m)<1e-6*Math.abs(m))L.push(c)}return L[Math.floor(rnd()*L.length)]}}
const wins=(b,c)=>{const p=b[c];return THRU[c].map(i=>RUNS[i]).find(r=>r.every(q=>b[q]===p))||null};
/*NET-END*/

const net=new Omok();let bd=new Array(CELLS).fill(0),log=[],turn=1,first='me',over=null,busy=0,score=[0,0,0],why=null,shown=null,firing=0,used=new Set(),hover=-1,token=0,noD=false,noA=false,sweep=1;
const human=()=>first!=='watch'&&(first==='me')===(turn===1),flip=(b,p)=>p===1?b.slice():b.map(v=>v?3-v:0),wait=ms=>new Promise(r=>setTimeout(r,calm?0:ms));
/* which neurons speak loudest for the chosen point */
function reason(c,b){let best=0,kind=0,run=null;used=new Set();for(const i of THRU[c]){for(let k=1;k<KIND;k++)if(net.h[i*KIND+k]>0){const top=k%4===0?4:k%4,v=(k<5?VALUE.mine:VALUE.theirs)[top-1];if(v>best){best=v;kind=k;run=RUNS[i]}}}
  for(const i of THRU[c])for(let k=0;k<KIND;k++)if(net.h[i*KIND+k]>0&&(kind===0||k===kind))used.add(i*KIND+k);return {c,kind,run:kind>1&&kind!==5?run:null,text:!log.length?0:kind===0?1:kind<5?kind+1:kind+1}}
async function reply(){const me=token;busy=1;say();shown=null;sweep=0;net.think(flip(bd,turn));firing=net.h.reduce((a,v)=>a+(v>0),0);const c=log.length?net.best():112;await wait(first==='watch'?420:650);if(me!==token)return;why=reason(c,bd);shown=net.out.slice();sweep=1;busy=0;place(c)}
function place(c){bd[c]=turn;log.push(c);const w=wins(bd,c);if(w){let run=w;over={run,who:turn};score[first==='watch'?2:human()?0:1]+=first==='watch'?0:1}else if(log.length===CELLS){over={run:null,who:0};if(first!=='watch')score[2]++}turn=3-turn;say();draw();if(!over&&!human())reply()}
function say(){$('msg').textContent=over?(over.who===0?TXT.draw:first==='watch'?(over.who===1?TXT.b:TXT.w):(first==='me')===(over.who===1)?TXT.won:TXT.lost):human()?TXT.yours:TXT.think;$('why').textContent=why?TXT.reason+TXT.why[why.text]:TXT.idle;$('tally').textContent=TXT.tally.replace('#',score[0]).replace('%',score[1]).replace('@',score[2]);$('undo').disabled=first==='watch'||log.length<2||!!busy;$('nread').textContent=TXT.on.replace('#',firing.toLocaleString());$('state').textContent='CoA: '+([noD&&TXT.offd,noA&&TXT.offa].filter(Boolean).join(' · ')||TXT.whole);$('state').style.color=noD||noA?'#c73f0c':'';[...$('who').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===first))}
function start(){token++;bd.fill(0);log=[];turn=1;over=why=shown=null;busy=0;used=new Set();net.think(bd);firing=net.h.reduce((a,v)=>a+(v>0),0);sweep=1;say();draw();if(!human())reply()}
$('new').onclick=start;$('who').onclick=e=>{if(e.target.dataset.k){first=e.target.dataset.k;start()}};
$('undo').onclick=()=>{if(busy||first==='watch'||log.length<2)return;if(over){if(over.who)score[(first==='me')===(over.who===1)?0:1]--;else score[2]--}token++;const wasMine=over&&((first==='me')===(over.who===1));for(let k=wasMine?1:2;k--;){bd[log.pop()]=0;turn=3-turn}over=why=shown=null;used=new Set();say();draw()};
function mute(){for(let j=0;j<HID;j++){const k=j%KIND;net.off[j]=(noD&&k>4)||(noA&&k>0&&k<5)?1:0}net.think(flip(bd,turn));firing=net.h.reduce((a,v)=>a+(v>0),0);say();draw()}
$('nod').onclick=()=>{noD=true;mute()};$('noa').onclick=()=>{noA=true;mute()};$('heal').onclick=()=>{noD=noA=false;mute()};$('heat').onchange=()=>draw();

/* ---- the board ---- */
const cv=$('board'),g=cv.getContext('2d'),step=()=>cv.width/N,XY=c=>[(c%N+.5)*step(),((c/N|0)+.5)*step()];
function draw(){if(!cv.clientWidth)return;fit(cv);const s=step(),W=cv.width;g.fillStyle='#f3efe6';g.fillRect(0,0,W,W);g.strokeStyle='#8d8676';g.lineWidth=Math.max(1,s*.025);g.beginPath();for(let i=0;i<N;i++){const p=(i+.5)*s;g.moveTo(s/2,p);g.lineTo(W-s/2,p);g.moveTo(p,s/2);g.lineTo(p,W-s/2)}g.stroke();g.fillStyle='#6f6959';for(const y of [3,7,11])for(const x of [3,7,11]){g.beginPath();g.arc((x+.5)*s,(y+.5)*s,s*.085,0,7);g.fill()}
  if($('heat').checked&&shown&&!over){let m=0;shown.forEach((v,c)=>{if(!bd[c]&&v>m)m=v});const last=shown[log[log.length-1]]||0;m=Math.max(m,last);shown.forEach((v,c)=>{if(bd[c]||v<=0)return;const q=Math.log(1+v)/Math.log(1+m);if(q<.35)return;const [x,y]=XY(c);g.fillStyle=`rgba(240,86,29,${.1+.5*(q-.35)/.65})`;g.beginPath();g.arc(x,y,s*(.08+.26*(q-.35)/.65),0,7);g.fill()})}
  const run=over?over.run:why&&why.run;const bar=(r,c,w)=>{const a=XY(r[0]),b=XY(r[4]);g.strokeStyle=c;g.lineWidth=s*w;g.lineCap='round';g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()};if(run)bar(run,over||why.kind<5?'#f0561d66':'#1f5f9f55',.8);
  bd.forEach((v,c)=>{if(!v)return;const [x,y]=XY(c),r=s*.43;g.fillStyle='#00000026';g.beginPath();g.arc(x+s*.03,y+s*.06,r,0,7);g.fill();const q=g.createRadialGradient(x-r*.35,y-r*.4,r*.08,x,y,r);if(v===1){q.addColorStop(0,'#6a6e76');q.addColorStop(1,INK)}else{q.addColorStop(0,'#fff');q.addColorStop(1,'#dfe2e6')}g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,7);g.fill();if(v===2){g.strokeStyle='#9aa1ab';g.lineWidth=Math.max(1,s*.02);g.stroke()}});
  if(log.length){const [x,y]=XY(log[log.length-1]);g.fillStyle=HOT;g.beginPath();g.arc(x,y,s*.11,0,7);g.fill()}
  if(hover>=0&&!bd[hover]&&human()&&!over&&!busy){const [x,y]=XY(hover);g.globalAlpha=.45;g.fillStyle=turn===1?INK:'#fff';g.beginPath();g.arc(x,y,s*.43,0,7);g.fill();g.globalAlpha=1}
  brain()}
const cell=e=>{const b=cv.getBoundingClientRect(),x=Math.floor((e.clientX-b.left)/b.width*N),y=Math.floor((e.clientY-b.top)/b.height*N);return x<0||y<0||x>=N||y>=N?-1:y*N+x};
cv.addEventListener('pointermove',e=>{const h=e.pointerType==='touch'?-1:cell(e);if(h!==hover){hover=h;draw()}});cv.addEventListener('pointerleave',()=>{hover=-1;draw()});
cv.addEventListener('click',e=>{const c=cell(e);if(c<0||bd[c]||over||busy||!human())return;hover=-1;why=null;shown=null;used=new Set();place(c)});

/* ---- 5,148 neurons in nine groups ---- */
const nv=$('net'),n=nv.getContext('2d');
function brain(){if(!nv.clientWidth)return;const r=fit(nv),w=nv.width/r,H=nv.height/r,lab=w>440?84:66,row=H/KIND;let z=7;while(Math.ceil(NR/Math.floor((w-lab)/z))*z>row-7)z-=.25;const cols=Math.floor((w-lab)/z),d=z>5?1:.7;n.setTransform(r,0,0,r,0,0);n.clearRect(0,0,w,H);n.font='14px system-ui,sans-serif';n.textBaseline='middle';
  for(let k=0;k<KIND;k++){const y=k*row+3,rows=Math.ceil(NR/cols);n.fillStyle='#454a52';n.fillText(TXT.group[k],0,y+rows*z/2);for(let i=0;i<NR;i++){const j=i*KIND+k,on=net.h[j]>0,hot=used.has(j);n.fillStyle=hot?HOT:net.off[j]?'#c3c9d1':on?BLUE:'#e4e8ed';const X=lab+(i%cols)*z,Y=y+(i/cols|0)*z,q=hot&&z<6?1:0;n.fillRect(X-q,Y-q,z-d+2*q,z-d+2*q)}}}
new ResizeObserver(draw).observe(cv);start();
window.PLAY={get s(){return {stones:log.length,over:over&&over.who,score,firing,why:why&&why.text,turn,busy}},bd,THRU,RUNS};
}
