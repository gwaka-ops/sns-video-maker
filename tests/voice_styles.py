"""Check the voice-only preview, punctuation gaps, settings and exported audio."""
import subprocess
import wave
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':390,'height':844})
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.fill('#script','こんにちは、こんにちは。こんにちは？')
    page.select_option('#voice','calm')
    assert page.input_value('#rate')=='90'
    def preview():
        page.click('#audition')
        page.wait_for_selector('#wav',timeout=90000)
        assert '停止' in page.inner_text('#audition')
        with page.expect_download() as wav:
            page.click('#wav')
        with wave.open(str(wav.value.path())) as stream:
            pcm=np.frombuffer(stream.readframes(stream.getnframes()),dtype='<i2').astype(float)
        page.click('#audition')
        return pcm

    def active(pcm):
        return np.flatnonzero(np.max(np.abs(pcm.reshape(-1,480)),axis=1)>150)
    slow=preview()
    gaps=sorted(np.diff(active(slow)))[-2:]
    print('two longest gaps (10ms)',gaps,flush=True)
    assert gaps[0]>=15 and gaps[1]>=29
    page.fill('#rate','120')
    fast=preview()
    assert active(fast)[-1]<active(slow)[-1]
    page.fill('#pitch','2')
    raised=preview()
    assert not np.array_equal(raised,fast)
    page.fill('#emphasis','140')
    dynamic=preview()
    assert not np.array_equal(raised,dynamic)
    page.select_option('#voice','happy')
    page.fill('#pitch','0.5')
    happy=preview()
    page.click('#record')
    page.wait_for_function("!document.querySelector('#record').disabled", timeout=120000)
    assert page.is_visible('#download'),page.inner_text('#message')
    with page.expect_download() as saved:
        page.click('#download')
    audio=subprocess.check_output(['ffmpeg','-v','error','-i',saved.value.path(),
        '-vn','-ac','1','-ar','48000','-f','s16le','-'])
    video=np.frombuffer(audio,dtype='<i2').astype(float)
    # Match the exported speech against the preview despite encoder delay.
    def match(ref):
        n=1<<20
        corr=np.fft.irfft(np.fft.rfft(video,n)*np.fft.rfft(ref,n).conj())
        return np.max(corr)/np.sqrt(np.sum(video**2)*np.sum(ref**2))
    print('export match',match(happy),flush=True)
    assert match(happy)>.7 and match(happy)>match(slow)
    page.click('#next')
    assert 'tohoku-f01-happy' in page.input_value('#post')
    page.reload()
    page.locator('nav button').nth(1).click()
    assert page.input_value('#pitch')=='0.5' and page.input_value('#voice')=='happy'
    browser.close()
