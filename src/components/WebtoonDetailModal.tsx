import { useEffect, useState } from 'react';
import { Bookmark, Check, Clock, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { apiGetSimilar } from '../lib/apiClient.ts';
import type {
  ReadingStatus,
  RecommendedWebtoon,
  UserInteraction,
  Webtoon,
} from '../types/webtoon.ts';
import { formatFans } from './WebtoonCard.tsx';
import { WebtoonThumb } from './WebtoonThumb.tsx';

interface WebtoonDetailModalProps {
  item: RecommendedWebtoon | null;
  allItems: RecommendedWebtoon[];
  onClose: () => void;
  onSelectOther: (item: RecommendedWebtoon) => void;
  onUpdateInteraction: (
    webtoonId: string,
    patch: Partial<Omit<UserInteraction, 'webtoonId' | 'updatedAt'>>
  ) => void;
}

interface SimilarItem {
  webtoon: Webtoon;
  similarity: number;
  sharedTags: string[];
}

const READING_STATUSES: ReadingStatus[] = ['미감상', '묵혀두는 중', '정주행 중', '완독'];

export function WebtoonDetailModal({
  item,
  allItems,
  onClose,
  onSelectOther,
  onUpdateInteraction,
}: WebtoonDetailModalProps) {
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [targetInput, setTargetInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');

  useEffect(() => {
    if (!item) return;
    setTargetInput(
      item.interaction.targetEpisodes !== null ? String(item.interaction.targetEpisodes) : ''
    );
    setNoteInput(item.interaction.note || '');
    setLoadingSimilar(true);
    apiGetSimilar(item.id)
      .then((res) => setSimilar(res))
      .catch(() => setSimilar([]))
      .finally(() => setLoadingSimilar(false));
  }, [item?.id]);

  if (!item) return null;

  const { interaction } = item;
  const ageText =
    item.minAge === null
      ? '연령 미확인'
      : item.minAge === 0
        ? '전체연령가'
        : `${item.minAge}세 이용가`;

  function handleSaveAgingAndNote() {
    if (!item) return;
    const parsedTarget = targetInput.trim() ? Math.max(1, Number(targetInput)) : null;
    onUpdateInteraction(item.id, {
      targetEpisodes: Number.isFinite(parsedTarget) ? parsedTarget : null,
      readingStatus:
        parsedTarget !== null && interaction.readingStatus === '미감상'
          ? '묵혀두는 중'
          : interaction.readingStatus,
      note: noteInput.trim(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#202c27]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#dce3dc] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#eef2ec] bg-white px-6 py-4">
          <div className="flex items-center gap-2 text-xs text-[#52635c] tabular-nums">
            <span className="font-semibold text-[#176a4c]">{item.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{item.status}</span>
            {item.isNew && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#176a4c]">NEW</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{ageText}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Top Overview */}
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg border border-[#dce3dc] bg-[#eef2ec] sm:w-56">
              <WebtoonThumb
                thumbnail={item.thumbnail}
                title={item.title}
                genre={item.genre}
                className="h-full w-full"
              />
            </div>

            <div className="flex-1 space-y-3">
              <div>
                <h2 id="detail-modal-title" className="text-xl font-bold text-[#202c27] text-balance">
                  {item.title}
                </h2>
                <p className="mt-1 text-sm text-[#52635c]">{item.author}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 border-y border-[#eef2ec] py-3 text-xs sm:grid-cols-4 font-mono-num">
                <div>
                  <span className="block text-[#52635c]">별점</span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#202c27]">
                    {item.rating !== null ? item.rating.toFixed(2) : '미확인'}
                  </span>
                </div>
                <div>
                  <span className="block text-[#52635c]">총 회차</span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#202c27]">
                    {item.episodes !== null ? `${item.episodes}화` : '미확인'}
                  </span>
                </div>
                <div>
                  <span className="block text-[#52635c]">관심 독자</span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#202c27]">
                    {formatFans(item.fans)}
                  </span>
                </div>
                <div>
                  <span className="block text-[#52635c]">공개 조회순위</span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#202c27]">
                    {item.viewRank !== null ? `${item.viewRank}위` : '미확인'}
                  </span>
                </div>
              </div>

              {item.reasons.length > 0 && (
                <div className="text-xs text-[#176a4c]">
                  <span className="font-semibold">추천 사유: </span>
                  <span>{item.reasons.join(' · ')}</span>
                </div>
              )}

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInteraction(item.id, { bookmarked: !interaction.bookmarked })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    interaction.bookmarked
                      ? 'border-[#176a4c] bg-[#e1efe6] text-[#176a4c]'
                      : 'border-[#dce3dc] bg-white text-[#202c27] hover:bg-[#f4f6f3]'
                  }`}
                >
                  <Bookmark
                    className="h-3.5 w-3.5"
                    fill={interaction.bookmarked ? 'currentColor' : 'none'}
                  />
                  <span>{interaction.bookmarked ? '찜 완료' : '찜하기'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateInteraction(item.id, {
                      liked: interaction.liked === 1 ? 0 : 1,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    interaction.liked === 1
                      ? 'border-[#176a4c] bg-[#176a4c] text-white'
                      : 'border-[#dce3dc] bg-white text-[#202c27] hover:bg-[#f4f6f3]'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span>좋아요</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateInteraction(item.id, {
                      liked: interaction.liked === -1 ? 0 : -1,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    interaction.liked === -1
                      ? 'border-red-300 bg-red-50 text-red-700'
                      : 'border-[#dce3dc] bg-white text-[#52635c] hover:bg-[#f4f6f3]'
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  <span>관심없음</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateInteraction(item.id, { watched: !interaction.watched })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    interaction.watched
                      ? 'border-[#202c27] bg-[#202c27] text-white'
                      : 'border-[#dce3dc] bg-white text-[#202c27] hover:bg-[#f4f6f3]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{interaction.watched ? '이미 본 작품' : '봤음 표시'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Synopsis & Tags */}
          <div className="space-y-2 border-t border-[#eef2ec] pt-4">
            <h3 className="text-sm font-semibold text-[#202c27]">작품 소개</h3>
            <p className="text-sm leading-relaxed text-[#202c27]">
              {item.synopsis || '등록된 줄거리 정보가 없습니다.'}
            </p>
            {item.tags.length > 0 && (
              <p className="pt-1 text-xs text-[#52635c]">
                태그: {item.tags.join(' · ')}
              </p>
            )}
          </div>

          {/* Reading Status & Aging Target */}
          <div className="space-y-3 border-t border-[#eef2ec] pt-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#176a4c]" />
              <h3 className="text-sm font-semibold text-[#202c27]">감상 상태 · 묵혀두기 설정</h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {READING_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onUpdateInteraction(item.id, { readingStatus: st })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    interaction.readingStatus === st
                      ? 'bg-[#176a4c] text-white'
                      : 'bg-[#f4f6f3] text-[#202c27] hover:bg-[#e1efe6]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="detail-target-ep" className="block text-xs text-[#52635c]">
                  목표 묵혀두기 회차 (예: 50화)
                </label>
                <input
                  id="detail-target-ep"
                  type="number"
                  min={1}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="예: 50"
                  className="mt-1 w-full rounded-lg border border-[#dce3dc] bg-[#f4f6f3]/60 px-3 py-1.5 text-sm font-mono-num text-[#202c27] focus:border-[#176a4c] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="detail-note" className="block text-xs text-[#52635c]">
                  개인 감상 메모
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="detail-note"
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="기억해 둘 포인트나 정주행 메모"
                    className="w-full rounded-lg border border-[#dce3dc] bg-[#f4f6f3]/60 px-3 py-1.5 text-sm text-[#202c27] focus:border-[#176a4c] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAgingAndNote}
                    className="rounded-lg bg-[#176a4c] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#12563d] whitespace-nowrap shrink-0"
                  >
                    저장
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* V3 Similar Works (TF-IDF Cosine Similarity) */}
          <div className="space-y-3 border-t border-[#eef2ec] pt-4">
            <h3 className="text-sm font-semibold text-[#202c27]">
              줄거리·태그 유사도 기반 비슷한 작품
            </h3>
            {loadingSimilar ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-32 animate-pulse rounded-lg bg-[#eef2ec]" />
                ))}
              </div>
            ) : similar.length === 0 ? (
              <p className="text-xs text-[#52635c]">유사 작품 정보를 찾지 못했습니다.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {similar.map((sim) => {
                  const matchedItem = allItems.find((a) => a.id === sim.webtoon.id);
                  return (
                    <button
                      key={sim.webtoon.id}
                      type="button"
                      onClick={() => {
                        if (matchedItem) onSelectOther(matchedItem);
                      }}
                      className="flex flex-col overflow-hidden rounded-lg border border-[#dce3dc] bg-[#f4f6f3]/40 text-left transition-colors hover:border-[#176a4c]"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-[#eef2ec]">
                        <WebtoonThumb
                          thumbnail={sim.webtoon.thumbnail}
                          title={sim.webtoon.title}
                          genre={sim.webtoon.genre}
                          className="h-full w-full"
                        />
                      </div>
                      <div className="p-2.5">
                        <p className="line-clamp-1 text-xs font-semibold text-[#202c27]">
                          {sim.webtoon.title}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono-num text-[#176a4c]">
                          유사도 {sim.similarity}% · {sim.webtoon.genre}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
