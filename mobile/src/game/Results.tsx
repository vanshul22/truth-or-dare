import { Share, Text, View } from "react-native";
import { isHostPlayer } from "../../../src/features/room/viewModel";
import { joinNames, medalFor, placesOf, rankPlayers, shareText, winnersOf } from "../../../src/features/room/resultsView";
import type { RoomSnapshot } from "../../../shared/protocol/snapshot";
import { Avatar } from "../social/Avatar";
import { usePalette } from "../theme";
import { Button, BUTTON, Card, Title } from "../ui/kit";

export function Results({ room, me, onPlayAgain }: { room: RoomSnapshot; me: string | null; onPlayAgain: () => void }) {
  const palette = usePalette();
  const ranked = rankPlayers(room.players);
  const places = placesOf(ranked);
  const winners = winnersOf(room.players);
  return (
    <>
      <Title>{winners.length === 0 ? "Nobody won this time" : `${joinNames(winners.map((player) => player.nickname))} ${winners.length === 1 ? "wins" : "win"}!`}</Title>
      <Card>
        {ranked.map((player, index) => (
          <View key={player.id} style={{ flexDirection: "row", gap: 12 }}>
            <Text style={{ color: palette.text, fontSize: 18, width: 32 }}>{medalFor(places[index] ?? 0) ?? `${places[index]}.`}</Text>
            <Avatar room={room} player={player} size={32} />
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: "700", flex: 1 }}>{player.nickname}</Text>
            <Text style={{ color: palette.muted, fontSize: 16 }}>{player.stats.done} done</Text>
          </View>
        ))}
      </Card>
      {isHostPlayer(room, me) ? <Button label="Play again" onPress={onPlayAgain} /> : null}
      <Button label="Share results" kind={BUTTON.SECONDARY} onPress={() => void Share.share({ message: shareText(room) })} />
    </>
  );
}
