const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const extensionPath = path.resolve(__dirname, '../build/chrome-mv3-dev');
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  });

  const page = await context.newPage();
  const mockUrl = 'file://' + path.resolve(__dirname, 'mock-job.html');
  await page.goto(mockUrl);

  console.log("Waiting for extension content script to attach...");
  await page.waitForTimeout(2000);

  console.log("Clicking Save and Continue...");
  await page.click('#nextBtn');
  await page.waitForTimeout(2000);

  console.log("Clicking Submit...");
  await page.click('#submitBtn');
  await page.waitForTimeout(5000);

  console.log("Test finished.");
  await context.close();
})();
