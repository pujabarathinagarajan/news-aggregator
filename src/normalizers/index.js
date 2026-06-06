const { Article } = require('../models/Article');
const { hashId } = require('../utils/idGenerator');

/**
 * Parses RFC 2822 / RSS-style dates into ISO 8601.
 */
function parseRssDate(dateStr) {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Normalizes Source A (RSS-like JSON) into Article instances.
 * @param {object} raw
 * @param {string} sourceName
 * @returns {{ articles: Article[], errors: string[] }}
 */
function normalizeRssSource(raw, sourceName) {
  const articles = [];
  const errors = [];
  const items = raw?.channel?.items;
  if (!Array.isArray(items)) {
    return { articles, errors: [`${sourceName}: invalid channel.items structure`] };
  }

  items.forEach((item, index) => {
    const payload = {
      id: hashId(`${sourceName}:${item.guid || item.link || index}`),
      sourceArticleId: String(item.guid || item.link || index),
      title: item.title?.trim(),
      summary: item.description?.trim() || '',
      sourceName,
      publishedAt: parseRssDate(item.pubDate),
      url: item.link?.trim(),
      category: item.category?.trim() || null,
    };

    const { valid, missing } = Article.validateFields(payload);
    if (!valid) {
      errors.push(`${sourceName}[${index}]: missing required fields: ${missing.join(', ')}`);
      return;
    }

    articles.push(new Article(payload));
  });

  return { articles, errors };
}

/**
 * Normalizes Source B (flat JSON with different field names).
 */
function normalizeNewsApiSource(raw, sourceName) {
  const articles = [];
  const errors = [];
  const items = raw?.articles ?? [];

  if (!Array.isArray(items)) {
    return { articles, errors: [`${sourceName}: invalid articles array`] };
  }

  items.forEach((item, index) => {
    const payload = {
      id: hashId(`${sourceName}:${item.article_id || index}`),
      sourceArticleId: String(item.article_id || index),
      title: item.headline?.trim(),
      summary: item.snippet?.trim() || '',
      sourceName: item.source_name?.trim() || sourceName,
      publishedAt: item.timestamp || null,
      url: item.web_url?.trim(),
      category: item.topic?.trim() || null,
    };

    const { valid, missing } = Article.validateFields(payload);
    if (!valid) {
      errors.push(`${sourceName}[${index}]: missing required fields: ${missing.join(', ')}`);
      return;
    }

    articles.push(new Article(payload));
  });

  return { articles, errors };
}

/**
 * Normalizes Source C (nested feed structure).
 */
function normalizeFeedSource(raw, sourceName) {
  const articles = [];
  const errors = [];
  const entries = raw?.feed?.entries ?? [];
  const provider = raw?.feed?.meta?.provider || sourceName;

  if (!Array.isArray(entries)) {
    return { articles, errors: [`${sourceName}: invalid feed.entries structure`] };
  }

  entries.forEach((entry, index) => {
    const tags = entry.content?.tags;
    const category = Array.isArray(tags) ? tags[0] : null;

    const payload = {
      id: hashId(`${provider}:${entry.id || index}`),
      sourceArticleId: String(entry.id || index),
      title: entry.content?.title?.trim(),
      summary: entry.content?.body?.trim() || '',
      sourceName: provider,
      publishedAt: entry.metadata?.published?.iso || null,
      url: entry.metadata?.canonical?.trim(),
      category: category || null,
    };

    const { valid, missing } = Article.validateFields(payload);
    if (!valid) {
      errors.push(`${sourceName}[${index}]: missing required fields: ${missing.join(', ')}`);
      return;
    }

    articles.push(new Article(payload));
  });

  return { articles, errors };
}

/** Maps source name → normalizer function */
const NORMALIZERS = {
  'TechPulse RSS': normalizeRssSource,
  'GlobalNews Wire': normalizeNewsApiSource,
  'City Herald': normalizeFeedSource,
};

/**
 * Routes raw source data to the appropriate normalizer.
 */
function normalize(sourceName, rawData) {
  const normalizer = NORMALIZERS[sourceName];
  if (!normalizer) {
    return {
      articles: [],
      errors: [`No normalizer registered for source: ${sourceName}`],
    };
  }
  return normalizer(rawData, sourceName);
}

module.exports = {
  normalize,
  normalizeRssSource,
  normalizeNewsApiSource,
  normalizeFeedSource,
  parseRssDate,
};
