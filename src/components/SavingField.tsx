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
  // What's been typed and not saved yet. Otherwise it shows what's saved, even if that's changed on another device.
  const [typed, setTyped] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();
  const commit = () => {
    if (typed === undefined) return;
    const next = typed.trim();
    const nothing = next === value.trim() || (required && !next);
    const wrong = nothing ? undefined : check?.(next);
    setProblem(wrong);
    if (wrong) return;
    setTyped(undefined);
    if (nothing) return;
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
      value={typed ?? value}
      hint={hint}
      problem={problem}
      onChangeText={(v) => {
        setTyped(v);
        setProblem(undefined);
      }}
      onBlur={commit}
    />
  );
}
