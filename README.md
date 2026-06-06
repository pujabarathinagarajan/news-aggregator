# Multi-source News Aggregator

A Node.js system that ingests news from multiple mock sources, normalizes articles into a unified format, deduplicates near-duplicate stories using fuzzy matching, persists results to disk, and exposes a REST API with a minimal web UI.

**Requirements:** Node.js 18+ (no external dependencies).

## Quick Start

```bash
npm start
```

Open **http://localhost:3000** in your browser.

**API docs (Swagger UI):** http://localhost:3000/swagger.html

Run tests:

```bash
npm test
```

## Architecture

```mermaid
flowchart LR
  subgraph ingestion [Ingestion Layer]
    SA[Source A - RSS JSON]
    SB[Source B - NewsAPI JSON]
    SC[Source C - Nested Feed]
  end

  subgraph core [Core Pipeline]
    N[Normalizers]
    D[Deduplicator]
    R[File Repository]
  end

  subgraph presentation [Presentation]
    API[REST API - Node HTTP]
    UI[Web UI]
  end

  SA --> N
  SB --> N
  SC --> N
  N --> D
  D --> R
  R --> API
  API --> UI
```

### Separation of Concerns

| Layer | Directory | Responsibility |
|-------|-----------|----------------|
| **Models** | `src/models/` | Unified `Article` and `AggregatedStory` data structures |
| **Sources** | `src/sources/` | Fetch raw data per provider (file-based mocks) |
| **Normalizers** | `src/normalizers/` | Map source-specific schemas → `Article` |
| **Deduplication** | `src/deduplication/` | Fuzzy near-duplicate detection & merge |
| **Repository** | `src/repository/` | File persistence, query/filter/sort |
| **Aggregator** | `src/aggregator/` | Orchestrates ingest → normalize → dedup → save |
| **API** | `src/api/` | REST endpoints (presentation layer) |
| **Frontend** | `public/` | Minimal UI consuming the API |

Adding a new source requires only:
1. A new adapter in `src/sources/` (or a new mock file + `FileSource` entry)
2. A normalizer function registered in `src/normalizers/index.js`

No changes needed to deduplication, repository, or API layers.

## Assumptions

- **Mock data only** — three JSON files simulate RSS, flat NewsAPI-style, and nested feed formats.
- **Required fields** — `title`, `sourceName`, `publishedAt`, and `url` are mandatory; missing records are skipped with logged errors.
- **Optional fields** — `category` and `summary` may be absent; defaults to `null` / empty string.
- **Deduplication scope** — fuzzy title matching (Jaccard token overlap + Levenshtein) with threshold `0.65`; exact URL match is an immediate duplicate.
- **Canonical story fields** — earliest `publishedAt`, longest `summary`, first available `category`.
- **Auto-refresh** — every 60 seconds (configurable via `REFRESH_INTERVAL_MS` env var).
- **Single-process** — no distributed locking; suitable for demo/assignment scope.

## Normalization Strategy

Each source adapter returns raw JSON. A dedicated normalizer maps fields:

| Source | Raw fields | Normalized fields |
|--------|-----------|-------------------|
| TechPulse RSS | `guid`, `title`, `description`, `link`, `pubDate`, `category` | Standard `Article` |
| GlobalNews Wire | `article_id`, `headline`, `snippet`, `web_url`, `timestamp`, `topic` | Standard `Article` |
| City Herald | `feed.entries[].content.*`, `metadata.published.iso`, `metadata.canonical` | Standard `Article` |

RSS dates (`pubDate`) are parsed from RFC 2822 into ISO 8601. Invalid or missing required fields produce per-record errors without aborting the batch.

## Deduplication Strategy

1. **URL exact match** — same URL → duplicate regardless of title.
2. **Fuzzy title match** — combined score = `0.6 × Jaccard(token sets) + 0.4 × Levenshtein similarity`.
3. **Threshold** — fuzzy score `0.45` plus significant token overlap (≥ 3 shared key terms ≥ 4 chars).
4. **Attribution preservation** — merged stories keep every source's original title, URL, publish time, and source name in `attributions[]`.
5. **Refresh merge** — on re-ingestion, new articles merge into existing stories by fuzzy title or URL overlap; duplicate source records are not re-added.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/stories` | List stories. Query: `source`, `category`, `sort` (`asc`/`desc`) |
| `GET` | `/api/stories/:id` | Story detail with full source attributions |
| `POST` | `/api/refresh` | Trigger manual re-ingestion |
| `GET` | `/api/stats` | Aggregator stats (counts, last refresh, errors) |
| `GET` | `/api/health` | Health check |
| — | `/swagger.html` | Interactive Swagger UI |
| — | `/openapi.yaml` | OpenAPI 3.0 spec |

## Error Handling

- **Source failure** — logged; other sources continue ingesting.
- **Malformed records** — skipped with descriptive error strings in `ingestionErrors`.
- **Missing optional fields** — article kept with defaults.
- **Missing required fields** — record rejected, error recorded.
- **Partial ingestion** — valid articles from failed batches still processed.

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `REFRESH_INTERVAL_MS` | `60000` | Auto-refresh interval |

## Limitations

- Fuzzy dedup may produce false positives for very short/generic titles or false negatives for heavily rewritten headlines.
- No authentication on API endpoints.
- File-based store is not concurrency-safe for multi-process deployments.
- Auto-refresh re-reads static mock files (demonstrates update/idempotency, not live API polling).

## Project Structure

```
news-aggregator/
├── data/mock/           # Mock source files (3 formats)
├── public/              # Minimal web UI
├── src/
│   ├── aggregator/      # Pipeline orchestration
│   ├── api/             # Express routes
│   ├── deduplication/   # Fuzzy dedup logic
│   ├── models/          # Article, AggregatedStory
│   ├── normalizers/     # Per-source field mapping
│   ├── repository/      # JSON file persistence
│   ├── sources/         # Source adapters
│   ├── utils/           # Similarity, ID helpers
│   └── server.js        # Entry point
└── tests/               # Unit tests
```

## Sample Demo Scenarios

The mock data intentionally includes:

1. **Multi-source ingestion** — 3 independent JSON sources
2. **Normalization** — different field names per source
3. **Deduplication** — 3 near-duplicate AI benchmark stories across all sources
4. **Filtering/sorting** — filter UI by source (`TechPulse`) or category (`Technology`); sort by recency
5. **Update behavior** — click "Refresh sources" or wait for auto-refresh; attributions merge without duplicates
6. **Error handling** — malformed entries in Source A (empty title) and Source B (missing URL) are skipped

## License

MIT
