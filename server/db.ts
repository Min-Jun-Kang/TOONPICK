import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  CollectionLog,
  ReadingStatus,
  UserInteraction,
  UserPreferences,
  Webtoon,
  WebtoonStatus,
} from '../src/types/webtoon.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'toonpick.db');
const INITIAL_CATALOG_PATH = path.resolve(process.cwd(), 'server', 'initialCatalog.json');

export const DEFAULT_PREFERENCES: UserPreferences = {
  genres: [],
  subTags: [],
  keywords: '',
  mbti: '',
  age: null,
  gender: '선택안함',
  mood: '',
  sortBy: 'recommended',
  excludeWatched: false,
  onlyNew: false,
  onlyHiddenGem: false,
  onlyBookmarked: false,
  bingeCompleted: false,
  weekday: '전체',
  statusFilter: '전체',
  minEpisodes: null,
  maxEpisodes: null,
};

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS webtoons (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      genre TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      weekdays_json TEXT NOT NULL,
      rating REAL,
      episodes INTEGER,
      fans INTEGER,
      views INTEGER,
      view_rank INTEGER,
      min_age INTEGER,
      status TEXT NOT NULL,
      thumbnail TEXT NOT NULL,
      synopsis TEXT NOT NULL,
      source TEXT NOT NULL,
      collected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      prefs_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_interactions (
      webtoon_id TEXT PRIMARY KEY,
      bookmarked INTEGER NOT NULL DEFAULT 0,
      liked INTEGER NOT NULL DEFAULT 0,
      watched INTEGER NOT NULL DEFAULT 0,
      reading_status TEXT NOT NULL DEFAULT '미감상',
      target_episodes INTEGER,
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recommendation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query_summary TEXT NOT NULL,
      recommended_ids_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collection_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      fetched_count INTEGER NOT NULL,
      added_count INTEGER NOT NULL,
      updated_count INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  dbInstance = db;
  seedInitialDataIfNeeded(db);
  return db;
}

function seedInitialDataIfNeeded(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM webtoons').get() as { cnt: number };
  if (countRow.cnt === 0 && fs.existsSync(INITIAL_CATALOG_PATH)) {
    const raw = fs.readFileSync(INITIAL_CATALOG_PATH, 'utf-8');
    const items = JSON.parse(raw) as Webtoon[];
    const { added } = upsertWebtoons(items);
    db.prepare(
      `INSERT INTO collection_logs (source, fetched_count, added_count, updated_count, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run('initial_verified_catalog', items.length, added, 0, 'completed', new Date().toISOString());
  }

  const prefRow = db.prepare('SELECT prefs_json FROM user_preferences WHERE id = 1').get() as
    | { prefs_json: string }
    | undefined;
  if (!prefRow) {
    db.prepare(
      'INSERT INTO user_preferences (id, prefs_json, updated_at) VALUES (1, ?, ?)'
    ).run(JSON.stringify(DEFAULT_PREFERENCES), new Date().toISOString());
  }
}

interface WebtoonRow {
  id: string;
  title: string;
  author: string;
  genre: string;
  tags_json: string;
  weekdays_json: string;
  rating: number | null;
  episodes: number | null;
  fans: number | null;
  views: number | null;
  view_rank: number | null;
  min_age: number | null;
  status: string;
  thumbnail: string;
  synopsis: string;
  source: string;
  collected_at: string;
  updated_at: string;
}

function rowToWebtoon(row: WebtoonRow): Webtoon {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    genre: row.genre,
    tags: JSON.parse(row.tags_json) as string[],
    weekdays: JSON.parse(row.weekdays_json) as string[],
    rating: row.rating,
    episodes: row.episodes,
    fans: row.fans,
    views: row.views,
    viewRank: row.view_rank,
    minAge: row.min_age,
    status: row.status as WebtoonStatus,
    thumbnail: row.thumbnail,
    synopsis: row.synopsis,
    source: row.source as Webtoon['source'],
    collectedAt: row.collected_at,
    updatedAt: row.updated_at,
  };
}

export function getAllWebtoons(): Webtoon[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM webtoons ORDER BY COALESCE(view_rank, 9999) ASC, COALESCE(fans, 0) DESC').all() as unknown as WebtoonRow[];
  return rows.map(rowToWebtoon);
}

export function upsertWebtoons(items: Webtoon[]): { added: number; updated: number } {
  const db = getDb();
  const checkStmt = db.prepare('SELECT id FROM webtoons WHERE id = ?');
  const insertStmt = db.prepare(`
    INSERT INTO webtoons (
      id, title, author, genre, tags_json, weekdays_json, rating, episodes, fans,
      views, view_rank, min_age, status, thumbnail, synopsis, source, collected_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateStmt = db.prepare(`
    UPDATE webtoons SET
      title = ?, author = ?, genre = ?, tags_json = ?, weekdays_json = ?,
      rating = ?, episodes = ?, fans = ?, views = ?, view_rank = ?,
      min_age = ?, status = ?, thumbnail = ?, synopsis = ?, source = ?, updated_at = ?
    WHERE id = ?
  `);

  let added = 0;
  let updated = 0;
  db.exec('BEGIN');
  try {
    for (const w of items) {
      const exists = checkStmt.get(w.id);
      if (exists) {
        updateStmt.run(
          w.title,
          w.author,
          w.genre,
          JSON.stringify(w.tags ?? []),
          JSON.stringify(w.weekdays ?? []),
          w.rating,
          w.episodes,
          w.fans,
          w.views,
          w.viewRank,
          w.minAge,
          w.status,
          w.thumbnail ?? '',
          w.synopsis ?? '',
          w.source ?? 'naver_api',
          w.updatedAt || new Date().toISOString(),
          w.id
        );
        updated++;
      } else {
        insertStmt.run(
          w.id,
          w.title,
          w.author,
          w.genre,
          JSON.stringify(w.tags ?? []),
          JSON.stringify(w.weekdays ?? []),
          w.rating,
          w.episodes,
          w.fans,
          w.views,
          w.viewRank,
          w.minAge,
          w.status,
          w.thumbnail ?? '',
          w.synopsis ?? '',
          w.source ?? 'naver_api',
          w.collectedAt || new Date().toISOString(),
          w.updatedAt || new Date().toISOString()
        );
        added++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { added, updated };
}

export function pruneMissingNaverWebtoons(activeIds: string[]): number {
  const db = getDb();
  const activeSet = new Set(activeIds);
  const rows = db
    .prepare("SELECT id FROM webtoons WHERE source = 'naver_api'")
    .all() as Array<{ id: string }>;
  const deleteStmt = db.prepare('DELETE FROM webtoons WHERE id = ?');

  let removed = 0;
  db.exec('BEGIN');
  try {
    for (const row of rows) {
      if (!activeSet.has(row.id)) {
        deleteStmt.run(row.id);
        removed++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return removed;
}

export function restoreDefaultCatalog(): { total: number } {
  const db = getDb();
  if (!fs.existsSync(INITIAL_CATALOG_PATH)) {
    return { total: 0 };
  }
  const raw = fs.readFileSync(INITIAL_CATALOG_PATH, 'utf-8');
  const items = JSON.parse(raw) as Webtoon[];
  db.exec('DELETE FROM webtoons');
  upsertWebtoons(items);
  db.prepare(
    `INSERT INTO collection_logs (source, fetched_count, added_count, updated_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run('default_restore', items.length, items.length, 0, 'restored', new Date().toISOString());
  return { total: items.length };
}

export function getPreferences(): UserPreferences {
  const db = getDb();
  const row = db.prepare('SELECT prefs_json FROM user_preferences WHERE id = 1').get() as
    | { prefs_json: string }
    | undefined;
  if (!row) return { ...DEFAULT_PREFERENCES };
  return { ...DEFAULT_PREFERENCES, ...(JSON.parse(row.prefs_json) as Partial<UserPreferences>) };
}

export function savePreferences(prefs: UserPreferences): UserPreferences {
  const db = getDb();
  const merged = { ...DEFAULT_PREFERENCES, ...prefs };
  db.prepare(
    `INSERT INTO user_preferences (id, prefs_json, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET prefs_json = excluded.prefs_json, updated_at = excluded.updated_at`
  ).run(JSON.stringify(merged), new Date().toISOString());
  return merged;
}

interface InteractionRow {
  webtoon_id: string;
  bookmarked: number;
  liked: number;
  watched: number;
  reading_status: string;
  target_episodes: number | null;
  note: string;
  updated_at: string;
}

export function getAllInteractions(): Record<string, UserInteraction> {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM user_interactions').all() as unknown as InteractionRow[];
  const map: Record<string, UserInteraction> = {};
  for (const r of rows) {
    map[r.webtoon_id] = {
      webtoonId: r.webtoon_id,
      bookmarked: Boolean(r.bookmarked),
      liked: (r.liked === 1 ? 1 : r.liked === -1 ? -1 : 0),
      watched: Boolean(r.watched),
      readingStatus: (r.reading_status || '미감상') as ReadingStatus,
      targetEpisodes: r.target_episodes,
      note: r.note || '',
      updatedAt: r.updated_at,
    };
  }
  return map;
}

export function upsertInteraction(
  webtoonId: string,
  patch: Partial<Omit<UserInteraction, 'webtoonId' | 'updatedAt'>>
): UserInteraction {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM user_interactions WHERE webtoon_id = ?')
    .get(webtoonId) as unknown as InteractionRow | undefined;

  const current: UserInteraction = existing
    ? {
        webtoonId: existing.webtoon_id,
        bookmarked: Boolean(existing.bookmarked),
        liked: existing.liked === 1 ? 1 : existing.liked === -1 ? -1 : 0,
        watched: Boolean(existing.watched),
        readingStatus: (existing.reading_status || '미감상') as ReadingStatus,
        targetEpisodes: existing.target_episodes,
        note: existing.note || '',
        updatedAt: existing.updated_at,
      }
    : {
        webtoonId,
        bookmarked: false,
        liked: 0,
        watched: false,
        readingStatus: '미감상',
        targetEpisodes: null,
        note: '',
        updatedAt: new Date().toISOString(),
      };

  const next: UserInteraction = {
    ...current,
    ...patch,
    webtoonId,
    updatedAt: new Date().toISOString(),
  };

  if (next.readingStatus === '완독' || next.readingStatus === '정주행 중') {
    if (patch.watched === undefined && patch.readingStatus) {
      next.watched = true;
    }
  }

  db.prepare(`
    INSERT INTO user_interactions (
      webtoon_id, bookmarked, liked, watched, reading_status, target_episodes, note, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(webtoon_id) DO UPDATE SET
      bookmarked = excluded.bookmarked,
      liked = excluded.liked,
      watched = excluded.watched,
      reading_status = excluded.reading_status,
      target_episodes = excluded.target_episodes,
      note = excluded.note,
      updated_at = excluded.updated_at
  `).run(
    next.webtoonId,
    next.bookmarked ? 1 : 0,
    next.liked,
    next.watched ? 1 : 0,
    next.readingStatus,
    next.targetEpisodes,
    next.note,
    next.updatedAt
  );

  return next;
}

export function logRecommendationHistory(querySummary: string, topIds: string[]): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO recommendation_history (query_summary, recommended_ids_json, created_at)
     VALUES (?, ?, ?)`
  ).run(querySummary, JSON.stringify(topIds.slice(0, 8)), new Date().toISOString());
}

export function getRecentRecommendationHistory(limit = 8): Array<{
  id: number;
  querySummary: string;
  recommendedIds: string[];
  createdAt: string;
}> {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM recommendation_history ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as Array<{
    id: number;
    query_summary: string;
    recommended_ids_json: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    querySummary: r.query_summary,
    recommendedIds: JSON.parse(r.recommended_ids_json) as string[],
    createdAt: r.created_at,
  }));
}

export function addCollectionLog(
  source: string,
  fetchedCount: number,
  addedCount: number,
  updatedCount: number,
  status: string
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO collection_logs (source, fetched_count, added_count, updated_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(source, fetchedCount, addedCount, updatedCount, status, new Date().toISOString());
}

export function getCollectionLogs(limit = 10): CollectionLog[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM collection_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as Array<{
    id: number;
    source: string;
    fetched_count: number;
    added_count: number;
    updated_count: number;
    status: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    source: r.source,
    fetchedCount: r.fetched_count,
    addedCount: r.added_count,
    updatedCount: r.updated_count,
    status: r.status,
    createdAt: r.created_at,
  }));
}
