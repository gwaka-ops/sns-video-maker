"""Exercise the editor with local H.264/AAC inputs and decode both exports."""
import json
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    files=[]
    for color,hz,ext in [('red',600,'mp4'),('blue',900,'mov')]:
        path=Path(tmp)/(color+'.'+ext)
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',
            f'color={color}:s=360x640:d=3:r=30','-f','lavfi','-i',f'sine=frequency={hz}:duration=3',
            '-vf',"drawbox=color=lime:t=fill:enable='lt(t,0.45)+gt(t,2.55)'",
            '-af',"volume=0:enable='lt(t,0.45)+gt(t,2.55)'",
            '-c:v','libx264','-c:a','aac',str(path)],check=True)
        files.append(path)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto('http://127.0.0.1:8090/')
    page.click('#aiHome')
    page.set_input_files('#cutFiles',files+[files[0]])
    page.wait_for_function('!document.querySelector("#cutFields").disabled')
    assert not errors,errors
    cards=page.locator('#cutList>div')
    assert cards.count()==3
    cards.last.get_by_text('削除').click()
    cards.first.get_by_text('↓').click()
    assert 'blue.mov' in cards.first.inner_text()
    for card in [cards.first,cards.last]:
        card.locator('input[type=number]').nth(1).fill('2.5')
        page.keyboard.press('Tab')
        card.locator('input[type=number]').first.fill('.5')
        page.keyboard.press('Tab')
    assert page.locator('#cutSeek').get_attribute('max')=='4'
    cards.first.locator('input[type=range]').fill('50')
    cards.first.locator('textarea').fill('WWWWWW')
    cards.first.locator('input[type=text]').fill('WWWWWW')
    cards.first.locator('summary').last.click()
    cards.first.locator('details input').first.fill('.55')
    page.keyboard.press('Tab')
    cards.last.locator('textarea').fill('WWW')
    page.fill('#cutProduct','新商品')
    page.fill('#cutShop','プロフィール')
    page.fill('#cutPrice','1,980円')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#cutPlay')
    page.wait_for_selector('#cutStop',state='hidden')
    print(page.inner_text('#cutStatus'),errors)
    assert '完了' in page.inner_text('#cutStatus')
    for size in [720,1080]:
        page.select_option('#cutSize',str(size))
        page.click('#cutSave')
        page.wait_for_selector('#cutStop',state='hidden',timeout=45000)
        print(size,page.inner_text('#cutStatus'),errors)
        assert page.is_visible('#cutDownload')
        with page.expect_download() as event:
            page.click('#cutDownload')
        path=event.value.path()
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',path]))
        tracks={s['codec_type']:s for s in info['streams']}
        assert tracks['video']['width']==size and tracks['video']['height']==size*16//9
        def decode(*args):
            return subprocess.check_output(['ffmpeg','-v','error','-i',path,*args,'-'])
        frames=np.frombuffer(decode('-vf','fps=30:start_time=0,scale=180:320','-pix_fmt','rgb24','-f','rawvideo'),np.uint8).reshape(-1,320,180,3)
        pcm=np.frombuffer(decode('-vn','-ac','1','-af','aresample=8000:first_pts=0','-f','s16le'),'<i2')
        freq=np.abs(np.fft.rfft(pcm[:len(pcm)//160*160].reshape(-1,160)))
        blue,red=freq[:,18],freq[:,12]
        transition=np.where(red>140000)[0][0]/50
        picture=np.where(frames[:,140,80,0]>180)[0][0]/30
        band=frames[:,195:217]
        caption=np.where(((band[:,:,:,0]>180)&(band[:,:,:,1]>160)&(band[:,:,:,2]<150)).sum(axis=(1,2))>50)[0][0]/30
        second=np.where((band.min(axis=3)>210).sum(axis=(1,2))>45)[0][0]/30
        ratio=np.median(blue[20:80])/np.median(red[120:180])
        print(event.value.suggested_filename,'duration',len(frames)/30,'volume',ratio,'audio',transition,'picture',picture,'captions',caption,second)
        # Green and silent handles before and after the selection must be gone.
        assert frames[:,140,80,1].max()<190
        assert np.count_nonzero(blue>90000)>=93 and np.count_nonzero(red>140000)>=93
        assert .4<ratio<.6 and abs(len(frames)/30-4)<.35
        assert abs(transition-2)<.25 and abs(transition-picture)<.2
        assert abs(caption-.65)<.2 and abs(second-transition)<.2
    assert not errors,errors
