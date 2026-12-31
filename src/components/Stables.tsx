import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useMe, useStore } from '@/data/store';
import type { Horse, Stable } from '@/data/types';
import { barnsOf, uid } from '@/data/util';
import { colors, fonts, space } from '@/theme';

import { FillStable, place } from './MoveHorse';
import { type Press, eased, pressedStyle } from './press';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import {
  Button,
  Card,
  Field,
  HorseAvatar,
  Icon,
  IconBadge,
  LinkText,
  ListItem,
  Row,
  Section,
  Select,
  Small,
  Strong,
  arch,
  archWidth,
  matches,
} from './ui';
import { useWide } from './useWide';

/** Moving a horse: nothing going on, choosing who (''), or choosing where that horse is going (its id). */
export type Moving = string | undefined;

/**
 * Every barn, with each stable drawn as its door: the horse looking out, or an empty doorway. The yard owner moves a horse by
 * tapping it and then the stable it's going to.
 */
export function Stables({ q, moving, setMoving }: { q: string; moving: Moving; setMoving: (m: Moving) => void }) {
  const { db, mutate } = useStore();
  const me = useMe();
  // Only the yard owner moves horses; staff can look, and add a stable.
  const canMove = me.role === 'yard';
  const [filling, setFilling] = useState<string | undefined>();
  const [adding, setAdding] = useState(false);
  const wide = useWide();
  const barns = barnsOf(db);
  const inStable = (id: string) => db.horses.find((h) => h.stableId === id);
  const empty = db.stables.filter((s) => !inStable(s.id)).length;
  const searching = !!q.trim();
  const hit = (h: Horse | undefined) => !!h && matches(q, h.name, h.stableName);
  const noBarn = db.horses.filter((h) => !h.stableId && !h.barn && (!searching || hit(h)));
  const chosen = db.horses.find((h) => h.id === moving);

  const moveTo = (stable: Stable) => {
    if (!chosen) return;
    const other = inStable(stable.id);
    const was = [chosen, other].flatMap((h) => (h ? [{ id: h.id, stableId: h.stableId, barn: h.barn }] : []));
    mutate((d) => place(d, chosen.id, stable.id, stable.block));
    setMoving(undefined);
    toast(other ? `${chosen.name} and ${other.name} have swapped` : `${chosen.name} is now in ${stable.name}`, {
      undo: () =>
        mutate((d) => {
          for (const { id, ...home } of was) Object.assign(d.horses.find((h) => h.id === id) ?? {}, home);
        }),
    });
  };

  const door = (s: Stable) => {
    const h = inStable(s.id);
    // While a horse is being moved, a tap on a door chooses it rather than opening it.
    if (moving !== undefined) {
      const itself = !!h && h.id === moving;
      const label = itself
        ? `${h.name}, chosen. Tap to choose another`
        : !chosen
          ? h
            ? `Move ${h.name}, from ${s.name}`
            : `${s.name}, empty`
          : h
            ? `Swap ${chosen.name} with ${h.name}, in ${s.name}`
            : `Put ${chosen.name} in ${s.name}`;
      const press = itself ? () => setMoving('') : chosen ? () => moveTo(s) : h ? () => setMoving(h.id) : undefined;
      return <Door stable={s} horse={h} label={label} onPress={press} chosen={itself} button />;
    }
    if (h)
      return (
        <Door
          stable={s}
          horse={h}
          label={`${s.name}: ${h.name}, ${h.livery} livery${h.underVetCare ? ', under vet care' : ''}`}
          onPress={() => router.push(`/horse/${h.id}`)}
        />
      );
    const fill = canMove && db.horses.length > 0;
    return (
      <Door
        stable={s}
        label={fill ? `${s.name}, empty. Put a horse in` : `${s.name}, empty`}
        onPress={fill ? () => setFilling(s.id) : undefined}
        button
      />
    );
  };

  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.lg, minHeight: 30 }} gap={space.md}>
        <Small style={{ flex: 1 }}>
          {db.stables.length} {db.stables.length === 1 ? 'stable' : 'stables'}, {empty ? `${empty} empty` : 'all full'}
        </Small>
        {canMove && db.horses.length > 0 && moving === undefined && (
          <LinkText icon="move" label="Move a horse" onPress={() => setMoving('')} />
        )}
      </Row>
      {searching && !db.horses.some(hit) && <Small style={{ marginBottom: space.md }}>No horses match “{q.trim()}”.</Small>}
      <Barns>
        {barns.map((b) => {
          const stables = db.stables.filter((s) => s.block === b);
          const shown = stables.filter((s) => !searching || hit(inStable(s.id)));
          const loose = db.horses.filter((h) => !h.stableId && h.barn === b && (!searching || hit(h)));
          if (searching && !loose.length && !shown.length) return null;
          return (
            <Section
              key={b}
              style={wide && { minWidth: 260, maxWidth: '100%' }}
              title={b}
              note={stables.length ? `${stables.filter((s) => inStable(s.id)).length} of ${stables.length} full` : undefined}
            >
              {!stables.length && !loose.length && <Small>No stables or horses in this barn yet.</Small>}
              <Doors>{shown.map((s) => ({ key: s.id, door: door(s) }))}</Doors>
              <Unstabled horses={loose} text="No stable yet" onChoose={canMove ? setMoving : undefined} />
            </Section>
          );
        })}
      </Barns>
      {noBarn.length > 0 && (
        <Section title="No barn yet">
          <Unstabled horses={noBarn} text="Needs a stable" onChoose={canMove ? setMoving : undefined} />
        </Section>
      )}
      {moving === undefined && (
        <Row gap={space.lg} style={{ flexWrap: 'wrap' }}>
          <Button small variant="secondary" icon="plus" label="Add a stable" onPress={() => setAdding(true)} />
          {canMove && (
            <LinkText
              label="Change your barns"
              onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Barns' } })}
            />
          )}
        </Row>
      )}
      <FillStable stableId={filling} onClose={() => setFilling(undefined)} />
      {adding && <AddStable barns={barns} onClose={() => setAdding(false)} />}
    </>
  );
}

/** What to tap next while a horse is being moved. It stays at the bottom of the screen until it's done. */
export function MoveBar({ moving, onCancel }: { moving: string; onCancel: () => void }) {
  const { db } = useStore();
  const horse = db.horses.find((h) => h.id === moving);
  return (
    <Row gap={14}>
      {horse ? (
        <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={48} />
      ) : (
        <IconBadge name="move" size={44} />
      )}
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
        <Strong>{horse ? `Where’s ${horse.name} going?` : 'Who’s moving?'}</Strong>
        <Small>{horse ? 'Tap a stable. Tap another horse and they swap.' : 'Tap the horse you want to move.'}</Small>
      </View>
      <Button small variant="secondary" label="Cancel" onPress={onCancel} />
    </Row>
  );
}

/** Barns one under another on a phone. With more room, small ones stand side by side. */
function Barns({ children }: { children: React.ReactNode }) {
  const wide = useWide();
  if (!wide) return children;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 56 }}>{children}</View>;
}

/** Doors in a row, as many as fit: three across a phone. */
function Doors({ children }: { children: { key: string; door: React.ReactNode }[] }) {
  const wide = useWide();
  if (!children.length) return null;
  return (
    <View
      style={[
        { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22, paddingTop: 6 },
        wide ? { columnGap: 18, marginLeft: -5 } : { marginHorizontal: -6 },
      ]}
    >
      {children.map(({ key, door }) => (
        <View key={key} style={wide ? { width: 112 } : { width: `${100 / 3}%`, alignItems: 'center', paddingHorizontal: 6 }}>
          {door}
        </View>
      ))}
    </View>
  );
}

const DOOR = 118;

function Door({
  stable,
  horse: h,
  label,
  onPress,
  chosen,
  button,
}: {
  stable: Stable;
  horse?: Horse;
  label: string;
  onPress?: () => void;
  /** The horse being moved. */
  chosen?: boolean;
  /** It does something here, rather than opening the horse's page. */
  button?: boolean;
}) {
  const width = archWidth(DOOR);
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={!onPress ? undefined : button ? 'button' : 'link'}
      accessibilityLabel={label}
      style={({ pressed }: Press) => [{ alignItems: 'center', width: '100%' }, eased, pressed && pressedStyle]}
    >
      {({ hovered }: Press) => (
        <>
          <View
            style={[
              { padding: 4, borderWidth: chosen ? 2 : 1, borderColor: 'transparent' },
              arch(width + 10),
              eased,
              !!h && hovered && { borderColor: colors.brass },
              chosen && { borderColor: colors.forest },
            ]}
          >
            {h ? (
              <HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={DOOR} />
            ) : (
              <View
                style={[
                  {
                    width,
                    height: DOOR,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: colors.taupe,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  arch(width),
                  !!onPress && hovered && { backgroundColor: colors.paper },
                ]}
              >
                {!!onPress && <Icon name="plus" size={22} color={colors.saddle} />}
              </View>
            )}
            {h?.underVetCare && (
              <View
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  borderWidth: 2.5,
                  borderColor: colors.linen,
                  backgroundColor: colors.rose,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="vet" size={14} color={colors.white} />
              </View>
            )}
          </View>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: h ? fonts.serif : fonts.sans,
              fontSize: h ? 17.5 : 14.5,
              lineHeight: 23,
              color: h ? colors.ink : colors.muted,
              marginTop: 5,
            }}
          >
            {h ? h.name : 'Empty'}
          </Text>
          <Small numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 17 }}>
            {stable.name}
          </Small>
        </>
      )}
    </Pressable>
  );
}

/** Horses with no stable. The yard owner chooses one for them. */
function Unstabled({ horses, text, onChoose }: { horses: Horse[]; text: string; onChoose?: (id: string) => void }) {
  if (!horses.length) return null;
  return (
    <Card list style={{ marginTop: space.md }}>
      {horses.map((h, i) => (
        <ListItem
          key={h.id}
          last={i === horses.length - 1}
          title={h.name}
          subtitle={text}
          left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={48} />}
          onPress={() => router.push(`/horse/${h.id}`)}
          side={onChoose && <Button small variant="secondary" label="Choose stable" onPress={() => onChoose(h.id)} />}
        />
      ))}
    </Card>
  );
}

function AddStable({ barns, onClose }: { barns: string[]; onClose: () => void }) {
  const { mutate } = useStore();
  const [name, setName] = useState('');
  const [barn, setBarn] = useState(barns[0] ?? '');
  const add = () => {
    if (!name.trim()) return;
    mutate((d) => {
      d.stables.push({ id: uid('s'), name: name.trim(), block: barn || 'Main yard' });
    });
    toast(`${name.trim()} added`);
    onClose();
  };
  return (
    <Sheet onClose={onClose} title="Add a stable" footer={<Button label="Add stable" disabled={!name.trim()} onPress={add} />}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Stable 6" onSubmitEditing={add} />
      {barns.length > 1 && <Select label="Barn" options={barns} value={barn} onChange={setBarn} />}
    </Sheet>
  );
}
