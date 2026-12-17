# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil, os
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('google-chrome'),args=['--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1360,'height':880})
    page.on('pageerror',lambda e: print('Browser error',e,flush=True))
    page.on('console',lambda e: print('Browser console',e.text[:180],flush=True))
    # Tap the browser output in this test only. No microphone or system recording.
    page.add_init_script("""window.outputPeak=0;
    const connect=GainNode.prototype.connect;
    GainNode.prototype.connect=function(dest,...rest){
      if(dest===this.context.destination){
        const meter=this.context.createAnalyser();
        connect.call(this,meter);
        const samples=new Float32Array(meter.fftSize);
        const interval=setInterval(()=>{
          if(this.context.state==='closed'){clearInterval(interval);return}
          meter.getFloatTimeDomainData(samples);
          for(const v of samples) window.outputPeak=Math.max(window.outputPeak,Math.abs(v));
        },50);
      }
      return connect.call(this,dest,...rest)
    }""")
    page.goto(Path('build/site/index.html').resolve().as_uri())
    def shot(name):
        page.screenshot(path='build/'+name+'.png')
        print(name,page.locator('#status').inner_text(),page.locator('#step').inner_text(),page.locator('#error').inner_text(),flush=True)
    def key(k):
        page.keyboard.press(k,delay=125)
        page.wait_for_timeout(250)
    def step(n,timeout=6000):
        page.wait_for_function("n=>document.querySelector('#step').textContent===n",arg=n,timeout=timeout)
    try:
        page.set_input_files('#pick',{'name':'bad.tcf4','mimeType':'application/octet-stream','buffer':b'bad'})
        assert page.locator('#error').inner_text()
        page.click('#start')
        page.wait_for_selector('#running',state='visible',timeout=10000)
        page.wait_for_timeout(540)
        page.on('dialog',lambda d:d.accept())
        for i in range(1,36):
            step(str(i)+' / 35')
            if i==1:
                page.click('[data-c="k7"]')
            else:
                page.click('#assist')
        page.wait_for_function("document.querySelector('#title').textContent.includes('Bar 3')",timeout=13000)
        shot('arp')
        page.evaluate('window.outputPeak=0')
        step('LIVE',20000)
        assert .001<page.evaluate('window.outputPeak')<1
        page.click('#demo')
        page.click('#start')
        page.wait_for_timeout(650)
        shot('welcome')
        page.click('#next')
        step('LESSONS')
        page.wait_for_timeout(300)
        page.click('#next')
        step('STEP 2')
        shot('lesson')
        key('Space')
        step('STEP 3')
        step('STEP 4',18000)
        shot('pad')
        peak=page.evaluate('window.outputPeak')
        print('Browser audio peak',peak,flush=True)
        assert .001 < peak < 1
        step('STEP 7',65000)
        key('Space')
        step('STEP 8')
        key('n')
        step('STEP 8')
        for k in 'qbqbnbmq':key(k)
        step('STEP 9')
        key('=')
        step('DONE')
        shot('done')
        page.click('#free')
        page.click('#start')
        page.wait_for_selector('#running',state='visible',timeout=10000)
        page.wait_for_timeout(4600)
        page.evaluate('window.outputPeak=0')
        page.locator('#panel').focus()
        page.click('[data-c="k7"]')
        page.wait_for_timeout(500)
        shot('free')
        print('Free play peak', page.evaluate('window.outputPeak'),flush=True)
        assert page.evaluate('window.outputPeak')>.001

        page.set_input_files('#pick','build/pad-entry.tcf4')
        page.wait_for_function("document.querySelector('#title').textContent==='pad-entry.tcf4'")
        page.click('#start')
        page.wait_for_selector('#running',state='visible',timeout=10000)
        page.wait_for_timeout(450)
        key('=')
        step('LESSONS')
        print('PASS browser audio worklet, full lesson, wrong key, free play and file import')
    finally:
        shot('last')
        browser.close()
