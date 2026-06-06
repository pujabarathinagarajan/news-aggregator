/**
 * Unified internal article representation.
 * All source-specific formats normalize into this shape.
 */
class Article {
  /**
   * @param {object} params
   * @param {string} params.id - Canonical story id (assigned after dedup)
   * @param {string} params.sourceArticleId - Original id/reference from source
   * @param {string} params.title
   * @param {string} params.summary
   * @param {string} params.sourceName
   * @param {string} params.publishedAt - ISO 8601 timestamp
   * @param {string} params.url
   * @param {string|null} [params.category]
   */
  constructor({
    id,
    sourceArticleId,
    title,
    summary,
    sourceName,
    publishedAt,
    url,
    category = null,
  }) {
    this.id = id;
    this.sourceArticleId = sourceArticleId;
    this.title = title;
    this.summary = summary;
    this.sourceName = sourceName;
    this.publishedAt = publishedAt;
    this.url = url;
    this.category = category;
  }

  /** Required fields for a valid normalized article */
  static REQUIRED_FIELDS = ['title', 'sourceName', 'publishedAt', 'url'];

  /**
   * Validates raw normalized payload before Article construction.
   * @returns {{ valid: boolean, missing: string[] }}
   */
  static validateFields(data) {
    const missing = Article.REQUIRED_FIELDS.filter(
      (field) => !data[field] || String(data[field]).trim() === ''
    );
    return { valid: missing.length === 0, missing };
  }
}

/**
 * Aggregated story after deduplication — one canonical view with all source attributions.
 */
class AggregatedStory {
  /**
   * @param {object} params
   * @param {string} params.id
   * @param {string} params.title
   * @param {string} params.summary
   * @param {string} params.publishedAt
   * @param {string|null} params.category
   * @param {import('./Article.js').Article[]} params.attributions
   */
  constructor({ id, title, summary, publishedAt, category, attributions }) {
    this.id = id;
    this.title = title;
    this.summary = summary;
    this.publishedAt = publishedAt;
    this.category = category;
    this.attributions = attributions;
    this.sourceNames = [...new Set(attributions.map((a) => a.sourceName))];
  }
}

module.exports = { Article, AggregatedStory };
