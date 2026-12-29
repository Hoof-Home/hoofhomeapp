// Every page of the phone apps, drawn as each kind of person. Fails on an error, a page that fell over, odd words, a blank
// page, and anything React complains about: see `wrong` in support/phone.js.
import { olivia, nobody, staff, yard } from '../support/pages';
import { go, signIn } from '../support/phone';

test.each([
  ...yard.map((url) => ['u_yard', url]),
  ...staff.map((url) => ['u_staff', url]),
  ...olivia.map((url) => ['u_olivia', url]),
  ...nobody.map((url) => ['nobody', url]),
])('%s opens %s', async (who, url) => {
  await signIn(who);
  await go(url);
});
