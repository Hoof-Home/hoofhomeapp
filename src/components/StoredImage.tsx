import React, { useEffect, useState } from 'react';
import { Image, type ImageProps } from 'react-native';

import { FILE_PREFIX } from '@/data/images';
import { supabase } from '@/lib/supabase';

/**
 * Shows a picture from a record. Pictures uploaded to the server are private to the yard, so each is opened with a
 * short-lived signed link, fetched once and remembered. Anything else (the demo's data URIs and file paths, the
 * sample yard's web links) is shown as it is.
 */
const HOURS = 6;
const links = new Map<string, { url: string; until: number }>();

async function signedUrl(path: string): Promise<string | undefined> {
  const hit = links.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data } = (await supabase?.storage.from('yard-files').createSignedUrl(path, HOURS * 3600)) ?? {};
  if (!data?.signedUrl) return undefined;
  links.set(path, { url: data.signedUrl, until: Date.now() + (HOURS - 1) * 3600 * 1000 });
  return data.signedUrl;
}

/** The address to show a stored picture from (undefined while it's being looked up). */
export function useFileUri(src: string | undefined): string | undefined {
  const path = src?.startsWith(FILE_PREFIX) ? src.slice(FILE_PREFIX.length) : undefined;
  const [found, setFound] = useState<{ path: string; url?: string }>();
  useEffect(() => {
    if (!path) return;
    let live = true;
    signedUrl(path).then((url) => live && setFound({ path, url }));
    return () => {
      live = false;
    };
  }, [path]);
  if (!path) return src;
  return found?.path === path ? found.url : links.get(path)?.url;
}

export function StoredImage({ uri, ...rest }: Omit<ImageProps, 'source'> & { uri: string | undefined }) {
  const url = useFileUri(uri);
  return <Image {...rest} source={url ? { uri: url } : undefined} />;
}
