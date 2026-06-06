/** Common words excluded from token comparison */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'on', 'in', 'at', 'to', 'for', 'of', 'and', 'or',
  'is', 'are', 'was', 'be', 'by', 'with', 'from', 'as', 'its', 'it',
]);

/**
 * Text normalization for fuzzy comparison.
 * Strips punctuation, lowercases, collapses whitespace.
 */
function normalizeText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Simple de-pluralization for token comparison.
 */
function stemToken(token) {
  if (token.endsWith('s') && token.length > 3) {
    return token.slice(0, -1);
  }
  return token;
}

/**
 * Tokenizes normalized text into a Set of stemmed words (length >= 2, not stop words).
 */
function tokenize(text) {
  const normalized = normalizeText(text);
  if (!normalized) return new Set();
  return new Set(
    normalized
      .split(' ')
      .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
      .map(stemToken)
  );
}

/**
 * Jaccard similarity between two strings based on word tokens.
 */
function jaccardSimilarity(a, b) {
  const tokensA = tokenize(a);
  const tokensB = tokenize(b);

  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection++;
  }

  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Counts shared significant tokens (length >= 4) after stemming.
 * Strong signal for near-duplicate news headlines.
 */
function significantTokenOverlap(a, b) {
  const tokensA = [...tokenize(a)].filter((t) => t.length >= 4);
  const tokensB = tokenize(b);
  let shared = 0;

  for (const token of tokensA) {
    if (tokensB.has(token)) shared++;
  }
  return shared;
}

/**
 * Levenshtein distance between two strings.
 */
function levenshtein(a, b) {
  const s = normalizeText(a);
  const t = normalizeText(b);
  const m = s.length;
  const n = t.length;

  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * Normalized Levenshtein similarity (0–1).
 */
function levenshteinSimilarity(a, b) {
  const s = normalizeText(a);
  const t = normalizeText(b);
  const maxLen = Math.max(s.length, t.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

/**
 * Combined fuzzy score: weighted average of Jaccard and Levenshtein.
 */
function fuzzySimilarity(a, b) {
  const jaccard = jaccardSimilarity(a, b);
  const levenshteinSim = levenshteinSimilarity(a, b);
  return jaccard * 0.6 + levenshteinSim * 0.4;
}

/**
 * Determines if two titles represent the same story.
 * Uses fuzzy score OR significant token overlap (>= 3 shared key terms).
 */
function titlesMatch(a, b, threshold = 0.45) {
  if (significantTokenOverlap(a, b) >= 3) return true;
  return fuzzySimilarity(a, b) >= threshold;
}

module.exports = {
  normalizeText,
  tokenize,
  jaccardSimilarity,
  levenshteinSimilarity,
  fuzzySimilarity,
  significantTokenOverlap,
  titlesMatch,
};
