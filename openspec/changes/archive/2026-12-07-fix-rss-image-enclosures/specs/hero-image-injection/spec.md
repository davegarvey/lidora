## MODIFIED Requirements

### Requirement: Feed items SHALL store thumbnail URL
The feed parser SHALL store the selected thumbnail URL on the item record as a `thumbnail` field. It SHALL prefer supported media tags, then an inline HTML image, then a usable RSS image enclosure. If none yields a URL, `thumbnail` SHALL be `null`.

#### Scenario: Feed entry has a media:thumbnail element
- **WHEN** the feed parser processes an RSS entry containing `<media:thumbnail url="...">`
- **THEN** the thumbnail URL is extracted and stored on the item as `thumbnail`

#### Scenario: Feed entry has media:content with an image URL
- **WHEN** the feed parser processes an RSS entry containing `<media:content url="..." type="image/jpeg">`
- **THEN** the content URL is extracted and stored on the item as `thumbnail`

#### Scenario: Feed entry has neither media:thumbnail nor media:content
- **WHEN** the feed parser processes a feed entry with no usable media tag, inline HTML image, or RSS image enclosure
- **THEN** the item's `thumbnail` field is set to `null`
