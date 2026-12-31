import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { inviteOwners, inviteStaff } from '@/data/invites';
import { useStore } from '@/data/store';
import { makeCode } from '@/data/yards';
import { colors, fonts, radius, space } from '@/theme';

import { MoreMenu } from './MoreMenu';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Card, Field, LinkText, Row, Small, Strong } from './ui';

/** A code to give people, large enough to read out over a stable door, with a button that sends it. */
export function CodeCard({
  title,
  text,
  code,
  send = 'Send the invite',
  onShare,
  quiet,
  more,
  children,
}: {
  title: string;
  text: string;
  code: string;
  send?: string;
  onShare: () => void;
  /** The second of two on a page, so its button is the plainer kind. */
  quiet?: boolean;
  more?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card style={{ marginBottom: space.lg }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Strong>{title}</Strong>
          <Small style={{ marginTop: 2 }}>{text}</Small>
        </View>
        {more}
      </Row>
      <View
        style={{
          marginTop: space.md,
          paddingVertical: 14,
          paddingHorizontal: space.sm,
          borderRadius: radius.sm,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: colors.taupe,
          backgroundColor: colors.linen,
        }}
      >
        <Text
          selectable
          adjustsFontSizeToFit
          numberOfLines={1}
          accessibilityLabel={`${title}: ${code}`}
          style={{
            fontFamily: fonts.sansBold,
            fontSize: 23,
            lineHeight: 30,
            letterSpacing: 2.4,
            color: colors.forest,
            textAlign: 'center',
          }}
        >
          {code}
        </Text>
      </View>
      <Button
        icon="send"
        variant={quiet ? 'secondary' : 'primary'}
        label={send}
        onPress={onShare}
        style={{ marginTop: space.md }}
      />
      {children}
    </Card>
  );
}

/** The code horse owners type in to join this yard. The yard owner can send it or change it. */
export function JoiningCode() {
  const { db } = useStore();
  const [editing, setEditing] = useState(false);
  return (
    <>
      <CodeCard
        title="Invite horse owners"
        text="Send them your yard code. They add their own horses, and only ever see their own."
        code={db.yard.code}
        onShare={() => inviteOwners(db)}
        more={
          <MoreMenu
            title="Yard code"
            label="More for the yard code"
            items={[{ icon: 'edit-2', label: 'Change the code', onPress: () => setEditing(true) }]}
          />
        }
      />
      {editing && <ChangeCode onClose={() => setEditing(false)} />}
    </>
  );
}

function ChangeCode({ onClose }: { onClose: () => void }) {
  const { db, yards, accounts, setYardCode } = useStore();
  const [draft, setDraft] = useState(db.yard.code);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    const p = await setYardCode(draft);
    setBusy(false);
    if (p) return setProblem(p);
    onClose();
    toast('Code changed. Send the new one from now on');
  };
  return (
    <Sheet
      onClose={onClose}
      title="Change your yard code"
      note="Everyone already here stays. The old code just stops working for new people."
      footer={<Button busy={busy} label="Save the new code" onPress={save} disabled={!draft.trim() || draft === db.yard.code} />}
    >
      <Field
        label="New yard code"
        hint="4 to 16 letters, numbers or hyphens."
        problem={problem || undefined}
        autoCapitalize="characters"
        autoCorrect={false}
        value={draft}
        onChangeText={(v) => {
          setDraft(v);
          setProblem('');
        }}
        onSubmitEditing={save}
      />
      <LinkText
        icon="refresh-cw"
        label="Make one up for me"
        onPress={() => {
          setDraft(makeCode({ yards, accounts }, db.yard.name, db.yard.id));
          setProblem('');
        }}
      />
    </Sheet>
  );
}

/** The staff invite: a code for yard staff, who join with it as staff rather than as horse owners. */
export function StaffInvite() {
  const { db } = useStore();
  if (!db.yard.staffCode) return null;
  return (
    <CodeCard
      title="Invite your staff"
      text="They see horse care and requests, but not passports, vaccinations or billing. Staff are always free."
      code={db.yard.staffCode}
      onShare={() => inviteStaff(db)}
      quiet
    />
  );
}
