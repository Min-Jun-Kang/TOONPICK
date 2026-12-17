import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { isGasEnvironment } from '../lib/apiClient.ts';

interface WebtoonThumbProps {
  thumbnail: string;
  title: string;
  genre: string;
  className?: string;
}

export function WebtoonThumb({ thumbnail, title, genre, className = '' }: WebtoonThumbProps) {
  const [failed, setFailed] = useState(false);

  const hasHttps = Boolean(thumbnail && thumbnail.startsWith('https://'));
  const src = !hasHttps
    ? ''
    : isGasEnvironment()
      ? thumbnail
      : `/api/thumb?url=${encodeURIComponent(thumbnail)}`;

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#e1efe6] via-[#edf3ee] to-[#dbe5de] p-4 text-center ${className}`}
        role="img"
        aria-label={`${title} 썸네일 대체 이미지`}
      >
        <BookOpen className="mb-2 h-6 w-6 text-[#176a4c]/70" strokeWidth={1.75} />
        <p className="line-clamp-2 text-xs font-semibold text-[#202c27]">{title}</p>
        <span className="mt-1 text-[11px] text-[#52635c]">{genre}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${title} 썸네일`}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
