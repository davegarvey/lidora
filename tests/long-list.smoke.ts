import { test, expect, type Page } from '@playwright/test';

async function seed(page: Page) {
  await page.route('**/registerSW.js', (route) => route.abort());
  await page.route('**/feed?**', (route) => route.fulfill({ status: 304 }));
  await page.goto('/');
  await expect(page.locator('.empty-state')).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('sift');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction(['feeds', 'items', 'itemFlags'], 'readwrite');
    const now = Date.now();
    tx.objectStore('feeds').put({ id: 'long', url: 'https://example.com/long.xml', title: 'Long feed', lastFetched: now, learnedIntervalMs: 86400000 });
    for (let index = 0; index < 500; index++) {
      const id = `long::${index}`;
      tx.objectStore('items').put({ id, feedId: 'long', guid: String(index), title: `Article ${index}${' with a longer title'.repeat(index % 5)}`, excerpt: 'Some summary text. '.repeat(index % 7), publishedAt: now - 3600000 - index * 1000, updatedAt: now, createdAt: now, read: false, starred: false });
      tx.objectStore('itemFlags').put({ id, feedId: 'long', read: 0, starred: 0 });
    }
    await new Promise<void>((resolve) => { tx.oncomplete = () => { db.close(); resolve(); }; });
  });
  await page.reload();
  await expect(page.locator('.river-item')).toHaveCount(500);
}

const offsetFromCentre = (page: Page, index: number) => page.evaluate((index) => {
  const row = document.querySelector(`[data-item-idx="${index}"]`)!.getBoundingClientRect();
  const river = document.querySelector('.river')!.getBoundingClientRect();
  return Math.abs(row.top + row.height / 2 - (river.top + river.height / 2));
}, index);

test('changing one article leaves the other rows in place', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => {
    for (const row of document.querySelectorAll('[data-item-idx]')) row.setAttribute('data-kept', '');
  });
  await page.locator('.star-toggle').nth(3).click();
  await expect(page.locator('.star-toggle.starred')).toHaveCount(1);
  await expect(page.locator('.library-updating')).toHaveCount(0);
  await expect(page.locator('[data-item-idx]:not([data-kept])')).toHaveCount(1);
});

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]] as const) {
  test(`${name}: returning from an article and moving by keyboard keep the article centred`, async ({ page }) => {
    await page.setViewportSize(size);
    await seed(page);
    await page.locator('[data-item-idx="300"]').scrollIntoViewIfNeeded();
    await page.locator('[data-item-idx="300"] .title').click();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-reading', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('.app-shell')).toHaveAttribute('data-reading', 'false');
    await expect(page.locator('[data-item-idx="300"] .river-item')).toHaveClass(/focused/);
    await expect.poll(() => offsetFromCentre(page, 300)).toBeLessThan(30);
    for (let step = 0; step < 30; step++) await page.keyboard.press('k', { delay: 20 });
    await expect(page.locator('[data-item-idx="270"] .river-item')).toHaveClass(/focused/);
    await expect.poll(() => offsetFromCentre(page, 270)).toBeLessThan(30);
  });
}

test('article ages keep counting while the list stays open', async ({ page }) => {
  await page.clock.install();
  await seed(page);
  await expect(page.locator('.river-item .time').first()).toHaveText('1h');
  await page.clock.runFor('01:01:00');
  await expect(page.locator('.river-item .time').first()).toHaveText('2h');
});

test('a new article is still counted when the list is at its limit', async ({ page }) => {
  await seed(page);
  await page.route('**/feed?**', (route) => route.fulfill({
    contentType: 'application/xml',
    body: `<rss version="2.0"><channel><title>Long feed</title><link>https://example.com</link><description>d</description><item><guid>new</guid><title>Newest article</title><link>https://example.com/new</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,
  }));
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('sift');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction('feeds', 'readwrite');
    const lastFetched = Date.now() - 5 * 86400000;
    tx.objectStore('feeds').put({ id: 'long', url: 'https://example.com/long.xml', title: 'Long feed', lastFetched, learnedIntervalMs: 3600000 });
    await new Promise<void>((resolve) => { tx.oncomplete = () => { db.close(); resolve(); }; });
  });
  await page.reload();
  await expect(page.getByRole('button', { name: /^Show 1 new/ })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.river-item')).toHaveCount(500);
});
