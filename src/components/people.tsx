import { Text, View } from 'react-native';

import { Button, Card, Checkbox, Row, Small, Spacer, confirm } from '@/components/ui';
import type { DB, User } from '@/data/types';
import { balance, formatDate, money } from '@/data/util';
import { removeFromYard } from '@/data/yards';
import { colors, fonts, space } from '@/theme';
import { shareText } from '@/data/share';

/** Asks the yard owner to confirm, then takes the person out of the yard. */
export function confirmRemove(db: DB, u: User, mutate: (r: (d: DB) => void) => void, then?: () => void) {
  const horses = db.horses.filter((h) => h.ownerId === u.id).map((h) => h.name);
  const owed = balance(db, u.id);
  const parts = [
    `Remove ${u.name} from ${db.yard.name}? They won't see the yard any more.`,
    horses.length ? `${horses.join(' & ')} will come off the yard's list, with their care records.` : '',
    owed > 0 ? `They still owe ${money(owed)}: their invoices stay in Billing.` : 'Their invoices stay in Billing.',
  ];
  confirm(
    parts.filter(Boolean).join(' '),
    () => {
      mutate((d) => removeFromYard(d, u.id, 'removed'));
      then?.();
    },
    'Remove',
  );
}

/** The yard's checklist for one horse owner: tick boxes, with who ticked each and when. */
export function OwnerChecklist({
  db,
  owner,
  meId,
  mutate,
}: {
  db: DB;
  owner: User;
  meId: string;
  mutate: (r: (d: DB) => void) => void;
}) {
  const items = db.yard.checklist ?? [];
  if (!items.length) return <Small>No checklist items yet. Add them in Settings → Users.</Small>;
  const done = items.filter((i) => owner.checks?.[i.id]).length;
  return (
    <View>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: colors.forest, marginBottom: space.sm }}>
        {done === items.length ? 'All done' : `${done} of ${items.length} done`}
      </Text>
      {items.map((i) => {
        const c = owner.checks?.[i.id];
        const by = c && db.users.find((u) => u.id === c.by)?.name.split(' ')[0];
        return (
          <View key={i.id} style={{ marginBottom: space.xs }}>
            <Checkbox
              label={i.label}
              value={!!c}
              onChange={(v) =>
                mutate((d) => {
                  const u = d.users.find((x) => x.id === owner.id);
                  if (!u) return;
                  const checks = { ...u.checks };
                  if (v) checks[i.id] = { at: new Date().toISOString(), by: meId };
                  else delete checks[i.id];
                  u.checks = checks;
                })
              }
            />
            {c && (
              <Small style={{ marginLeft: 32, marginTop: -4, marginBottom: 6 }}>
                Ticked {by ? `by ${by} ` : ''}on {formatDate(c.at.slice(0, 10))}
              </Small>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** "3 of 5 done", for lists of people. */
export function checklistSummary(db: DB, u: User): string | undefined {
  const items = db.yard.checklist ?? [];
  if (!items.length || u.role !== 'owner') return undefined;
  const done = items.filter((i) => u.checks?.[i.id]).length;
  return done === items.length ? 'Checklist done' : `Checklist ${done}/${items.length}`;
}

/** The staff invite: a code to share with yard staff, who join with it as staff rather than as horse owners. */
export function StaffInvite({ db }: { db: DB }) {
  const code = db.yard.staffCode;
  if (!code) return null;
  const message = `You're invited to join ${db.yard.name} on Hoof & Home as staff. Download the app, create an account and enter the staff code ${code}`;
  return (
    <Card style={{ marginBottom: space.lg }}>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>Invite staff</Text>
      <Small style={{ marginTop: 4 }}>
        Send this to your yard staff. They enter the staff code when they sign up and join {db.yard.name} as staff: they see horse
        care and requests, but not passports, vaccinations or billing.
      </Small>
      <Spacer h={space.md} />
      <Text
        selectable
        accessibilityLabel={`Staff code ${code}`}
        style={{ fontFamily: fonts.sansBold, fontSize: 22, letterSpacing: 2, color: colors.saddle, textAlign: 'center' }}
      >
        {code}
      </Text>
      <Spacer h={space.md} />
      <Row style={{ justifyContent: 'center' }}>
        <Button small icon="share" label="Share staff invite" onPress={() => shareText(message)} />
      </Row>
    </Card>
  );
}
