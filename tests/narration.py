"""Check both voices and actual decoded speech in each caption interval."""
from array import array
import subprocess
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':390,'height':844})
    page.on('pageerror',lambda e: print(e,flush=True))
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    peaks=[]
    for voice in ['female','male']:
        page.select_option('#voice',voice)
        page.click("#play")
        page.wait_for_selector("#wav",timeout=90000)
        with page.expect_download() as wav:
            page.click("#wav")
        import wave
        with wave.open(str(wav.value.path())) as sound:
            assert sound.getnframes()==48000*15
        page.click("#play")
        page.click('#record')
        page.wait_for_function("!document.querySelector('#record').disabled", timeout=125000)
        assert page.is_visible('#download'),page.inner_text('#message')
        with page.expect_download() as event:
            page.click('#download')
        movie=event.value.path()
        packets=subprocess.check_output([
            'ffprobe','-v','error','-select_streams','a:0','-show_entries','packet=pts_time',
            '-of','csv=p=0',movie]).decode().splitlines()
        pts=[float(line.split(',')[0]) for line in packets if line]
        print(len(pts),min(b-a for a,b in zip(pts,pts[1:])),max(b-a for a,b in zip(pts,pts[1:])),flush=True)
        assert len(pts)>100 and all(b>a for a,b in zip(pts,pts[1:])), 'audio packet timing'
        samples=array('h', subprocess.check_output([
            'ffmpeg','-v','error','-i',movie,'-vn','-ac','1','-ar','48000','-f','s16le','-']))
        assert 14*48000<len(samples)<16*48000,len(samples)
        windows=[max(map(abs,samples[i:i+72000])) for i in range(0,720000,180000)]
        print(voice,len(samples)/48000,windows,flush=True)
        assert min(windows)>1000
        peaks.append(windows)
        page.click('#next')
        assert 'CC BY' in page.input_value('#post')
        page.locator('nav button').nth(1).click()
    assert peaks[0]!=peaks[1]
    browser.close()
