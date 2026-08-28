import { updateSettings } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return Response.json({ success: true, game: updateSettings(body) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
