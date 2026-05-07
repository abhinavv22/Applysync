import { test, expect, chromium } from '@playwright/test';
import * as path from 'path';

test('DOM Scraper successfully identifies Greenhouse fields', async () => {
  const extensionPath = path.join(__dirname, '..', 'build', 'chrome-mv3-prod');
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  });

  const page = await context.newPage();
  
  // Load the local fixture via the server
  await page.goto(`http://localhost:3000/greenhouse.html`, { waitUntil: 'domcontentloaded' });
  
  await page.waitForTimeout(2000);
  
  let [background] = context.serviceWorkers();
  if (!background) {
    background = await context.waitForEvent('serviceworker');
  }

  const result = await background.evaluate(async () => {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || tabs.length === 0 || tabs[0].id === undefined) {
           resolve({ error: "No active tab found" });
           return;
        }
        chrome.tabs.sendMessage(tabs[0].id, { action: "SCAN_FIELDS" }, (response) => {
          if (chrome.runtime.lastError) {
             resolve({ error: chrome.runtime.lastError.message });
          } else {
             resolve(response);
          }
        });
      });
    });
  });

  console.log("Scrape result:", JSON.stringify(result, null, 2));

  expect((result as any).success).toBe(true);
  expect((result as any).fields.length).toBeGreaterThan(0);
  
  const fieldNames = (result as any).fields.map((f: any) => f.name || f.label || f.id);
  const fieldStr = fieldNames.join(" ").toLowerCase();
  
  expect(fieldStr).toContain('first_name');
  expect(fieldStr).toContain('last_name');
  expect(fieldStr).toContain('email');
  
  await context.close();
});

test('DOM Scraper successfully identifies Lever fields', async () => {
  const extensionPath = path.join(__dirname, '..', 'build', 'chrome-mv3-prod');
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  });

  const page = await context.newPage();
  
  await page.goto(`http://localhost:3000/lever.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  
  let [background] = context.serviceWorkers();
  if (!background) {
    background = await context.waitForEvent('serviceworker');
  }

  const result = await background.evaluate(async () => {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || tabs.length === 0 || tabs[0].id === undefined) {
           resolve({ error: "No active tab found" });
           return;
        }
        chrome.tabs.sendMessage(tabs[0].id, { action: "SCAN_FIELDS" }, (response) => {
          if (chrome.runtime.lastError) {
             resolve({ error: chrome.runtime.lastError.message });
          } else {
             resolve(response);
          }
        });
      });
    });
  });

  expect((result as any).success).toBe(true);
  expect((result as any).fields.length).toBeGreaterThan(0);
  
  const fieldNames = (result as any).fields.map((f: any) => f.name || f.label || f.id);
  const fieldStr = fieldNames.join(" ").toLowerCase();
  
  expect(fieldStr).toContain('name');
  expect(fieldStr).toContain('email');
  expect(fieldStr).toContain('linkedin');
  expect(fieldStr).toContain('github');
  
  await context.close();
});

test('DOM Scraper successfully identifies Workday fields', async () => {
  const extensionPath = path.join(__dirname, '..', 'build', 'chrome-mv3-prod');
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  });

  const page = await context.newPage();
  
  await page.goto(`http://localhost:3000/workday.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  
  let [background] = context.serviceWorkers();
  if (!background) {
    background = await context.waitForEvent('serviceworker');
  }

  const result = await background.evaluate(async () => {
    return new Promise((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs || tabs.length === 0 || tabs[0].id === undefined) {
           resolve({ error: "No active tab found" });
           return;
        }
        chrome.tabs.sendMessage(tabs[0].id, { action: "SCAN_FIELDS" }, (response) => {
          if (chrome.runtime.lastError) {
             resolve({ error: chrome.runtime.lastError.message });
          } else {
             resolve(response);
          }
        });
      });
    });
  });

  expect((result as any).success).toBe(true);
  expect((result as any).fields.length).toBeGreaterThan(0);
  
  const fieldNames = (result as any).fields.map((f: any) => f.name || f.label || f.id);
  const fieldStr = fieldNames.join(" ").toLowerCase();
  
  expect(fieldStr).toContain('first name');
  expect(fieldStr).toContain('email address');
  expect(fieldStr).toContain('country/region');
  
  await context.close();
});
