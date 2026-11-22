'use client';

import { useEffect, useRef, useState } from 'react';
import { openBrowserPhotoReader } from '@/lib/school/browser-photo-reader';
import { openPhotoCanvas } from '@/lib/school/photo-canvas';
import {
  maxPhotoBytes,
  maxPhotos,
  maxPhotoPassages,
  photoMimeTypes,
  recognizePhoto,
  rotations,
  type Rotation,
} from '@/lib/school/photo-ocr';
import { schoolQuestionCount, type SchoolPassage } from '@/lib/school/photo-questions';
import { useAccount } from '../account-provider';

export type PhotoSource = {
  id: string;
  file: File;
  url: string;
  rotation: Rotation;
  needsScan: boolean;
  message?: string;
};

export type PassageDraft = SchoolPassage & { sourceId?: string; label: string };

export function useSchoolPhotos() {
  const { accountEpoch, passageSession } = useAccount();
  const [photos, setPhotos] = useState<PhotoSource[]>([]);
  const [drafts, setDrafts] = useState<PassageDraft[]>([]);
  const [rights, setRights] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<{ current: number; total: number }>();
  const request = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const pending = photos.filter((photo) => photo.needsScan);

  useEffect(() => {
    const currentUrls = urls.current;
    return () => {
      request.current?.abort();
      for (const url of currentUrls) URL.revokeObjectURL(url);
      currentUrls.clear();
    };
  }, []);
  useEffect(() => {
    request.current?.abort();
  }, [passageSession]);

  function addPhotos(files: File[]) {
    if (!files.length || request.current) return;
    if (photos.length + files.length > maxPhotos) {
      setError(`한 번에 사진 ${maxPhotos}장까지 선택할 수 있습니다.`);
      return;
    }
    if (
      files.some(
        (file) =>
          !file.size ||
          file.size > maxPhotoBytes ||
          !photoMimeTypes.some((type) => type === file.type),
      )
    ) {
      setError('8MB 이하의 JPG, PNG 또는 WebP 사진을 선택해 주세요.');
      return;
    }
    const added = files.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { id: crypto.randomUUID(), file, url, rotation: 0 as const, needsScan: true };
    });
    setPhotos((previous) => [...previous, ...added]);
    setRights(false);
    setError('');
  }

  function removePhoto(photo: PhotoSource) {
    URL.revokeObjectURL(photo.url);
    urls.current.delete(photo.url);
    setPhotos((previous) => previous.filter(({ id }) => id !== photo.id));
    setDrafts((previous) => previous.filter(({ sourceId }) => sourceId !== photo.id));
  }

  function turnPhoto(photo: PhotoSource, direction: -1 | 1) {
    const rotation = rotations[(rotations.indexOf(photo.rotation) + direction + 4) % 4];
    setPhotos((previous) =>
      previous.map((item) =>
        item.id === photo.id ? { ...item, rotation, needsScan: true, message: undefined } : item,
      ),
    );
    setDrafts((previous) =>
      previous.map((draft) =>
        draft.sourceId === photo.id ? { ...draft, confirmed: false } : draft,
      ),
    );
  }

  function addDraft() {
    if (drafts.length >= maxPhotoPassages) return;
    setDrafts((previous) => [
      ...previous,
      {
        id: crypto.randomUUID(),
        text: '',
        label: '직접 입력',
        confirmed: false,
      },
    ]);
  }

  function editDraft(id: string, text: string) {
    setDrafts((previous) =>
      previous.map((draft) => (draft.id === id ? { ...draft, text, confirmed: false } : draft)),
    );
  }

  function confirmDraft(id: string, confirmed: boolean) {
    setDrafts((previous) =>
      previous.map((draft) =>
        draft.id === id
          ? { ...draft, confirmed: confirmed && schoolQuestionCount(draft.text) > 0 }
          : draft,
      ),
    );
  }

  function removeDraft(id: string) {
    setDrafts((previous) => previous.filter((draft) => draft.id !== id));
  }

  async function scan() {
    if (!rights || !pending.length || request.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const epoch = accountEpoch.current;
    const isCurrent = () => epoch === accountEpoch.current && !signal.aborted;
    request.current = controller;
    setError('');
    setProgress({ current: 1, total: pending.length });
    let nextDrafts = drafts;
    try {
      const reader = await openBrowserPhotoReader(signal);
      try {
        for (const [index, photo] of pending.entries()) {
          if (!isCurrent()) break;
          setProgress({ current: index + 1, total: pending.length });
          try {
            const canvas = await openPhotoCanvas(photo.file);
            try {
              const result = await recognizePhoto(
                photo.rotation,
                (rotation) => reader.recognize(canvas.rotate(rotation)),
                signal,
              );
              if (!isCurrent()) break;
              const otherDrafts = nextDrafts.filter((draft) => draft.sourceId !== photo.id);
              const available = maxPhotoPassages - otherDrafts.length;
              let message =
                '영어 지문을 찾지 못했습니다. 사진을 돌려 다시 시도하거나 직접 입력해 주세요.';
              if (result.passages.length && available > 0) {
                nextDrafts = [
                  ...otherDrafts,
                  ...result.passages.slice(0, available).map((text) => ({
                    id: crypto.randomUUID(),
                    sourceId: photo.id,
                    label: photo.file.name,
                    text,
                    confirmed: false,
                  })),
                ];
                setDrafts(nextDrafts);
                message =
                  result.passages.length > available
                    ? `지문 ${maxPhotoPassages}개 한도까지 가져왔습니다.`
                    : '추출 완료 · 아래에서 맞춤법과 문장을 확인해 주세요.';
              } else if (result.passages.length) {
                message = `지문을 ${maxPhotoPassages}개까지 추가할 수 있습니다.`;
              }
              setPhotos((previous) =>
                previous.map((item) =>
                  item.id === photo.id
                    ? {
                        ...item,
                        rotation: result.rotation,
                        message,
                        needsScan: !result.passages.length || available <= 0,
                      }
                    : item,
                ),
              );
            } finally {
              canvas.close();
            }
          } catch {
            if (isCurrent())
              setPhotos((previous) =>
                previous.map((item) =>
                  item.id === photo.id
                    ? {
                        ...item,
                        message:
                          '사진을 읽지 못했습니다. 더 선명한 JPG나 PNG로 다시 시도해 주세요.',
                      }
                    : item,
                ),
              );
          }
        }
      } finally {
        await reader.close();
      }
    } catch (cause) {
      if (isCurrent())
        setError(cause instanceof Error ? cause.message : '지문 추출을 시작하지 못했습니다.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setProgress(undefined);
      }
    }
  }

  function cancelScan() {
    request.current?.abort();
  }

  return {
    photos,
    drafts,
    rights,
    setRights,
    error,
    setError,
    progress,
    pendingCount: pending.length,
    scan,
    cancelScan,
    addPhotos,
    removePhoto,
    turnPhoto,
    addDraft,
    editDraft,
    confirmDraft,
    removeDraft,
  };
}
