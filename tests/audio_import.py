"""File-picker events, Safari-style MIME variations and decoded BGM mix."""
import subprocess
import tempfile
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':375,'height':812},is_mobile=True,has_touch=True)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.select_option('#voice','file')
    page.select_option('#music','sun')
    page.click('#fileOptions details summary')
    def wait_import():
        page.wait_for_function("!importing && !document.querySelector('#audio').disabled")
        return page.inner_text('#audioImport')
    def choose(data,selector='#audio'):
        with page.expect_file_chooser() as event:
            page.tap(selector)
        event.value.set_files(data)
        return wait_import()
    def make_audio(ext,hz,mime):
        file=Path(tmp)/('音声.'+ext)
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',f'sine=frequency={hz}:duration=13',
                        '-b:a','160k',str(file)],check=True)
        print(ext,file.stat().st_size,flush=True)
        return dict(name='音読テスト.'+ext.upper(),mimeType=mime,buffer=file.read_bytes())
    assert '0バイト' in choose(dict(name='empty.mp3',mimeType='',buffer=b''))
    assert 'デコード' in choose(dict(name='broken.wav',mimeType='audio/wav',buffer=b'broken'))
    assert '形式' in choose(dict(name='not.txt',mimeType='text/plain',buffer=b'not audio'),'#audioSingle')
    assert '受け取れません' in choose([])
    mp3=make_audio('mp3',720,'')
    m4a=make_audio('m4a',880,'application/octet-stream')
    wav=make_audio('wav',990,'text/plain')
    status=choose([mp3,m4a,wav])
    print(status,flush=True)
    assert status.count('追加しました')==3
    assert page.locator('#candidates article').count()==3
    assert page.evaluate('session().tracks.every(t=>Math.abs(t.seconds-13)<.15)')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    for i in range(3):
        page.locator('#candidates article').nth(i).get_by_text('試聴').click()
        page.wait_for_function("i=>sample?.ac.state==='running' && sample.ac.currentTime>0 && sample.player.buffer===session().tracks[i].buffer",arg=i)
    assert '追加しました' in choose(m4a,'#audioSingle')
    assert '4件' in choose(wav)
    page.click('#record')
    page.wait_for_selector('#download',timeout=55000)
    with page.expect_download() as event:
        page.click('#download')
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',event.value.path(),
        '-vn','-ac','1','-ar','8000','-f','s16le','-']),dtype='<i2')
    hz=np.abs(np.fft.rfft(pcm[8000:16000])).argmax()
    assert abs(hz-720)<=1,hz
    assert np.max(np.abs(pcm[112000:116000]))>100,'Missing BGM after narration'
    # Simulate a provider returning an unreadable file once and then succeeding.
    page.reload()
    page.locator('nav button').nth(1).click()
    page.click('#fileOptions details summary')
    page.evaluate("""()=>{
      const original=FileReader.prototype.readAsArrayBuffer
      FileReader.prototype.readAsArrayBuffer=function(){
        FileReader.prototype.readAsArrayBuffer=original
        this.dispatchEvent(new Event('error'))
        this.dispatchEvent(new Event('loadend'))
      }
    }""")
    assert '読み込めません' in choose([mp3,wav])
    page.click('#retryAudio')
    assert 'MP3' in wait_import()
    assert page.locator('#candidates article').count()==2
    # Resume after returning from a picker without input/change events.
    page.evaluate("""()=>{
      const input=document.getElementById('audio')
      const transfer=new DataTransfer()
      transfer.items.add(input.files[1])
      input.files=transfer.files
      pendingPicker=input
      window.dispatchEvent(new Event('focus'))
    }""")
    page.wait_for_function('session().tracks.length===3')
    assert not errors,errors
    browser.close()
    print('Audio import OK')
