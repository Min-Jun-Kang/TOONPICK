import type {
  AgingAlert,
  ReadingStatus,
  RecommendedWebtoon,
  TasteAnalytics,
  UserInteraction,
  UserPreferences,
  Webtoon,
} from '../types/webtoon.ts';

const STOP_WORDS = new Set([
  '그리고', '하지만', '그러나', '그런데', '그녀', '그는', '그가', '자신', '자신의',
  '위해', '통해', '대한', '모든', '있는', '없는', '되는', '하는', '하고', '하게',
  '이다', '있다', '없다', '된다', '한다', '에서', '으로', '에게', '부터', '까지',
  '이야기', '시작', '세상', '세계', '사람', '사람들', '웹툰', '작품', '과연',
  '어느', '날', '한', '두', '수', '것', '때', '중', '속', '더', '다시',
]);

const MOOD_TAG_MAP: Record<string, string[]> = {
  '통쾌한·사이다': ['사이다', '먼치킨', '복수', '환골탈태', '액션', '고인물', '헌터'],
  '가벼운·힐링': ['힐링', '일상', '개그', '동물', '요리', '감성', '무해한', '커플'],
  '몰입·긴장감': ['스릴러', '미스터리', '생존', '느와르', '복수', '공포', '범죄'],
  '설렘·로맨스': ['로맨스', '로맨스 판타지', '로판', '순정', '캠퍼스', '오피스', '선결혼후연애'],
  '성장·열혈': ['성장형', '아카데미', '스포츠', '노력', '소년', '판타지', '정통 무협'],
  '색다른·세계관': ['이세계', '회귀', '환생', '빙의', '게임 판타지', 'SF', '판무'],
};

const MBTI_AUX_GENRES: Record<string, string[]> = {
  INTJ: ['스릴러', '미스터리', '판타지', '무협/사극'],
  INTP: ['미스터리', '판타지', '스릴러', '게임 판타지'],
  ENTJ: ['액션', '무협/사극', '먼치킨', '복수'],
  ENTP: ['개그', '판타지', '미스터리', '이세계'],
  INFJ: ['감성', '드라마', '미스터리', '로맨스 판타지'],
  INFP: ['감성', '힐링', '로맨스', '로맨스 판타지'],
  ENFJ: ['드라마', '성장형', '로맨스', '스포츠'],
  ENFP: ['개그', '일상', '이세계', '로맨스'],
  ISTJ: ['드라마', '정통 무협', '미스터리', '일상'],
  ISFJ: ['일상', '힐링', '로맨스', '감성'],
  ESTJ: ['액션', '스포츠', '사이다', '현대 판타지'],
  ESFJ: ['로맨스', '일상', '드라마', '힐링'],
  ISTP: ['액션', '스릴러', '생존', '느와르'],
  ISFP: ['감성', '일상', '힐링', '로맨스'],
  ESTP: ['액션', '사이다', '먼치킨', '스포츠'],
  ESFP: ['개그', '일상', '로맨스', '아카데미'],
};

function tokenizeWebtoon(w: Webtoon): string[] {
  const tokens: string[] = [];
  if (w.genre) {
    tokens.push(w.genre, w.genre, w.genre);
  }
  for (const t of w.tags) {
    const clean = t.trim().toLowerCase();
    if (clean.length >= 2) {
      tokens.push(clean, clean);
    }
  }
  const text = `${w.title} ${w.synopsis} ${w.author}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ');
  for (const word of text.split(/\s+/)) {
    if (word.length >= 2 && !STOP_WORDS.has(word)) {
      tokens.push(word);
    }
  }
  return tokens;
}

export interface TfidfIndex {
  vectors: Map<string, Map<string, number>>;
  norms: Map<string, number>;
  idf: Map<string, number>;
}

export function buildTfidfIndex(webtoons: Webtoon[]): TfidfIndex {
  const docCount = Math.max(1, webtoons.length);
  const df = new Map<string, number>();
  const docTfs = new Map<string, Map<string, number>>();

  for (const w of webtoons) {
    const tokens = tokenizeWebtoon(w);
    const tf = new Map<string, number>();
    const seen = new Set<string>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
      if (!seen.has(t)) {
        seen.add(t);
        df.set(t, (df.get(t) ?? 0) + 1);
      }
    }
    docTfs.set(w.id, tf);
  }

  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log((docCount + 1) / (count + 1)) + 1);
  }

  const vectors = new Map<string, Map<string, number>>();
  const norms = new Map<string, number>();

  for (const [id, tf] of docTfs.entries()) {
    const vec = new Map<string, number>();
    let sumSq = 0;
    for (const [term, freq] of tf.entries()) {
      const weight = (1 + Math.log(freq)) * (idf.get(term) ?? 1);
      vec.set(term, weight);
      sumSq += weight * weight;
    }
    vectors.set(id, vec);
    norms.set(id, Math.sqrt(sumSq));
  }

  return { vectors, norms, idf };
}

export function cosineSimilarity(
  vecA: Map<string, number>,
  normA: number,
  vecB: Map<string, number>,
  normB: number
): number {
  if (normA === 0 || normB === 0) return 0;
  let dot = 0;
  const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [term, val] of smaller.entries()) {
    const other = larger.get(term);
    if (other !== undefined) dot += val * other;
  }
  const sim = dot / (normA * normB);
  return Math.max(0, Math.min(1, sim));
}

function defaultInteraction(webtoonId: string): UserInteraction {
  return {
    webtoonId,
    bookmarked: false,
    liked: 0,
    watched: false,
    readingStatus: '미감상',
    targetEpisodes: null,
    note: '',
    updatedAt: '',
  };
}

export function isWebtoonNew(episodes: number | null): boolean {
  return episodes !== null && episodes >= 1 && episodes <= 15;
}

export function isWebtoonHiddenGem(w: Webtoon): boolean {
  if (w.fans !== null) {
    return w.fans < 50000;
  }
  return w.viewRank !== null && w.viewRank > 25;
}

export function recommendWebtoons(
  webtoons: Webtoon[],
  interactions: Record<string, UserInteraction>,
  prefs: UserPreferences,
  searchQuery: string,
  index?: TfidfIndex
): RecommendedWebtoon[] {
  const tfidf = index ?? buildTfidfIndex(webtoons);

  const userVec = new Map<string, number>();
  const positiveAnchors: Webtoon[] = [];
  for (const w of webtoons) {
    const inter = interactions[w.id];
    if (!inter) continue;
    let weight = 0;
    if (inter.liked === 1) weight += 1.5;
    if (inter.bookmarked) weight += 1.2;
    if (inter.readingStatus === '완독' || inter.readingStatus === '정주행 중') weight += 0.6;
    if (inter.liked === -1) weight -= 0.85;
    if (weight === 0) continue;

    if (weight > 0) positiveAnchors.push(w);
    const vec = tfidf.vectors.get(w.id);
    if (!vec) continue;
    for (const [term, val] of vec.entries()) {
      userVec.set(term, (userVec.get(term) ?? 0) + val * weight);
    }
  }
  let userNormSq = 0;
  for (const [term, val] of userVec.entries()) {
    if (val <= 0) {
      userVec.delete(term);
    } else {
      userNormSq += val * val;
    }
  }
  const userNorm = Math.sqrt(userNormSq);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const keywordTokens = prefs.keywords
    .split(/[,#\s]+/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const mbtiClean = prefs.mbti.trim().toUpperCase();
  const mbtiHints = MBTI_AUX_GENRES[mbtiClean] ?? [];
  const moodHints = prefs.mood ? (MOOD_TAG_MAP[prefs.mood] ?? []) : [];

  const results: RecommendedWebtoon[] = [];

  for (const w of webtoons) {
    const inter = interactions[w.id] ?? defaultInteraction(w.id);
    const isNew = isWebtoonNew(w.episodes);
    const isHiddenGem = isWebtoonHiddenGem(w);

    if (prefs.age !== null && w.minAge !== null && prefs.age < w.minAge) continue;
    if (prefs.excludeWatched && (inter.watched || inter.readingStatus === '완독')) continue;
    if (prefs.onlyNew && !isNew) continue;
    if (prefs.onlyHiddenGem && !isHiddenGem) continue;
    if (prefs.onlyBookmarked && !inter.bookmarked) continue;
    if (prefs.bingeCompleted && !(w.status === '완결' && (w.episodes === null || w.episodes >= 40))) continue;
    if (prefs.statusFilter !== '전체' && w.status !== prefs.statusFilter) continue;
    if (prefs.weekday !== '전체') {
      if (prefs.weekday === '완결') {
        if (w.status !== '완결') continue;
      } else if (!w.weekdays.includes(prefs.weekday)) {
        continue;
      }
    }
    if (prefs.minEpisodes !== null && (w.episodes === null || w.episodes < prefs.minEpisodes)) continue;
    if (prefs.maxEpisodes !== null && (w.episodes === null || w.episodes > prefs.maxEpisodes)) continue;

    if (prefs.genres.length > 0) {
      const genreMatches =
        prefs.genres.includes(w.genre) || w.tags.some((t) => prefs.genres.includes(t));
      if (!genreMatches) continue;
    }

    if (prefs.subTags.length > 0) {
      const subMatches = prefs.subTags.some(
        (st) => w.tags.includes(st) || w.genre === st || w.synopsis.includes(st)
      );
      if (!subMatches) continue;
    }

    if (keywordTokens.length > 0) {
      const hayKw = `${w.title} ${w.author} ${w.genre} ${w.tags.join(' ')} ${w.synopsis}`.toLowerCase();
      const kwMatches = keywordTokens.some((kw) => hayKw.includes(kw));
      if (!kwMatches) continue;
    }

    if (normalizedSearch) {
      const hay = `${w.title} ${w.author} ${w.genre} ${w.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) continue;
    }

    let ruleScore = 0;
    const reasons: string[] = [];

    if (prefs.genres.length > 0) {
      if (prefs.genres.includes(w.genre)) {
        ruleScore += 5;
        reasons.push(`대표 장르 '${w.genre}' 일치`);
      } else if (w.tags.some((t) => prefs.genres.includes(t))) {
        ruleScore += 3;
        reasons.push(`연관 장르 태그 일치`);
      }
    }

    if (prefs.subTags.length > 0) {
      const matchedSub = prefs.subTags.filter(
        (st) => w.tags.includes(st) || w.genre === st || w.synopsis.includes(st)
      );
      if (matchedSub.length > 0) {
        ruleScore += Math.min(9, matchedSub.length * 3);
        reasons.push(`세부 취향 '${matchedSub.slice(0, 2).join('·')}' 일치`);
      }
    }

    if (keywordTokens.length > 0) {
      const hay = `${w.title} ${w.author} ${w.genre} ${w.tags.join(' ')} ${w.synopsis}`.toLowerCase();
      const matchedKw = keywordTokens.filter((kw) => hay.includes(kw));
      if (matchedKw.length > 0) {
        ruleScore += Math.min(8, matchedKw.length * 4);
        reasons.push(`키워드 '${matchedKw[0]}' 포함`);
      }
    }

    if (moodHints.length > 0) {
      const matchedMood = moodHints.filter((m) => w.tags.includes(m) || w.genre === m);
      if (matchedMood.length > 0) {
        ruleScore += 2.2;
        reasons.push(`선호 분위기 '${prefs.mood}' 부합`);
      }
    }

    if (mbtiHints.length > 0) {
      if (mbtiHints.includes(w.genre) || w.tags.some((t) => mbtiHints.includes(t))) {
        ruleScore += 1.1;
        if (reasons.length < 2) {
          reasons.push(`${mbtiClean} 보조 취향 경향 반영`);
        }
      }
    }

    if (w.rating !== null) {
      ruleScore += w.rating / 10;
    }

    if (isHiddenGem) {
      ruleScore += 0.35;
      if (w.fans !== null && w.rating !== null && w.rating >= 9.7) {
        reasons.push('고평점 숨은 작품');
      } else if (reasons.length === 0) {
        reasons.push('인지도가 낮은 발굴 작품');
      }
    }

    const itemVec = tfidf.vectors.get(w.id);
    const itemNorm = tfidf.norms.get(w.id) ?? 0;
    const sim =
      userNorm > 0 && itemVec ? cosineSimilarity(userVec, userNorm, itemVec, itemNorm) : 0;

    let similarityBoost = sim * 6.5;
    if (sim >= 0.18 && positiveAnchors.length > 0 && inter.liked !== 1) {
      let bestAnchor: Webtoon | null = null;
      let bestAnchorSim = 0;
      for (const anchor of positiveAnchors) {
        if (anchor.id === w.id) continue;
        const aVec = tfidf.vectors.get(anchor.id);
        const aNorm = tfidf.norms.get(anchor.id) ?? 0;
        if (aVec && itemVec) {
          const s = cosineSimilarity(aVec, aNorm, itemVec, itemNorm);
          if (s > bestAnchorSim) {
            bestAnchorSim = s;
            bestAnchor = anchor;
          }
        }
      }
      if (bestAnchor && bestAnchorSim >= 0.16) {
        reasons.unshift(
          `'${bestAnchor.title}'과 취향 유사도 ${Math.round(bestAnchorSim * 100)}%`
        );
      }
    }

    if (inter.liked === -1) {
      similarityBoost -= 12;
      reasons.unshift('관심없음 표시됨');
    }

    if (isNew && reasons.length < 3) {
      reasons.push('15화 이하 NEW 신작');
    }

    const matchScore = Math.round((ruleScore + similarityBoost) * 100) / 100;

    results.push({
      ...w,
      matchScore,
      similarityScore: Math.round(sim * 1000) / 1000,
      ruleScore: Math.round(ruleScore * 100) / 100,
      reasons: reasons.slice(0, 3),
      isNew,
      isHiddenGem,
      interaction: inter,
    });
  }

  results.sort((a, b) => {
    switch (prefs.sortBy) {
      case 'rating':
        return (b.rating ?? -1) - (a.rating ?? -1) || (b.fans ?? 0) - (a.fans ?? 0);
      case 'viewRank':
        return (a.viewRank ?? 99999) - (b.viewRank ?? 99999);
      case 'fans':
        return (b.fans ?? -1) - (a.fans ?? -1);
      case 'episodesDesc':
        return (b.episodes ?? -1) - (a.episodes ?? -1);
      case 'episodesAsc':
        return (a.episodes ?? 99999) - (b.episodes ?? 99999);
      case 'recommended':
      default:
        return b.matchScore - a.matchScore || (b.rating ?? 0) - (a.rating ?? 0);
    }
  });

  return results;
}

export function findSimilarWebtoons(
  target: Webtoon,
  allWebtoons: Webtoon[],
  index: TfidfIndex,
  limit = 4
): Array<{ webtoon: Webtoon; similarity: number; sharedTags: string[] }> {
  const targetVec = index.vectors.get(target.id);
  const targetNorm = index.norms.get(target.id) ?? 0;
  if (!targetVec || targetNorm === 0) return [];

  const targetTagSet = new Set(target.tags);
  const scored: Array<{ webtoon: Webtoon; similarity: number; sharedTags: string[] }> = [];

  for (const w of allWebtoons) {
    if (w.id === target.id) continue;
    const wVec = index.vectors.get(w.id);
    const wNorm = index.norms.get(w.id) ?? 0;
    if (!wVec) continue;
    const sim = cosineSimilarity(targetVec, targetNorm, wVec, wNorm);
    const sharedTags = w.tags.filter((t) => targetTagSet.has(t)).slice(0, 3);
    scored.push({ webtoon: w, similarity: Math.round(sim * 100), sharedTags });
  }

  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, limit);
}

export function computeAgingAlerts(
  webtoons: Webtoon[],
  interactions: Record<string, UserInteraction>
): AgingAlert[] {
  const alerts: AgingAlert[] = [];
  for (const w of webtoons) {
    const inter = interactions[w.id];
    if (!inter) continue;
    const isAging = inter.readingStatus === '묵혀두는 중' || inter.targetEpisodes !== null;
    if (!isAging) continue;

    const target = inter.targetEpisodes ?? 50;
    const current = w.episodes ?? 0;
    const reachedTarget = w.episodes !== null && w.episodes >= target;
    const completedAlert = w.status === '완결';
    const progressPercent = Math.min(100, Math.round((current / Math.max(1, target)) * 100));

    alerts.push({
      webtoon: w,
      interaction: inter,
      reachedTarget,
      completedAlert,
      progressPercent,
    });
  }

  alerts.sort((a, b) => {
    const aReady = a.reachedTarget || a.completedAlert ? 1 : 0;
    const bReady = b.reachedTarget || b.completedAlert ? 1 : 0;
    return bReady - aReady || b.progressPercent - a.progressPercent;
  });

  return alerts;
}

export function computeTasteAnalytics(
  webtoons: Webtoon[],
  interactions: Record<string, UserInteraction>,
  historyRows: Array<{
    id: number;
    querySummary: string;
    recommendedIds: string[];
    createdAt: string;
  }>
): TasteAnalytics {
  const webtoonMap = new Map(webtoons.map((w) => [w.id, w]));
  let likedCount = 0;
  let dislikedCount = 0;
  let bookmarkedCount = 0;
  let watchedCount = 0;
  let agingCount = 0;

  const statusMap = new Map<ReadingStatus, number>([
    ['미감상', 0],
    ['묵혀두는 중', 0],
    ['정주행 중', 0],
    ['완독', 0],
  ]);

  const genreStats = new Map<string, { count: number; score: number }>();
  const tagCounts = new Map<string, number>();
  const preferredRatings: number[] = [];
  const preferredEpisodes: number[] = [];

  for (const w of webtoons) {
    const inter = interactions[w.id];
    if (!inter) continue;
    if (inter.liked === 1) likedCount++;
    if (inter.liked === -1) dislikedCount++;
    if (inter.bookmarked) bookmarkedCount++;
    if (inter.watched) watchedCount++;
    if (inter.readingStatus === '묵혀두는 중' || inter.targetEpisodes !== null) agingCount++;

    statusMap.set(inter.readingStatus, (statusMap.get(inter.readingStatus) ?? 0) + 1);

    const positiveWeight =
      (inter.liked === 1 ? 2 : 0) +
      (inter.bookmarked ? 1.5 : 0) +
      (inter.readingStatus === '완독' ? 1 : 0);

    if (positiveWeight > 0) {
      const prev = genreStats.get(w.genre) ?? { count: 0, score: 0 };
      genreStats.set(w.genre, { count: prev.count + 1, score: prev.score + positiveWeight });

      for (const tag of w.tags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + positiveWeight);
      }
      if (w.rating !== null) preferredRatings.push(w.rating);
      if (w.episodes !== null) preferredEpisodes.push(w.episodes);
    }
  }

  const topGenres = Array.from(genreStats.entries())
    .map(([genre, s]) => ({ genre, count: s.count, score: Math.round(s.score * 10) / 10 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const topKeywords = Array.from(tagCounts.entries())
    .map(([term, weight]) => ({ term, weight: Math.round(weight * 10) / 10 }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 12);

  const commonSavedTraits: string[] = [];
  if (topGenres[0]) {
    commonSavedTraits.push(`가장 선호하는 대표 장르는 '${topGenres[0].genre}'입니다.`);
  }
  if (topKeywords.length >= 2) {
    commonSavedTraits.push(
      `찜·좋아요 작품에서 '${topKeywords[0].term}', '${topKeywords[1].term}' 키워드가 반복적으로 나타납니다.`
    );
  }
  const avgPreferredRating =
    preferredRatings.length > 0
      ? Math.round((preferredRatings.reduce((a, b) => a + b, 0) / preferredRatings.length) * 100) / 100
      : null;
  const avgPreferredEpisodes =
    preferredEpisodes.length > 0
      ? Math.round(preferredEpisodes.reduce((a, b) => a + b, 0) / preferredEpisodes.length)
      : null;

  if (avgPreferredEpisodes !== null) {
    commonSavedTraits.push(
      avgPreferredEpisodes >= 80
        ? `평균 ${avgPreferredEpisodes}화 이상의 장편·축적 회차가 있는 작품을 선호합니다.`
        : `평균 ${avgPreferredEpisodes}화 규모의 가볍게 시작하기 좋은 작품을 선호합니다.`
    );
  }

  const recentHistory = historyRows.map((h) => ({
    id: h.id,
    querySummary: h.querySummary,
    topTitles: h.recommendedIds
      .map((id) => webtoonMap.get(id)?.title)
      .filter((t): t is string => Boolean(t))
      .slice(0, 4),
    createdAt: h.createdAt,
  }));

  return {
    totalWorks: webtoons.length,
    likedCount,
    dislikedCount,
    bookmarkedCount,
    watchedCount,
    agingCount,
    avgPreferredRating,
    avgPreferredEpisodes,
    topGenres,
    topKeywords,
    statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    commonSavedTraits,
    recentHistory,
  };
}
