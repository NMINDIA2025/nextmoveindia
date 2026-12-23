/* Cartoon skit renderer. node render_skit.cjs --skit skit01 --dir outdir [--out reel.mp4]
   Needs outdir/timeline.json + track.wav from synth.py. Original characters: Coach Riya (teacher) and Aarav (student). */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const skit = JSON.parse(fs.readFileSync(path.join(__dirname, 'skits.json'), 'utf8')).find(s => s.id === arg('skit'));
const dir = arg('dir'), OUT = arg('out', path.join(dir, 'reel.mp4'));
const TL = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8'));
const FPS = 30, W = 1080, H = 1920;
const programs = [['3-5', 'Tiny Talkers Phonics Club'], ['6-8', 'Smart Speakers Story World'], ['9-12', 'Young Leaders Academy'], ['13-17', 'Elite Anchors & Influencers']];

const char = (id, o) => `
<g id="${id}">
  <ellipse cx="0" cy="332" rx="190" ry="22" fill="#000" opacity=".28"/>
  <g class="body">
    ${o.back || ''}
    <g class="armL" transform="translate(-100 120)"><rect x="-30" y="-10" width="58" height="190" rx="29" fill="url(#${id}sh)"/><circle cx="-2" cy="190" r="31" fill="url(#${id}sk)"/></g>
    <path d="M-124 340 Q-136 130 -82 82 L82 82 Q136 130 124 340 Z" fill="url(#${id}sh)"/>
    <path d="M-70 120 Q-60 220 -76 330 M70 120 Q60 220 76 330 M-10 150 Q0 240 -4 335" stroke="#000" stroke-opacity=".12" stroke-width="7" fill="none" stroke-linecap="round"/>
    ${o.detail || ''}
    <rect x="-34" y="36" width="68" height="64" rx="26" fill="url(#${id}sk)"/><ellipse cx="0" cy="84" rx="60" ry="16" fill="#000" opacity=".16"/>
    <g class="armR" transform="translate(100 120)"><rect x="-28" y="-10" width="58" height="190" rx="29" fill="url(#${id}sh)"/><circle cx="2" cy="190" r="31" fill="url(#${id}sk)"/></g>
  </g>
  <g class="head">
    ${o.hairBack || ''}
    <ellipse cx="${-o.hr + 4}" cy="-26" rx="17" ry="24" fill="url(#${id}sk)"/><ellipse cx="${o.hr - 4}" cy="-26" rx="17" ry="24" fill="url(#${id}sk)"/>
    <ellipse cx="0" cy="-40" rx="${o.hr}" ry="${o.hr * 1.03}" fill="url(#${id}sk)"/>
    <path d="M${-o.hr + 14} 10 Q0 ${o.hr * 0.55} ${o.hr - 14} 10 Q0 ${o.hr * 0.4} ${-o.hr + 14} 10Z" fill="#000" opacity=".07"/>
    ${o.hairFront}
    <ellipse cx="-56" cy="-14" rx="22" ry="15" fill="#E56B6F" opacity=".32"/><ellipse cx="56" cy="-14" rx="22" ry="15" fill="#E56B6F" opacity=".32"/>
    <g class="eyeL" transform="translate(-44 -48)"><ellipse rx="20" ry="24" fill="#fff"/><circle class="pup" r="12" fill="#3B2415"/><circle class="pup2" r="6" fill="#0D0D14"/><circle class="shine" cx="4" cy="-5" r="4" fill="#fff"/><path d="M-22 -8 Q0 -34 22 -8" stroke="#1A100A" stroke-width="3.5" fill="none" stroke-linecap="round"/>${o.lash ? '<path d="M-22 -8 L-30 -16 M22 -8 L30 -16" stroke="#1A100A" stroke-width="4" stroke-linecap="round"/>' : ''}</g>
    <g class="eyeR" transform="translate(44 -48)"><ellipse rx="20" ry="24" fill="#fff"/><circle class="pup" r="12" fill="#3B2415"/><circle class="pup2" r="6" fill="#0D0D14"/><circle class="shine" cx="4" cy="-5" r="4" fill="#fff"/><path d="M-22 -8 Q0 -34 22 -8" stroke="#1A100A" stroke-width="3.5" fill="none" stroke-linecap="round"/>${o.lash ? '<path d="M-22 -8 L-30 -16 M22 -8 L30 -16" stroke="#1A100A" stroke-width="4" stroke-linecap="round"/>' : ''}</g>
    <rect class="browL" x="-72" y="-90" width="54" height="9" rx="4.5" fill="${o.brow}"/><rect class="browR" x="18" y="-90" width="54" height="9" rx="4.5" fill="${o.brow}"/>
    <path d="M-7 -22 Q0 -10 8 -22" stroke="#B8765C" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="0" cy="-17" rx="12" ry="5" fill="#000" opacity=".07"/>
    <g class="mouth" transform="translate(0 16)"><ellipse class="mo" rx="26" ry="6" fill="#4A1010"/><rect class="teeth" x="-18" y="-6" width="36" height="8" rx="3" fill="#fff"/><ellipse class="mt" cx="0" cy="6" rx="14" ry="5" fill="#E8636B"/></g>
    <path class="lip" d="M-28 16 Q0 24 28 16" stroke="#B84A55" stroke-width="4" fill="none" stroke-linecap="round" transform="translate(0 4)"/>
    ${o.face || ''}
    <path class="sweat" d="M-92 -86 Q-80 -62 -92 -52 Q-104 -62 -92 -86Z" fill="#8FD3FF" opacity="0"/>
  </g>
</g>`;
const defs = (id, skin, skinD, shirt, shirtD) => `<radialGradient id="${id}sk" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="${skin}"/><stop offset="1" stop-color="${skinD}"/></radialGradient><linearGradient id="${id}sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shirt}"/><stop offset="1" stop-color="${shirtD}"/></linearGradient>`;
const RIYA = char('riya', { hr: 100, brow: '#1E1410', lash: true,
  hairBack: '<circle cx="0" cy="-172" r="46" fill="url(#hairR)"/><ellipse cx="0" cy="-40" rx="110" ry="114" fill="url(#hairR)"/><path d="M-44 -172 Q0 -200 44 -172" stroke="#fff" stroke-opacity=".25" stroke-width="6" fill="none"/>',
  hairFront: '<path d="M-102 -50 Q-98 -154 0 -150 Q98 -154 102 -50 Q62 -114 0 -110 Q-62 -114 -102 -50Z" fill="url(#hairR)"/><path d="M-50 -128 Q-10 -140 30 -128" stroke="#fff" stroke-opacity=".3" stroke-width="6" fill="none" stroke-linecap="round"/>',
  face: '<circle cx="0" cy="-92" r="7" fill="#F5BC42"/>',
  detail: '<path d="M-62 84 Q0 156 62 84" stroke="#F5BC42" stroke-width="13" fill="none"/><path d="M-62 84 Q0 156 62 84" stroke="#fff" stroke-opacity=".3" stroke-width="3" fill="none" stroke-dasharray="3 14"/><circle cx="0" cy="150" r="9" fill="#F5BC42"/>' });
const AARAV = char('aarav', { hr: 112, brow: '#1E1410', lash: false,
  hairBack: '', hairFront: '<path d="M-114 -56 Q-112 -176 0 -166 Q112 -176 114 -56 Q72 -122 10 -114 Q-50 -126 -114 -56Z" fill="url(#hairA)"/><path d="M-60 -140 Q-10 -158 50 -138" stroke="#fff" stroke-opacity=".25" stroke-width="7" fill="none" stroke-linecap="round"/>',
  detail: '<rect x="-30" y="84" width="60" height="30" rx="8" fill="#F5BC42"/><path d="M-92 100 L-72 336" stroke="#E87524" stroke-width="15"/><path d="M92 100 L72 336" stroke="#E87524" stroke-width="15"/><rect x="-24" y="190" width="48" height="40" rx="8" fill="#101D35" opacity=".35"/>' });

const OV = !!process.env.OVERLAY;
const html = `<!doctype html><meta charset="utf-8"><style>${OV ? '#scene{display:none!important}html,body{background:transparent!important}' : ''}
*{margin:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:Inter,'Arial Black',Arial,sans-serif;background:#0B1426}
#scene{position:absolute;inset:0}
#hook{position:absolute;left:50px;right:50px;top:240px;text-align:center;color:#FFF8EC;font-weight:900;font-size:80px;line-height:1.1;background:rgba(16,29,53,.82);border-radius:40px;padding:34px 30px 40px;box-shadow:0 14px 40px rgba(0,0,0,.5);z-index:3}
#hook b{color:#F5BC42}
#title{position:absolute;left:50%;transform:translateX(-50%);top:215px;white-space:nowrap;text-align:center;color:#F5BC42;background:rgba(16,29,53,.88);border-radius:30px;padding:12px 30px;font-weight:900;font-size:36px;letter-spacing:4px;z-index:3}
#cap{position:absolute;left:0;right:0;top:1445px;display:flex;justify-content:center;z-index:3}
#cap div{background:#E87524;color:#FFF8EC;border-radius:36px;padding:20px 38px 24px;font-size:58px;font-weight:900;line-height:1.12;text-align:center;max-width:960px;box-shadow:0 10px 30px rgba(0,0,0,.4)}
#cap span.on{color:#101D35;background:#F5BC42;border-radius:12px;padding:0 8px}
#vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 55%,rgba(0,0,0,.55) 100%);z-index:2;pointer-events:none}
#rib{position:absolute;top:0;right:70px;width:150px;height:210px;background:#101D35;clip-path:polygon(0 0,100% 0,100% 100%,50% 86%,0 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:26px;z-index:5}
#rib b{color:#FFF8EC;font-size:27px;line-height:1.05;letter-spacing:1px;text-align:center;font-weight:900}#rib i{color:#F5BC42;font-style:normal;font-size:27px;font-weight:900;letter-spacing:1px}
#rib .dot{width:34px;height:34px;border-radius:50%;background:#E87524;margin-bottom:10px;display:flex;align-items:center;justify-content:center;color:#FFF8EC;font-size:22px;font-weight:900}
#take,#end{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:44px;color:#FFF8EC;text-align:center;padding:0 70px;z-index:4}
#take{background:rgba(16,29,53,.9)}#take .k{font-size:44px;color:#F5BC42;font-weight:800;letter-spacing:5px}#take .t{font-size:104px;font-weight:900;line-height:1.08}#take .t i{font-style:normal;color:#F5BC42}
#end{background:#101D35}#end .brand{font-size:92px;font-weight:900}#end .brand i{color:#F5BC42;font-style:normal}#end .pl{font-size:50px;font-weight:800;line-height:1.2;color:#FFF8EC;max-width:900px}#end .tag{font-size:46px;color:#F5BC42;font-weight:800}
#end .pill{white-space:nowrap;background:#E87524;font-size:54px;font-weight:900;padding:26px 54px;border-radius:60px}#end .site{font-size:52px;font-weight:800}
#end .row{display:flex;gap:20px;align-items:center;font-size:42px;font-weight:800;background:rgba(255,248,236,.08);padding:12px 26px;border-radius:20px;width:100%;text-align:left}#end .row b{color:#F5BC42;min-width:150px}
#bar{position:absolute;left:0;bottom:0;height:10px;background:#F5BC42;z-index:6}
</style><body>
<svg id="scene" viewBox="0 0 ${W} ${H}"><defs>
 <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop id="w0" offset="0" stop-color="#1B3160"/><stop id="w1" offset="1" stop-color="#0E1B38"/></linearGradient>
 <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop id="f0" offset="0" stop-color="#6B4423"/><stop id="f1" offset="1" stop-color="#2B1A0D"/></linearGradient>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6EC1F2"/><stop offset="1" stop-color="#FDE7B0"/></linearGradient>
 <radialGradient id="sun" cx=".7" cy=".3" r=".7"><stop offset="0" stop-color="#FFF3C0" stop-opacity=".95"/><stop offset="1" stop-color="#FFF3C0" stop-opacity="0"/></radialGradient>
 <linearGradient id="hairR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A2418"/><stop offset="1" stop-color="#120A06"/></linearGradient>
 <linearGradient id="hairA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2E1D14"/><stop offset="1" stop-color="#0E0805"/></linearGradient>
 ${defs('riya', '#F2C09A', '#D99A72', '#F58A3A', '#C95A12')}${defs('aarav', '#E6AE86', '#C98A62', '#3C64B4', '#1D3A78')}
 <filter id="blur"><feGaussianBlur stdDeviation="6"/></filter></defs>
 <g id="cam">
  <rect x="-700" y="0" width="${W + 1400}" height="1300" fill="url(#wall)"/>
  <g filter="url(#blur)"><rect x="60" y="250" width="380" height="360" rx="20" fill="url(#sky)" stroke="#F5BC42" stroke-width="10"/><rect x="60" y="250" width="380" height="360" rx="20" fill="url(#sun)"/><path d="M250 250V610M60 430H440" stroke="#F5BC42" stroke-width="8"/><ellipse cx="170" cy="340" rx="60" ry="22" fill="#fff" opacity=".8"/><ellipse cx="330" cy="500" rx="70" ry="24" fill="#fff" opacity=".7"/></g>
  <rect x="640" y="300" width="360" height="240" rx="14" fill="#0E3B2E" stroke="#C48A4A" stroke-width="14"/><text x="680" y="492" font-size="46" font-weight="900" fill="#FFF8EC" font-family="Inter,Arial" id="boardT">Speak up!</text><path d="M680 512 Q760 500 860 514" stroke="#F5BC42" stroke-width="7" fill="none"/><rect x="660" y="540" width="320" height="12" rx="6" fill="#C48A4A"/>
  <rect x="-30" y="720" width="250" height="14" rx="7" fill="#7A4B22"/><rect x="0" y="650" width="22" height="70" fill="#E87524"/><rect x="26" y="660" width="20" height="60" fill="#F5BC42"/><rect x="50" y="640" width="24" height="80" fill="#4B7BE5"/><rect x="78" y="668" width="18" height="52" fill="#E85D75"/>
  <g transform="translate(980 770)"><path d="M0 0 Q-60 -80 -20 -170 Q10 -90 0 0 M0 0 Q60 -90 40 -190 Q-10 -90 0 0 M0 0 Q0 -120 10 -210 Q-4 -100 0 0" fill="#2E9E5B"/><path d="M-34 0H34L24 80H-24Z" fill="#E87524"/></g>
  <rect x="-700" y="1290" width="${W + 1400}" height="700" fill="url(#floor)"/><rect x="-700" y="1282" width="${W + 1400}" height="14" fill="#E87524"/>
  <path d="M-700 1400H${W + 700}M-700 1520H${W + 700}M-700 1650H${W + 700}" stroke="#000" stroke-opacity=".25" stroke-width="3"/>
  <circle id="d1" cx="120" cy="320" r="10" fill="#F5BC42" opacity=".5"/><circle id="d2" cx="960" cy="1000" r="14" fill="#E87524" opacity=".4"/><circle id="d3" cx="540" cy="460" r="8" fill="#FFF8EC" opacity=".3"/>
  <g id="riyaW" transform="translate(330 880) scale(1.55)">${RIYA}</g><g id="aaravW" transform="translate(790 950) scale(1.2)">${AARAV}</g>
  <g id="fx"></g>
 </g>
</svg>
<div id="vig"></div><div id="rib"><div class="dot">N</div><b>NEXT MOVE</b><i>INDIA</i></div>
<div id="title"></div><div id="hook"></div><div id="cap"></div><div id="take"></div><div id="end"></div><div id="bar"></div>
<script>
const TL=${JSON.stringify(TL)},SK=${JSON.stringify(skit)},PROG=${JSON.stringify(programs)};
const $=s=>document.querySelector(s),ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
const els={riya:$('#riyaW'),aarav:$('#aaravW')},base={riya:[330,880,1.55],aarav:[790,950,1.2]},focus={riya:[330,880],aarav:[790,930]};
const esc=s=>s.replace(/&/g,'&amp;');
function hookHtml(h){const w=h.split(' ');return w.map((x,i)=>/^(POV:|silent|umm|ONE)/i.test(x)||i===w.length-1?'<b>'+x+'</b>':x).join(' ');}
$('#hook').innerHTML=hookHtml(SK.hook);$('#title').textContent=(SK.series||'SPEAK LIKE A PRO');
const TH={class:['#1B3160','#0E1B38','#6B4423','#2B1A0D'],home:['#9A6B45','#5A3922','#B98458','#6A4528'],stage:['#4A2380','#160A30','#3A2416','#0F0804']}[SK.theme||'class'];
['w0','w1','f0','f1'].forEach((id,i)=>document.getElementById(id).setAttribute('stop-color',TH[i]));
if(SK.board)document.getElementById('boardT').textContent=SK.board;
function pose(id,t,speaking,env,mood,lookAt,lineT){
  const g=els[id],b=base[id],c=g.querySelector('.head'),m=g.querySelector('.mo'),mt=g.querySelector('.mt'),te=g.querySelector('.teeth');
  const bob=Math.sin(t*2.4+(id==='riya'?0:1.7))*5,sc=b[2]*(speaking?1.03+0.02*env:1);
  g.setAttribute('transform','translate('+b[0]+' '+(b[1]+bob-(speaking?10*env:0))+') scale('+sc+')');
  const open=speaking?Math.max(0.1,env):0.06;m.setAttribute('ry',(5+open*32).toFixed(1));m.setAttribute('rx',(24+open*10).toFixed(1));mt.style.opacity=open>0.45?1:0;te.style.opacity=open>0.3?1:0;
  const blink=(Math.floor(t*1000+(id==='riya'?0:700))%3300)<130?0.12:1;g.querySelectorAll('.eyeL ellipse,.eyeR ellipse').forEach(e=>e.setAttribute('transform','scale(1 '+blink+')'));
  g.querySelectorAll('.pup,.pup2,.shine').forEach(p=>p.style.display=blink<1?'none':'');
  const dx=lookAt*8;g.querySelectorAll('.pup,.pup2').forEach(p=>p.setAttribute('cx',dx));
  const worried=mood==='worried';g.querySelector('.browL').setAttribute('transform','rotate('+(worried?-16:0)+' -44 -86) translate(0 '+(worried?-8:(-4-(speaking?5*env:0)))+')');
  g.querySelector('.browR').setAttribute('transform','rotate('+(worried?16:0)+' 44 -86) translate(0 '+(worried?-8:(-4-(speaking?5*env:0)))+')');
  c.setAttribute('transform','rotate('+(Math.sin(t*1.7)*1.6+(speaking?Math.sin(t*9)*2.2*env:0))+' 0 60)');
  // gestures: the speaker raises and waves a hand with the voice; the listener's arms rest
  const aR=g.querySelector('.armR'),aL=g.querySelector('.armL');
  const gest=speaking?(-26-20*env+Math.sin(t*7)*8):0, rest=Math.sin(t*2+1)*2;
  aR.setAttribute('transform','translate(100 120) rotate('+(id==='riya'?gest:(speaking&&worried?-70+Math.sin(t*12)*5:(speaking?gest*0.6:rest)))+' 0 0)');
  aL.setAttribute('transform','translate(-100 120) rotate('+(speaking&&id==='riya'&&env>0.55?12+Math.sin(t*5)*6:rest)+' 0 0)');
  const sw=g.querySelector('.sweat');sw.setAttribute('opacity',worried&&speaking?0.9:0);sw.setAttribute('transform','translate(0 '+((t*40)%14)+')');
}
function fx(t){
  let s='';
  const L=TL.lines;
  // sparkles after a happy line ends, confetti on the takeaway
  L.forEach(l=>{if(l.who==='aarav'&&l.mood==='happy'&&t>l.start+l.dur-0.3&&t<l.start+l.dur+1.2){const p=(t-(l.start+l.dur-0.3))/1.5;
    for(let i=0;i<7;i++){const a=i*0.9+1,r=60+p*150;s+='<text x="'+(790+Math.cos(a)*r)+'" y="'+(760+Math.sin(a)*r*0.7-p*40)+'" font-size="'+(46-p*26)+'" fill="#F5BC42" opacity="'+(1-p)+'">★</text>';}}});
  const q=t-TL.takeStart;
  if(q>-0.2&&q<1.8){const p=Math.max(0,(q+0.2)/2);for(let i=0;i<26;i++){const x=(i*83)%1080,y=-40+p*1900*(0.5+((i*37)%10)/14),c=['#F5BC42','#E87524','#FFF8EC','#4B7BE5'][i%4];s+='<rect x="'+x+'" y="'+y+'" width="16" height="26" fill="'+c+'" transform="rotate('+(p*400+i*30)+' '+x+' '+y+')"/>';}}
  $('#fx').innerHTML=s;
}
let camS=1,camX=540,camY=960;
window.draw=function(t){
  const total=TL.total;$('#bar').style.width=(t/total*100)+'%';
  const L=TL.lines.find(l=>t>=l.start&&t<l.start+l.dur+0.18);
  const idx=TL.lines.reduce((a,l,i)=>t>=l.start?i:a,-1);
  const inSkit=t<TL.takeStart,hookOn=t<TL.hook;
  $('#hook').style.display=hookOn?'block':'none';$('#hook').style.transform='scale('+(0.85+0.15*ease(t/0.35))+')';
  $('#title').style.display=!hookOn&&inSkit?'block':'none';
  // camera: wide on the hook, then push in on whoever is speaking with a slow drift
  const target=i=>{if(i<0||t>=TL.takeStart)return[1,540,960];const l=TL.lines[i],f=focus[l.who];return[1.15,f[0]*0.55+540*0.45,f[1]*0.5+960*0.5];};
  const cur=target(idx),prev=target(idx-1),st=idx>=0?TL.lines[idx].start:0,p=ease((t-st)/0.5);
  let S=prev[0]+(cur[0]-prev[0])*p,X=prev[1]+(cur[1]-prev[1])*p,Y=prev[2]+(cur[2]-prev[2])*p;
  if(t<TL.takeStart&&idx>=0)S*=1+0.02*Math.min(1,(t-st)/Math.max(0.5,TL.lines[idx].dur));
  const tx=540-X*S,ty=900-Y*S;$('#cam').setAttribute('transform','translate('+tx.toFixed(1)+' '+ty.toFixed(1)+') scale('+S.toFixed(4)+')');
  ['riya','aarav'].forEach(id=>{
    const sp=L&&L.who===id;let env=0;
    if(sp){const f=Math.floor((t-L.start)*30);env=(L.env[Math.max(0,Math.min(L.env.length-1,f))]||0);}
    pose(id,t,sp,env,sp?L.mood:(L?L.mood:'happy'),sp?0:(id==='riya'?1:-1));
  });
  fx(t);
  const capEl=$('#cap');
  if(L&&inSkit&&!hookOn){const ws=L.text.split(' '),pp=(t-L.start)/L.dur,k=Math.min(ws.length-1,Math.floor(pp*ws.length));
    capEl.innerHTML='<div>'+ws.map((w,i)=>i===k?'<span class="on">'+esc(w)+'</span>':'<span>'+esc(w)+'</span>').join(' ')+'</div>';capEl.style.display='flex';}else capEl.style.display='none';
  const take=$('#take'),end=$('#end');
  if(t>=TL.takeStart&&t<TL.takeStart+TL.takeDur){take.style.display='flex';take.style.opacity=ease((t-TL.takeStart)/0.3);
    const w=SK.takeaway.split(' ');take.innerHTML='<div class="k">REMEMBER</div><div class="t">'+w.map((x,i)=>/^[A-Z]{3,}|ONE|UMM|pause/.test(x)?'<i>'+x+'</i>':x).join(' ')+'</div>';}else take.style.display='none';
  const es=TL.takeStart+TL.takeDur;
  if(t>=es){end.style.display='flex';end.style.opacity=ease((t-es)/0.35);const pu=1+0.04*Math.sin((t-es)*9);
    end.innerHTML='<div class="brand">Next Move <i>India</i></div><div class="pl">'+esc(SK.parentLine||'')+'</div><div class="tag">Learn. Express. Communicate.</div>'+PROG.map(r=>'<div class="row"><b>Ages '+r[0]+'</b><span>'+esc(r[1])+'</span></div>').join('')+'<div class="pill" style="transform:scale('+pu+')">Book a free demo class</div><div class="site">nextmoveindia.org</div>';}else end.style.display='none';
};
</script>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(html); await page.waitForTimeout(300);
  if (process.env.SNAP) { for (const t of process.env.SNAP.split(',')) { await page.evaluate(x => window.draw(x), +t); await page.screenshot({ path: path.join(dir, 'snap_' + t + '.png') }); } await browser.close(); return; }
  const n = Math.ceil(TL.total * FPS);
  const fx3 = process.env.FPS3D || '15';
  const ffArgs = OV
    ? ['-y', '-loglevel', process.env.FFLOG || 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-framerate', fx3, '-i', path.join(dir, 'f3d', 'f_%04d.png'), '-i', path.join(dir, 'track.wav'),
        '-filter_complex', `[1:v]scale=1080:1920:flags=lanczos,fps=${FPS},tpad=stop_mode=clone:stop_duration=30,eq=saturation=1.08:contrast=1.04,trim=duration=${TL.total},setpts=PTS-STARTPTS[bg];[bg][0:v]overlay=format=auto,format=yuv420p[v]`,
        '-map', '[v]', '-map', '2:a', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100', '-t', String(TL.total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', OUT]
    : null;
  const ff = spawn('ffmpeg', ffArgs || ['-y', '-loglevel', process.env.FFLOG || 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', path.join(dir, 'track.wav'),
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100', '-map', '0:v', '-map', '1:a', '-t', String(TL.total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.draw(t), i / FPS);
    const buf = OV ? await page.screenshot({ type: 'png', omitBackground: true }) : await page.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
  console.log('done', OUT, TL.total.toFixed(1) + 's');
})();
