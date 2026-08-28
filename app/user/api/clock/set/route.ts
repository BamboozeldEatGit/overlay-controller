import { setClock } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return Response.json({ success: true, game: setClock(body.minutes, body.seconds, body.tenths) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
