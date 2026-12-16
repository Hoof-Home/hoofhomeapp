import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { saveCsv } from '@/data/accounts';
import {
  CLOSE_DAYS,
  NOTICE_DAYS,
  cancelNotice,
  closeYard,
  daysLeft,
  deletionNotice,
  giveNotice,
  keepYard,
  noticeDaysLeft,
  noticeText,
  setNoticeRequests,
} from '@/data/closing';
import { dataFileName, ownerDataRows, yardDataRows } from '@/data/export';
import { useMe, useStore } from '@/data/store';
import type { User } from '@/data/types';
import { addDays, formatDate, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';

import { Body, Button, Card, Checkbox, Row, Small } from './ui';

const heading = { fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink, marginBottom: space.xs } as const;

/** The yard owner downloads everything the yard holds as one CSV file. */
export function DownloadYardData({ small }: { small?: boolean }) {
  const { db } = useStore();
  return (
    <Button
      small={small}
      variant="secondary"
      icon="download"
      label="Download yard data (CSV)"
      onPress={() => saveCsv(dataFileName(`${db.yard.name} yard`, today()), yardDataRows(db))}
    />
  );
}

/** A horse owner downloads their own data (them, their horses, invoices, messages) as one CSV file. */
export function DownloadMyData({ small }: { small?: boolean }) {
  const { db } = useStore();
  const me = useMe();
  return (
    <Button
      small={small}
      variant="secondary"
      icon="download"
      label="Download my data (CSV)"
      onPress={() => saveCsv(dataFileName(me.name, today()), ownerDataRows(db, me))}
    />
  );
}

/** Yard settings › Your data: download everything, and remove the yard from Hoof & Home (two clicks to confirm). */
export function RemoveYard() {
  const { db, mutate } = useStore();
  const me = useMe();
  const [asking, setAsking] = useState(false);
  const closing = db.yard.closing;

  return (
    <>
      <Card style={{ marginBottom: space.lg }}>
        <Text style={heading}>Download your data</Text>
        <Small style={{ marginBottom: space.md }}>
          Everything {db.yard.name} holds in Hoof & Home (people, horses, health records, requests, invoices, payments, lessons,
          events and messages) in one CSV file that opens in Excel or Google Sheets.
        </Small>
        <Row>
          <DownloadYardData />
        </Row>
      </Card>

      {closing ? (
        <Card tone="rose">
          <Text style={heading}>Removal confirmed</Text>
          <Body style={{ marginBottom: space.sm }}>{deletionNotice(db)}</Body>
          <Small style={{ marginBottom: space.md }}>
            {daysLeft(db) === 0 ? 'This is the last day.' : `${daysLeft(db)} day${daysLeft(db) === 1 ? '' : 's'} left.`} Horse
            owners have been told and offered their data as a CSV file. Download your own data before then.
          </Small>
          <Row>
            <Button icon="rotate-ccw" label={`Keep ${db.yard.name}`} onPress={() => mutate((d) => keepYard(d))} />
          </Row>
        </Card>
      ) : (
        <Card>
          <Text style={heading}>Remove yard from Hoof & Home</Text>
          <Small style={{ marginBottom: space.md }}>
            Closes {db.yard.name} in the app for everyone. Horse owners and staff are told, and each horse owner is offered their
            own data as a CSV file. The yard's data stays for {CLOSE_DAYS} days only, then it is deleted permanently.
          </Small>
          {!asking ? (
            <Row>
              <Button variant="danger" icon="trash-2" label="Remove yard from app" onPress={() => setAsking(true)} />
            </Row>
          ) : (
            <View
              accessibilityLabel="Confirm removing the yard"
              style={{ backgroundColor: colors.roseSoft, borderRadius: 12, padding: space.md, gap: space.sm }}
            >
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.rose }}>
                Are you sure you want to remove {db.yard.name}?
              </Text>
              <Body>
                Once you confirm, all of the yard's data stays in Hoof & Home for {CLOSE_DAYS} days only. After that it is deleted
                permanently and can't be got back. Download anything you want to keep first.
              </Body>
              <Row style={{ flexWrap: 'wrap' }}>
                <Button
                  variant="danger"
                  icon="trash-2"
                  label={`Yes, remove ${db.yard.name}`}
                  onPress={() => {
                    mutate((d) => closeYard(d, me.id));
                    setAsking(false);
                  }}
                />
                <Button variant="secondary" label="No, keep my yard" onPress={() => setAsking(false)} />
              </Row>
            </View>
          )}
        </Card>
      )}
    </>
  );
}

/** A strip at the top of Today while the yard is being removed, for everyone at the yard. */
export function ClosingBanner() {
  const { db } = useStore();
  const me = useMe();
  if (!db.yard.closing) return null;
  return (
    <Card tone="rose" style={{ marginBottom: space.lg }}>
      <Text style={heading}>{db.yard.name} is leaving Hoof & Home</Text>
      <Small style={{ marginBottom: me.role === 'staff' ? 0 : space.md }}>{deletionNotice(db)}</Small>
      {me.role === 'owner' && (
        <Row>
          <DownloadMyData small />
        </Row>
      )}
      {me.role === 'yard' && (
        <Row style={{ flexWrap: 'wrap' }}>
          <DownloadYardData small />
          <Button
            small
            label="Keep or manage"
            onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Your data' } })}
          />
        </Row>
      )}
    </Card>
  );
}

const left = (n: number) => (n === 0 ? 'This is the last day.' : `${n} day${n === 1 ? '' : 's'} left.`);

/**
 * The yard owner removes a horse owner: they're given NOTICE_DAYS days to download their data, and the yard owner
 * chooses whether they can still request services and extras meanwhile. While on notice, this shows the date, the
 * requests switch and a way to keep them.
 */
export function OwnerNotice({ owner, open = false }: { owner: User; open?: boolean }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const [asking, setAsking] = useState(open);
  const [canRequest, setCanRequest] = useState(true);
  const first = owner.name.split(' ')[0];
  const notice = owner.notice;

  if (notice)
    return (
      <Card tone="rose" style={{ marginBottom: space.lg }}>
        <Text style={heading}>
          {first} leaves {db.yard.name} on {formatDate(notice.until, { year: true })}
        </Text>
        <Small style={{ marginBottom: space.md }}>
          {left(noticeDaysLeft(notice.until))} {first} has been told and can download their data as a CSV file until then. After
          that they and their horses come off the yard. Their invoices stay in Billing.
        </Small>
        <Checkbox
          label={`${first} can request services and extras during the notice period`}
          value={notice.canRequest}
          onChange={(v) => mutate((d) => setNoticeRequests(d, owner.id, v))}
        />
        <Row style={{ marginTop: space.sm }}>
          <Button
            small
            variant="secondary"
            icon="rotate-ccw"
            label={`Keep ${first} at the yard`}
            onPress={() => mutate((d) => cancelNotice(d, owner.id))}
          />
        </Row>
      </Card>
    );

  if (!asking)
    return (
      <Row>
        <Button variant="danger" icon="user-x" label={`Remove ${first} from the yard`} onPress={() => setAsking(true)} />
      </Row>
    );

  const until = formatDate(addDays(today(), NOTICE_DAYS), { year: true });
  return (
    <View
      accessibilityLabel={`Remove ${owner.name}`}
      style={{ backgroundColor: colors.roseSoft, borderRadius: 12, padding: space.md, gap: space.sm }}
    >
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.rose }}>
        Remove {owner.name} from {db.yard.name}?
      </Text>
      <Body>
        {first} will be told straight away and has a {NOTICE_DAYS}-day notice period, until {until}, to download their data as a
        CSV file. After that they and their horses come off the yard. Their invoices stay in Billing.
      </Body>
      <Checkbox
        label={`${first} can request services and extras during the notice period`}
        value={canRequest}
        onChange={setCanRequest}
      />
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          variant="danger"
          icon="user-x"
          label={`Give ${first} ${NOTICE_DAYS} days' notice`}
          onPress={() => {
            mutate((d) => giveNotice(d, owner.id, me.id, canRequest));
            setAsking(false);
          }}
        />
        <Button variant="secondary" label="Cancel" onPress={() => setAsking(false)} />
      </Row>
    </View>
  );
}

/** For a horse owner on notice: the date they leave the yard and a button to download their data. */
export function NoticeBanner() {
  const { db } = useStore();
  const me = useMe();
  const notice = me.role === 'owner' ? me.notice : undefined;
  if (!notice) return null;
  return (
    <Card tone="rose" style={{ marginBottom: space.lg }}>
      <Text style={heading}>You've been removed from {db.yard.name}</Text>
      <Small style={{ marginBottom: space.md }}>
        {noticeText(db, notice.until)} {left(noticeDaysLeft(notice.until))}
        {notice.canRequest ? '' : ' Service and extra requests are turned off during your notice period.'}
      </Small>
      <Row>
        <DownloadMyData small />
      </Row>
    </Card>
  );
}
