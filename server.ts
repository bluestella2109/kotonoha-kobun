import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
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

const GAS_CONFIG_PATH = path.join(DATA_DIR, 'gas_config.json');
const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbyp5wIpqC5YEfiXlfVGI4jECYfAGf1HtLa5cA-ExXu4jYs_l2bQvkeucOwFyGfqJj1A/exec';

function isValidGasUrl(url: string): boolean {
  const t = (url || '').trim();
  return (
    t.startsWith('https://script.google.com/macros/') ||
    t.startsWith('https://script.googleusercontent.com/')
  );
}

function readStoredGasUrl(): string {
  const envUrl = (process.env.GAS_WEBAPP_URL || '').trim();
  if (envUrl && isValidGasUrl(envUrl)) return envUrl;
  try {
    if (fs.existsSync(GAS_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(GAS_CONFIG_PATH, 'utf-8')) as { gasUrl?: string };
      if (parsed.gasUrl && isValidGasUrl(parsed.gasUrl)) {
        return parsed.gasUrl.trim();
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_GAS_WEBAPP_URL;
}

app.get('/api/gas/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ gasUrl: readStoredGasUrl() });
});

app.post('/api/gas/config', (req, res) => {
  const { gasUrl, adminPass } = req.body as { gasUrl?: unknown; adminPass?: unknown };
  const expectedPass = process.env.ADMIN_PASSWORD || 'admin10406';
  if (typeof adminPass !== 'string' || adminPass !== expectedPass) {
    res.status(401).json({ error: '管理者認証が必要です。' });
    return;
  }
  if (typeof gasUrl !== 'string') {
    res.status(400).json({ error: 'URLの形式が不正です。' });
    return;
  }

  const trimmed = gasUrl.trim();
  if (trimmed && !isValidGasUrl(trimmed)) {
    res.status(400).json({ error: '有効なGoogle Apps Script URL (https://script.google.com/macros/...) を指定してください。' });
    return;
  }

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(GAS_CONFIG_PATH, JSON.stringify({ gasUrl: trimmed, updatedAt: Date.now() }, null, 2), 'utf-8');
    res.json({ ok: true, gasUrl: trimmed });
  } catch (err) {
    console.error('Failed to save GAS config:', err);
    res.status(500).json({ error: 'GAS設定の保存に失敗しました。' });
  }
});

/**
 * Google Apps Script Web App リアルタイムプロキシ（GET: 読込 / POST: 書込）
 */
app.get('/api/gas', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : readStoredGasUrl();
  if (!isValidGasUrl(rawUrl)) {
    res.status(400).json({ error: '有効なGoogle Apps Script URLを指定してください。' });
    return;
  }

  try {
    const separator = rawUrl.includes('?') ? '&' : '?';
    const response = await fetch(`${rawUrl}${separator}_ts=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: 'application/json, text/plain, */*',
      },
    });

    const text = await response.text();
    if (!response.ok) {
      res.status(response.status).json({ error: `GAS取得エラー (${response.status}): ${text.slice(0, 200)}` });
      return;
    }

    try {
      const parsed = JSON.parse(text);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json(parsed);
    } catch {
      res.status(502).json({
        error: 'GASからJSONが返却されませんでした。「アクセスできるユーザー: 全員」でウェブアプリをデプロイしているか確認してください。',
      });
    }
  } catch (err) {
    console.error('Failed to call GAS GET:', err);
    res.status(502).json({ error: 'GASへの接続に失敗しました。' });
  }
});

app.post('/api/gas', async (req, res) => {
  const { url, payload } = req.body as { url?: unknown; payload?: unknown };
  const targetUrl = typeof url === 'string' && url.trim() ? url.trim() : readStoredGasUrl();

  if (!isValidGasUrl(targetUrl)) {
    res.status(400).json({ error: '有効なGoogle Apps Script URLを指定してください。' });
    return;
  }

  const bodyString = JSON.stringify(payload ?? {});

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        redirect: 'follow',
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
          Accept: 'application/json, text/plain, */*',
        },
        body: bodyString,
      });

      const text = await response.text();
      if (!response.ok) {
        if (attempt === 0 && response.status >= 500) continue;
        res.status(response.status).json({ error: `GAS書込エラー (${response.status}): ${text.slice(0, 200)}` });
        return;
      }

      try {
        const parsed = JSON.parse(text);
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.json(parsed);
        return;
      } catch {
        res.status(502).json({
          error: 'GASからの応答を解析できませんでした。ウェブアプリのデプロイ設定（全員アクセス可）とdoPost実装を確認してください。',
        });
        return;
      }
    } catch (err) {
      if (attempt === 0) continue;
      console.error('Failed to call GAS POST:', err);
      res.status(502).json({ error: 'GASへの書き込みリクエストに失敗しました。' });
    }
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

// ==================== FRIENDS & PROGRESS SYNC API (NO POPUP LOGIN NEEDED) ====================
const FRIENDS_STORE_PATH = path.join(DATA_DIR, 'friends_store.json');
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface StoredFriendProfile {
  friendCode: string;
  accountTokenHash: string;
  pinHash?: string;
  nickname: string;
  rankTitle: string;
  rankLevel: number;
  rankSeal: string;
  streakDays: number;
  masteredCount: number;
  totalWordsLearned: number;
  totalStudySeconds: number;
  todayStudySeconds: number;
  lastStudyDate: string;
  bestKarutaCombo: number;
  recentActivity: string;
  seasonTheme: 'sakura' | 'aoba' | 'momiji' | 'yukiume';
  friendCodesList: string[];
  incomingAlerts: Array<{ fromCode: string; fromNickname: string; createdAt: number }>;
  createdAt: number;
  updatedAt: number;
}

interface FriendsStoreFile {
  usersByCode: Record<string, StoredFriendProfile>;
}

let inMemoryFriendsStore: FriendsStoreFile | null = null;

function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expected] = parts;
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  const bufA = Buffer.from(derived, 'hex');
  const bufB = Buffer.from(expected, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function loadFriendsStore(): FriendsStoreFile {
  if (inMemoryFriendsStore) {
    return inMemoryFriendsStore;
  }
  try {
    if (fs.existsSync(FRIENDS_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(FRIENDS_STORE_PATH, 'utf-8')) as FriendsStoreFile;
      if (parsed && parsed.usersByCode && typeof parsed.usersByCode === 'object') {
        inMemoryFriendsStore = parsed;
        return inMemoryFriendsStore;
      }
    }
  } catch (err) {
    console.warn('Failed to read friends store:', err);
  }
  inMemoryFriendsStore = { usersByCode: {} };
  return inMemoryFriendsStore;
}

function saveFriendsStore(store: FriendsStoreFile): boolean {
  inMemoryFriendsStore = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const suffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}`;
    const tmpPath = `${FRIENDS_STORE_PATH}.${suffix}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, FRIENDS_STORE_PATH);
    return true;
  } catch (err) {
    console.warn('Friends store persisted in memory (disk write skipped):', err);
    return false;
  }
}

function generateUniqueFriendCode(store: FriendsStoreFile): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(8);
    for (let i = 0; i < 8; i++) {
      code += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
    }
    if (!store.usersByCode[code]) {
      return code;
    }
  }
  return crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 10);
}

function toPublicProfile(u: StoredFriendProfile) {
  return {
    friendCode: u.friendCode,
    nickname: u.nickname,
    rankTitle: u.rankTitle,
    rankLevel: u.rankLevel,
    rankSeal: u.rankSeal,
    streakDays: u.streakDays,
    masteredCount: u.masteredCount,
    totalWordsLearned: u.totalWordsLearned,
    totalStudySeconds: u.totalStudySeconds,
    todayStudySeconds: u.todayStudySeconds,
    lastStudyDate: u.lastStudyDate,
    bestKarutaCombo: u.bestKarutaCombo,
    recentActivity: u.recentActivity,
    seasonTheme: u.seasonTheme,
    updatedAt: u.updatedAt,
  };
}

function clampSafeInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function cleanStr(val: unknown, maxLen: number, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t ? t.slice(0, maxLen) : fallback;
}

function getSafeBody(req: express.Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
}

function extractRequestToken(req: express.Request, body?: Record<string, unknown>): string {
  const headerToken = typeof req.headers['x-friend-token'] === 'string' ? req.headers['x-friend-token'].trim() : '';
  if (headerToken) return headerToken;
  const bodyToken = body && typeof body.accountToken === 'string' ? body.accountToken.trim() : '';
  if (bodyToken) return bodyToken;
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  return queryToken;
}

function findUserByToken(store: FriendsStoreFile, token: string): StoredFriendProfile | null {
  if (!token || token.length < 16 || token.length > 200) return null;
  const h = hashSecret(token);
  for (const user of Object.values(store.usersByCode)) {
    if (user.accountTokenHash === h) {
      return user;
    }
  }
  return null;
}

function normalizeCodeParam(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

app.post('/api/friends/sync', (req, res) => {
  const body = getSafeBody(req);
  const token = extractRequestToken(req, body);
  if (!token || token.length < 16 || token.length > 200) {
    res.status(400).json({ error: '有効なアカウント識別子が必要です。' });
    return;
  }

  const store = loadFriendsStore();
  const existing = findUserByToken(store, token);
  const now = Date.now();
  const tokenHash = hashSecret(token);

  const validSeasons = ['sakura', 'aoba', 'momiji', 'yukiume'] as const;
  const seasonTheme = validSeasons.includes(body.seasonTheme as (typeof validSeasons)[number])
    ? (body.seasonTheme as StoredFriendProfile['seasonTheme'])
    : 'yukiume';

  const nickname = cleanStr(body.nickname, 30, existing?.nickname || '名無しの門下生');
  const pinRaw = typeof body.pin === 'string' ? body.pin.trim() : '';
  let pinHash = existing?.pinHash;
  if (pinRaw.length >= 4 && pinRaw.length <= 32) {
    pinHash = hashPin(pinRaw);
  }

  let code = existing ? existing.friendCode : '';
  if (!code) {
    const preferredCode = normalizeCodeParam(body.preferredCode);
    if (/^[A-Z0-9]{6,12}$/.test(preferredCode) && !store.usersByCode[preferredCode]) {
      code = preferredCode;
    } else {
      code = generateUniqueFriendCode(store);
    }
  }

  const updated: StoredFriendProfile = {
    friendCode: code,
    accountTokenHash: tokenHash,
    ...(pinHash ? { pinHash } : {}),
    nickname,
    rankTitle: cleanStr(body.rankTitle, 40, existing?.rankTitle || '入門・初伝'),
    rankLevel: clampSafeInt(body.rankLevel, 1, 20, existing?.rankLevel || 1),
    rankSeal: cleanStr(body.rankSeal, 4, existing?.rankSeal || '初'),
    streakDays: clampSafeInt(body.streakDays, 0, 50000, existing?.streakDays || 0),
    masteredCount: clampSafeInt(body.masteredCount, 0, 50000, existing?.masteredCount || 0),
    totalWordsLearned: clampSafeInt(body.totalWordsLearned, 0, 10000000, existing?.totalWordsLearned || 0),
    totalStudySeconds: clampSafeInt(body.totalStudySeconds, 0, 100000000, existing?.totalStudySeconds || 0),
    todayStudySeconds: clampSafeInt(body.todayStudySeconds, 0, 1000000, existing?.todayStudySeconds || 0),
    lastStudyDate: cleanStr(body.lastStudyDate, 16, existing?.lastStudyDate || ''),
    bestKarutaCombo: clampSafeInt(body.bestKarutaCombo, 0, 100000, existing?.bestKarutaCombo || 0),
    recentActivity: cleanStr(body.recentActivity, 80, existing?.recentActivity || 'ことのは時計で学習中'),
    seasonTheme,
    friendCodesList: existing?.friendCodesList || [],
    incomingAlerts: existing?.incomingAlerts || [],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  store.usersByCode[code] = updated;
  saveFriendsStore(store);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, profile: toPublicProfile(updated), hasPin: Boolean(updated.pinHash) });
});

app.post('/api/friends/recover', (req, res) => {
  const body = getSafeBody(req);
  const code = normalizeCodeParam(body.friendCode);
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (!/^[A-Z0-9]{6,12}$/.test(code) || pin.length < 4) {
    res.status(400).json({ error: '友達コードと4文字以上の合い言葉を入力してください。' });
    return;
  }

  const store = loadFriendsStore();
  const target = store.usersByCode[code];
  if (!target || !target.pinHash || !verifyPin(pin, target.pinHash)) {
    res.status(401).json({ error: '友達コードまたは合い言葉が一致しません。' });
    return;
  }

  const newToken = crypto.randomBytes(24).toString('hex');
  target.accountTokenHash = hashSecret(newToken);
  target.updatedAt = Date.now();
  saveFriendsStore(store);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, accountToken: newToken, profile: toPublicProfile(target) });
});

app.get('/api/friends/overview', (req, res) => {
  const token = extractRequestToken(req);
  const store = loadFriendsStore();
  const me = findUserByToken(store, token);
  if (!me) {
    res.status(404).json({ error: 'アカウントが未登録です。' });
    return;
  }

  const friends = me.friendCodesList
    .map(c => store.usersByCode[c])
    .filter((u): u is StoredFriendProfile => Boolean(u))
    .map(toPublicProfile);

  const friendSet = new Set(me.friendCodesList);
  const incomingAlerts = me.incomingAlerts.filter(a => !friendSet.has(a.fromCode));

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    myProfile: toPublicProfile(me),
    hasPin: Boolean(me.pinHash),
    friends,
    incomingAlerts,
  });
});

app.post('/api/friends/add', (req, res) => {
  const body = getSafeBody(req);
  const token = extractRequestToken(req, body);
  const targetCode = normalizeCodeParam(body.friendCode);

  if (!/^[A-Z0-9]{6,12}$/.test(targetCode)) {
    res.status(400).json({ error: '友達コードは6〜12文字の半角英数字で入力してください。' });
    return;
  }

  const store = loadFriendsStore();
  const me = findUserByToken(store, token);
  if (!me) {
    res.status(401).json({ error: '先に自分の雅号（ニックネーム）を登録してください。' });
    return;
  }
  if (targetCode === me.friendCode) {
    res.status(400).json({ error: 'ご自身の友達コードは追加できません。' });
    return;
  }

  const target = store.usersByCode[targetCode];
  if (!target) {
    res.status(404).json({ error: 'この友達コードが見つかりませんでした。相手に一度「友達の学習」画面を開いてもらってください。' });
    return;
  }

  if (!me.friendCodesList.includes(targetCode)) {
    me.friendCodesList = [targetCode, ...me.friendCodesList].slice(0, 50);
  }
  me.incomingAlerts = me.incomingAlerts.filter(a => a.fromCode !== targetCode);

  // Add reverse notification for the friend if not already connected
  if (!target.friendCodesList.includes(me.friendCode)) {
    const alreadyAlerted = target.incomingAlerts.some(a => a.fromCode === me.friendCode);
    if (!alreadyAlerted) {
      target.incomingAlerts = [
        { fromCode: me.friendCode, fromNickname: me.nickname, createdAt: Date.now() },
        ...target.incomingAlerts,
      ].slice(0, 30);
    }
  }

  saveFriendsStore(store);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, friend: toPublicProfile(target) });
});

app.post('/api/friends/remove', (req, res) => {
  const body = getSafeBody(req);
  const token = extractRequestToken(req, body);
  const targetCode = normalizeCodeParam(body.friendCode);

  const store = loadFriendsStore();
  const me = findUserByToken(store, token);
  if (!me) {
    res.status(401).json({ error: '認証エラーです。' });
    return;
  }

  me.friendCodesList = me.friendCodesList.filter(c => c !== targetCode);
  saveFriendsStore(store);
  res.json({ ok: true });
});

app.post('/api/friends/dismiss-alert', (req, res) => {
  const body = getSafeBody(req);
  const token = extractRequestToken(req, body);
  const fromCode = normalizeCodeParam(body.fromCode);

  const store = loadFriendsStore();
  const me = findUserByToken(store, token);
  if (!me) {
    res.status(401).json({ error: '認証エラーです。' });
    return;
  }

  me.incomingAlerts = me.incomingAlerts.filter(a => a.fromCode !== fromCode);
  saveFriendsStore(store);
  res.json({ ok: true });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        allowedHosts: true,
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
