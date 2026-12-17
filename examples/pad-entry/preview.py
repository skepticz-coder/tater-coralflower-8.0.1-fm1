"""Optional, local-only analysis of the artist's public store preview."""
import json,subprocess,tempfile,urllib.request,urllib.parse
from pathlib import Path
from harmony import extract, samples, inspect
with tempfile.TemporaryDirectory() as d:
    url='https://itunes.apple.com/lookup?id=1839355724&country=US'
    with urllib.request.urlopen(url,timeout=15) as fp:
        song=json.load(fp)['results'][0]
    assert song['trackId']==1839355724 and 'hijaq' in song['artistName'].lower()
    u=song['previewUrl']
    host=urllib.parse.urlparse(u).hostname
    print("Preview origin",host)
    assert host.endswith(('.mzstatic.com','.apple.com','.itunes.com'))
    u=urllib.parse.urlparse(u)._replace(scheme='https').geturl()
    f=Path(d)/'sample.m4a'
    with urllib.request.urlopen(u,timeout=15) as fp:
        f.write_bytes(fp.read(5000000))
    import imageio_ffmpeg
    wav=Path(d)/'sample.wav'
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-i',str(f),'-ac','1','-ar','24000',str(wav)],check=True)
    f=wav
    print('REFERENCE',inspect(f))
    rate,x=samples(f)
    for s in extract(rate,x,69,2): print('REFSEG',s['start'],s['chord'],s['pitches'])
    import numpy as np
    def bands(rate,x):
        spec=abs(np.fft.rfft(x[:len(x)//rate*rate].reshape(-1,rate)*np.hanning(rate))).mean(axis=0)
        return np.round([np.linalg.norm(spec[a:b])/np.linalg.norm(spec) for a,b in [(40,125),(125,250),(250,550),(550,1400),(1400,5000)]],3)
    print("REFBANDS",bands(rate,x))
    if Path("build/audition/CoralFlower-native.wav").exists():
        sr,y=samples("build/audition/CoralFlower-native.wav")
        print("SIMBANDS",bands(sr,y[sr*8:sr*37]))
    # Adopt the detected pulse. The preview starts roughly half a bar before a chord change.
    from draft import lesson
    import sys
    sys.path.insert(0,'port/c4')
    from pack_course import local_validator,compile_course,envelope
    from walk import walk_pack
    md,report=lesson(f,offset=1.74,bars=8)
    print("DRAFT",report["grid_bpm"],[z["chord"] for z in report["segments"]])
    draft=Path(d)/'01-draft.md'
    draft.write_text(md)
    pack=envelope(compile_course([draft],local_validator(Path(d))))
    walk_pack([draft],pack,Path('build/parity/test_ui'))
    print('PASS public preview to native C4 playback')
