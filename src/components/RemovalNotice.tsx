import React, { useState } from 'react';

import {
  NOTICE_DAYS,
  cancelNotice,
  giveNotice,
  noticeLeft,
  noticeText,
  servicesOffText,
  setNoticeRequests,
} from '@/data/closing';
import { useMe, useStore } from '@/data/store';
import type { User } from '@/data/types';
import { addDays, balance, formatDate, money, today } from '@/data/util';
import { space } from '@/theme';

import { confirmRemove } from './people';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Body, Button, Card, Checkbox, Row, Small, Strong } from './ui';
import { DownloadMyData } from './YardData';

const firstName = (u: User) => u.name.split(' ')[0];
const extrasLabel = (u: User) => `${firstName(u)} can ask for extras until then`;

/** On the server everyone who can log in has an id like this. Someone added by hand doesn't until they join. */
const LOGIN_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Removing someone, for wherever there's a button for it. A horse owner gets notice, asked about in `sheet`, which the
 * screen shows. Yard staff, and anyone added by hand who has never logged in, have nothing to download, so they go at once.
 */
export function useRemove(then?: () => void) {
  const { db, mutate, backend } = useStore();
  const [asking, setAsking] = useState<User>();
  const remove = (u: User) => {
    if (u.role === 'owner' && (backend === 'demo' || LOGIN_ID.test(u.id))) setAsking(u);
    else confirmRemove(db, u, mutate, then);
  };
  return { remove, sheet: asking && <GiveNotice owner={asking} onClose={() => setAsking(undefined)} /> };
}

/** Asks the yard owner to confirm, and whether the horse owner can still ask for extras meanwhile. */
function GiveNotice({ owner, onClose }: { owner: User; onClose: () => void }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const [canRequest, setCanRequest] = useState(true);
  const first = firstName(owner);
  const until = formatDate(addDays(today(), NOTICE_DAYS), { year: true });
  const horses = db.horses.filter((h) => h.ownerId === owner.id).map((h) => h.name);
  const owed = balance(db, owner.id);
  return (
    <Sheet
      onClose={onClose}
      title={`Remove ${owner.name}?`}
      footer={
        <Button
          variant="danger"
          icon="user-x"
          label={`Give ${NOTICE_DAYS} days’ notice`}
          onPress={() => {
            mutate((d) => giveNotice(d, owner.id, me.id, canRequest));
            onClose();
            toast(`${first} has been told`);
          }}
        />
      }
    >
      <Body style={{ marginBottom: space.md }}>
        {first} will be told now, and has until {until} to download their data. Then they won’t see {db.yard.name} any more
        {horses.length ? `, and ${horses.join(' & ')} will come off the yard’s list with their care records` : ''}.
      </Body>
      <Small style={{ marginBottom: space.md }}>
        {owed > 0.005 ? `They still owe ${money(owed)}: their invoices stay in Billing.` : 'Their invoices stay in Billing.'} You
        can change your mind until then.
      </Small>
      <Checkbox label={extrasLabel(owner)} value={canRequest} onChange={setCanRequest} />
    </Sheet>
  );
}

/** On a horse owner's page while they're on notice: when they leave, whether they can ask for extras, and a way to keep them. */
export function OwnerNotice({ owner }: { owner: User }) {
  const { db, mutate } = useStore();
  const { notice } = owner;
  if (!notice) return null;
  const first = firstName(owner);
  return (
    <Card tone="rose" style={{ marginBottom: space.lg }}>
      <Strong style={{ marginBottom: space.xs }}>
        {first} leaves {db.yard.name} on {formatDate(notice.until, { year: true })}
      </Strong>
      <Small style={{ marginBottom: space.sm }}>
        {noticeLeft(notice.until)} They’ve been told, and can download their data until then.
      </Small>
      <Checkbox
        label={extrasLabel(owner)}
        value={notice.canRequest}
        onChange={(v) => mutate((d) => setNoticeRequests(d, owner.id, v))}
      />
      <Row style={{ marginTop: space.sm }}>
        <Button
          small
          variant="secondary"
          icon="rotate-ccw"
          label={`Keep ${first} at the yard`}
          onPress={() => {
            mutate((d) => cancelNotice(d, owner.id));
            toast(`${first} is staying, and has been told`);
          }}
        />
      </Row>
    </Card>
  );
}

/** For a horse owner on notice: when they lose the yard, and a button to download their data. */
export function NoticeBanner() {
  const { db } = useStore();
  const me = useMe();
  const notice = me.role === 'owner' ? me.notice : undefined;
  if (!notice) return null;
  return (
    <Card tone="rose" style={{ marginBottom: space.lg }}>
      <Strong style={{ marginBottom: space.xs }}>You’re being removed from {db.yard.name}</Strong>
      <Small style={{ marginBottom: space.md }}>
        {noticeText(db, notice.until)} {noticeLeft(notice.until)}
        {notice.canRequest ? '' : ` ${servicesOffText}`}
      </Small>
      <Row>
        <DownloadMyData small />
      </Row>
    </Card>
  );
}
