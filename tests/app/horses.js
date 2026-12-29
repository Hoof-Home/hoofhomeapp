// A horse's page: adding and changing one, its records and photos, vet care, and moving stable.
const { test, ok, same, call, day, label } = require('../support/helpers');

const horse = (yard, id) => yard.horses.find((h) => h.id === id);
const strangles = (yard) => horse(yard, 'h_bramble').vaccinations.find((v) => v.type === 'Strangles');
/** Waits for a picture this many dots wide. */
const picture = (page, width) =>
  page.waitForFunction((w) => [...document.images].some((i) => i.naturalWidth === w), width, { timeout: 15000 });

/* ---------- Adding, changing and removing one ---------- */

test('yard adds a horse for an owner', async ({ go, tap, fill, see, db, page }) => {
  await go('/horse/edit');
  ok(await page.getByRole('button', { name: 'Add horse' }).isDisabled(), 'needs a name');
  await tap(/Belongs to/);
  await tap('James Carter', { role: 'radio' });
  await fill('Name', '  Treacle ');
  await fill('Breed', 'Cob');
  await tap('Mare', { role: 'radio', exact: true });
  await tap(/^Colour/);
  await tap('Bay', { role: 'radio', exact: true });
  await fill('Year born', '2015');
  await see(`${new Date().getFullYear() - 2015} years old`);
  await tap(/^Stable:/);
  await tap('Mews 1', { role: 'radio' });
  await tap('Add horse');
  await see('Treacle added');
  const h = (await db()).horses.find((x) => x.name === 'Treacle');
  same(
    [h.ownerId, h.breed, h.sex, h.colour, h.yearOfBirth, h.barn, !!h.stableId],
    ['u_james', 'Cob', 'Mare', 'Bay', 2015, 'Mews Stables', true],
    'horse',
  );
  await see('Mews 1');
});

test('owner sets up another horse, step by step', { tag: '@olivia' }, async ({ go, tap, fill, see, db, page }) => {
  await go('/setup/horse?fresh=1');
  await tap('Next');
  await see('Give your horse a name');
  await fill('Name', 'bramble');
  await tap('Next');
  await see('is already added');
  await fill('Name', 'Fig');
  await fill('Breed', 'Welsh D');
  await tap('Next');
  await fill('Morning feed', '1 scoop chaff');
  await page.getByRole('checkbox', { name: 'Hay', exact: true }).click();
  await tap('Next');
  await page.getByRole('checkbox', { name: 'Straw' }).click();
  await tap('Next');
  await tap(/^Date given/);
  await tap('Done');
  await fill('Vet or practice', 'Ashby Equine Vets');
  await tap('Next');
  await fill('Anything the yard team should know', 'Escape artist');
  await tap('Next');
  await fill('Your mobile', '07700 900999');
  await tap('Finish', { exact: true });
  await see('Fig is all set up');
  await see('Still to add');
  const yard = await db();
  const h = yard.horses.find((x) => x.name === 'Fig');
  same(
    [h.ownerId, h.breed, h.feeding.am, h.feeding.forage, h.bedding, h.quirks, h.contacts.vet.name],
    ['u_olivia', 'Welsh D', '1 scoop chaff', ['Hay'], ['Straw'], 'Escape artist', 'Ashby Equine Vets'],
    'horse',
  );
  same(yard.users.find((u) => u.id === 'u_olivia').phone, '07700 900999', 'phone');
});

test('changing one part changes only that part', async ({ go, tap, fill, see, db, path, page }) => {
  await go('/horse/h_bramble');
  const was = horse(await db(), 'h_bramble');
  await page.getByRole('button', { name: 'Edit', exact: true }).nth(1).click();
  await see('Morning feed');
  ok(/part=feeding/.test(path()), path());
  await fill('Morning feed', '2 scoops oats');
  await tap('Save');
  await see('Saved');
  await see('2 scoops oats');
  const now = horse(await db(), 'h_bramble');
  same(now.feeding.am, '2 scoops oats', 'feed');
  same({ ...now, feeding: 0 }, { ...was, feeding: 0 }, 'nothing else changed');
});

test('odd years are questioned', async ({ go, fill, see }) => {
  await go('/horse/edit?id=h_bramble');
  await fill('Year born', '2199');
  await see('Check the year.');
});

test('yard removes a horse and its visits', async ({ go, tap, see, db }) => {
  await go('/yard/horses');
  await tap(/Pip/, { role: 'link' });
  await tap('More for Pip');
  await tap('Remove Pip from the yard');
  await see('This can’t be undone');
  await tap('Remove', { exact: true });
  await see('Pip removed');
  const yard = await db();
  ok(!horse(yard, 'h_pip') && !yard.visits.some((v) => v.horseId === 'h_pip'), 'gone');
});

test('owner removes their own horse', { tag: '@olivia' }, async ({ go, tap, see, db }) => {
  await go('/owner/horses');
  await tap(/Pip/, { role: 'link' });
  await tap('More for Pip');
  await tap('Remove this horse');
  await tap('Remove', { exact: true });
  await see('Pip removed');
  ok(!horse(await db(), 'h_pip'), 'gone');
});

/* ---------- Records and photos ---------- */

test('vaccination: add, fix the date, remove, undo', async ({ go, tap, see, db }) => {
  await go('/horse/record?id=h_bramble&type=vaccination');
  await tap(/^Vaccine/);
  await tap('Strangles', { role: 'radio' });
  await tap('Day before');
  await tap('Save');
  await see(/added/);
  let v = strangles(await db());
  same([v.date, v.nextDue], [day(-1), day(364)], 'dates');
  await tap(/^Strangles/, { role: 'link' });
  await tap('Day before');
  await tap('Save changes');
  await see('Saved');
  v = strangles(await db());
  same([v.date, v.nextDue], [day(-2), day(363)], 'booster moves with it');
  await tap(/^Strangles/, { role: 'link' });
  await tap('Remove this vaccination');
  await tap('Remove', { exact: true });
  await see('Vaccination removed');
  ok(!strangles(await db()), 'gone');
  await tap('Undo');
  ok(strangles(await db()), 'back');
});

test('training: log, change, remove', { tag: '@olivia' }, async ({ go, tap, see, db, fill }) => {
  await go('/horse/record?id=h_bramble&type=training');
  await tap('Hack', { role: 'radio', exact: true });
  await tap('90 min');
  await fill('How did it go?', 'Over the downs');
  await tap('Save');
  await see(/Hack · 90 min/);
  const t = horse(await db(), 'h_bramble').training.find((x) => x.notes === 'Over the downs');
  same([t.type, t.minutes, t.date], ['Hack', 90, day(0)], 'session');
  await tap(/Hack · 90 min/, { role: 'link' });
  await fill('How many minutes?', '75');
  await tap('Save changes');
  await see(/Hack · 75 min/);
  await tap(/Hack · 75 min/, { role: 'link' });
  await tap('Remove this session');
  await tap('Remove', { exact: true });
  await see('Session removed');
  ok(!horse(await db(), 'h_bramble').training.some((x) => x.id === t.id), 'gone');
});

test(
  'a passport photo is made smaller, shown, opened, removed',
  { tag: '@olivia' },
  async ({ go, tap, photo, see, db, page, home }) => {
    await go('/horse/record?id=h_bramble&type=document');
    await photo('Choose a photo');
    await picture(page, 1600);
    await tap('Save');
    await see('Passport');
    const { image } = horse(await db(), 'h_bramble').documents.find((d) => d.kind === 'passport');
    if (home) {
      const files = await call(`files?yard=${home.yard}`);
      same(files.length, 1, 'one file');
      ok(files[0].size < 900_000 && files[0].mime === 'image/jpeg', `small enough: ${files[0].size}`);
      ok(image.startsWith('hh-file:'), image.slice(0, 40));
    } else ok(image.length < 1_200_000, `small enough: ${image.length}`);
    await tap(/^Passport\. Passport/, { role: 'link' });
    await tap('Change or remove');
    await tap('Remove this document');
    await tap('Remove', { exact: true });
    await see('Document removed');
  },
);

test('a file that isn’t a picture is refused kindly', { tag: '@olivia' }, async ({ go, photo, see }) => {
  await go('/horse/record?id=h_bramble&type=document');
  await photo('Choose a photo', { name: 'odd.heic', mimeType: 'image/heic', buffer: Buffer.from('nope') });
  await see('That picture couldn’t be opened');
});

test('horse photo: small, and shown in the list', { tag: '@olivia' }, async ({ go, photo, page, db, home }) => {
  await go('/horse/h_bramble');
  await photo('Add a photo');
  await picture(page, 800);
  ok(horse(await db(), 'h_bramble').photo, 'saved');
  if (home) {
    const [file] = await call(`files?yard=${home.yard}`);
    ok(file.size < 300_000, `small enough: ${file.size}`);
  }
  let links = 0;
  page.on('request', (r) => {
    if (/object\/sign\/yard-files$/.test(r.url()) && r.method() === 'POST') links++;
  });
  await go('/owner/horses');
  await picture(page, 800);
  same(links, 0, 'times it asked where the picture is, having been told already');
});

test('paperwork: the yard ticks it, and the owner sees when', async ({ go, see, text, db, as, page }) => {
  await go('/horse/h_bramble');
  await see('Only you can tick these. The owner sees the dates on their Account page.');
  await page.getByRole('checkbox', { name: 'Yard induction done' }).click();
  same(horse(await db(), 'h_bramble').paperwork.induction?.by, 'u_yard', 'ticked by');
  await as('u_olivia', '/owner/account');
  await see('Your paperwork');
  const today = label(0).replace(/^\w+ /, ''); // such as "29 Dec"
  ok(new RegExp(`Yard induction done · Bramble\\s+Done ${today}`).test(await text()), 'done, and when');
  ok(/Livery contract signed · Bramble\s+Not yet/.test(await text()), 'not done yet');
});

test('paperwork: “Only you see this” when nobody else does', async ({ prep, go, see, gone }) => {
  await prep((yard) => {
    horse(yard, 'h_pip').ownerId = yard.users.find((u) => u.role === 'yard').id; // the yard's own horse
  });
  await go('/horse/h_pip');
  await see('Only you see this.');
  await go('/horse/h_bramble');
  await gone('Only you see this.');
  await prep((yard) => {
    yard.yard.features = { billing: false }; // so there's no Account page
  });
  await go('/horse/h_bramble');
  await see('Only you see this.');
});

/* ---------- Vet care, and where they live ---------- */

test('vet care: mark, note, all better, undo', { tag: '@olivia' }, async ({ go, tap, fill, see, db }) => {
  const vetCare = async () => {
    const { underVetCare, vetCareNote } = horse(await db(), 'h_bramble');
    return [!!underVetCare, vetCareNote];
  };
  await go('/horse/h_bramble');
  await tap(/Mark as under vet care/, { role: 'link' });
  await fill('What the yard needs to know', 'Box rest, two weeks');
  await tap('Save');
  await see('Under vet care');
  same(await vetCare(), [true, 'Box rest, two weeks'], 'marked');
  await tap('All better');
  await see('no longer under vet care');
  same((await vetCare())[0], false, 'cleared');
  await tap('Undo');
  same(await vetCare(), [true, 'Box rest, two weeks'], 'undone');
});

test('move: swap two horses, then into an empty stable', async ({ go, tap, see, db }) => {
  await go('/horse/h_bramble');
  const was = await db();
  const [bramble, pip] = ['h_bramble', 'h_pip'].map((id) => horse(was, id).stableId);
  await tap('Move stable');
  await tap(/^Stable:/);
  await tap(/swap with Pip/, { role: 'radio' });
  await tap('Swap with Pip', { exact: true });
  await see('Bramble and Pip have swapped');
  const yard = await db();
  same([horse(yard, 'h_bramble').stableId, horse(yard, 'h_pip').stableId], [pip, bramble], 'swapped');
  await go('/yard/yard');
  await tap(/Bottom 1, empty/);
  await tap(/^M?\s*Monty/, { role: 'link' });
  await see('Monty is now in Bottom 1');
  same(horse(await db(), 'h_monty').barn, 'Bottom Barn', 'barn follows');
});

/* ---------- Who sees what ---------- */

test('staff see care, not passports or vaccinations, and can’t change it', { tag: '@staff' }, async ({ go, see, gone, page }) => {
  await go('/horse/h_bramble');
  await see('Feeding');
  await gone('Vaccinations');
  await gone('Passport');
  same(await page.getByRole('button', { name: 'Edit', exact: true }).count(), 0, 'Edit buttons');
  await go('/horse/edit?id=h_bramble');
  await gone('Morning feed');
});

test('owner can’t open another owner’s horse', { tag: '@olivia' }, async ({ go, see, text }) => {
  await go('/horse/h_monty');
  await see(/only see your own horses|isn’t on the yard/);
  ok(!/James|Vet care|Feeding/.test(await text()), 'nothing leaks');
});
