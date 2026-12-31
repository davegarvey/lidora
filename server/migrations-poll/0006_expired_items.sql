-- Entries deleted from polled_items while their feed may still list them, so
-- a later poll does not store them again.
CREATE TABLE expired_items (
  feed_url TEXT NOT NULL,
  guid     TEXT NOT NULL,
  PRIMARY KEY (feed_url, guid)
) WITHOUT ROWID;
