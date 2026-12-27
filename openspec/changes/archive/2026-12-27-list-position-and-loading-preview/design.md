# Design

`reloadItems` records the feed and tag selection of the last list it published. If the selection differs at the next publication, the list scrolls to the top and no anchor is restored. If the list is already at the top, no anchor is restored either, which extends the existing rule for automatic arrivals to explicit refreshes. The unread, starred and order toggles keep the current anchor behaviour.

`openItemForReading` takes an optional callback and calls it just before extraction starts. The reader shows the summary only then, so articles whose text is already stored do not flash a preview. The preview resets the scroll position when it appears, and the finished article replaces it without another scroll reset.
