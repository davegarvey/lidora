import { test, expect, type Browser, type Page } from '@playwright/test';

async function seed(page: Page, requests: { count: number }) {
  await page.route('**/registerSW.js', (route) => route.abort());
  await page.route('**/feed?**', (route) => { requests.count++; return route.fulfill({ status: 304 }); });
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

async function openPhone(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const requests = { count: 0 };
  await seed(page, requests);
  const client = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (from: [number, number], to: [number, number], release = true) => {
    await touch('touchStart', ...from);
    for (let step = 1; step <= 10; step++) {
      await touch('touchMove', from[0] + (to[0] - from[0]) * step / 10, from[1] + (to[1] - from[1]) * step / 10);
      await page.waitForTimeout(16);
    }
    if (release) await touch('touchEnd');
  };
  return { page, requests, drag, release: () => touch('touchEnd') };
}

const drawerState = (page: Page) => page.locator('.app-shell').getAttribute('data-sidebar-open');

test('pulling down at the top of the list refreshes it', async ({ browser }) => {
  const { page, requests, drag, release } = await openPhone(browser);
  const before = requests.count;
  await drag([200, 200], [200, 420], false);
  await expect(page.locator('.pull-refresh')).toHaveAttribute('data-ready', 'true');
  await release();
  await expect.poll(() => requests.count).toBe(before + 1);
  await expect(page.locator('.pull-refresh')).toHaveAttribute('data-phase', 'idle');
});

test('a short pull, a sideways drag and a pull below the top do not refresh', async ({ browser }) => {
  const { page, requests, drag } = await openPhone(browser);
  const before = requests.count;
  await drag([200, 200], [200, 260]);
  await drag([120, 300], [170, 310]);
  await page.locator('.river').evaluate((river) => river.scrollTo({ top: 400, behavior: 'instant' }));
  await drag([200, 200], [200, 500]);
  await page.waitForTimeout(500);
  expect(requests.count).toBe(before);
  await expect(page.locator('.pull-refresh')).toHaveAttribute('data-phase', 'idle');
});

test('the list still scrolls from the top', async ({ browser }) => {
  const { page, drag } = await openPhone(browser);
  await drag([200, 600], [200, 300]);
  await expect.poll(() => page.locator('.river').evaluate((river) => river.scrollTop)).toBeGreaterThan(100);
});

test('swiping left closes the drawer', async ({ browser }) => {
  const { page, drag } = await openPhone(browser);
  const open = async () => {
    await page.getByRole('button', { name: 'Open feeds sidebar' }).tap();
    await expect.poll(() => page.locator('.sidebar').evaluate((el) => Math.round(el.getBoundingClientRect().left))).toBe(0);
  };
  await open();
  await drag([250, 400], [215, 400]);
  expect(await drawerState(page)).toBe('true');
  await drag([250, 400], [250, 250]);
  expect(await drawerState(page)).toBe('true');
  await drag([250, 400], [100, 400]);
  await expect.poll(() => drawerState(page)).toBe('false');
  await expect.poll(() => page.locator('.sidebar').evaluate((el) => Math.round(el.getBoundingClientRect().right))).toBeLessThanOrEqual(0);
  await open();
  await drag([370, 400], [200, 400]);
  await expect.poll(() => drawerState(page)).toBe('false');
});

test('Back closes the More menu, and a page opened from it returns to the list', async ({ browser }) => {
  const { page } = await openPhone(browser);
  const more = page.locator('.bottom-bar').getByRole('button', { name: 'More' });
  await more.tap();
  await expect(page.locator('.action-menu[open]')).toBeVisible();
  await page.waitForTimeout(100);
  await page.goBack();
  await expect(page.locator('.action-menu[open]')).toHaveCount(0);
  await expect(page.locator('.river-item').first()).toBeVisible();
  await more.tap();
  await page.locator('.action-menu[open]').getByRole('button', { name: 'Settings' }).tap();
  await expect(page).toHaveURL(/\/settings/);
  await page.waitForTimeout(200);
  await page.goBack();
  await expect(page.locator('.river-item').first()).toBeVisible();
  expect(await page.evaluate(() => (history.state as { overlay?: boolean }).overlay)).toBeUndefined();
});
