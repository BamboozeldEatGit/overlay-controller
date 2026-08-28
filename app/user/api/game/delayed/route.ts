import { getDelayedGame } from "@/user/lib/gameState";

export async function GET() {
  return Response.json(getDelayedGame(), {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
