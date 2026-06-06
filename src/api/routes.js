const { Router, sendJson } = require('./httpUtils');

/**
 * REST API routes for the news aggregator presentation layer.
 */
function createRouter(aggregator) {
  const router = new Router();

  router.get('/api/stories', (req, res) => {
    const { source, category, sort } = req.query;
    const stories = aggregator.query({
      source: source || undefined,
      category: category || undefined,
      sort: sort === 'asc' ? 'asc' : 'desc',
    });

    sendJson(res, 200, {
      count: stories.length,
      stories: stories.map(formatStorySummary),
    });
  });

  router.get('/api/stories/:id', (req, res) => {
    const story = aggregator.getStoryById(req.params.id);
    if (!story) {
      return sendJson(res, 404, { error: 'Story not found' });
    }
    sendJson(res, 200, formatStoryDetail(story));
  });

  router.post('/api/refresh', async (req, res) => {
    try {
      const { stories, errors } = await aggregator.refresh();
      sendJson(res, 200, {
        message: 'Refresh completed',
        storyCount: stories.length,
        errors,
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  router.get('/api/stats', (req, res) => {
    sendJson(res, 200, aggregator.getStats());
  });

  router.get('/api/health', (req, res) => {
    sendJson(res, 200, { status: 'ok' });
  });

  return router;
}

function formatStorySummary(story) {
  return {
    id: story.id,
    title: story.title,
    summary: story.summary,
    publishedAt: story.publishedAt,
    category: story.category,
    sourceCount: story.attributions.length,
    sourceNames: story.sourceNames,
  };
}

function formatStoryDetail(story) {
  return {
    ...formatStorySummary(story),
    attributions: story.attributions.map((a) => ({
      sourceName: a.sourceName,
      sourceArticleId: a.sourceArticleId,
      title: a.title,
      summary: a.summary,
      publishedAt: a.publishedAt,
      url: a.url,
      category: a.category,
    })),
  };
}

module.exports = { createRouter };
