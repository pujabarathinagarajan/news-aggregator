const crypto = require('crypto');

/** Generates a stable short id from input string */
function hashId(input) {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 12);
}

/** Generates a unique story id */
function generateStoryId() {
  return `story_${crypto.randomUUID().slice(0, 8)}`;
}

module.exports = { hashId, generateStoryId };
