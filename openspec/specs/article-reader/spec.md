# article-reader Specification

## Purpose
Keep articles readable in the reading view by fitting embedded media to the reading column, and by treating feed HTML that carries a `Source` link to the item's own article as partial content, so the full article is extracted instead.

## Requirements

### Requirement: Embedded media SHALL fit the reading column width

During extraction, each `iframe`, `video`, and `embed` element SHALL be normalized so it renders within the reading column width without horizontal overflow, preserving its intrinsic aspect ratio. The reading view CSS SHALL constrain `iframe`, `video`, and `embed` to `max-width:100%` as a safety net for any media the extractor does not process.

#### Scenario: Extracted media is fitted to the reading column
- **WHEN** extraction processes an iframe, video or embed
- **THEN** when the element has `width`/`height` attributes, the extracted element SHALL carry an inline style of `width:100%;height:auto;aspect-ratio:<w>/<h>`
- **AND** When attributes are absent, the element SHALL fall back to `aspect-ratio:16/9`.

#### Scenario: Article contains a YouTube embed with width/height attributes

- **WHEN** extraction processes an article containing an `<iframe>` with `width="560"` and `height="315"`
- **THEN** the extracted iframe has inline `style="width:100%;height:auto;aspect-ratio:560/315"`
- **AND** the iframe renders fully inside the reading column with no horizontal overflow

#### Scenario: Embedded media without dimensions

- **WHEN** extraction processes an `<iframe>` or `<video>` with no `width`/`height` attributes
- **THEN** the element falls back to `aspect-ratio:16/9` with `width:100%;height:auto`

#### Scenario: Media not processed by the extractor

- **WHEN** the reading view renders article HTML containing an `iframe`, `video`, or `embed` that the extractor did not normalize
- **THEN** the CSS `max-width:100%` rule prevents it from overflowing the viewport

### Requirement: Self-referential source links identify partial feed content

When feed HTML contains a link labeled `Source` that resolves to the item's own article URL, the feed parser SHALL classify the HTML as partial content so the reader can use the article extraction path. A `Source` link to a different URL SHALL NOT by itself classify otherwise complete feed HTML as partial.

#### Scenario: Quanta-style source link
- **WHEN** an entry's feed HTML contains a short body and a `Source` link to the entry's article URL
- **THEN** the parser SHALL not store that HTML as full article content
- **AND** the reader SHALL be able to request full-text extraction from the article URL

#### Scenario: External source link
- **WHEN** complete feed HTML contains a `Source` link to a different URL
- **THEN** the parser SHALL not classify the HTML as partial solely because of that label

#### Scenario: Existing full-article CTA
- **WHEN** feed HTML ends with an existing full-article CTA such as `Read full article`
- **THEN** the parser SHALL continue to classify the HTML as partial content

### Requirement: Article HTML is sanitised before rendering

The reading view SHALL pass every article body through an allowlist HTML sanitiser immediately before inserting it into the page.

#### Scenario: Disallowed article markup is stripped
- **WHEN** the reader sanitises an article body
- **THEN** the sanitiser SHALL remove `script`, `style`, `form`, `object`, `svg` and `math` elements, every event-handler attribute, `id`, `class` and `name` attributes, and URLs with a `javascript:` scheme.

#### Scenario: Allowed markup and media attributes are retained
- **WHEN** the reader sanitises an article body
- **THEN** the sanitiser SHALL keep `figure`, `figcaption`, `picture`, `source`, `img` (with `src`, `srcset`, `alt`, `width`, `height` and `data-original-src`), `strong`, `em`, `small`, `b`, `i`, headings, lists, `blockquote`, `pre`, `code`, tables, and links with `href`, `target` and `rel`
- **AND** it SHALL preserve relative `/img?url=` proxy URLs and keep inline `style` only on `img`, `iframe`, `video` and `embed`
- **AND** it SHALL remove an `iframe` or `embed` unless its `src` is an absolute `http:` or `https:` URL
- **AND** any element with a `target` SHALL render with `target="_blank"` and `rel="noopener noreferrer"`

#### Scenario: Inline event handler in an extracted image

- **WHEN** a body containing `<img src="/img?url=x" onerror="alert(1)">` is rendered
- **THEN** the image is rendered with its proxy `src`
- **AND** it has no `onerror` attribute

#### Scenario: Script and style elements

- **WHEN** a body contains `script` or `style` elements
- **THEN** neither the elements nor their contents are rendered

#### Scenario: Figure markup

- **WHEN** a body contains a `figure` with a `picture`, `source` elements, a proxied `img` with `srcset`, `alt`, `width`, `height` and `data-original-src`, and a formatted `figcaption`
- **THEN** the rendered markup is unchanged

#### Scenario: Fitted media embed

- **WHEN** a body contains an `iframe` with an absolute `https:` `src` and the inline style written by media fitting
- **THEN** the iframe and its style are rendered unchanged

#### Scenario: Same-origin frame

- **WHEN** a body contains an `iframe` whose `src` is relative or uses a non-HTTP scheme
- **THEN** the iframe is not rendered

### Requirement: Article bodies are sanitised before storage

Feed HTML written by `bulkUpsertItems` and Readability output written by `saveExtractedHtml` SHALL be passed through the same sanitiser before they are stored in `itemBodies`. Bodies stored before this requirement SHALL NOT be rewritten in place; render-time sanitisation covers them until a refresh or a new extraction replaces them.

#### Scenario: Feed HTML with an event handler

- **WHEN** a refresh stores feed HTML containing `<p onclick="alert(1)">`
- **THEN** the stored `html` contains the paragraph without the `onclick` attribute

#### Scenario: Extraction with a javascript: link

- **WHEN** an extraction containing `<a href="javascript:alert(1)">` is saved
- **THEN** the stored `extractedHtml` contains the link without the `href`

### Requirement: Full feed content retains its effective XML base

The parser SHALL retain the effective XML base URI with full feed content, honoring inherited `xml:base` values and using the feed document URL when no base is declared.

#### Scenario: Content declares its own XML base

- **WHEN** an Atom entry's content declares `xml:base="https://example.com/posts/one/"`
- **THEN** the stored body SHALL retain `https://example.com/posts/one/` as its base URL

#### Scenario: Content inherits its base from the entry or feed

- **WHEN** Atom content has no `xml:base` of its own and the entry or feed declares one
- **THEN** the stored body base SHALL resolve against the nearest inherited effective base

#### Scenario: Content has no declared XML base

- **WHEN** feed-provided full HTML has no applicable `xml:base`
- **THEN** the stored body base SHALL be the feed document URL

### Requirement: Remote feed article images use the image proxy

The reader SHALL resolve remote image URLs against the full content's effective XML base and route valid HTTP(S) image sources through `/img?url=`. Existing proxy URLs SHALL remain unchanged; malformed and non-HTTP(S) sources SHALL be omitted.

#### Scenario: Atom content has a root-relative image

- **WHEN** feed content based at `https://example.com/posts/one/` contains `<img src="/assets/chart.svg">`
- **THEN** the rendered image source SHALL be the `/img?url=` proxy for `https://example.com/assets/chart.svg`

#### Scenario: Responsive image candidates are proxied

- **WHEN** feed HTML contains `img[srcset]` or `picture source[srcset]` with relative or absolute HTTP(S) candidates
- **THEN** every valid candidate URL SHALL be resolved against the effective content base and rewritten through `/img?url=` while preserving its descriptor

#### Scenario: Existing proxy image remains stable

- **WHEN** a full feed body or extracted body already contains an `/img?url=` image URL
- **THEN** the reader SHALL preserve that URL without wrapping it in another proxy URL

#### Scenario: Invalid image source is omitted

- **WHEN** an image source candidate is malformed or uses a non-HTTP(S) scheme
- **THEN** that candidate SHALL be omitted from the rendered image sources

### Requirement: Article figures use standard element styles

The reading view SHALL style article figures by standard element, without site-specific classes, using the theme tokens. A `figure` SHALL have vertical spacing and no horizontal margin at every viewport width. An image inside it SHALL be centred and scale down to the column width with automatic height, without being enlarged beyond its natural size. A `figcaption` SHALL use the interface sans-serif font, a smaller size than body text and the muted text colour.

#### Scenario: Figure with title, image and caption

- **WHEN** an article contains a `figure` with a bold title paragraph, an `img` and a `figcaption`
- **THEN** the figure has no horizontal margin
- **AND** the image is no wider than the figure, with its aspect ratio preserved
- **AND** the caption uses the sans-serif font, a smaller size than body text and the muted text colour
- **AND** the title keeps its bold weight

#### Scenario: Figure on desktop

- **WHEN** an article containing a `figure` is displayed at a viewport width wider than 768 CSS pixels
- **THEN** the figure has no horizontal margin

#### Scenario: Image narrower than the column

- **WHEN** a `figure` contains an image whose natural width is less than the reading column
- **THEN** the image renders at its natural width, centred, and is not enlarged

### Requirement: Article images use responsive sources within the reading column
The reading view SHALL preserve usable publisher-provided image variants and supply a size hint based on its content width for width-based candidate lists. Density-based candidate lists SHALL retain their density descriptors. All remote candidates SHALL use the image proxy.

#### Scenario: Publisher markup expects the full viewport
- **WHEN** feed HTML or extracted HTML supplies width-based image candidates
- **THEN** the browser SHALL receive the reading column's content width as its size hint, including after the column changes size

#### Scenario: Extraction restores a responsive lead image
- **WHEN** the extractor injects a lead image and an original page image identifies the same URL through its source or candidate list
- **THEN** the injected image SHALL carry that image's usable candidates

#### Scenario: An inline image cannot be loaded
- **WHEN** the proxy or browser cannot load an inline image
- **THEN** the broken image SHALL be hidden while its existing caption and the article's Open original action remain available

### Requirement: Reader shows the summary while the full article is fetched
When the reader has to fetch and extract an article, it SHALL show the byline, the stored summary if there is one, and a loading message announced as a status until extraction finishes. Articles whose text is already stored SHALL NOT show the preview. When extraction fails, the notice SHALL include a visibly labelled link to the original article.

#### Scenario: Full article has to be fetched
- **WHEN** the user opens an article with no stored body
- **THEN** the reader SHALL show its summary and a loading message straight away
- **AND** the full article SHALL replace both when it arrives

#### Scenario: Article text is already stored
- **WHEN** the user opens an article whose feed HTML or extraction is stored
- **THEN** the reader SHALL show the article without the summary preview

#### Scenario: Extraction fails
- **WHEN** the full article cannot be fetched or extracted
- **THEN** the reader SHALL show the summary and a link labelled "Read original"
