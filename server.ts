import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { collectNaverWebtoons } from './server/collector.ts';
import {
  addCollectionLog,
  DEFAULT_PREFERENCES,
  getAllInteractions,
  getAllWebtoons,
  getCollectionLogs,
  getDb,
  getPreferences,
  getRecentRecommendationHistory,
  logRecommendationHistory,
  pruneMissingNaverWebtoons,
  restoreDefaultCatalog,
  savePreferences,
  upsertInteraction,
  upsertWebtoons,
} from './server/db.ts';
import {
  buildTfidfIndex,
  computeAgingAlerts,
  computeTasteAnalytics,
  findSimilarWebtoons,
  recommendWebtoons,
  type TfidfIndex,
} from './server/recommender.ts';
import type { ReadingStatus, UserPreferences, Webtoon, WebtoonStatus } from './src/types/webtoon.ts';

const PORT = 3000;
const ALLOWED_THUMB_HOSTS = new Set([
  'image-comic.pstatic.net',
  'shared-comic.pstatic.net',
  'thumb-comic.pstatic.net',
]);

let cachedTfidf: TfidfIndex | null = null;
function getTfidfIndex(webtoons: Webtoon[]): TfidfIndex {
  if (!cachedTfidf) {
    cachedTfidf = buildTfidfIndex(webtoons);
  }
  return cachedTfidf;
}
function invalidateTfidf(): void {
  cachedTfidf = null;
}

function sanitizePreferences(raw: unknown): UserPreferences {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserPreferences>;
  return {
    genres: Array.isArray(input.genres) ? input.genres.filter((x): x is string => typeof x === 'string').slice(0, 12) : DEFAULT_PREFERENCES.genres,
    subTags: Array.isArray(input.subTags) ? input.subTags.filter((x): x is string => typeof x === 'string').slice(0, 20) : DEFAULT_PREFERENCES.subTags,
    keywords: typeof input.keywords === 'string' ? input.keywords.slice(0, 120) : '',
    mbti: typeof input.mbti === 'string' ? input.mbti.slice(0, 4).toUpperCase() : '',
    age: typeof input.age === 'number' && Number.isFinite(input.age) && input.age >= 0 && input.age <= 120 ? Math.floor(input.age) : null,
    gender: input.gender === '여성' || input.gender === '남성' || input.gender === '기타' ? input.gender : '선택안함',
    mood: typeof input.mood === 'string' ? input.mood.slice(0, 40) : '',
    sortBy:
      input.sortBy === 'rating' ||
      input.sortBy === 'viewRank' ||
      input.sortBy === 'fans' ||
      input.sortBy === 'episodesDesc' ||
      input.sortBy === 'episodesAsc'
        ? input.sortBy
        : 'recommended',
    excludeWatched: Boolean(input.excludeWatched),
    onlyNew: Boolean(input.onlyNew),
    onlyHiddenGem: Boolean(input.onlyHiddenGem),
    onlyBookmarked: Boolean(input.onlyBookmarked),
    bingeCompleted: Boolean(input.bingeCompleted),
    weekday: typeof input.weekday === 'string' ? input.weekday.slice(0, 10) : '전체',
    statusFilter:
      input.statusFilter === '연재중' || input.statusFilter === '완결' || input.statusFilter === '휴재'
        ? input.statusFilter
        : '전체',
    minEpisodes:
      typeof input.minEpisodes === 'number' && Number.isFinite(input.minEpisodes) && input.minEpisodes >= 0
        ? Math.floor(input.minEpisodes)
        : null,
    maxEpisodes:
      typeof input.maxEpisodes === 'number' && Number.isFinite(input.maxEpisodes) && input.maxEpisodes >= 0
        ? Math.floor(input.maxEpisodes)
        : null,
  };
}

function sanitizeImportedWebtoon(raw: unknown, idx: number): Webtoon | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!title) return null;

  const now = new Date().toISOString();
  const id = typeof obj.id === 'string' || typeof obj.id === 'number' ? String(obj.id).trim() : `import_${Date.now()}_${idx}`;
  const author = typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : '작가 미상';
  const genre = typeof obj.genre === 'string' && obj.genre.trim() ? obj.genre.trim() : '드라마';
  const tags = Array.isArray(obj.tags) ? obj.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0) : [];
  const weekdays = Array.isArray(obj.weekdays)
    ? obj.weekdays.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
    : [];

  const rating = typeof obj.rating === 'number' && Number.isFinite(obj.rating) ? obj.rating : null;
  const episodes = typeof obj.episodes === 'number' && Number.isFinite(obj.episodes) ? Math.floor(obj.episodes) : null;
  const fans = typeof obj.fans === 'number' && Number.isFinite(obj.fans) ? Math.floor(obj.fans) : null;
  const views = typeof obj.views === 'number' && Number.isFinite(obj.views) ? Math.floor(obj.views) : null;
  const viewRank = typeof obj.viewRank === 'number' && Number.isFinite(obj.viewRank) ? Math.floor(obj.viewRank) : null;
  const minAge = typeof obj.minAge === 'number' && Number.isFinite(obj.minAge) ? Math.floor(obj.minAge) : null;

  const rawStatus = typeof obj.status === 'string' ? obj.status : '연재중';
  const status: WebtoonStatus = rawStatus === '완결' || rawStatus === '휴재' ? rawStatus : '연재중';

  let thumbnail = '';
  if (typeof obj.thumbnail === 'string' && obj.thumbnail.startsWith('https://')) {
    thumbnail = obj.thumbnail;
  }

  return {
    id,
    title,
    author,
    genre,
    tags,
    weekdays: weekdays.length > 0 ? weekdays : status === '완결' ? ['완결'] : [],
    rating,
    episodes,
    fans,
    views,
    viewRank,
    minAge,
    status,
    thumbnail,
    synopsis: typeof obj.synopsis === 'string' ? obj.synopsis.trim() : '',
    source: 'user_import',
    collectedAt: typeof obj.collectedAt === 'string' ? obj.collectedAt : now,
    updatedAt: now,
  };
}

async function startServer() {
  getDb(); // Initialize SQLite & seed initial verified catalog

  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Allowlisted thumbnail proxy to avoid browser hotlink issues on pstatic
  app.get('/api/thumb', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl) {
      res.status(400).send('Missing url');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).send('Invalid url');
      return;
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_THUMB_HOSTS.has(parsed.hostname)) {
      res.status(403).send('Disallowed thumbnail host');
      return;
    }
    try {
      const upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          Referer: 'https://comic.naver.com/',
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('Upstream error');
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch {
      res.status(502).send('Failed to fetch thumbnail');
    }
  });

  app.get('/api/bootstrap', (_req, res) => {
    const webtoons = getAllWebtoons();
    const preferences = getPreferences();
    const interactions = getAllInteractions();
    const index = getTfidfIndex(webtoons);
    const recommended = recommendWebtoons(webtoons, interactions, preferences, '', index);
    const agingAlerts = computeAgingAlerts(webtoons, interactions);
    const history = getRecentRecommendationHistory(8);
    const analytics = computeTasteAnalytics(webtoons, interactions, history);
    const collectionLogs = getCollectionLogs(10);

    res.json({
      items: recommended,
      totalCatalogCount: webtoons.length,
      preferences,
      interactions,
      agingAlerts,
      analytics,
      collectionLogs,
    });
  });

  app.post('/api/recommend', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      preferences?: unknown;
      searchQuery?: unknown;
      savePrefs?: unknown;
      recordHistory?: unknown;
    };
    const prefs = body.preferences ? sanitizePreferences(body.preferences) : getPreferences();
    if (body.savePrefs !== false) {
      savePreferences(prefs);
    }
    const searchQuery = typeof body.searchQuery === 'string' ? body.searchQuery.slice(0, 100) : '';
    const webtoons = getAllWebtoons();
    const interactions = getAllInteractions();
    const index = getTfidfIndex(webtoons);
    const items = recommendWebtoons(webtoons, interactions, prefs, searchQuery, index);

    if (body.recordHistory) {
      const parts: string[] = [];
      if (prefs.genres.length) parts.push(`장르:${prefs.genres.join(',')}`);
      if (prefs.subTags.length) parts.push(`태그:${prefs.subTags.join(',')}`);
      if (prefs.mood) parts.push(`분위기:${prefs.mood}`);
      if (prefs.mbti) parts.push(`MBTI:${prefs.mbti}`);
      if (prefs.keywords) parts.push(`키워드:${prefs.keywords}`);
      if (searchQuery) parts.push(`검색:${searchQuery}`);
      const summary = parts.length > 0 ? parts.join(' · ') : '전체 맞춤 추천';
      logRecommendationHistory(
        summary,
        items.slice(0, 6).map((i) => i.id)
      );
    }

    const history = getRecentRecommendationHistory(8);
    const analytics = computeTasteAnalytics(webtoons, interactions, history);

    res.json({
      items,
      totalCatalogCount: webtoons.length,
      preferences: prefs,
      analytics,
    });
  });

  app.get('/api/webtoons/:id/similar', (req, res) => {
    const id = req.params.id;
    const webtoons = getAllWebtoons();
    const target = webtoons.find((w) => w.id === id);
    if (!target) {
      res.status(404).json({ error: '작품을 찾을 수 없습니다.' });
      return;
    }
    const index = getTfidfIndex(webtoons);
    const similar = findSimilarWebtoons(target, webtoons, index, 4);
    res.json({ similar });
  });

  app.patch('/api/interactions/:id', (req, res) => {
    const id = req.params.id;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};

    if (typeof body.bookmarked === 'boolean') patch.bookmarked = body.bookmarked;
    if (body.liked === -1 || body.liked === 0 || body.liked === 1) patch.liked = body.liked;
    if (typeof body.watched === 'boolean') patch.watched = body.watched;
    if (
      body.readingStatus === '미감상' ||
      body.readingStatus === '묵혀두는 중' ||
      body.readingStatus === '정주행 중' ||
      body.readingStatus === '완독'
    ) {
      patch.readingStatus = body.readingStatus as ReadingStatus;
    }
    if (body.targetEpisodes === null) {
      patch.targetEpisodes = null;
    } else if (typeof body.targetEpisodes === 'number' && Number.isFinite(body.targetEpisodes)) {
      patch.targetEpisodes = Math.max(1, Math.min(5000, Math.floor(body.targetEpisodes)));
    }
    if (typeof body.note === 'string') {
      patch.note = body.note.slice(0, 500);
    }

    const updated = upsertInteraction(id, patch);
    const webtoons = getAllWebtoons();
    const interactions = getAllInteractions();
    const agingAlerts = computeAgingAlerts(webtoons, interactions);
    const history = getRecentRecommendationHistory(8);
    const analytics = computeTasteAnalytics(webtoons, interactions, history);

    res.json({ interaction: updated, agingAlerts, analytics });
  });

  app.post('/api/collect', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        perWeekdayLimit?: unknown;
        finishedLimit?: unknown;
      };
      const perWeekdayLimit =
        typeof body.perWeekdayLimit === 'number'
          ? Math.max(5, Math.min(40, Math.floor(body.perWeekdayLimit)))
          : 26;
      const finishedLimit =
        typeof body.finishedLimit === 'number'
          ? Math.max(10, Math.min(80, Math.floor(body.finishedLimit)))
          : 55;

      const collected = await collectNaverWebtoons({
        perWeekdayLimit,
        finishedLimit,
        includeTailGems: true,
      });

      if (collected.length === 0) {
        addCollectionLog('naver_api_live', 0, 0, 0, 'empty_response');
        res.status(502).json({ error: '외부 데이터를 불러오지 못했습니다. 기존 데이터는 유지됩니다.' });
        return;
      }

      const { added, updated } = upsertWebtoons(collected);
      const removed =
        collected.length >= 100
          ? pruneMissingNaverWebtoons(collected.map((w) => w.id))
          : 0;
      addCollectionLog('naver_api_live', collected.length, added, updated, 'completed');
      invalidateTfidf();

      res.json({
        fetchedCount: collected.length,
        addedCount: added,
        updatedCount: updated,
        removedCount: removed,
        collectionLogs: getCollectionLogs(10),
      });
    } catch (err) {
      addCollectionLog('naver_api_live', 0, 0, 0, 'error');
      res.status(500).json({ error: err instanceof Error ? err.message : '수집 중 오류 발생' });
    }
  });

  app.post('/api/import', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { items?: unknown };
    const rawList = Array.isArray(req.body) ? req.body : Array.isArray(body.items) ? body.items : null;
    if (!rawList) {
      res.status(400).json({ error: '유효한 JSON 웹툰 배열 형식이 아닙니다.' });
      return;
    }

    const sanitized: Webtoon[] = [];
    rawList.forEach((entry, idx) => {
      const item = sanitizeImportedWebtoon(entry, idx);
      if (item) sanitized.push(item);
    });

    if (sanitized.length === 0) {
      res.status(400).json({ error: '가져올 수 있는 유효한 웹툰 항목이 없습니다.' });
      return;
    }

    const { added, updated } = upsertWebtoons(sanitized);
    addCollectionLog('user_json_import', sanitized.length, added, updated, 'completed');
    invalidateTfidf();

    res.json({
      importedCount: sanitized.length,
      addedCount: added,
      updatedCount: updated,
      collectionLogs: getCollectionLogs(10),
    });
  });

  app.post('/api/restore', (_req, res) => {
    const result = restoreDefaultCatalog();
    invalidateTfidf();
    res.json({
      total: result.total,
      collectionLogs: getCollectionLogs(10),
    });
  });

  app.get('/api/export', (_req, res) => {
    const webtoons = getAllWebtoons();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="toon_pick_data.json"');
    res.send(JSON.stringify(webtoons, null, 2));
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TOON PICK server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
