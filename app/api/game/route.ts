export async function GET() {
  try {
    const res = await fetch("http://localhost:8080/api/game", { cache: "no-store" });
    const data = await res.json();
    return Response.json(data, {
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  } catch {
    return Response.json(
      { error: "Failed to connect to basketball API" },
      { status: 502 }
    );
  }
}
