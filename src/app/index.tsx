import { useLocalSearchParams } from 'expo-router';
import { Home } from '@/components/home';
import { Lobby } from '@/components/lobby';
import { Notice, Reconnecting } from '@/components/overlays';
import { TableBackground } from '@/components/table-background';
import { GameTable } from '@/components/game-table';
import { useScreenOn } from '@/game/browser';
import { useConnection } from '@/game/connection';

/** The room decides the screen: no room is home, a room without a game is the lobby. */
export default function Index() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { room, game, link } = useConnection();
  useScreenOn(game !== null);
  return (
    <TableBackground>
      {room ? (
        game ? <GameTable room={room} game={game} /> : <Lobby room={room} />
      ) : (
        link !== 'lost' && <Home invitedTo={typeof code === 'string' ? code : ''} />
      )}
      {link === 'lost' && <Reconnecting />}
      <Notice />
    </TableBackground>
  );
}
