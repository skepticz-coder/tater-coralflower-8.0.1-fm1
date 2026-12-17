from render import lesson, walk_pack, Path, np, rms, wave
from pack_course import local_validator,compile_course,envelope
import tempfile
from harmony import extract
with tempfile.TemporaryDirectory() as d:
    d=Path(d)
    val=local_validator(d)
    for i,name in enumerate(['FM6:SAW BASS','VA:PUNCH BASS','FM6:SOLID BASS','VA:SYNC BASS','VA:RUBBER BASS','VA:FAT BASS','VA:WOOD BASS']):
        f=d/'lesson.md'
        f.write_text(lesson.read_text().replace("FM6:SAW BASS",name).replace('mix 81 56','mix 42 92'))
        w=d/f'{i}.wav'
        walk_pack([f],envelope(compile_course([f],val)),Path('build/parity/test_ui'),wav=w)
        with wave.open(str(w)) as a:
            y=np.frombuffer(a.readframes(a.getnframes()),'<i2').reshape(-1,2).mean(1)/32768
        print('SWEEP',name,round(rms(y[44100:6*44100]),4),round(rms(y[9*44100:30*44100]),4),round(abs(y).max(),3),[z['chord'] for z in extract(22050,y[::2],68)][:11])
