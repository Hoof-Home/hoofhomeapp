/**
 * Sends a Help & support message to Hoof & Home without opening the person's email app. It goes through
 * Formspree (formspree.io), which emails it to the address the form was made with (hello@hoofandhome.co.uk);
 * replying to that email replies to the person.
 *
 * EXPO_PUBLIC_CONTACT_FORM is the form's ID (e.g. "xyzabcde") or its whole address. It's public: it only lets
 * people send messages to that inbox.
 */
const form = process.env.EXPO_PUBLIC_CONTACT_FORM?.trim() || undefined;
const endpoint = form && (form.startsWith('http') ? form : `https://formspree.io/f/${form}`);

export type SupportMessage = { subject: string; message: string; email: string; name: string; details: Record<string, string> };

export async function sendSupportMessage(m: SupportMessage): Promise<{ ok: true } | { problem: string }> {
  if (!endpoint) return { problem: "Messages can't be sent from the app yet. Please try again later." };
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ _subject: m.subject, name: m.name, email: m.email, message: m.message, ...m.details }),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => null)) as { errors?: { message?: string }[] } | null;
    return { problem: data?.errors?.[0]?.message ?? "Your message didn't send. Please try again in a moment." };
  } catch {
    return { problem: "Your message didn't send. Check you're online and try again." };
  }
}
