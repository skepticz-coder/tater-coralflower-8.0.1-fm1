"""Exercise the packaged course through the real native firmware input loop."""
from pathlib import Path
import sys, wave, json
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path('port/c4').resolve()))
from walk import walk_pack
from pack_course import validate

folder = Path('build/audition')
folder.mkdir(exist_ok=True)
lesson = Path(__file__).with_name('01-pad.md')
pack = validate(Path('build/pad-entry.tcf4').read_bytes())
audio = folder/'CoralFlower-native.wav'
screens = folder/'screens'
walk_pack([lesson], pack, Path('build/parity/test_ui'), wav=audio,
          screens=screens, wrong={8:'tap D4'})
for file in screens.glob('*.ppm'):
    Image.open(file).save(file.with_suffix('.png'))
    file.unlink()
with wave.open(str(audio)) as w:
    assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (44100,2,2)
    x=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).astype(float)/32768
rms=lambda a: float(np.sqrt(np.mean(a*a)))
metrics={'duration':round(len(x)/44100,3),'peak':float(abs(x).max()),
         'rail_samples':int((abs(x)>=32767/32768).sum()),
         'rms_per_second':[round(rms(x[i:i+44100]),5) for i in range(0,len(x),44100)],
         'screens':len(list(screens.glob('*.png')))}
print('NATIVE',json.dumps(metrics))
(folder/'metrics.json').write_text(json.dumps(metrics,indent=2))
assert len(x)>37*44100 and rms(x)>.0001
assert min(metrics['rms_per_second'][2:37])>.00001
print('PASS native stereo, screen capture and wrong-root rejection')

from pack_course import local_validator, compile_course, envelope
import tempfile
from harmony import extract
print('NATIVE CHORDS',[s['chord'] for s in extract(22050,x[::2].mean(axis=1),69)][:12])
with tempfile.TemporaryDirectory() as tmp:
    tmp=Path(tmp)
    source=tmp/'01-pad.md'
    source.write_text(lesson.read_text().replace('song A B','mute A bass\nmute B bass\nsong A B'))
    backing=envelope(compile_course([source],local_validator(tmp)))
    isolated=tmp/'isolated.wav'
    walk_pack([source], backing,Path('build/parity/test_ui'),wav=isolated)
    with wave.open(str(isolated)) as w:
        pad=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2)
    assert rms(pad[8*44100:38*44100].astype(float)) > 25
    start=int(8*60/69*44100)
    end=int(48*60/69*44100)
    for name,data in [('Backing',pad[start:end]),('Loop',np.rint(x[:end]*32768).astype('<i2'))]:
        with wave.open(str(folder/(name+'.wav')),'wb') as w:
            w.setparams((2,2,44100,0,'NONE',''))
            w.writeframes(data.tobytes())
    print('PASS backing solo',len(pad))
assert metrics['rail_samples']==0
assert metrics['duration']>=41
assert 0.8<rms(x[8*44100:36*44100])/rms(x[44100:6*44100])<4
