import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const isProd = process.env.NODE_ENV === 'production';
const port = process.env.PORT || 3000;

async function createServer() {
  const app = express();
  
  app.use(cors());
  app.use(compression({
    level: 6,
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      return compression.filter(req, res);
    }
  }));

  let vite;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      root,
      logLevel: 'info',
      server: {
        middlewareMode: true,
        watch: {
          usePolling: true,
          interval: 100
        }
      },
      appType: 'custom'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(root, 'dist/client'), {
      index: false,
      maxAge: '1y'
    }));
  }

  app.use('*', async (req, res, next) => {
    const url = req.originalUrl;
    
    try {
      let template, render;
      
      if (!isProd) {
        template = fs.readFileSync(path.resolve(root, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        render = (await vite.ssrLoadModule('/src/entry-server.js')).render;
      } else {
        template = fs.readFileSync(path.resolve(root, 'dist/client/index.html'), 'utf-8');
        render = (await import('../dist/server/entry-server.js')).render;
      }

      const { appHtml, headTags, initialState } = await render(url);

      const html = template
        .replace(`<!--app-head-->`, headTags || '')
        .replace(`<!--app-html-->`, appHtml)
        .replace(`<!--initial-state-->`, `<script>window.__INITIAL_STATE__ = ${JSON.stringify(initialState)}</script>`);

      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    } catch (e) {
      if (!isProd) vite.ssrFixStacktrace(e);
      console.error(e.stack);
      next(e);
    }
  });

  return { app };
}

createServer().then(({ app }) => {
  app.listen(port, () => {
    console.log(`SSR服务器运行在 http://localhost:${port}`);
    console.log(`环境: ${isProd ? '生产' : '开发'}`);
  });
});
