const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.argv[2]);

(async () => {
  const out = path.resolve('docs/piqo-catalog');
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--allow-file-access-from-files'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(out, 'PIQO-Identity-Catalog.html')).href, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode()));
    });
    const report = await page.evaluate(() => [...document.querySelectorAll('.page')].map((sheet, index) => {
      const boundary = sheet.getBoundingClientRect();
      return {
        page: index + 1,
        outside: [...sheet.querySelectorAll('h1,h2,h3,p,small,.foot')].filter(element => {
          const r = element.getBoundingClientRect();
          return r.left < boundary.left - 1 || r.right > boundary.right + 1 || r.bottom > boundary.bottom + 1;
        }).map(element => element.textContent.trim().slice(0, 80)),
        brokenImages: [...sheet.querySelectorAll('img')].filter(image => !image.naturalWidth).map(image => image.src),
      };
    }));
    const sheets = page.locator('.page');
    for (let index = 0; index < await sheets.count(); index++) {
      await sheets.nth(index).screenshot({ path: path.join(out, `page-${index + 1}.png`) });
    }
    await page.pdf({ path: path.join(out, 'PIQO-Identity-Catalog.pdf'), printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, tagged: true });
    fs.writeFileSync(path.join(out, 'layout-check.json'), JSON.stringify({ report, errors }, null, 2));
    console.log(JSON.stringify({ pages: report.length, report, errors }));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
