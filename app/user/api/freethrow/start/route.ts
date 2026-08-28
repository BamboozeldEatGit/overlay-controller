import { startFreeThrow } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const side: string = body.side ?? "player1";
  if (side !== "player1" && side !== "player2") {
    return Response.json({ error: "Invalid side" }, { status: 400 });
  }
  const count = body.count ?? 2;
  return Response.json({ success: true, game: startFreeThrow(side, count) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
