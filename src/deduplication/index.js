const { AggregatedStory } = require('../models/Article');
const { fuzzySimilarity, titlesMatch } = require('../utils/stringSimilarity');
const { generateStoryId } = require('../utils/idGenerator');

/** Default similarity threshold for near-duplicate detection (0–1) */
const DEFAULT_THRESHOLD = 0.45;

/**
 * Picks the earliest publication timestamp from attributions.
 */
function earliestPublishedAt(attributions) {
  return attributions
    .map((a) => a.publishedAt)
    .filter(Boolean)
    .sort()[0];
}

/**
 * Picks the longest non-empty summary as the canonical summary.
 */
function bestSummary(attributions) {
  return attributions
    .map((a) => a.summary)
    .filter((s) => s && s.trim())
    .sort((a, b) => b.length - a.length)[0] || '';
}

/**
 * Picks the first non-null category from attributions.
 */
function firstCategory(attributions) {
  return attributions.find((a) => a.category)?.category ?? null;
}

/**
 * Collects all URLs from an Article or AggregatedStory.
 */
function collectUrls(entity) {
  if (entity.attributions) {
    return entity.attributions.map((a) => a.url).filter(Boolean);
  }
  return entity.url ? [entity.url] : [];
}

/**
 * Determines if two articles (or a story and article) are near-duplicates.
 * Checks URL overlap first, then fuzzy title similarity.
 */
function areDuplicates(entityA, entityB, threshold = DEFAULT_THRESHOLD) {
  const urlsA = collectUrls(entityA);
  const urlsB = collectUrls(entityB);
  if (urlsA.some((u) => urlsB.includes(u))) {
    return true;
  }

  if (titlesMatch(entityA.title, entityB.title, threshold)) {
    return true;
  }

  return fuzzySimilarity(entityA.title, entityB.title) >= threshold;
}

/**
 * Merges a new article into an existing AggregatedStory.
 * Preserves all source attributions.
 */
function mergeIntoStory(story, article) {
  const existingUrls = new Set(story.attributions.map((a) => a.url));
  const existingSourceIds = new Set(
    story.attributions.map((a) => `${a.sourceName}:${a.sourceArticleId}`)
  );

  const key = `${article.sourceName}:${article.sourceArticleId}`;
  if (existingSourceIds.has(key)) {
    return story; // exact same source article already tracked
  }

  story.attributions.push(article);

  // Refresh canonical fields from full attribution set
  story.publishedAt = earliestPublishedAt(story.attributions);
  story.summary = bestSummary(story.attributions);
  story.category = firstCategory(story.attributions);
  story.sourceNames = [...new Set(story.attributions.map((a) => a.sourceName))];

  return story;
}

/**
 * Creates a new AggregatedStory from a single article.
 */
function createStoryFromArticle(article) {
  return new AggregatedStory({
    id: generateStoryId(),
    title: article.title,
    summary: article.summary,
    publishedAt: article.publishedAt,
    category: article.category,
    attributions: [article],
  });
}

/**
 * Deduplicates a list of normalized articles into AggregatedStory instances.
 * Uses fuzzy title matching; preserves all source attributions on merge.
 *
 * @param {import('../models/Article').Article[]} articles
 * @param {{ threshold?: number }} [options]
 * @returns {AggregatedStory[]}
 */
function deduplicate(articles, options = {}) {
  const threshold = options.threshold ?? DEFAULT_THRESHOLD;
  const stories = [];

  for (const article of articles) {
    let matched = false;

    for (const story of stories) {
      if (areDuplicates(story, article, threshold)) {
        mergeIntoStory(story, article);
        matched = true;
        break;
      }
    }

    if (!matched) {
      stories.push(createStoryFromArticle(article));
    }
  }

  return stories;
}

/**
 * Merges incoming stories with existing store on refresh.
 * Matches by story id or fuzzy title against existing stories.
 */
function mergeStories(existingStories, newStories, threshold = DEFAULT_THRESHOLD) {
  const merged = existingStories.map((s) => ({
    ...s,
    attributions: [...s.attributions],
    sourceNames: [...s.sourceNames],
  }));

  for (const incoming of newStories) {
    let matched = false;

    for (const existing of merged) {
      const titleMatch = titlesMatch(existing.title, incoming.title, threshold);
      const urlOverlap = incoming.attributions.some((a) =>
        existing.attributions.some((b) => a.url && b.url && a.url === b.url)
      );

      if (titleMatch || urlOverlap) {
        for (const attr of incoming.attributions) {
          mergeIntoStory(existing, attr);
        }
        matched = true;
        break;
      }
    }

    if (!matched) {
      merged.push(incoming);
    }
  }

  return merged;
}

module.exports = {
  DEFAULT_THRESHOLD,
  areDuplicates,
  deduplicate,
  mergeStories,
  mergeIntoStory,
  createStoryFromArticle,
  earliestPublishedAt,
  bestSummary,
};
