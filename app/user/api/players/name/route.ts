import { setPlayerName } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return Response.json({ success: true, game: setPlayerName(body.player1, body.player2) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
