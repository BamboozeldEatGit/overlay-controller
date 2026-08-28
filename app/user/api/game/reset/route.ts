import { resetGame } from "@/user/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: resetGame() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
