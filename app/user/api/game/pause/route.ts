import { pauseGame } from "@/user/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: pauseGame() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
