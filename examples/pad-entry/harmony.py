"""Estimate chord labels from local music on a regular beat grid. NumPy only.

python harmony.py recording.wav --bpm 68 --beats 4 --offset 0
Use --beats 2 to inspect half bars, or --bpm 0 to estimate pulse.
Intervals, relative fit and runner-up are evidence for review, not probabilities.
"""
import argparse
import json
import numpy as np
from analyze import inspect, samples


NAMES = "C C# D Eb E F F# G Ab A Bb B".split()
FORMS = {
    "": (0, 4, 7), "m": (0, 3, 7), "dim": (0, 3, 6),
    "aug": (0, 4, 8), "sus2": (0, 2, 7), "sus4": (0, 5, 7),
    "maj7": (0, 4, 7, 11), "m7": (0, 3, 7, 10), "7": (0, 4, 7, 10),
    "m7b5": (0, 3, 6, 10), "maj7(no3)": (0, 7, 11),
    "7(no3)": (0, 7, 10), "5": (0, 7),
}


def chroma(rate, x):
    """Find peaks in overlapping Hann windows and attenuate upper partials."""
    n = min(len(x), round(rate * .34))
    hop = max(1, round(rate * .105))
    window = np.hanning(n)
    fft_len = 1 << (2 * n - 1).bit_length()
    hz = rate / fft_len
    rows = []
    bass = np.zeros(12)
    for start in range(0, len(x) - n + 1, hop):
        spec = abs(np.fft.rfft(window * x[start:start+n], fft_len))[:int(1450/hz)]
        k = np.where((spec[1:-1] > spec[:-2]) & (spec[1:-1] >= spec[2:]))[0]+1
        k = k[(k*hz >= 40) & (spec[k] > .085*spec.max())]
        row = np.zeros(12)
        if len(k):
            # Quadratic interpolation keeps low bass notes on the correct semitone.
            a, b, c = spec[k-1], spec[k], spec[k+1]
            f = (k + .5*(a-c)/(a-2*b+c))*hz
            strength = b/b.max()
            for i in range(len(f)):
                r = f[i+1:]/f[i]
                h = np.rint(r)
                matches = (h >= 2) & (h <= 6) & (abs(r-h) < .025*h)
                strength[i+1:] -= np.where(matches, max(0, strength[i])*.95/h, 0)
            pc = np.rint(69+12*np.log2(f/440)).astype(int) % 12
            valid = np.flatnonzero(strength > .12)
            if valid.size:
                np.maximum.at(row, pc[valid], strength[valid])
                bass[pc[valid[0]]] += strength[valid[0]]
        rows.append(row)
    # Spread the evidence across held voices and repeated short arpeggio notes.
    data = np.array(rows)
    return .6*data.mean(0)+.4*np.quantile(data,.85,axis=0), bass/max(1,bass.sum())


def identify(rate, x):
    if len(x) < rate*.12 or np.max(abs(x)) < 1e-4:
        return {"chord": "N", "pitches": []}
    energy, bass = chroma(rate, x)
    pitches = [NAMES[i] for i in np.where(energy > .23*energy.max())[0]]
    if len(pitches) < 2:
        return {"chord": "N", "pitches": pitches}
    vec = energy / np.linalg.norm(energy)
    ranked = []
    for root, name in enumerate(NAMES):
        for suffix, intervals in FORMS.items():
            score = sum(vec[(root+i)%12] for i in intervals)/len(intervals)**.5
            ranked.append((score+.045*bass[root], name+suffix, score))
    ranked.sort(reverse=True)
    best, second = ranked[:2]
    return {"chord": best[1] if best[2] >= .77 else "N",
            "pitches": pitches, "fit": round(float(best[2]), 3),
            "alternate": second[1], "margin": round(float(best[0]-second[0]), 3)}


def extract(rate, audio, bpm, beats=4, offset=0):
    if not (20 <= bpm <= 320 and 1 <= beats <= 16 and 0 <= offset < len(audio)/rate):
        raise ValueError("Check BPM (20-320), beats (1-16), and offset in seconds")
    step = 60*beats/bpm
    result = []
    for i in range(int((len(audio)/rate-offset)/step+.5)):
        t = offset+i*step
        end = min(t+step, len(audio)/rate)
        segment = audio[round(t*rate):round(end*rate)]
        result.append(dict(start=round(t,3), end=round(end,3), **identify(rate, segment)))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clip")
    parser.add_argument("--bpm", type=float, default=0)
    parser.add_argument("--beats", type=int, default=4)
    parser.add_argument("--offset", type=float, default=0)
    args = parser.parse_args()
    tempo = args.bpm or inspect(args.clip)["pulse_bpm"]
    print(json.dumps({"bpm": tempo, "segments": extract(*samples(args.clip), tempo,
                     args.beats, args.offset)}, indent=2))
