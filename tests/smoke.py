"""Run against a local static server on port 8090."""
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, tempfile.TemporaryDirectory() as directory:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':390,'height':844})
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8090/')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('.themes button')
    page.fill('#topic','テスト')
    for n in (60,30,15):
        page.select_option('#seconds',str(n))
        assert str(n)+'秒' in page.input_value('#prompt')
    page.fill('#script','テスト動画\n字幕の確認')
    page.click('#next')
    page.fill('#caption','紹介')
    assert page.is_disabled('#copyPost')
    page.check('#ad')
    page.check('#rights')
    assert page.is_enabled('#copyPost')
    assert page.input_value('#post').startswith('広告｜PR')
    page.locator('nav button').nth(3).click()
    page.fill('#income','50000')
    page.fill('#views','300')
    page.click('form button')
    page.reload()
    assert '50%' in page.inner_text('#ratio')
    page.click('#recent button')
    assert page.input_value('#topic')=='テスト'
    sound=Path(directory)/'sound.wav'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','sine=duration=15',str(sound)],check=True)
    seconds=int(os.getenv('SECONDS_TEST','15'))
    page.select_option('#seconds',str(seconds))
    expected=seconds
    if seconds==15:
        page.set_input_files('#audio',sound)
        page.wait_for_selector("#syncControls")
        expected=seconds+2
    page.click('#record')
    page.wait_for_selector('#download',timeout=(seconds+15)*1000)
    with page.expect_download() as download:
        page.click('#download')
    movie=download.value.path()
    import json
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',movie]))
    streams={s['codec_type']:s for s in info['streams']}
    assert ('audio' in streams)==(seconds==15)
    assert (streams['video']['width'],streams['video']['height'])==(720,1280)
    stamps=subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','packet=pts_time','-of','csv=p=0',movie])
    length=max(map(float,stamps.splitlines()))
    print("Last frame",length,flush=True)
    assert abs(length-expected)<1
    assert not errors,errors
    print(download.value.suggested_filename,length,'OK')
    browser.close()
