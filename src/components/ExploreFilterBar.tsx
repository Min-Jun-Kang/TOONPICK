import { useState } from 'react';
import { Bookmark, ChevronDown, ChevronUp, RotateCcw, Search } from 'lucide-react';
import type { SortOption, UserPreferences } from '../types/webtoon.ts';

const GENRES = [
  '판타지',
  '로맨스',
  '로맨스 판타지',
  '액션',
  '무협/사극',
  '스릴러',
  '미스터리',
  '드라마',
  '일상',
  '개그',
  '감성',
  '스포츠',
];

const SUB_TAGS = [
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
  '힐링',
  '복수',
  '생존',
  '사이다',
  '미스터리',
];

const MOODS = [
  '통쾌한·사이다',
  '가벼운·힐링',
  '몰입·긴장감',
  '설렘·로맨스',
  '성장·열혈',
  '색다른·세계관',
];

const MBTI_LIST = [
  'INTJ', 'INTP', 'ENTJ', 'ENTP',
  'INFJ', 'INFP', 'ENFJ', 'ENFP',
  'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ',
  'ISTP', 'ISFP', 'ESTP', 'ESFP',
];

const WEEKDAYS = ['전체', '월', '화', '수', '목', '금', '토', '일', '완결'];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'recommended', label: '취향 추천순' },
  { value: 'rating', label: '별점순' },
  { value: 'viewRank', label: '조회순(공개 순위)' },
  { value: 'fans', label: '관심 독자순' },
  { value: 'episodesDesc', label: '회차 많은 순' },
  { value: 'episodesAsc', label: '회차 적은 순' },
];

const EPISODE_PRESETS = [
  { label: '전체', min: null, max: null, onlyNew: false },
  { label: '30화+', min: 30, max: null, onlyNew: false },
  { label: '50화+', min: 50, max: null, onlyNew: false },
  { label: '100화+', min: 100, max: null, onlyNew: false },
  { label: '200화+', min: 200, max: null, onlyNew: false },
  { label: 'NEW (15화↓)', min: null, max: null, onlyNew: true },
];

interface ExploreFilterBarProps {
  prefs: UserPreferences;
  searchQuery: string;
  totalCatalogCount: number;
  resultCount: number;
  showResults: boolean;
  onSearchChange: (q: string) => void;
  onChangePrefs: (next: UserPreferences) => void;
  onReset: () => void;
  onSaveSnapshot: () => void;
}

export function ExploreFilterBar({
  prefs,
  searchQuery,
  totalCatalogCount,
  resultCount,
  showResults,
  onSearchChange,
  onChangePrefs,
  onReset,
  onSaveSnapshot,
}: ExploreFilterBarProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  function toggleArrayValue(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  const advancedActiveCount =
    prefs.subTags.length +
    (prefs.keywords.trim() ? 1 : 0) +
    (prefs.mood ? 1 : 0) +
    (prefs.mbti ? 1 : 0) +
    (prefs.age !== null ? 1 : 0) +
    (prefs.onlyHiddenGem ? 1 : 0) +
    (prefs.onlyBookmarked ? 1 : 0) +
    (prefs.bingeCompleted ? 1 : 0) +
    (prefs.maxEpisodes !== null ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Top Title & Reset Button */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202c27] text-balance">
            웹툰 탐색 &amp; 몰아보기 추천
          </h1>
          <p className="mt-1 text-sm text-[#52635c]">
            전체 {totalCatalogCount}편의 검증된 네이버웹툰을 실시간으로 검색·필터링하고 장르와 회차 기준으로 몰아볼 작품을 찾으세요.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce3dc] bg-white px-3.5 py-2 text-xs font-medium text-[#202c27] transition-colors hover:border-[#176a4c] hover:text-[#176a4c] whitespace-nowrap shrink-0"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>추천 기록 저장</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce3dc] bg-white px-3.5 py-2 text-xs font-medium text-[#202c27] transition-colors hover:bg-[#f4f6f3] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>필터 초기화</span>
          </button>
        </div>
      </div>

      {/* Horizontal Filter Card (matching 2nd reference screenshot) */}
      <div className="space-y-4 rounded-xl border border-[#dce3dc] bg-white p-5">
        {/* Row 1: Search + Sort Dropdown */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52635c]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="작품명, 작가명, 태그 키워드로 즉시 검색 (예: 사이다, 회귀, 스포츠)"
              className="w-full rounded-lg border border-[#dce3dc] bg-[#f4f6f3]/50 py-2.5 pl-10 pr-4 text-sm text-[#202c27] placeholder:text-[#7c8c85] focus:border-[#176a4c] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="정렬 기준"
            value={prefs.sortBy}
            onChange={(e) =>
              onChangePrefs({ ...prefs, sortBy: e.target.value as SortOption })
            }
            className="rounded-lg border border-[#dce3dc] bg-white px-3.5 py-2.5 text-sm font-medium text-[#202c27] focus:border-[#176a4c] focus:outline-none sm:w-48"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Row 2: Genre Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangePrefs({ ...prefs, genres: [] })}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              prefs.genres.length === 0
                ? 'border-[#176a4c] bg-[#176a4c] text-white'
                : 'border-[#dce3dc] bg-white text-[#202c27] hover:bg-[#f4f6f3]'
            }`}
          >
            전체
          </button>
          {GENRES.map((g) => {
            const active = prefs.genres.includes(g);
            return (
              <button
                key={g}
                type="button"
                onClick={() =>
                  onChangePrefs({
                    ...prefs,
                    genres: toggleArrayValue(prefs.genres, g),
                  })
                }
                aria-pressed={active}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#176a4c] bg-[#176a4c] text-white'
                    : 'border-[#dce3dc] bg-white text-[#202c27] hover:border-[#b9c9be] hover:bg-[#f4f6f3]'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>

        {/* Row 3: Episode Presets + Custom Input + Status + Weekday + Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2ec] pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {EPISODE_PRESETS.map((preset) => {
              const active =
                preset.onlyNew
                  ? prefs.onlyNew
                  : !prefs.onlyNew &&
                    prefs.minEpisodes === preset.min &&
                    prefs.maxEpisodes === preset.max;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChangePrefs({
                      ...prefs,
                      minEpisodes: preset.min,
                      maxEpisodes: preset.max,
                      onlyNew: preset.onlyNew,
                    })
                  }
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 font-mono-num ${
                    active
                      ? 'border-[#176a4c] bg-[#176a4c] text-white'
                      : 'border-[#dce3dc] bg-white text-[#202c27] hover:bg-[#f4f6f3]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}

            <div className="flex items-center gap-1.5 pl-1">
              <input
                type="number"
                min={0}
                value={prefs.minEpisodes ?? ''}
                onChange={(e) =>
                  onChangePrefs({
                    ...prefs,
                    onlyNew: false,
                    minEpisodes: e.target.value ? Math.max(0, Number(e.target.value)) : null,
                  })
                }
                placeholder="직접입력"
                className="w-20 rounded-md border border-[#dce3dc] bg-[#f4f6f3]/50 px-2.5 py-1.5 text-xs font-mono-num text-[#202c27] focus:border-[#176a4c] focus:bg-white focus:outline-none"
              />
              <span className="text-xs text-[#52635c] whitespace-nowrap">화 이상</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              aria-label="연재 상태"
              value={prefs.statusFilter}
              onChange={(e) =>
                onChangePrefs({
                  ...prefs,
                  statusFilter: e.target.value as UserPreferences['statusFilter'],
                })
              }
              className="rounded-md border border-[#dce3dc] bg-white px-2.5 py-1.5 text-xs text-[#202c27] focus:border-[#176a4c] focus:outline-none"
            >
              <option value="전체">연재 상태: 전체</option>
              <option value="연재중">연재 상태: 연재중</option>
              <option value="완결">연재 상태: 완결</option>
              <option value="휴재">연재 상태: 휴재</option>
            </select>

            <select
              aria-label="연재 요일"
              value={prefs.weekday}
              onChange={(e) => onChangePrefs({ ...prefs, weekday: e.target.value })}
              className="rounded-md border border-[#dce3dc] bg-white px-2.5 py-1.5 text-xs text-[#202c27] focus:border-[#176a4c] focus:outline-none"
            >
              {WEEKDAYS.map((day) => (
                <option key={day} value={day}>
                  요일: {day}
                </option>
              ))}
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#202c27] whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={prefs.excludeWatched}
                onChange={(e) =>
                  onChangePrefs({ ...prefs, excludeWatched: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-[#176a4c]"
              />
              <span>감상작 제외</span>
            </label>

            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                advancedOpen || advancedActiveCount > 0
                  ? 'border-[#176a4c] bg-[#e1efe6] text-[#176a4c]'
                  : 'border-[#dce3dc] bg-white text-[#52635c] hover:text-[#202c27]'
              }`}
            >
              <span>
                세부 취향·프로필{advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ''}
              </span>
              {advancedOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Expandable Advanced Preferences (Sub-tags, Mood, MBTI, Age, Gender, Hidden Gem, Binge, Bookmarked) */}
        {advancedOpen && (
          <div className="space-y-4 border-t border-[#eef2ec] pt-4">
            <div>
              <span className="text-xs font-medium text-[#52635c]">세부 키워드 · 소재 (복수 선택)</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SUB_TAGS.map((tag) => {
                  const active = prefs.subTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        onChangePrefs({
                          ...prefs,
                          subTags: toggleArrayValue(prefs.subTags, tag),
                        })
                      }
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-[#176a4c] bg-[#e1efe6] text-[#176a4c]'
                          : 'border-[#dce3dc] bg-white text-[#52635c] hover:text-[#202c27]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <label htmlFor="adv-kw" className="block text-xs font-medium text-[#52635c]">
                  직접 키워드
                </label>
                <input
                  id="adv-kw"
                  type="text"
                  value={prefs.keywords}
                  onChange={(e) => onChangePrefs({ ...prefs, keywords: e.target.value })}
                  placeholder="예: 고양이, 마탑, 요리"
                  className="mt-1 w-full rounded-md border border-[#dce3dc] bg-[#f4f6f3]/50 px-3 py-1.5 text-xs text-[#202c27] focus:border-[#176a4c] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adv-mood" className="block text-xs font-medium text-[#52635c]">
                  선호 분위기
                </label>
                <select
                  id="adv-mood"
                  value={prefs.mood}
                  onChange={(e) => onChangePrefs({ ...prefs, mood: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#dce3dc] bg-white px-2.5 py-1.5 text-xs text-[#202c27] focus:border-[#176a4c] focus:outline-none"
                >
                  <option value="">선택안함</option>
                  {MOODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="adv-age" className="block text-xs font-medium text-[#52635c]">
                    나이
                  </label>
                  <input
                    id="adv-age"
                    type="number"
                    min={1}
                    max={100}
                    value={prefs.age ?? ''}
                    onChange={(e) =>
                      onChangePrefs({
                        ...prefs,
                        age: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                      })
                    }
                    placeholder="전체"
                    className="mt-1 w-full rounded-md border border-[#dce3dc] bg-[#f4f6f3]/50 px-2 py-1.5 text-xs font-mono-num text-[#202c27] focus:border-[#176a4c] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="adv-mbti" className="block text-xs font-medium text-[#52635c]">
                    MBTI
                  </label>
                  <select
                    id="adv-mbti"
                    value={prefs.mbti}
                    onChange={(e) => onChangePrefs({ ...prefs, mbti: e.target.value })}
                    className="mt-1 w-full rounded-md border border-[#dce3dc] bg-white px-1.5 py-1.5 text-xs text-[#202c27] focus:border-[#176a4c] focus:outline-none"
                  >
                    <option value="">없음</option>
                    {MBTI_LIST.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adv-gender" className="block text-xs font-medium text-[#52635c]">
                    성별
                  </label>
                  <select
                    id="adv-gender"
                    value={prefs.gender}
                    onChange={(e) =>
                      onChangePrefs({
                        ...prefs,
                        gender: e.target.value as UserPreferences['gender'],
                      })
                    }
                    className="mt-1 w-full rounded-md border border-[#dce3dc] bg-white px-1.5 py-1.5 text-xs text-[#202c27] focus:border-[#176a4c] focus:outline-none"
                  >
                    <option value="선택안함">선택안함</option>
                    <option value="여성">여성</option>
                    <option value="남성">남성</option>
                    <option value="기타">기타</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="adv-maxep" className="block text-xs font-medium text-[#52635c]">
                  최대 회차 (이하)
                </label>
                <input
                  id="adv-maxep"
                  type="number"
                  min={1}
                  value={prefs.maxEpisodes ?? ''}
                  onChange={(e) =>
                    onChangePrefs({
                      ...prefs,
                      maxEpisodes: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                    })
                  }
                  placeholder="제한 없음"
                  className="mt-1 w-full rounded-md border border-[#dce3dc] bg-[#f4f6f3]/50 px-3 py-1.5 text-xs font-mono-num text-[#202c27] focus:border-[#176a4c] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-[#202c27]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={prefs.onlyHiddenGem}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, onlyHiddenGem: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[#176a4c]"
                />
                <span>숨은 작품만 보기 (관심 5만 미만)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={prefs.bingeCompleted}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, bingeCompleted: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[#176a4c]"
                />
                <span>완결작 몰아보기 (40화 이상)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={prefs.onlyBookmarked}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, onlyBookmarked: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[#176a4c]"
                />
                <span>찜한 작품만 보기</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Results Summary Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52635c]">
        {showResults ? (
          <p>
            검색 결과{' '}
            <span className="font-semibold text-[#202c27] font-mono-num">{resultCount}편</span>
          </p>
        ) : (
          <p>검색어를 입력하거나 장르·회차·연재 상태 조건을 선택하세요.</p>
        )}
        {showResults && prefs.sortBy === 'viewRank' && (
          <p>
            정확한 누적 조회수는 미공개이므로 공개 조회순 순위(viewRank) 기준으로 정렬됩니다.
          </p>
        )}
      </div>
    </div>
  );
}
