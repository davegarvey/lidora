import { test, expect, type Browser, type Page } from '@playwright/test';

async function seed(page: Page) {
  await page.route('**/registerSW.js', (route) => route.abort());
  await page.route('**/feed?**', (route) => route.fulfill({ status: 304 }));
  await page.goto('/');
  await expect(page.locator('.empty-state')).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('sift');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(['feeds', 'items', 'itemBodies', 'itemFlags'], 'readwrite');
    const now = Date.now();
    tx.objectStore('feeds').put({ id: 'bar', url: 'https://example.com/bar.xml', title: 'Bar feed', tags: ['news', 'tech'], lastFetched: now, learnedIntervalMs: 86400000 });
    for (let index = 0; index < 12; index++) {
      const id = `bar::${index}`;
      tx.objectStore('items').put({ id, feedId: 'bar', guid: `${index}`, title: `Article ${index}`, excerpt: 'A short excerpt.', publishedAt: now - index * 1000, updatedAt: now, createdAt: now, read: false, starred: false });
      tx.objectStore('itemBodies').put({ id, feedId: 'bar', html: '<p>Article content.</p>' });
      tx.objectStore('itemFlags').put({ id, feedId: 'bar', read: 0, starred: 0 });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    });
  });
  await page.reload();
  await expect(page.locator('.river-item')).toHaveCount(12);
}

async function openPage(browser: Browser, width: number, height: number, touch: boolean) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await context.newPage();
  await seed(page);
  return page;
}

async function expectTargets(page: Page, selector: string, minWidth: number, minHeight: number) {
  const buttons = await page.locator(selector).filter({ visible: true }).all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    const bounds = await button.boundingBox();
    expect(bounds!.width).toBeGreaterThanOrEqual(minWidth);
    expect(bounds!.height).toBeGreaterThanOrEqual(minHeight);
  }
}

for (const width of [320, 390]) {
  test(`phone controls fit a finger at ${width}px`, async ({ browser }) => {
    const page = await openPage(browser, width, 700, true);
    await expect(page.locator('.bottom-bar-item > span')).toHaveText(['Feeds', 'Unread', 'Starred', 'Search', 'More']);
    await expectTargets(page, '.bottom-bar-item', 60, 56);
    await page.getByRole('button', { name: 'Open feeds sidebar' }).tap();
    await expectTargets(page, '.sidebar .edit-btn', 44, 44);
    await page.getByRole('button', { name: 'Close feeds sidebar' }).tap();
    await page.locator('.river-item').nth(3).tap();
    await expect(page.locator('.reading-title')).toHaveText('Article 3');
    await expect(page.locator('.reading-chrome')).toBeHidden();
    await expectTargets(page, '.reading-bottom-bar .bottom-bar-btn', 50, 56);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.context().close();
  });
}

test('phone previous and next work after tapping an article open', async ({ browser }) => {
  const page = await openPage(browser, 390, 700, true);
  await page.locator('.river-item').nth(3).tap();
  await expect(page.locator('.reading-title')).toHaveText('Article 3');
  await page.getByRole('button', { name: 'Next article' }).tap();
  await expect(page.locator('.reading-title')).toHaveText('Article 4');
  await page.getByRole('button', { name: 'Previous article' }).tap();
  await expect(page.locator('.reading-title')).toHaveText('Article 3');
  await page.getByRole('button', { name: 'Back' }).tap();
  await expect(page.locator('.bottom-bar')).toBeVisible();
  await page.context().close();
});

test('phone More menu reaches stats and settings, and Articles returns to the list', async ({ browser }) => {
  const page = await openPage(browser, 390, 700, true);
  const more = page.locator('.bottom-bar').getByRole('button', { name: 'More' });
  await more.tap();
  await page.getByRole('button', { name: /Article order/ }).tap();
  await more.tap();
  await expect(page.getByRole('button', { name: /Article order/ })).toContainText('For you');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  for (const name of ['Stats', 'Settings']) {
    await more.tap();
    await page.locator('dialog[open]').getByRole('button', { name, exact: true }).tap();
    await expect(page.locator('.river')).toHaveCount(0);
    await page.getByRole('button', { name: 'Articles', exact: true }).tap();
    await expect(page.locator('.river-item')).toHaveCount(12);
  }
  await page.context().close();
});

test('desktop next arrow works after the pointer leaves the list', async ({ browser }) => {
  const page = await openPage(browser, 1440, 900, false);
  await page.locator('.river-item').nth(3).click({ position: { x: 20, y: 20 } });
  await expect(page.locator('.reading-title')).toHaveText('Article 3');
  await page.mouse.move(1000, 450, { steps: 10 });
  await page.locator('.reading-zone-next').click();
  await expect(page.locator('.reading-title')).toHaveText('Article 4');
  await page.keyboard.press('k');
  await expect(page.locator('.reading-title')).toHaveText('Article 3');
  await expectTargets(page, '.reading-chrome button, .reading-chrome a', 36, 36);
  await page.context().close();
});

test('wide touch screens keep no space for a phone bar', async ({ browser }) => {
  const page = await openPage(browser, 1024, 768, true);
  await expect(page.locator('.bottom-bar')).toBeHidden();
  expect((await page.locator('.river-header').boundingBox())!.y).toBe(0);
  const sidebar = (await page.locator('.sidebar').boundingBox())!;
  expect(sidebar.y).toBe(0);
  expect(sidebar.height).toBe(768);
  await page.context().close();
});
