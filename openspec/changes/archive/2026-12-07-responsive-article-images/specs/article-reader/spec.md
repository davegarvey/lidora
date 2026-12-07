## ADDED Requirements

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
