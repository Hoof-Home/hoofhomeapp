/**
 * The privacy & cookies policy and terms of use, shown at /policy?doc=privacy and /policy?doc=terms (linked from the
 * welcome page, sign-up and Help). The website (hoofandhome.co.uk) has the same words in privacy.html and terms.html.
 * Each section is a list of blocks: a paragraph (p, where **bold** and line breaks are kept), a sub-heading (h),
 * a bullet list (ul) or a table (table, first row is the header).
 */

export type PolicyBlock = { p: string } | { h: string } | { ul: string[] } | { table: string[][] };
export type PolicySection = { heading: string; body: PolicyBlock[] };
export type Policy = { title: string; updated: string; intro: PolicyBlock[]; sections: PolicySection[] };

export const PRIVACY: Policy = {
  title: 'Privacy & cookies',
  updated: '31 December 2026',
  intro: [
    {
      p: 'At Hoof & Home, we take your privacy seriously.',
    },
    {
      p: 'Hoof & Home is a digital platform designed to help livery yards manage their day-to-day operations, including horse records, yard communications, appointments, invoices and general administration.',
    },
    {
      p: 'This Privacy & Cookies Policy explains what personal information we collect, how we use it, who we share it with, how long we keep it and the rights you have over your information.',
    },
    {
      p: 'It applies to our website at hoofandhome.co.uk, our application at app.hoofandhome.co.uk and any associated mobile or web-based services.',
    },
    {
      p: 'By using Hoof & Home, you acknowledge that you have had the opportunity to read this policy.',
    },
  ],
  sections: [
    {
      heading: '1. Who we are',
      body: [
        {
          p: 'Hoof & Home ("we", "us" or "our") operates the Hoof & Home website and application.',
        },
        {
          p: 'Hoof & Home is owned and run by Ceitidh Williams.',
        },
        {
          p: 'For information we collect to operate and manage the Platform, we act as the data controller. This includes account registration, platform security, customer support and website analytics where consent has been given.',
        },
        {
          h: 'Information managed by individual yards',
        },
        {
          p: 'Hoof & Home is also used by independent livery yards, their owners and their staff.',
        },
        {
          p: 'Depending on how a yard uses the Platform, the yard owner may act as a separate data controller for information relating to its clients, employees, horses and day-to-day operations.',
        },
        {
          p: 'This includes information such as:',
        },
        {
          ul: [
            'Livery records and contact details.',
            'Horse care instructions and records.',
            'Invoices and payment records.',
            'Requests, communications and yard notes.',
            'Information relating to the management of individual horses.',
          ],
        },
        {
          p: "Where a yard uses Hoof & Home to store and manage this information, we may process it on the yard's behalf as a data processor.",
        },
        {
          p: 'In those circumstances, the yard owner is responsible for deciding why the information is collected and how it is used. You may need to contact your yard directly to exercise certain rights relating to its records.',
        },
        {
          p: 'For questions about how we handle your information, or to exercise your rights, contact:',
        },
        {
          p: '**Email:** hello@hoofandhome.co.uk',
        },
      ],
    },
    {
      heading: '2. The information we collect',
      body: [
        {
          p: 'We only collect information that is reasonably necessary to provide, operate and improve Hoof & Home.',
        },
        {
          p: 'Depending on how you use the Platform, this may include the following.',
        },
        {
          h: 'Account and contact information',
        },
        {
          p: 'When you register, we may collect:',
        },
        {
          ul: [
            'Your full name.',
            'Email address.',
            'Mobile telephone number.',
            'Password (stored in encrypted or securely hashed form, rather than readable plain text).',
            'Your associated yard or yards.',
            'Your role and permissions within each yard.',
            'Account preferences and settings.',
          ],
        },
        {
          h: 'Emergency contact information',
        },
        {
          p: 'You or your yard may add details of a next of kin or emergency contact, including:',
        },
        {
          ul: ['Their name.', 'Telephone number.', 'Their relationship to you.'],
        },
        {
          p: "If you provide someone else's contact details, you should make them aware that you have shared their information with your yard through Hoof & Home.",
        },
        {
          h: 'Horse information and records',
        },
        {
          p: 'The Platform allows users to store information about horses, which may include:',
        },
        {
          ul: [
            'Horse names and identifying details.',
            'Passport information and uploaded passport documents.',
            'Feeding, bedding and turnout arrangements.',
            'Tack, behaviour and individual requirements.',
            'Health, vaccination and treatment records.',
            'Veterinary and farrier details.',
            'Appointments and care schedules.',
            'Photographs and uploaded documents.',
          ],
        },
        {
          p: 'Horse health information is information about an animal, not personal health information about you. However, associated records may contain personal information about owners, staff or other identifiable individuals.',
        },
        {
          h: 'Yard activity and communications',
        },
        {
          p: 'We may process information relating to your use of the Platform, including:',
        },
        {
          ul: [
            'Yard diary entries and event information.',
            'Lesson and appointment bookings.',
            'Requests submitted to the yard.',
            'Messages, announcements and notices.',
            'Notifications and communication preferences.',
            'Invoices and payment records.',
            'Payment evidence or screenshots uploaded by users, including evidence relating to farrier payments.',
            'Your interactions with the Platform.',
          ],
        },
        {
          h: 'Messages and customer support',
        },
        {
          p: 'If you contact us through the Contact Us form or by email, we may collect:',
        },
        {
          ul: [
            'Your name and email address.',
            'Your associated yard, where provided.',
            'The content of your enquiry.',
            'Information about your device or browser, where provided automatically.',
          ],
        },
        {
          h: 'Technical information',
        },
        {
          p: 'When you access the website or application, certain technical information may be collected automatically, including:',
        },
        {
          ul: [
            'IP address.',
            'Browser type and version.',
            'Device and operating system information.',
            'Access dates and times.',
            'Technical logs and diagnostic information.',
          ],
        },
        {
          p: 'This information helps us maintain the security, performance and reliability of the Platform.',
        },
        {
          h: 'Payment information',
        },
        {
          p: 'Hoof & Home does not collect or store your full debit or credit card details.',
        },
        {
          p: 'Where a yard owner sets up the monthly payment for their yard, they enter their card details on a secure page run by our payment provider, Stripe. We keep a reference to the payment, whether it is up to date and the date it is next due.',
        },
        {
          p: 'Where a yard provides a third-party payment link, any card payment is processed directly by that payment provider and is subject to its own privacy policy and terms.',
        },
        {
          p: "We may store payment information or evidence uploaded by users as part of the yard's records.",
        },
      ],
    },
    {
      heading: '3. How we use your information',
      body: [
        {
          p: 'We use personal information for the following purposes:',
        },
        {
          h: 'To provide the Platform',
        },
        {
          ul: [
            'Create and manage your account.',
            'Authenticate users and manage access permissions.',
            'Connect users with their relevant yard.',
            'Display relevant horse, yard and account information.',
            'Provide invoicing, record-keeping and administrative tools.',
            'Send service-related messages and notifications.',
            'Provide the features you or your yard have chosen to use.',
          ],
        },
        {
          p: 'Our lawful basis is generally the performance of a contract or taking steps at your request before entering into a contract.',
        },
        {
          h: 'To maintain and protect the Platform',
        },
        {
          ul: [
            'Monitor security and prevent unauthorised access.',
            'Identify and investigate technical problems.',
            'Maintain system performance.',
            'Prevent misuse, fraud and unlawful activity.',
            'Respond to support requests and enquiries.',
          ],
        },
        {
          p: 'Our lawful basis is generally our legitimate interests in operating a secure and reliable service.',
        },
        {
          h: 'To improve our services',
        },
        {
          p: 'Where you have given the necessary consent, we may use website analytics tools to understand how visitors interact with the Platform and identify areas for improvement.',
        },
        {
          p: 'Our lawful basis for non-essential analytics cookies is your consent.',
        },
        {
          h: 'To meet legal obligations',
        },
        {
          p: 'We may process or retain information where necessary to comply with legal, regulatory, accounting or other statutory obligations.',
        },
        {
          p: 'We do not sell your personal information, use it for third-party advertising or share it with marketing companies for their own promotional purposes.',
        },
        {
          p: 'We do not use horse health records to make decisions about the health or welfare of animals.',
        },
      ],
    },
    {
      heading: '4. Who can see your information?',
      body: [
        {
          p: 'Access to information within Hoof & Home is controlled by the permissions assigned to individual users and their associated yard.',
        },
        {
          h: 'Yard owners',
        },
        {
          p: 'Yard owners may access information relating to their yard, including:',
        },
        {
          ul: [
            'Contact details of their horse owners.',
            'Horse profiles and associated care records.',
            'Yard diary entries and requests.',
            'Relevant invoices and payment records.',
            'Information submitted by staff and other authorised users.',
          ],
        },
        {
          h: 'Yard staff',
        },
        {
          p: 'Staff access depends on the permissions assigned by the yard owner.',
        },
        {
          p: 'Staff may be able to view contact details, horse information, care records, diary entries and requests relevant to their role.',
        },
        {
          p: 'Staff do not automatically have access to invoices or payment records.',
        },
        {
          h: 'Horse owners',
        },
        {
          p: 'Horse owners can access their own account, horses and relevant records.',
        },
        {
          p: 'They may also see general yard information intended for members, such as:',
        },
        {
          ul: ['Yard diary entries and events.', 'General notices and announcements.', 'Names of relevant yard staff.'],
        },
        {
          p: "Horse owners cannot access another horse owner's private information, horse records, invoices or payment information.",
        },
        {
          h: 'Private yard notes',
        },
        {
          p: 'Private notes recorded by a yard about requests or internal yard administration are not displayed to horse owners.',
        },
        {
          h: 'Other yards',
        },
        {
          p: 'Your information is not visible to users belonging to other yards simply because they use Hoof & Home.',
        },
        {
          p: 'Access is restricted to the relevant yard and the permissions assigned to its users.',
        },
        {
          h: 'Hoof & Home administrators',
        },
        {
          p: 'Our authorised administrators may access information where reasonably necessary to:',
        },
        {
          ul: [
            'Provide technical support.',
            'Maintain and secure the Platform.',
            'Investigate faults or suspected misuse.',
            'Respond to legal requests.',
            'Carry out essential maintenance.',
          ],
        },
        {
          p: 'We aim to restrict access to information to those who genuinely need it.',
        },
      ],
    },
    {
      heading: '5. Third-party services and data processors',
      body: [
        {
          p: 'We use selected third-party providers to host, operate and support Hoof & Home.',
        },
        {
          p: 'These providers may process personal information on our behalf and are only permitted to do so for the purposes of providing their services, subject to the relevant contractual arrangements.',
        },
        {
          p: 'Our current providers include:',
        },
        {
          h: 'Supabase',
        },
        {
          p: 'Supabase provides our database, authentication and file storage infrastructure.',
        },
        {
          p: 'Information, including account details, application records and uploaded photographs or documents, is stored using Supabase infrastructure configured for the Frankfurt, Germany region.',
        },
        {
          h: 'GitHub Pages',
        },
        {
          p: 'GitHub Pages hosts our web application.',
        },
        {
          p: 'As part of providing website hosting and security, technical information such as IP addresses may be recorded in server or service logs.',
        },
        {
          h: 'Stripe',
        },
        {
          p: 'Stripe takes and manages the monthly payments that yard owners make to us. We give it the yard owner’s email address and the name of their yard, and it collects the card and billing details they enter on its payment pages.',
        },
        {
          p: 'Horse owners and yard staff do not pay us, so their information is not sent to Stripe for this purpose.',
        },
        {
          h: 'Formspree',
        },
        {
          p: 'Formspree processes messages submitted through our Contact Us form and forwards them to our customer support inbox.',
        },
        {
          h: 'Loops',
        },
        {
          p: 'Loops sends our welcome emails. When you set up or join a yard, we give it your email address, your first name, the name of the yard, whether you are a yard owner, a horse owner or staff, and an ID for your account.',
        },
        {
          p: 'If you register a yard’s interest on our website at hoofandhome.co.uk, we give it your first name, your email address and the name of the yard.',
        },
        {
          p: 'You can unsubscribe from any of these emails. If you delete your account, we ask Loops to delete your details as well.',
        },
        {
          h: 'Microsoft Clarity',
        },
        {
          p: 'Where you have given consent, Microsoft Clarity helps us understand how visitors interact with the web application.',
        },
        {
          p: 'It provides information about how people navigate the Platform, which features they use and where they may experience difficulties.',
        },
        {
          p: 'We configure Clarity to mask information entered or displayed within the application. It is not intended to collect names, horse details, private messages or invoice information.',
        },
        {
          h: 'Meta Platforms',
        },
        {
          p: 'Where you have given consent, the Meta Pixel on our website at hoofandhome.co.uk helps us measure how well our Facebook and Instagram adverts work, for example how many people visit the website or send us a message after seeing an advert.',
        },
        {
          p: 'Meta Pixel is not used within the application at app.hoofandhome.co.uk.',
        },
        {
          h: 'Email service provider',
        },
        {
          p: 'We use an email service provider to deliver operational emails, including account verification and service-related communications.',
        },
        {
          p: 'Our providers and their processing arrangements may change as the Platform develops. Where this happens, we will update this policy where necessary.',
        },
      ],
    },
    {
      heading: '6. International data transfers',
      body: [
        {
          p: 'Some of our service providers may be based outside the United Kingdom or process information using infrastructure located overseas.',
        },
        {
          p: 'Where personal information is transferred outside the UK, we ensure that appropriate safeguards are in place as required by UK data protection legislation.',
        },
        {
          p: 'These safeguards may include:',
        },
        {
          ul: [
            'UK adequacy regulations.',
            'The UK International Data Transfer Agreement.',
            'The UK Addendum to the EU Standard Contractual Clauses.',
            'Other legally recognised transfer mechanisms.',
          ],
        },
        {
          p: 'Where applicable, we take reasonable steps to ensure that your information continues to receive an appropriate level of protection.',
        },
      ],
    },
    {
      heading: '7. How long we keep your information',
      body: [
        {
          p: 'We only retain personal information for as long as reasonably necessary for the purposes for which it was collected, including any legal, accounting or regulatory requirements.',
        },
        {
          p: 'Our current retention arrangements include:',
        },
        {
          h: 'Active accounts',
        },
        {
          p: 'Your account information and associated records are retained while you continue to use Hoof & Home.',
        },
        {
          h: 'Leaving a yard',
        },
        {
          p: 'If you leave a yard, your account will be removed from that yard.',
        },
        {
          p: 'Your name may remain associated with historical invoices and financial records where the yard needs to retain them for accounting, legal or record-keeping purposes.',
        },
        {
          h: 'Farrier payment screenshots',
        },
        {
          p: "Payment screenshots associated with farrier appointments are automatically deleted four days after the relevant appointment, according to the Platform's current configuration.",
        },
        {
          h: 'Deleting your account',
        },
        {
          p: 'You can request deletion through your profile settings using the "Delete my account" option.',
        },
        {
          p: 'When you delete your account:',
        },
        {
          ul: [
            'Your account access is removed.',
            'Your horses and associated records are deleted from your account.',
            'Your requests and associated information are deleted, subject to any applicable retention requirements.',
            'You are removed from your associated yards.',
            "Financial records that a yard is legally required to retain may remain within the yard's records.",
          ],
        },
        {
          p: 'If you cannot access your account, contact hello@hoofandhome.co.uk.',
        },
        {
          h: 'Deleting a yard',
        },
        {
          p: 'A yard owner can initiate yard deletion through Yard Settings, under "Your Data".',
        },
        {
          p: 'Under the current deletion process, the yard and its associated information are scheduled for permanent deletion seven days after the deletion request.',
        },
        {
          p: 'Once information has been permanently deleted, it may not be recoverable.',
        },
        {
          p: 'We may retain limited information where necessary to comply with legal obligations, resolve disputes, prevent fraud or establish, exercise or defend legal claims.',
        },
      ],
    },
    {
      heading: '8. Your data protection rights',
      body: [
        {
          p: 'Under UK data protection legislation, you have a number of rights in relation to your personal information.',
        },
        {
          p: 'Depending on the circumstances, these include the right to:',
        },
        {
          ul: [
            '**Access:** Request a copy of the personal information we hold about you.',
            '**Rectification:** Ask us to correct inaccurate or incomplete information.',
            '**Erasure:** Request deletion of your personal information where there is a legal right to do so.',
            '**Restriction:** Ask us to restrict how we process your information in certain circumstances.',
            '**Object:** Object to processing carried out on the basis of our legitimate interests.',
            '**Data portability:** Request certain information in a commonly used electronic format.',
            '**Withdraw consent:** Where we rely on your consent, you can withdraw it at any time.',
          ],
        },
        {
          p: 'Some rights are subject to legal conditions and exemptions. For example, we may need to retain certain financial or transactional records where the law requires us to do so.',
        },
        {
          p: 'Where information relates to your membership of a particular yard, you may need to contact the yard owner directly.',
        },
        {
          p: 'Most account details can be updated through your profile settings within the application.',
        },
        {
          p: 'For any other request, email:',
        },
        {
          p: 'hello@hoofandhome.co.uk',
        },
        {
          p: 'We will respond to valid requests within one month, in accordance with applicable data protection legislation. In certain circumstances, this period may be extended where legally permitted, and we will explain why.',
        },
        {
          p: 'We may need to verify your identity before responding to a request.',
        },
      ],
    },
    {
      heading: '9. Data security',
      body: [
        {
          p: 'We take reasonable technical and organisational measures to protect personal information against unauthorised access, accidental loss, alteration, disclosure or destruction.',
        },
        {
          p: 'These measures include appropriate access controls, account authentication and the use of established third-party infrastructure providers.',
        },
        {
          p: 'However, no website, application or internet-based service can guarantee absolute security.',
        },
        {
          p: 'You are also responsible for:',
        },
        {
          ul: [
            'Keeping your password confidential.',
            'Not sharing your login details.',
            'Logging out of shared devices.',
            'Ensuring your contact details are accurate.',
            'Reporting suspected unauthorised access.',
          ],
        },
        {
          p: 'If we become aware of a personal data breach affecting your information, we will take appropriate steps in accordance with our legal obligations.',
        },
      ],
    },
    {
      heading: '10. Cookies and similar technologies',
      body: [
        {
          p: 'Cookies are small files stored on your device when you visit a website. They help websites remember information and provide certain functionality.',
        },
        {
          p: 'The Hoof & Home application does not use advertising cookies. With your permission, our website at hoofandhome.co.uk uses Meta Pixel advertising cookies, described below.',
        },
        {
          p: 'We use essential storage technologies to make the Platform work and, with your permission, optional analytics cookies.',
        },
        {
          h: 'Strictly necessary storage',
        },
        {
          p: 'The application uses certain information stored in your browser or on your device to operate correctly.',
        },
        {
          p: 'This includes:',
        },
        {
          ul: [
            'Your login session, so you can remain signed in.',
            'Your cookie consent preference.',
            "A copy of your yard's information, and any changes waiting to be sent, so the Platform opens quickly and works without signal. These are removed when you log out.",
            'Sample information used within the demonstration version of the Platform.',
          ],
        },
        {
          p: 'These technologies are necessary to provide the service you request and do not require consent under the relevant cookie rules.',
        },
        {
          p: 'Logging out removes your active sign-in session. Clearing your browser data may remove other locally stored information.',
        },
        {
          h: 'Microsoft Clarity analytics cookies',
        },
        {
          p: 'With your permission, the web application at app.hoofandhome.co.uk uses Microsoft Clarity.',
        },
        {
          p: 'Clarity helps us understand how visitors interact with the Platform, including which features they use, where they click and where they may experience difficulties.',
        },
        {
          p: 'It may use the following cookies:',
        },
        {
          table: [
            ['Cookie', 'Purpose', 'Duration'],
            ['_clck', 'Stores a Clarity user identifier', 'Up to 1 year'],
            ['_clsk', 'Groups page views into a session', 'Approximately 1 day'],
          ],
        },
        {
          p: 'Clarity is configured to mask information entered or displayed within the application. We do not intend for it to record private account information, horse records, messages or invoices.',
        },
        {
          p: 'Microsoft may process this information on our behalf and may store or process it outside the UK, subject to the appropriate safeguards described in Section 6.',
        },
        {
          h: 'Meta Pixel advertising cookies (our website)',
        },
        {
          p: 'With your permission, our website at hoofandhome.co.uk uses the Meta Pixel, provided by Meta Platforms Ireland Limited.',
        },
        {
          p: 'It tells us when people who have seen our Facebook or Instagram adverts visit the website or send us a message, so we can measure and improve our advertising. Meta may also use this information to show you relevant adverts, in line with its own privacy policy.',
        },
        {
          p: 'It may use the following cookies:',
        },
        {
          table: [
            ['Cookie', 'Purpose', 'Duration'],
            ['_fbp', 'Identifies browsers for advertising measurement', 'Up to 3 months'],
            ['_fbc', 'Records that you arrived from a Meta advert', 'Up to 3 months'],
          ],
        },
        {
          p: 'Meta Pixel is not used within the application, and it does not receive information about your account, horses, messages or invoices.',
        },
        {
          p: 'Meta may process this information outside the UK, subject to the appropriate safeguards described in Section 6.',
        },
        {
          h: 'Your cookie choices',
        },
        {
          p: 'Clarity is only loaded if you select "Accept" on our cookie consent banner.',
        },
        {
          p: 'If you select "Reject", Clarity will not be loaded and its analytics cookies will not be set through our application.',
        },
        {
          p: 'On our website, Meta Pixel is likewise only loaded if you select "Accept" on the cookie banner. If you select "Reject", it is not loaded and its cookies are not set.',
        },
        {
          p: 'You can change your preference at any time using "Cookie settings", available at the bottom of the welcome page and within Help.',
        },
        {
          p: 'The mobile application does not use Microsoft Clarity or Meta Pixel.',
        },
      ],
    },
    {
      heading: "11. Children's privacy",
      body: [
        {
          p: 'Hoof & Home accounts are intended for people aged 18 and over.',
        },
        {
          p: 'We do not knowingly offer independent accounts to children.',
        },
        {
          p: "Where a horse belongs to or is ridden by a young person, the relevant parent or legal guardian should create and manage the horse's profile through their own account.",
        },
        {
          p: 'Parents and guardians are responsible for ensuring that information relating to children is shared appropriately and that any necessary permissions are obtained.',
        },
        {
          p: 'If we become aware that a child has independently created an account contrary to this policy, we may take steps to close the account and remove the associated information, subject to any legal requirements.',
        },
      ],
    },
    {
      heading: '12. Changes to this policy',
      body: [
        {
          p: 'We may update this Privacy & Cookies Policy from time to time to reflect changes to the Platform, our service providers, our data-processing arrangements or applicable legislation.',
        },
        {
          p: 'The latest version will always be available on our website.',
        },
        {
          p: 'Where changes are significant, we will take reasonable steps to notify users through the application or by email.',
        },
        {
          p: 'The date at the top of this policy shows when it was most recently updated.',
        },
      ],
    },
    {
      heading: '13. Complaints and contact',
      body: [
        {
          p: 'If you have any questions about this policy, how your information is used or how to exercise your data protection rights, please contact us.',
        },
        {
          p: '**Hoof & Home**\nEmail: hello@hoofandhome.co.uk\nWebsite: https://hoofandhome.co.uk',
        },
        {
          p: 'If you are unhappy with how we have handled your personal information, we would appreciate the opportunity to resolve your concerns.',
        },
        {
          p: "You also have the right to complain to the UK's Information Commissioner's Office (ICO).",
        },
        {
          p: "**Information Commissioner's Office**\nWebsite: https://ico.org.uk\nTelephone: 0303 123 1113",
        },
        {
          p: '**Related document:** Please also read our Terms of Use for the rules and conditions governing access to and use of Hoof & Home.',
        },
      ],
    },
  ],
};

export const TERMS: Policy = {
  title: 'Terms of use',
  updated: '31 December 2026',
  intro: [
    {
      p: 'Welcome to Hoof & Home.',
    },
    {
      p: 'These Terms of Use govern your access to and use of the Hoof & Home website at www.hoofandhome.co.uk and our application at app.hoofandhome.co.uk, including all associated features, tools and services (together referred to as the "Platform").',
    },
    {
      p: 'In these terms, "Hoof & Home", "we", "us" and "our" refer to the provider of the Platform. "You" and "your" refer to anyone accessing or using the Platform, whether as a yard owner, horse owner, member of staff or other authorised user.',
    },
    {
      p: 'By accessing the website, creating an account or using the app, you agree to these Terms of Use. If you do not agree, you must not use the Platform.',
    },
    {
      p: 'Please also read our Privacy & Cookies Policy, which explains how we collect, use and protect your personal information.',
    },
  ],
  sections: [
    {
      heading: '1. About Hoof & Home',
      body: [
        {
          p: 'Hoof & Home is a digital platform designed to help equestrian yards manage their day-to-day administration, communications, records, invoicing and organisation.',
        },
        {
          p: 'We provide software and tools to help yard owners and their clients manage information and communicate more efficiently.',
        },
        {
          p: 'Hoof & Home is a technology provider only.',
        },
        {
          p: 'We do not own, operate, manage or supervise any livery yard, stable, equestrian facility or horse-care business using our Platform.',
        },
        {
          p: 'We are not a party to any livery agreement, horse-keeping arrangement, employment arrangement or other agreement between users.',
        },
        {
          p: 'We do not provide veterinary, farriery, equine-care, legal, financial or professional advice.',
        },
      ],
    },
    {
      heading: '2. Your account',
      body: [
        {
          p: 'You must be at least 18 years old to create an account or use the Platform as a registered user.',
        },
        {
          p: 'You agree to:',
        },
        {
          ul: [
            'Provide accurate and truthful information when registering.',
            'Keep your contact details up to date.',
            'Keep your login credentials secure and confidential.',
            'Not share your account with anyone else.',
            'Notify us promptly if you suspect unauthorised access to your account.',
          ],
        },
        {
          p: 'You are responsible for activity carried out through your account, except where unauthorised use results from our failure to meet our own legal responsibilities.',
        },
        {
          p: 'We reserve the right to suspend or restrict accounts where we reasonably believe these terms have been breached, an account is being misused or the security of the Platform is at risk.',
        },
      ],
    },
    {
      heading: '3. Yards and membership',
      body: [
        {
          p: 'Yard owners can create a yard profile and invite horse owners, staff and other authorised users to join using the relevant invitation or access codes.',
        },
        {
          p: 'The yard owner is responsible for:',
        },
        {
          ul: [
            'Setting up and maintaining their yard information.',
            'Deciding who is authorised to join their yard.',
            'Assigning appropriate access permissions.',
            'Ensuring information added to the yard is accurate and kept up to date.',
            'Managing staff and user access.',
            'Removing users who are no longer authorised to access the yard.',
          ],
        },
        {
          p: 'Hoof & Home does not independently verify the identity, qualifications, experience, suitability or conduct of yard owners, staff, horse owners or other users.',
        },
        {
          p: 'We are not responsible for the management, conduct, decisions or actions of any yard or its users.',
        },
        {
          h: 'Your relationship with your yard',
        },
        {
          p: 'Any agreement between a yard owner and a horse owner, including livery fees, payment arrangements, horse care, turnout, facilities, responsibilities, notice periods and yard rules, is strictly between those parties.',
        },
        {
          p: 'Hoof & Home is not responsible for enforcing, interpreting or resolving disputes relating to those arrangements.',
        },
        {
          p: 'Invoices generated through the Platform are issued on behalf of the relevant yard, not Hoof & Home. Any payment for livery or other yard services is owed to and payable to the yard, unless a specific alternative payment arrangement is expressly provided.',
        },
      ],
    },
    {
      heading: '4. Fees and payments',
      body: [
        {
          p: 'Our current pricing arrangements are displayed within the Platform.',
        },
        {
          p: 'At the date of these terms:',
        },
        {
          ul: [
            'Yards that sign up by the end of Friday 1 January 2027 can use Hoof & Home free, forever.',
            'Yards that sign up from 2 January 2027 and set up their payment by the end of Sunday 31 January 2027 pay £10 a month for the whole yard, however many horses, liveries or staff they have, for as long as they use Hoof & Home.',
            'Yards that set up their payment from 1 February 2027 pay by how many horses they have in the app: £10 a month for up to 20 horses, £25 for 21 to 40, and £45 for more than 40.',
            'Liveries and staff join free.',
            'A yard owner may choose to pass this cost on to their horse owners. Any such charge should be clearly shown on the relevant invoice, and is between the yard and the horse owner.',
            'If an invoice shows a Hoof & Home set-up fee for a new livery, the same invoice takes it off in full, so there is nothing to pay for it.',
          ],
        },
        {
          p: 'The monthly payment is taken by card through our payment provider, Stripe. It starts when the yard owner sets it up and is then taken each month until they stop it.',
        },
        {
          p: 'Where a yard pays by how many horses it has, a change in that number changes the price from a later monthly payment, never part-way through a month. We will tell the yard owner in the app at least 7 days before a payment that has gone up for this reason.',
        },
        {
          p: 'A yard owner can stop the monthly payment at any time in Yard settings. It then ends when the month already paid for does, and no further payments are taken. Removing a yard from the Platform stops its payment too.',
        },
        {
          p: 'If you stop part-way through a month, we don’t give any of that month’s money back, unless the law says we must.',
        },
        {
          p: 'Any fees payable directly to Hoof & Home will be displayed before you commit to payment.',
        },
        {
          p: 'We reserve the right to introduce new charges or amend existing fees, but we will not charge a yard that signed up by the end of Friday 1 January 2027 for using Hoof & Home, or charge more than £10 a month to a yard that set up its payment by the end of Sunday 31 January 2027. Where changes affect yard owners, we will provide reasonable advance notice.',
        },
        {
          p: 'Changes to fees will not retrospectively apply to services or transactions already paid for.',
        },
        {
          p: 'Hoof & Home is not responsible for payment disputes, unpaid invoices, incorrect livery charges, refunds or outstanding balances between yard owners and horse owners.',
        },
      ],
    },
    {
      heading: '5. Acceptable use',
      body: [
        {
          p: 'You agree to use the Platform responsibly and only for its intended purpose.',
        },
        {
          p: 'You must not:',
        },
        {
          ul: [
            'Provide false, misleading or deliberately inaccurate information.',
            'Upload content that is unlawful, threatening, abusive, defamatory or offensive.',
            'Upload information or images that you do not have permission to share.',
            "Access, attempt to access or interfere with another user's account or information without authorisation.",
            'Attempt to bypass security features or access restrictions.',
            'Copy, reproduce, reverse engineer, modify or distribute any part of the Platform without our written permission.',
            'Introduce viruses, malicious software or other harmful material.',
            'Interfere with the operation, security or performance of the Platform.',
            'Use the Platform for fraudulent, unlawful or unauthorised purposes.',
          ],
        },
        {
          p: 'You are responsible for ensuring that any information you upload or share is accurate, lawful and appropriate.',
        },
        {
          p: 'We may investigate suspected misuse and suspend or terminate accounts where reasonably necessary.',
        },
      ],
    },
    {
      heading: '6. Your information and content',
      body: [
        {
          p: 'You retain ownership of the information, photographs, records and other content you upload to the Platform.',
        },
        {
          p: 'By using Hoof & Home, you grant us permission to host, store, process, display and transmit that content as reasonably necessary to provide and operate the Platform.',
        },
        {
          p: 'This permission is limited to providing, maintaining, securing and improving our services, and does not transfer ownership of your content to us.',
        },
        {
          p: 'You are responsible for ensuring that:',
        },
        {
          ul: [
            'You have the right to upload and share the information you provide.',
            'You have obtained any necessary permissions or consents.',
            'Information about horses, owners and staff is accurate to the best of your knowledge.',
            'Sensitive or confidential information is only shared with authorised people.',
          ],
        },
        {
          p: 'We take reasonable steps to protect information held within the Platform, as explained in our Privacy & Cookies Policy.',
        },
        {
          p: 'However, you should not treat the Platform as your only record-keeping or document storage system. We recommend retaining your own copies of important records, invoices, agreements, photographs and other essential information.',
        },
        {
          p: 'We cannot guarantee that information will never be lost, corrupted, unavailable or affected by technical problems. Where we are responsible for such a problem, our liability is governed by Section 12.',
        },
      ],
    },
    {
      heading: '7. Horse care, welfare and responsibility',
      body: [
        {
          p: 'Hoof & Home provides administrative tools to help yards and horse owners organise information relating to horses, including care records, vaccinations, worming, farriery, appointments and reminders.',
        },
        {
          p: 'These tools are intended to assist with organisation only.',
        },
        {
          p: 'Responsibility for the care, welfare, health and safety of every horse remains with the relevant horse owner, yard operator and any other person legally responsible for that horse.',
        },
        {
          p: 'Hoof & Home:',
        },
        {
          ul: [
            'Does not provide veterinary or medical advice.',
            'Does not assess or monitor the health or welfare of horses.',
            'Does not supervise or verify that care tasks have been completed.',
            'Does not guarantee that records, reminders or information entered by users are accurate.',
            'Does not guarantee that notifications or reminders will be delivered, received or acted upon at a particular time.',
          ],
        },
        {
          p: 'Reminders are provided as an administrative aid and must not be relied upon as the sole means of monitoring vaccinations, medication, veterinary appointments, farriery or other important care requirements.',
        },
        {
          p: 'Users must independently check important dates and arrangements.',
        },
        {
          p: 'The Platform must never be relied upon for emergency communications or urgent decisions involving the health, safety or welfare of a horse or person.',
        },
        {
          p: 'In an emergency, contact the appropriate emergency or veterinary service directly.',
        },
      ],
    },
    {
      heading: '8. Communications and notifications',
      body: [
        {
          p: 'The Platform may provide messaging, announcements, notifications, reminders and other communication tools.',
        },
        {
          p: 'These features are provided to assist communication between yard owners, staff and horse owners.',
        },
        {
          p: 'We cannot guarantee:',
        },
        {
          ul: [
            'That messages will be delivered immediately.',
            'That push notifications, emails or other alerts will be received or displayed.',
            'That users will read or respond to messages.',
            'That users will act upon information communicated through the Platform.',
          ],
        },
        {
          p: 'Users remain responsible for checking important communications and making appropriate arrangements.',
        },
        {
          p: 'Hoof & Home is not responsible for misunderstandings, missed messages, delayed responses or failures to act on information shared between users, except where directly caused by our breach of these terms or failure to exercise reasonable care and skill.',
        },
      ],
    },
    {
      heading: '9. The Platform and service availability',
      body: [
        {
          p: 'We aim to provide a reliable, secure and accessible service. However, we do not guarantee that the Platform will always be available, uninterrupted, error-free or compatible with every device, browser or operating system.',
        },
        {
          p: 'Access may occasionally be interrupted by:',
        },
        {
          ul: [
            'Planned maintenance or updates.',
            'Technical faults or system failures.',
            'Internet or mobile network problems.',
            'Hosting provider or third-party service interruptions.',
            'Cyberattacks or other security incidents.',
            'Events outside our reasonable control.',
          ],
        },
        {
          p: 'We may update, modify, add, suspend or remove features where reasonably necessary to maintain, improve or develop the Platform.',
        },
        {
          p: 'Where practical, we will give advance notice of significant changes or planned interruptions.',
        },
        {
          p: 'We are not responsible for failures or interruptions caused by third-party services, internet providers, device manufacturers or circumstances outside our reasonable control. This does not exclude responsibility where the law requires us to accept it.',
        },
      ],
    },
    {
      heading: '10. Third-party services and links',
      body: [
        {
          p: 'The Platform may use or link to third-party services, websites, payment providers, hosting providers or other external systems.',
        },
        {
          p: 'These services may have their own terms, conditions and privacy policies.',
        },
        {
          p: 'We do not control and are not responsible for the content, availability, security, policies or performance of third-party services.',
        },
        {
          p: 'Your use of those services may be subject to separate agreements between you and the relevant provider.',
        },
      ],
    },
    {
      heading: '11. Intellectual property',
      body: [
        {
          p: 'All intellectual property rights in the Hoof & Home website, app, branding, logos, designs, software, layouts, features and original content belong to Hoof & Home or our relevant licensors.',
        },
        {
          p: 'You may use the Platform for its intended purpose but must not reproduce, copy, distribute, sell, modify or commercially exploit any part of it without our prior written permission.',
        },
        {
          p: 'Nothing in these terms gives you ownership of our software, branding or intellectual property.',
        },
      ],
    },
    {
      heading: '12. Our responsibility and limitation of liability',
      body: [
        {
          p: 'We want to be clear about what Hoof & Home is responsible for and what falls outside our control.',
        },
        {
          p: 'We are responsible for providing our Platform with reasonable care and skill and for meeting the obligations placed upon us by applicable law.',
        },
        {
          p: 'Hoof & Home is not responsible for the day-to-day operation, management or activities of any livery yard or for the conduct, decisions or agreements of its users.',
        },
        {
          p: 'To the fullest extent permitted by law, we are not liable for losses, costs, claims or damages arising from:',
        },
        {
          ul: [
            'The actions, omissions, negligence or misconduct of yard owners, staff, horse owners or other users.',
            'The care, handling, management, health, welfare, injury, illness or death of any horse or animal.',
            'Personal injury, property damage or accidents occurring at a yard or equestrian facility, except where caused by our own negligence or other legally actionable conduct.',
            'Disputes relating to livery agreements, yard rules, fees, invoices, payments, services or arrangements between users.',
            'Incorrect, incomplete, outdated or misleading information entered or shared by users.',
            'Decisions made by users based on information, records, reminders or notifications available through the Platform.',
            'Missed, delayed, undelivered or unread messages, reminders or notifications, except where caused by our breach of legal obligations.',
            'Losses arising from users failing to maintain their own copies of important information or records, except where we are legally responsible for that loss.',
            "Unauthorised access resulting from a user's failure to protect their login details or account security.",
            'Interruptions or failures caused by third-party services, internet connections, devices or circumstances outside our reasonable control.',
          ],
        },
        {
          p: 'We will not be liable for losses that were not reasonably foreseeable when you agreed to these terms.',
        },
        {
          p: 'Where you use the Platform for business purposes, we will not be liable, to the extent permitted by law, for loss of profits, loss of business, loss of anticipated savings or indirect or consequential losses.',
        },
        {
          p: 'Nothing in this section excludes or restricts liability for:',
        },
        {
          ul: [
            'Death or personal injury caused by our negligence.',
            'Fraud or fraudulent misrepresentation.',
            'Any breach of your statutory consumer rights.',
            'Any liability which cannot legally be excluded or restricted under applicable law.',
          ],
        },
        {
          p: 'Where we are legally responsible for a loss, our responsibility will be assessed in accordance with applicable law, including any relevant contribution to the loss by other parties.',
        },
        {
          p: 'Nothing in these terms is intended to remove or restrict any legal rights or remedies you may have.',
        },
      ],
    },
    {
      heading: '13. Suspension and termination',
      body: [
        {
          p: 'You may stop using the Platform at any time.',
        },
        {
          p: 'Horse owners and staff can leave a yard through their profile settings.',
        },
        {
          p: 'To close your account completely, use the "Delete my account" option within your profile.',
        },
        {
          p: 'Yard owners can initiate removal of their yard through Yard Settings, under "Your Data". Where the Platform provides a seven-day deletion period, the yard and its associated information will be permanently deleted after that period, subject to any legal obligations requiring us to retain certain information.',
        },
        {
          p: 'We may suspend or terminate access where:',
        },
        {
          ul: [
            'These terms have been seriously or repeatedly breached.',
            'An account is being used unlawfully or fraudulently.',
            'There is a risk to the security or integrity of the Platform.',
            'We are legally required to do so.',
            'Continued provision of the service is no longer commercially or technically viable.',
          ],
        },
        {
          p: 'Where reasonably possible, we will provide notice and an opportunity to resolve the issue before taking action.',
        },
        {
          p: 'Termination does not affect any rights or obligations that arose before the account was closed.',
        },
      ],
    },
    {
      heading: '14. Changes to these terms',
      body: [
        {
          p: 'We may update these terms from time to time to reflect changes to our services, business operations or legal obligations.',
        },
        {
          p: 'Where a change is significant, we will take reasonable steps to notify users in advance through the Platform or by email.',
        },
        {
          p: 'The latest version will always be available on our website.',
        },
        {
          p: 'Your continued use of the Platform after updated terms take effect constitutes acceptance of those changes, where permitted by law. If you do not agree with an update, you may stop using the Platform and close your account.',
        },
      ],
    },
    {
      heading: '15. General',
      body: [
        {
          p: 'If any provision of these terms is found to be unlawful, invalid or unenforceable, the remaining provisions will continue to apply.',
        },
        {
          p: 'If we do not immediately enforce a right under these terms, this does not mean we have waived that right.',
        },
        {
          p: 'These terms form the agreement between you and Hoof & Home in relation to your use of the Platform and replace any previous terms relating to that use.',
        },
      ],
    },
    {
      heading: '16. Governing law',
      body: [
        {
          p: 'These terms are governed by the laws of England and Wales.',
        },
        {
          p: 'If you are a consumer living in Scotland or Northern Ireland, you may also have the right to bring proceedings in the courts of your home jurisdiction.',
        },
        {
          p: 'Nothing in these terms affects any mandatory legal rights you may have under the laws of the country in which you live.',
        },
      ],
    },
    {
      heading: '17. Contact us',
      body: [
        {
          p: 'If you have any questions, concerns or complaints about these terms or the Platform, please contact:',
        },
        {
          p: 'Hoof & Home\nEmail: hello@hoofandhome.co.uk\nWebsite: https://hoofandhome.co.uk',
        },
        {
          p: '**Related document:** Please also read our Privacy & Cookies Policy for information about how we collect, use, store and protect your personal information.',
        },
      ],
    },
  ],
};
