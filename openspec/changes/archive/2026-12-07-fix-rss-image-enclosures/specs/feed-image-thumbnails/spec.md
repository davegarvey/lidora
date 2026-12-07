## ADDED Requirements

### Requirement: RSS image enclosures provide a thumbnail fallback
When existing media tags and entry HTML yield no thumbnail, the parser SHALL select the first RSS enclosure in feed order with an image MIME type and a usable HTTP or HTTPS URL. Relative enclosure URLs SHALL resolve against the enclosure's effective XML base URL.

#### Scenario: RSS item has a photo only as an enclosure
- **WHEN** an RSS item has a text description and a JPEG enclosure
- **THEN** the parsed item SHALL use the enclosure URL as its thumbnail and keep the description as an excerpt

#### Scenario: Multiple enclosures include unsupported candidates
- **WHEN** non-image enclosures or enclosures with missing or unusable URLs appear before an image enclosure with a valid URL
- **THEN** the parsed item SHALL use the first valid image enclosure

#### Scenario: Entry already has a thumbnail source
- **WHEN** an entry has a usable media thumbnail or inline HTML image as well as an image enclosure
- **THEN** the parser SHALL keep its existing thumbnail selection

#### Scenario: Relative enclosure URL uses XML base
- **WHEN** an RSS image enclosure has a relative URL and inherits or declares an XML base URL
- **THEN** the parser SHALL store the resolved absolute HTTP or HTTPS URL
