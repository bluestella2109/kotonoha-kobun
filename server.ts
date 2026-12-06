import express from 'express';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_CSV_PATH = path.join(DATA_DIR, 'kobun_words.csv');
const KOBUN_CSV_TS_PATH = path.join(process.cwd(), 'src', 'data', 'kobunCsv.ts');

app.use(express.json({ limit: '2mb' }));

// Remove stale dummy CSV file if it contains the old placeholder dataset
try {
  if (fs.existsSync(DATA_CSV_PATH)) {
    const existing = fs.readFileSync(DATA_CSV_PATH, 'utf-8');
    if (existing.includes('reading,conjugation,meaning') || existing.includes('あはれなり,あわれなり')) {
      fs.unlinkSync(DATA_CSV_PATH);
    }
  }
} catch {
  // ignore cleanup errors
}

function formatKobunCsvTs(csvText: string): string {
  const escaped = csvText
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${');

  return `// サイト上の単語キャッシュ（仮データは含みません）
export const KOBUN_CSV = \`${escaped}\`;
`;
}

/**
 * Googleスプレッドシート公開CSVのリアルタイムプロキシ（CORS回避・キャッシュ無効化）
 */
app.get('/api/sheet', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl || !rawUrl.startsWith('https://docs.google.com/spreadsheets/')) {
    res.status(400).json({ error: '有効なGoogleスプレッドシートURLを指定してください。' });
    return;
  }

  try {
    const response = await fetch(rawUrl, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'text/csv, text/plain, */*',
        'Cache-Control': 'no-cache',
      },
    });

    if (!response.ok) {
      res.status(response.status).send(`Upstream error: ${response.statusText}`);
      return;
    }

    const csvText = await response.text();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(csvText);
  } catch (err) {
    console.error('Failed to proxy Google Sheet:', err);
    res.status(502).json({ error: 'スプレッドシートの取得に失敗しました。' });
  }
});

app.get('/api/words', (_req, res) => {
  try {
    if (fs.existsSync(DATA_CSV_PATH)) {
      const saved = fs.readFileSync(DATA_CSV_PATH, 'utf-8');
      res.json({ csvText: saved, updatedAt: Date.now() });
      return;
    }
  } catch (err) {
    console.warn('Failed to read data/kobun_words.csv:', err);
  }
  res.json({ csvText: '', updatedAt: Date.now() });
});

app.post('/api/words', (req, res) => {
  const { csvText } = req.body as { csvText?: unknown };
  if (typeof csvText !== 'string') {
    res.status(400).json({ error: '有効なCSVテキストが必要です。' });
    return;
  }

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_CSV_PATH, csvText.trim(), 'utf-8');
    if (fs.existsSync(path.dirname(KOBUN_CSV_TS_PATH))) {
      fs.writeFileSync(KOBUN_CSV_TS_PATH, formatKobunCsvTs(csvText.trim()), 'utf-8');
    }
    res.json({ ok: true, updatedAt: Date.now() });
  } catch (err) {
    console.error('Failed to persist words:', err);
    res.status(500).json({ error: '単語データの保存に失敗しました。' });
  }
});

app.post('/api/words/reset', (_req, res) => {
  try {
    if (fs.existsSync(DATA_CSV_PATH)) {
      fs.unlinkSync(DATA_CSV_PATH);
    }
    if (fs.existsSync(path.dirname(KOBUN_CSV_TS_PATH))) {
      fs.writeFileSync(KOBUN_CSV_TS_PATH, formatKobunCsvTs(''), 'utf-8');
    }
    res.json({ ok: true, csvText: '', updatedAt: Date.now() });
  } catch (err) {
    console.error('Failed to reset words:', err);
    res.status(500).json({ error: '単語データの初期化に失敗しました。' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
