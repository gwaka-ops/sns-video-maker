"""Licensed URL import, bundled graphics, narration and saved drafts."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':375,'height':812})
    errors=[]
    requests=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    def fixture(route):
        requests.append(route.request.url)
        assert 'cookie' not in route.request.headers
        route.fulfill(body=Path('icon.png').read_bytes(),content_type='image/png',
                      headers={'Access-Control-Allow-Origin':'*'})
    page.route('https://images.example/**',fixture)
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.fill('#search','美容')
    assert page.locator('#library button').count()==2
    page.click('#external summary')
    page.fill('#originName','確認用素材')
    page.fill('#terms','SNS広告・加工可')
    page.fill('#remote','https://images.example/test.png?version=22')
    page.click('#fetchPhoto')
    assert not requests
    page.check('#licensed')
    page.click('#fetchPhoto')
    page.wait_for_selector('#strip img')
    assert len(requests)==1
    assert 'version' not in page.text_content('#ledger')
    page.reload()
    page.locator('nav button').nth(1).click()
    assert '確認用素材' in page.text_content('#ledger') and len(requests)==1
    page.click('#clearPhotos')
    page.select_option('#genre','美容')
    page.fill('#topic','化粧水')
    page.fill('#intro','ボトル入り。使い方は簡単。')
    page.select_option('#effect','both')
    page.on('dialog',lambda dialog: dialog.accept())
    page.click('#bundle')
    page.wait_for_selector('#wav',timeout=90000)
    assert page.locator('#strip img').count()==2
    assert page.input_value('#design')=='auto'
    assert 'ボトル入り' in page.input_value('#script')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#next')
    for platform in ['TikTok','YouTube Shorts','Instagram Reels']:
        page.select_option('#platform',platform)
        post=page.input_value('#post')
        assert '#化粧水' in post and '使い方は簡単' in post and 'CC BY' in post
    page.reload()
    page.locator('nav button').nth(1).click()
    assert page.locator('#strip img').count()==2
    assert '確認用素材' in page.text_content('#ledger')
    assert not errors,errors
    browser.close()
    print('Materials OK')
