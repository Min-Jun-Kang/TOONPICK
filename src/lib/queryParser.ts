import type { UserPreferences } from '../types/webtoon.ts';

const GENRE_KEYWORDS: Array<{ genre: string; patterns: string[] }> = [
  { genre: '로맨스 판타지', patterns: ['로맨스 판타지', '로맨스판타지', '로판'] },
  { genre: '무협/사극', patterns: ['무협', '사극', '천마', '강호', '정통 무협'] },
  { genre: '판타지', patterns: ['판타지', '이세계', '헌터', '던전'] },
  { genre: '로맨스', patterns: ['로맨스', '연애', '순정', '설렘'] },
  { genre: '액션', patterns: ['액션', '전투', '격투', '느와르'] },
  { genre: '스릴러', patterns: ['스릴러', '공포', '호러', '서스펜스', '심리'] },
  { genre: '미스터리', patterns: ['미스터리', '추리', '수사'] },
  { genre: '드라마', patterns: ['드라마', '여운', '휴먼', '감동'] },
  { genre: '일상', patterns: ['일상', '생활', '힐링'] },
  { genre: '개그', patterns: ['개그', '코미디', '병맛', '웃긴', '웃으면서'] },
  { genre: '감성', patterns: ['감성', '잔잔한', '서정'] },
  { genre: '스포츠', patterns: ['스포츠', '야구', '농구', '축구', '격투기'] },
];

const SUB_TAG_PATTERNS = [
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
  '미스터리',
  '힐링',
  '복수',
  '생존',
  '사이다',
];

export function parseNaturalQueryToPreferences(
  rawQuery: string,
  basePrefs: UserPreferences
): { nextPrefs: UserPreferences; summaryLabel: string } {
  const text = rawQuery.trim();
  const next: UserPreferences = {
    ...basePrefs,
    genres: [],
    subTags: [],
    keywords: '',
    mood: '',
    statusFilter: '전체',
    weekday: '전체',
    minEpisodes: null,
    maxEpisodes: null,
    onlyNew: false,
    onlyHiddenGem: false,
    bingeCompleted: false,
    sortBy: 'recommended',
  };

  if (!text) {
    return { nextPrefs: next, summaryLabel: '전체 맞춤 추천' };
  }

  // Handle negative mention like "로맨스 비중은 낮고" so we don't accidentally pick 로맨스
  const ignoreRomance = /로맨스\s*(비중|없이|적고|낮고|제외|말고)/.test(text);

  for (const entry of GENRE_KEYWORDS) {
    if (entry.genre === '로맨스' && ignoreRomance) continue;
    if (entry.genre === '로맨스 판타지' && ignoreRomance) continue;
    if (entry.patterns.some((p) => text.includes(p))) {
      if (!next.genres.includes(entry.genre)) {
        next.genres.push(entry.genre);
      }
    }
  }

  for (const tag of SUB_TAG_PATTERNS) {
    const compact = tag.replace(/\s+/g, '');
    if (text.includes(tag) || text.includes(compact)) {
      if (!next.subTags.includes(tag)) {
        next.subTags.push(tag);
      }
    }
  }

  // Mood detection
  if (/사이다|답답하지|빠른\s*전개|통쾌/.test(text)) {
    next.mood = '통쾌한·사이다';
  } else if (/힐링|가볍게|웃으면서|잔잔/.test(text)) {
    next.mood = '가벼운·힐링';
  } else if (/심리|긴장|여운|스릴|몰입/.test(text)) {
    next.mood = '몰입·긴장감';
  } else if (/설렘|달달|연애/.test(text) && !ignoreRomance) {
    next.mood = '설렘·로맨스';
  } else if (/성장|열혈|노력/.test(text)) {
    next.mood = '성장·열혈';
  }

  // Episode threshold detection
  const minEpMatch = text.match(/(\d+)\s*화\s*이상/);
  if (minEpMatch) {
    next.minEpisodes = Number(minEpMatch[1]);
  }
  const maxEpMatch = text.match(/(\d+)\s*화\s*이하/);
  if (maxEpMatch) {
    next.maxEpisodes = Number(maxEpMatch[1]);
  }

  if (/완결/.test(text)) {
    next.statusFilter = '완결';
    next.weekday = '완결';
  }
  if (/신작|뉴|NEW/i.test(text)) {
    next.onlyNew = true;
  }
  if (/숨은|마이너|덜\s*알려진|발굴/.test(text)) {
    next.onlyHiddenGem = true;
  }
  if (/고평점|별점\s*높/.test(text)) {
    next.sortBy = 'rating';
  }

  // If no structured genre/subTag matched, pass raw text as keyword search
  if (next.genres.length === 0 && next.subTags.length === 0 && !next.mood) {
    next.keywords = text.slice(0, 40);
  }

  return { nextPrefs: next, summaryLabel: text };
}
