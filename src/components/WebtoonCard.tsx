import { Bookmark, Check, Clock, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { RecommendedWebtoon, UserInteraction } from '../types/webtoon.ts';
import { WebtoonThumb } from './WebtoonThumb.tsx';

interface WebtoonCardProps {
  item: RecommendedWebtoon;
  onSelect: (item: RecommendedWebtoon) => void;
  onUpdateInteraction: (
    webtoonId: string,
    patch: Partial<Omit<UserInteraction, 'webtoonId' | 'updatedAt'>>
  ) => void;
}

export function formatFans(fans: number | null): string {
  if (fans === null) return '미확인';
  if (fans >= 10000) {
    return `${(fans / 10000).toFixed(fans >= 100000 ? 0 : 1)}만`;
  }
  return fans.toLocaleString('ko-KR');
}

export function WebtoonCard({ item, onSelect, onUpdateInteraction }: WebtoonCardProps) {
  const { interaction } = item;
  const weekdayLabel =
    item.status === '완결'
      ? '완결'
      : item.weekdays.length > 0
        ? `${item.weekdays.join('·')}요웹툰`
        : item.status;

  const isAging = interaction.readingStatus === '묵혀두는 중' || interaction.targetEpisodes !== null;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-[#dce3dc] bg-white transition-colors duration-150 hover:border-[#b9c9be]">
      {/* Top Thumbnail with Measured Contrast Scrim + Title & Rating Overlay (matching 2nd reference) */}
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="relative block aspect-[16/10] w-full overflow-hidden bg-[#eef2ec] text-left focus-visible:outline-2 focus-visible:outline-[#176a4c]"
      >
        <WebtoonThumb
          thumbnail={item.thumbnail}
          title={item.title}
          genre={item.genre}
          className="h-full w-full transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

        {item.isNew && (
          <span className="absolute left-3 top-3 rounded bg-[#176a4c] px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-white">
            NEW
          </span>
        )}
        {item.minAge !== null && item.minAge >= 19 && (
          <span className="absolute right-3 top-3 rounded bg-[#202c27]/85 px-1.5 py-0.5 text-[11px] font-medium text-white">
            19세
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-3 pt-6">
          <h3 className="line-clamp-1 text-base font-bold text-white group-hover:text-[#c5e2d2]">
            {item.title}
          </h3>
          <span className="shrink-0 text-xs font-semibold text-[#6ee7b7] font-mono-num">
            ★ {item.rating !== null ? item.rating.toFixed(2) : '-'}
          </span>
        </div>
      </button>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#52635c] tabular-nums">
          <span className="font-medium text-[#202c27]">{item.author}</span>
          <span aria-hidden="true">·</span>
          <span>{item.genre}</span>
          <span aria-hidden="true">·</span>
          <span>{item.episodes !== null ? `${item.episodes}화` : '회차 미확인'}</span>
          <span aria-hidden="true">·</span>
          <span className={item.status === '완결' ? 'font-medium text-[#176a4c]' : ''}>
            {weekdayLabel}
          </span>
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#52635c]">
          {item.synopsis || item.tags.slice(0, 5).join(' · ') || '등록된 줄거리 정보가 없습니다.'}
        </p>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#52635c] font-mono-num">
          <span>관심 {formatFans(item.fans)}</span>
          {item.reasons[0] && (
            <span className="truncate font-sans font-medium text-[#176a4c]">
              {item.reasons[0]}
            </span>
          )}
        </div>

        <div className="mt-auto pt-3">
          <div className="flex items-center justify-between border-t border-[#eef2ec] pt-2.5 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateInteraction(item.id, { bookmarked: !interaction.bookmarked })
                }
                aria-pressed={interaction.bookmarked}
                title="찜하기"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  interaction.bookmarked
                    ? 'bg-[#e1efe6] text-[#176a4c]'
                    : 'text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]'
                }`}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  fill={interaction.bookmarked ? 'currentColor' : 'none'}
                />
                <span>찜</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateInteraction(item.id, {
                    liked: interaction.liked === 1 ? 0 : 1,
                  })
                }
                aria-pressed={interaction.liked === 1}
                title="좋아요 (추천 학습 반영)"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  interaction.liked === 1
                    ? 'bg-[#e1efe6] text-[#176a4c]'
                    : 'text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>추천</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateInteraction(item.id, {
                    liked: interaction.liked === -1 ? 0 : -1,
                  })
                }
                aria-pressed={interaction.liked === -1}
                title="관심없음"
                className={`inline-flex h-8 items-center rounded-md px-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  interaction.liked === -1
                    ? 'bg-red-50 text-red-700'
                    : 'text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]'
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateInteraction(item.id, {
                    readingStatus: isAging ? '미감상' : '묵혀두는 중',
                    targetEpisodes: isAging ? null : Math.max(50, (item.episodes ?? 0) + 30),
                  })
                }
                aria-pressed={isAging}
                title="목표 회차까지 묵혀두기"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isAging
                    ? 'bg-amber-50 text-amber-800'
                    : 'text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>묵히기</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateInteraction(item.id, { watched: !interaction.watched })
                }
                aria-pressed={interaction.watched}
                title="이미 본 작품 표시"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  interaction.watched
                    ? 'bg-[#202c27] text-white'
                    : 'text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>봤음</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
