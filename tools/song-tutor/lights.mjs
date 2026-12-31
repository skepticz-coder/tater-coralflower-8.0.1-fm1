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
// Piano score, upper line of mm. 11–18 over reduced root-position harmony.
const chord=(name,root,key,pcs)=>({name,root,key,pcs,type:name.endsWith('m')?'D#5':'C#5'});
const fm=chord('Fm','D4',6,[5,8,0]),cm=chord('Cm','A4',10,[0,3,7]);
const eb=chord('Eb','C4',5,[3,7,10]),bb=chord('Bb','G4',9,[10,2,5]);
const progression=[fm,cm,eb,bb];
const round=t=>10*Math.round(t/10),beat=60000/170;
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

say('Blinding Lights   /   The Weeknd     •     Bars 11–18   /   Piano score, page 1.');wait(3600);
explainButton('OCT-','Fresh defaults • Press OCT− to exit TATER.');wait(3000);
say('F Dorian   /   4 beats   /   170 BPM. Free play • Eb major layout for the same seven notes.');wait(3600);
explainKnob(2,6,'PRESETS right six clicks from FM ORGAN to FM STRINGS. Listen for the sustained body.');
explainKnob(0,1,'SELECT one detent from VA DEEP SUB to VA PUNCH BASS.');
const setup=snapshot();if(!/sounds: chord STRINGS \(FM\) bass PUNCH BASS \(VA\)/.test(setup))throw Error('Sound setup preset mismatch');
console.log(JSON.stringify({phase:'sound setup',chord:'FM STRINGS',bass:'VA PUNCH BASS'}));
// Show the before/after of a restrained hall adjustment using the actual FX page.
// Factory chain: Filter, Distortion, Chorus, Phaser, Delay, Reverb.
explainKnob(4,3,'HOME • Knob 2 right three clicks for Eb major. Keep Basic and octave 0. Count from the left.');
say('Upper 10 (D#5) locks minor. Lower 6 (D4 position) plays Fm with F2 bass.',control('D#5'));wait(1600);choose(fm);wait(1100);
say('Preview the chord and bass with factory effects.',control(progression[0].root));wait(800);
sound(progression[0],1800,false,'factory FX preview');wait(1000);
explainButton('FX','Open FX. The factory chain starts at Filter.');
explainKnob(0,5,'Turn SELECT five detents to the Hall reverb at the end of the chain.');
explainKnob(5,-8,'Hall DECAY • Turn knob 3 left from 40% to 32% so the rests stay clear.');
explainKnob(6,3,'Hall MIX • Turn knob 4 right from 5% to 8%.');
snapshot();
explainButton('HOME','HOME • Keep the rest of the effects unchanged.');
say('Preview the same chord with the shorter Hall tail.',control(progression[0].root));wait(800);
sound(progression[0],1800,false,'adjusted FX preview');wait(1400);


function preview(k,n){
 let m=midi.length;peak=0;key(k,true);wait(750);key(k,false);wait(650);
 console.log('preview',k,midiOn(m,2),peak);
 if(peak<104||String(midiOn(m,2))!==String(n))throw Error('Wrong preview');
}
say('Tap upper 10 again to release minor before the lead preview.',control('D#5'));wait(900);tap('D#5');selected=null;wait(900);
explainButton('SEQ','SEQ opens the metronome.');
explainButton('SEQ','SEQ again opens the pattern overview.');
explainKnob(1,2,'ALGORITHM +2 • Highlight Layer on Pattern A. Stay out of EDIT.');
explainKnob(2,1,'PRESETS +1 • Pin VA Soft Lead to Layer. Leave REC off.');
if(!expectTrack(2).includes('A.layer=SOFT LEAD'))throw Error('Lead preset');
say('Lower 14 (E5 position) • Hear G4. We will raise it one octave for the hook.',control('E5'));wait(800);preview('E5',67);
explainKnob(1,-2,'ALGORITHM −2 • Return to the Chords row.');
explainButton('HOME','HOME • Stay at octave 0. The bass follows the chord root.');
say('Two bars each • Fm, Cm, Eb, Bb. Replace piano arpeggios and passing bass notes with held chords and roots.');wait(5700);
for(const ch of progression){
 say(selected===ch.type?'Keep the same chord type.':ch.name+'   /   Tap upper '+(ch.type==='D#5'?'10 (minor)':'9 (major)')+' before the root.',control(ch.type));wait(1450);choose(ch);wait(700);
 say(ch.name+'   /   Hold lower '+ch.key+' ('+ch.root+' position). Listen for the bass.',control(ch.root));wait(750);sound(ch,1350,false,'walkthrough');wait(500);
}
say('Tap upper 10 to return to minor.',control(fm.type));wait(900);choose(fm);wait(900);
explainButton('SEQ','SEQ opens the metronome. Leave the meter at 4/4.');
explainKnob(5,70,'Knob 3 • Raise TEMPO from 100 to 170 BPM.');
explainKnob(0,1,'Turn SELECT one detent to choose the drum machine.');
explainButton('SEQ','Press SEQ again to enter the drum machine. Use the default Pop groove.');
const drumsOnly=midi.length;peak=0;
explainButton('PLAY','Press PLAY to hear the stock Pop rhythm at 170 BPM.');
wait(2320);
const drumNotes=midiOn(drumsOnly,9);
console.log(JSON.stringify({phase:'drum audition',drumNotes,peak}));
if(peak<104||new Set(drumNotes).size<3)throw Error('Expected audible kick, snare and hats from drum machine');
explainButton('PLAY','Press PLAY again to stop the drums before recording.');
say('Add the Pop groove. Record only chords and automatic bass. Count eight beats per root.');wait(5000);
say('Lower 6 then 10. Just before bar 15 switch to upper 9 for major, then lower 5 and 9.');wait(5200);
say('REC • Count 1 of 4. Minor locked. Get ready on lower 6.','b'+BTN.indexOf('REC'));wait(800);
button('REC');wait(round(beat)-120);
for(let b=2;b<=4;b++){say('Count in   '+b+' / 4     •     Fm on the next 1.',control('D4'));wait(round(b*beat)-round((b-1)*beat));}
const take=ms;
for(const [i,ch] of progression.entries()){
 const end=take+round((i+1)*8*beat);
 say('REC   /   Bars '+(11+i*2)+'–'+(12+i*2)+'   •   '+ch.name+'   Lower '+ch.key+'   8 beats, lift for change'+(i===1?'   →   upper 9 for major':''),control(ch.root));
 sound(ch,end-ms-(i===1?90:i===3?180:40),false,'recording');
 if(i===1){say('Upper 9 • major',control(eb.type));key(eb.type,true);wait(40);key(eb.type,false);wait(10);selected=eb.type;}
}
say('REC • Stop just before the next downbeat.','b'+BTN.indexOf('REC'));button('REC');wait(600);
const stored=expectTrack(0);
const hits=[0,32,64,96];
const positions=hits.map((x,i)=>Math.floor(x/16)+'.'+(x%16)*6+'('+progression[i].pcs[0]+')');
if(!stored.includes("sq lengths: 0.0+186 2.0+186 4.0+192 6.0+180")||!stored.includes('track: '+positions.join(' ')))throw Error('Take');
explainButton('PLAY','Press PLAY to stop the recorded pattern.');
explainButton('SAVE','Return to the sequencer overview.');
assertScreen('SEQUENCER');
explainKnob(5,-1,'Turn knob 3 left to fix the pattern key before changing keyboard settings.');
explainButton('HOME','Return HOME to prepare a single-note lead.');
say('Tap the currently selected major type again to clear the chord lock.',control(bb.type));wait(800);tap(bb.type);selected=null;wait(600);
explainButton('OCT+','OCT+ once • Eb major, Basic, octave +1 for live single notes.');
explainButton('SEQ','Press SEQ to open metronome.');
explainButton('SEQ','Press SEQ again to open the sequencer.');
explainKnob(1,2,'ALGORITHM +2 • Highlight Layer. Stay on this row for live play.');
expectTrack(2);


// One key press for the F tied into bar 17. -1 continues a hold.
const keysLive={9:['G4',70,'Bb4'],10:['A4',72,'C5'],12:['C5',75,'Eb5'],13:['D5',77,'F5'],14:['E5',79,'G5'],16:['G5',82,'Bb5']};
const a1=[[13,8],[13,6],[12,2]],a2=[[13,2],[14,4],[10,4],[12,6]];
const bars=[a1,a2,a1,a2,[[16,2],[14,4],[13,4],[12,6]],[[16,2],[14,4],[13,4],[12,4],[13,2]],[[-1,16]],[[0,8],[10,2],[9,2],[10,2],[9,2]]];
function emptyLead(){
 const screen=expectTrack(2);
 if(!/screen SEQUENCER .*quantize 1 key 3 scale 0 octave 1/.test(screen)||!screen.includes('A.layer=SOFT LEAD')||!/edit 0 playing [01], track: *\n/.test(screen))throw Error('Layer must remain empty and live');
}
emptyLead();
say('LIVE • Leave REC off. Count only lower keys from the left. Free play • Eb major layout.');wait(4200);
for(const [n,[k,p,label]] of Object.entries(keysLive)){
 say('Key '+n+'   /   '+k+' position   →   '+label+'     •     Octave +1, Eb major',control(k));wait(680);preview(k,p);
}
say('60 BPM • Count 1 & 2 & 3 & 4 &. Each number is a fresh tap. Dash means hold. Dot means rest.');wait(5200);
say('11–14 • Hold 13 for two beats. Reattack on 3. Slip to 12 on 4 &. Next bar land on 14 at 1 &.');wait(5900);
say('15–16 • Reach right to 16. Fall through 14, 13 and 12. In 16 leave room for 13 on 4 &.');wait(5500);
say('Tie that 13 across all of 17. Lift on 18 beat 1. Rest two beats, then alternate 10 and 9 twice.');wait(5900);
function count(b){
 for(let i=1;i<=4;i++){say('Count in    '+i+' / 4      •      Start on lower 13 on the next 1.',control('D5'));wait(round(i*b)-round((i-1)*b));}
}
function perform(unit,cycles){
 const from=midi.length,origin=ms,expected=[];peak=0;
 for(let pass=0;pass<cycles;pass++)for(const [i,events] of bars.entries()){
   let step=0;
   const strip=events.flatMap(([n,len])=>[n===-1?'–':n||'·',...Array(len/2-1).fill(n?'–':'·')]);
   for(const [number,len] of events){
     const [k,p,label]=keysLive[number===-1?13:number]||[];
     const end=origin+round((pass*128+i*16+step+len)*unit);
     const where=(unit===250?'SLOW':'LIVE '+(pass+1)+'/3')+'   /   Bar '+(11+i)+'   /   '+(1+(step>>2))+(step%4?' &':'');
     say(where+'    •    '+(!number?'REST   Beats 1 and 2':number===-1?'Keep 13 down   F5   All four beats':'Key '+number+'  '+label+'   '+(i===5&&step===14?'Tie into 17':len/4+' beats')),number?control(k):null);
     caption+='|'+strip.map((v,a)=>a===step/2?'['+v+']':v).join('  ');
     if(number){
       if(number!==-1){expected.push({p,on:ms,off:origin+round((pass*128+i*16+step+len+(i===5&&step===14?16:0))*unit)-10});key(k,true);}
       if(i===5&&step===14)wait(end-ms);
       else {wait(end-ms-10);key(k,false);wait(10);}
     }else wait(end-ms);
     step+=len;
   }
   if(step!==16)throw Error('Incomplete bar');
 }
 const first=unit!==250?startBacking:from;
 const packets=midi.slice(first).map((v,i)=>({ch:(v>>>8)&15,type:(v>>>12)&15,n:v>>>16&255,t:midiTime[first+i],vel:v>>>24})).filter(x=>x.t>=origin-40&&x.t<ms-4);
 const ons=c=>packets.filter(x=>x.ch===c&&x.type===9&&x.vel);
 const live=ons(2),off=packets.filter(x=>x.ch===2&&(x.type===8||x.type===9&&!x.vel));
 console.log(JSON.stringify({phase:'LIVE',origin,unit,peak,live:live.slice(0,3),off:off.slice(0,3),counts:[live.length,off.length],bass:ons(1).map(x=>[x.n,x.t-origin]),drums:[...new Set(ons(9).map(x=>x.n))]}));
 if(peak<104||live.length!==expected.length||off.length!==expected.length||expected.some(({p,on,off:end},i)=>live[i].n!==p||off[i].n!==p||Math.abs(live[i].t-on)>20||Math.abs(off[i].t-end)>20))throw Error('Live pitch, hold or onset mismatch');
 if(unit!==250){
   const bass=ons(1),voices=ons(0);
   const releases=packets.filter(x=>x.ch===1&&(x.type===8||x.type===9&&!x.vel));
   if(bass.length!==cycles*4||voices.length!==cycles*12||releases.length!==bass.length||new Set(ons(9).map(x=>x.n)).size<3)throw Error('Missing drums/bass');
   for(let i=0;i<cycles*4;i++){
     const idx=i%4,ch=progression[idx],time=origin+(32*i)*unit;
     const pcs=voices.filter(x=>Math.abs(x.t-time)<45).map(x=>x.n%12).sort();
     if(String(pcs)!==String([...ch.pcs].sort())||bass[i].n!==[41,48,39,46][idx]||Math.abs(bass[i].t-time)>45)throw Error('Wrong backing hit '+i+' '+pcs);
     if(Math.abs(releases[i].t-time-[31,31,32,30][idx]*unit)>35)throw Error('Bass gate '+i);
   }
 }
 const firstBar=[[77,0,8],[77,8,6],[75,14,2]],second=[[77,0,2],[79,2,4],[72,6,4],[75,10,6]];
 const score=[firstBar,second,firstBar,second,[[82,0,2],[79,2,4],[77,6,4],[75,10,6]],[[82,0,2],[79,2,4],[77,6,4],[75,10,4],[77,14,18]],[],[[72,8,2],[70,10,2],[72,12,2],[70,14,2]]];
 let index=0;
 for(let i=0;i<cycles*8;i++)for(const [pitch,start,len] of score[i%8]){
   const t=origin+(16*i+start)*unit;
   if(live[index].n!==pitch||Math.abs(live[index].t-t)>20||Math.abs(off[index].t-t-len*unit)>22)throw Error('Score mismatch '+index);
   index++;
 }
 if(index!==live.length)throw Error('Extra attack during rest');
 console.log(JSON.stringify({verifiedLiveNotes:live.length,duration:ms-origin,octave:1,verifiedBackingBars:unit===250?0:cycles*8}));
}
count(1000);perform(250,1);emptyLead();
say('Full speed • 170 BPM. Play all eight bars three times. Keep the tie through bar 17.');wait(4600);
say('Listen once • PLAY starts the backing. Keep your hands off the keys for eight bars.','b10');wait(3600);
const startBacking=midi.length,backingTime=ms;
button('PLAY');wait(round(28*beat)-240);
if(!midiOn(startBacking,0).length||!midiOn(startBacking,1).length||midiOn(startBacking,2).length)throw Error('Unexpected backing');
count(beat);
console.log('Backing starts',midiTime[startBacking]-backingTime);
perform(beat/4,3);
say('PLAY stops Pattern A. Leave Layer empty for your own take.','b10');button('PLAY');wait(1800);emptyLead();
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
' header{height:83px;padding:24px 40px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #353b43}h1{font-size:26px;margin:0}#clock{font: bold 19px monospace;white-space:pre;color:#54f1d1}'+
' main{display:flex;align-items:center;gap:28px;padding:24px 32px;height:509px}.play__panel{position:relative;width:864px;flex:none}#panel{display:block;width:100%;font-family:Arial,sans-serif}#mini{position:absolute;image-rendering:pixelated;pointer-events:none}'+
' aside{width:320px;flex:none}aside p{font-size:17px;color:#c9c5be;margin:0 0 14px}#lcd{width:300px;height:300px;image-rendering:pixelated;border:5px solid #34383e;display:block}'+
' footer{height:128px;background:#222831;border-top:1px solid #414951;padding:20px 40px}footer small{font-size:15px;letter-spacing:1.5px;color:#f3c56e}#caption{font-size:29px;margin:9px 0 0;line-height:1.2}'+
' #cursor{position:fixed;pointer-events:none;display:none;z-index:10;width:42px;height:42px;border:3px solid #54f1d1;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 3px #1119}#cursor.pressed{background:#54f1d166;border-color:#fff}#cursor:after{content:"";position:absolute;left:29px;top:29px;width:19px;height:25px;background:#f8fffc;clip-path:polygon(0 0,100% 64%,50% 64%,40% 100%);filter:drop-shadow(1px 1px 1px black)}'+
'</style><header><h1>Blinding Lights   /   The Weeknd   •   Bars 11–18</h1><span id="clock"></span></header><main><div class="play__panel"><svg id="panel" viewBox="14 14 876 538"></svg><canvas id="mini" width="240" height="240"></canvas></div><aside><p>Actual firmware display · enlarged</p><canvas id="lcd" width="240" height="240"></canvas></aside></main><footer><small>CORALFLOWER    /    06      •      LIVE KEYS</small><p id="caption"></p></footer><div id="cursor"></div><p id="status" hidden></p>';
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



