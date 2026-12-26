import React, { useEffect, useRef, useState } from 'react';
import type { TextInputProps } from 'react-native';

import { toast } from './Toast';
import { Field } from './ui';

/** A box that saves by itself, when you leave it or leave the page, so settings don't need a Save button. */
export function SavingField({
  value,
  onSave,
  required,
  check,
  hint,
  ...props
}: Omit<TextInputProps, 'value' | 'onChangeText'> & {
  label: string;
  hint?: string;
  optional?: boolean;
  value: string;
  onSave: (v: string) => void;
  /** Can't be left empty: it goes back to what it was. */
  required?: boolean;
  /** What's wrong with what's been typed, if anything. It isn't saved until it's right. */
  check?: (v: string) => string | undefined;
}) {
  const [text, setText] = useState(value);
  const [problem, setProblem] = useState<string | undefined>();
  const commit = () => {
    const next = text.trim();
    if (next === value.trim()) return;
    if (required && !next) return setText(value);
    const wrong = check?.(next);
    setProblem(wrong);
    if (wrong) return;
    onSave(next);
    toast('Saved');
  };
  // The page can be left without the box losing focus first (Back on a phone, say).
  const leaving = useRef(commit);
  useEffect(() => {
    leaving.current = commit;
  });
  useEffect(() => () => leaving.current(), []);
  return (
    <Field
      {...props}
      value={text}
      hint={hint}
      problem={problem}
      onChangeText={(v) => {
        setText(v);
        setProblem(undefined);
      }}
      onBlur={commit}
    />
  );
}
