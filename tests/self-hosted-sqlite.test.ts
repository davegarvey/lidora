import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openNodeSqlite } from '../server/node-sqlite';
import { createSelfHostedDatabases } from '../server/sqlite-d1';
import { createApp } from '../server/handle';

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('self-hosted SQLite D1 adapter', () => {
  it('applies the shared sync and polling migrations and preserves them across reopen', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'sift-sqlite-'));
    directories.push(directory);
    const databases = await createSelfHostedDatabases(directory, openNodeSqlite);
    const sync = databases.sync as unknown as D1Database;
    const poll = databases.poll as unknown as D1Database;

    const syncMigrations = await sync.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>();
    const pollMigrations = await poll.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>();
    expect(syncMigrations.results.length).toBeGreaterThan(1);
    expect(pollMigrations.results).toEqual([
      { name: '0001_feed_polling.sql' },
      { name: '0002_permanent_feed_redirects.sql' },
      { name: '0003_feed_body_hash.sql' },
      { name: '0004_adaptive_polling.sql' },
      { name: '0005_post_rates.sql' },
      { name: '0006_expired_items.sql' },
    ]);

    await sync.prepare('INSERT INTO users (sync_key, created_at) VALUES (?, ?)')
      .bind('a'.repeat(22), 1)
      .run();
    const user = await sync.prepare('SELECT sync_key FROM users WHERE sync_key = ?').bind('a'.repeat(22)).first<{ sync_key: string }>();
    expect(user?.sync_key).toBe('a'.repeat(22));

    expect(await sync.prepare('SELECT COUNT(*) AS count FROM users').first<number>('count')).toBe(1);
    databases.sync.connection.close?.();
    databases.poll.connection.close?.();

    const reopened = await createSelfHostedDatabases(directory, openNodeSqlite);
    const restored = await (reopened.sync as unknown as D1Database)
      .prepare('SELECT sync_key FROM users WHERE sync_key = ?').bind('a'.repeat(22)).first<{ sync_key: string }>();
    expect(restored?.sync_key).toBe('a'.repeat(22));
    const app = createApp({ db: reopened.sync as unknown as D1Database });
    expect((await app.request('/sync/capabilities')).status).toBe(200);
    reopened.sync.connection.close?.();
    reopened.poll.connection.close?.();
  });

  it('estimates post rates from retained entries when upgrading', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'sift-sqlite-rates-'));
    directories.push(directory);
    const poll = openNodeSqlite(join(directory, 'poll.sqlite'));
    const migration = (name: string) => readFileSync(join(__dirname, '../server/migrations-poll', name), 'utf8');
    for (const name of ['0001_feed_polling.sql', '0002_permanent_feed_redirects.sql', '0003_feed_body_hash.sql', '0004_adaptive_polling.sql']) {
      poll.exec(migration(name));
    }
    const now = Date.now();
    poll.exec(`INSERT INTO polled_feeds (feed_url, body_hash, updated_at) VALUES ('polled', 'hash', ${now}), ('unpolled', NULL, ${now})`);
    for (let i = 0; i < 20; i++) {
      const publishedAt = now - (i < 14 ? i * 60_000 : 30 * 24 * 60 * 60_000);
      poll.exec(`INSERT INTO polled_items (feed_url, guid, title, excerpt, published_at, first_seen_at)
        VALUES ('polled', '${i}', '', '', ${publishedAt}, ${now})`);
    }
    poll.exec(migration('0005_post_rates.sql'));
    const rows = poll.prepare('SELECT feed_url, post_rate FROM polled_feeds ORDER BY feed_url').all() as Array<{ feed_url: string; post_rate: number | null }>;
    expect(rows.map((row) => row.post_rate)).toEqual([2, null]);
    poll.close?.();
  });

  it('rolls a batch back when any statement fails', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'sift-sqlite-batch-'));
    directories.push(directory);
    const databases = await createSelfHostedDatabases(directory, openNodeSqlite);
    const sync = databases.sync as unknown as D1Database;
    const key = 'b'.repeat(22);

    await expect(sync.batch([
      sync.prepare('INSERT INTO users (sync_key, created_at) VALUES (?, ?)').bind(key, 1),
      sync.prepare('INSERT INTO missing_table (id) VALUES (?)').bind('fail'),
    ])).rejects.toThrow();
    expect(await sync.prepare('SELECT COUNT(*) AS count FROM users WHERE sync_key = ?').bind(key).first<number>('count')).toBe(0);
    databases.sync.connection.close?.();
    databases.poll.connection.close?.();
  });
});
