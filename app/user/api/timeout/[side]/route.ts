import { useTimeout } from "@/user/lib/gameState";

function valid(s: string): s is "player1" | "player2" {
  return s === "player1" || s === "player2";
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ side: string }> }
) {
  const { side } = await params;
  if (!valid(side)) return Response.json({ error: "Invalid side" }, { status: 400 });
  return Response.json({ success: true, game: useTimeout(side) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
