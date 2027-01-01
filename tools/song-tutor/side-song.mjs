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
const states=[],angles=Array(8).fill(0);let target=null; let chapter='01 / Overview', rhythm=null, octave=0;
const cues=[],pcm=[],midi=[],midiTime=[],video=fs.openSync(path.join(out,'screen.rgb'),'w');
function say(s,control=null){if(caption)cues.push([start,ms,caption]);caption=s;start=ms;target=control;}
function frame(){if(process.argv.includes('--preflight')){frames++;return;}const fb=new Uint16Array(mem.buffer,ex.web_fb(),57600),rgb=Buffer.alloc(172800);for(let i=0;i<fb.length;i++){const v=((fb[i]>>8)|(fb[i]<<8))&65535;rgb[i*3]=((v>>11)&31)*255/31;rgb[i*3+1]=((v>>5)&63)*255/63;rgb[i*3+2]=(v&31)*255/31;}fs.writeSync(video,rgb);states.push({ms,caption,target,chapter,octave,rhythm:rhythm?{...rhythm}:null,keys,buttons,angles:[...angles],master:ex.web_master_get(),leds:Array.from(new Uint8Array(mem.buffer,ex.web_leds(),42))});frames++;}
function wait(n){for(let i=0;i<n;i++){ex.web_step(1);for(let p;(p=ex.web_midi_out_take());){midi.push(p>>>0);midiTime.push(ms);}ms++;if(ms%10===0){ex.web_render(441);const l=new Float32Array(mem.buffer,ex.web_out_l(),441),r=new Float32Array(mem.buffer,ex.web_out_r(),441);const b=Buffer.alloc(1764);for(let j=0;j<441;j++){for(const [k,v] of [[0,l[j]],[1,r[j]]]){const s=Math.trunc(Math.max(-1,Math.min(1,v))*32767);peak=Math.max(peak,Math.abs(s));b.writeInt16LE(s,j*4+k*2);}}pcm.push(b);}if(ms%40===0)frame();}}
function key(n,down){if(!(n in notes))throw Error('Unknown note '+n);keys=down?keys|(1<<notes[n]):keys&~(1<<notes[n]);ex.web_keys(keys>>>0);}
function tap(n){key(n,true);wait(120);key(n,false);wait(120);}
function button(name){const i=BTN.indexOf(name);if(i<0)throw Error('Unknown button '+name);buttons|=1<<i;ex.web_buttons(buttons>>>0);wait(120);buttons&=~(1<<i);ex.web_buttons(buttons>>>0);wait(120);}
function dump(){stdout='';ex.web_dump();console.log(stdout);}

const all=JSON.parse(fs.readFileSync(path.join(root,'tools/song-tutor/side-lessons.json'),'utf8'));
const id=process.env.CF_LESSON?.replace(/-basic$/,'');
const cfg=all[id];if(!cfg)throw Error('Unknown Side lesson '+id);
const round=t=>10*Math.round(t/10);
const control=n=>'k'+notes[n];
const names=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const pitchName=p=>names[p%12]+(Math.floor(p/12)-1);
function physical(p,o){const k=p+12*(1-o);if(k<60||k>79)throw Error('Outside Side key range: '+p+' @ '+o);return noteName(k-53);}
function fits(p,o){const k=p+12*(1-o);return k>=60&&k<=79;}
function chooseOct(p,o){if(fits(p,o))return o;return [-1,0,1,2,3].filter(x=>fits(p,x)).sort((a,b)=>Math.abs(a-o)-Math.abs(b-o))[0];}
function midiOn(from,ch){return midi.slice(from).filter(p=>(p&15)===9&&(p>>>24)>0&&((p>>>8)&255)===(0x90|ch)).map(p=>(p>>>16)&255);}
function snapshot(){stdout='';ex.web_dump();console.log(stdout);return stdout;}
function assertScreen(name){const s=snapshot();if(!new RegExp('screen '+name+'(?: |\\n)').test(s))throw Error('Expected screen '+name);return s;}
function expectTrack(trk){const s=assertScreen('SEQUENCER');if(!new RegExp('sq: pat 0 trk '+trk+' ').test(s))throw Error('Expected Pattern A track '+trk);return s;}
function turn(role,n){ex.web_enc(role,n);angles[role]+=n*Math.PI/12;wait(200);}
function explainButton(name,caption){say(caption,'b'+BTN.indexOf(name));wait(1500);button(name);wait(1500);}
function explainKnob(role,n,caption){say(caption,'e'+role);wait(1500);for(let i=0;i<Math.abs(n);i++)turn(role,Math.sign(n));wait(1500);}
function setOct(o,fast=false){
 while(octave!==o){
  const d=Math.sign(o-octave),name=d>0?'OCT+':'OCT-';
  if(fast){say(name+' → '+(octave+d>0?'+':'')+(octave+d),'b'+BTN.indexOf(name));const i=BTN.indexOf(name);buttons|=1<<i;ex.web_buttons(buttons>>>0);wait(40);buttons&=~(1<<i);ex.web_buttons(buttons>>>0);wait(40);}
  else explainButton(name,name+' → Octave '+(octave+d>0?'+':'')+(octave+d));
  octave+=d;
 }
}
const expectedMode=()=>new RegExp('algo 2 quantize 1 key '+cfg.keyPc+' scale '+cfg.scaleId+' octave '+octave);
const beat=60000/cfg.bpm, stepMs=beat/4, loopSteps=cfg.backBars*16;
const chords=cfg.backing.filter((c,i,a)=>i===0||a[i-1].name!==c.name);
const rootKey=ch=>physical(ch.bass+12,cfg.backOct);
let heldMods=[];
function choose(ch){if(heldMods.length)throw Error('Modifier already held');for(const n of ch.mods){key(n,true);heldMods.push(n);}wait(40);}
function releaseMods(){for(const n of heldMods)key(n,false);heldMods=[];}
function checkChord(ch,from,sounded,arp,phase){
 const voice=midiOn(from,0),bass=midiOn(from,1),pcs=[...new Set(voice.map(n=>n%12))].sort((a,b)=>a-b),wanted=ch.pcs.slice().sort((a,b)=>a-b);
 console.log(JSON.stringify({phase,chord:ch.name,voice,bass,peak:sounded}));
 if(sounded<104||JSON.stringify(pcs)!==JSON.stringify(wanted)||!bass.includes(ch.bass)||(arp&&voice.length<6))throw Error('Wrong chord or bass '+ch.name);
}
function previewChord(ch,arp=false){
 say('Hold '+(ch.name.endsWith('m')?'minor':'major')+' on the left.',control(ch.mods[0]));wait(1800);choose(ch);wait(1200);
 const k=rootKey(ch);say('Play '+ch.name,control(k));wait(1200);const from=midi.length;peak=0;key(k,true);wait(arp?2200:1600);key(k,false);wait(40);releaseMods();checkChord(ch,from,peak,arp,'chord preview');wait(500);
}
say(cfg.title+' • '+cfg.artist+' • '+cfg.score+'. Build the backing and play the melody live.');wait(6000);
explainButton('OCT-','Starting with fresh defaults: leave TATER.');wait(3000);
explainKnob(1,3,'ALGORITHM → Side (not Side Lock).');
say('KNOB 1 → Quantize Basic. Keep the piano layout.');wait(3500);
explainKnob(4,cfg.keyTurn,'KNOB 2 → KEY '+cfg.key+'.');
if(cfg.scaleId)explainKnob(5,cfg.scaleId,'KNOB 3 → SCALE '+cfg.scale+'.');
else {say('KNOB 3 → SCALE Major.');wait(3500);}
if(!expectedMode().test(snapshot()))throw Error('Wrong song key or Side layout');
chapter='02 / Sounds and effects';
explainButton('ENV','ENV → Separate chord and bass envelopes.');
explainKnob(0,2,'SELECT → Bass. Independent envelope.');
explainButton('HOME','HOME → Choose the sounds.');
explainKnob(2,cfg.patchTurn,'PRESETS → '+cfg.patch+'.');
explainKnob(0,1,'SELECT → VA PUNCH BASS.');
const setup=snapshot();if(!setup.includes('sounds: chord '+cfg.patch.slice(3)+' (FM) bass PUNCH BASS (VA)'))throw Error('Preset mismatch');
setOct(cfg.backOct);
previewChord(chords[0]);
explainButton('FX','FX → Reverb settings.');
explainKnob(0,5,'SELECT → Hall reverb.');
explainKnob(5,cfg.decay-40,'KNOB 3 → DECAY '+cfg.decay+'%.');
explainKnob(6,cfg.mix-5,'KNOB 4 → MIX '+cfg.mix+'%.');
explainButton('HOME','HOME → Return to the keys.');
if(cfg.arp){
 explainButton('ARP','ARP → Enable the accompaniment arpeggio.');
 explainKnob(3,1,'KNOB 1 → ARP On.');
 explainKnob(4,3,'KNOB 2 → Exclusive. Keep 1 octave, 1/8.');
 explainButton('HOME','HOME → Hold each chord to hear the plucks.');
}
chapter='03 / Chords';
say('Hold a left-hand modifier and play the highlighted root. Release the modifiers for single notes.');wait(5000);
for(const ch of [...new Map(chords.map(c=>[c.name,c])).values()])previewChord(ch,!!cfg.arp);
chapter='04 / Rhythm guide';
const chordGrid=Array(loopSteps).fill('·');
for(const ch of cfg.backing){chordGrid[ch.step]=ch.name;for(let j=1;j<ch.gate;j++)chordGrid[ch.step+j]='—';}
function showBar(step,origin,grid,unit,active){
 const bar=Math.floor(step/16);
 rhythm={origin:origin+round(bar*16*unit),bar,steps:16,grid:grid.slice(bar*16,bar*16+16),unit,active};
}
say('Follow the grid: chord name = press, dash = hold, dot = rest. Each slot is a sixteenth.');wait(5500);
for(let b=0;b<cfg.backBars;b++){showBar(b*16,ms-b*16*500,chordGrid,500,null);say('Backing rhythm • Bar '+(b+1));wait(2400);}rhythm=null;
chapter='05 / Record backing';
explainButton('SEQ','SEQ → Metronome.');
explainKnob(5,cfg.bpm-100,'KNOB 3 → TEMPO '+cfg.bpm+' BPM.');
explainKnob(0,1,'SELECT → Drum machine.');
explainButton('SEQ','SEQ → Drum machine.');
if(cfg.drumTurn)explainKnob(0,cfg.drumTurn,'SELECT → '+cfg.drum+'.');
else{say('SELECT → '+cfg.drum+'.');wait(3500);}
say(cfg.grooveReason+' Simplified stock groove.');wait(5500);
const drumsOnly=midi.length;peak=0;explainButton('PLAY','PLAY → Listen to the '+cfg.drum+' groove.');wait(round(beat*4));
if(peak<104||new Set(midiOn(drumsOnly,9)).size<3)throw Error('Drum audition missing voices');
explainButton('PLAY','PLAY → Stop the drums before recording.');
say('REC → Four-beat count-in. Prepare '+cfg.backing[0].name+'.','b'+BTN.indexOf('REC'));wait(2500);
const rec=ms;button('REC');
const origin=rec+round(4*beat)+120;
for(let b=2;b<=4;b++){const end=rec+round(b*beat);if(end>ms){say('Count in '+b+' / 4');wait(end-ms);}}
wait(origin-ms-40);choose(cfg.backing[0]);
const at=s=>origin+round(s*stepMs);
for(let i=0;i<cfg.backing.length;i++){
 const ch=cfg.backing[i],next=cfg.backing[i+1],k=rootKey(ch),start=at(ch.step);
 if(ms!==start)throw Error('Recording start drift '+(ms-start));
 showBar(ch.step,origin,chordGrid,stepMs,ch.name);
 say('Hold '+ch.name,control(k));const from=midi.length;key(k,true);
 // Release shortly ahead of a boundary so momentary modifiers can switch.
 const end=at(ch.step+ch.gate),nextAt=next?at(next.step):at(loopSteps);
 const release=Math.min(end-10,nextAt-50);
 wait(release-ms);key(k,false);wait(10);releaseMods();
 if(!cfg.arp)checkChord(ch,from,peak,false,'recording');
 if(next){const prep=nextAt-40;if(ms>prep)throw Error('Modifier transition late');say('Next: '+next.name,control(next.mods[0]));wait(prep-ms);choose(next);}
}
const stop=Math.min(at(loopSteps)-120,Math.max(ms,at(loopSteps)-180));if(stop>ms)wait(stop-ms);
rhythm=null;say('REC → End the take.','b'+BTN.indexOf('REC'));button('REC');wait(600);
// REC finishes on the PATTERN playback screen; SAVE subsequently opens SEQUENCER.
const stored=assertScreen('PATTERN');
if(!/sq: pat 0 trk 0 /.test(stored))throw Error('Expected recorded Pattern A chord track');
const positions=cfg.backing.map(c=>Math.floor(c.step/16)+'.'+(c.step%16)*6+'('+c.pcs[0]+')');
if(!stored.includes('track: '+positions.join(' ')))throw Error('Recorded chord positions differ');
const lengths=[...(stored.match(/sq lengths:([^\n]*)/)?.[1]||'').matchAll(/(\d+)\.(\d+)\+(\d+)/g)].map(m=>+m[3]);
if(lengths.length!==cfg.backing.length||lengths.some((l,i)=>Math.abs(l-cfg.backing[i].gate*6)>6))throw Error('Recorded gate differs by more than one sixteenth '+lengths);
console.log(JSON.stringify({phase:'stored backing',positions,lengths}));
explainButton('PLAY','PLAY → Stop recorded backing.');
explainButton('SAVE','SAVE → Sequencer overview.');
assertScreen('SEQUENCER');
explainKnob(5,-1,'KNOB 3 → '+cfg.key+' '+cfg.scaleShort+'. Keep the song key.');
chapter='06 / Live melody';
explainButton('HOME','HOME → Prepare the live lead.');
say('Release all modifiers. Keep Quantize Basic and the song key.');wait(4200);
setOct(cfg.leadOct);
explainButton('SEQ','SEQ → Metronome.');
explainButton('SEQ','SEQ → Sequencer.');
explainKnob(1,2,'ALGORITHM → Pattern A / Layer.');
expectTrack(2);
explainKnob(2,1,'PRESETS → VA SOFT LEAD.');
function emptyLead(){const d=expectTrack(2);if(!expectedMode().test(d)||!d.includes('A.layer=SOFT LEAD')||!/edit 0 playing [01], track: *\n/.test(d))throw Error('Expected empty live Layer and song key');}
emptyLead();
const pitches=[...new Set(cfg.melody.map(e=>e.pitch))].sort((a,b)=>a-b);
const shifts=pitches.some(p=>!fits(p,cfg.leadOct));
if(cfg.octaveSections){say('Start at octave +2 for the high hook. In the last bar, use OCT- to +1 during the two-beat rest.');wait(6500);}else if(shifts){say('Side reserves the left keys. Use OCT+ or OCT- for the indicated notes; the written pitches stay the same.');wait(6500);}
for(const p of pitches){
 setOct(chooseOct(p,octave));const k=physical(p,octave);say('Play '+pitchName(p),control(k));wait(1700);const from=midi.length;peak=0;key(k,true);wait(650);key(k,false);wait(450);
 if(JSON.stringify(midiOn(from,2))!==JSON.stringify([p])||peak<104)throw Error('Live key mapping '+p);
}
const leadGrid=Array(cfg.leadBars*16).fill('·');
for(const e of cfg.melody){leadGrid[e.step]=pitchName(e.pitch);for(let j=1;j<e.length;j++)leadGrid[e.step+j]='—';}
function plan(cycles,startOct){
 const result=[];let o=startOct;for(let cycle=0;cycle<cycles;cycle++)for(const e of cfg.melody){o=cfg.octaveSections?cfg.octaveSections.findLast(section=>section.step<=e.step).octave:chooseOct(e.pitch,o);result.push({...e,step:e.step+cycle*cfg.leadBars*16,oct:o,k:physical(e.pitch,o)});}return result;
}
function perform(bpm,cycles,backed){
 const unit=60000/bpm/4,origin=ms,from=midi.length,expected=[],len=cfg.leadBars*16;
 const planNotes=plan(cycles,octave);
 const at=s=>origin+round(s*unit);let held=null,evIndex=0,restOctHint=null;
 for(let step=0;step<cycles*len;step++){
  const local=step%len,bar=Math.floor(local/16),e=planNotes[evIndex];
  const rootStep=local%loopSteps,active=cfg.backing.filter(c=>c.step<=rootStep).at(-1)?.name;
  rhythm={origin:at(step-step%16),bar,steps:16,grid:leadGrid.slice(bar*16,bar*16+16),unit,active};
  if(e?.step===step){
   if(octave!==e.oct)throw Error('Octave change not prepared at '+step);
   restOctHint=null;say(pitchName(e.pitch),control(e.k));key(e.k,true);held=e;evIndex++;
   expected.push({p:e.pitch,on:ms,off:0});
  }else if(!held)say(restOctHint?.text||'REST',restOctHint?.control||null);
  const boundary=at(step+1),next=planNotes[evIndex],change=next&&next.oct!==octave&&next.step===step+1;
  if(held&&held.step+held.length===step+1){
   const gap=change?90:10;if(boundary-ms<gap)throw Error('Not enough time for octave shift');
   wait(boundary-ms-gap);key(held.k,false);expected.at(-1).off=ms;held=null;
   wait(10);if(change)setOct(next.oct,true);if(ms<boundary)wait(boundary-ms);
  }else if(!held&&cfg.octaveSections&&next&&next.oct!==octave&&next.step>step){
   const targetOct=next.oct,buttonName=targetOct>octave?'OCT+':'OCT-';
   if(boundary-ms<80*Math.abs(targetOct-octave))throw Error('Octave preparation too short');
   setOct(targetOct,true);restOctHint={text:'REST • '+buttonName+' to '+(targetOct>0?'+':'')+targetOct,control:'b'+BTN.indexOf(buttonName)};
   say(restOctHint.text,restOctHint.control);if(ms<boundary)wait(boundary-ms);
  }else if(!held&&change){if(boundary-ms<80)throw Error('Octave preparation too short');wait(boundary-ms-80);setOct(next.oct,true);}
  else wait(boundary-ms);
 }
 rhythm=null;
 const packets=midi.slice(from).map((v,i)=>({ch:(v>>>8)&15,type:(v>>>12)&15,n:(v>>>16)&255,t:midiTime[from+i],vel:v>>>24}));
 const live=packets.filter(x=>x.ch===2&&x.type===9&&x.vel),offs=packets.filter(x=>x.ch===2&&(x.type===8||x.type===9&&!x.vel));
 if(live.length!==expected.length||offs.length!==expected.length||expected.some((e,i)=>live[i].n!==e.p||offs[i].n!==e.p||Math.abs(live[i].t-e.on)>20||Math.abs(offs[i].t-e.off)>20))throw Error('Live pitch/onset/gate mismatch');
 if(backed){
  const p=midi.slice(backed.from).map((v,i)=>({ch:(v>>>8)&15,type:(v>>>12)&15,n:(v>>>16)&255,t:midiTime[backed.from+i],vel:v>>>24}));
  const ons=ch=>p.filter(x=>x.ch===ch&&x.type===9&&x.vel&&x.t>=origin-45&&x.t<ms-45);
  const bass=ons(1),voices=ons(0),rounds=cycles*len/loopSteps;
  if(!Number.isInteger(rounds)||bass.length!==rounds*cfg.backing.length||new Set(ons(9).map(x=>x.n)).size<3)throw Error('Backing track count or drums');
  for(let i=0;i<bass.length;i++){
   const ch=cfg.backing[i%cfg.backing.length],t=origin+(Math.floor(i/cfg.backing.length)*loopSteps+ch.step)*unit;
   if(bass[i].n!==ch.bass||Math.abs(bass[i].t-t)>45)throw Error('Backing bass pitch or timing '+i);
   if(!cfg.arp){const pcs=voices.filter(x=>Math.abs(x.t-t)<45).map(x=>x.n%12).sort((a,b)=>a-b);if(String(pcs)!==String(ch.pcs.slice().sort((a,b)=>a-b)))throw Error('Backing chord '+i);}
  }
  if(cfg.arp){if(voices.length!==rounds*loopSteps/2)throw Error('ARP note count');for(let i=0;i<voices.length;i++){const n=i%(loopSteps/2),ch=cfg.backing.findLastIndex(c=>c.step<=n*2);if(voices[i].n!==cfg.arpPatterns[ch][n%4]||Math.abs(voices[i].t-origin-i*2*unit)>45)throw Error('ARP note or timing '+i);}}
 }
 console.log(JSON.stringify({phase:backed?'live performance':'slow practice',bpm,notes:live.length,checkedPitches:true,checkedOnsets:true,checkedReleases:true,octaveSwitches:shifts}));
}
say('One slow practice pass. Note name = press. Dash = hold. Dot = rest. Follow the moving sixteenth-note grid.');wait(6000);
setOct(chooseOct(cfg.melody[0].pitch,cfg.leadOct));
perform(60,1,null);emptyLead();
chapter='07 / Full performance';
setOct(chooseOct(cfg.melody[0].pitch,cfg.leadOct));
say('PLAY → Listen to the backing once. Then play the melody at '+cfg.bpm+' BPM with REC off.','b'+BTN.indexOf('PLAY'));wait(5500);
const from=midi.length;button('PLAY');
if(!midiOn(from,0).length||!midiOn(from,1).length||midiOn(from,2).length)throw Error('Backing not starting or sequenced lead');
const bassStart=midi.slice(from).findIndex(v=>(v&15)===9&&(v>>>24)>0&&((v>>>8)&255)===0x91);
if(bassStart<0)throw Error('No first bass note');
const first=midiTime[from+bassStart],leadStart=first+round(loopSteps*stepMs);
wait(leadStart-ms);
perform(cfg.bpm,cfg.loops,{from});
explainButton('PLAY','PLAY → Stop. Keep the backing and empty Layer for live practice.');
emptyLead();say('Finished. Replay Pattern A and play the melody yourself.');wait(3500);
wait((40-ms%40)%40);say('');fs.closeSync(video);
if(ms%40!==0||frames!==ms/40||pcm.length!==ms/10)throw Error('Audio/video timeline mismatch');
fs.writeFileSync(path.join(out,'audio.pcm'),Buffer.concat(pcm));
const stamp=t=>new Date(t).toISOString().slice(11,23).replace('.',',');
fs.writeFileSync(path.join(out,'captions.srt'),cues.map(([a,b,s],i)=>[i+1,stamp(a)+' --> '+stamp(b),s,''].join('\n')).join('\n'));
fs.writeFileSync(path.join(out,'lesson-notes.txt'),JSON.stringify(cfg,null,2)+'\n');
if(process.argv.includes('--preflight'))process.exit(0);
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
    document.getElementById('clock').textContent=s.chapter+'  •  Oct '+(s.octave>0?'+':'')+s.octave;
    const strip=document.getElementById('rhythm');
    strip.replaceChildren();
    const names=s.chordNames;
    for(let i=0;i<names.length;i++){const el=document.createElement('span');el.className='chord'+(s.rhythm?.active===names[i]?' active':'');el.textContent=names[i];strip.append(el);}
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
'</style><header><h1>'+cfg.title+' | Live lead lesson | CoralFlower FM-1</h1><span id="clock"></span></header><main><div class="play__panel"><svg id="panel" viewBox="14 14 876 538"></svg><canvas id="mini" width="240" height="240"></canvas></div><aside><p>Actual firmware display · enlarged</p><canvas id="lcd" width="240" height="240"></canvas></aside></main><footer><div id="rhythm"></div><div id="grid"></div><p id="caption"></p></footer><div id="cursor"></div><p id="status" hidden></p>';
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
      await evaluate('window.tutorFrame('+JSON.stringify({...states[i],chordNames:[...new Set(chords.map(c=>c.name))]})+','+JSON.stringify(buf.toString('base64'))+')');
      const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
      fs.writeFileSync(path.join(out,'panel-'+String(i).padStart(6,'0')+'.png'),Buffer.from(shot.data,'base64'));
    }
  }finally{fs.closeSync(raw);}
}finally{ws?.close();browser.kill();}
const result=spawnSync('ffmpeg',['-y','-framerate','25','-i','panel-%06d.png','-f','s16le','-ar','44100','-ac','2','-i','audio.pcm','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','-shortest','tutorial.mp4'],{cwd:out,stdio:'inherit'});
if(result.status!==0)throw Error('ffmpeg failed');
console.log(JSON.stringify({frames,ms,peak,controls:49,output:path.join(out,'tutorial.mp4')}));
