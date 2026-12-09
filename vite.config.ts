import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function coachBridgePlugin(): Plugin {
  const dataDir = path.resolve(__dirname, 'coach-data');
  const runsFile = path.join(dataDir, 'runs.json');
  const planFile = path.join(dataDir, 'coach-plan.json');
  const requestFile = path.join(dataDir, 'request.json');

  const ensureDir = () => {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  };

  return {
    name: 'antigravity-coach-bridge',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/api/runs' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              ensureDir();
              const parsed = JSON.parse(body);
              fs.writeFileSync(runsFile, JSON.stringify(parsed, null, 2), 'utf-8');
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            }
          });
          return;
        }

        if (req.url === '/api/coach-request' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              ensureDir();
              const parsed = JSON.parse(body);
              fs.writeFileSync(
                requestFile,
                JSON.stringify({ ...parsed, timestamp: Date.now() }, null, 2),
                'utf-8'
              );
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            }
          });
          return;
        }

        if (req.url?.startsWith('/api/coach-plan') && req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          if (!fs.existsSync(planFile)) {
            res.end(JSON.stringify({ plan: null }));
            return;
          }
          try {
            const content = fs.readFileSync(planFile, 'utf-8');
            res.end(JSON.stringify({ plan: JSON.parse(content) }));
          } catch {
            res.end(JSON.stringify({ plan: null }));
          }
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), coachBridgePlugin()],
});
