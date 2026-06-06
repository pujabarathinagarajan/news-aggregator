const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const fs = require('fs/promises');
const os = require('os');
const { FileRepository } = require('../src/repository/FileRepository');
const { AggregatorService } = require('../src/aggregator/AggregatorService');
const { FileSource } = require('../src/sources');
const { createRouter } = require('../src/api/routes');
const { Article, AggregatedStory } = require('../src/models/Article');

function request(baseUrl, method, urlPath) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const req = http.request(url, { method }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          body: body ? JSON.parse(body) : null,
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('API routes', () => {
  let server;
  let baseUrl;
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'news-api-'));
    const storePath = path.join(tmpDir, 'store.json');
    const repo = new FileRepository(storePath);
    await repo.load();

    const article = new Article({
      id: 'a1',
      sourceArticleId: 's1',
      title: 'API Test Story',
      summary: 'Test summary',
      sourceName: 'Test Source',
      publishedAt: '2026-06-06T08:00:00Z',
      url: 'https://example.com/test',
      category: 'Tech',
    });

    repo.setStories([
      new AggregatedStory({
        id: 'story-api-1',
        title: 'API Test Story',
        summary: 'Test summary',
        publishedAt: '2026-06-06T08:00:00Z',
        category: 'Tech',
        attributions: [article],
      }),
    ]);
    await repo.save();

    const dataDir = path.join(__dirname, '..', 'data', 'mock');
    const sources = [
      new FileSource('TechPulse RSS', path.join(dataDir, 'source-a-rss.json')),
    ];
    const aggregator = new AggregatorService(sources, repo);
    const router = createRouter(aggregator);

    server = http.createServer(async (req, res) => {
      await router.handle(req, res);
    });

    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  test('GET /api/stories returns story list', async () => {
    const res = await request(baseUrl, 'GET', '/api/stories');
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.stories[0].title, 'API Test Story');
  });

  test('GET /api/stories filters by category', async () => {
    const res = await request(baseUrl, 'GET', '/api/stories?category=tech');
    assert.equal(res.body.count, 1);

    const empty = await request(baseUrl, 'GET', '/api/stories?category=sports');
    assert.equal(empty.body.count, 0);
  });

  test('GET /api/stories/:id returns attributions', async () => {
    const res = await request(baseUrl, 'GET', '/api/stories/story-api-1');
    assert.equal(res.status, 200);
    assert.equal(res.body.attributions.length, 1);
    assert.equal(res.body.attributions[0].sourceName, 'Test Source');
  });

  test('GET /api/stories/:id returns 404 for unknown id', async () => {
    const res = await request(baseUrl, 'GET', '/api/stories/unknown');
    assert.equal(res.status, 404);
  });

  test('GET /api/health returns ok', async () => {
    const res = await request(baseUrl, 'GET', '/api/health');
    assert.equal(res.body.status, 'ok');
  });
});
