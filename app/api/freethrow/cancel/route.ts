import { cancelFreeThrow } from "@/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: cancelFreeThrow() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
