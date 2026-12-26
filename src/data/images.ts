import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { toast } from '@/components/Toast';

/**
 * Lets the person take a photo or choose one (passport pages, vaccination cards, the horse itself).
 *
 * With the server, the picture is uploaded to the yard's private folder and the record keeps a reference to it,
 * written `hh-file:<path>`; <StoredImage> turns that back into something to show. In the demo, the picture stays on
 * the device: on the web as a data URI (so it survives a reload), in the apps as the file's path.
 *
 * A photo straight off a phone is several megabytes, and everyone who opens the horse list would download it. So it's
 * made smaller first: the apps' picker does it with `quality`, and on the web it's redrawn here.
 */

export const FILE_PREFIX = 'hh-file:';

type Uploader = (bytes: Uint8Array, mime: string) => Promise<string>;
let uploader: Uploader | undefined;

/** Set by the server store while a yard is open: uploads a picture and returns where it was put. */
export function setUploader(u: Uploader | undefined) {
  uploader = u;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 to bytes, without relying on atob or Buffer (not everywhere React Native runs). */
export function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let n = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]);
    const b = B64.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : -1;
    out[n++] = (a << 2) | (b >> 4);
    if (c >= 0) out[n++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) out[n++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, n);
}

type Kept = {
  /** The most pixels to keep along the longest side. */
  longest?: number;
  /** Keep see-through parts see-through (a logo). */
  clear?: boolean;
};
/** Sharp enough to read a passport page. */
const READABLE = 1600;
/** A horse's photo, which is only ever shown small. */
export const SMALL: Kept = { longest: 800 };
export const LOGO: Kept = { longest: 512, clear: true };

/** Web only: redraws a picture no bigger than it needs to be. Undefined if the browser can't open that kind of file. */
function shrink(uri: string, { longest = READABLE, clear }: Kept): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = document.createElement('img');
    img.onerror = () => resolve(undefined);
    img.onload = () => {
      // Some drawings (SVG) don't say how big they are.
      const w = img.naturalWidth || longest;
      const h = img.naturalHeight || longest;
      const scale = Math.min(1, longest / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const pen = canvas.getContext('2d');
      if (!pen) return resolve(undefined);
      pen.imageSmoothingQuality = 'high';
      if (!clear) {
        pen.fillStyle = '#fff';
        pen.fillRect(0, 0, canvas.width, canvas.height);
      }
      pen.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(clear ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82));
    };
    img.src = uri;
  });
}

export async function pickImage(source: 'library' | 'camera' = 'library', keep: Kept = {}): Promise<string | undefined> {
  const upload = uploader;
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.6,
    base64: !!upload && Platform.OS !== 'web',
  };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return undefined;
  }
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return undefined;
  const asset = result.assets[0];
  let mime = asset.mimeType ?? 'image/jpeg';
  let base64 = asset.base64;
  if (Platform.OS === 'web') {
    const small = await shrink(asset.uri, keep);
    URL.revokeObjectURL(asset.uri);
    if (!small) {
      toast('That picture couldn’t be opened. Try a JPG or PNG.', { icon: 'alert-circle' });
      return undefined;
    }
    if (!upload) return small;
    mime = keep.clear ? 'image/png' : 'image/jpeg';
    base64 = small.slice(small.indexOf(',') + 1);
  }
  if (upload && base64) {
    try {
      return FILE_PREFIX + (await upload(decodeBase64(base64), mime));
    } catch (e) {
      toast(`The picture couldn’t be uploaded. ${e instanceof Error ? e.message : 'Please try again.'}`, {
        icon: 'alert-circle',
      });
      return undefined;
    }
  }
  return asset.uri;
}
