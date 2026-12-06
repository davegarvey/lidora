## ADDED Requirements

### Requirement: Public product links have branded previews

The homepage and About page SHALL expose Open Graph and large-image X card metadata in the initial HTML. Each preview SHALL identify its page with a title, description and canonical URL. The previews SHALL use a shared, publicly fetchable landscape raster image at an absolute HTTPS URL, with image dimensions, MIME type and descriptive alternative text declared in the Open Graph tags. The image SHALL present the Lidora brand and a short description that remains readable in small previews.

#### Scenario: A sharing service fetches a product page

- **WHEN** a sharing crawler fetches `/` or `/about` without executing JavaScript
- **THEN** it SHALL find metadata for the requested page and the URL of the branded image
- **AND** an unauthenticated request to that image URL SHALL return the declared raster image
