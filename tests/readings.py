"""Exercise Japanese normalization, user accents, line rendering and persistence."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.fill('#script','美肌水がおすすめ\n税込1,980円で20%OFF\niPhone 16 Pro')
    page.select_option('#seconds','30')
    page.select_option('#voice','female')
    page.click('#readingPanel summary')
    page.click('#wordPanel summary')

    def register(accent):
        page.fill('#term','美肌水')
        page.fill('#pron','びはだすい')
        page.fill('#accent',accent)
        page.click('#addWord')

    def listen(button='#listenLine'):
        page.click(button)
        page.wait_for_function('!document.querySelector("#redoLine").disabled',timeout=90000)
        assert '再生' in page.inner_text('#lineStatus'),page.inner_text('#lineStatus')
        return page.inner_text('#kana')

    register('2')
    assert page.input_value('#spoken')=='ビハダスイがおすすめ'
    assert 'ビハダスイ' in listen()
    def waveform():
        return page.evaluate('''async()=> {
          const data=await narrate("female",lines(),30,0)
          return data.pcm.slice(0,80000).reduce((a,v)=>a+v*v,0)
        }''')
    first=waveform()
    register('0')
    assert 'ビハダスイ' in listen('#redoLine')
    assert waveform()!=first
    page.select_option('#whichLine','1')
    assert '1980円' in page.input_value('#spoken')
    assert 'ニジュッパーセント' in listen()
    page.fill('#spoken','おねだんは、せんきゅうひゃくはちじゅうえん')
    assert 'オネダン' in listen('#redoLine')
    assert '1,980円' in page.input_value('#script')
    assert page.evaluate('''async()=>{
      const solo=await narrate("female",lines(),30,1)
      const full=await narrate("female",lines(),30)
      return full.readings[1].includes("オネダン") &&
        solo.pcm.every((v,i)=>v===full.pcm[480000+i])
    }''')
    page.select_option('#whichLine','2')
    assert 'アイフォーン16プロ' in page.input_value('#spoken')
    assert 'アイフォーン' in listen()
    assert page.evaluate("automatic('重さは１.５ｋｇ')")=='重さは1テンゴキログラム'
    assert page.evaluate("automatic('Wi-Fi対応、500mL')")=='ワイファイ対応、500ミリリットル'
    page.reload()
    page.locator('nav button').nth(1).click()
    page.click('#readingPanel summary')
    page.select_option('#whichLine','1')
    assert page.input_value('#spoken').startswith('おねだん')
    page.click('#autoLine')
    assert '1980円' in page.input_value('#spoken')
    page.locator('nav button').first.click()
    page.click('.themes button')
    page.fill('#script','美肌水を紹介')
    assert page.input_value('#spoken')=='ビハダスイを紹介'
    assert not errors,errors
    browser.close()
    print('Japanese readings OK')
