"""Check recovery paths without recording or clipboard permissions."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':375,'height':812})
    page.add_init_script('window.MediaRecorder=undefined')
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.click('#record')
    assert '書き出せません' in page.inner_text('#message')
    assert page.is_hidden('#result')
    assert page.is_enabled('#script')
    page.click('#next')
    page.fill('#url','https://example.com/item')
    page.fill('#caption','TikTok用')
    page.select_option('#platform','Instagram Reels')
    assert not page.input_value('#caption')
    page.fill('#caption','Reels用')
    page.reload()
    page.locator('nav button').nth(2).click()
    assert page.input_value('#caption')=='TikTok用'
    assert page.input_value('#url')=='https://example.com/item'
    page.select_option('#platform','Instagram Reels')
    assert page.input_value('#caption')=='Reels用'
    page.locator('nav button').nth(3).click()
    page.fill('#day','2000-01-01')
    page.fill('#income','80000')
    page.click('form button')
    page.locator('nav button').first.click()
    assert page.inner_text('#total')=='¥0'
    browser.close()
    print('Fallback, saved posts and month filtering OK')
