# Let the pad in

Short CoralFlower 8.0.1 C4 lesson prototype. This folder is an addition to davydegravy/tater-coralflower-8.0.1-fm1. No firmware or installable pack included.

## Listen and play

Count four beats per bar at 68 BPM. For each beat, say "one e and a". Play the root on one, hold through e, strike the middle note on and, then the highest note on a. Repeat on every beat.

| Start | Pad | Low figure on each beat |
|---|---|---|
| 0.00 | silent | C G B |
| 3.53 | silent | E G B |
| 7.06 | Cmaj7 | C G B |
| 10.59 | Em | E G B |
| 14.12 | Fmaj7 | F A C |
| 17.65 | Cmaj7 | C G B |
| 21.18 | Fmaj7 | F A C |
| 24.71 | Cmaj7 | C G B |
| 28.24 | Dm | D F A |
| 31.76 | Cmaj7 | C G B |
| 35.29 | Em | E G B |

Practice the pad alone. Hold each chord four beats. Keep C and E ringing across Fmaj7 and Cmaj7. Move F to G and A to B. Then play over the pulse. The lesson checks root order only. The score assigns VA:WARM PAD to Chords and FM6:SAW BASS to Bass. The WAV is an independent synth sketch.

## Reproduce

Use Python 3.11+ with numpy. Run python recreate.py preview, then python check.py. Run python analyze.py path/to/clip.mp4 with FFmpeg installed or pass a 16-bit PCM WAV directly. The analyzer estimates pulse and a possible new sustained layer from the upper-band energy floor. It does not infer chords or identify patches. The lesson arrangement is hand-authored. The test uses synthetic audio only.

For native validation place this folder under examples/pad-entry in the matching C4 repository. From the repository root run sh examples/pad-entry/simulate.sh on Linux with cc, Python, NumPy, Pillow and fontTools. It builds the simulator, runs native validation and walks the lesson before writing a pack. Native execution is pending. Never use this with the older tater4 player.

## References

[Original by hijaq.](https://youtu.be/Itn9lI0VK0U) � [Early MIDI study by Thorin7642](https://onlinesequencer.net/4924297) � [Chord chart](https://chordify.net/chords/just-turn-it-on-and-make-something-hijaq)

The later voicings, bass changes, sounds, transition points and shortened form are arrangement choices. Timing above refers to this demo only.