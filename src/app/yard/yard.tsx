import { Redirect, useLocalSearchParams } from 'expo-router';

/** Where the stables used to be. They're one of the views on the Horses page now, so older links to them go there. */
export default function OldYardPage() {
  const { at } = useLocalSearchParams<{ at?: string }>();
  return <Redirect href={{ pathname: '/yard/horses', params: { view: 'stables', at: at ?? 'yard' } }} />;
}
