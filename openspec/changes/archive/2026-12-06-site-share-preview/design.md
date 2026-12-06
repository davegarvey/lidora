## Context

The homepage and About page already have static HTML and canonical URLs for the hosted site. Crawlers can read their heads without loading the reader.

## Goals / Non-Goals

- Give the two public product entry points a recognisable preview with minimal, readable copy.
- Keep the image and its metadata static.

## Decisions

- Use one 1200 × 630 PNG with the existing Lidora mark, italic serif wordmark and “RSS in your browser” in the centre. Use the app’s Mocha colours and generous crop margins.
- Embed Open Graph and X metadata directly in each HTML document. Use the official HTTPS image URL and each page’s existing canonical URL.
