'use client';

import Link from 'next/link';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { toExamView } from '@/lib/exam';
import {
  englishWordCount,
  maxPassageChars,
  maxPhotos,
  maxPhotoPassages,
} from '@/lib/school/photo-ocr';
import { generateSchoolExam, schoolQuestionCount } from '@/lib/school/photo-questions';
import { useAccount } from '../account-provider';
import { useWorkspace } from '../workspace-provider';
import { SchoolAssessmentImport } from './assessment-import';
import type { PassageDraft, PhotoSource } from './use-school-photos';

function PhotoPreview({ photo }: { photo: PhotoSource }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">원본 크게 보기</Button>
      </DialogTrigger>
      <DialogContent className="school-photo-preview" showCloseButton={false}>
        <DialogTitle>{photo.file.name}</DialogTitle>
        <DialogDescription>사진을 움직여 필요한 부분을 확인하세요.</DialogDescription>
        <div className="school-preview-image" tabIndex={0} role="region" aria-label="원본 사진">
          {/* The image stays a local object URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt={photo.file.name} />
        </div>
        <DialogClose asChild>
          <Button variant="outline">원본 닫기</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function PassageCard({
  draft,
  onEdit,
  onConfirm,
  onRemove,
  disabled,
}: {
  draft: PassageDraft;
  onEdit: (text: string) => void;
  onConfirm: (checked: boolean) => void;
  onRemove: () => void;
  disabled: boolean;
}) {
  const id = useId();
  const count = schoolQuestionCount(draft.text);
  return (
    <li className="school-passage">
      <label htmlFor={id}>지문 · {draft.label}</label>
      <textarea
        id={id}
        value={draft.text}
        rows={7}
        maxLength={maxPassageChars}
        disabled={disabled}
        onChange={(event) => onEdit(event.target.value)}
      />
      <p className="school-detail">
        {englishWordCount(draft.text)}단어 ·{' '}
        {count
          ? `기초 단답형 ${count - 1}문항, 단어 배열 1문항`
          : '온전한 영어 문장을 두 개 이상 확인해 주세요.'}
      </p>
      <div className="school-actions">
        <label className="school-check">
          <input
            type="checkbox"
            checked={draft.confirmed}
            disabled={disabled || count === 0}
            onChange={(event) => onConfirm(event.target.checked)}
          />
          이 지문을 확인했어요
        </label>
        <Button type="button" variant="outline" disabled={disabled} onClick={onRemove}>
          지문 제외
        </Button>
      </div>
    </li>
  );
}

function SchoolPhotoForm() {
  const { openExam, schoolPhotos: flow } = useWorkspace();
  const busy = flow.progress !== undefined;
  const confirmed = flow.drafts.filter((draft) => draft.confirmed);
  const questionCount = confirmed.reduce(
    (total, draft) => total + schoolQuestionCount(draft.text),
    0,
  );

  function generate() {
    if (!confirmed.length || busy) return;
    try {
      openExam(toExamView(generateSchoolExam(flow.drafts)));
    } catch {
      flow.setError('시험지를 만들지 못했습니다. 확인한 지문과 글자 수를 확인해 주세요.');
    }
  }

  return (
    <>
      <SchoolAssessmentImport disabled={busy} onOpen={(exam) => openExam(toExamView(exam))} />
      <section className="school-panel" aria-labelledby="school-photos">
        <h2 id="school-photos">시험지 사진</h2>
        <label className="school-upload">
          <span>사진 선택</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || flow.photos.length >= maxPhotos}
            onChange={(event) => {
              flow.addPhotos(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
        </label>
        <p className="school-detail">JPG·PNG·WebP, 장당 8MB 이하 · 최대 {maxPhotos}장</p>
        {!!flow.photos.length && (
          <ol className="school-photo-list">
            {flow.photos.map((photo) => (
              <li className="school-photo" key={photo.id}>
                <figure>
                  {/* The image stays a local object URL. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={photo.file.name}
                    loading="lazy"
                    style={{ transform: `rotate(${photo.rotation}deg)` }}
                  />
                </figure>
                <strong>{photo.file.name}</strong>
                <p className="school-detail">
                  회전 {photo.rotation}°{photo.message ? ` · ${photo.message}` : ''}
                </p>
                <div className="school-actions">
                  <PhotoPreview photo={photo} />
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => flow.turnPhoto(photo, -1)}
                  >
                    왼쪽 90°
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => flow.turnPhoto(photo, 1)}
                  >
                    오른쪽 90°
                  </Button>
                  <Button variant="ghost" disabled={busy} onClick={() => flow.removePhoto(photo)}>
                    사진 제외
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
        <label className="school-check">
          <input
            type="checkbox"
            checked={flow.rights}
            disabled={!flow.photos.length || busy}
            onChange={(event) => flow.setRights(event.target.checked)}
          />
          이 사진을 내신 대비 자료로 사용할 권한이 있습니다.
        </label>
        <div className="school-actions">
          <Button
            disabled={!flow.pendingCount || !flow.rights || busy}
            onClick={() => void flow.scan()}
          >
            {busy ? '지문 추출 중…' : '사진에서 지문 추출'}
          </Button>
          {busy && (
            <Button variant="outline" onClick={flow.cancelScan}>
              추출 중단
            </Button>
          )}
        </div>
        {busy && (
          <p role="status">
            사진 {flow.progress?.current}/{flow.progress?.total} 처리 중
          </p>
        )}
      </section>

      <section className="school-panel" aria-labelledby="school-passages">
        <h2 id="school-passages">출제할 지문 확인</h2>
        <p>원본과 대조해 영어 본문을 고치고 확인하면 기초 복습 예시를 만들 수 있습니다.</p>
        {!!flow.drafts.length && (
          <ol className="school-passage-list">
            {flow.drafts.map((draft) => (
              <PassageCard
                key={draft.id}
                draft={draft}
                disabled={busy}
                onEdit={(text) => flow.editDraft(draft.id, text)}
                onConfirm={(checked) => flow.confirmDraft(draft.id, checked)}
                onRemove={() => flow.removeDraft(draft.id)}
              />
            ))}
          </ol>
        )}
        <Button
          variant="outline"
          disabled={busy || flow.drafts.length >= maxPhotoPassages}
          onClick={flow.addDraft}
        >
          지문 직접 입력
        </Button>
      </section>

      <div className="workspace-action-dock school-generate">
        {flow.error && (
          <p className="workspace-action-hint" role="alert">
            {flow.error}
          </p>
        )}
        <p className="workspace-action-hint" id="school-generate-status">
          {confirmed.length
            ? `확인된 지문 ${confirmed.length}개 · ${questionCount}문항`
            : '지문을 한 개 이상 확인해 주세요.'}
        </p>
        <Button
          data-primary
          disabled={busy || !confirmed.length}
          aria-describedby="school-generate-status"
          onClick={generate}
        >
          기초 복습 예시 만들기
        </Button>
      </div>
    </>
  );
}

export function SchoolPhotoScreen() {
  const { signedIn } = useAccount();
  return (
    <div className="school-photo-screen">
      <div className="page-heading">
        <h1>내신 대비</h1>
        <p>시험지 사진을 읽거나 문항 초안을 가져와 지문·정답·채점 기준을 검토하세요.</p>
      </div>
      {signedIn ? (
        <SchoolPhotoForm />
      ) : (
        <section className="school-panel">
          <p>사진에서 지문을 추출하거나 내신 문항을 만들려면 로그인해 주세요.</p>
          <Link className="primary-link" data-primary href="/login">
            로그인
          </Link>
        </section>
      )}
      <Link className="back-link" href="/references">
        자료함 열기
      </Link>
    </div>
  );
}
