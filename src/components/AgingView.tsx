import { Bell, CheckCircle2, Clock } from 'lucide-react';
import type { AgingAlert, RecommendedWebtoon, UserInteraction } from '../types/webtoon.ts';
import { WebtoonThumb } from './WebtoonThumb.tsx';

interface AgingViewProps {
  alerts: AgingAlert[];
  allItems: RecommendedWebtoon[];
  onSelectWebtoon: (item: RecommendedWebtoon) => void;
  onUpdateInteraction: (
    webtoonId: string,
    patch: Partial<Omit<UserInteraction, 'webtoonId' | 'updatedAt'>>
  ) => void;
  onGoExplore: () => void;
}

const TARGET_PRESETS = [30, 50, 100, 150];

export function AgingView({
  alerts,
  allItems,
  onSelectWebtoon,
  onUpdateInteraction,
  onGoExplore,
}: AgingViewProps) {
  const readyAlerts = alerts.filter((a) => a.reachedTarget || a.completedAlert);
  const waitingAlerts = alerts.filter((a) => !a.reachedTarget && !a.completedAlert);

  function openDetail(id: string) {
    const found = allItems.find((i) => i.id === id);
    if (found) onSelectWebtoon(found);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#dce3dc] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-[#202c27] text-balance">
            숙성 보관함 · 목표 회차 알림
          </h1>
          <p className="mt-1 text-sm text-[#52635c]">
            신작이나 연재작을 원하는 회차까지 묵혀두고, 목표 회차 도달 또는 완결 시 바로 확인할 수 있습니다.
          </p>
        </div>
        <div className="flex items-center gap-6 text-sm font-mono-num">
          <div>
            <span className="text-xs text-[#52635c]">정주행 가능 알림</span>
            <p className="text-lg font-bold text-[#176a4c]">{readyAlerts.length}편</p>
          </div>
          <div>
            <span className="text-xs text-[#52635c]">묵혀두는 중</span>
            <p className="text-lg font-bold text-[#202c27]">{waitingAlerts.length}편</p>
          </div>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-xl border border-[#dce3dc] bg-white p-12 text-center">
          <Clock className="mx-auto h-8 w-8 text-[#52635c]" />
          <h2 className="mt-3 text-base font-semibold text-[#202c27]">
            아직 묵혀두기 중인 작품이 없습니다
          </h2>
          <p className="mt-1 text-sm text-[#52635c]">
            작품 탐색 카드에서 &lsquo;묵히기&rsquo;를 누르거나 상세 화면에서 목표 회차를 설정해 보세요.
          </p>
          <button
            type="button"
            onClick={onGoExplore}
            className="mt-5 rounded-lg bg-[#176a4c] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#12563d]"
          >
            작품 탐색으로 이동
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Ready Alerts */}
          {readyAlerts.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#176a4c]" />
                <h2 className="text-base font-semibold text-[#202c27]">
                  정주행 조건 도달 알림 ({readyAlerts.length}편)
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {readyAlerts.map((alert) => {
                  const target = alert.interaction.targetEpisodes ?? 50;
                  return (
                    <div
                      key={alert.webtoon.id}
                      className="flex gap-4 rounded-xl border border-[#176a4c]/40 bg-white p-4"
                    >
                      <button
                        type="button"
                        onClick={() => openDetail(alert.webtoon.id)}
                        className="aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-lg bg-[#eef2ec]"
                      >
                        <WebtoonThumb
                          thumbnail={alert.webtoon.thumbnail}
                          title={alert.webtoon.title}
                          genre={alert.webtoon.genre}
                          className="h-full w-full"
                        />
                      </button>
                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-medium text-[#176a4c]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {alert.completedAlert ? '완결됨' : `목표 ${target}화 도달`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{alert.webtoon.genre}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openDetail(alert.webtoon.id)}
                            className="mt-1 text-left text-base font-semibold text-[#202c27] hover:text-[#176a4c]"
                          >
                            {alert.webtoon.title}
                          </button>
                          <p className="mt-1 text-xs font-mono-num text-[#52635c]">
                            현재 {alert.webtoon.episodes ?? '미확인'}화 / 목표 {target}화
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateInteraction(alert.webtoon.id, {
                                readingStatus: '정주행 중',
                                watched: true,
                              })
                            }
                            className="rounded-md bg-[#176a4c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#12563d] whitespace-nowrap shrink-0"
                          >
                            정주행 시작
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateInteraction(alert.webtoon.id, {
                                targetEpisodes: (alert.webtoon.episodes ?? 50) + 30,
                              })
                            }
                            className="rounded-md bg-[#f4f6f3] px-3 py-1.5 text-xs font-medium text-[#202c27] hover:bg-[#e1efe6] whitespace-nowrap shrink-0"
                          >
                            +30화 더 묵히기
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Waiting List */}
          {waitingAlerts.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-[#202c27]">
                회차 축적 대기 중 ({waitingAlerts.length}편)
              </h2>
              <div className="overflow-hidden rounded-xl border border-[#dce3dc] bg-white">
                <div className="divide-y divide-[#eef2ec]">
                  {waitingAlerts.map((alert) => {
                    const target = alert.interaction.targetEpisodes ?? 50;
                    const current = alert.webtoon.episodes ?? 0;
                    return (
                      <div
                        key={alert.webtoon.id}
                        className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-3.5">
                          <button
                            type="button"
                            onClick={() => openDetail(alert.webtoon.id)}
                            className="aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md bg-[#eef2ec]"
                          >
                            <WebtoonThumb
                              thumbnail={alert.webtoon.thumbnail}
                              title={alert.webtoon.title}
                              genre={alert.webtoon.genre}
                              className="h-full w-full"
                            />
                          </button>
                          <div>
                            <button
                              type="button"
                              onClick={() => openDetail(alert.webtoon.id)}
                              className="text-left text-sm font-semibold text-[#202c27] hover:text-[#176a4c]"
                            >
                              {alert.webtoon.title}
                            </button>
                            <p className="mt-0.5 text-xs text-[#52635c]">
                              {alert.webtoon.genre} · {alert.webtoon.author} · {alert.webtoon.status}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-start gap-2 sm:items-end">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-36 overflow-hidden rounded-full bg-[#eef2ec]">
                              <div
                                className="h-full bg-[#176a4c] transition-all"
                                style={{ width: `${alert.progressPercent}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono-num text-[#202c27]">
                              {current} / {target}화 ({alert.progressPercent}%)
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            {TARGET_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  onUpdateInteraction(alert.webtoon.id, {
                                    targetEpisodes: preset,
                                  })
                                }
                                className={`rounded px-2 py-1 text-[11px] font-mono-num whitespace-nowrap shrink-0 ${
                                  target === preset
                                    ? 'bg-[#e1efe6] font-semibold text-[#176a4c]'
                                    : 'bg-[#f4f6f3] text-[#52635c] hover:text-[#202c27]'
                                }`}
                              >
                                {preset}화
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateInteraction(alert.webtoon.id, {
                                  readingStatus: '미감상',
                                  targetEpisodes: null,
                                })
                              }
                              className="ml-1 rounded px-2 py-1 text-[11px] text-[#52635c] hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                            >
                              해제
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
