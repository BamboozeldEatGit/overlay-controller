import { setQuarter } from "@/user/lib/gameState";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (typeof body.quarter !== "number") {
    return Response.json({ error: "Missing quarter" }, { status: 400 });
  }
  return Response.json({ success: true, game: setQuarter(body.quarter) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
