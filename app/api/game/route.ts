import { getGame } from "@/lib/gameState";

export async function GET() {
  return Response.json(getGame(), {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
