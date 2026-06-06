const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { Article } = require('../src/models/Article');
const {
  normalizeRssSource,
  normalizeNewsApiSource,
  normalizeFeedSource,
  parseRssDate,
} = require('../src/normalizers');

describe('normalizers', () => {
  describe('parseRssDate', () => {
    test('parses RFC 2822 date', () => {
      const iso = parseRssDate('Sat, 06 Jun 2026 08:00:00 GMT');
      assert.equal(iso, '2026-06-06T08:00:00.000Z');
    });

    test('returns null for invalid date', () => {
      assert.equal(parseRssDate('not-a-date'), null);
      assert.equal(parseRssDate(null), null);
    });
  });

  describe('normalizeRssSource', () => {
    const raw = {
      channel: {
        items: [
          {
            guid: 'tp-001',
            title: 'Test Title',
            description: 'Summary text',
            link: 'https://example.com/1',
            pubDate: 'Sat, 06 Jun 2026 08:00:00 GMT',
            category: 'Tech',
          },
          {
            guid: 'tp-bad',
            title: '   ',
            link: 'https://example.com/bad',
            pubDate: 'Sat, 06 Jun 2026 08:00:00 GMT',
          },
        ],
      },
    };

    test('normalizes valid RSS items', () => {
      const { articles, errors } = normalizeRssSource(raw, 'TechPulse RSS');
      assert.equal(articles.length, 1);
      assert.ok(articles[0] instanceof Article);
      assert.equal(articles[0].title, 'Test Title');
      assert.equal(articles[0].sourceName, 'TechPulse RSS');
      assert.equal(articles[0].category, 'Tech');
    });

    test('reports errors for malformed items', () => {
      const { errors } = normalizeRssSource(raw, 'TechPulse RSS');
      assert.equal(errors.length, 1);
      assert.ok(errors[0].includes('missing required fields'));
    });

    test('handles missing channel.items', () => {
      const { articles, errors } = normalizeRssSource({}, 'TechPulse RSS');
      assert.equal(articles.length, 0);
      assert.ok(errors[0].includes('invalid channel.items'));
    });
  });

  describe('normalizeNewsApiSource', () => {
    test('maps alternate field names', () => {
      const raw = {
        articles: [
          {
            article_id: 'gnw-101',
            headline: 'Headline Here',
            snippet: 'Snippet here',
            source_name: 'GlobalNews Wire',
            timestamp: '2026-06-06T08:15:00Z',
            web_url: 'https://example.com/story',
            topic: 'tech',
          },
        ],
      };

      const { articles, errors } = normalizeNewsApiSource(raw, 'GlobalNews Wire');
      assert.equal(errors.length, 0);
      assert.equal(articles[0].title, 'Headline Here');
      assert.equal(articles[0].url, 'https://example.com/story');
      assert.equal(articles[0].category, 'tech');
    });

    test('skips articles without URL', () => {
      const raw = {
        articles: [
          {
            article_id: 'x',
            headline: 'No URL',
            timestamp: '2026-06-06T08:00:00Z',
          },
        ],
      };
      const { articles, errors } = normalizeNewsApiSource(raw, 'GlobalNews Wire');
      assert.equal(articles.length, 0);
      assert.equal(errors.length, 1);
    });
  });

  describe('normalizeFeedSource', () => {
    test('extracts nested content and metadata', () => {
      const raw = {
        feed: {
          meta: { provider: 'City Herald' },
          entries: [
            {
              id: 'ch-501',
              content: {
                title: 'Nested Title',
                body: 'Nested body',
                tags: ['AI', 'Science'],
              },
              metadata: {
                published: { iso: '2026-06-06T08:30:00.000Z' },
                canonical: 'https://example.com/nested',
              },
            },
          ],
        },
      };

      const { articles, errors } = normalizeFeedSource(raw, 'City Herald');
      assert.equal(errors.length, 0);
      assert.equal(articles[0].title, 'Nested Title');
      assert.equal(articles[0].sourceName, 'City Herald');
      assert.equal(articles[0].category, 'AI');
    });
  });
});
