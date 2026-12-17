import type {
  AgingAlert,
  CollectionLog,
  RecommendedWebtoon,
  TasteAnalytics,
  UserInteraction,
  UserPreferences,
  Webtoon,
} from '../types/webtoon.ts';
import {
  buildTfidfIndex,
  computeAgingAlerts,
  computeTasteAnalytics,
  findSimilarWebtoons,
  recommendWebtoons,
  type TfidfIndex,
} from './recommender.ts';

declare global {
  interface Window {
    google?: {
      script?: {
        run?: {
          withSuccessHandler: <T>(cb: (res: T) => void) => {
            withFailureHandler: (errCb: (err: Error) => void) => Record<string, (...args: unknown[]) => void>;
          };
        };
      };
    };
  }
}

export function isGasEnvironment(): boolean {
  return typeof window !== 'undefined' && Boolean(window.google?.script?.run);
}

function callGas<T>(fnName: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const runner = window.google?.script?.run;
    if (!runner) {
      reject(new Error('Google Apps Script 런타임이 아닙니다.'));
      return;
    }
    runner
      .withSuccessHandler<T>((res) => resolve(res))
      .withFailureHandler((err) => reject(err))[fnName](...args);
  });
}

// Client-side cache for GAS mode so filtering/sorting/TF-IDF run in ~10ms
interface GasLocalCache {
  webtoons: Webtoon[];
  interactions: Record<string, UserInteraction>;
  preferences: UserPreferences;
  historyRows: Array<{
    id: number;
    querySummary: string;
    recommendedIds: string[];
    createdAt: string;
  }>;
  collectionLogs: CollectionLog[];
  tfidf: TfidfIndex | null;
}

const gasCache: GasLocalCache = {
  webtoons: [],
  interactions: {},
  preferences: {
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
  },
  historyRows: [],
  collectionLogs: [],
  tfidf: null,
};

export interface BootstrapPayload {
  items: RecommendedWebtoon[];
  totalCatalogCount: number;
  preferences: UserPreferences;
  interactions: Record<string, UserInteraction>;
  agingAlerts: AgingAlert[];
  analytics: TasteAnalytics;
  collectionLogs: CollectionLog[];
}

export async function apiBootstrap(): Promise<BootstrapPayload> {
  if (!isGasEnvironment()) {
    const res = await fetch('/api/bootstrap');
    if (!res.ok) throw new Error('초기 데이터를 불러오지 못했습니다.');
    return res.json();
  }

  const raw = await callGas<{
    webtoons: Webtoon[];
    preferences: UserPreferences;
    interactions: Record<string, UserInteraction>;
    historyRows: GasLocalCache['historyRows'];
    collectionLogs: CollectionLog[];
  }>('getBootstrapData');

  gasCache.webtoons = raw.webtoons ?? [];
  gasCache.preferences = { ...gasCache.preferences, ...(raw.preferences ?? {}) };
  gasCache.interactions = raw.interactions ?? {};
  gasCache.historyRows = raw.historyRows ?? [];
  gasCache.collectionLogs = raw.collectionLogs ?? [];
  gasCache.tfidf = buildTfidfIndex(gasCache.webtoons);

  const items = recommendWebtoons(
    gasCache.webtoons,
    gasCache.interactions,
    gasCache.preferences,
    '',
    gasCache.tfidf
  );
  const agingAlerts = computeAgingAlerts(gasCache.webtoons, gasCache.interactions);
  const analytics = computeTasteAnalytics(
    gasCache.webtoons,
    gasCache.interactions,
    gasCache.historyRows
  );

  return {
    items,
    totalCatalogCount: gasCache.webtoons.length,
    preferences: gasCache.preferences,
    interactions: gasCache.interactions,
    agingAlerts,
    analytics,
    collectionLogs: gasCache.collectionLogs,
  };
}

export async function apiRecommend(params: {
  preferences: UserPreferences;
  searchQuery: string;
  savePrefs?: boolean;
  recordHistory?: boolean;
}): Promise<{
  items: RecommendedWebtoon[];
  totalCatalogCount: number;
  preferences: UserPreferences;
  analytics: TasteAnalytics;
}> {
  if (!isGasEnvironment()) {
    const res = await fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error('추천 계산 실패');
    return res.json();
  }

  gasCache.preferences = params.preferences;
  if (!gasCache.tfidf) {
    gasCache.tfidf = buildTfidfIndex(gasCache.webtoons);
  }
  const items = recommendWebtoons(
    gasCache.webtoons,
    gasCache.interactions,
    params.preferences,
    params.searchQuery,
    gasCache.tfidf
  );

  if (params.savePrefs !== false) {
    callGas('savePreferences', JSON.stringify(params.preferences)).catch(() => {});
  }

  if (params.recordHistory) {
    const parts: string[] = [];
    if (params.preferences.genres.length) parts.push(`장르:${params.preferences.genres.join(',')}`);
    if (params.preferences.subTags.length) parts.push(`태그:${params.preferences.subTags.join(',')}`);
    if (params.preferences.mood) parts.push(`분위기:${params.preferences.mood}`);
    if (params.preferences.mbti) parts.push(`MBTI:${params.preferences.mbti}`);
    if (params.preferences.keywords) parts.push(`키워드:${params.preferences.keywords}`);
    if (params.searchQuery) parts.push(`검색:${params.searchQuery}`);
    const summary = parts.length > 0 ? parts.join(' · ') : '전체 맞춤 추천';
    const topIds = items.slice(0, 6).map((i) => i.id);
    gasCache.historyRows.unshift({
      id: Date.now(),
      querySummary: summary,
      recommendedIds: topIds,
      createdAt: new Date().toISOString(),
    });
    callGas('logRecommendationHistory', summary, JSON.stringify(topIds)).catch(() => {});
  }

  const analytics = computeTasteAnalytics(
    gasCache.webtoons,
    gasCache.interactions,
    gasCache.historyRows
  );

  return {
    items,
    totalCatalogCount: gasCache.webtoons.length,
    preferences: params.preferences,
    analytics,
  };
}

export async function apiGetSimilar(id: string): Promise<
  Array<{ webtoon: Webtoon; similarity: number; sharedTags: string[] }>
> {
  if (!isGasEnvironment()) {
    const res = await fetch(`/api/webtoons/${encodeURIComponent(id)}/similar`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.similar ?? [];
  }

  const target = gasCache.webtoons.find((w) => w.id === id);
  if (!target) return [];
  if (!gasCache.tfidf) gasCache.tfidf = buildTfidfIndex(gasCache.webtoons);
  return findSimilarWebtoons(target, gasCache.webtoons, gasCache.tfidf, 4);
}

export async function apiUpdateInteraction(
  webtoonId: string,
  patch: Partial<Omit<UserInteraction, 'webtoonId' | 'updatedAt'>>
): Promise<{
  interaction: UserInteraction;
  agingAlerts: AgingAlert[];
  analytics: TasteAnalytics;
}> {
  if (!isGasEnvironment()) {
    const res = await fetch(`/api/interactions/${encodeURIComponent(webtoonId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('상태 저장 실패');
    return res.json();
  }

  const prev = gasCache.interactions[webtoonId] ?? {
    webtoonId,
    bookmarked: false,
    liked: 0 as const,
    watched: false,
    readingStatus: '미감상' as const,
    targetEpisodes: null,
    note: '',
    updatedAt: new Date().toISOString(),
  };

  const next: UserInteraction = {
    ...prev,
    ...patch,
    webtoonId,
    updatedAt: new Date().toISOString(),
  };
  if (
    (next.readingStatus === '완독' || next.readingStatus === '정주행 중') &&
    patch.watched === undefined &&
    patch.readingStatus
  ) {
    next.watched = true;
  }

  gasCache.interactions[webtoonId] = next;
  await callGas('updateInteraction', webtoonId, JSON.stringify(next));

  const agingAlerts = computeAgingAlerts(gasCache.webtoons, gasCache.interactions);
  const analytics = computeTasteAnalytics(
    gasCache.webtoons,
    gasCache.interactions,
    gasCache.historyRows
  );

  return { interaction: next, agingAlerts, analytics };
}

export async function apiCollectLive(): Promise<{
  fetchedCount: number;
  addedCount: number;
  updatedCount: number;
}> {
  if (!isGasEnvironment()) {
    const res = await fetch('/api/collect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ perWeekdayLimit: 26, finishedLimit: 55 }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '데이터 수집 실패');
    return data;
  }

  return callGas('syncNaverWebtoons');
}

export async function apiImportJson(parsed: unknown): Promise<{
  importedCount: number;
  addedCount: number;
  updatedCount: number;
}> {
  if (!isGasEnvironment()) {
    const res = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'JSON 가져오기 실패');
    return data;
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
      ? (parsed as { items: unknown[] }).items
      : null;
  if (!list) throw new Error('유효한 JSON 웹툰 배열 형식이 아닙니다.');

  return callGas('importWebtoonsJson', JSON.stringify(list));
}

export async function apiRestoreDefault(): Promise<{ total: number }> {
  if (!isGasEnvironment()) {
    const res = await fetch('/api/restore', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '복원 실패');
    return data;
  }

  const res = await callGas<{ fetchedCount: number }>('syncNaverWebtoons');
  return { total: res.fetchedCount };
}

export async function apiSetupGasDailyTrigger(): Promise<{ message: string }> {
  if (!isGasEnvironment()) {
    throw new Error('Google Apps Script 환경에서만 실행할 수 있습니다.');
  }
  return callGas('setupDailyTrigger');
}

export function getExportWebtoonsJson(): string {
  return JSON.stringify(gasCache.webtoons, null, 2);
}
