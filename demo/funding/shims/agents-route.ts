export async function POST() {
  return new Response(JSON.stringify({ error: "Agents run on the server with the app's Claude API key. This browser demo can't run them." }), { status: 409, headers: { "Content-Type": "application/json" } });
}
