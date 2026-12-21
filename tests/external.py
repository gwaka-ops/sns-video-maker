"""Compare two files locally and verify the selected frequency in the export."""
import subprocess
import tempfile
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':375,'height':812})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.fill('#script','iPhoneで確認\n詳しくはプロフィールへ！')
    page.select_option('#voice','file')
    page.check('#useReadings')
    assert page.input_value('#externalScript')=='アイフォーンで確認。\n詳しくはプロフィールへ!'
    files=[]
    for frequency,duration in [(440,19),(880,14)]:
        file=Path(tmp)/f'{frequency}.wav'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',
                        f'sine=frequency={frequency}:duration={duration}',str(file)],check=True)
        files.append(file)
    page.set_input_files('#audio',files)
    page.wait_for_selector('#extend')
    assert '30秒' in page.inner_text('#extend')
    page.fill('#externalCredit','音声 A')
    rows=page.locator('#candidates article')
    for i in [0,1]:
        rows.nth(i).get_by_text('試聴').click()
        page.wait_for_function("i=>sample?.ac.state==='running' && sample.ac.currentTime>0 && sample.player.buffer===session().tracks[i].buffer",arg=i)
    assert rows.first.get_by_text('試聴').is_visible()
    rows.nth(1).get_by_text('この声を使う').click()
    assert page.input_value('#externalCredit')==''
    assert not page.is_visible('#extend')
    page.fill('#externalCredit','音声 B')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#record')
    page.wait_for_selector('#download',timeout=45000)
    with page.expect_download() as event:
        page.click('#download')
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',event.value.path(),
        '-vn','-ac','1','-ar','8000','-f','s16le','-']),dtype='<i2')
    hz=np.abs(np.fft.rfft(pcm[8000:16000])).argmax()
    print('Exported frequency',hz)
    assert abs(hz-880)<=1
    page.click('#next')
    assert page.input_value('#post').endswith('音声 B')
    page.locator('nav button').nth(1).click()
    page.fill('#topic','テスト')
    page.fill('#intro','テスト用です')
    page.on('dialog',lambda d:d.accept())
    page.click('#bundle')
    assert page.input_value('#voice')=='file'
    assert '台本が変更' in page.inner_text('#trackStatus')
    page.reload()
    page.locator('nav button').nth(1).click()
    assert not rows.count() and page.input_value('#externalCredit')=='音声 B'
    assert not errors,errors
    browser.close()
