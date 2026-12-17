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
    assert u.startswith('https://') and urllib.parse.urlparse(u).hostname.endswith('.mzstatic.com')
    f=Path(d)/'sample.m4a'
    with urllib.request.urlopen(u,timeout=15) as fp:
        f.write_bytes(fp.read(5000000))
    print('REFERENCE',inspect(f))
    rate,x=samples(f)
    print('CHORDS',[(s['start'],s['chord'],s['pitches']) for s in extract(rate,x,69,2)])
