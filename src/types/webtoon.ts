export type WebtoonStatus = '연재중' | '완결' | '휴재';

export type ReadingStatus = '미감상' | '묵혀두는 중' | '정주행 중' | '완독';

export type SortOption = 'recommended' | 'rating' | 'viewRank' | 'fans' | 'episodesDesc' | 'episodesAsc';

export interface Webtoon {
  id: string;
  title: string;
  author: string;
  genre: string;
  tags: string[];
  weekdays: string[];
  rating: number | null;
  episodes: number | null;
  fans: number | null;
  views: number | null;
  viewRank: number | null;
  minAge: number | null;
  status: WebtoonStatus;
  thumbnail: string;
  synopsis: string;
  source: 'naver_api' | 'v1_seed' | 'user_import';
  collectedAt: string;
  updatedAt: string;
}

export interface UserInteraction {
  webtoonId: string;
  bookmarked: boolean;
  liked: -1 | 0 | 1; // -1: 관심없음, 0: 중립, 1: 좋아요
  watched: boolean;
  readingStatus: ReadingStatus;
  targetEpisodes: number | null;
  note: string;
  updatedAt: string;
}

export interface UserPreferences {
  genres: string[];
  subTags: string[];
  keywords: string;
  mbti: string;
  age: number | null;
  gender: '선택안함' | '여성' | '남성' | '기타';
  mood: string;
  sortBy: SortOption;
  excludeWatched: boolean;
  onlyNew: boolean;
  onlyHiddenGem: boolean;
  onlyBookmarked: boolean;
  bingeCompleted: boolean;
  weekday: string; // '전체' | '월' | '화' | '수' | '목' | '금' | '토' | '일' | '완결'
  statusFilter: '전체' | WebtoonStatus;
  minEpisodes: number | null;
  maxEpisodes: number | null;
}

export interface RecommendedWebtoon extends Webtoon {
  matchScore: number;
  similarityScore: number; // 0..1 TF-IDF cosine similarity
  ruleScore: number;
  reasons: string[];
  isNew: boolean;
  isHiddenGem: boolean;
  interaction: UserInteraction;
}

export interface AgingAlert {
  webtoon: Webtoon;
  interaction: UserInteraction;
  reachedTarget: boolean;
  completedAlert: boolean;
  progressPercent: number;
}

export interface TasteAnalytics {
  totalWorks: number;
  likedCount: number;
  dislikedCount: number;
  bookmarkedCount: number;
  watchedCount: number;
  agingCount: number;
  avgPreferredRating: number | null;
  avgPreferredEpisodes: number | null;
  topGenres: Array<{ genre: string; count: number; score: number }>;
  topKeywords: Array<{ term: string; weight: number }>;
  statusBreakdown: Array<{ status: ReadingStatus; count: number }>;
  commonSavedTraits: string[];
  recentHistory: Array<{
    id: number;
    querySummary: string;
    topTitles: string[];
    createdAt: string;
  }>;
}

export interface CollectionLog {
  id: number;
  source: string;
  fetchedCount: number;
  addedCount: number;
  updatedCount: number;
  status: string;
  createdAt: string;
}
