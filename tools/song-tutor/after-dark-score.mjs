// SPDX-License-Identifier: GPL-3.0-only
// Offline recording proof of concept: real CoralFlower framebuffer and PCM.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
await import(path.join(root,'firmware/tools/emu/web/keymap.js'));
const {BTN,noteName}=globalThis.FM1;
const out=path.resolve(process.argv[2]||'build/song-tutor');
fs.mkdirSync(out,{recursive:true});
let mem, stdout='';
const wasi=new Proxy({clock_time_get:(id,p,o)=>{new DataView(mem.buffer).setBigUint64(o,0n,true);return 0;},fd_write:(fd,i,n,o)=>{let len=0;const d=new DataView(mem.buffer);for(let j=0;j<n;j++){const p=d.getUint32(i+j*8,true),l=d.getUint32(i+j*8+4,true);stdout+=Buffer.from(new Uint8Array(mem.buffer,p,l)).toString('latin1');len+=l;}d.setUint32(o,len,true);return 0;},proc_exit:c=>{throw Error('WASM exit '+c)}},{get:(t,k)=>t[k]||(()=>0)});
const {instance}=await WebAssembly.instantiate(fs.readFileSync(path.join(root,'firmware/build/emu-web/coralflower.wasm')),{wasi_snapshot_preview1:wasi,env:new Proxy({},{get:()=>()=>0})});
const ex=instance.exports;mem=ex.memory;ex._initialize?.();ex.web_boot();
const notes=Object.fromEntries(Array.from({length:27},(_,i)=>[noteName(i),i]));
let keys=0,buttons=0,ms=0,frames=0,peak=0,caption='',start=0;
const states=[],angles=Array(8).fill(0);let target=null;
const cues=[],pcm=[],midi=[],midiTime=[],video=fs.openSync(path.join(out,'screen.rgb'),'w');
function say(s,control=null){if(caption)cues.push([start,ms,caption]);caption=s;start=ms;target=control;}
function frame(){const fb=new Uint16Array(mem.buffer,ex.web_fb(),57600),rgb=Buffer.alloc(172800);for(let i=0;i<fb.length;i++){const v=((fb[i]>>8)|(fb[i]<<8))&65535;rgb[i*3]=((v>>11)&31)*255/31;rgb[i*3+1]=((v>>5)&63)*255/63;rgb[i*3+2]=(v&31)*255/31;}fs.writeSync(video,rgb);states.push({ms,caption,target,keys,buttons,angles:[...angles],master:ex.web_master_get(),leds:Array.from(new Uint8Array(mem.buffer,ex.web_leds(),42))});frames++;}
function wait(n){for(let i=0;i<n;i++){ex.web_step(1);for(let p;(p=ex.web_midi_out_take());){midi.push(p>>>0);midiTime.push(ms);}ms++;if(ms%10===0){ex.web_render(441);const l=new Float32Array(mem.buffer,ex.web_out_l(),441),r=new Float32Array(mem.buffer,ex.web_out_r(),441);const b=Buffer.alloc(1764);for(let j=0;j<441;j++){for(const [k,v] of [[0,l[j]],[1,r[j]]]){const s=Math.trunc(Math.max(-1,Math.min(1,v))*32767);peak=Math.max(peak,Math.abs(s));b.writeInt16LE(s,j*4+k*2);}}pcm.push(b);}if(ms%40===0)frame();}}
function key(n,down){if(!(n in notes))throw Error('Unknown note '+n);keys=down?keys|(1<<notes[n]):keys&~(1<<notes[n]);ex.web_keys(keys>>>0);}
function tap(n){key(n,true);wait(120);key(n,false);wait(120);}
function button(name){const i=BTN.indexOf(name);if(i<0)throw Error('Unknown button '+name);buttons|=1<<i;ex.web_buttons(buttons>>>0);wait(120);buttons&=~(1<<i);ex.web_buttons(buttons>>>0);wait(120);}
function dump(){stdout='';ex.web_dump();console.log(stdout);}
// Peer Hollmann piano arrangement, intro mm. 6-9. Both staves in bass clef.
const eb={name:'Eb',root:'C4',type:'C#5',form:'major',pcs:[3,7,10]};
const gm={name:'Gm',root:'E4',type:'D#5',form:'minor',pcs:[7,10,2]};
const progression=[eb,eb,gm,gm];
const round=t=>10*Math.round(t/10), beat=60000/140;
let selected=null;
const control=n=>'k'+notes[n];
function choose(ch){
  if(selected!==ch.type){tap(ch.type);selected=ch.type;}
}
function checkChord(ch,from,sounded,arp,phase){
  const on=midi.slice(from).filter(p=>(p&15)===9&&(p>>>24)>0);
  const voice=on.filter(p=>((p>>>8)&255)===0x90).map(p=>(p>>>16)&255);
  const bass=on.filter(p=>((p>>>8)&255)===0x91).map(p=>(p>>>16)&255);
  const pcs=[...new Set(voice.map(n=>n%12))].sort((a,b)=>a-b);
  const wanted=[...ch.pcs].sort((a,b)=>a-b);
  console.log(JSON.stringify({phase,chord:ch.name,arp,peak:sounded,voice,bass,pcs,deviceMs:ex.web_ms()}));
  if(sounded<104||JSON.stringify(pcs)!==JSON.stringify(wanted)||!bass.some(n=>n%12===ch.pcs[0])||(arp&&voice.length<6))
    throw Error(phase+' '+ch.name+': expected audible '+(arp?'arpeggiated ':'')+'chord and bass, pitch classes '+wanted.join(','));
}
function sound(ch,duration,arp,phase){
  const from=midi.length;peak=0;
  key(ch.root,true);wait(duration);
  const sounded=peak;
  key(ch.root,false);wait(40);
  checkChord(ch,from,sounded,arp,phase);
}
function turn(role,n){ex.web_enc(role,n);angles[role]+=n*Math.PI/12;wait(200);}
function explainButton(name,caption){say(caption,'b'+BTN.indexOf(name));wait(800);button(name);wait(800);}
function explainKnob(role,n,caption){say(caption,'e'+role);wait(800);for(let i=0;i<Math.abs(n);i++)turn(role,Math.sign(n));wait(600);}
function midiOn(from,ch){return midi.slice(from).filter(p=>(p&15)===9&&(p>>>24)>0&&((p>>>8)&255)===(0x90|ch)).map(p=>(p>>>16)&255);}
function snapshot(){stdout='';ex.web_dump();console.log(stdout);return stdout;}
function assertScreen(name){const s=snapshot();if(!new RegExp('screen '+name+'(?: |\\n)').test(s))throw Error('Expected screen '+name);return s;}
function expectTrack(trk){const s=snapshot();if(!new RegExp('sq: pat 0 trk '+trk+' ').test(s))throw Error('Expected Pattern A track '+trk);return s;}

say('After Dark  /  Mr.Kitty     •     Intro bars 6–9   /   Peer Hollmann piano score.');wait(3600);
explainButton('OCT-','Fresh defaults • Press OCT− to exit TATER.');wait(3000);
say('G minor   /   4 beats   /   140 BPM. Add chords and Pop drums under the live intro.');wait(3600);
explainKnob(2,6,'Sound setup: PRESETS six detents from FM ORGAN to FM STRINGS.');
explainKnob(0,1,'SELECT one detent from VA DEEP SUB to VA PUNCH BASS.');
const setup=snapshot();if(!/sounds: chord STRINGS \(FM\) bass PUNCH BASS \(VA\)/.test(setup))throw Error('Sound setup preset mismatch');
console.log(JSON.stringify({phase:'sound setup',chord:'FM STRINGS',bass:'VA PUNCH BASS'}));
// Show the before/after of a restrained hall adjustment using the actual FX page.
// Factory chain: Filter, Distortion, Chorus, Phaser, Delay, Reverb.
explainKnob(4,3,'HOME • Knob 2 +3 to Eb major for the intro notes. Count keys from the left of each row.');
say('Tap C#5 (upper 9) to lock major. Lower 5 (C4 position) now plays Eb.',control('C#5'));wait(1200);choose(progression[0]);wait(1100);
say('Preview the chord and bass with factory effects.',control(progression[0].root));wait(800);
sound(progression[0],1800,false,'factory FX preview');wait(1000);
explainButton('FX','Open FX. The factory chain starts at Filter.');
explainKnob(0,5,'Turn SELECT five detents to the Hall reverb at the end of the chain.');
explainKnob(5,8,'Hall DECAY: knob 3, increase 40% to 48%.');
explainKnob(6,7,'Hall MIX: knob 4, increase 5% to 12%.');
snapshot();
explainButton('HOME','HOME • Keep the rest of the effects unchanged.');
say('Preview the same chord with the longer Hall tail.',control(progression[0].root));wait(800);
sound(progression[0],1800,false,'adjusted FX preview');wait(1400);


function preview(k,n){
 let m=midi.length;peak=0;key(k,true);wait(750);key(k,false);wait(650);
 console.log('preview',k,midiOn(m,2),peak);
 if(peak<104||String(midiOn(m,2))!==String(n))throw Error('Wrong preview');
}
say('Tap C#5 again to release major lock before the lead preview.',control('C#5'));wait(900);tap('C#5');selected=null;wait(900);
explainButton('SEQ','SEQ opens the metronome.');
explainButton('SEQ','SEQ again opens the pattern overview.');
explainKnob(1,2,'ALGORITHM +2 • Highlight Layer on Pattern A. Stay out of EDIT.');
explainKnob(2,1,'PRESETS +1 • Pin VA Soft Lead to Layer. Leave REC off.');
if(!expectTrack(2).includes('A.layer=SOFT LEAD'))throw Error('Lead preset');
say('Lower 5 (C4 position) • Hear Eb3 on its own.',control('C4'));wait(800);preview('C4',51);
explainKnob(1,-2,'ALGORITHM −2 • Return to the Chords row.');
explainButton('HOME','HOME • Leave octave at 0 for the score.');
say('Eb major (VI) and G minor (i) share G and Bb. Hold each bass root for two bars.');wait(4400);
for(const ch of [eb,gm]){
 say(ch===eb?'Lock major with upper 9 (C#5).':'Switch to minor with upper 10 (D#5).',control(ch.type));wait(1200);choose(ch);wait(700);
 say(ch===eb?'Hold lower 5 for Eb. Listen for the low Eb2.':'Hold lower 7 for G minor. Hear G in the bass.',control(ch.root));wait(800);
 sound(ch,1600,false,'walkthrough');wait(600);
}
explainButton('SEQ','SEQ opens the metronome. Leave the meter at 4/4.');
explainKnob(5,40,'Knob 3 • Raise TEMPO from 100 to 140 BPM.');
explainKnob(0,1,'Turn SELECT one detent to choose the drum machine.');
explainButton('SEQ','Press SEQ again to enter the drum machine. Use the default Pop groove.');
const drumsOnly=midi.length;peak=0;
explainButton('PLAY','Press PLAY to hear the stock Pop rhythm at 140 BPM.');
wait(2320);
const drumNotes=midiOn(drumsOnly,9);
console.log(JSON.stringify({phase:'drum audition',drumNotes,peak}));
if(peak<104||new Set(drumNotes).size<3)throw Error('Expected audible kick, snare and hats from drum machine');
explainButton('PLAY','Press PLAY again to stop the drums before recording.');
say('Return to major with upper 9. Release each root slightly early to switch or stop.',control(eb.type));wait(900);choose(eb);wait(800);
say('REC • Count 1 of 4. Get ready on lower 5.','b'+BTN.indexOf('REC'));wait(800);
const rec=ms;button('REC');wait(round(beat)-240);
for(let b=2;b<=4;b++){say('Count in   '+b+' / 4     •     Start Eb on the next 1.',control('C4'));wait(round(b*beat)-round((b-1)*beat));}
for(const [i,ch] of [eb,gm].entries()){
 const end=rec+round((12+8*i)*beat)+100;
 say(i?'Bars 8–9 • Hold lower 7 for Gm through the last beat.':'Bars 6–7 • Hold lower 5 for Eb. Release just before bar 8.',control(ch.root));
 sound(ch,end-ms-280,false,'recording');
 if(!i){say('Upper 10 • minor',control(gm.type));choose(gm);}
}
say('REC ends the take just before the loop restarts.','b'+BTN.indexOf('REC'));button('REC');wait(600);
const stored=expectTrack(0);
if(!stored.includes('track: 0.0(3) 2.0(7)')||!stored.includes('sq lengths: 0.0+180 2.0+174'))throw Error('Take');
explainButton('PLAY','Press PLAY to stop the recorded pattern.');
explainButton('SAVE','Return to the sequencer overview.');
assertScreen('SEQUENCER');
explainKnob(5,-1,'Turn knob 3 left to fix the pattern key before changing keyboard settings.');
explainButton('HOME','Return HOME to prepare a single-note lead.');
say('Tap the currently selected minor type again to clear the chord lock.',control(progression[3].type));wait(800);tap(progression[3].type);selected=null;wait(600);
say('Stay at octave 0 with Eb major selected. The lower row now plays single notes.');wait(3400);
explainButton('SEQ','Press SEQ to open metronome.');
explainButton('SEQ','Press SEQ again to open the sequencer.');
explainKnob(1,2,'ALGORITHM +2 • Highlight Layer. Stay on this row for live play.');
expectTrack(2);


// Each number counts lower keys from the left. A zero is a rest.
// Durations count eighths. No editor, record button or MIDI injection here.
const keysLive={5:['C4',51,'Eb3'],7:['E4',55,'G3'],9:['G4',58,'Bb3'],10:['A4',60,'C4'],11:['B4',62,'D4']};
const bars=[5,5,7,7].map((n,i)=>[[n,2],[n,1],[11,2],[11,1],...(i===3?[[9,1],[10,1]]:[[9,2]])]);
function emptyLead(){
 const screen=expectTrack(2);
 if(!/screen SEQUENCER .*quantize 1 key 3 scale 0 octave 0/.test(screen)||!screen.includes('A.layer=SOFT LEAD')||!/edit 0 playing [01], track: *\n/.test(screen))throw Error('Layer must remain empty and live');
}
emptyLead();
say('LIVE • Leave REC off. Count only lower keys from the left. Use the Eb major layout.');wait(4200);
for(const [n,[k,p,label]] of Object.entries(keysLive)){
 say('Key '+n+'   /   '+k+' position   →   '+label+'     •     Octave 0, Eb major',control(k));wait(680);preview(k,p);
}
say('Slow practice • 60 BPM without backing. Count 1 & 2 & 3 & 4 &. Each space is half a beat.');wait(4800);
say('No rests or ties. A dash holds. Lift and strike again on 2 and 3. The D starts on 2 &.');wait(4200);
function count(beat){
 for(let i=1;i<=4;i++){say('Count in    '+i+' / 4      •      '+(i===4?'Key 5 on the next 1.':'Get ready on lower key 5.'),control('C4'));wait(round(i*beat)-round((i-1)*beat));}
}
function perform(unit,cycles){
 const from=midi.length,origin=ms,expected=[];peak=0;
 for(let pass=0;pass<cycles;pass++)for(const [i,events] of bars.entries()){
   let step=0;
   const strip=events.flatMap(([n,len])=>[n||'·',...Array(len-1).fill('—')]);
   for(const [number,len] of events){
     const [k,p,label]=keysLive[number]||[];
     const where=(unit===500?'SLOW':'LIVE '+(pass+1)+'/5')+'    •    '+progression[i].name+'    /    Bar '+(i+6)+'    /    '+['1','1 &','2','2 &','3','3 &','4','4 &'][step];
     say(where+'     '+(number?'Key '+number+'  '+label+'   •   '+(len/2)+' beat'+(len===2?'':'s'):'REST   •   half a beat'),number?control(k):null);
     caption+='|'+strip.map((x,j)=>j===step?'['+x+']':x).join('  ');
     if(number){
       const end=origin+round((pass*32+i*8+step+len)*unit);
       expected.push({p,on:ms,off:end-10});key(k,true);wait(end-ms-10);key(k,false);wait(10);
     }else wait(len*unit);
     step+=len;
   }
   if(step!==8)throw Error('Incomplete bar');
 }
 const first=unit!==500?startBacking:from;
 const packets=midi.slice(first).map((v,i)=>({ch:(v>>>8)&15,type:(v>>>12)&15,n:v>>>16&255,t:midiTime[first+i],vel:v>>>24})).filter(x=>x.t>=origin-40&&x.t<origin+cycles*32*unit-4);
 const ons=c=>packets.filter(x=>x.ch===c&&x.type===9&&x.vel);
 const live=ons(2),off=packets.filter(x=>x.ch===2&&(x.type===8||x.type===9&&!x.vel));
 console.log(JSON.stringify({phase:'LIVE',origin,unit,peak,live:live.slice(0,3),off:off.slice(0,3),counts:[live.length,off.length],bass:ons(1).map(x=>[x.n,x.t-origin]),drums:[...new Set(ons(9).map(x=>x.n))]}));
 if(peak<104||live.length!==expected.length||off.length!==expected.length||expected.some(({p,on,off:end},i)=>live[i].n!==p||off[i].n!==p||Math.abs(live[i].t-on)>20||Math.abs(off[i].t-end)>20))throw Error('Live pitch, hold or onset mismatch');
 if(unit!==500){
   const bass=ons(1),voices=ons(0);
   if(bass.length!==cycles*2||voices.length!==cycles*6||new Set(ons(9).map(x=>x.n)).size<3)throw Error('Missing drums/bass');
   for(let i=0;i<cycles*2;i++){
     const chord=progression[(i%2)*2],time=origin+i*8*beat;
     const pcs=voices.filter(x=>Math.abs(x.t-time)<45).map(x=>x.n%12).sort();
     if(String(pcs)!==String([...chord.pcs].sort())||bass[i].n!==36+chord.pcs[0]||Math.abs(bass[i].t-time)>45)throw Error('Wrong backing bar '+i+' '+pcs);
   }
 }
 const score=[51,51,62,62,58,51,51,62,62,58,55,55,62,62,58,55,55,62,62,58,60];
 const attacks=[0,2,3,5,6,8,10,11,13,14,16,18,19,21,22,24,26,27,29,30,31];
 for(let i=0;i<cycles*21;i++){
   const j=i%21,t=origin+Math.floor(i/21)*32*unit;
   if(live[i].n!==score[j]||Math.abs(live[i].t-t-attacks[j]*unit)>20||Math.abs(off[i].t-t-(attacks[j+1]??32)*unit)>22)throw Error('Score mismatch '+i);
 }
 console.log(JSON.stringify({verifiedLiveNotes:live.length,duration:ms-origin,octave:0,verifiedBackingBars:unit===500?0:cycles*4}));
}
count(1000);perform(500,1);emptyLead();
say('Bar 9 ends with 9 then 10 on 4 and &. Let C4 lead back to Eb3 on lower 5.');wait(4000);
say('Listen once • PLAY starts the backing. Keep your hands off the keys for four bars.','b10');wait(3600);
const startBacking=midi.length,backingTime=ms;
button('PLAY');wait(round(12*beat)-240);
if(!midiOn(startBacking,0).length||!midiOn(startBacking,1).length||midiOn(startBacking,2).length)throw Error('Unexpected backing');
count(beat);
console.log('Backing starts',midiTime[startBacking]-backingTime);
perform(beat/2,5);
button('PLAY');wait(800);emptyLead();
say('Keep Pattern A for practice. On the next pass, play the lead from memory.');wait(3200);
wait((40-ms%40)%40);
say('');fs.closeSync(video);
if(ms%40!==0||frames!==ms/40||pcm.length!==ms/10)throw Error('Video/audio timeline mismatch');
fs.writeFileSync(path.join(out,'audio.pcm'),Buffer.concat(pcm));
const stamp=t=>new Date(t).toISOString().slice(11,23).replace('.',',');
fs.writeFileSync(path.join(out,'captions.srt'),cues.map(([a,b,s],i)=>[i+1,stamp(a)+' --> '+stamp(b),s.replace('|','\n'),''].join('\n')).join('\n'));
// Render the original browser panel code with snapshots from the same WASM run.
// No live worklet, synthesized replacement sound or independently ticking UI.
if(process.argv.includes('--preflight'))process.exit(0);
const web=path.join(root,'firmware/tools/emu/web');
const panelSource=fs.readFileSync(path.join(web,'emu.js'),'utf8');
const cut=panelSource.indexOf('  // pointer: keys and buttons');
if(cut<0)throw Error('Original panel renderer boundary changed');
const hook=String.raw`
  window.tutorFrame=(s,rgb64)=>{
    const rgb=atob(rgb64);
    for(let i=0,j=0;i<57600;i++,j+=3){
      img.data[4*i]=rgb.charCodeAt(j);img.data[4*i+1]=rgb.charCodeAt(j+1);
      img.data[4*i+2]=rgb.charCodeAt(j+2);img.data[4*i+3]=255;
    }
    g2.putImageData(img,0,0);m2.drawImage(lcd,0,0);
    keySrc.forEach((v,i)=>{v.clear();if(s.keys&(1<<i))v.add('tutor');});
    btnSrc.forEach((v,i)=>{v.clear();if(s.buttons&(1<<i))v.add('tutor');});
    master=s.master;encEl.forEach((v,i)=>v.a=s.angles[i]);
    selKnob=s.target?.startsWith('e')?Number(s.target.slice(1)):-1;
    drawLeds(s.leds);publish();drawKnobs();
    const [words,bar]=s.caption.split('|');document.getElementById('caption').textContent=words;
    document.getElementById('clock').textContent=bar||(s.ms/1000).toFixed(1)+' s';
    const marker=document.getElementById('cursor');
    if(!s.target){marker.style.display='none';window.lastTarget=null;return;}
    const control=svg.querySelector('[data-c="'+s.target+'"]');
    if(!control)throw Error('Missing original panel control '+s.target);
    const r=control.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(window.lastTarget!==s.target){
      window.cursorFrom=window.cursorAt||[x,y];window.cursorStart=s.ms;window.lastTarget=s.target;
    }
    const p=Math.min(1,(s.ms-window.cursorStart)/75),e=p*p*(3-2*p);
    const pos=[window.cursorFrom[0]+(x-window.cursorFrom[0])*e,window.cursorFrom[1]+(y-window.cursorFrom[1])*e];
    window.cursorAt=pos;
    marker.style.display='block';marker.style.left=pos[0]+'px';marker.style.top=pos[1]+'px';
    const held=s.target[0]==='k'?(s.keys&(1<<Number(s.target.slice(1)))):s.target[0]==='b'?(s.buttons&(1<<Number(s.target.slice(1)))):false;
    marker.classList.toggle('pressed',!!held);
  };
  drawKnobs();
})();
`;
const html='<!doctype html><meta charset="utf-8"><style>'+
' *{box-sizing:border-box}body{margin:0;width:1280px;height:720px;background:#14171c;color:#f3efe8;font-family:Arial,sans-serif;overflow:hidden}'+
' header{height:83px;padding:24px 40px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #353b43}h1{font-size:26px;margin:0}#clock{font: bold 23px monospace;white-space:pre;color:#54f1d1}'+
' main{display:flex;align-items:center;gap:28px;padding:24px 32px;height:509px}.play__panel{position:relative;width:864px;flex:none}#panel{display:block;width:100%;font-family:Arial,sans-serif}#mini{position:absolute;image-rendering:pixelated;pointer-events:none}'+
' aside{width:320px;flex:none}aside p{font-size:17px;color:#c9c5be;margin:0 0 14px}#lcd{width:300px;height:300px;image-rendering:pixelated;border:5px solid #34383e;display:block}'+
' footer{height:128px;background:#222831;border-top:1px solid #414951;padding:20px 40px}footer small{font-size:15px;letter-spacing:1.5px;color:#f3c56e}#caption{font-size:29px;margin:9px 0 0;line-height:1.2}'+
' #cursor{position:fixed;pointer-events:none;display:none;z-index:10;width:42px;height:42px;border:3px solid #54f1d1;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 3px #1119}#cursor.pressed{background:#54f1d166;border-color:#fff}#cursor:after{content:"";position:absolute;left:29px;top:29px;width:19px;height:25px;background:#f8fffc;clip-path:polygon(0 0,100% 64%,50% 64%,40% 100%);filter:drop-shadow(1px 1px 1px black)}'+
'</style><header><h1>After Dark   /   Mr.Kitty     •     Intro 6–9   /   FM-1 live lead</h1><span id="clock"></span></header><main><div class="play__panel"><svg id="panel" viewBox="14 14 876 538"></svg><canvas id="mini" width="240" height="240"></canvas></div><aside><p>Actual firmware display · enlarged</p><canvas id="lcd" width="240" height="240"></canvas></aside></main><footer><small>CORALFLOWER    /    02      •      LIVE KEYS</small><p id="caption"></p></footer><div id="cursor"></div><p id="status" hidden></p>';
const chrome=process.env.CHROME||['google-chrome','google-chrome-stable','chromium','chromium-browser'].map(x=>spawnSync('which',[x],{encoding:'utf8'})).find(x=>x.status===0)?.stdout.trim();
if(!chrome)throw Error('Chrome/Chromium not found; set CHROME');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'cf-tutor-'));
const browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--hide-scrollbars','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws,seq=0;
try{
  const portFile=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await sleep(150);
  if(!fs.existsSync(portFile))throw Error('Chrome did not start');
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const page=targets.find(x=>x.type==='page');
  if(!page)throw Error('No Chrome page');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('CDP connection timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(t);resolve()},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);reject(Error('CDP connection error'))},{once:true});});
  const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.t);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error(method+' timeout'));},20000);pending.set(id,{resolve,reject,t});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  const tree=await call('Page.getFrameTree');
  await call('Page.setDocumentContent',{frameId:tree.frameTree.frame.id,html});
  await evaluate(fs.readFileSync(path.join(web,'keymap.js'),'utf8')+'\n'+panelSource.slice(0,cut)+hook);
  const controls=await evaluate("document.querySelectorAll('#panel [data-c]').length");
  if(controls!==49)throw Error('Unexpected panel controls: '+controls);
  const raw=fs.openSync(path.join(out,'screen.rgb'),'r'),buf=Buffer.alloc(172800);
  try{
    for(let i=0;i<states.length;i++){
      if(fs.readSync(raw,buf,0,buf.length,i*buf.length)!==buf.length)throw Error('Short RGB frame');
      await evaluate('window.tutorFrame('+JSON.stringify(states[i])+','+JSON.stringify(buf.toString('base64'))+')');
      const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
      fs.writeFileSync(path.join(out,'panel-'+String(i).padStart(6,'0')+'.png'),Buffer.from(shot.data,'base64'));
    }
  }finally{fs.closeSync(raw);}
}finally{ws?.close();browser.kill();}
const result=spawnSync('ffmpeg',['-y','-framerate','25','-i','panel-%06d.png','-f','s16le','-ar','44100','-ac','2','-i','audio.pcm','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','-shortest','tutorial.mp4'],{cwd:out,stdio:'inherit'});
if(result.status!==0)throw Error('ffmpeg failed');
console.log(JSON.stringify({frames,ms,peak,controls:49,output:path.join(out,'tutorial.mp4')}));
