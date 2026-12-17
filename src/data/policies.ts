import { SUPPORT_EMAIL } from './help';
import { LIVERY_FEE, YARD_FEE } from './plan';

/**
 * The privacy policy and terms of use, shown at /privacy and /terms (linked from the welcome page, sign-up and Help).
 * Plain text in short sections so they read well on a phone. Change the words here; the date shows at the top.
 */

export type PolicySection = { heading: string; body: string[] };
export type Policy = { title: string; updated: string; intro: string; sections: PolicySection[] };

const UPDATED = '17 December 2026';

export const PRIVACY: Policy = {
  title: 'Privacy & cookies',
  updated: UPDATED,
  intro:
    'Hoof & Home is an app for running livery yards: yard owners, their staff and horse owners use it to look after horses, plan the yard and handle invoices. This policy explains what personal information the app holds, why, who can see it and the choices you have. It applies to the app on the web (app.hoofandhome.co.uk) and on phones.',
  sections: [
    {
      heading: 'Who we are',
      body: [
        `Hoof & Home ("we", "us") provides the app. If you have any question about your information, or want to use any of your rights below, email ${SUPPORT_EMAIL}.`,
        "Each yard also decides how it uses the app to look after its clients and their horses. For the records a yard keeps about its liveries (for example invoices, care notes and the yard's own private notes), the yard is responsible for that information as well as us, and you can ask the yard directly too.",
      ],
    },
    {
      heading: 'What we hold',
      body: [
        'Your account: your name, email address, mobile number and password (stored only in a scrambled form we cannot read), the yard you belong to and your role there.',
        'Your next of kin: the name, phone number and relationship of the person the yard should call if they cannot reach you. Please tell them you have added their details.',
        "Your horses: names, passport details, feeding, bedding, turnout, tack, quirks, health and vaccination records, vet, farrier and other contacts, visits, and any photos or documents you upload (for example passport pages).",
        'Yard life: diary entries, lesson bookings, requests to the yard, messages and notices, notifications, invoices, payments you record and screenshots of payments to the farrier.',
        'Messages to us: what you send through the Contact us form, with your name, email, yard and the type of device you use.',
        "We do not collect card numbers. If your yard gives you a link to pay by card, the payment happens on that payment provider's own site, under their privacy policy.",
      ],
    },
    {
      heading: 'Why we use it',
      body: [
        'To run the app for you and your yard: to sign you in, show the right people the right information, send reminders and notifications, and keep records such as invoices. This is needed to provide the service you or your yard signed up for (contract).',
        'To keep the app secure, fix problems and answer your messages (our legitimate interests in running a safe, working service).',
        "Health details are about horses, not people. We don't ask for health information about you.",
        'We do not sell your information, use it for advertising or share it with marketers.',
      ],
    },
    {
      heading: 'Who can see it',
      body: [
        'Your yard owner and their staff can see your contact details, your horses and what you add to the diary, so they can look after your horses. Invoices and payments are seen only by you and the yard owner.',
        "Other horse owners at your yard can see yard-wide things such as the diary of events, notices and the yard team's names. They cannot see your horses, your details or your invoices.",
        "Staff never see invoices or payments. Each yard's private notes about requests are never shown to horse owners.",
        'People at other yards see nothing of yours.',
      ],
    },
    {
      heading: 'Services we use',
      body: [
        'Supabase stores the app\'s data, photos and sign-ins on servers in Frankfurt, Germany (in the EU).',
        'GitHub Pages hosts the web app. Like any website host, it keeps short-lived technical logs, such as IP addresses, to keep the site running and secure.',
        'Formspree passes on messages sent through the Contact us form to our inbox.',
        'Microsoft Clarity, only if you allow it, shows us how people use the web app, with everything written on the screen hidden.',
        'Email from the app (such as confirming your email address) is sent through our email provider.',
        'Some of these companies are based in the United States. Where your information leaves the UK, it is protected by the safeguards UK law requires, such as the UK International Data Transfer Addendum or the UK–US data bridge.',
        'These companies only process information on our instructions, to provide their service.',
      ],
    },
    {
      heading: 'How long we keep it',
      body: [
        "We keep your information while you use Hoof & Home with your yard.",
        'Payment screenshots for the farrier are deleted automatically 4 days after the appointment.',
        "If you leave a yard, your account is removed from it. Your name stays on that yard's past invoices, which the yard must keep for its accounts.",
        'If a yard owner removes their yard, everything in it is deleted for good 7 days later.',
        `You can delete your account yourself, from your profile (the settings button at the top), then Delete my account. Your horses, their records and your requests are deleted straight away and you leave every yard. Invoices and payments stay with the yard, which must keep them for its accounts. If you can't log in, email ${SUPPORT_EMAIL} and we will delete it for you.`,
      ],
    },
    {
      heading: 'Your rights',
      body: [
        "You can ask for a copy of your information, ask us to correct or delete it, ask us to limit or stop using it, and ask to move it to another service. Most details you can change yourself in the app, on your profile (the settings button at the top). For anything else, email us and we'll reply within one month.",
        "If you are unhappy with how we have used your information, please tell us first. You can also complain to the Information Commissioner's Office (ico.org.uk, 0303 123 1113).",
      ],
    },
    {
      heading: 'Cookies and storage on your device',
      body: [
        'The app does not use advertising cookies.',
        "With your permission, the web app (app.hoofandhome.co.uk) uses Microsoft Clarity to see how people use it, for example which buttons they tap and where they get stuck, so we can make it easier to use. Clarity records your visit with everything written on the screen hidden, so it never sees your name, your horses' details, messages or invoices. It sets cookies (named _clck and _clsk) that last up to a year. Microsoft processes this data for us, and may store it outside the UK.",
        "We only use Clarity if you choose Accept on the cookie banner. If you choose Reject, it isn't loaded and no Clarity cookies are set. You can change your mind at any time with Cookie settings, at the bottom of the welcome page and in Help. The phone app doesn't use Clarity.",
        'It stores a few things on your phone or in your browser that it needs to work: your sign-in, so you stay logged in, your cookie choice, and, in the demo, the sample data. These are strictly necessary, so the law does not need us to ask first. Logging out removes your sign-in; clearing your browser data removes the rest.',
      ],
    },
    {
      heading: 'Children',
      body: [
        "Accounts are for adults. A young rider's horse should be added by a parent or guardian, using their own account.",
      ],
    },
    {
      heading: 'Changes to this policy',
      body: [
        'If we change this policy, we will update the date at the top. If a change matters, we will tell you in the app.',
      ],
    },
  ],
};

const fee = (n: number) => (n > 0 ? `£${n.toFixed(2)}` : 'free for now');

export const TERMS: Policy = {
  title: 'Terms of use',
  updated: UPDATED,
  intro:
    'These terms are the agreement between you and Hoof & Home for using the app. By creating an account or using the app, you agree to them. Please read them with our Privacy & cookies policy.',
  sections: [
    {
      heading: 'Your account',
      body: [
        'You must be 18 or over to create an account. Give your real name and correct contact details, and keep your password to yourself. You are responsible for what is done with your account.',
        'Tell us straight away if you think someone else has used your account.',
      ],
    },
    {
      heading: 'Yards',
      body: [
        "A yard owner sets up their yard and invites horse owners and staff with the yard's codes. The yard owner decides who belongs to their yard and what they can do there, and can remove people.",
        'Your livery arrangement (prices, care and the rules of the yard) is between you and your yard, not with Hoof & Home. Invoices in the app are from the yard, and payments for livery are made to the yard.',
      ],
    },
    {
      heading: 'Fees',
      body: [
        `Setting up a yard: ${fee(YARD_FEE)}. Each new livery: a set-up fee of ${fee(LIVERY_FEE)}, which the yard may pass on, shown on the owner's first invoice along with any discount.`,
        'Any fee will be shown in the app before you pay. If we introduce or change a fee, we will tell yard owners in advance; it will not apply to anything already paid for.',
      ],
    },
    {
      heading: 'Using the app properly',
      body: [
        'Use the app only to run or take part in a yard. Do not add information you have no right to share, upload anything unlawful or offensive, try to see other people\'s information, or try to break, copy or overload the app.',
        'We may suspend or close an account that breaks these terms, after warning you where we reasonably can.',
      ],
    },
    {
      heading: 'Your information and content',
      body: [
        'What you add stays yours. You let us store it and show it to the people at your yard who should see it, only so the app can work. How we look after it is set out in the Privacy & cookies policy.',
      ],
    },
    {
      heading: 'Care for horses',
      body: [
        'Hoof & Home helps yards and owners keep track of care, but it does not replace a vet, a farrier or your own judgement. Reminders (for example for vaccinations) are a help, not a guarantee: always check important dates yourself and call a vet in an emergency.',
      ],
    },
    {
      heading: 'The service',
      body: [
        'We work hard to keep the app available and your information safe, but we cannot promise the app will always be available or free of faults. We may change, add or remove features to improve it.',
      ],
    },
    {
      heading: 'Our responsibility to you',
      body: [
        "We are responsible for loss or damage you suffer that is a foreseeable result of us breaking these terms or failing to use reasonable care and skill. We are not responsible for loss that wasn't foreseeable, for business losses, or for anything that happens between you and your yard.",
        "Nothing in these terms limits our responsibility where the law doesn't allow it to be limited, including for death or personal injury caused by our negligence, or for fraud, and nothing affects your legal rights as a consumer.",
      ],
    },
    {
      heading: 'Ending',
      body: [
        `You can stop using the app at any time, and leave your yard from your profile (the settings button at the top). To close your account altogether, use Delete my account on your profile. A yard owner can remove their yard in Yard settings, under Your data; it is deleted for good 7 days later.`,
      ],
    },
    {
      heading: 'Changes and the law',
      body: [
        'We may update these terms. If a change matters, we will tell you in the app before it applies. These terms are governed by the law of England and Wales, and you can bring a claim in the courts where you live in the UK.',
        `Questions or complaints: ${SUPPORT_EMAIL}.`,
      ],
    },
  ],
};
