'use client';

import { useCallback, useState } from 'react';
import { createMockDraft, removePassage, type MockPassage } from '@/lib/mock-exam/draft';

export function useMockDraft() {
  const [mockDraft, setMockDraft] = useState(createMockDraft);
  const activePassage = mockDraft.passages.find(
    (passage) => passage.id === mockDraft.activePassageId,
  )!;
  const patchActive = useCallback((patch: Partial<Omit<MockPassage, 'id'>>) => {
    setMockDraft((draft) => ({
      ...draft,
      passages: draft.passages.map((passage) =>
        passage.id === draft.activePassageId ? { ...passage, ...patch } : passage,
      ),
    }));
  }, []);
  const setPassage = useCallback((text: string) => patchActive({ text }), [patchActive]);
  const setPassageFile = useCallback(
    (sourceName: string) => patchActive({ sourceName }),
    [patchActive],
  );
  const setWebSources = useCallback(
    (webSources: MockPassage['webSources']) => patchActive({ webSources }),
    [patchActive],
  );
  const addMockPassage = useCallback(() => {
    setMockDraft((draft) => {
      if (draft.passages.length >= 28) return draft;
      const passage = {
        id: crypto.randomUUID(),
        label: `지문 ${draft.passages.length + 1}`,
        text: '',
        sourceName: '',
        webSources: [],
      };
      return { ...draft, activePassageId: passage.id, passages: [...draft.passages, passage] };
    });
  }, []);
  const removeMockPassage = useCallback(
    (id: string) => setMockDraft((draft) => removePassage(draft, id)),
    [],
  );
  return {
    mockDraft,
    setMockDraft,
    activePassage,
    patchActive,
    addMockPassage,
    removeMockPassage,
    passage: activePassage.text,
    setPassage,
    passageFile: activePassage.sourceName,
    setPassageFile,
    webSources: activePassage.webSources,
    setWebSources,
  };
}
