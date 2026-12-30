// Run after npm run build:dev:local. Uses a fresh browser profile and a local product fixture.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {createServer} from 'node:http';
import puppeteer from 'puppeteer-core';

const server = createServer((_req,res) => {
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!DOCTYPE html>
      <meta charset="utf-8"><h1>هندزفری بی سیم انکر</h1>
      <script type="application/ld+json">{"@type":"Product","name":"هندزفری بی سیم انکر"}</script>`);
});
const browser = await puppeteer.launch({
  ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}),
  headless:true, protocolTimeout:12000, pipe:true, enableExtensions:true,
  args:['--enable-unsafe-extension-debugging','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
});
try {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  await browser.installExtension(fileURLToPath(new URL('../dist/dev',import.meta.url)));
  const page = await browser.newPage();
  await page.bringToFront();
  page.setDefaultTimeout(10000);
  await page.setViewport({width:1000,height:640});
  await page.goto(`http://127.0.0.1:${server.address().port}/products/1/`);
  const main = '#piqo-main-btn';
  const art = '#piqo-main-btn > span';
  const widget = '#piqo-widget-container';
  const box = selector => page.$eval(selector, el => el.getBoundingClientRect().toJSON());
  const visible = selector => page.$eval(selector, el => getComputedStyle(el).visibility === 'visible');
  await page.waitForSelector(art);
  // The installation guide opens in a new tab and can suspend animation frames.
  await page.bringToFront();
  // Inspect the middle of the short entrance even on a slow CI machine.
  await page.$eval(art, el => {
    const animations = el.shadowRoot.getAnimations();
    if (!animations.some(a => a.effect.target.classList.contains('hint'))) throw new Error('Missing hint animation');
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 1300;
    }
  });
  await page.waitForFunction(() => {
    const root = document.querySelector('#piqo-main-btn > span').shadowRoot;
    const hint = root.querySelector('.hint');
    const box = hint.getBoundingClientRect(), button = root.host.getBoundingClientRect();
    return !root.querySelector('.character') && hint.textContent === 'قیمتشو مقایسه کن' &&
      getComputedStyle(hint).opacity > .9 && box.right < button.left &&
      Math.abs(box.top + box.height / 2 - button.top - button.height / 2) < 1;
  });
  assert.equal((await box(main)).right,1000);
  assert.equal(await visible('#piqo-close'),false);
  await page.hover(main);
  await page.$eval(art, el => {
    const face = el.shadowRoot.querySelector('.coin svg');
    const motion = face.lastElementChild.getAnimations()[0];
    const tilt = face.getAnimations()[0]?.effect.getKeyframes().map(f => f.transform);
    if (!motion || tilt?.join(',') !== 'none,rotate(-11deg),rotate(-11deg),rotate(9deg),rotate(9deg),none')
      throw new Error('Expected side-to-side tilt without a nod');
    const frames = motion.effect.getKeyframes();
    if (frames.at(-1).transform !== 'none' || frames.some(f => !/^(none|translateX\(-?\d+px\))$/.test(f.transform))) throw new Error('Expected horizontal gaze returning to center');
    if (!frames.some(f => f.transform === 'translateX(-13px)') ||
        !frames.some(f => f.transform === 'translateX(10px)')) throw new Error('Expected both gaze directions');
  });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.piqo-tools')).opacity === '1');
  assert.ok(await visible('#piqo-grab'));
  assert.ok(await visible('#piqo-close'));
  await page.hover('#piqo-grab');
  await page.mouse.down();
  await page.mouse.move(100,440,{steps:15});
  await page.mouse.up();
  await wait(350);
  assert.equal((await box(main)).left,0);
  assert.ok((await box(main)).top > 350);
  assert.equal(await page.$('#piqo-popup-iframe'),null);
  assert.equal(await page.$eval(art, el => el.shadowRoot.getAnimations().length),0);
  await page.click(main);
  await page.waitForSelector('#piqo-popup-iframe',{visible:true});
  await page.waitForFunction(() => document.querySelector('#piqo-popup-iframe').getBoundingClientRect().left === 8);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#piqo-popup-iframe',{hidden:true});
  // Dragging the main button itself must not turn into a click on release.
  await page.hover(main);
  await page.mouse.down();
  await page.mouse.move(820,100,{steps:12});
  await page.mouse.up();
  await wait(350);
  assert.equal((await box(main)).right,1000);
  assert.equal((await box('#piqo-popup-iframe')).width,0);
  await page.hover(main);
  await page.focus('#piqo-grab');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await box(main)).left,0);
  await page.hover(main);
  await page.click('#piqo-close');
  await page.evaluate(() => {document.body.append('update'); history.pushState({},'','#reviews')});
  await wait(1800);
  assert.equal(await page.$(widget),null);
  await page.evaluate(() => history.pushState({},'','/products/2/'));
  await page.waitForSelector(art);
  assert.ok(await page.$eval(art, el => el.shadowRoot.getAnimations().length > 0));
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.reload();
  await page.waitForSelector(art);
  assert.equal(await page.$eval(art, el => el.shadowRoot.getAnimations().length),0);
  console.log('DEV button: animation, hover, drag, edge snap, popup, dismissal, SPA and reduced motion passed');
} finally {
  server.close();
  await browser.close();
}
