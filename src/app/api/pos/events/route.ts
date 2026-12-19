import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { readServerActor } from "@/lib/pos/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!serverSupabaseConfigured()) {
    return new Response("Live updates are not configured.", { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor) return new Response("Sign in to watch branch changes.", { status: 401 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = () => {
        controller.enqueue(encoder.encode(`event: change\ndata: ${Date.now()}\n\n`));
      };
      send();
      const timer = setInterval(send, 8000);
      const close = () => clearInterval(timer);
      // The browser closes the stream on navigation or sign-out.
      setTimeout(close, 10 * 60 * 1000);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
