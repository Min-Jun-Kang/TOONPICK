import type { Webtoon, WebtoonStatus } from '../src/types/webtoon.ts';

const NAVER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Referer: 'https://comic.naver.com/',
};

const WEEKDAY_MAP: Record<string, string> = {
  MONDAY: '월',
  TUESDAY: '화',
  WEDNESDAY: '수',
  THURSDAY: '목',
  FRIDAY: '금',
  SATURDAY: '토',
  SUNDAY: '일',
  mon: '월',
  tue: '화',
  wed: '수',
  thu: '목',
  fri: '금',
  sat: '토',
  sun: '일',
};

const GENRE_MAP: Record<string, string> = {
  FANTASY: '판타지',
  ROMANCE: '로맨스',
  ACTION: '액션',
  DRAMA: '드라마',
  PURE: '로맨스',
  THRILL: '스릴러',
  DAILY: '일상',
  COMIC: '개그',
  HISTORICAL: '무협/사극',
  SPORTS: '스포츠',
  SENSIBILITY: '감성',
  HORROR: '공포',
  MYSTERY: '미스터리',
  MARTIAL_ARTS: '무협/사극',
};

const KNOWN_SUB_TAGS = [
  '회귀',
  '환생',
  '빙의',
  '먼치킨',
  '성장형',
  '아카데미',
  '헌터',
  '게임 판타지',
  '이세계',
  '정통 무협',
  '현대 판타지',
  '로맨스 판타지',
  '미스터리',
  '힐링',
  '일상',
  '복수',
  '생존',
  '사이다',
  '스릴러',
  '느와르',
  '동물',
  '요리',
  '소설원작',
];

function normalizeSubTags(rawTags: string[], synopsis: string, primaryGenre: string): string[] {
  const result = new Set<string>();
  for (const tag of rawTags) {
    const clean = tag.trim();
    if (!clean) continue;
    if (clean === '무협/사극') result.add('정통 무협');
    if (clean === '게임판타지') result.add('게임 판타지');
    if (clean === '현대판타지' || clean === '현판') result.add('현대 판타지');
    if (clean === '로맨스판타지' || clean === '로판') result.add('로맨스 판타지');
    result.add(clean);
  }
  const combined = `${rawTags.join(' ')} ${synopsis} ${primaryGenre}`;
  for (const sub of KNOWN_SUB_TAGS) {
    const compact = sub.replace(/\s+/g, '');
    if (combined.includes(sub) || combined.includes(compact)) {
      result.add(sub);
    }
  }
  return Array.from(result).slice(0, 12);
}

function parseAgeRating(ageObj: { type?: string } | undefined, isAdult: boolean): number | null {
  if (isAdult || ageObj?.type === 'RATE_18' || ageObj?.type === 'RATE_19') return 19;
  if (ageObj?.type === 'RATE_15') return 15;
  if (ageObj?.type === 'RATE_12') return 12;
  if (ageObj?.type === 'ALL') return 0;
  return null;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { headers: NAVER_HEADERS, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface RawTitleSummary {
  titleId: number;
  titleName: string;
  author: string;
  thumbnailUrl: string;
  starScore?: number;
  viewCount?: number;
  adult?: boolean;
  finish?: boolean;
  rest?: boolean;
  new?: boolean;
  viewRank?: number;
  weekdayHint?: string;
}

interface RawTitleInfo {
  titleId: number;
  titleName: string;
  thumbnailUrl?: string;
  synopsis?: string;
  favoriteCount?: number;
  finished?: boolean;
  rest?: boolean;
  dailyPass?: boolean;
  publishDayOfWeekList?: string[];
  age?: { type?: string };
  curationTagList?: Array<{ tagName?: string; curationType?: string }>;
  gfpAdCustomParam?: {
    genreTypes?: string[];
    rankGenreTypes?: string[];
    tags?: string[];
    weekdays?: string[];
    adultYn?: string;
    dailyFreeYn?: string;
    dailyPlusYn?: string;
  };
}

interface RawArticleList {
  totalCount?: number;
  dailyPass?: boolean;
  chargeBestChallenge?: boolean;
  articleList?: Array<{
    charge?: boolean;
  }>;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current]);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function collectNaverWebtoons(options?: {
  perWeekdayLimit?: number;
  finishedLimit?: number;
  includeTailGems?: boolean;
}): Promise<Webtoon[]> {
  const perWeekdayLimit = options?.perWeekdayLimit ?? 24;
  const finishedLimit = options?.finishedLimit ?? 50;
  const includeTailGems = options?.includeTailGems ?? true;
  const nowIso = new Date().toISOString();

  const candidateMap = new Map<number, RawTitleSummary>();
  const weeks = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  // 1. Collect ongoing webtoons across weekdays (top hits + new/niche hidden gems)
  await mapWithConcurrency(weeks, 4, async (w) => {
    const data = await fetchJson<{ titleList?: RawTitleSummary[] }>(
      `https://comic.naver.com/api/webtoon/titlelist/weekday?week=${w}&order=VIEW_COUNT`
    );
    const list = data?.titleList ?? [];
    if (!list.length) return;

    // Pick top popular works, mid-tier works, and lower-rank/new hidden gems
    const pickedIndices = new Set<number>();
    const topCount = Math.min(Math.ceil(perWeekdayLimit * 0.5), list.length);
    for (let i = 0; i < topCount; i++) pickedIndices.add(i);

    if (includeTailGems && list.length > topCount) {
      // Mid-tier
      const midStart = Math.floor(list.length * 0.4);
      const midCount = Math.floor(perWeekdayLimit * 0.25);
      for (let i = midStart; i < Math.min(midStart + midCount, list.length); i++) {
        pickedIndices.add(i);
      }
      // Tail / NEW works (potential hidden gems)
      const tailCount = perWeekdayLimit - pickedIndices.size;
      for (let i = Math.max(0, list.length - tailCount); i < list.length; i++) {
        pickedIndices.add(i);
      }
      // Explicitly include `new: true` works
      for (let i = 0; i < list.length; i++) {
        if (list[i].new) pickedIndices.add(i);
      }
    }

    for (const i of pickedIndices) {
      const item = list[i];
      if (!candidateMap.has(item.titleId)) {
        candidateMap.set(item.titleId, {
          ...item,
          viewRank: i + 1,
          weekdayHint: WEEKDAY_MAP[w],
        });
      }
    }
  });

  // 2. Collect completed works (popular + underrated completed works)
  for (const page of [1, 2]) {
    const finData = await fetchJson<{ titleList?: RawTitleSummary[] }>(
      `https://comic.naver.com/api/webtoon/titlelist/finished?page=${page}&pageSize=45&order=VIEW_COUNT`
    );
    const list = finData?.titleList ?? [];
    const cap = page === 1 ? Math.min(30, finishedLimit) : Math.max(0, finishedLimit - 30);
    for (let i = 0; i < Math.min(cap, list.length); i++) {
      const item = list[i];
      if (!candidateMap.has(item.titleId)) {
        candidateMap.set(item.titleId, {
          ...item,
          finish: true,
          viewRank: (page - 1) * 45 + i + 1,
          weekdayHint: '완결',
        });
      }
    }
  }

  // 2.5 Collect genre-balanced titles so every genre (Sports, Sensibility, Daily, Comedy, Mystery, etc.) has strong coverage
  const genreCodes = ['SPORTS', 'SENSIBILITY', 'COMIC', 'DAILY', 'THRILL', 'HISTORICAL', 'ACTION', 'FANTASY', 'DRAMA', 'PURE'];
  await mapWithConcurrency(genreCodes, 4, async (gCode) => {
    for (const page of [1, 2]) {
      const gData = await fetchJson<{ titleList?: RawTitleSummary[] }>(
        `https://comic.naver.com/api/webtoon/titlelist/genre?genre=${gCode}&page=${page}&pageSize=25&order=VIEW_COUNT`
      );
      const list = gData?.titleList ?? [];
      const limit = gCode === 'SPORTS' || gCode === 'SENSIBILITY' || gCode === 'COMIC' || gCode === 'DAILY' ? 25 : 10;
      for (let i = 0; i < Math.min(limit, list.length); i++) {
        const item = list[i];
        if (!candidateMap.has(item.titleId)) {
          candidateMap.set(item.titleId, {
            ...item,
            viewRank: (page - 1) * 25 + i + 1,
          });
        }
      }
    }
  });

  // 3. Also search for the 18 V1 original titles to enrich them if currently indexed
  const v1Keywords = [
    '전직 목사가 이세계에서 살아가는 법',
    '현혹',
    '소환진이 좀 이상해 보이는 건 기분 탓이겠지',
    '그 후의 남자',
    '사이버펑크 협객전',
    '오늘 반찬은 고등어야',
    '최애와 강아디',
    '사랑하는 나의 동생에게',
    '괴담 칵테일',
    '사회초년캣',
    '먹는 인생',
    '더 복서',
    '독립일기',
    '전지적 독자 시점',
    '마음의소리',
    '화산귀환',
    '집이 없어',
    '유미의 세포들',
  ];

  await mapWithConcurrency(v1Keywords, 6, async (kw) => {
    const res = await fetchJson<{ searchWebtoonResult?: { titleList?: RawTitleSummary[] } }>(
      `https://comic.naver.com/api/search/all?keyword=${encodeURIComponent(kw)}`
    );
    const match = res?.searchWebtoonResult?.titleList?.[0];
    if (match && !candidateMap.has(match.titleId)) {
      candidateMap.set(match.titleId, match);
    }
  });

  const candidates = Array.from(candidateMap.values());

  // 4. Fetch detailed info + episode count for each candidate
  const detailed = await mapWithConcurrency(candidates, 12, async (item): Promise<Webtoon | null> => {
    const [info, articles] = await Promise.all([
      fetchJson<RawTitleInfo>(`https://comic.naver.com/api/article/list/info?titleId=${item.titleId}`),
      fetchJson<RawArticleList>(`https://comic.naver.com/api/article/list?titleId=${item.titleId}&page=1`),
    ]);

    if (!info) return null;

    const isDailyPass = Boolean(
      info.dailyPass ||
        articles?.dailyPass ||
        info.gfpAdCustomParam?.dailyFreeYn === 'Y' ||
        info.gfpAdCustomParam?.dailyPlusYn === 'Y'
    );
    const isFinished = Boolean(info.finished || (item.finish && !info.rest));
    const hasPaidCompletedEpisodes =
      isFinished && Boolean((articles?.articleList ?? []).some((a) => a.charge === true));

    if (isDailyPass || hasPaidCompletedEpisodes || articles?.chargeBestChallenge) {
      return null;
    }

    const genreCode =
      info.gfpAdCustomParam?.genreTypes?.[0] ||
      info.gfpAdCustomParam?.rankGenreTypes?.[0] ||
      '';
    const rawTags = [
      ...(info.gfpAdCustomParam?.tags ?? []),
      ...(info.curationTagList?.map((t) => t.tagName || '') ?? []),
    ];

    let primaryGenre = GENRE_MAP[genreCode] || '';
    if (!primaryGenre) {
      const firstGenreTag = info.curationTagList?.find((t) => t.curationType?.startsWith('GENRE_'));
      if (firstGenreTag?.tagName) primaryGenre = firstGenreTag.tagName;
    }
    if (!primaryGenre) primaryGenre = '드라마';

    if (rawTags.some((t) => t.includes('로판') || t.includes('로맨스판타지'))) {
      primaryGenre = '로맨스 판타지';
    }

    const weekdays =
      info.finished || item.finish
        ? ['완결']
        : (info.publishDayOfWeekList ?? [])
            .map((d) => WEEKDAY_MAP[d])
            .filter(Boolean);
    if (weekdays.length === 0 && item.weekdayHint) {
      weekdays.push(item.weekdayHint);
    }

    const status: WebtoonStatus =
      info.finished || item.finish ? '완결' : info.rest || item.rest ? '휴재' : '연재중';

    const episodes = typeof articles?.totalCount === 'number' && articles.totalCount > 0 ? articles.totalCount : null;
    const rating =
      typeof item.starScore === 'number' && item.starScore > 0
        ? Math.round(item.starScore * 100) / 100
        : null;
    const fans =
      typeof info.favoriteCount === 'number' && info.favoriteCount > 0 ? info.favoriteCount : null;
    const views =
      typeof item.viewCount === 'number' && item.viewCount > 0 ? item.viewCount : null;
    const minAge = parseAgeRating(info.age, Boolean(item.adult || info.gfpAdCustomParam?.adultYn === 'Y'));
    const synopsis = (info.synopsis || '').replace(/\s+/g, ' ').trim();
    const tags = normalizeSubTags(rawTags, synopsis, primaryGenre);

    return {
      id: String(item.titleId),
      title: info.titleName || item.titleName,
      author: item.author || '작가 미상',
      genre: primaryGenre,
      tags,
      weekdays,
      rating,
      episodes,
      fans,
      views,
      viewRank: item.viewRank ?? null,
      minAge,
      status,
      thumbnail: info.thumbnailUrl || item.thumbnailUrl || '',
      synopsis,
      source: 'naver_api',
      collectedAt: nowIso,
      updatedAt: nowIso,
    };
  });

  return detailed.filter((w): w is Webtoon => w !== null);
}
