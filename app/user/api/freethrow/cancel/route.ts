import { cancelFreeThrow } from "@/user/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: cancelFreeThrow() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
