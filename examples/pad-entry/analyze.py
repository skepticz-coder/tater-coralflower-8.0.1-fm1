"""Find a repeated pulse and sustained upper-register entry in instrumental clips.
Input must be local. No speech transcript or online service needed.
"""
import pathlib,sys,wave,subprocess,tempfile,json
import numpy as np
def samples(src):
    with tempfile.TemporaryDirectory() as temp:
        path=pathlib.Path(src)
        if path.suffix.lower()!='.wav':
            out=pathlib.Path(temp)/'audio.wav'
            subprocess.run(['ffmpeg','-v','error','-i',str(path.resolve()),'-t','180','-ac','1','-ar','24000','-c:a','pcm_s16le',str(out)],check=True)
            path=out
        with wave.open(str(path)) as f:
            if f.getsampwidth()!=2: raise ValueError('Use PCM16 WAV or a video with ffmpeg')
            rate=f.getframerate()
            return rate,np.frombuffer(f.readframes(180*rate),'<i2').reshape(-1,f.getnchannels()).mean(1)/32768
def inspect(src):
    rate,y=samples(src)
    if len(y)<rate*6 or abs(y).max()<.0001: raise ValueError('Need at least six seconds of audible music')
    hop=round(rate*.01)
    size=round(rate*.12)
    frames=np.lib.stride_tricks.sliding_window_view(y,size)[::hop]
    freq=np.fft.rfftfreq(size,1/rate)
    spec=np.vstack([np.abs(np.fft.rfft(frames[i:i+128]*np.hanning(size)))[:,freq<1400] for i in range(0,len(frames),128)])
    freq=freq[freq<1400]
    flux=np.maximum(0,np.diff(spec,axis=0)).sum(1)
    flux-=flux.mean()
    def score(lag):
        a,b=flux[lag:],flux[:-lag]
        return float(a@b/max(1e-12,np.linalg.norm(a)*np.linalg.norm(b)))
    period=max(range(35,112),key=score)
    bpm=60*rate/(hop*period)
    # A held upper voice raises the quietest upper-band energy throughout a beat.
    upper=np.linalg.norm(spec[:,(freq>205)&(freq<550)],axis=1)
    floor=np.array([np.percentile(upper[i:i+period],20) for i in range(0,len(upper)-period,period)])
    edge=max(range(2,len(floor)-1),key=lambda i:np.mean(floor[i:i+2])-np.mean(floor[i-2:i]))
    ratio=float(np.mean(floor[edge:edge+2])/max(1e-6,np.mean(floor[edge-2:edge])))
    return dict(pulse_bpm=round(bpm,2),pulse_correlation=round(score(period),3),possible_layer_seconds=round(edge*period*hop/rate,2) if ratio>1.4 else None,upper_band_ratio=round(ratio,2),note='Pulse may be double or half tempo. Layer detection is a heuristic.')
if __name__=='__main__':print(json.dumps(inspect(sys.argv[1]),indent=2))