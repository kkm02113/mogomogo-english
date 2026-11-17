'use client';
import { useEffect } from 'react';

export function useReviewKeyboard({
  next,
  previous,
  edit,
  review,
  regenerate,
  busy,
}: {
  next: () => void;
  previous: () => void;
  edit: () => void;
  review: () => void;
  regenerate: () => void;
  busy: boolean;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        busy ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]'))
        return;
      if (
        [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].some(
          (el) => el.getBoundingClientRect().height,
        )
      )
        return;
      const key = event.key.toLowerCase();
      if (key === ' ' && target?.closest('button,a,[role="checkbox"],[role="tab"]')) return;
      const action =
        key === 'j'
          ? next
          : key === 'k'
            ? previous
            : key === 'e'
              ? edit
              : key === 'r'
                ? regenerate
                : key === ' '
                  ? review
                  : null;
      if (action) {
        event.preventDefault();
        action();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [next, previous, edit, review, regenerate, busy]);
}
