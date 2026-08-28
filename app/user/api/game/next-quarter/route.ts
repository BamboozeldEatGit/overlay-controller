import { nextQuarter } from "@/user/lib/gameState";

export async function POST() {
  return Response.json({ success: true, game: nextQuarter() }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
