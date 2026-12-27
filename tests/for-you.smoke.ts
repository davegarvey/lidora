import { test, expect, type Page } from '@playwright/test';

const FEEDS = 6;
const PER_FEED = 12;

async function seed(page: Page) {
  await page.route('**/registerSW.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('.empty-state')).toBeVisible();
  await page.evaluate(async ({ feeds, perFeed }) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('sift');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction(['feeds', 'items', 'itemFlags', 'meta'], 'readwrite');
    const now = Date.now();
    tx.objectStore('meta').put({ key: 'settings', value: { theme: 'light', articleOrder: 'for-you' } });
    for (let feed = 0; feed < feeds; feed++) {
      const feedId = `feed${feed}`;
      tx.objectStore('feeds').put({ id: feedId, url: `https://example.com/${feedId}.xml`, title: `Feed ${feed}`, lastFetched: now, learnedIntervalMs: 86_400_000 });
      for (let index = 0; index < perFeed; index++) {
        const id = `${feedId}::${index}`;
        const at = now - (feed + index * feeds) * 600_000;
        tx.objectStore('items').put({ id, feedId, guid: String(index), title: `Article ${feed}-${index}`, excerpt: 'A short excerpt', publishedAt: at, updatedAt: at, createdAt: at, lastSeenAt: now, read: false, starred: false });
        tx.objectStore('itemFlags').put({ id, feedId, read: 0, starred: 0 });
      }
    }
    await new Promise<void>((resolve) => { tx.oncomplete = () => { db.close(); resolve(); }; });
  }, { feeds: FEEDS, perFeed: PER_FEED });
  await page.reload();
  await expect(page.locator('.river-item')).toHaveCount(FEEDS * PER_FEED);
}

const titles = (page: Page) => page.locator('.river-item .title').allTextContents();

const shown = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open('sift');
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<string[]>((resolve) => {
      const request = db.transaction('shownArticles').objectStore('shownArticles').getAllKeys();
      request.onsuccess = () => resolve(request.result as string[]);
    });
  } finally {
    db.close();
  }
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`For you keeps the reader's place, then moves on from articles already shown at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seed(page);
    const before = await titles(page);

    await expect.poll(async () => (await shown(page)).length).toBeGreaterThan(2);
    const onScreen = (await shown(page)).length;
    expect(onScreen).toBeLessThan(before.length / 2);

    await page.locator('.river-item').nth(1).click();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-reading', 'true');
    await page.goBack();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-reading', 'false');
    await expect(page.locator('.river-item').nth(1)).toHaveClass(/read/);
    expect(await titles(page)).toEqual(before);

    await page.reload();
    await expect(page.locator('.river-item')).toHaveCount(before.length - 1);
    const after = await titles(page);
    expect(after).not.toContain(before[1]);
    expect(after.slice(0, 3).some((title) => before.slice(0, 3).includes(title))).toBe(false);
  });
}
