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
