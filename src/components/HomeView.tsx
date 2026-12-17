import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  Compass,
  Layers,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { isGasEnvironment } from '../lib/apiClient.ts';
import type {
  AgingAlert,
  CollectionLog,
  RecommendedWebtoon,
  TasteAnalytics,
  UserPreferences,
} from '../types/webtoon.ts';
import { WebtoonThumb } from './WebtoonThumb.tsx';

interface HomeViewProps {
  items: RecommendedWebtoon[];
  totalCatalogCount: number;
  analytics: TasteAnalytics | null;
  agingAlerts: AgingAlert[];
  collectionLogs: CollectionLog[];
  onSubmitNaturalQuery: (query: string) => void;
  onRandomPick: () => void;
  onOpenExploreWithPreset: (preset: Partial<UserPreferences>, showImmediately?: boolean) => void;
  onOpenAging: () => void;
  onSelectWebtoon: (item: RecommendedWebtoon) => void;
}

const EXAMPLE_PROMPTS = [
  '성장형 주인공이 등장하는 100화 이상의 판타지 웹툰을 보고 싶어.',
  '로맨스 비중은 낮고 답답하지 않은 빠른 전개의 무협이나 액션 추천해줘.',
  '완결된 작품 중에서 여운이 남는 심리 스릴러나 드라마 찾고 있어.',
  '가볍게 웃으면서 볼 수 있는 힐링 일상·개그 웹툰 알려줘.',
];

const ROTATE_INTERVAL_MS = 6000;

function pickNextIndex(length: number, exclude: number): number {
  if (length <= 1) return 0;
  let next = Math.floor(Math.random() * length);
  if (next === exclude) next = (exclude + 1) % length;
  return next;
}

function getThumbUrl(raw: string): string {
  if (!raw || !raw.startsWith('https://')) return '';
  return isGasEnvironment() ? raw : `/api/thumb?url=${encodeURIComponent(raw)}`;
}

interface HeroThumbnailPanelProps {
  items: RecommendedWebtoon[];
  totalCatalogCount: number;
  onSelectWebtoon: (item: RecommendedWebtoon) => void;
}

const HeroThumbnailPanel = memo(function HeroThumbnailPanel({
  items,
  totalCatalogCount,
  onSelectWebtoon,
}: HeroThumbnailPanelProps) {
  const thumbPool = useMemo(
    () => items.filter((w) => Boolean(w.thumbnail && w.thumbnail.startsWith('https://'))),
    [items]
  );

  const [state, setState] = useState<{
    currentIdx: number;
    prevIdx: number | null;
    nextIdx: number;
  }>({ currentIdx: 0, prevIdx: null, nextIdx: 0 });
  const [fadingIn, setFadingIn] = useState(true);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (thumbPool.length === 0) return;
    const initial = Math.floor(Math.random() * thumbPool.length);
    const upcoming = pickNextIndex(thumbPool.length, initial);
    setState({ currentIdx: initial, prevIdx: null, nextIdx: upcoming });
    setFadingIn(true);

    const intervalId = window.setInterval(() => {
      setState((prev) => {
        const nextCurrent = prev.nextIdx < thumbPool.length ? prev.nextIdx : 0;
        const nextUpcoming = pickNextIndex(thumbPool.length, nextCurrent);
        return {
          currentIdx: nextCurrent,
          prevIdx: prev.currentIdx,
          nextIdx: nextUpcoming,
        };
      });
      setFadingIn(false);
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = window.setTimeout(() => {
        setFadingIn(true);
      }, 30);
    }, ROTATE_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, [thumbPool.length]);

  // Preload upcoming thumbnail so transitions never flash blank
  useEffect(() => {
    const upcomingWork = thumbPool[state.nextIdx];
    if (!upcomingWork) return;
    const url = getThumbUrl(upcomingWork.thumbnail);
    if (!url) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  }, [thumbPool, state.nextIdx]);

  const featuredWork = thumbPool[state.currentIdx] ?? items[0] ?? null;
  const previousWork =
    state.prevIdx !== null && state.prevIdx !== state.currentIdx
      ? thumbPool[state.prevIdx] ?? null
      : null;

  return (
    <div className="relative h-[340px] sm:h-[380px] lg:h-full overflow-hidden rounded-xl border border-[#dce3dc] bg-[#18221d]">
      {featuredWork ? (
        <button
          type="button"
          onClick={() => onSelectWebtoon(featuredWork)}
          className="group absolute inset-0 block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-[#176a4c]"
        >
          {previousWork && (
            <WebtoonThumb
              key={`prev-${previousWork.id}`}
              thumbnail={previousWork.thumbnail}
              title={previousWork.title}
              genre={previousWork.genre}
              className="absolute inset-0 h-full w-full"
            />
          )}
          <WebtoonThumb
            key={`curr-${featuredWork.id}`}
            thumbnail={featuredWork.thumbnail}
            title={featuredWork.title}
            genre={featuredWork.genre}
            className={`absolute inset-0 h-full w-full transition-all duration-700 ease-out group-hover:scale-[1.02] ${
              fadingIn ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#111915]/90 via-[#111915]/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 z-20 p-5 text-white">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#c5e2d2]">
              <span>네이버웹툰 큐레이션 · 지금 이 작품</span>
              <span className="font-mono-num">
                {featuredWork.genre} · ★{' '}
                {featuredWork.rating !== null ? featuredWork.rating.toFixed(2) : '-'}
              </span>
            </div>
            <p className="mt-1.5 truncate text-lg font-bold leading-snug text-white">
              {featuredWork.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white/85">
              무료 감상 가능한 {totalCatalogCount}편의 작품에서 취향 분석부터 숙성 목표 관리까지 한 번에.
            </p>
          </div>
        </button>
      ) : (
        <div className="flex h-full items-center justify-center p-6 text-xs text-[#c5e2d2]">
          작품 썸네일을 불러오는 중입니다...
        </div>
      )}
    </div>
  );
});

export function HomeView({
  items,
  totalCatalogCount,
  analytics,
  agingAlerts,
  collectionLogs,
  onSubmitNaturalQuery,
  onRandomPick,
  onOpenExploreWithPreset,
  onOpenAging,
  onSelectWebtoon,
}: HomeViewProps) {
  const [promptText, setPromptText] = useState('');

  const readingCount =
    analytics?.statusBreakdown.find((s) => s.status === '정주행 중')?.count ?? 0;
  const completedReadCount =
    analytics?.statusBreakdown.find((s) => s.status === '완독')?.count ?? 0;
  const bookmarkedCount = analytics?.bookmarkedCount ?? 0;
  const agingReadyCount = agingAlerts.filter(
    (a) => a.reachedTarget || a.completedAlert
  ).length;
  const agingWaitingCount = agingAlerts.length - agingReadyCount;

  const lastUpdated = collectionLogs[0]?.createdAt
    ? new Date(collectionLogs[0].createdAt).toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '확인 중';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmitNaturalQuery(promptText);
  }

  return (
    <div className="space-y-8">
      {/* Main Hero Split Card */}
      <section className="rounded-2xl border border-[#dce3dc] bg-white p-6 lg:p-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[1.2fr_1fr]">
          {/* Left: Prompt & Quick Examples */}
          <div className="flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wide text-[#176a4c]">
                TOON PICK · 당신의 취향을 발견하다
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-[#202c27] text-balance sm:text-3xl">
                오늘은 어떤 이야기를 만나볼까요?
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#52635c]">
                원하는 분위기, 주인공 성격, 선호 회차까지 편하게 입력해 보세요. TOON PICK이 무료 감상 가능한 네이버웹툰 {totalCatalogCount}편과 감상 기록을 분석해 딱 맞는 작품을 찾아드립니다.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <textarea
                rows={3}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="성장형 주인공이 등장하는 100화 이상의 판타지 웹툰을 보고 싶어."
                className="w-full resize-none rounded-xl border border-[#dce3dc] bg-[#f4f6f3]/50 p-4 text-sm text-[#202c27] placeholder:text-[#7c8c85] focus:border-[#176a4c] focus:bg-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#176a4c] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#12563d] whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>취향 맞춤 추천 받기</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onRandomPick}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#dce3dc] bg-white px-5 py-2.5 text-xs font-semibold text-[#202c27] transition-colors hover:border-[#176a4c] hover:bg-[#e1efe6]/40 hover:text-[#176a4c] whitespace-nowrap shrink-0"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>완전 랜덤 뽑기</span>
                </button>
              </div>
            </form>

            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-[#52635c]">빠른 예시 입력</p>
              <div className="flex flex-col items-start gap-1.5">
                {EXAMPLE_PROMPTS.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setPromptText(ex);
                      onSubmitNaturalQuery(ex);
                    }}
                    className="rounded-lg border border-[#dce3dc] bg-[#f4f6f3]/60 px-3 py-1.5 text-left text-xs text-[#202c27] transition-colors hover:border-[#176a4c] hover:bg-[#e1efe6]/50"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Isolated Rotating Random Webtoon Thumbnail Panel */}
          <HeroThumbnailPanel
            items={items}
            totalCatalogCount={totalCatalogCount}
            onSelectWebtoon={onSelectWebtoon}
          />
        </div>
      </section>

      {/* Quick Start Section */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <h2 className="text-lg font-bold text-[#202c27]">바로 시작하기</h2>
          <p className="text-xs text-[#52635c]">
            조건 탐색부터 랜덤 추천, 숙성 관리까지 목적에 맞게 선택하세요
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onOpenExploreWithPreset({}, false)}
            className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5 text-left transition-colors hover:border-[#176a4c]"
          >
            <div>
              <Compass className="h-5 w-5 text-[#176a4c]" />
              <h3 className="mt-3 text-sm font-semibold text-[#202c27]">취향 맞춤 탐색</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
                장르 복수 선택, 세부 키워드, 분위기·MBTI 보조 추천까지 맞춤형으로 찾습니다.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#176a4c]">
              추천 시작하기 <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={onRandomPick}
            className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5 text-left transition-colors hover:border-[#176a4c]"
          >
            <div>
              <Shuffle className="h-5 w-5 text-[#176a4c]" />
              <h3 className="mt-3 text-sm font-semibold text-[#202c27]">완전 랜덤 웹툰 뽑기</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
                인기도와 고정 관념을 잠시 내려놓고 전체 또는 필터 내 작품 1편을 뽑습니다.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#176a4c]">
              작품 뽑으러 가기 <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenExploreWithPreset({
                minEpisodes: 100,
                sortBy: 'rating',
              }, true)
            }
            className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5 text-left transition-colors hover:border-[#176a4c]"
          >
            <div>
              <Layers className="h-5 w-5 text-[#176a4c]" />
              <h3 className="mt-3 text-sm font-semibold text-[#202c27]">장편·몰아보기 추천</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
                100화 이상 연재되었거나 정주행하기 좋은 분량의 작품을 빠르게 찾습니다.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#176a4c]">
              정주행 작품 보기 <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAging}
            className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5 text-left transition-colors hover:border-[#176a4c]"
          >
            <div>
              <Clock className="h-5 w-5 text-[#176a4c]" />
              <h3 className="mt-3 text-sm font-semibold text-[#202c27]">나의 숙성 보관함</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
                목표 회차까지 묵혀두고 있는 작품의 달성률과 남은 회차를 확인합니다.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#176a4c]">
              숙성 현황 확인 <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        {/* 3-column Discovery Shortcuts */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onOpenExploreWithPreset({ sortBy: 'rating' }, true)}
            className="flex items-center justify-between rounded-xl border border-[#dce3dc] bg-white px-5 py-4 text-left transition-colors hover:border-[#176a4c]"
          >
            <div className="flex items-center gap-3">
              <Award className="h-5 w-5 shrink-0 text-[#176a4c]" />
              <div>
                <p className="text-sm font-semibold text-[#202c27]">고평점 웹툰 탐색</p>
                <p className="text-xs text-[#52635c]">별점 상위 검증 작품 모아보기</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#52635c]" />
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenExploreWithPreset({ onlyNew: true, sortBy: 'recommended' }, true)
            }
            className="flex items-center justify-between rounded-xl border border-[#dce3dc] bg-white px-5 py-4 text-left transition-colors hover:border-[#176a4c]"
          >
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 shrink-0 text-[#176a4c]" />
              <div>
                <p className="text-sm font-semibold text-[#202c27]">신규 웹툰 탐색</p>
                <p className="text-xs text-[#52635c]">15화 이하 NEW 연재작 보기</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#52635c]" />
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenExploreWithPreset({
                weekday: '완결',
                statusFilter: '완결',
                sortBy: 'rating',
              }, true)
            }
            className="flex items-center justify-between rounded-xl border border-[#dce3dc] bg-white px-5 py-4 text-left transition-colors hover:border-[#176a4c]"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="h-5 w-5 shrink-0 text-[#176a4c]" />
              <div>
                <p className="text-sm font-semibold text-[#202c27]">무료 완결 웹툰 탐색</p>
                <p className="text-xs text-[#52635c]">쿠키 결제 없이 끝까지 정주행</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#52635c]" />
          </button>
        </div>
      </section>

      {/* Bottom 7-column Status Summary Strip */}
      <section className="rounded-xl border border-[#dce3dc] bg-white p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          <div>
            <span className="block text-xs text-[#52635c]">감상 중인 작품</span>
            <p className="mt-1 text-lg font-bold text-[#202c27] font-mono-num">
              {readingCount}
            </p>
          </div>
          <div>
            <span className="block text-xs text-[#52635c]">감상 완료</span>
            <p className="mt-1 text-lg font-bold text-[#202c27] font-mono-num">
              {completedReadCount}
            </p>
          </div>
          <div>
            <span className="block text-xs text-[#52635c]">찜한 작품</span>
            <p className="mt-1 text-lg font-bold text-[#202c27] font-mono-num">
              {bookmarkedCount}
            </p>
          </div>
          <div>
            <span className="block text-xs text-[#52635c]">숙성 중인 작품</span>
            <p className="mt-1 text-lg font-bold text-[#176a4c] font-mono-num">
              {agingWaitingCount}
            </p>
          </div>
          <div>
            <span className="block text-xs text-[#52635c]">숙성 완료</span>
            <p className="mt-1 text-lg font-bold text-[#176a4c] font-mono-num">
              {agingReadyCount}
            </p>
          </div>
          <div>
            <span className="block text-xs text-[#52635c]">무료 등록 웹툰</span>
            <p className="mt-1 text-lg font-bold text-[#202c27] font-mono-num">
              {totalCatalogCount}
            </p>
          </div>
          <div>
            <span className="block text-xs text-[#52635c]">최근 데이터 업데이트</span>
            <p className="mt-1 text-xs font-semibold text-[#202c27] font-mono-num">
              {lastUpdated}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
