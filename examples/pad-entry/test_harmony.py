"""Synthetic cross-key checks. Run from any folder with python test_harmony.py."""
import unittest
import numpy as np
from harmony import NAMES, extract, identify


RATE = 16000


def play(notes, seconds=1, detuning=0):
    t = np.arange(round(seconds*RATE))/RATE
    y = np.zeros_like(t)
    for pitch in notes:
        phase = 2*np.pi*440*2**((pitch-69+detuning/100)/12)*t
        y += .12*(np.sin(phase)+.3*np.sin(phase*2)+.18*np.sin(phase*3))
    return y


class TestHarmony(unittest.TestCase):
    def test_all_roots(self):
        for suffix, offsets in [("", [0,4,7]), ("m", [0,3,7]),
                                ("maj7", [0,4,7,11]), ("7", [0,4,7,10]),
                                ("m7", [0,3,7,10])]:
            for i, name in enumerate(NAMES):
                with self.subTest(expected=name+suffix):
                    sample = play([48+i+n for n in offsets], detuning=-9)
                    self.assertEqual(identify(RATE, sample)["chord"], name+suffix)

    def test_inversions_noise_and_offset(self):
        silence = np.zeros(RATE//2)
        phrase = np.r_[silence,play([53,57,62]),play([55,59,64,67]),
                       play([55,60,64,69]),play([48,52,57,65])]
        phrase += np.random.default_rng(42).normal(0,.007,len(phrase))
        bars = extract(RATE,phrase,120,2,.5)
        self.assertEqual([b["chord"] for b in bars],["Dm","Em","Am7","Fmaj7"])
        self.assertEqual(bars[-1]["end"],4.5)

    def test_arpeggio_and_silence(self):
        phrase = np.concatenate([play([note],.25) for note in [43,47,50,54]*2])
        self.assertEqual(identify(RATE,phrase)["chord"],"Gmaj7")
        self.assertEqual(identify(RATE,np.zeros(RATE))["chord"],"N")
        self.assertEqual(identify(RATE,play([60]))["chord"],"N")

    def test_invalid_grid(self):
        for bpm,beats,offset in [(0,4,0),(90,0,0),(90,4,-1),(90,4,10)]:
            with self.assertRaises(ValueError):
                extract(RATE,play([62]),bpm,beats,offset)


if __name__ == "__main__":
    unittest.main()
