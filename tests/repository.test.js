const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const { FileRepository } = require('../src/repository/FileRepository');
const { Article, AggregatedStory } = require('../src/models/Article');
const { AggregatorService } = require('../src/aggregator/AggregatorService');
const { FileSource, FailingSource } = require('../src/sources');

describe('FileRepository', () => {
  let tmpDir;
  let storePath;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'news-store-'));
    storePath = path.join(tmpDir, 'store.json');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  function sampleStory() {
    const article = new Article({
      id: 'art1',
      sourceArticleId: 's1',
      title: 'Test Story',
      summary: 'Summary',
      sourceName: 'Source A',
      publishedAt: '2026-06-06T08:00:00Z',
      url: 'https://example.com/1',
      category: 'Tech',
    });
    return new AggregatedStory({
      id: 'story1',
      title: 'Test Story',
      summary: 'Summary',
      publishedAt: '2026-06-06T08:00:00Z',
      category: 'Tech',
      attributions: [article],
    });
  }

  test('creates store file on first load', async () => {
    const repo = new FileRepository(storePath);
    await repo.load();
    assert.deepEqual(repo.stories, []);
  });

  test('persists and reloads stories', async () => {
    const repo = new FileRepository(storePath);
    repo.setStories([sampleStory()]);
    await repo.save();

    const repo2 = new FileRepository(storePath);
    await repo2.load();
    assert.equal(repo2.stories.length, 1);
    assert.equal(repo2.stories[0].title, 'Test Story');
    assert.equal(repo2.stories[0].attributions[0].sourceName, 'Source A');
  });

  test('filters by source', () => {
    const repo = new FileRepository(storePath);
    const a = sampleStory();
    const b = new AggregatedStory({
      id: 'story2',
      title: 'Other',
      summary: 'S',
      publishedAt: '2026-06-06T09:00:00Z',
      category: 'Business',
      attributions: [
        new Article({
          id: 'a2',
          sourceArticleId: 's2',
          title: 'Other',
          summary: 'S',
          sourceName: 'GlobalNews Wire',
          publishedAt: '2026-06-06T09:00:00Z',
          url: 'https://example.com/2',
        }),
      ],
    });
    repo.setStories([a, b]);

    const filtered = repo.query({ source: 'global' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'story2');
  });

  test('filters by category and sorts ascending', () => {
    const repo = new FileRepository(storePath);
    repo.setStories([
      new AggregatedStory({
        id: 's1',
        title: 'Late',
        summary: '',
        publishedAt: '2026-06-06T10:00:00Z',
        category: 'Tech',
        attributions: [],
      }),
      new AggregatedStory({
        id: 's2',
        title: 'Early',
        summary: '',
        publishedAt: '2026-06-06T08:00:00Z',
        category: 'Tech',
        attributions: [],
      }),
    ]);

    const results = repo.query({ category: 'tech', sort: 'asc' });
    assert.equal(results[0].title, 'Early');
    assert.equal(results[1].title, 'Late');
  });

  test('getById returns null for unknown id', () => {
    const repo = new FileRepository(storePath);
    assert.equal(repo.getById('missing'), null);
  });
});

describe('AggregatorService', () => {
  let tmpDir;
  let storePath;
  let dataDir;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'news-agg-'));
    storePath = path.join(tmpDir, 'store.json');
    dataDir = path.join(__dirname, '..', 'data', 'mock');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  test('ingests from all mock sources and deduplicates', async () => {
    const repo = new FileRepository(storePath);
    await repo.load();

    const sources = [
      new FileSource('TechPulse RSS', path.join(dataDir, 'source-a-rss.json')),
      new FileSource('GlobalNews Wire', path.join(dataDir, 'source-b-newsapi.json')),
      new FileSource('City Herald', path.join(dataDir, 'source-c-feed.json')),
    ];

    const aggregator = new AggregatorService(sources, repo);
    const { stories, errors } = await aggregator.refresh();

    const totalAttributions = stories.reduce((sum, s) => sum + s.attributions.length, 0);

    assert.ok(stories.length >= 10);
    assert.ok(stories.length < totalAttributions);

    const aiStory = stories.find((s) => s.attributions.length >= 3);
    assert.ok(aiStory);

    assert.ok(errors.length > 0);
  });

  test('continues when one source fails', async () => {
    const repo = new FileRepository(storePath);
    await repo.load();

    const sources = [
      new FailingSource('Broken Source', 'Connection timeout'),
      new FileSource('TechPulse RSS', path.join(dataDir, 'source-a-rss.json')),
    ];

    const aggregator = new AggregatorService(sources, repo);
    const { stories, errors } = await aggregator.refresh();

    assert.ok(stories.length > 0);
    assert.ok(errors.some((e) => e.includes('Connection timeout')));
  });

  test('refresh merges new data without losing existing attributions', async () => {
    const repo = new FileRepository(storePath);
    await repo.load();

    const sources = [
      new FileSource('TechPulse RSS', path.join(dataDir, 'source-a-rss.json')),
      new FileSource('GlobalNews Wire', path.join(dataDir, 'source-b-newsapi.json')),
      new FileSource('City Herald', path.join(dataDir, 'source-c-feed.json')),
    ];

    const aggregator = new AggregatorService(sources, repo);
    await aggregator.refresh();
    const countAfterFirst = repo.stories.length;

    await aggregator.refresh();
    assert.equal(repo.stories.length, countAfterFirst);
  });
});
