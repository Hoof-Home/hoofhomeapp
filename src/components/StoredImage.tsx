import React, { useEffect, useState } from 'react';
import { Image, type ImageProps } from 'react-native';

import { FILE_PREFIX } from '@/data/images';
import { knownLink, pictureLink } from '@/data/pictureLinks';

/** The address to show a stored picture from (undefined while it's being looked up). */
export function useFileUri(src: string | undefined): string | undefined {
  const path = src?.startsWith(FILE_PREFIX) ? src.slice(FILE_PREFIX.length) : undefined;
  const [found, setFound] = useState<{ path: string; url?: string }>();
  useEffect(() => {
    if (!path) return;
    let live = true;
    pictureLink(path).then((url) => live && setFound({ path, url }));
    return () => {
      live = false;
    };
  }, [path]);
  if (!path) return src;
  return found?.path === path ? found.url : knownLink(path);
}

/** Shows a picture from a record: one kept on the server, or (in the demo) one kept on the device. */
export function StoredImage({ uri, ...rest }: Omit<ImageProps, 'source'> & { uri: string | undefined }) {
  const url = useFileUri(uri);
  return <Image {...rest} source={url ? { uri: url } : undefined} />;
}
