const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeText,
  jaccardSimilarity,
  levenshteinSimilarity,
  fuzzySimilarity,
  titlesMatch,
} = require('../src/utils/stringSimilarity');

describe('stringSimilarity', () => {
  describe('normalizeText', () => {
    test('lowercases and strips punctuation', () => {
      assert.equal(normalizeText('Hello, World!'), 'hello world');
    });

    test('returns empty string for null/undefined', () => {
      assert.equal(normalizeText(null), '');
      assert.equal(normalizeText(undefined), '');
    });

    test('collapses whitespace', () => {
      assert.equal(normalizeText('  foo   bar  '), 'foo bar');
    });
  });

  describe('jaccardSimilarity', () => {
    test('returns 1 for identical strings', () => {
      assert.equal(jaccardSimilarity('AI model breaks record', 'AI model breaks record'), 1);
    });

    test('returns high score for reordered similar titles', () => {
      assert.equal(
        titlesMatch(
          'New AI Model Sets Record on Benchmarks',
          'AI Model Breaks Records on Industry Benchmarks'
        ),
        true
      );
    });

    test('returns 0 for completely different strings', () => {
      assert.equal(jaccardSimilarity('Weather forecast sunny', 'Stock market crashes'), 0);
    });

    test('handles empty strings', () => {
      assert.equal(jaccardSimilarity('', ''), 1);
      assert.equal(jaccardSimilarity('hello', ''), 0);
    });
  });

  describe('fuzzySimilarity', () => {
    test('detects near-duplicate news titles via token overlap', () => {
      assert.equal(
        titlesMatch(
          'AI Breakthrough: New Model Sets Record on Benchmarks',
          'New AI Model Breaks Records on Industry Benchmarks'
        ),
        true
      );
    });

    test('does not match unrelated articles', () => {
      const score = fuzzySimilarity(
        'Electric Vehicle Sales Surge in Q2',
        'Local Festival Draws Record Crowds'
      );
      assert.ok(score < 0.3);
    });

    test('levenshtein component catches typos', () => {
      assert.ok(levenshteinSimilarity('benchmark', 'benchmarck') > 0.8);
    });
  });
});
