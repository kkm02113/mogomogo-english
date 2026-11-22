'use client';
import { useMemo, useState } from 'react';
import { ArrowLeft, Download, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PdfPages } from '@/components/pdf-pages';
import { PrintOptions, type PrintOptionsValue } from '@/components/print-options';
import { canExport, toExamV2, toExamView, type Exam } from '@/lib/exam';
import { defaultLayoutProfile } from '@/lib/render/defaults';
import { neutralPrintTextSchema } from '@/lib/render/profile';
import { printPrefsSchema } from '@/lib/review/state';
import { useWorkspace } from '@/components/workspace/workspace-provider';
import { useAccount } from '@/components/workspace/account-provider';
import { usePrintPdf } from './use-print-pdf';
import { SavedLayoutPicker } from './saved-layout-picker';
import { useSavedLayouts } from '@/components/layouts/layout-client';
import type { SavedLayout } from '@/lib/format-import/layout-workspace';

export function PrintScreen({ exam }: { exam: Exam }) {
  const { setPreview } = useWorkspace();
  if (!canExport(exam))
    return (
      <section className="empty-state">
        <h1>출력 전 검토가 필요합니다.</h1>
        <p>모든 문항의 검토와 경고 확인을 마친 뒤 출력할 수 있습니다.</p>
        <Button data-primary onClick={() => setPreview(false)}>
          문항 검토로 돌아가기
        </Button>
      </section>
    );
  return <ReadyPrintScreen key={exam.id} exam={exam} />;
}

function ReadyPrintScreen({ exam }: { exam: Exam }) {
  const { ui, setPrintPrefs, setPreview, setExam } = useWorkspace();
  const { accountEpoch, signedIn, preview } = useAccount();
  const [layoutsOpen, setLayoutsOpen] = useState(false);
  const [defaults] = useState(() => {
    const { settings } = toExamV2(exam);
    return { settings, profile: defaultLayoutProfile(settings), variant: 'student' as const };
  });
  const prefs = ui.print[exam.id] || defaults;
  const { variant } = prefs;
  const layoutId = prefs.settings.layoutProfileId;
  const layouts = useSavedLayouts(layoutsOpen || !!layoutId);
  const selected = layouts.layouts.find(({ id }) => id === layoutId);
  const options = useMemo(() => {
    const profile = selected?.profile;
    if (!profile) return { settings: prefs.settings, profile: prefs.profile };
    return {
      settings: {
        ...prefs.settings,
        layoutProfileId: preview ? undefined : prefs.settings.layoutProfileId,
        columns: profile.columns.count,
        showPoints: profile.points.format !== 'none',
      },
      profile,
    };
  }, [prefs.settings, prefs.profile, selected?.profile, preview]);
  const error = !neutralPrintTextSchema.safeParse(options.settings.academyName).success
    ? '학원명은 공식 기관 명칭 대신 직접 정한 이름을 입력해 주세요.'
    : !printPrefsSchema.safeParse(prefs).success
      ? '인쇄 설정의 빈 항목과 선택 값을 확인해 주세요.'
      : layoutId && !selected && !layouts.loading
        ? '저장한 양식을 불러올 수 없습니다. 양식을 다시 불러오거나 기본 양식을 선택해 주세요.'
        : '';
  const pdf = usePrintPdf(
    exam,
    options,
    variant,
    () => accountEpoch.current,
    !error && (!layoutId || !!selected),
  );
  const printError = error || pdf.current?.error;
  const loading = !printError && !pdf.current?.ready;
  function update(value: typeof prefs) {
    pdf.invalidate();
    setPrintPrefs(exam.id, value);
  }
  function choose(layout?: SavedLayout) {
    const examV2 = toExamV2(exam);
    update({ ...prefs, settings: { ...prefs.settings, layoutProfileId: layout?.id } });
    setExam(
      toExamView({ ...examV2, settings: { ...examV2.settings, layoutProfileId: layout?.id } }),
    );
  }
  function changePrintOptions(value: PrintOptionsValue) {
    if (!layoutId) return update({ ...value, variant });
    const { academyName, grade, round } = value.settings;
    update({ ...prefs, settings: { ...prefs.settings, academyName, grade, round } });
  }
  return (
    <section className="print-screen" role="region" aria-label="출력 미리보기">
      <button className="back-link" aria-label="미리보기 닫기" onClick={() => setPreview(false)}>
        <ArrowLeft size={17} />
        문항 검토로 돌아가기
      </button>
      <header className="print-heading">
        <div>
          <p className="eyebrow">검토 완료 · 출력</p>
          <h1>출력 미리보기</h1>
          <p>{exam.title} · 화면에 표시한 PDF를 그대로 다운로드합니다.</p>
        </div>
        <div className="workspace-action-dock print-download-dock">
          {(loading || printError) && (
            <p
              className="workspace-action-hint"
              id="print-download-status"
              role={printError ? 'alert' : 'status'}
            >
              {printError || 'PDF 미리보기를 준비하고 있습니다.'}
            </p>
          )}
          <Button
            data-primary
            disabled={!!printError || !pdf.current?.ready}
            aria-busy={loading}
            aria-describedby={loading || printError ? 'print-download-status' : undefined}
            onClick={pdf.download}
          >
            {loading ? (
              <LoaderCircle className="spin" size={18} aria-hidden="true" />
            ) : (
              <Download size={18} aria-hidden="true" />
            )}
            PDF 다운로드
          </Button>
        </div>
      </header>
      <Tabs
        value={variant}
        onValueChange={(value) => update({ ...prefs, variant: value as typeof variant })}
      >
        <TabsList>
          <TabsTrigger value="student">학생용 시험지</TabsTrigger>
          <TabsTrigger value="answer-key">빠른 정답표</TabsTrigger>
          <TabsTrigger value="teacher">정답·해설</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="print-layout">
        <div className="print-pages-panel">
          <div className="pdf-scroll" aria-busy={loading}>
            {printError ? (
              <div className="print-preview-unavailable">
                {error ? (
                  <p>인쇄 설정을 확인하면 미리보기가 다시 표시됩니다.</p>
                ) : (
                  <Button variant="outline" onClick={pdf.retry}>
                    다시 시도
                  </Button>
                )}
              </div>
            ) : (
              pdf.current?.bytes && (
                <PdfPages
                  key={`${pdf.key}/${pdf.zoom}`}
                  bytes={pdf.current.bytes}
                  zoom={pdf.zoom}
                  onReady={() => pdf.updateReady(true)}
                  onError={() => pdf.updateReady(false)}
                />
              )
            )}
          </div>
        </div>
        <aside className="print-sidebar" aria-label="출력 설정">
          {(signedIn || layoutId) && (
            <SavedLayoutPicker
              value={layoutId}
              setOpen={setLayoutsOpen}
              choose={choose}
              {...layouts}
            />
          )}
          <PrintOptions
            value={options}
            layoutLocked={!!layoutId}
            savedPage={selected?.profile.page}
            onChange={changePrintOptions}
          />
          <label className="preview-zoom">
            화면 배율
            <select
              aria-label="화면 배율"
              value={pdf.zoom}
              onChange={(event) => pdf.setZoom(Number(event.target.value))}
            >
              <option value={1}>페이지 너비에 맞춤</option>
              <option value={1.5}>150%</option>
              <option value={2}>200%</option>
            </select>
          </label>
          <Button variant="outline" disabled>
            DOCX 내보내기 · 준비 중
          </Button>
          <p className="review-help">
            출력 설정은 브라우저 초안에 보관합니다. 저장한 양식 선택은 시험지 초안에 반영됩니다.
          </p>
        </aside>
      </div>
    </section>
  );
}
