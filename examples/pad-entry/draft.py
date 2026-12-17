"""Make a reviewable C4 practice draft from local audio or video without narration."""
from pathlib import Path
import argparse, json
from analyze import samples, inspect
from harmony import NAMES, FORMS, extract

def lesson(src, tempo=None, offset=0, bars=8):
    if not 1 <= bars <= 16:
        raise ValueError('Choose 1 to 16 bars')
    rate,audio=samples(src)
    pulse=inspect(src) if len(audio)>=6*rate else {}
    bpm=tempo or pulse.get('pulse_bpm')
    if not bpm or not 30<=bpm<=300:
        raise ValueError('Supply --bpm between 30 and 300')
    segments=extract(rate,audio,bpm,4,offset)[:bars]
    if not segments or not any(s['chord']!='N' for s in segments):
        raise ValueError('No usable chords in this passage')
    text=['# Lesson 1: Find the change','','## Backing','tempo '+str(round(bpm)),
          'kit Tight','swing 0','sounds VA:WARM PAD, FM6:SAW BASS, FM6:PLUCK',
          'mix 59 89 50 0']
    if len(segments)>8: text.append('song A B')
    def pitch(i): return NAMES[i%12]+str(i//12-1)
    for i,s in enumerate(segments):
        if i%8==0: text.append(f"pattern {'AB'[i//8]} {min(8,len(segments)-i)}")
        if s['chord']=='N': continue
        root=max((n for n in NAMES if s['chord'].startswith(n)),key=len)
        form=FORMS[s['chord'][len(root):]]
        key=NAMES.index(root)
        tones='+'.join(pitch(48+key+k) for k in form)
        text += [f'chords {1+i%8} 1:{tones}/15', f'bass {1+i%8} 1:{pitch(36+key)}/14']
    target='song playing 1' if len(segments)>8 else 'pattern playing A'
    text+=['','## Steps','1. **Setup:** backing','2. **Strip:** Press [PLAY]. / Count four per bar.',
           '   - **Do:** press PLAY','   - **Until:** '+target]
    for j,s in enumerate(segments,3):
        label=s['chord'] if s['chord']!='N' else 'Rest'
        text += [f'{j}. **Strip:** Bar {j-2} / {label}', '   - **Wait:** 1 bar']
    text += [f'{len(segments)+3}. **Strip:** Press [PLAY] to stop.', '   - **Do:** press PLAY',
             '   - **Until:** stopped',f'{len(segments)+4}. **Card:** Try the roots now.', '   - **OCT+:** Finish']
    return '\n'.join(text)+'\n',dict(pulse=pulse,grid_bpm=bpm,segments=segments)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('clip',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--offset',type=float,default=0)
    cli.add_argument('--bpm',type=float)
    cli.add_argument('--bars',type=int,default=8)
    a=cli.parse_args()
    text,report=lesson(a.clip,a.bpm,a.offset,a.bars)
    a.output.mkdir(exist_ok=True,parents=True)
    with (a.output/'01-draft.md').open('x',encoding='utf8') as f: f.write(text)
    with (a.output/'analysis.json').open('x',encoding='utf8') as f: json.dump(report,f,indent=2)
