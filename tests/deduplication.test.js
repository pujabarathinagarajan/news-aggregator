const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { Article } = require('../src/models/Article');
const {
  areDuplicates,
  deduplicate,
  mergeStories,
  mergeIntoStory,
  createStoryFromArticle,
} = require('../src/deduplication');

function makeArticle(overrides = {}) {
  return new Article({
    id: overrides.id || 'a1',
    sourceArticleId: overrides.sourceArticleId || 'src-1',
    title: overrides.title || 'Default Title',
    summary: overrides.summary || 'Summary',
    sourceName: overrides.sourceName || 'Source A',
    publishedAt: overrides.publishedAt || '2026-06-06T08:00:00Z',
    url: overrides.url || 'https://example.com/1',
    category: overrides.category || null,
  });
}

describe('deduplication', () => {
  describe('areDuplicates', () => {
    test('matches identical URLs', () => {
      const a = makeArticle({ url: 'https://example.com/same' });
      const b = makeArticle({
        sourceName: 'Source B',
        title: 'Completely different title',
        url: 'https://example.com/same',
      });
      assert.equal(areDuplicates(a, b), true);
    });

    test('matches fuzzy similar titles from different sources', () => {
      const a = makeArticle({
        title: 'AI Breakthrough: New Model Sets Record on Benchmarks',
        url: 'https://a.example/1',
      });
      const b = makeArticle({
        title: 'New AI Model Breaks Records on Industry Benchmarks',
        sourceName: 'Source B',
        url: 'https://b.example/2',
      });
      assert.equal(areDuplicates(a, b), true);
    });

    test('does not match unrelated articles', () => {
      const a = makeArticle({
        title: 'EV Sales Surge in Q2',
        url: 'https://example.com/ev',
      });
      const b = makeArticle({
        title: 'Local Festival Draws Crowds',
        sourceName: 'B',
        url: 'https://example.com/festival',
      });
      assert.equal(areDuplicates(a, b), false);
    });
  });

  describe('deduplicate', () => {
    test('merges near-duplicates and preserves attributions', () => {
      const articles = [
        makeArticle({
          title: 'AI Breakthrough: New Model Sets Record on Benchmarks',
          sourceName: 'TechPulse RSS',
          sourceArticleId: 'tp-001',
        }),
        makeArticle({
          title: 'New AI Model Breaks Records on Industry Benchmarks',
          sourceName: 'GlobalNews Wire',
          sourceArticleId: 'gnw-101',
          url: 'https://globalnews.example/ai',
        }),
        makeArticle({
          title: 'Electric Vehicle Sales Surge in Q2',
          sourceName: 'GlobalNews Wire',
          sourceArticleId: 'gnw-102',
          url: 'https://globalnews.example/ev',
        }),
      ];

      const stories = deduplicate(articles);
      assert.equal(stories.length, 2);

      const aiStory = stories.find((s) => s.title.includes('AI'));
      assert.equal(aiStory.attributions.length, 2);
      assert.ok(aiStory.sourceNames.includes('TechPulse RSS'));
      assert.ok(aiStory.sourceNames.includes('GlobalNews Wire'));
    });

    test('uses earliest publish date as canonical', () => {
      const articles = [
        makeArticle({
          title: 'Same Story Title Here',
          publishedAt: '2026-06-06T10:00:00Z',
          sourceName: 'A',
        }),
        makeArticle({
          title: 'Same Story Title Here!',
          publishedAt: '2026-06-06T08:00:00Z',
          sourceName: 'B',
          sourceArticleId: 'b2',
          url: 'https://b.example',
        }),
      ];

      const stories = deduplicate(articles, { threshold: 0.9 });
      assert.equal(stories[0].publishedAt, '2026-06-06T08:00:00Z');
    });

    test('returns one story per unique article when no duplicates', () => {
      const articles = [
        makeArticle({ title: 'Mars Rover Discovers Water Ice', url: 'https://a/1' }),
        makeArticle({
          title: 'Championship Final Ends in Overtime',
          url: 'https://a/2',
          sourceArticleId: '2',
        }),
      ];
      assert.equal(deduplicate(articles).length, 2);
    });
  });

  describe('mergeIntoStory', () => {
    test('does not duplicate same source article twice', () => {
      const article = makeArticle();
      const story = createStoryFromArticle(article);
      mergeIntoStory(story, article);
      assert.equal(story.attributions.length, 1);
    });

    test('adds new source attribution', () => {
      const story = createStoryFromArticle(makeArticle({ sourceName: 'A' }));
      mergeIntoStory(
        story,
        makeArticle({ sourceName: 'B', sourceArticleId: 'b1', url: 'https://b.example' })
      );
      assert.equal(story.attributions.length, 2);
    });
  });

  describe('mergeStories', () => {
    test('merges refresh data with existing store', () => {
      const existing = deduplicate([
        makeArticle({ title: 'AI News Story Today', sourceName: 'A' }),
      ]);

      const incoming = deduplicate([
        makeArticle({
          title: 'AI News Story Today Updated',
          sourceName: 'C',
          sourceArticleId: 'c1',
          url: 'https://c.example',
        }),
        makeArticle({
          title: 'Brand New Story',
          sourceName: 'C',
          sourceArticleId: 'c2',
          url: 'https://c.example/new',
        }),
      ]);

      const merged = mergeStories(existing, incoming);
      assert.equal(merged.length, 2);
      assert.ok(merged[0].attributions.length >= 2);
    });
  });
});
