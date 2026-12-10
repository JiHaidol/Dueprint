import { getQwen, QWEN_MODEL } from "@/lib/qwen";

type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export async function POST(req: Request) {
  if (!process.env.QWEN_API_KEY) {
    return Response.json({ error: "QWEN_API_KEY is not set" }, { status: 500 });
  }

  const { messages } = (await req.json()) as { messages: ChatMessage[] };
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "messages is required" }, { status: 400 });
  }

  try {
    const completion = await getQwen().chat.completions.create({
      model: QWEN_MODEL,
      messages,
    });
    return Response.json({
      message: completion.choices[0]?.message?.content ?? "",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ error: message }, { status: 502 });
  }
}
