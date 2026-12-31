import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  type RequestItem,
  acceptRequest,
  cancelRequest,
  removeLogged,
  setRequestDone,
  setRequestNotDone,
  setYardNote,
  unacceptRequest,
} from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import type { DB } from '@/data/types';
import { formatTime, horseWhere, money, relativeDay } from '@/data/util';
import { colors, radius, space } from '@/theme';

import { MoreMenu } from './MoreMenu';
import { type Press, eased } from './press';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Card, Chip, Field, HorseAvatar, Icon, LinkText, Pill, Row, Small, Strong, confirm } from './ui';

/** Reasons a yard gives most often, to tap instead of type. */
const REASONS = ['No one free that day', 'Too short notice', 'The weather’s against us', 'Out of stock', 'We don’t offer this'];

/** Says no to a request, with a one-line reason the owner will see. */
export function CancelRequest({
  first,
  visible,
  onClose,
  onCancel,
}: {
  /** The owner's first name. */
  first: string;
  visible: boolean;
  onClose: () => void;
  onCancel: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    onClose();
  };
  const send = () => {
    if (!reason.trim()) return;
    onCancel(reason.trim());
    close();
  };
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Can’t do this one?"
      note={`${first} is told straight away, with your reason.`}
      footer={
        <Row gap={10}>
          <Button variant="secondary" label="Keep it" onPress={close} style={{ flex: 1, paddingHorizontal: space.md }} />
          <Button
            variant="dangerSolid"
            label={`Tell ${first}`}
            disabled={!reason.trim()}
            onPress={send}
            style={{ flex: 1, paddingHorizontal: space.md }}
          />
        </Row>
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg }}>
        {REASONS.map((r) => (
          <Chip key={r} label={r} active={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      <Field
        label="Reason"
        value={reason}
        onChangeText={setReason}
        onSubmitEditing={send}
        maxLength={80}
        returnKeyType="send"
        placeholder="e.g. Clippers away for repair"
      />
    </Sheet>
  );
}

/** The yard's own note on a request, typed in a pop-up. */
function NoteSheet({ item, visible, onClose }: { item: RequestItem; visible: boolean; onClose: () => void }) {
  const { mutate } = useStore();
  const [note, setNote] = useState(item.note ?? '');
  const save = () => {
    if ((item.note ?? '') !== note.trim()) mutate((d) => setYardNote(d, item.id, note));
    onClose();
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Yard note"
      note="Only the yard owner and staff see this."
      footer={<Button label="Save note" onPress={save} />}
    >
      <Field
        label={`${item.horse} · ${item.what}`}
        value={note}
        onChangeText={setNote}
        multiline
        placeholder="e.g. Tom doing it at 4pm"
      />
    </Sheet>
  );
}

/**
 * What the yard can do with a request, the same wherever it's shown: two buttons for the likely answers (accept or can't
 * do it; then done or not done), with everything else behind the "…". Each says it's worked, with Undo.
 */
export function RequestButtons({ item, onOpen }: { item: RequestItem; onOpen?: () => void }) {
  const { mutate } = useStore();
  const me = useMe();
  const [saying, setSaying] = useState(false);
  const [noting, setNoting] = useState(false);
  const { id } = item;
  const first = item.owner.split(' ')[0];

  const accept = () => {
    mutate((d) => acceptRequest(d, id, me.id));
    toast(`Accepted. ${first} has been told`, { undo: () => mutate((d) => unacceptRequest(d, id)) });
  };
  const done = () => {
    mutate((d) => setRequestDone(d, id, true, me.id));
    toast(item.service ? 'Marked done' : `Marked done. ${first} has been told`, {
      undo: () => mutate((d) => setRequestDone(d, id, false, me.id)),
    });
  };
  const notDone = () =>
    confirm(
      `Let ${first} know this wasn’t done?${item.service ? ' They won’t be charged for it.' : ''}`,
      () => {
        mutate((d) => setRequestNotDone(d, id, me.id));
        toast(`${first} has been told`);
      },
      'Not done',
    );
  const undoAccept = () => mutate((d) => unacceptRequest(d, id));
  const undoDone = () => mutate((d) => setRequestDone(d, id, false, me.id));
  // One the yard put down itself was never waiting to be done, so a mistake comes off altogether.
  const takeOff = () =>
    confirm(
      `Take this off? ${first} won’t be charged for it.`,
      () => {
        mutate((d) => removeLogged(d, id));
        toast('Taken off');
      },
      'Take it off',
    );

  const open = !item.done && !item.notDone;
  const fill = { flex: 1, paddingHorizontal: space.sm };
  return (
    <>
      {open ? (
        <Row style={{ marginTop: 10 }}>
          {item.pending ? (
            <>
              <Button small icon="check" label="Accept" onPress={accept} style={fill} />
              <Button small variant="secondary" label="Can’t do it" onPress={() => setSaying(true)} style={fill} />
            </>
          ) : (
            <>
              <Button small icon="check" label="Done" onPress={done} style={fill} />
              <Button small variant="secondary" label="Not done" onPress={notDone} style={fill} />
            </>
          )}
          <MoreMenu
            title={`${item.horse} · ${item.what}`}
            label={`More for ${item.horse}: ${item.what}`}
            items={[
              item.pending && { icon: 'check-square', label: 'It’s already done', onPress: done },
              item.pending && { icon: 'x-square', label: 'It wasn’t done', onPress: notDone },
              !item.pending &&
                !item.loggedBy && {
                  icon: 'rotate-ccw',
                  label: 'Undo accept',
                  hint: 'Goes back to a new request',
                  onPress: undoAccept,
                },
              { icon: 'edit-3', label: item.note ? 'Change the yard note' : 'Add a yard note', onPress: () => setNoting(true) },
              onOpen && { icon: 'file-text', label: 'Open the request', onPress: onOpen },
              !item.pending && { icon: 'slash', label: 'Cancel the request', danger: true, onPress: () => setSaying(true) },
            ]}
          />
        </Row>
      ) : (
        item.done && (
          <Row style={{ marginTop: 4, justifyContent: 'space-between' }}>
            <Small style={{ flex: 1 }}>
              {['Done', item.doneBy && `by ${item.doneBy}`, item.doneAt && formatTime(item.doneAt)].filter(Boolean).join(' ')}
              {item.invoiced ? ' · on an invoice, so it can’t be undone' : ''}
            </Small>
            {!item.invoiced &&
              (item.loggedBy ? (
                <LinkText icon="x" label="Take off" onPress={takeOff} />
              ) : (
                <LinkText icon="rotate-ccw" label="Undo" onPress={undoDone} />
              ))}
          </Row>
        )
      )}
      {!!item.note && (
        <Pressable
          onPress={() => setNoting(true)}
          accessibilityRole="button"
          accessibilityLabel={`Yard note: ${item.note}. Change it`}
          style={({ pressed }) => [
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              marginTop: 10,
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: radius.sm,
              backgroundColor: colors.linen,
            },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Icon name="edit-3" size={14} color={colors.saddle} />
          <Small style={{ flex: 1, color: colors.ink }}>{item.note}</Small>
        </Pressable>
      )}
      <CancelRequest
        first={first}
        visible={saying}
        onClose={() => setSaying(false)}
        onCancel={(reason) => {
          mutate((d) => cancelRequest(d, id, reason, me.id));
          toast(`Cancelled. ${first} has been told why`);
        }}
      />
      {noting && <NoteSheet item={item} visible onClose={() => setNoting(false)} />}
    </>
  );
}

const pillTone = (i: RequestItem) => (i.done ? 'moss' : i.notDone ? 'rose' : 'saddle');

/** One request on a horse's card: what's wanted and who asked (tap to open it), then what to do about it. */
export function RequestRow({ item, showDay = true, showPrice }: { item: RequestItem; showDay?: boolean; showPrice?: boolean }) {
  const open = () => router.push({ pathname: '/request', params: { id: item.id } });
  return (
    <View>
      <Pressable
        onPress={open}
        accessibilityRole="link"
        accessibilityLabel={`${item.what}, ${relativeDay(item.date)}, ${item.loggedBy ? 'for' : 'from'} ${item.owner}. ${item.status}`}
        style={({ pressed, hovered }: Press) => [eased, (pressed || hovered) && { opacity: 0.7 }]}
      >
        <Row style={{ alignItems: 'flex-start' }} gap={space.md}>
          <View style={{ flex: 1 }}>
            <Strong style={item.done && { color: colors.muted, textDecorationLine: 'line-through' }}>{item.what}</Strong>
            <Small>
              {[
                showDay && relativeDay(item.date),
                `${item.loggedBy ? 'For' : 'From'} ${item.owner}`,
                showPrice && !!item.price && money(item.price),
                item.loggedBy && `added by ${item.loggedBy}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Small>
            {!!item.ownerNotes && <Small style={{ color: colors.ink }}>“{item.ownerNotes}”</Small>}
            {!!item.reason && item.status === 'Cancelled' && <Small>{item.reason}</Small>}
          </View>
          <Pill tone={pillTone(item)} label={item.status} />
        </Row>
      </Pressable>
      <RequestButtons item={item} onOpen={open} />
    </View>
  );
}

/** A horse's things to do, on one card with its name and where to find it at the top. */
export function HorseJobs({ db, horseId, children }: { db: DB; horseId: string; children: React.ReactNode }) {
  const horse = db.horses.find((h) => h.id === horseId);
  const jobs = React.Children.toArray(children);
  return (
    <Card style={{ marginBottom: space.md, paddingTop: 12 }}>
      <Pressable
        disabled={!horse}
        onPress={() => router.push(`/horse/${horseId}`)}
        accessibilityRole="link"
        accessibilityLabel={`${horse?.name ?? 'Horse'}’s page`}
        style={({ pressed, hovered }: Press) => [eased, (pressed || hovered) && { opacity: 0.7 }]}
      >
        <Row gap={space.md}>
          <HorseAvatar name={horse?.name ?? '?'} colour={horse?.colour ?? 'Bay'} photo={horse?.photo} size={38} />
          <View style={{ flex: 1 }}>
            <Strong style={{ fontSize: 16 }}>{horse?.name ?? 'Horse'}</Strong>
            {!!horseWhere(db, horseId) && <Small>{horseWhere(db, horseId)}</Small>}
          </View>
          <Icon name="chevron-right" color={colors.faint} />
        </Row>
      </Pressable>
      {jobs.map((job, i) => (
        <View key={i} style={{ borderTopWidth: 1, borderTopColor: colors.oat, marginTop: i ? 14 : 12, paddingTop: 12 }}>
          {job}
        </View>
      ))}
    </Card>
  );
}
