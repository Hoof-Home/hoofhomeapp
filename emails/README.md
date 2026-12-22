# Welcome emails

One per kind of sign-up. Paste the HTML into your email tool as a custom HTML email.

| Send when someone… | File | Subject |
| --- | --- | --- |
| sets up a yard | `welcome-yard-owner.html` | Welcome to Hoof & Home: let's set up your yard |
| signs up as a horse owner (with or without a yard code) | `welcome-horse-owner.html` | Welcome to Hoof & Home: let's add your horse |
| joins with a staff code | `welcome-staff.html` | You've joined {{yard_name}} on Hoof & Home |

- **Merge fields:** `{{first_name}}` (all three) and `{{yard_name}}` (yard owner and staff). Change them to your email tool's own format.
- **Logo:** loaded from `https://hoofandhome.co.uk/img/logo-cream.png`, so keep that file on the website.
- **Not sent by the app yet:** accounts are saved on each person's device, so sending these automatically needs the server described in the main README's next steps.
- Button names and menu paths match the app. If you rename one in the app, change it here too.
