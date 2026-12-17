import type { TasteAnalytics } from '../types/webtoon.ts';

interface AnalyticsViewProps {
  analytics: TasteAnalytics;
  onApplyKeywordFilter: (keyword: string) => void;
  onGoExplore: () => void;
}

export function AnalyticsView({
  analytics,
  onApplyKeywordFilter,
  onGoExplore,
}: AnalyticsViewProps) {
  const maxGenreScore = Math.max(1, ...analytics.topGenres.map((g) => g.score));
  const hasFeedback = analytics.likedCount > 0 || analytics.bookmarkedCount > 0;

  return (
    <div className="space-y-8">
      <div className="border-b border-[#dce3dc] pb-5">
        <h1 className="text-2xl font-bold text-[#202c27] text-balance">
          개인 취향 분석 대시보드
        </h1>
        <p className="mt-1 text-sm text-[#52635c]">
          찜, 좋아요, 감상 상태 데이터를 기반으로 학습된 선호 장르와 핵심 키워드 분포를 확인합니다.
        </p>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs font-medium text-[#52635c]">데이터베이스 작품 수</span>
          <p className="mt-2 text-2xl font-bold text-[#202c27] font-mono-num">
            {analytics.totalWorks.toLocaleString('ko-KR')}편
          </p>
          <span className="mt-1 block text-xs text-[#52635c]">네이버 웹툰 기준</span>
        </div>

        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs font-medium text-[#52635c]">찜 · 좋아요 학습 표본</span>
          <p className="mt-2 text-2xl font-bold text-[#176a4c] font-mono-num">
            {analytics.bookmarkedCount + analytics.likedCount}건
          </p>
          <span className="mt-1 block text-xs text-[#52635c] font-mono-num">
            찜 {analytics.bookmarkedCount} · 좋아요 {analytics.likedCount}
          </span>
        </div>

        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs font-medium text-[#52635c]">선호 작품 평균 별점</span>
          <p className="mt-2 text-2xl font-bold text-[#202c27] font-mono-num">
            {analytics.avgPreferredRating !== null
              ? analytics.avgPreferredRating.toFixed(2)
              : '표본 부족'}
          </p>
          <span className="mt-1 block text-xs text-[#52635c] font-mono-num">
            평균 회차 {analytics.avgPreferredEpisodes !== null ? `${analytics.avgPreferredEpisodes}화` : '-'}
          </span>
        </div>

        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs font-medium text-[#52635c]">감상 관리 현황</span>
          <p className="mt-2 text-2xl font-bold text-[#202c27] font-mono-num">
            {analytics.watchedCount}편 감상
          </p>
          <span className="mt-1 block text-xs text-[#52635c] font-mono-num">
            묵혀두기 {analytics.agingCount}편 · 관심없음 {analytics.dislikedCount}편
          </span>
        </div>
      </div>

      {!hasFeedback ? (
        <div className="rounded-xl border border-[#dce3dc] bg-white p-10 text-center">
          <h2 className="text-base font-semibold text-[#202c27]">
            아직 취향 학습 표본이 충분하지 않습니다
          </h2>
          <p className="mt-1 text-sm text-[#52635c]">
            작품 탐색 화면에서 마음에 드는 작품에 &lsquo;찜&rsquo; 또는 &lsquo;추천(좋아요)&rsquo;을 누르면 TF-IDF 유사도 추천과 취향 분석이 즉시 활성화됩니다.
          </p>
          <button
            type="button"
            onClick={onGoExplore}
            className="mt-5 rounded-lg bg-[#176a4c] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#12563d]"
          >
            작품 탐색하러 가기
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Common Traits & Top Genres */}
          <div className="space-y-6 rounded-xl border border-[#dce3dc] bg-white p-6">
            <div>
              <h2 className="text-base font-semibold text-[#202c27]">
                찜·좋아요 작품의 공통 특성
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-[#202c27]">
                {analytics.commonSavedTraits.map((trait, i) => (
                  <li key={i} className="border-b border-[#eef2ec] pb-2 last:border-none">
                    {trait}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#eef2ec] pt-5">
              <h3 className="text-sm font-semibold text-[#202c27]">선호 장르 가중치 분포</h3>
              <div className="mt-3 space-y-3">
                {analytics.topGenres.map((g) => (
                  <div key={g.genre} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#202c27]">{g.genre}</span>
                      <span className="font-mono-num text-[#52635c]">
                        {g.count}편 · 가중치 {g.score}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#eef2ec]">
                      <div
                        className="h-full bg-[#176a4c]"
                        style={{ width: `${Math.round((g.score / maxGenreScore) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Keywords & Status Breakdown */}
          <div className="space-y-6 rounded-xl border border-[#dce3dc] bg-white p-6">
            <div>
              <h2 className="text-base font-semibold text-[#202c27]">
                핵심 선호 키워드 (클릭 시 바로 탐색)
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {analytics.topKeywords.map((kw) => (
                  <button
                    key={kw.term}
                    type="button"
                    onClick={() => onApplyKeywordFilter(kw.term)}
                    className="rounded-md border border-[#dce3dc] bg-[#f4f6f3] px-3 py-1.5 text-xs font-medium text-[#202c27] transition-colors hover:border-[#176a4c] hover:bg-[#e1efe6] hover:text-[#176a4c] whitespace-nowrap shrink-0"
                  >
                    {kw.term}{' '}
                    <span className="ml-1 font-mono-num text-[#52635c]">{kw.weight}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#eef2ec] pt-5">
              <h3 className="text-sm font-semibold text-[#202c27]">감상 상태별 작품 분포</h3>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {analytics.statusBreakdown
                  .filter((s) => s.status !== '미감상' || s.count > 0)
                  .map((s) => (
                    <div
                      key={s.status}
                      className="flex items-center justify-between rounded-lg bg-[#f4f6f3] px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-medium text-[#202c27]">{s.status}</span>
                      <span className="font-mono-num font-semibold text-[#176a4c]">
                        {s.count}편
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recommendation History */}
      <section className="rounded-xl border border-[#dce3dc] bg-white p-6">
        <h2 className="text-base font-semibold text-[#202c27]">최근 추천 기록</h2>
        {analytics.recentHistory.length === 0 ? (
          <p className="mt-2 text-sm text-[#52635c]">
            아직 저장된 추천 이력이 없습니다. 탐색 좌측 하단의 &lsquo;현재 조건으로 추천 기록 저장&rsquo;을 눌러 기록해 보세요.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#eef2ec]">
            {analytics.recentHistory.map((h) => (
              <div
                key={h.id}
                className="flex flex-col justify-between gap-2 py-3 text-sm sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-medium text-[#202c27]">{h.querySummary}</p>
                  <p className="mt-0.5 text-xs text-[#52635c]">
                    상위 추천: {h.topTitles.join(' · ') || '결과 없음'}
                  </p>
                </div>
                <span className="text-xs font-mono-num text-[#52635c] whitespace-nowrap shrink-0">
                  {new Date(h.createdAt).toLocaleString('ko-KR')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
