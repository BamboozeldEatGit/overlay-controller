import { recordFreeThrow } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const made = body.made === true;
  return Response.json({ success: true, game: recordFreeThrow(made) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
