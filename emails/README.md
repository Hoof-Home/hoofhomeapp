# Welcome emails (Loops)

One per kind of sign-up. Each folder is a Loops custom email: `index.mjml` plus an `img` folder.

| Folder | Trigger event | Subject |
| --- | --- | --- |
| `welcome-yard-owner` | `yardOwnerSignedUp` | Welcome to Hoof & Home: let's set up your yard |
| `welcome-horse-owner` | `horseOwnerSignedUp` (when they join a yard) | Welcome to Hoof & Home: let's add your horse |
| `welcome-staff` | `staffJoined` | You've joined {contact.yardName} on Hoof & Home |

## Already in Loops

The three emails are set up in Loops as draft workflows ("Welcome: yard owner", "Welcome: horse owner" and "Welcome: staff"), with their triggers, subjects and fallbacks. They use Loops' own editor format, so edit the wording there. The files here are the original designed versions, kept in case you want to use those instead.

## Upload these versions instead

1. Zip the contents of a folder, so `index.mjml` is at the top of the zip: `cd emails/welcome-staff && zip -r ../../welcome-staff.zip .`
2. In Loops, make a workflow with the **Event received** trigger, set to run **One time** per contact.
3. Add an email, open **Code** in the editor's styling options and upload the zip.
4. Set the subject, and a fallback for each personal field. Without a fallback, Loops doesn't send to a contact with no value.

## Personal fields

- `{contact.firstName}`: all three. Suggested fallback: "there".
- `{contact.yardName}`: yard owner and staff. Add `yardName` as a custom contact property in Loops. Suggested fallback: "your yard".
- `{unsubscribe_link}`: filled in by Loops. Keep it: workflow emails need it.

## How they're sent

The server sends Loops the event, with the person's email, first name and yard name, when they join a yard (`supabase/migrations/20261222000000_welcome_emails.sql`). To switch it on, follow *Connect the server*, step 7, in the main README. The Loops API key is kept on the server, never in the app.

Button names and menu paths match the app. If you rename one in the app, change it here too.
