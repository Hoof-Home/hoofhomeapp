import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { saveCsv } from '@/data/accounts';
import { CLOSE_DAYS, closeYard, daysLeft, deletionNotice, keepYard } from '@/data/closing';
import { dataFileName, ownerDataRows, yardDataRows } from '@/data/export';
import { standing } from '@/data/plan';
import { useMe, useStore } from '@/data/store';
import type { DB } from '@/data/types';
import { today } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

import { Body, Button, Card, Row, Small } from './ui';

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
  const { db, mutate, settle, checkPlan } = useStore();
  const me = useMe();
  const [asking, setAsking] = useState(false);
  const closing = db.yard.closing;
  const pays = ['paying', 'late', 'ending'].includes(standing(db.yard));
  /** Closing the yard, or keeping it, stops its payments to us or starts them again. The server sees to it. */
  const change = (recipe: (d: DB) => void) => {
    mutate(recipe);
    void settle().then(() => checkPlan(true));
  };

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
            <Button icon="rotate-ccw" label={`Keep ${db.yard.name}`} onPress={() => change(keepYard)} />
          </Row>
        </Card>
      ) : (
        <Card>
          <Text style={heading}>Remove yard from Hoof & Home</Text>
          <Small style={{ marginBottom: space.md }}>
            Closes {db.yard.name} in the app for everyone. Horse owners and staff are told, and each horse owner is offered their
            own data as a CSV file. The yard’s data stays for {CLOSE_DAYS} days only, then it is deleted permanently.
            {pays && ' Your payments to Hoof & Home stop too.'}
          </Small>
          {!asking ? (
            <Row>
              <Button variant="danger" icon="trash-2" label="Remove yard from app" onPress={() => setAsking(true)} />
            </Row>
          ) : (
            <View
              accessibilityLabel="Confirm removing the yard"
              style={{ backgroundColor: colors.roseSoft, borderRadius: radius.sm, padding: space.md, gap: space.sm }}
            >
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.rose }}>
                Are you sure you want to remove {db.yard.name}?
              </Text>
              <Body>
                Once you confirm, all of the yard’s data stays in Hoof & Home for {CLOSE_DAYS} days only. After that it is deleted
                permanently and can’t be got back. Download anything you want to keep first.
              </Body>
              <Row style={{ flexWrap: 'wrap' }}>
                <Button
                  variant="danger"
                  icon="trash-2"
                  label={`Yes, remove ${db.yard.name}`}
                  onPress={() => {
                    change((d) => closeYard(d, me.id));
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
