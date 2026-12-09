// Share images: each job's card page (written by share.py) as a 1200 x 630 PNG.
// node render.cjs jobs.json        jobs.json: [{ "html": "brunei-anthem.html", "png": "brunei-anthem.png" }]
// The score itself is drawn in the reader's browser (docs/assets/js/score.js); this is only for og:image and the sitemap.
const { chromium } = require('playwright');
const fs = require('fs');
const { pathToFileURL } = require('url');

(async () => {
  const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const job of jobs) {
    await page.goto(pathToFileURL(job.html).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: job.png });
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
