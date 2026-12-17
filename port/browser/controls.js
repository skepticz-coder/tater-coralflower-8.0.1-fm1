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
let course=demoPack, audio=null, gain=null, busy=false, prevStep=null;
function selectCourse(body,title){
  if(busy)return;
  if(audio && !confirm('Restart this browser instrument? Unsaved edits will be lost.'))return;
  if(audio){ if(node){node.port.onmessage=null;node.disconnect()} audio.close();audio=null;node=null; }
  course=body;prevStep=null;
  $('title').textContent=title;$('step').textContent='';
  $('gate').hidden=false;$('running').hidden=true;
  $('start').disabled=false;$('start').textContent=course?'Start lesson':'Start free play';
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
  if(prevStep===n)return;
  prevStep=n;$('step').textContent=n>0?'STEP '+n:n===-2?'DONE':n===-1?'LESSONS':'';
  status(!course?'Ready to play. Use the panel or computer keyboard.':n===-2?'Lesson complete. Follow the screen to finish.':n===-1?'Turn SELECT to choose. Press OCT+ to start.':n===0?'Follow the screen. OCT+ confirms your choice.':'Follow the FM-1 screen. OCT− opens the lesson menu.');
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
  c.font='12px monospace';c.fillStyle='#dfcaee';c.fillText(course?'TATER   /   C4':'FREE PLAY',120,181);
}
requestAnimationFrame(splash);
