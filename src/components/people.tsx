import { Text, View } from 'react-native';

import { Button, Card, Checkbox, Row, Small, Spacer, confirm } from '@/components/ui';
import type { DB, User } from '@/data/types';
import { balance, formatDate, money } from '@/data/util';
import { removeFromYard } from '@/data/yards';
import { colors, fonts, space } from '@/theme';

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
