import { useRef, useState } from 'react';
import { Download, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { apiCollectLive, apiImportJson, apiRestoreDefault } from '../lib/apiClient.ts';
import type { CollectionLog, RecommendedWebtoon } from '../types/webtoon.ts';

interface DataManagementViewProps {
  items: RecommendedWebtoon[];
  totalCatalogCount: number;
  collectionLogs: CollectionLog[];
  onRefreshSuccess: () => Promise<void>;
}

export function DataManagementView({
  items,
  totalCatalogCount,
  collectionLogs,
  onRefreshSuccess,
}: DataManagementViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busyAction, setBusyAction] = useState<'collect' | 'import' | 'restore' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const newCount = items.filter((w) => w.isNew).length;
  const gemCount = items.filter((w) => w.isHiddenGem).length;
  const lastUpdated =
    collectionLogs[0]?.createdAt
      ? new Date(collectionLogs[0].createdAt).toLocaleString('ko-KR')
      : '확인 중';

  async function handleLiveCollect() {
    setBusyAction('collect');
    setFeedback(null);
    try {
      const data = await apiCollectLive();
      await onRefreshSuccess();
      setFeedback({
        type: 'success',
        message: `네이버 웹툰에서 ${data.fetchedCount}편을 수집했습니다 (신규 ${data.addedCount}편, 갱신 ${data.updatedCount}편).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : '수집 중 오류가 발생했습니다.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction('import');
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = await apiImportJson(parsed);
      await onRefreshSuccess();
      setFeedback({
        type: 'success',
        message: `JSON 파일에서 ${data.importedCount}편을 가져왔습니다 (신규 ${data.addedCount}편, 갱신 ${data.updatedCount}편).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : '유효한 JSON 파일이 아닙니다.',
      });
    } finally {
      setBusyAction(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleRestoreDefault() {
    setBusyAction('restore');
    setFeedback(null);
    try {
      const data = await apiRestoreDefault();
      await onRefreshSuccess();
      setFeedback({
        type: 'success',
        message: `기본 검증 카탈로그(${data.total}편)로 복원했습니다.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : '복원 중 오류가 발생했습니다.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-[#dce3dc] pb-5">
        <h1 className="text-2xl font-bold text-[#202c27] text-balance">
          데이터 수집 · 백업 및 품질 관리
        </h1>
        <p className="mt-1 text-sm text-[#52635c]">
          SQLite 데이터베이스의 웹툰 카탈로그를 최신 상태로 수집·갱신하거나 JSON 파일로 내보내고 가져올 수 있습니다.
        </p>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs text-[#52635c]">총 보유 작품</span>
          <p className="mt-2 text-2xl font-bold text-[#202c27] font-mono-num">
            {totalCatalogCount}편
          </p>
        </div>
        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs text-[#52635c]">NEW 신작 (1~15화)</span>
          <p className="mt-2 text-2xl font-bold text-[#176a4c] font-mono-num">{newCount}편</p>
        </div>
        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs text-[#52635c]">숨은 작품 (관심 5만 미만)</span>
          <p className="mt-2 text-2xl font-bold text-[#202c27] font-mono-num">{gemCount}편</p>
        </div>
        <div className="rounded-xl border border-[#dce3dc] bg-white p-5">
          <span className="text-xs text-[#52635c]">최근 갱신 시각</span>
          <p className="mt-2 text-sm font-semibold text-[#202c27] font-mono-num">{lastUpdated}</p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-[#176a4c]/30 bg-[#e1efe6] text-[#176a4c]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5">
          <div>
            <h2 className="text-base font-semibold text-[#202c27]">실시간 데이터 수집·갱신</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
              요일별 연재작, 완결작, 장르별 메타데이터(별점, 회차, 관심 독자 수, 태그, 줄거리)를 수집해 중복 없이 갱신합니다.
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleLiveCollect}
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-[#176a4c] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#12563d] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busyAction === 'collect' ? 'animate-spin' : ''}`} />
            <span>{busyAction === 'collect' ? '수집 진행 중...' : '최신 데이터 수집 실행'}</span>
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5">
          <div>
            <h2 className="text-base font-semibold text-[#202c27]">JSON 가져오기 · 내보내기</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
              현재 데이터베이스의 웹툰 목록 전체를 .json 파일로 백업(내보내기)하거나, V1(webtoon_finder.html) 및 직접 편집한 JSON 목록 파일을 업로드(가져오기)해 기존 데이터에 병합·추가합니다.
            </p>
          </div>
          <div className="mt-4 flex gap-2">
            <a
              href="/api/export"
              download="toon_pick_data.json"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#dce3dc] bg-[#f4f6f3] px-3 py-2.5 text-xs font-semibold text-[#202c27] hover:bg-[#e1efe6]"
            >
              <Download className="h-4 w-4" />
              <span>내보내기</span>
            </a>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#dce3dc] bg-white px-3 py-2.5 text-xs font-semibold text-[#202c27] hover:bg-[#f4f6f3]"
            >
              <Upload className="h-4 w-4" />
              <span>{busyAction === 'import' ? '처리 중' : '가져오기'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileImport}
              className="hidden"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#dce3dc] bg-white p-5">
          <div>
            <h2 className="text-base font-semibold text-[#202c27]">기본 데이터 복원</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52635c]">
              수집 테스트 중 데이터가 꼬였을 때 검증된 초기 카탈로그 상태로 안전하게 복원합니다. (개인 찜·감상 기록은 유지됩니다.)
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleRestoreDefault}
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-[#dce3dc] bg-white px-4 py-2.5 text-xs font-semibold text-[#202c27] hover:bg-[#f4f6f3] disabled:opacity-60"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{busyAction === 'restore' ? '복원 중...' : '기본 카탈로그 복원'}</span>
          </button>
        </div>
      </div>

      {/* Data Integrity Note */}
      <div className="rounded-xl border border-[#dce3dc] bg-white p-5 text-xs leading-relaxed text-[#52635c]">
        <p className="font-semibold text-[#202c27]">데이터 투명성 및 무료 작품 선별 원칙</p>
        <p className="mt-1">
          툰픽은 확인되지 않은 조회수·별점·회차를 임의로 생성하지 않고 null로 유지합니다. 네이버 웹툰 공개 API에서 누적 조회수 원수치가 미제공되는 경우, &lsquo;조회순&rsquo; 정렬에는 실제 공개 조회순 순위(viewRank)를 사용하고 관심 독자 수(favoriteCount)는 별도 지표로 구분해 표기합니다. 또한 24시간마다 무료(매일+) 및 완결 유료 전환 작품은 수집 단계에서 데이터에서 배제합니다.
        </p>
      </div>

      {/* Collection Logs */}
      <div className="overflow-hidden rounded-xl border border-[#dce3dc] bg-white">
        <div className="border-b border-[#eef2ec] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#202c27]">수집 · 갱신 이력</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#eef2ec] bg-[#f4f6f3]/70 text-[#52635c]">
              <tr>
                <th className="px-5 py-2.5 font-medium">출처</th>
                <th className="px-5 py-2.5 font-medium text-right">조회 건수</th>
                <th className="px-5 py-2.5 font-medium text-right">신규 추가</th>
                <th className="px-5 py-2.5 font-medium text-right">기존 갱신</th>
                <th className="px-5 py-2.5 font-medium">상태</th>
                <th className="px-5 py-2.5 font-medium text-right">실행 시각</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2ec]">
              {collectionLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#f4f6f3]/50">
                  <td className="px-5 py-2.5 font-medium text-[#202c27]">{log.source}</td>
                  <td className="px-5 py-2.5 text-right font-mono-num">{log.fetchedCount}</td>
                  <td className="px-5 py-2.5 text-right font-mono-num text-[#176a4c]">
                    {log.addedCount}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono-num">{log.updatedCount}</td>
                  <td className="px-5 py-2.5 text-[#52635c]">{log.status}</td>
                  <td className="px-5 py-2.5 text-right font-mono-num text-[#52635c]">
                    {new Date(log.createdAt).toLocaleString('ko-KR')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
