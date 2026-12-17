"""Audition preset/level candidates and compare normalized energy to the release preview."""
from pathlib import Path
import numpy as np, tempfile, sys, re
sys.path.insert(0,'port/c4')
from walk import walk_pack
from pack_course import local_validator,compile_course,envelope
from harmony import extract,samples
ref=np.array([.447,.606,.414,.300,.171])
lesson=Path(__file__).with_name('01-pad.md')
with tempfile.TemporaryDirectory() as tmp:
    d=Path(tmp)
    val=local_validator(d)
    for name in ['FM6:SAW BASS','VA:PUNCH BASS','FM6:SOLID BASS','VA:SYNC BASS','VA:RUBBER BASS','VA:FAT BASS','VA:WOOD BASS']:
        for chord,bass in [(59,89),(60,78),(68,94)]:
            f=d/'lesson.md'
            text=re.sub(r'sounds VA:WARM PAD, [^,]+,',f'sounds VA:WARM PAD, {name},',lesson.read_text())
            f.write_text(re.sub(r'mix [0-9 ]+',f'mix {chord} {bass} 50 0',text))
            w=d/'candidate.wav'
            walk_pack([f],envelope(compile_course([f],val)),Path('build/parity/test_ui'),wav=w)
            sr,y=samples(w)
            w.unlink()
            x=y[sr*8:sr*34]
            z=abs(np.fft.rfft(x.reshape(-1,sr)*np.hanning(sr))).mean(axis=0)
            bands=np.array([np.linalg.norm(z[a:b])/np.linalg.norm(z) for a,b in [(40,125),(125,250),(250,550),(550,1400),(1400,5000)]])
            ratio=np.std(x)/np.std(y[sr:sr*6])
            print('MATCH',round(np.linalg.norm(bands-ref),3),name,chord,bass,round(ratio,2),np.round(bands,2))
