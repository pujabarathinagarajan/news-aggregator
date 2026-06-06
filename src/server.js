const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const { createDefaultSources } = require('./sources');
const { FileRepository } = require('./repository/FileRepository');
const { AggregatorService } = require('./aggregator/AggregatorService');
const { createRouter } = require('./api/routes');
const { sendJson } = require('./api/httpUtils');

const PORT = process.env.PORT || 3000;
const REFRESH_INTERVAL_MS = Number(process.env.REFRESH_INTERVAL_MS) || 30_000;

const DATA_DIR = path.join(__dirname, '..', 'data', 'mock');
const STORE_PATH = path.join(__dirname, '..', 'data', 'store.json');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.yaml': 'application/yaml',
  '.yml': 'application/yaml',
};

async function serveStatic(req, res) {
  let filePath = path.join(PUBLIC_DIR, req.url === '/' ? 'index.html' : req.url);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return true;
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

async function bootstrap() {
  const repository = new FileRepository(STORE_PATH);
  await repository.load();

  const sources = createDefaultSources(DATA_DIR);
  const aggregator = new AggregatorService(sources, repository);
  const router = createRouter(aggregator);

  const { errors } = await aggregator.refresh();
  if (errors.length > 0) {
    console.warn('[Startup] Ingestion warnings:', errors);
  }

  aggregator.startAutoRefresh(REFRESH_INTERVAL_MS);
  console.log(`[Aggregator] Auto-refresh every ${REFRESH_INTERVAL_MS / 1000}s`);

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return res.end();
    }

    const handled = await router.handle(req, res);
    if (handled) return;

    const served = await serveStatic(req, res);
    if (served) return;

    sendJson(res, 404, { error: 'Not found' });
  });

  server.listen(PORT, () => {
    console.log(`News Aggregator running at http://localhost:${PORT}`);
    console.log(`Swagger UI at http://localhost:${PORT}/swagger.html`);
  });

  const shutdown = () => {
    aggregator.stopAutoRefresh();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { bootstrap };
