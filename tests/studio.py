"""Check exported product photos, music under narration and post drafts."""
from array import array
from io import BytesIO
import subprocess
from PIL import Image
from playwright.sync_api import sync_playwright

def photo(color):
    data = BytesIO()
    Image.new('RGB',(600,400),color).save(data,'PNG')
    return dict(name=color+'.png', mimeType='image/png', buffer=data.getvalue())

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.fill('#topic','収納 トレー')
    page.fill('#script','小物の整理に\n玄関で使ってみよう')
    page.click('#external summary')
    page.fill('#originName','自作テスト')
    page.fill('#terms','広告利用と加工可')
    page.check('#licensed')
    page.set_input_files('#photos',[photo('red'),photo('blue')])
    page.wait_for_selector('#strip img:nth-child(2)')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    for key,value in [('motion','slide'),('size','60'),('ink','#ffe473'),
                      ('music','night'),('voice','female')]:
        page.select_option('#'+key,value)
    page.fill('#speechVol','76')
    page.fill('#musicVol','40')
    page.fill('#hook','鍵はどこ？')
    page.fill('#cta','プロフィールへ')
    page.fill('#seek','950')
    assert page.inner_text('#time').startswith('14 ')
    page.click('#record')
    page.wait_for_function("!document.querySelector('#record').disabled",timeout=120000)
    assert page.is_visible('#download'),page.inner_text('#message')
    with page.expect_download() as event:
        page.click('#download')
    movie=event.value.path()
    def decode(*args):
        return subprocess.check_output(['ffmpeg','-v','error','-i',movie,*args,'-'])
    pcm=array('h',decode('-vn','-ac','1','-ar','48000','-f','s16le'))
    # Voice near the start of each scene, instrumental during the pauses.
    for start in [0,360000]:
        speech=max(map(abs,pcm[start:start+96000]))
        music=max(map(abs,pcm[start+192000:start+288000]))
        print('voice/music peaks',speech,music)
        assert speech>9000 and 300<music<speech
    frames=decode('-vf','fps=1,scale=72:128','-pix_fmt','rgb24','-f','rawvideo')
    def pixel(t,x,y):
        pos=(t*72*128+y*72+x)*3
        return tuple(frames[pos:pos+3])
    assert pixel(1,35,48)[0]>200 and pixel(10,35,48)[2]>200
    assert pixel(0,30,17)[0]>180 and pixel(13,30,17)[1]>150
    page.click('#next')
    for platform in ['TikTok','Instagram Reels','YouTube Shorts']:
        page.select_option('#platform',platform)
        page.click('#generate')
        text=page.input_value('#post')
        assert '収納 トレー' in text and '#収納トレー' in text and 'CC BY' in text
        assert page.is_disabled('#copyPost')
    page.reload()
    page.locator('nav button').nth(1).click()
    assert page.input_value('#musicVol')=='40' and not page.locator('#strip img').count()
    assert not errors,errors
    browser.close()
    print('Studio OK')
