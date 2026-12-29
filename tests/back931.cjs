// Local Chromium only. Run with Node and Playwright. No remote visits.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'https://test.invalid';
const prev = 'https://previous.invalid/';
async function load(browser, width, suffix = '') {
  const p = await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  p.setDefaultTimeout(4000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route('**/*', r => {
    const url = new URL(r.request().url());
    if (url.href === prev) return r.fulfill({contentType:'text/html',body:'<p>Previous</p>'});
    if (url.origin === origin && url.pathname === '/') return r.fulfill({path:path.join(root,'index.html')});
    return r.abort();
  });
  await p.goto(prev);
  await p.goto(origin+'/'+suffix);
  return p;
}
const errors = [];
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    for (const width of [320,360,393,430]) {
      const p = await load(browser,width);
      const button = p.locator('#menuBtn'), nav = p.locator('#nav');
      await button.tap();
      await nav.waitFor();
      await p.goBack();
      assert.equal(p.url(),origin+'/', 'Back must close the menu');
      assert.equal(await button.getAttribute('aria-expanded'),'false');
      assert.equal(await nav.isVisible(),false);
      assert.equal(await p.evaluate(()=>document.activeElement.id),'menuBtn');
      await p.goForward();
      await nav.waitFor();
      assert.equal(await button.getAttribute('aria-expanded'),'true');
      await p.keyboard.press('Escape');
      await p.waitForFunction(()=>!history.state?.mukaMenu);
      assert.equal(await nav.isVisible(),false);
      await p.keyboard.press('Enter');
      await nav.waitFor();
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#name');
      await p.keyboard.press('Enter');
      await p.waitForFunction(()=>location.hash==='#name');
      assert.equal(await nav.isVisible(),false);
      await p.goBack();
      assert.equal(p.url(),origin+'/');
      assert.equal(await nav.isVisible(),false);
      await button.tap();
      await button.tap();
      await p.waitForFunction(()=>!history.state?.mukaMenu);
      await p.goBack();
      assert.equal(p.url(),prev,'no phantom menu entries');
      await p.close();

      const large = await load(browser,width,'#name');
      await large.locator('#menuBtn').tap();
      await large.evaluate(()=>{
        const sizes=[...document.querySelectorAll('header,header *')].map(e=>[e,parseFloat(getComputedStyle(e).fontSize)]);
        for(const [e,size] of sizes)e.style.fontSize=size*2+'px';
      });
      const links=large.locator('#nav a');
      for(const link of await links.all()){
        await link.scrollIntoViewIfNeeded();
        const rect=await link.boundingBox();
        assert(rect.x>=0 && rect.x+rect.width<=width+1 && rect.y>=0 && rect.y+rect.height<=801);
      }
      await large.goBack();
      assert.equal(large.url(),origin+'/#name');
      await large.close();
      console.log(width,'Back, Forward, Escape, toggle, hash, 200% OK');
    }
    const p = await load(browser,360);
    await p.tap('#menuBtn');
    await p.setViewportSize({width:1024,height:800});
    await p.waitForFunction(()=>!history.state?.mukaMenu);
    assert(await p.locator('#nav').isVisible());
    await p.setViewportSize({width:360,height:800});
    assert.equal(await p.locator('#nav').isVisible(),false);
    await p.goBack();
    assert.equal(p.url(),prev);
    await p.close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e); process.exitCode = 1;});
