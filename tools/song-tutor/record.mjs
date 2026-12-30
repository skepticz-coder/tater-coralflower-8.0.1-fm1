// SPDX-License-Identifier: GPL-3.0-only
// Offline recording proof of concept: real CoralFlower framebuffer and PCM.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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
const cues=[],pcm=[],midi=[],video=fs.openSync(path.join(out,'screen.rgb'),'w');
function say(s){if(caption)cues.push([start,ms,caption]);caption=s;start=ms;}
function frame(){const fb=new Uint16Array(mem.buffer,ex.web_fb(),57600),rgb=Buffer.alloc(172800);for(let i=0;i<fb.length;i++){const v=((fb[i]>>8)|(fb[i]<<8))&65535;rgb[i*3]=((v>>11)&31)*255/31;rgb[i*3+1]=((v>>5)&63)*255/63;rgb[i*3+2]=(v&31)*255/31;}fs.writeSync(video,rgb);frames++;}
function wait(n){for(let i=0;i<n;i++){ex.web_step(1);for(let p;(p=ex.web_midi_out_take());)midi.push(p>>>0);ms++;if(ms%10===0){ex.web_render(441);const l=new Float32Array(mem.buffer,ex.web_out_l(),441),r=new Float32Array(mem.buffer,ex.web_out_r(),441);const b=Buffer.alloc(1764);for(let j=0;j<441;j++){for(const [k,v] of [[0,l[j]],[1,r[j]]]){const s=Math.trunc(Math.max(-1,Math.min(1,v))*32767);peak=Math.max(peak,Math.abs(s));b.writeInt16LE(s,j*4+k*2);}}pcm.push(b);}if(ms%40===0)frame();}}
function key(n,down){if(!(n in notes))throw Error('Unknown note '+n);keys=down?keys|(1<<notes[n]):keys&~(1<<notes[n]);ex.web_keys(keys>>>0);}
function tap(n){key(n,true);wait(120);key(n,false);wait(120);}
function button(name){const i=BTN.indexOf(name);if(i<0)throw Error('Unknown button '+name);buttons|=1<<i;ex.web_buttons(buttons>>>0);wait(120);buttons&=~(1<<i);ex.web_buttons(buttons>>>0);wait(120);}
function dump(){stdout='';ex.web_dump();console.log(stdout);}
function playChord(expected,label){
  const from=midi.length;peak=0;
  key('C4',true);wait(2400);
  const sounded=peak;
  const on=midi.slice(from).filter(p=>(p&15)===9&&((p>>>8)&255)===0x90&&(p>>>24)>0).map(p=>(p>>>16)&255);
  console.log(JSON.stringify({label,peak:sounded,noteOns:on,master:ex.web_master_get(),deviceMs:ex.web_ms()}));
  dump();
  key('C4',false);wait(1600);
  if(sounded<104||!expected.every(n=>on.includes(n)))throw Error(label+': expected audible chord and notes '+expected.join(' '));
}
say('CoralFlower with TATER: wait for the welcome screen.');wait(2000);
say('Press OCT- once to exit the lesson menu and return to the instrument.');button('OCT-');wait(5760);
dump();
say('Select major: tap the C#5 chord-type key.');tap('C#5');wait(1600);
say('Hold C4 to hear the major chord.');playChord([48,52,55],'C major');
say('Select major seventh: tap G#3.');tap('G#3');wait(1600);
say('Hold C4 again. Listen to the changed harmony.');playChord([48,52,55,59],'C major seventh');wait(800);
say('');fs.closeSync(video);
if(ms%40!==0||frames!==ms/40||pcm.length!==ms/10)throw Error('Video/audio timeline mismatch');
fs.writeFileSync(path.join(out,'audio.pcm'),Buffer.concat(pcm));
const stamp=t=>new Date(t).toISOString().slice(11,23).replace('.',',');
fs.writeFileSync(path.join(out,'captions.srt'),cues.map(([a,b,s],i)=>[i+1,stamp(a)+' --> '+stamp(b),s,''].join('\n')).join('\n'));
const result=spawnSync('ffmpeg',['-y','-f','rawvideo','-pixel_format','rgb24','-video_size','240x240','-framerate','25','-i','screen.rgb','-f','s16le','-ar','44100','-ac','2','-i','audio.pcm','-vf','scale=720:720:flags=neighbor,pad=960:900:120:20:black,subtitles=captions.srt:force_style=FontSize=18','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest','tutorial.mp4'],{cwd:out,stdio:'inherit'});
if(result.status!==0)throw Error('ffmpeg failed');
console.log(JSON.stringify({frames,ms,peak,output:path.join(out,'tutorial.mp4')}));
