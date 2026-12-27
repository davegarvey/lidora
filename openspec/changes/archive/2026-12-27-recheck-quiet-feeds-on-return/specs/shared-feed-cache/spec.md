## MODIFIED Requirements

### Requirement: Derive freshness from upstream hints

The freshness lifetime of a representation SHALL be the longest of 15 minutes and any upstream freshness hint, capped at 24 hours. Header hints SHALL be `Cache-Control` `max-age`, otherwise `Expires` relative to `Date`; `s-maxage` SHALL be ignored. Feed hints SHALL be RSS `<ttl>` in minutes and `sy:updatePeriod` divided by `sy:updateFrequency`. A `304` revalidation SHALL recompute freshness from its own headers and the stored body.

#### Scenario: Upstream asks for a longer lifetime

- **WHEN** an upstream feed response has `Cache-Control: max-age=3600`
- **THEN** the proxy SHALL not contact the upstream for that URL for one hour

#### Scenario: Feed declares a ttl

- **WHEN** a feed body contains `<ttl>120</ttl>` and headers give no longer hint
- **THEN** the representation SHALL be fresh for two hours

#### Scenario: Short or excessive hints are bounded

- **WHEN** an upstream hint is shorter than 15 minutes or longer than 24 hours
- **THEN** the freshness lifetime SHALL be 15 minutes or 24 hours respectively

#### Scenario: Publisher sets a long CDN lifetime

- **WHEN** an upstream feed response has `Cache-Control: s-maxage=31536000, max-age=60` and its body gives no longer hint
- **THEN** the representation SHALL be fresh for 15 minutes
