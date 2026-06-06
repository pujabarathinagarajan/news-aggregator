const fs = require('fs/promises');
const path = require('path');
const { Article } = require('../models/Article');
const { AggregatedStory } = require('../models/Article');

/**
 * File-backed persistence for aggregated stories.
 * Serializes/deserializes JSON on disk.
 */
class FileRepository {
  /**
   * @param {string} storePath - Absolute path to store.json
   */
  constructor(storePath) {
    this.storePath = storePath;
    this.stories = [];
    this.lastRefreshedAt = null;
    this.ingestionErrors = [];
  }

  async load() {
    try {
      const raw = await fs.readFile(this.storePath, 'utf-8');
      const data = JSON.parse(raw);
      this.stories = (data.stories || []).map((s) => this._deserializeStory(s));
      this.lastRefreshedAt = data.lastRefreshedAt || null;
      this.ingestionErrors = data.ingestionErrors || [];
    } catch (err) {
      if (err.code === 'ENOENT') {
        await this.save();
        return;
      }
      throw err;
    }
  }

  async save() {
    const dir = path.dirname(this.storePath);
    await fs.mkdir(dir, { recursive: true });

    const payload = {
      lastRefreshedAt: this.lastRefreshedAt,
      ingestionErrors: this.ingestionErrors,
      stories: this.stories.map((s) => this._serializeStory(s)),
    };

    await fs.writeFile(this.storePath, JSON.stringify(payload, null, 2), 'utf-8');
  }

  setStories(stories, errors = []) {
    this.stories = stories;
    this.lastRefreshedAt = new Date().toISOString();
    this.ingestionErrors = errors;
  }

  /**
   * Query stories with optional filters and sort.
   * @param {{ source?: string, category?: string, sort?: 'asc'|'desc' }} filters
   */
  query(filters = {}) {
    let results = [...this.stories];

    if (filters.source) {
      const sourceLower = filters.source.toLowerCase();
      results = results.filter((s) =>
        s.sourceNames.some((name) => name.toLowerCase().includes(sourceLower))
      );
    }

    if (filters.category) {
      const catLower = filters.category.toLowerCase();
      results = results.filter(
        (s) => s.category && s.category.toLowerCase().includes(catLower)
      );
    }

    const sortDir = filters.sort === 'asc' ? 1 : -1;
    results.sort((a, b) => {
      const dateA = new Date(a.publishedAt).getTime();
      const dateB = new Date(b.publishedAt).getTime();
      return (dateA - dateB) * sortDir;
    });

    return results;
  }

  getById(id) {
    return this.stories.find((s) => s.id === id) ?? null;
  }

  getStats() {
    return {
      totalStories: this.stories.length,
      totalAttributions: this.stories.reduce((sum, s) => sum + s.attributions.length, 0),
      lastRefreshedAt: this.lastRefreshedAt,
      errorCount: this.ingestionErrors.length,
    };
  }

  _serializeStory(story) {
    return {
      id: story.id,
      title: story.title,
      summary: story.summary,
      publishedAt: story.publishedAt,
      category: story.category,
      sourceNames: story.sourceNames,
      attributions: story.attributions.map((a) => ({
        id: a.id,
        sourceArticleId: a.sourceArticleId,
        title: a.title,
        summary: a.summary,
        sourceName: a.sourceName,
        publishedAt: a.publishedAt,
        url: a.url,
        category: a.category,
      })),
    };
  }

  _deserializeStory(data) {
    const attributions = (data.attributions || []).map(
      (a) =>
        new Article({
          id: a.id,
          sourceArticleId: a.sourceArticleId,
          title: a.title,
          summary: a.summary,
          sourceName: a.sourceName,
          publishedAt: a.publishedAt,
          url: a.url,
          category: a.category,
        })
    );

    return new AggregatedStory({
      id: data.id,
      title: data.title,
      summary: data.summary,
      publishedAt: data.publishedAt,
      category: data.category,
      attributions,
    });
  }
}

module.exports = { FileRepository };
