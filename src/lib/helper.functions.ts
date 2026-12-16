import { createServerFn } from "@tanstack/react-start";
import { GatewayError, streamResponse, type ResponsesInputItem } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AFTERHOURS_KNOWLEDGE, helperCommand, withHelperClosing } from "./helper";

const inputSchema = z.object({ messageId: z.string().uuid() });

export const respondToHelper = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: message, error: messageError } = await context.supabase
      .from("group_messages")
      .select("id,group_id,sender_id,body,created_at")
      .eq("id", data.messageId)
      .maybeSingle();
    if (messageError || !message || message.sender_id !== context.userId) throw new Error("Only your own group message can summon the Helper");

    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const groupId = message.group_id;
    const userId = context.userId;
    const command = helperCommand(message.body);

    const [{ data: existing }, { data: session, error: sessionError }] = await Promise.all([
      db.from("group_events").select("id,body").eq("source_message_id", message.id).eq("kind", "helper").maybeSingle(),
      db.from("helper_sessions").select("active,started_at").eq("group_id", groupId).eq("user_id", userId).maybeSingle(),
    ]);
    if (sessionError) throw new Error("Could not load the Helper session");
    if (existing) return { handled: true, body: existing.body };
    if (!command && !session?.active) return { handled: false };
    if (command === "goaway" && !session?.active) return { handled: false };

    const insertReply = async (body: string) => {
      const { error } = await db.from("group_events").insert({
        group_id: groupId,
        actor_id: userId,
        body,
        kind: "helper",
        source_message_id: message.id,
      });
      if (error && error.code !== "23505") throw new Error("Could not post the Helper reply");
      return { handled: true, body };
    };

    const now = new Date().toISOString();
    if (command === "help") {
      if (!session?.active) {
        const { error } = await db.from("helper_sessions").upsert({ group_id: groupId, user_id: userId, active: true, started_at: now, updated_at: now });
        if (error) throw new Error("Could not start the Helper session");
      }
      return insertReply(session?.active
        ? "I'm already here! Ask me anything about AfterHours."
        : "Hi! I'm [AfterHours Helper] 🤖 How can I help?");
    }
    if (command === "goaway") {
      const { error } = await db.from("helper_sessions").update({ active: false, updated_at: now }).eq("group_id", groupId).eq("user_id", userId);
      if (error) throw new Error("Could not dismiss the Helper");
      return insertReply("AfterHours Helper has left the chat. Send !help whenever you need me again. 👋");
    }
    if (!session?.active) return { handled: false };

    const [{ data: userTurns, error: userError }, { data: assistantTurns, error: assistantError }] = await Promise.all([
      db.from("group_messages").select("body,created_at").eq("group_id", groupId).eq("sender_id", userId).gte("created_at", session.started_at).order("created_at"),
      db.from("group_events").select("body,created_at").eq("group_id", groupId).eq("actor_id", userId).eq("kind", "helper").gte("created_at", session.started_at).order("created_at"),
    ]);
    if (userError || assistantError) throw new Error("Could not load the Helper conversation");
    const turns = [
      ...(userTurns ?? []).map((turn) => ({ ...turn, role: "user" as const })),
      ...(assistantTurns ?? []).map((turn) => ({ ...turn, role: "assistant" as const })),
    ].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const input: ResponsesInputItem[] = turns.map((turn) => turn.role === "user"
      ? { role: "user", content: turn.body }
      : { role: "assistant", content: [{ type: "output_text", text: turn.body, annotations: [] }] });

    let answer: string;
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        instructions: AFTERHOURS_KNOWLEDGE,
        input,
        max_output_tokens: 700,
        text: { verbosity: "low" },
      });
      let text = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") text += event.delta;
        if ((event.type as string) === "response.failed" || (event.type as string) === "response.incomplete") throw new Error("The Helper could not complete this answer");
      }
      answer = withHelperClosing(text);
    } catch (error) {
      if (error instanceof GatewayError) console.error("AfterHours Helper gateway error", { code: error.code, ids: error.ids });
      else console.error("AfterHours Helper response error", error instanceof Error ? error.message : "Unknown error");
      answer = "My knowledge circuits stumbled, so I couldn't answer that just now. Please try again in a moment.";
    }
    return insertReply(answer);
  });
