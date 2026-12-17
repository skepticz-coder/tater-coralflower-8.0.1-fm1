# SPDX-License-Identifier: GPL-3.0-only
"""Package the actual CoralFlower emulator and TATER player as one offline HTML."""
from pathlib import Path
from base64 import b64encode
import json, os
base=Path(__file__).parent
web=Path('firmware/tools/emu/web')
def splice(text,old,new):
    if text.count(old)!=1: raise ValueError('Upstream panel changed at '+old)
    return text.replace(old,new)
worklet=(web/'worklet.js').read_text()
worklet=splice(worklet,'ex.web_boot();','''ex.web_boot();
        if(m.course){
          if(m.course.length>49152)throw Error("Pack too large");
          new Uint8Array(this.mem.buffer,ex.lesson_ptr(),m.course.length).set(m.course);
          if(!ex.lesson_mount(m.course.length))throw Error("C4 rejected the lesson contents");
        }''')
worklet=splice(worklet,'type: "frame",','type: "frame", step: ex.lesson_step ? ex.lesson_step() : 0,')
emu=(web/'emu.js').read_text()
emu=emu[:emu.index('  const getBytes =')]+(base/'controls.js').read_text()+'''
  const wasmP = Promise.resolve(decode64(embeddedWasm).buffer);
  status("Ready. Start the lesson or choose Free play.");
'''+emu[emu.index('  $("start").onclick'):]
for old,new in [
    ('indexedDB.open("coralflower-fm1"', 'indexedDB.open("coralflower-tater-web-v1"'),
    ('$("start").disabled = true;', 'busy=true; $("error").textContent=""; $("start").disabled = true;'),
    ('const ctx = new AudioContext','const ctx = audio = new AudioContext'),
    ('await ctx.audioWorklet.addModule("worklet.js");','''await ctx.resume();
      const url="data:text/javascript;charset=utf-8,"+encodeURIComponent(workletCode);
      await ctx.audioWorklet.addModule(url)'''),
    ('node.connect(ctx.destination);','''gain=ctx.createGain();gain.gain.value=+$("vol").value/100;
      node.connect(gain);gain.connect(ctx.destination);
      const current=node;
      node.onprocessorerror=()=>{if(node===current)failed("Audio processor stopped. Restart the instrument.")};'''),
    ('wasm: bytes.slice(0), flash, master','wasm: course?bytes.slice(0):decode64(freeWasm).buffer, flash: course?null:flash, master, course'),
    ('status("Could not start: " + err.message);','failed("Could not start: " + err.message);'),
    ('if (m.fb) drawFb(m.fb);','showStep(m.step); if (m.fb) drawFb(m.fb);'),
    ('$("gate").hidden = true;', 'busy=false;$("gate").hidden = true;$("running").hidden=false;'),
    ('status(m.version + " is running. The lower keys play roots; hold an upper key to change the chord type.");','showStep(0);'),
    ('else if (m.type === "flash") flashSave(m.data);','else if (m.type === "flash" && !course) flashSave(m.data);'),
    ('status("The emulator failed: " + m.message);','failed("The emulator failed: " + m.message);')
]: emu=splice(emu,old,new)
def embed(path):return b64encode(Path(path).read_bytes()).decode()
data='const freeWasm="'+embed('build/free.wasm')+'",embeddedWasm="'+embed('build/coralflower.wasm')+'",embeddedLesson="'+embed('build/pad-entry.tcf4')+'",workletCode='+json.dumps(worklet)+';'
html=(base/'index.html').read_text()
for key,val in [('SOURCE','https://github.com/skepticz-coder/tater-coralflower-8.0.1-fm1/tree/'+os.environ.get('GITHUB_SHA','feature/coralflower-reconstruction')),('/*KEYMAP*/',(web/'keymap.js').read_text()),('/*DATA*/',data),('/*EMU*/',emu)]:
    html=splice(html,key,val)
out=Path('build/site')
out.mkdir(exist_ok=True)
(out/'index.html').write_text(html)
(out/'.nojekyll').touch()
