# Welcome emails (Loops)

One per kind of sign-up. Each folder is a Loops custom email: `index.mjml` plus an `img` folder.

| Folder | Suggested trigger event | Subject |
| --- | --- | --- |
| `welcome-yard-owner` | `yardOwnerSignedUp` | Welcome to Hoof & Home: let's set up your yard |
| `welcome-horse-owner` | `horseOwnerSignedUp` (with or without a yard code) | Welcome to Hoof & Home: let's add your horse |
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

## Not sent by the app yet

Accounts are saved on each person's device. The server described in the main README's next steps would create the Loops contact and send the event. Keep the Loops API key on that server, never in the app.

Button names and menu paths match the app. If you rename one in the app, change it here too.
