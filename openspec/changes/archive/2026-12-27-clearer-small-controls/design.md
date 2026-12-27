# Design

- The light theme's secondary text becomes `#5c5f77`, the next darker tone in the Catppuccin Latte palette. Small text that used the overlay colour now uses the secondary text colour; borders, scrollbars and resize handles keep the overlay colour.
- Read rows use a `--read-opacity` token because the two themes need different values: 0.95 in the light theme and 0.75, unchanged, in the dark theme. Read titles stay distinct through regular weight and secondary colour against bold primary text.
- Search reads the existing `by-published` index and stops once title matches fill the limit. A word with few title matches therefore scans the whole library, as a search with no matches already did. Searches stay debounced and abortable.
- The scheme is added in the browser before discovery, so the server's address checks are unchanged. `http://` addresses are kept as typed.
