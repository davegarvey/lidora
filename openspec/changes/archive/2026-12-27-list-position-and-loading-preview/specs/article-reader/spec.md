# article-reader Delta

## ADDED Requirements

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
