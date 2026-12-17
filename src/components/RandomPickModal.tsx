import { Shuffle, X } from 'lucide-react';
import type { RecommendedWebtoon } from '../types/webtoon.ts';
import { formatFans } from './WebtoonCard.tsx';
import { WebtoonThumb } from './WebtoonThumb.tsx';

interface RandomPickModalProps {
  item: RecommendedWebtoon | null;
  onClose: () => void;
  onReroll: () => void;
  onOpenDetail: (item: RecommendedWebtoon) => void;
}

export function RandomPickModal({
  item,
  onClose,
  onReroll,
  onOpenDetail,
}: RandomPickModalProps) {
  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#202c27]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="random-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-[#dce3dc] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#eef2ec] px-5 py-3.5">
          <h2 id="random-modal-title" className="text-sm font-semibold text-[#202c27]">
            오늘의 랜덤 추천
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1 text-[#52635c] hover:bg-[#f4f6f3] hover:text-[#202c27]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#dce3dc] bg-[#eef2ec]">
            <WebtoonThumb
              thumbnail={item.thumbnail}
              title={item.title}
              genre={item.genre}
              className="h-full w-full"
            />
          </div>

          <div className="mt-4 space-y-1.5">
            <p className="text-xs text-[#176a4c] font-medium">
              {item.genre} · {item.status} ·{' '}
              {item.episodes !== null ? `${item.episodes}화` : '회차 미확인'}
              {item.isNew ? ' · NEW' : ''}
            </p>
            <h3 className="text-lg font-bold text-[#202c27]">{item.title}</h3>
            <p className="text-xs text-[#52635c]">
              {item.author} · 별점 {item.rating !== null ? item.rating.toFixed(2) : '미확인'} · 관심{' '}
              {formatFans(item.fans)}
            </p>
            {item.synopsis && (
              <p className="line-clamp-3 pt-1 text-xs leading-relaxed text-[#202c27]">
                {item.synopsis}
              </p>
            )}
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={onReroll}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#dce3dc] bg-[#f4f6f3] px-4 py-2 text-xs font-semibold text-[#202c27] hover:bg-[#e1efe6]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>다시 뽑기</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDetail(item);
              }}
              className="flex-1 rounded-lg bg-[#176a4c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#12563d]"
            >
              상세 보기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
