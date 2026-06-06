const fs = require('fs/promises');
const path = require('path');

/**
 * Base contract for all news sources.
 * Each adapter fetches raw data in its native format.
 */
class BaseSource {
  constructor(name) {
    this.name = name;
  }

  /** @returns {Promise<{ success: boolean, data?: unknown, error?: string }>} */
  async fetch() {
    throw new Error('fetch() must be implemented by subclass');
  }
}

/**
 * Reads mock data from a JSON file on disk.
 * Simulates an RSS-style feed (Source A).
 */
class FileSource extends BaseSource {
  /**
   * @param {string} name - Human-readable source name
   * @param {string} filePath - Absolute path to mock data file
   */
  constructor(name, filePath) {
    super(name);
    this.filePath = filePath;
  }

  async fetch() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const data = JSON.parse(raw);
      return { success: true, data };
    } catch (err) {
      return {
        success: false,
        error: `Failed to read ${this.name}: ${err.message}`,
      };
    }
  }
}

/**
 * Simulates a source that can fail (for error-handling tests/demo).
 */
class FailingSource extends BaseSource {
  constructor(name, reason = 'Source unavailable') {
    super(name);
    this.reason = reason;
  }

  async fetch() {
    return { success: false, error: this.reason };
  }
}

/** Factory: registers all default mock sources */
function createDefaultSources(dataDir) {
  return [
    new FileSource('TechPulse RSS', path.join(dataDir, 'source-a-rss.json')),
    new FileSource('GlobalNews Wire', path.join(dataDir, 'source-b-newsapi.json')),
    new FileSource('City Herald', path.join(dataDir, 'source-c-feed.json')),
  ];
}

module.exports = { BaseSource, FileSource, FailingSource, createDefaultSources };
