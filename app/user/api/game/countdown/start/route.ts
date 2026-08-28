import { startCountdown } from "@/user/lib/gameState";

export async function POST(request: Request) {
  const { seconds } = await request.json();
  return Response.json({ success: true, game: startCountdown(seconds) }, {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
