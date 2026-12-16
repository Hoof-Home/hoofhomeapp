import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

/**
 * Lets the person take a photo or choose one (passport pages, vaccination cards, the horse itself).
 *
 * With the server, the picture is uploaded to the yard's private folder and the record keeps a reference to it,
 * written `hh-file:<path>`; <StoredImage> turns that back into something to show. In the demo, the picture stays on
 * the device: on the web as a data URI (so it survives a reload), in the apps as the file's path.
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

export async function pickImage(source: 'library' | 'camera' = 'library'): Promise<string | undefined> {
  const upload = uploader;
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.6,
    base64: !!upload || Platform.OS === 'web',
  };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return undefined;
  }
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return undefined;
  const asset = result.assets[0];
  const mime = asset.mimeType ?? 'image/jpeg';
  if (upload && asset.base64) {
    try {
      return FILE_PREFIX + (await upload(decodeBase64(asset.base64), mime));
    } catch (e) {
      const msg = `The picture couldn't be uploaded. ${e instanceof Error ? e.message : ''}`.trim();
      if (Platform.OS === 'web') globalThis.alert?.(msg);
      else Alert.alert('Not uploaded', msg);
      return undefined;
    }
  }
  if (Platform.OS === 'web' && asset.base64) return `data:${mime};base64,${asset.base64}`;
  return asset.uri;
}
