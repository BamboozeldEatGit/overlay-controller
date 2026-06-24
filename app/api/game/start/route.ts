import { startGame } from "@/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: startGame() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
