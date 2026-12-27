-- Estimated posts per day over about two weeks, as of post_rate_at.
-- NULL until first estimated.
ALTER TABLE polled_feeds ADD COLUMN post_rate REAL;
ALTER TABLE polled_feeds ADD COLUMN post_rate_at INTEGER;

UPDATE polled_feeds
SET post_rate = (
      SELECT COUNT(*) FROM polled_items
      WHERE polled_items.feed_url = polled_feeds.feed_url
        AND published_at >= (CAST(strftime('%s', 'now') AS INTEGER) - 604800) * 1000
    ) / 7.0,
    post_rate_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE body_hash IS NOT NULL;
