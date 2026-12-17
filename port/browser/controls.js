// SPDX-License-Identifier: GPL-3.0-only
// TATER web controls injected into the upstream browser panel closure.
const decode64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function crc(bytes){
  let v=-1;
  for(const x of bytes){
    v^=x;
    for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);
  }
  return (~v)>>>0;
}
function unpack(a){
  const view=new DataView(a.buffer,a.byteOffset,a.byteLength);
  const word=i=>view.getUint32(i,true);
  const str=(i,n)=>String.fromCharCode(...a.slice(i,i+n));
  if(a.length<76||a.length>49152||str(0,4)!=='TCF4'||word(4)!==16385||
     str(8,16)!=='CF8.0.1-TATER'.padEnd(16,'\0')||word(24)!==a.length||
     ![1,2].includes(word(32))||a.slice(40,64).some(Boolean)||str(64,4)!=='T2C4')
    throw Error('Choose a CoralFlower 8.0.1 C4 lesson pack (.tcf4).');
  if(crc(a.subarray(0,36))!==word(36)||crc(a.subarray(64))!==word(28))
    throw Error('Lesson checksum failed. Please download the file again.');
  return a.slice(64);
}
const demoPack=unpack(decode64(embeddedLesson));
let course=null, audio=null, gain=null, busy=false, prevStep=null;
function selectCourse(body,title,guide=false){
  if(busy)return;
  if(audio && !confirm('Restart this browser instrument? Unsaved edits will be lost.'))return;
  if(audio){ if(node){node.port.onmessage=null;node.disconnect()} audio.close();audio=null;node=null; }
  token++;guided=guide;locked=playing=false;index=0;mark();presses.clear();releaseSrc(()=>true);
  $('coach').hidden=!guided;$('back').hidden=$('next').hidden=guided;$('transport').hidden=guided;
  course=body;prevStep=null;
  $('title').textContent=title;$('step').textContent='';
  $('gate').hidden=false;$('running').hidden=true;
  $('start').disabled=false;$('start').textContent=(guided||course)?'Start lesson':'Start free play';
  $('hint').hidden=body!==demoPack;$('error').textContent='';
  status('Ready. Press Start to enable audio.');
  for(const c of [$('lcd'),$('mini')]) c.getContext('2d').clearRect(0,0,240,240);
  splash();
}
$('demo').onclick=()=>selectCourse(demoPack,'Let the pad in');
$('free').onclick=()=>selectCourse(null,'Free play');
$('pick').onchange=async e=>{
  const file=e.target.files[0]; e.target.value='';
  if(!file)return;
  try{
    if(file.size>49152)throw Error('Pack exceeds the 48 KiB C4 limit.');
    selectCourse(unpack(new Uint8Array(await file.arrayBuffer())),file.name);
  }catch(err){$('error').textContent=err.message}
};
function failed(msg){
  if(audio)audio.close();
  node=null;audio=null;busy=false;
  $('error').textContent=msg;$('start').disabled=false;
  $('gate').hidden=false;$('running').hidden=true;status('Choose another pack or try free play.');
}
function showStep(n){
  if(guided||prevStep===n)return;
  prevStep=n;$('step').textContent=n>0?'STEP '+n:n===-2?'DONE':n===-1?'LESSONS':'';
  status(!course?'White keys play. Upper keys silently select a chord. Right-click a key to latch or release it.':n===-2?'Lesson complete. Follow the screen to finish.':n===-1?'Turn SELECT to choose. Press OCT+ to start.':n===0?'Follow the screen. OCT+ confirms your choice.':'Follow the FM-1 screen. OCT− opens the lesson menu.');
}
$('vol').oninput=()=>{if(audio&&gain)gain.gain.setTargetAtTime(+$('vol').value/100,audio.currentTime,.015)};
for(const [name,id] of [['back',12],['next',13],['transport',10]]){
  $(name).onclick=()=>{svg.focus({preventScroll:true});window.cf.btn(id,110)};
}

if(location.protocol==='file:')$('offline').hidden=true;
function splash(){
  if(node)return;
  const c=$('lcd').getContext('2d');
  c.fillStyle='#100d16';c.fillRect(0,0,240,240);
  for(let i=0;i<37;i++){
    const height=5+Math.abs(Math.sin(i*.52)*Math.cos(i*.147))*63;
    c.fillStyle=['#ff99a6','#ffbe86','#deef81','#87ded9'][Math.floor(i/10)];
    c.fillRect(11+i*6,89-height/2,3,height);
  }
  c.textAlign='center';c.fillStyle='#fff4df';c.font='bold 19px monospace';
  c.fillText('CORALFLOWER',120,158);
  c.font='12px monospace';c.fillStyle='#dfcaee';c.fillText(guided?'ARP   /   STUDIO':course?'TATER   /   C4':'FREE PLAY',120,181);
}

// Browser tutor. Each instruction drives the same panel as free play.
let guided=true, index=0, remaining=0, locked=false, playing=false, token=0;
const lesson=[
 ['k7','C · B','Find the roots','White key 5 plays C. Tap it to hear the bare note.'],
 ['k11','E · M','Find E','White key 7. C to E is a major third.'],
 ['k12','F · Q','Find F','White key 8. E to F is just a half step. Our six bars are Cmaj7 · Em · Cmaj7 · Em · Fmaj7 · Cmaj7.'],
 ['e2','PRESETS +1','Choose the attack','Turn PRESETS one click right to FM PLUCK. Its short tail leaves space between notes.',1],
 ['k3','M7 · D','Build Cmaj7','Tap the second upper key to select major seventh. It sets the chord type silently.'],
 ['k7','C · B','Hear the whole chord','Play C. Listen for C E G B sounding together. The bass doubles C below.'],
 ['b8','ARP · F9','Open Arpeggio','Press ARP. Opening the page leaves the effect off.'],
 ['e3','K1 +1','Switch the arp on','Turn knob 1 right. Up plays from the lowest note to the highest.',1],
 ['k7','C · B','Listen to Up','Hold C for a couple of seconds. Hear C E G B, then the jump down to C.',0,1600],
 ['e4','K2 +3','Make it go up and down','Turn knob 2 through Down and Inclusive to Exclusive. Exclusive skips duplicate end notes.',3],
 ['e6','K4 +2','Set sixteenths','Turn knob 4 to 1/16. Keep K3 at one octave. Four notes will fit in each beat.',2],
 ['e0','SELECT +1','Open Feel','Turn SELECT right once to reach the tempo, gate, swing and latch controls.',1],
 ['e3','K1 −31','Set 69 BPM','Turn K1 left from 100 to 69. Leave gate at 70%, swing at 50% and latch off.',-31],
 ['b6','HOME','Return to the keys','Press HOME. ARP stays lit.'],
 ['k7','C · B','Check the bounce','Hold C. The six-note cycle is C E G B G E. Count four pulses per beat and notice where B lands.',0,2200],
 ['b9','SEQ · F10','Prepare a second part','Press SEQ for Metronome. The arp stays live while the sequencer handles the pad.'],
 ['e0','SELECT −1','Pick Sequencer','Turn SELECT left from Rhythm machine to Sequencer.',-1],
 ['b9','SEQ · F10','Open pattern A','Press SEQ again. Start with an empty pattern so you can hear exactly what you add.'],
 ['e1','ALGORITHM +2','Select Layer','Move from Chords through Bass to Layer. This part has its own sound.',2],
 ['e4','K2 +4','Choose Sweep Pad','Turn K2 from Soft Lead to Sweep Pad. Its longer swell contrasts with the pluck.',4],
 ['b4','EDIT · F5','Open the grid','Press EDIT. At 69 BPM the grid shows 8 steps per bar. SELECT moves the cursor.'],
 ['e5','K3 +2','Set six bars','Increase BARS from 4 to 6. The first two bars will stay empty.',2],
 ['e3','K1 +7','Sustain each chord','Increase LENGTH from 1 to 8 steps. Each tap now writes one full bar.',7],
 ['e0','SELECT +16','Leave room for the intro','Move two bars ahead to bar 3, step 1. Keep steps 1–16 empty.',16],
 ['k7','C · B','Bar 3 · Cmaj7','M7 is still selected. Tap C to write C E G B. Listen for the pad swelling.'],
 ['e0','SELECT +8','Move to bar 4','Advance eight steps to the next downbeat.',8],
 ['k22','m · 7','Change to minor','Tap the upper lowercase m key. This changes the quality without writing a note.'],
 ['k11','E · M','Bar 4 · Em','Tap E to write E G B. These three notes were already inside Cmaj7.'],
 ['e0','SELECT +8','Move to bar 5','Advance eight more steps.',8],
 ['k3','M7 · D','Restore major seventh','Tap M7 again before entering F.'],
 ['k12','F · Q','Bar 5 · Fmaj7','Tap F to write F A C E. Listen for the E just below the next F.'],
 ['e0','SELECT +8','Move to bar 6','Advance eight steps to the final bar.',8],
 ['k7','C · B','Bar 6 · Cmaj7','Tap C. C and E carry through from Fmaj7.'],
 ['b6','HOME','Bring the parts together','Return Home. Play will start your pad sequence. Hold C for bars 1 and 3, Em for 2 and 4, Fmaj7 for 5 and Cmaj7 for 6.'],
 ['b10','PLAY · Space','Perform the loop','Press Play. The browser will hold the arp keys for one pass over your pattern. Then try the same changes yourself.']
];
const mark=c=>{svg.querySelectorAll('.target').forEach(el=>el.classList.remove('target'));if(c)svg.querySelector('[data-c="'+c+'"]')?.classList.add('target')};
function teach(){
  const row=lesson[index];
  mark(row?.[0]);remaining=row?.[4]||0;
  $('step').textContent=row?(index+1)+' / '+lesson.length:'LIVE';
  $('title').textContent=row?row[2]:'Your turn';
  $('instruction').textContent=row?row[3]:'Play starts or stops the pad. Hold each root for four beats. Use D for M7 and 7 for minor only when the quality changes. Start with M7 selected.';
  $('assist').hidden=!row;
  $('assist').textContent=row?'Try '+row[1]:'';
  $('transport').hidden=!!row;
  status(row?'Use the highlighted control or the Try button.':'B · 7 M · D B · 7 M · D Q · B');
}
function guideInput(c,n){
  if(!guided||index>=lesson.length)return true;
  if(!node||locked||$('running').hidden)return false;
  const [expected,label,,,delta]=lesson[index];
  if(c!==expected||delta&&Math.sign(n)!==Math.sign(remaining)){
    status('Try '+label+' next. Other controls are paused for this step.');
    return false;
  }
  if(delta){
    remaining-=n;
    if(remaining){status('Keep turning · '+remaining+' clicks remaining');return true}
  }
  locked=true;
  if(c==='b10'){
    playing=true;mark();$('assist').hidden=true;
    post({type:'perform'});
    return false;
  }
  return true;
}
function advance(){
  if(!guided||!locked||playing)return;
  const id=token;
  setTimeout(()=>{if(id!==token)return;locked=false;index++;teach()},150);
}
$('assist').onclick=()=>{
  if(locked||!guided||!lesson[index])return;
  const [c,,,,,duration]=lesson[index],id=token;
  svg.focus({preventScroll:true});
  if(c[0]==='e')turn(+c.slice(1),remaining);
  else {hold(c,'coach',true);setTimeout(()=>{if(id===token)hold(c,'coach',false)},duration||220)}
};
$('build').onclick=()=>selectCourse(null,'Build the arp loop',true);
function performFrame(bar){
  if(!playing)return;
  if(bar===6){playing=false;locked=false;index++;teach();return}
  $('title').textContent='Bar '+(bar+1)+' / 6 · '+['Cmaj7','Em','Cmaj7','Em','Fmaj7','Cmaj7'][bar];
  $('instruction').textContent=(bar<2?'Pluck only':'Pluck + your pad')+' · '+['M7 + C','minor + E','M7 + C','minor + E','M7 + F','M7 + C'][bar];
  mark(['k7','k11','k7','k11','k12','k7'][bar]);status('Playing one pass · turn Volume down to mute.');
}

requestAnimationFrame(splash);
