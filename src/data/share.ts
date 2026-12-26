import { Platform, Share } from 'react-native';

import { toast } from '@/components/Toast';

let sampleYard = false;

/** While someone looks round the sample yard there's nothing real to share: its codes don't let anyone in. */
export function setSampleYard(on: boolean) {
  sampleYard = on;
}

/**
 * Shares a message (an invite, a yard code). On a phone this opens the share sheet. In a web browser it uses the
 * browser's share menu where there is one (phones, Safari); otherwise, as on most computers, it copies the message
 * and says so, since a share button that does nothing looks broken.
 */
export async function shareText(message: string, title?: string): Promise<void> {
  if (sampleYard) return toast('Your own yard gets a code to share here', { icon: 'info' });
  if (Platform.OS !== 'web') {
    await Share.share({ message, title }).catch(() => undefined);
    return;
  }
  const nav = globalThis.navigator;
  if (nav?.share) {
    try {
      await nav.share({ text: message, title });
      return;
    } catch (e) {
      // Closing the share menu isn't a failure; anything else falls back to copying.
      if (e instanceof Error && e.name === 'AbortError') return;
    }
  }
  try {
    await nav.clipboard.writeText(message);
    toast('Copied. Paste it into a text, WhatsApp or email', { icon: 'copy' });
  } catch {
    // No clipboard (e.g. an old browser): show it to copy by hand.
    globalThis.prompt?.('Copy this and send it:', message);
  }
}

/** Whether the app can copy something with a tap. In the phone apps people press and hold the words instead. */
export const canCopy = Platform.OS === 'web';

/** Copies one thing, such as a sort code, ready to paste into a bank's app. */
export async function copyText(text: string, what: string): Promise<void> {
  try {
    await globalThis.navigator.clipboard.writeText(text);
    toast(`${what} copied`, { icon: 'copy' });
  } catch {
    globalThis.prompt?.(`${what}:`, text);
  }
}
