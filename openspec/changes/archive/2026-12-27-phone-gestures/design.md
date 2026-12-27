# Design

- The pull uses touch events because the browser takes over vertical pointer drags for scrolling. The move listener is not passive, so it can stop scrolling once a downward drag starts at the top. It returns at once for every other drag.
- Only the indicator moves, through a transform, so a long list is not laid out again during a pull.
- The spinner shows for 1.2 seconds, then the existing activity marker reports the rest of the refresh.
- The drawer uses the same dead zone, axis lock and commit distance as the article swipe, and ignores touches that start at the left screen edge.
