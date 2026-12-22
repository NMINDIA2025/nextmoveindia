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
  <g class="body">
    ${o.back || ''}
    <path d="M-120 330 Q-130 120 -80 80 L80 80 Q130 120 120 330 Z" fill="${o.shirt}"/>
    ${o.detail || ''}
    <rect x="-34" y="40" width="68" height="60" rx="26" fill="${o.skin}"/>
    <rect x="-150" y="110" width="56" height="190" rx="28" fill="${o.shirt}" transform="rotate(8 -122 110)"/>
    <rect x="94" y="110" width="56" height="190" rx="28" fill="${o.shirt}" transform="rotate(-8 122 110)"/>
    <circle cx="-136" cy="312" r="30" fill="${o.skin}"/><circle cx="136" cy="312" r="30" fill="${o.skin}"/>
  </g>
  <g class="head">
    ${o.hairBack || ''}
    <ellipse cx="0" cy="-40" rx="${o.hr}" ry="${o.hr * 1.02}" fill="${o.skin}"/>
    <ellipse cx="${-o.hr + 6}" cy="-30" rx="16" ry="22" fill="${o.skin}"/><ellipse cx="${o.hr - 6}" cy="-30" rx="16" ry="22" fill="${o.skin}"/>
    ${o.hairFront}
    <circle cx="-52" cy="-18" r="20" fill="#E9967A" opacity=".35"/><circle cx="52" cy="-18" r="20" fill="#E9967A" opacity=".35"/>
    <g class="eyeL" transform="translate(-44 -48)"><ellipse rx="19" ry="23" fill="#fff"/><circle class="pup" r="10" fill="#1B1B2F"/><circle class="shine" cx="3" cy="-4" r="3" fill="#fff"/></g>
    <g class="eyeR" transform="translate(44 -48)"><ellipse rx="19" ry="23" fill="#fff"/><circle class="pup" r="10" fill="#1B1B2F"/><circle class="shine" cx="3" cy="-4" r="3" fill="#fff"/></g>
    <rect class="browL" x="-70" y="-86" width="52" height="8" rx="4" fill="#2A1A12"/><rect class="browR" x="18" y="-86" width="52" height="8" rx="4" fill="#2A1A12"/>
    <path d="M-5 -22 Q0 -14 5 -22" stroke="#C9856B" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g class="mouth" transform="translate(0 12)"><ellipse class="mo" rx="26" ry="6" fill="#5A1A1A"/><ellipse class="mt" cx="0" cy="4" rx="14" ry="4" fill="#E86A6A"/></g>
    ${o.face || ''}
  </g>
</g>`;
const RIYA = char('riya', { skin: '#E8B08A', shirt: '#E87524', hr: 100,
  hairBack: '<circle cx="0" cy="-168" r="44" fill="#1E1410"/><ellipse cx="0" cy="-40" rx="108" ry="112" fill="#1E1410"/>',
  hairFront: '<path d="M-100 -50 Q-96 -150 0 -146 Q96 -150 100 -50 Q60 -112 0 -108 Q-60 -112 -100 -50Z" fill="#1E1410"/>',
  face: '<circle cx="0" cy="-88" r="7" fill="#F5BC42"/>',
  detail: '<path d="M-60 80 Q0 150 60 80" stroke="#F5BC42" stroke-width="12" fill="none"/><path d="M-120 330 L-120 250 L120 250 L120 330Z" fill="#101D35" opacity=".0"/>' });
const AARAV = char('aarav', { skin: '#D9A07A', shirt: '#2B4C8C', hr: 112,
  hairBack: '', hairFront: '<path d="M-112 -56 Q-110 -170 0 -160 Q110 -170 112 -56 Q70 -118 10 -110 Q-50 -122 -112 -56Z" fill="#1E1410"/>',
  detail: '<rect x="-30" y="84" width="60" height="30" rx="8" fill="#F5BC42"/><path d="M-90 100 L-70 330" stroke="#E87524" stroke-width="14"/><path d="M90 100 L70 330" stroke="#E87524" stroke-width="14"/>' });

const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:Inter,'Arial Black',Arial,sans-serif;background:#101D35}
#bg{position:absolute;inset:0}
.layer{position:absolute;inset:0}
#hook{position:absolute;left:60px;right:60px;top:250px;text-align:center;color:#FFF8EC;font-weight:900;font-size:84px;line-height:1.08;text-shadow:0 8px 28px rgba(0,0,0,.5)}
#hook b{color:#F5BC42}
#title{position:absolute;left:60px;right:60px;top:200px;text-align:center;color:#F5BC42;font-weight:900;font-size:40px;letter-spacing:4px}
#cap{position:absolute;left:0;right:0;top:1445px;display:flex;justify-content:center}
#cap div{background:#E87524;color:#FFF8EC;border-radius:36px;padding:20px 38px 24px;font-size:58px;font-weight:900;line-height:1.12;text-align:center;max-width:960px;box-shadow:0 10px 30px rgba(0,0,0,.4)}
#cap span.on{color:#101D35;background:#F5BC42;border-radius:12px;padding:0 8px}
#rib{position:absolute;top:0;right:70px;width:150px;height:210px;background:#101D35;clip-path:polygon(0 0,100% 0,100% 100%,50% 86%,0 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:26px;border-bottom:0;z-index:5}
#rib b{color:#FFF8EC;font-size:27px;line-height:1.05;letter-spacing:1px;text-align:center;font-weight:900}#rib i{color:#F5BC42;font-style:normal;font-size:27px;font-weight:900;letter-spacing:1px}
#rib .dot{width:34px;height:34px;border-radius:50%;background:#E87524;margin-bottom:10px;display:flex;align-items:center;justify-content:center;color:#FFF8EC;font-size:22px;font-weight:900}
#take,#end{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:44px;color:#FFF8EC;text-align:center;padding:0 70px;z-index:4}
#take{background:rgba(16,29,53,.94)}#take .k{font-size:44px;color:#F5BC42;font-weight:800;letter-spacing:5px}#take .t{font-size:104px;font-weight:900;line-height:1.08}#take .t i{font-style:normal;color:#F5BC42}
#end{background:#101D35}#end .brand{font-size:92px;font-weight:900}#end .brand i{color:#F5BC42;font-style:normal}#end .tag{font-size:46px;color:#F5BC42;font-weight:800}
#end .pill{white-space:nowrap;background:#E87524;font-size:54px;font-weight:900;padding:26px 54px;border-radius:60px}#end .site{font-size:52px;font-weight:800}
#end .row{display:flex;gap:20px;align-items:center;font-size:42px;font-weight:800;background:rgba(255,248,236,.08);padding:12px 26px;border-radius:20px;width:100%;text-align:left}#end .row b{color:#F5BC42;min-width:150px}
#bar{position:absolute;left:0;bottom:0;height:10px;background:#F5BC42;z-index:6}
</style><body>
<svg id="bg" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16294D"/><stop offset="1" stop-color="#0B1426"/></linearGradient></defs>
 <rect width="${W}" height="${H}" fill="url(#g)"/>
 <g transform="translate(0 -150)"><rect x="90" y="520" width="360" height="330" rx="18" fill="#1F3A6E" stroke="#F5BC42" stroke-width="8"/><path d="M270 520V850M90 685H450" stroke="#F5BC42" stroke-width="6"/>
 <rect x="650" y="540" width="340" height="230" rx="14" fill="#0E3B2E" stroke="#C48A4A" stroke-width="12"/><text x="690" y="640" font-size="46" font-weight="900" fill="#FFF8EC" font-family="Inter,Arial">Speak up!</text><path d="M690 690 Q760 660 840 690" stroke="#F5BC42" stroke-width="6" fill="none"/></g>
 <rect x="0" y="1290" width="${W}" height="630" fill="#0A1222"/><rect x="0" y="1280" width="${W}" height="14" fill="#E87524"/>
 <circle id="d1" cx="120" cy="320" r="10" fill="#F5BC42" opacity=".5"/><circle id="d2" cx="960" cy="1000" r="14" fill="#E87524" opacity=".4"/><circle id="d3" cx="540" cy="460" r="8" fill="#FFF8EC" opacity=".3"/>
</svg>
<div id="rib"><div class="dot">N</div><b>NEXT MOVE</b><i>INDIA</i></div>
<div id="title"></div><div id="hook"></div>
<svg class="layer" viewBox="0 0 ${W} ${H}" style="z-index:2"><g id="riyaW" transform="translate(330 880) scale(1.55)">${RIYA}</g><g id="aaravW" transform="translate(790 950) scale(1.2)">${AARAV}</g></svg>
<div id="cap"></div><div id="take"></div><div id="end"></div><div id="bar"></div>
<script>
const TL=${JSON.stringify(TL)},SK=${JSON.stringify(skit)},PROG=${JSON.stringify(programs)};
const $=s=>document.querySelector(s),ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
const els={riya:$('#riyaW'),aarav:$('#aaravW')},base={riya:[330,880,1.55],aarav:[790,950,1.2]};
const esc=s=>s.replace(/&/g,'&amp;');
function hookHtml(h){const w=h.split(' ');return w.map((x,i)=>/^(POV:|silent|umm|ONE)/i.test(x)||i===w.length-1?'<b>'+x+'</b>':x).join(' ');}
$('#hook').innerHTML=hookHtml(SK.hook);$('#title').textContent='EPISODE · '+SK.title.toUpperCase();
function pose(id,t,speaking,env,mood,lookAt){
  const g=els[id],b=base[id],c=g.querySelector('.head'),m=g.querySelector('.mo'),mt=g.querySelector('.mt');
  const bob=Math.sin(t*2.4+(id==='riya'?0:1.7))*5,sc=b[2]*(speaking?1.04+0.02*env:1);
  g.setAttribute('transform','translate('+b[0]+' '+(b[1]+bob-(speaking?10*env:0))+') scale('+sc+')');
  const open=speaking?Math.max(0.1,env):0.08;m.setAttribute('ry',(5+open*30).toFixed(1));m.setAttribute('rx',(24+open*10).toFixed(1));mt.style.opacity=open>0.4?1:0;
  const blink=(Math.floor(t*1000)%3300)<130?0.12:1;g.querySelectorAll('.eyeL ellipse,.eyeR ellipse').forEach(e=>e.setAttribute('transform','scale(1 '+blink+')'));
  g.querySelectorAll('.pup,.shine').forEach(p=>p.style.display=blink<1?'none':'');
  const dx=lookAt*7;g.querySelectorAll('.pup').forEach(p=>p.setAttribute('cx',dx));
  const worried=mood==='worried';g.querySelector('.browL').setAttribute('transform','rotate('+(worried?-14:(speaking?-4:0))+' -44 -82) translate(0 '+(worried?-6:0)+')');
  g.querySelector('.browR').setAttribute('transform','rotate('+(worried?14:(speaking?4:0))+' 44 -82) translate(0 '+(worried?-6:0)+')');
  c.setAttribute('transform','rotate('+(Math.sin(t*1.7)*1.6+(speaking?Math.sin(t*9)*2*env:0))+' 0 60)');
}
window.draw=function(t){
  const total=TL.total;$('#bar').style.width=(t/total*100)+'%';
  const L=TL.lines.find(l=>t>=l.start&&t<l.start+l.dur+0.18);
  const inSkit=t<TL.takeStart,hookOn=t<TL.hook;
  $('#hook').style.display=hookOn?'block':'none';$('#hook').style.transform='scale('+(0.85+0.15*ease(t/0.35))+')';
  $('#title').style.display=!hookOn&&inSkit?'block':'none';
  ['riya','aarav'].forEach(id=>{
    const sp=L&&L.who===id;let env=0;
    if(sp){const f=Math.floor((t-L.start)*30);env=(L.env[Math.max(0,Math.min(L.env.length-1,f))]||0);}
    const other=id==='riya'?'aarav':'riya';
    pose(id,t,sp,env,sp?L.mood:(L?L.mood:'happy'),sp?0:(id==='riya'?1:-1));
  });
  const capEl=$('#cap');
  if(L&&inSkit&&!hookOn){const ws=L.text.split(' '),p=(t-L.start)/L.dur,k=Math.min(ws.length-1,Math.floor(p*ws.length));
    capEl.innerHTML='<div>'+ws.map((w,i)=>i===k?'<span class="on">'+esc(w)+'</span>':'<span>'+esc(w)+'</span>').join(' ')+'</div>';capEl.style.display='flex';}else capEl.style.display='none';
  const take=$('#take'),end=$('#end');
  if(t>=TL.takeStart&&t<TL.takeStart+TL.takeDur){take.style.display='flex';take.style.opacity=ease((t-TL.takeStart)/0.3);
    const w=SK.takeaway.split(' ');take.innerHTML='<div class="k">REMEMBER</div><div class="t">'+w.map((x,i)=>/^[A-Z]{3,}|ONE|UMM|pause/.test(x)?'<i>'+x+'</i>':x).join(' ')+'</div>';}else take.style.display='none';
  const es=TL.takeStart+TL.takeDur;
  if(t>=es){end.style.display='flex';end.style.opacity=ease((t-es)/0.35);const pu=1+0.04*Math.sin((t-es)*9);
    end.innerHTML='<div class="brand">Next Move <i>India</i></div><div class="tag">Learn. Express. Communicate.</div>'+PROG.map(r=>'<div class="row"><b>Ages '+r[0]+'</b><span>'+esc(r[1])+'</span></div>').join('')+'<div class="pill" style="transform:scale('+pu+')">Book a free demo class</div><div class="site">nextmoveindia.org</div>';}else end.style.display='none';
};
</script>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(html); await page.waitForTimeout(300);
  const n = Math.ceil(TL.total * FPS);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', process.env.FFLOG || 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', path.join(dir, 'track.wav'),
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100', '-map', '0:v', '-map', '1:a', '-t', String(TL.total), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.draw(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
  console.log('done', OUT, TL.total.toFixed(1) + 's');
})();
