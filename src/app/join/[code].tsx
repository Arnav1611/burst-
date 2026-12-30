import { Redirect, useLocalSearchParams } from 'expo-router';

/** Opens from an invitation link and fills in the room code. */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: '/', params: { code } }} />;
}
