import { setQuarterDuration } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const minutes = body.minutes ?? 10;
  return Response.json({ success: true, game: setQuarterDuration(minutes) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
