# Design

## Bottom bar

Equal-width adjoining buttons leave no dead space between targets, so each is as wide as the screen allows: 78px on a 390px phone and 64px on a 320px phone. Labels are visible because the icons alone were hard to tell apart. Two alternatives were mocked up. Larger icons in the existing places kept the controls out of reach, and a single floating button added a tap to every filter and star.

There is no usage data, so controls were placed by purpose: those used for every article or on most visits stay in the bar, and occasional ones move to a menu with names.

## Menus

`ActionMenu` uses a native modal `dialog`, which supplies focus containment, Escape and focus return. The same markup is a dropdown on desktop and a sheet on mobile.

## Previous and next

`focusedIndex` also tracks hover and keyboard highlight, and the list clears it on `mouseleave`. Browsers send that event when the reader covers or resizes the list. The position is now looked up from the open article, and `focusedIndex` is used only when the article is not in the list.

## Trade-offs

The mobile list loses its fixed wordmark, and the mobile article loses the title that appeared in the top chrome on scroll. Desktop feed rows grow from 33px to 40px. A pending Show action now covers part of the list on mobile until used.
