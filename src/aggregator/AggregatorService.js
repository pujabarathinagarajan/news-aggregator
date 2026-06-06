const { normalize } = require('../normalizers');
const { deduplicate, mergeStories } = require('../deduplication');

/**
 * Orchestrates multi-source ingestion, normalization, deduplication, and persistence.
 */
class AggregatorService {
  /**
   * @param {import('../sources/index').BaseSource[]} sources
   * @param {import('../repository/FileRepository').FileRepository} repository
   */
  constructor(sources, repository) {
    this.sources = sources;
    this.repository = repository;
    this.refreshIntervalMs = 60_000;
    this._refreshTimer = null;
  }

  /**
   * Ingests from all sources, normalizes, deduplicates, and persists.
   * Continues on partial failures.
   * @returns {Promise<{ stories: import('../models/Article').AggregatedStory[], errors: string[] }>}
   */
  async refresh() {
    const allArticles = [];
    const errors = [];

    for (const source of this.sources) {
      const result = await source.fetch();

      if (!result.success) {
        errors.push(result.error);
        continue;
      }

      const { articles, errors: normErrors } = normalize(source.name, result.data);
      allArticles.push(...articles);
      errors.push(...normErrors);
    }

    const newStories = deduplicate(allArticles);
    const existing = this.repository.stories;
    const merged = existing.length > 0
      ? mergeStories(existing, newStories)
      : newStories;

    this.repository.setStories(merged, errors);
    await this.repository.save();

    return { stories: merged, errors };
  }

  /** Starts periodic auto-refresh */
  startAutoRefresh(intervalMs = this.refreshIntervalMs) {
    this.stopAutoRefresh();
    this.refreshIntervalMs = intervalMs;
    this._refreshTimer = setInterval(() => {
      this.refresh().catch((err) => {
        console.error('[Aggregator] Auto-refresh failed:', err.message);
      });
    }, intervalMs);
  }

  stopAutoRefresh() {
    if (this._refreshTimer) {
      clearInterval(this._refreshTimer);
      this._refreshTimer = null;
    }
  }

  query(filters) {
    return this.repository.query(filters);
  }

  getStoryById(id) {
    return this.repository.getById(id);
  }

  getStats() {
    return this.repository.getStats();
  }
}

module.exports = { AggregatorService };
