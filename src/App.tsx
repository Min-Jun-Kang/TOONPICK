import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Shuffle } from 'lucide-react';
import { AgingView } from './components/AgingView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { DataManagementView } from './components/DataManagementView.tsx';
import { ExploreFilterBar } from './components/ExploreFilterBar.tsx';
import { HomeView } from './components/HomeView.tsx';
import { RandomPickModal } from './components/RandomPickModal.tsx';
import { WebtoonCard } from './components/WebtoonCard.tsx';
import { WebtoonDetailModal } from './components/WebtoonDetailModal.tsx';
import { apiBootstrap, apiRecommend, apiUpdateInteraction } from './lib/apiClient.ts';
import { parseNaturalQueryToPreferences } from './lib/queryParser.ts';
import type {
  AgingAlert,
  CollectionLog,
  RecommendedWebtoon,
  TasteAnalytics,
  UserInteraction,
  UserPreferences,
} from './types/webtoon.ts';

type ActiveTab = 'home' | 'explore' | 'analytics' | 'data' | 'aging';

const DEFAULT_PREFS: UserPreferences = {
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

const PAGE_SIZE = 30;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<RecommendedWebtoon[]>([]);
  const [catalogItems, setCatalogItems] = useState<RecommendedWebtoon[]>([]);
  const [totalCatalogCount, setTotalCatalogCount] = useState(0);
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFS);
  const [searchQuery, setSearchQuery] = useState('');
  const [agingAlerts, setAgingAlerts] = useState<AgingAlert[]>([]);
  const [analytics, setAnalytics] = useState<TasteAnalytics | null>(null);
  const [collectionLogs, setCollectionLogs] = useState<CollectionLog[]>([]);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [exploreActivated, setExploreActivated] = useState(false);
  const [selectedItem, setSelectedItem] = useState<RecommendedWebtoon | null>(null);
  const [randomItem, setRandomItem] = useState<RecommendedWebtoon | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isHydratedRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  function showToast(msg: string) {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiBootstrap();
      const loadedItems: RecommendedWebtoon[] = data.items ?? [];
      const total = data.totalCatalogCount ?? 0;
      setItems(loadedItems);
      setTotalCatalogCount(total);
      setPrefs(data.preferences ?? DEFAULT_PREFS);
      setAgingAlerts(data.agingAlerts ?? []);
      setAnalytics(data.analytics ?? null);
      setCollectionLogs(data.collectionLogs ?? []);
      if (loadedItems.length >= total) {
        setCatalogItems(loadedItems);
      } else {
        const full = await apiRecommend({
          preferences: DEFAULT_PREFS,
          searchQuery: '',
          savePrefs: false,
        });
        setCatalogItems(full.items ?? loadedItems);
      }
      isHydratedRef.current = true;
    } catch {
      showToast('데이터를 불러오는 중 문제가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const fetchRecommendations = useCallback(
    async (
      nextPrefs: UserPreferences,
      nextSearch: string,
      recordHistory = false
    ) => {
      try {
        const data = await apiRecommend({
          preferences: nextPrefs,
          searchQuery: nextSearch,
          savePrefs: true,
          recordHistory,
        });
        setItems(data.items ?? []);
        setTotalCatalogCount(data.totalCatalogCount ?? 0);
        if (data.analytics) setAnalytics(data.analytics);
        setVisibleCount(PAGE_SIZE);

        if (selectedItem) {
          const updatedSelected = (data.items as RecommendedWebtoon[]).find(
            (i) => i.id === selectedItem.id
          );
          if (updatedSelected) setSelectedItem(updatedSelected);
        }
      } catch {
        // Keep current view if transient glitch
      }
    },
    [selectedItem]
  );

  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      fetchRecommendations(prefs, searchQuery, false);
    }, 180);
    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    };
  }, [prefs, searchQuery, fetchRecommendations]);

  async function handleUpdateInteraction(
    webtoonId: string,
    patch: Partial<Omit<UserInteraction, 'webtoonId' | 'updatedAt'>>
  ) {
    const patchUpdater = (prev: RecommendedWebtoon[]) =>
      prev.map((item) =>
        item.id === webtoonId
          ? {
              ...item,
              interaction: { ...item.interaction, ...patch },
            }
          : item
      );
    setItems(patchUpdater);
    setCatalogItems(patchUpdater);
    if (selectedItem?.id === webtoonId) {
      setSelectedItem((prev) =>
        prev
          ? { ...prev, interaction: { ...prev.interaction, ...patch } }
          : null
      );
    }

    try {
      const data = await apiUpdateInteraction(webtoonId, patch);
      if (data.agingAlerts) setAgingAlerts(data.agingAlerts);
      if (data.analytics) setAnalytics(data.analytics);
      fetchRecommendations(prefs, searchQuery, false);
    } catch {
      showToast('상태 저장 중 오류가 발생했습니다.');
    }
  }

  function handleRandomPick() {
    const basePool =
      activeTab === 'explore' && items.length > 0
        ? items
        : catalogItems.length > 0
          ? catalogItems
          : items;
    const pool = basePool.filter((w) => w.interaction.liked !== -1);
    const source = pool.length > 0 ? pool : basePool;
    if (source.length === 0) {
      showToast('현재 조건에 맞는 작품이 없습니다.');
      return;
    }
    const topSlice = source.slice(0, Math.min(source.length, 30));
    const chosen = topSlice[Math.floor(Math.random() * topSlice.length)];
    setRandomItem(chosen);
  }

  function handleResetFilters() {
    setExploreActivated(false);
    setPrefs(DEFAULT_PREFS);
    setSearchQuery('');
    showToast('탐색 필터를 초기화했습니다.');
  }

  function handleSaveSnapshot() {
    fetchRecommendations(prefs, searchQuery, true);
    showToast('현재 조건과 추천 결과를 이력에 저장했습니다.');
  }

  function handleApplyKeywordFromAnalytics(term: string) {
    setExploreActivated(true);
    setPrefs((prev) => ({
      ...prev,
      keywords: term,
      sortBy: 'recommended',
    }));
    setActiveTab('explore');
  }

  function handleSubmitNaturalQuery(queryText: string) {
    const { nextPrefs } = parseNaturalQueryToPreferences(queryText, prefs);
    setSearchQuery('');
    setPrefs(nextPrefs);
    setExploreActivated(true);
    setActiveTab('explore');
    fetchRecommendations(nextPrefs, '', Boolean(queryText.trim()));
  }

  function handleOpenExploreWithPreset(
    preset: Partial<UserPreferences>,
    showImmediately = false
  ) {
    const nextPrefs: UserPreferences = {
      ...DEFAULT_PREFS,
      age: prefs.age,
      mbti: prefs.mbti,
      gender: prefs.gender,
      ...preset,
    };
    setSearchQuery('');
    setPrefs(nextPrefs);
    setExploreActivated(showImmediately);
    setActiveTab('explore');
  }

  const hasActiveExploreCondition = Boolean(
    searchQuery.trim() ||
      prefs.genres.length > 0 ||
      prefs.subTags.length > 0 ||
      prefs.keywords.trim() ||
      prefs.mood ||
      prefs.mbti ||
      prefs.age !== null ||
      prefs.excludeWatched ||
      prefs.onlyNew ||
      prefs.onlyHiddenGem ||
      prefs.onlyBookmarked ||
      prefs.bingeCompleted ||
      prefs.weekday !== '전체' ||
      prefs.statusFilter !== '전체' ||
      prefs.minEpisodes !== null ||
      prefs.maxEpisodes !== null
  );
  const showExploreResults = exploreActivated || hasActiveExploreCondition;

  const agingTotalCount = agingAlerts.length;
  const visibleItems = items.slice(0, visibleCount);

  return (
    <div className="min-h-screen bg-[#f4f6f3] text-[#202c27]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-[#dce3dc] bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-left text-lg font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#176a4c]"
          >
            <span className="text-[#176a4c]">TOON</span>{' '}
            <span className="text-[#202c27]">PICK</span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="주요 메뉴"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'home'
                  ? 'border-[#176a4c] text-[#176a4c] font-semibold'
                  : 'border-transparent text-[#52635c] hover:text-[#202c27]'
              }`}
            >
              홈
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'explore'
                  ? 'border-[#176a4c] text-[#176a4c] font-semibold'
                  : 'border-transparent text-[#52635c] hover:text-[#202c27]'
              }`}
            >
              웹툰 탐색
            </button>
            <button
              type="button"
              onClick={handleRandomPick}
              className="border-b-2 border-transparent py-1 text-[#52635c] transition-colors hover:text-[#202c27] whitespace-nowrap shrink-0"
            >
              랜덤 추천
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'analytics'
                  ? 'border-[#176a4c] text-[#176a4c] font-semibold'
                  : 'border-transparent text-[#52635c] hover:text-[#202c27]'
              }`}
            >
              취향 분석
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('data')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'data'
                  ? 'border-[#176a4c] text-[#176a4c] font-semibold'
                  : 'border-transparent text-[#52635c] hover:text-[#202c27]'
              }`}
            >
              데이터 관리
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('aging')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#176a4c] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#12563d] whitespace-nowrap shrink-0"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                숙성 보관함{agingTotalCount > 0 ? ` ${agingTotalCount}` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="모바일 메뉴"
          className="flex items-center gap-5 overflow-x-auto border-t border-[#eef2ec] px-4 py-2 text-xs font-medium md:hidden"
        >
          {(
            [
              ['home', '홈'],
              ['explore', '웹툰 탐색'],
              ['analytics', '취향 분석'],
              ['data', '데이터 관리'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`py-1 whitespace-nowrap shrink-0 ${
                activeTab === key
                  ? 'font-semibold text-[#176a4c]'
                  : 'text-[#52635c]'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleRandomPick}
            className="inline-flex items-center gap-1 py-1 text-[#52635c] whitespace-nowrap shrink-0"
          >
            <Shuffle className="h-3 w-3" />
            <span>랜덤 추천</span>
          </button>
        </nav>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {activeTab === 'home' && (
          <HomeView
            items={catalogItems.length > 0 ? catalogItems : items}
            totalCatalogCount={totalCatalogCount}
            analytics={analytics}
            agingAlerts={agingAlerts}
            collectionLogs={collectionLogs}
            onSubmitNaturalQuery={handleSubmitNaturalQuery}
            onRandomPick={handleRandomPick}
            onOpenExploreWithPreset={handleOpenExploreWithPreset}
            onOpenAging={() => setActiveTab('aging')}
            onSelectWebtoon={setSelectedItem}
          />
        )}

        {activeTab === 'explore' && (
          <div className="space-y-6">
            <ExploreFilterBar
              prefs={prefs}
              searchQuery={searchQuery}
              totalCatalogCount={totalCatalogCount}
              resultCount={items.length}
              showResults={showExploreResults}
              onSearchChange={setSearchQuery}
              onChangePrefs={setPrefs}
              onReset={handleResetFilters}
              onSaveSnapshot={handleSaveSnapshot}
            />

            <section className="w-full">
              {loading ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-80 animate-pulse rounded-xl border border-[#dce3dc] bg-white"
                    />
                  ))}
                </div>
              ) : !showExploreResults ? (
                <div className="rounded-xl border border-[#dce3dc] bg-white p-12 text-center">
                  <h2 className="text-base font-semibold text-[#202c27]">
                    검색어 또는 필터 조건을 선택해 주세요
                  </h2>
                  <p className="mt-1.5 text-sm text-[#52635c]">
                    상단 검색창에 작품명·작가·키워드를 입력하거나 장르, 회차, 연재 상태 조건을 선택하면 조건에 맞는 무료 웹툰이 표시됩니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => setExploreActivated(true)}
                    className="mt-5 rounded-lg border border-[#dce3dc] bg-white px-5 py-2 text-xs font-semibold text-[#202c27] transition-colors hover:border-[#176a4c] hover:text-[#176a4c]"
                  >
                    전체 무료 작품 보기
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-xl border border-[#dce3dc] bg-white p-12 text-center">
                  <h2 className="text-base font-semibold text-[#202c27]">
                    선택한 조건에 일치하는 작품이 없습니다
                  </h2>
                  <p className="mt-1 text-sm text-[#52635c]">
                    장르나 회차 조건, 숨은 작품 필터 범위를 조금 넓혀 다시 탐색해 보세요.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-5 rounded-lg bg-[#176a4c] px-5 py-2 text-xs font-semibold text-white hover:bg-[#12563d]"
                  >
                    전체 조건 초기화
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {visibleItems.map((item) => (
                      <WebtoonCard
                        key={item.id}
                        item={item}
                        onSelect={setSelectedItem}
                        onUpdateInteraction={handleUpdateInteraction}
                      />
                    ))}
                  </div>

                  {visibleCount < items.length && (
                    <div className="flex justify-center pt-6">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        className="rounded-lg border border-[#dce3dc] bg-white px-6 py-2.5 text-xs font-semibold text-[#202c27] transition-colors hover:border-[#176a4c] hover:text-[#176a4c]"
                      >
                        더 보기 (남은 {items.length - visibleCount}편)
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {activeTab === 'aging' && (
          <AgingView
            alerts={agingAlerts}
            allItems={catalogItems.length > 0 ? catalogItems : items}
            onSelectWebtoon={setSelectedItem}
            onUpdateInteraction={handleUpdateInteraction}
            onGoExplore={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'analytics' && analytics && (
          <AnalyticsView
            analytics={analytics}
            onApplyKeywordFilter={handleApplyKeywordFromAnalytics}
            onGoExplore={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'data' && (
          <DataManagementView
            items={catalogItems.length > 0 ? catalogItems : items}
            totalCatalogCount={totalCatalogCount}
            collectionLogs={collectionLogs}
            onRefreshSuccess={loadBootstrap}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-[#dce3dc] bg-white py-6 text-center text-xs text-[#52635c]">
        툰픽 (TOON PICK) · 작품 탐색 및 개인 맞춤형 추천 서비스
      </footer>

      <WebtoonDetailModal
        item={selectedItem}
        allItems={catalogItems.length > 0 ? catalogItems : items}
        onClose={() => setSelectedItem(null)}
        onSelectOther={setSelectedItem}
        onUpdateInteraction={handleUpdateInteraction}
      />

      <RandomPickModal
        item={randomItem}
        onClose={() => setRandomItem(null)}
        onReroll={handleRandomPick}
        onOpenDetail={setSelectedItem}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#202c27] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
