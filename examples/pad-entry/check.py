from analyze import inspect
import subprocess,sys,tempfile,pathlib,wave
root=pathlib.Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as td:
    d=pathlib.Path(td)
    subprocess.run([sys.executable,str(root/'recreate.py'),td],check=True)
    result=inspect(d/'Pad-entry.wav')
    assert abs(result['pulse_bpm']-69)<1,result
    assert abs(result['possible_layer_seconds']-480/69)<.25,result
    assert (d/'01-pad.md').read_text()==(root/'01-pad.md').read_text()
    assert (d/'Pad-entry.mid').read_bytes()[:14]==bytes.fromhex('4d546864000000060001000201e0')
    with wave.open(str(d/'Pad-only.wav')) as f:
        assert abs(f.getnframes()/f.getframerate()-10*240/69)<.001
    print('PASS synthetic audio, lesson reproducibility, MIDI header and pad duration',result)