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
const states=[],angles=Array(8).fill(0);let target=null; let chapter='01 / Overview', rhythm=null;
const cues=[],pcm=[],midi=[],midiTime=[],video=fs.openSync(path.join(out,'screen.rgb'),'w');
function say(s,control=null){if(caption)cues.push([start,ms,caption]);caption=s;start=ms;target=control;}
function frame(){const fb=new Uint16Array(mem.buffer,ex.web_fb(),57600),rgb=Buffer.alloc(172800);for(let i=0;i<fb.length;i++){const v=((fb[i]>>8)|(fb[i]<<8))&65535;rgb[i*3]=((v>>11)&31)*255/31;rgb[i*3+1]=((v>>5)&63)*255/63;rgb[i*3+2]=(v&31)*255/31;}fs.writeSync(video,rgb);states.push({ms,caption,target,chapter,rhythm:rhythm?{...rhythm}:null,keys,buttons,angles:[...angles],master:ex.web_master_get(),leds:Array.from(new Uint8Array(mem.buffer,ex.web_leds(),42))});frames++;}
function wait(n){for(let i=0;i<n;i++){ex.web_step(1);for(let p;(p=ex.web_midi_out_take());){midi.push(p>>>0);midiTime.push(ms);}ms++;if(ms%10===0){ex.web_render(441);const l=new Float32Array(mem.buffer,ex.web_out_l(),441),r=new Float32Array(mem.buffer,ex.web_out_r(),441);const b=Buffer.alloc(1764);for(let j=0;j<441;j++){for(const [k,v] of [[0,l[j]],[1,r[j]]]){const s=Math.trunc(Math.max(-1,Math.min(1,v))*32767);peak=Math.max(peak,Math.abs(s));b.writeInt16LE(s,j*4+k*2);}}pcm.push(b);}if(ms%40===0)frame();}}
function key(n,down){if(!(n in notes))throw Error('Unknown note '+n);keys=down?keys|(1<<notes[n]):keys&~(1<<notes[n]);ex.web_keys(keys>>>0);}
function tap(n){key(n,true);wait(120);key(n,false);wait(120);}
function button(name){const i=BTN.indexOf(name);if(i<0)throw Error('Unknown button '+name);buttons|=1<<i;ex.web_buttons(buttons>>>0);wait(120);buttons&=~(1<<i);ex.web_buttons(buttons>>>0);wait(120);}
function dump(){stdout='';ex.web_dump();console.log(stdout);}
// Midnight City (M83) harmonic practice arrangement, not a transcription of the lead.
// Harmonic reference: https://www.hooktheory.com/theorytab/view/m83/midnight-city
// Original exercise: Em7, G, Bm, A at 105 BPM; not the reference song's arrangement.
const progression=[
  {name:'G',root:'G4',type:'C#5',form:'M',pcs:[7,11,2]},
  {name:'Bm',root:'B4',type:'D#5',form:'m',pcs:[11,2,6]},
  {name:'A',root:'A4',type:'C#5',form:'M',pcs:[9,1,4]},
  {name:'Em7',root:'E4',type:'G#4',form:'m7',pcs:[4,7,11,2]}
];
// Four-bar accompaniment in the supplied score order.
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
function explainButton(name,caption){say(caption,'b'+BTN.indexOf(name));wait(1600);button(name);wait(1600);}
function explainKnob(role,n,caption){say(caption,'e'+role);wait(1500);for(let i=0;i<Math.abs(n);i++)turn(role,Math.sign(n));wait(1600);}
say('Midnight City • B minor • 105 BPM. Build eight bars of backing, then play the lead live. Simplified score adaptation.');wait(6500);
explainButton('OCT-','Starting with fresh default settings: press OCT- to leave TATER.');
wait(3600);dump();
say('Reference harmony: in B minor, G is VI, Bm is i, A is VII, Em7 is iv7.');wait(4000);
say('Four chords, one bar each. Repeat twice. The live lead starts after beat one.');wait(4500);chapter='02 / Sounds and effects';
explainKnob(2,6,'PRESETS → FM STRINGS (chord sound).');
explainKnob(0,1,'SELECT → VA PUNCH BASS (bass sound).');
const setup=snapshot();if(!/sounds: chord STRINGS \(FM\) bass PUNCH BASS \(VA\)/.test(setup))throw Error('Sound setup preset mismatch');
console.log(JSON.stringify({phase:'sound setup',chord:'FM STRINGS',bass:'VA PUNCH BASS'}));
// Show the before/after of a restrained hall adjustment using the actual FX page.
// Factory chain: Filter, Distortion, Chorus, Phaser, Delay, Reverb.
choose(progression[0]);
say('Preview the chord and bass with factory effects.',control(progression[0].root));wait(800);
sound(progression[0],1800,false,'factory FX preview');wait(1000);
explainButton('FX','Open FX. The factory chain starts at Filter.');
explainKnob(0,5,'SELECT → Hall reverb.');
explainKnob(5,8,'KNOB 3 → Hall DECAY 48%.');
explainKnob(6,7,'KNOB 4 → Hall MIX 12%.');
snapshot();
explainButton('HOME','Return HOME. Keep the stock short delay for a little movement.');
say('Preview the same chord with the longer Hall tail.',control(progression[0].root));wait(800);
sound(progression[0],1800,false,'adjusted FX preview');wait(1400);

chapter='03 / Chords';
const lower=['F3','G3','A3','B3','C4','D4','E4','F4','G4','A4','B4','C5','D5','E5','F5','G5'];
const upper=['F#3','G#3','A#3','C#4','D#4','F#4','G#4','A#4','C#5','D#5','F#5'];
const position=n=>lower.includes(n)?'lower '+(lower.indexOf(n)+1):'upper '+(upper.indexOf(n)+1);
for(const ch of progression){
  say(ch.name+': choose the '+ch.form+' chord type using '+position(ch.type)+' ('+ch.type+' position).',control(ch.type));wait(1800);choose(ch);wait(1400);
  say(ch.name+': hold '+position(ch.root)+' ('+ch.root+' position). Listen to the chord and bass.',control(ch.root));wait(800);
  sound(ch,1600,false,'walkthrough');wait(600);
}
// Timed loop: quarter-note tempo 105, four beats per chord.
// Round cumulative bar boundaries to 10ms, not each bar independently.
// Leave 280ms at the end of each bar to select the next chord with all roots released.
function timedPass(arp){
  say((arp?'Arpeggio':'Chord')+' practice: 105 BPM, four beats per chord.');wait(1600);
  const first=progression[0];say('Get ready: select '+first.form+' for '+first.name+'.',control(first.type));wait(800);choose(first);wait(800);
  const loopStart=ms;
  for(let i=0;i<progression.length;i++){
    const ch=progression[i],next=progression[(i+1)%progression.length];
    const end=loopStart+Math.round((i+1)*4*60000/105/10)*10;
    say((i+1)+'/4 | '+ch.name+' | hold '+ch.root+' for most of the bar.',control(ch.root));
    sound(ch,end-ms-280,arp,arp?'arp pass':'chord pass');
    say('Prepare '+next.name+': '+next.form+' ('+next.type+').',control(next.type));
    choose(next);
    if(ms>end)throw Error('Missed bar boundary');
    wait(end-ms);
  }
  console.log(JSON.stringify({phase:arp?'arp pass':'chord pass',bpm:105,bars:4,elapsedMs:ms-loopStart}));
}
chapter='04 / Rhythm practice';timedPass(false);
explainButton('ARP','Variation: open ARP. Default Pattern page has Up, one octave, 1/8.');
explainKnob(3,1,'KNOB 1 → ARP On.');
explainKnob(0,1,'SELECT → Feel page.');
explainKnob(3,5,'KNOB 1 → TEMPO 105 BPM.');
explainButton('HOME','Return HOME. The ascending eighth-note arpeggiator stays on.');
dump();
explainButton('ARP','To return to sustained chords, open ARP again.');
explainKnob(0,-1,'SELECT → Pattern page.');
explainKnob(3,-1,'KNOB 1 → ARP Off.');
explainButton('HOME','Return HOME to finish. Practice the same four chords again.');
// Layered arrangement: use real front-panel controls and recorded sequencer playback.
// Stock Pop drums and original lead exercise; no reference melody transcription.
function midiOn(from,ch){return midi.slice(from).filter(p=>(p&15)===9&&(p>>>24)>0&&((p>>>8)&255)===(0x90|ch)).map(p=>(p>>>16)&255);}
function snapshot(){stdout='';ex.web_dump();console.log(stdout);return stdout;}
function assertScreen(name){const s=snapshot();if(!new RegExp('screen '+name+'(?: |\\n)').test(s))throw Error('Expected screen '+name);return s;}
function expectTrack(trk){const s=snapshot();if(!new RegExp('sq: pat 0 trk '+trk+' ').test(s))throw Error('Expected Pattern A track '+trk);return s;}
chapter='05 / Record backing';say('Record chords and bass over Pop drums. Each chord lasts four beats. Repeat the progression twice.');wait(5000);
explainButton('SEQ','Press SEQ to open the metronome.');
explainKnob(0,1,'SELECT → Drum machine.');
explainButton('SEQ','Press SEQ again to enter the drum machine. Use the default Pop groove.');
const drumsOnly=midi.length;peak=0;
explainButton('PLAY','Press PLAY to hear the stock Pop rhythm at 105 BPM.');
wait(2320);
const drumNotes=midiOn(drumsOnly,9);
console.log(JSON.stringify({phase:'drum audition',drumNotes,peak}));
if(peak<104||new Set(drumNotes).size<3)throw Error('Expected audible kick, snare and hats from drum machine');
explainButton('PLAY','Press PLAY again to stop the drums before recording.');
// Select the opening G chord type while still on the drum machine.
say('Select major for the opening G chord.',control(progression[0].type));wait(800);choose(progression[0]);wait(600);
say('Press REC. Listen to the one-bar count-in.','b'+BTN.indexOf('REC'));wait(800);
button('REC');wait(2160);
const takeStart=ms;
const arrangement=[...progression,...progression];
for(let i=0;i<arrangement.length;i++){
  const ch=arrangement[i],next=arrangement[i+1];
  const end=takeStart+Math.round((i+1)*4*60000/105/10)*10;
  rhythm={origin:takeStart,bar:i,steps:16,grid:Array.from({length:16},(_,j)=>j===0?ch.name:'—')};say('Hold '+position(ch.root)+' ('+ch.root+') • '+ch.name+' • four beats',control(ch.root));
  sound(ch,end-ms-280,false,'recording');
  if(next){say('Prepare '+next.name+': '+next.form+'.',control(next.type));choose(next);}
  // Stop just before the eight-bar limit to avoid accidentally starting a new take.
  if(i<arrangement.length-1)wait(end-ms);
}
rhythm=null;say('Press REC near the end of bar eight to finish Pattern A.','b'+BTN.indexOf('REC'));button('REC');wait(600);
const stored=expectTrack(0);
if(!/track:.*0\.\d+\(7\).*1\.\d+\(11\).*2\.\d+\(9\).*3\.\d+\(4\).*4\.\d+\(7\).*5\.\d+\(11\).*6\.\d+\(9\).*7\.\d+\(4\)/.test(stored))throw Error('Eight-bar chord take not found on Pattern A');
explainButton('PLAY','Press PLAY to stop the recorded pattern.');
explainButton('SAVE','Return to the sequencer overview.');
assertScreen('SEQUENCER');
explainKnob(5,-1,'KNOB 3 → fixed pattern key (not following live keyboard).');
chapter='06 / Live melody';explainButton('HOME','Return HOME to prepare a single-note lead.');
// Top + Lock uses a second tap of the selected type to clear it. With Quantize Off,
// the 16 lower keys are consecutive semitones; C4 is MIDI 48 at octave 0.
say('Tap the currently selected minor seventh type again to clear the chord lock.',control(progression[3].type));wait(800);tap(progression[3].type);selected=null;wait(600);
explainKnob(3,-1,'HOME: KNOB 1 → Quantize Off (chromatic single notes).');
explainButton('OCT+','Raise octave once for the lead.');
explainButton('OCT+','Raise octave again. The lead will sit above the chords.');
explainButton('SEQ','Press SEQ to open metronome.');
explainButton('SEQ','Press SEQ again to open the sequencer.');
explainKnob(1,2,'ALGORITHM → Pattern A / Layer.');
expectTrack(2);
explainKnob(2,1,'PRESETS → VA SOFT LEAD (pin the Layer sound).');
// Keep Layer empty; use actual live key input, not step entry.
const liveKeys={78:'B4',74:'E4',71:'B3'};
const label={78:'F#5',74:'D5',71:'B4'};
function emptyLayer(){
 const d=expectTrack(2);
 if(!d.includes('A.layer=SOFT LEAD')||!/edit 0 playing [01], track: *\n/.test(d))throw Error('Expected empty live Soft Lead Layer');
}
emptyLayer();
say('Layer: VA SOFT LEAD. Stay on the Layer row; REC off. Play these three notes live.');wait(5000);
for(const p of [78,74,71]){
 const k=liveKeys[p];say(label[p]+' • '+position(k)+' (physical '+k+')',control(k));wait(1700);
 const from=midi.length;key(k,true);wait(650);key(k,false);wait(450);
 if(JSON.stringify(midiOn(from,2))!==JSON.stringify([p]))throw Error('Live key mapping '+p);
}
const bars=Array.from({length:8},(_,bar)=>[...(bar===4?[[0,78,4]]:[]),[4,78,3],[7,74,3],[10,71,2],...(bar===3?[[12,78,1],[13,78,1],[14,78,1],[15,78,1]]:[[12,78,4]])]);
const stepMs=60000/105/4;
function perform(bpm,count){
 const unit=60000/bpm/4, origin=ms, from=midi.length, expected=[];
 const at=n=>origin+Math.round(n*unit/10)*10;
 for(let i=0;i<count;i++){
  const events=bars[i%8], grid=Array(16).fill('·');
  for(const [step,p,len] of events){grid[step]=label[p];for(let j=1;j<len;j++)grid[step+j]='—';}
  rhythm={origin:at(i*16),bar:i%8,steps:16,grid,unit};
  let held=null;
  for(let j=0;j<16;j++){
   const attack=events.find(e=>e[0]===j), active=events.find(e=>e[0]<=j&&j<e[0]+e[2]);
   if(attack){
    const p=attack[1],k=liveKeys[p];
    say(label[p]+' • '+position(k)+' • '+attack[2]+'/16 note slots',control(k));
    expected.push({p,on:ms});key(k,true);held=k;
   }else if(!active){say('REST • hands off',null);}
   const boundary=at(i*16+j+1);
   if(active&&j+1===active[0]+active[2]){wait(boundary-ms-10);key(held,false);held=null;wait(10);}
   else wait(boundary-ms);
  }
 }
 rhythm=null;
 const actual=midi.slice(from).flatMap((v,i)=>(v&15)===9&&(v>>>24)>0&&((v>>>8)&255)===0x92?[{p:(v>>>16)&255,on:midiTime[from+i]}]:[]);
 if(actual.length!==expected.length||expected.some((e,i)=>actual[i].p!==e.p||Math.abs(actual[i].on-e.on)>20))throw Error('Live lead onset/pitch mismatch');
 console.log(JSON.stringify({phase:'live lead',bpm,notes:actual.length,expected}));
}
say('One slow practice pass. Each beat has four slots: 1 e & a. Note = press, dash = hold, dot = rest.');wait(6500);
perform(70,4);emptyLayer();
chapter='07 / Full performance';
say('PLAY starts the backing. Listen to eight bars first, then play the lead at 105 BPM. Keep REC off.','b'+BTN.indexOf('PLAY'));wait(5000);
const finalFrom=midi.length, backingStart=ms;peak=0;
button('PLAY');
// Align to the next eight-bar boundary measured from the initial PLAY press.
const loopMs=Math.round(128*stepMs/10)*10;
wait(backingStart+loopMs-ms);
if(!midiOn(finalFrom,0).length||!midiOn(finalFrom,1).length||midiOn(finalFrom,2).length)throw Error('Backing must contain no sequenced lead');
perform(105,16);
const tracks=[0,1,2,9].map(ch=>({channel:ch+1,notes:midiOn(finalFrom,ch)}));
console.log(JSON.stringify({phase:'live performance',tracks,peak}));
const expectedBass=arrangement.map(ch=>ch.pcs[0]);
const expectedVoice=arrangement.flatMap(ch=>ch.pcs.slice().sort((a,b)=>a-b));
const actualVoice=tracks[0].notes.slice(0,expectedVoice.length).map(n=>n%12);
let offset=0;for(const ch of arrangement){const want=ch.pcs.slice().sort((a,b)=>a-b);const got=actualVoice.slice(offset,offset+want.length).sort((a,b)=>a-b);if(JSON.stringify(got)!==JSON.stringify(want))throw Error('Final playback wrong chord '+ch.name);offset+=want.length;}
if(JSON.stringify(tracks[1].notes.slice(0,expectedBass.length).map(n=>n%12))!==JSON.stringify(expectedBass))throw Error('Final bass progression mismatch');
if(peak<104||tracks.some(t=>!t.notes.length)||new Set(tracks[3].notes).size<3)throw Error('Missing real performance channel');
explainButton('PLAY','Stop playback. Keep Pattern A as your backing. Layer stays empty for live playing.');
emptyLayer();
say('Finished. Replay the backing and play the three-note motif yourself.');wait(3500);
wait((40-ms%40)%40);
say('');fs.closeSync(video);
if(ms%40!==0||frames!==ms/40||pcm.length!==ms/10)throw Error('Video/audio timeline mismatch');
fs.writeFileSync(path.join(out,'audio.pcm'),Buffer.concat(pcm));
const stamp=t=>new Date(t).toISOString().slice(11,23).replace('.',',');
fs.writeFileSync(path.join(out,'lesson-notes.txt'),'Live lead teaching revision. Eight-bar adaptation of supplied score (bars 1–8). Bass uses one root per bar; final-beat D transitions not yet modeled. Simplified accompaniment and stock Pop drums. Sound setup: FM STRINGS, VA PUNCH BASS, factory VA SOFT LEAD on empty Layer, played live. Hall reverb decay 48%, mix 12%, factory short delay retained. Reference sheet music: https://www.sheetmusicplus.com/en/product/midnight-city-23592649.html\n');
fs.writeFileSync(path.join(out,'captions.srt'),cues.map(([a,b,s],i)=>[i+1,stamp(a)+' --> '+stamp(b),s,''].join('\n')).join('\n'));
// Render the original browser panel code with snapshots from the same WASM run.
// No live worklet, synthesized replacement sound or independently ticking UI.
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
    document.getElementById('caption').textContent=s.caption;
    document.getElementById('clock').textContent=s.chapter+'  •  '+(s.ms/1000).toFixed(1)+' s';
    const strip=document.getElementById('rhythm');
    strip.replaceChildren();
    const names=['G','Bm','A','Em7'];
    for(let i=0;i<4;i++){const el=document.createElement('span');el.className='chord'+(s.rhythm&&s.rhythm.bar%4===i?' active':'');el.textContent=names[i];strip.append(el);}
    const grid=document.getElementById('grid');grid.replaceChildren();
    if(s.rhythm){const pos=Math.max(0,Math.min(15,Math.floor((s.ms-s.rhythm.origin)/(s.rhythm.unit||60000/105/4))));
      for(let i=0;i<16;i++){const el=document.createElement('span');el.className='slot'+(i===pos?' active':'');el.textContent=['1','e','&','a','2','e','&','a','3','e','&','a','4','e','&','a'][i]+' '+s.rhythm.grid[i];grid.append(el);}}

    const marker=document.getElementById('cursor');
    if(!s.target){marker.style.display='none';window.lastTarget=null;return;}
    const control=svg.querySelector('[data-c="'+s.target+'"]');
    if(!control)throw Error('Missing original panel control '+s.target);
    const r=control.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(window.lastTarget!==s.target){
      window.cursorFrom=window.cursorAt||[x,y];window.cursorStart=s.ms;window.lastTarget=s.target;
    }
    const p=Math.min(1,(s.ms-window.cursorStart)/160),e=p*p*(3-2*p);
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
' header{height:83px;padding:24px 40px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #353b43}h1{font-size:26px;margin:0}#clock{font-size:19px;color:#c9c5be}'+
' main{display:flex;align-items:center;gap:28px;padding:24px 32px;height:464px}.play__panel{position:relative;width:864px;flex:none}#panel{display:block;width:100%;font-family:Arial,sans-serif}#mini{position:absolute;image-rendering:pixelated;pointer-events:none}'+
' aside{width:320px;flex:none}aside p{font-size:17px;color:#c9c5be;margin:0 0 14px}#lcd{width:300px;height:300px;image-rendering:pixelated;border:5px solid #34383e;display:block}'+
' footer{height:173px;background:#222831;border-top:1px solid #414951;padding:20px 40px}footer small{font-size:15px;letter-spacing:1.5px;color:#f3c56e}#caption{font-size:26px;margin:6px 0 0;line-height:1.2} #rhythm,#grid{display:flex;gap:4px;margin:5px 0} .chord,.slot{flex:1;text-align:center;background:#353f4c;border-radius:4px;padding:4px;font-size:17px} .slot{font-size:15px;white-space:nowrap;padding:3px 0} .active{background:#f3c56e;color:#14171c;font-weight:bold}'+
' #cursor{position:fixed;pointer-events:none;display:none;z-index:10;width:42px;height:42px;border:3px solid #54f1d1;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 3px #1119}#cursor.pressed{background:#54f1d166;border-color:#fff}#cursor:after{content:"";position:absolute;left:29px;top:29px;width:19px;height:25px;background:#f8fffc;clip-path:polygon(0 0,100% 64%,50% 64%,40% 100%);filter:drop-shadow(1px 1px 1px black)}'+
'</style><header><h1>Midnight City | Live lead lesson | CoralFlower FM-1</h1><span id="clock"></span></header><main><div class="play__panel"><svg id="panel" viewBox="14 14 876 538"></svg><canvas id="mini" width="240" height="240"></canvas></div><aside><p>Actual firmware display · enlarged</p><canvas id="lcd" width="240" height="240"></canvas></aside></main><footer><div id="rhythm"></div><div id="grid"></div><p id="caption"></p></footer><div id="cursor"></div><p id="status" hidden></p>';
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
