import { test, expect, type Page } from '@playwright/test';

async function setVisibility(page: Page, value: 'hidden' | 'visible') {
  await page.evaluate((state) => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
}

async function seed(page: Page, lastFetchedAgo: number) {
  await page.route('**/registerSW.js', (route) => route.abort());
  await page.route('**/feed?**', async (route) => {
    const feedUrl = new URL(new URL(route.request().url()).searchParams.get('url')!);
    const id = feedUrl.host.split('.')[0];
    if (id === 'slow') await new Promise((resolve) => setTimeout(resolve, 20_000));
    await route.fulfill({
      contentType: 'application/xml',
      body: `<rss version="2.0"><channel><title>${id}</title><link>https://${id}.example</link><description>d</description><item><guid>new</guid><title>New from ${id}</title><link>https://${id}.example/new</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,
    }).catch(() => undefined);
  });
  await page.goto('/');
  await expect(page.locator('.empty-state')).toBeVisible();
  await page.evaluate(async (ago) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('sift');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(['feeds', 'items', 'itemFlags'], 'readwrite');
    const now = Date.now();
    for (const feedId of ['slow', ...Array.from({ length: 11 }, (_, index) => `quick${index}`)]) {
      const id = `${feedId}::old`;
      tx.objectStore('feeds').put({ id: feedId, url: `https://${feedId}.example/feed.xml`, title: feedId, lastFetched: now - ago, learnedIntervalMs: 3_600_000 });
      tx.objectStore('items').put({ id, feedId, guid: 'old', title: 'Old', excerpt: '', publishedAt: now - 36_000_000, updatedAt: now, createdAt: now, read: false, starred: false });
      tx.objectStore('itemFlags').put({ id, feedId, read: 0, starred: 0 });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    });
  }, lastFetchedAgo);
  await page.reload();
  await expect(page.locator('.river-item')).toHaveCount(12);
}

const showNew = (page: Page) => page.getByRole('button', { name: /^Show \d+ new/ });

test('launching with overdue feeds offers new articles before the slowest feed answers', async ({ page }) => {
  await seed(page, 5 * 3_600_000);
  await expect(showNew(page)).toBeVisible({ timeout: 10_000 });
});

test('returning after a break offers new articles without any input', async ({ page }) => {
  await page.clock.install();
  await seed(page, 0);
  await page.clock.fastForward(20 * 60_000);
  await setVisibility(page, 'hidden');
  await page.clock.fastForward(3 * 3_600_000);
  await expect(showNew(page)).toHaveCount(0);
  await setVisibility(page, 'visible');
  await expect(showNew(page)).toBeVisible({ timeout: 10_000 });
});
