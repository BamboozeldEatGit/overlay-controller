import { cancelCountdown } from "@/user/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: cancelCountdown() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
