import React, { useEffect, useRef, useState } from 'react';
import type { TextInputProps } from 'react-native';

import { toast } from './Toast';
import { Field } from './ui';

/** A box that saves by itself, when you leave it or leave the page, so settings don't need a Save button. */
export function SavingField({
  value,
  onSave,
  required,
  ...props
}: Omit<TextInputProps, 'value' | 'onChangeText'> & {
  label: string;
  hint?: string;
  optional?: boolean;
  value: string;
  onSave: (v: string) => void;
  /** Can't be left empty: it goes back to what it was. */
  required?: boolean;
}) {
  const [text, setText] = useState(value);
  const commit = () => {
    const next = text.trim();
    if (next === value.trim()) return;
    if (required && !next) return setText(value);
    onSave(next);
    toast('Saved');
  };
  // The page can be left without the box losing focus first (Back on a phone, say).
  const leaving = useRef(commit);
  useEffect(() => {
    leaving.current = commit;
  });
  useEffect(() => () => leaving.current(), []);
  return <Field {...props} value={text} onChangeText={setText} onBlur={commit} />;
}
