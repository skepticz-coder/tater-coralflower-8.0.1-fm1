"""Generate a CoralFlower C4 lesson plus audition stems. Python 3.11+, numpy."""
import numpy as np, wave, struct, pathlib, sys, re
out=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'preview')
out.mkdir(exist_ok=True,parents=True)
bpm=68
# Changes beyond the available MIDI are an arrangement from the chart.
patterns={'A':['C','E','C','E'],'B':['F','C','F','C','D','C','E']}
notes={'C':'C4 E4 G4 B4','E':'B3 E4 G4 B4','F':'C4 E4 F4 A4','D':'D4 F4 A4'}
arp={'C':'C2 G2 B2','E':'E2 G2 B2','F':'F2 A2 C3','D':'D2 F2 A2'}
order='AB'
lines=['# Lesson 1: Let the pad in','- **Phrase ROOTS:** F4 C4 F4 C4 D4 C4 E4','','## Backing',f'tempo {bpm}','kit Tight','swing 0','sounds VA:WARM PAD, FM6:SAW BASS, FM6:PLUCK','mix 81 56 50 0','song '+' '.join(order)]
events=[]
for key,bars in patterns.items():
    lines.append(f'pattern {key} {len(bars)}')
    count=0
    for j,c in enumerate(bars):
        def row(part,hits):
            global count
            count+=len(hits)
            lines.append(f'{part} {j+1} '+' '.join(f'{t+1}:{p.replace(" ","+")}/{d}' for t,p,d in hits))
            for t,p,d in hits:
                assert t+d<=16
                for n in p.split():
                    events.append((key,part,j*16+t,12*(int(n[1])+1)+'C D EF G A B'.index(n[0]),d))
        row('bass',[(beat+t,n,d) for beat in range(0,16,4) for t,n,d in zip([0,2,3],arp[c].split(),[2,1,1])])
        if key=='B' or j>=2: row('chords',[(0,notes[c],16)])
    assert count<=96
lines.append("""
## Steps
1. **Setup:** backing
2. **Strip:** Press [PLAY]. / Hear the low pulse.
   - **Do:** press PLAY
   - **Until:** song playing 1
3. **Strip:** Count 1 and a. / C G B then E G B.
   - **Wait:** 2 bars
4. **Strip:** Hear the pad enter. / Hold each chord.
   - **Wait:** until
   - **Until:** song playing 2
5. **Strip:** Fmaj7 to Cmaj7. / Keep C and E.
   - **Wait:** 2 bars
6. **Strip:** F to C again. / Then Dm, Cmaj7, Em.
   - **Wait:** until
   - **Until:** song playing 1
7. **Strip:** Press [PLAY] to stop.
   - **Do:** press PLAY
   - **Until:** stopped
8. **Strip:** Tap the pad roots. / F C F C D C E
   - **Lights:** ROOTS
   - **Do:** tap ROOTS
   - **Hint:** White keys 8 5 8 5 6 5 7.
9. **Card:** Try it again. / Hold for four beats.
   - **OCT+:** Finish

## Notes
Adapted from hijaq. https://youtu.be/Itn9lI0VK0U
Early rhythm reference https://onlinesequencer.net/4924297 by Thorin7642.
Later harmony guided by https://chordify.net/chords/just-turn-it-on-and-make-something-hijaq
Approximate, shortened arrangement. The root exercise checks order only.
""")
(out/'01-pad.md').write_text('\n'.join(lines),encoding='utf8')
sr=24000
step=15/bpm
total=sum(len(patterns[k])*16 for k in order)
stems=np.zeros((2,round(total*step*sr)))
def vl(n):
    b=[n&127]
    while n>=128:
        n>>=7
        b.insert(0,128|(n&127))
    return bytes(b)
def chunk(k,b):return k+struct.pack('>I',len(b))+b
tracks=[]
for ch,part in enumerate(['bass','chords']):
    data=b'\0\xff\x03'+vl(len(part))+part.encode()+bytes([0,192+ch,[38,89][ch]])
    if not ch:data+=b'\0\xffQ\3'+round(60000000/bpm).to_bytes(3,'big')
    offset=0
    messages=[]
    for key in order:
        for k,p,start,n,d in events:
            if k!=key or p!=part: continue
            i=round((offset+start)*step*sr)
            dur=d*step
            t=np.arange(min(stems.shape[1]-i,round((dur+.35)*sr)))/sr
            a=t*2*np.pi*440*2**((n-69)/12)
            env=(1-np.exp(-t*(13 if ch else 500)))*np.exp(-np.maximum(0,t-dur+.025)*(14 if ch else 65))
            if ch: sound=.122*(np.sin(a)+.47*np.sin(a*1.003)+.21*np.sin(2*a))*(.88+.12*np.cos(5*t))
            else: sound=.29*np.exp(-3*t)*(np.sin(a)+.52*np.sin(2*a)+.24*np.sin(3*a)+.15*np.sin(4*a))
            stems[ch,i:i+len(t)]+=env*sound
            messages.extend([((offset+start)*120,144+ch,n,83),((offset+start+d)*120,128+ch,n,0)])
        offset+=len(patterns[key])*16
    last=0
    for tick,*msg in sorted(messages):
        data+=vl(tick-last)+bytes(msg)
        last=tick
    tracks.append(chunk(b'MTrk',data+vl(total*120-last)+b'\xff/\0'))
(out/'Pad-entry.mid').write_bytes(chunk(b'MThd',struct.pack('>HHH',1,2,480))+b''.join(tracks))
assert not stems[1,:round(32*step*sr)].any()
for i in range(2,11):
    a,b=stems[:,round(i*16*step*sr):round((i+1)*16*step*sr)]
    assert np.linalg.norm(b)>.6*np.linalg.norm(a)
for name,v in [('Pad-entry',stems.sum(0)),('Pad-only',stems[1,round(32*step*sr):])]:
    v[-1200:]*=np.linspace(1,0,1200)
    with wave.open(str(out/(name+'.wav')),'wb') as f:
        f.setparams((1,2,sr,0,'NONE',''))
        f.writeframes((30000*np.tanh(v*1.6)).astype('<i2').tobytes())
print(len(events),'notes',total*step,'seconds')