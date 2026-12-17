import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const targetSchema = z.object({ kind: z.enum(["dm", "group"]), id: z.string().uuid() });
const imageSchema = targetSchema.extend({
  body: z.string().max(2000),
  paths: z.array(z.string().min(1).max(500)).min(1).max(4),
  replyTo: z.string().uuid().nullable().optional(),
});
const messageSchema = targetSchema.extend({
  body: z.string().max(2000),
  gifUrl: z.string().max(1000).nullable(),
  replyTo: z.string().uuid().nullable(),
});
const forwardSchema = z.object({
  sourceKind: z.enum(["dm", "group"]),
  sourceMessageId: z.string().uuid(),
  targetKind: z.enum(["dm", "group"]),
  destination: z.string().uuid(),
});
const coinSchema = targetSchema.extend({ amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) });
const acceptSchema = z.object({ kind: z.enum(["dm", "group"]), messageId: z.string().uuid() });
const editSchema = acceptSchema.extend({ body: z.string().trim().min(1).max(2000) });

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => messageSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("send_chat_content", {
      _kind: data.kind,
      _destination: data.id,
      _body: data.body,
      // The SQL function accepts null; its generated input type is narrower.
      _gif_url: data.gifUrl!,
      _paths: [],
      ...(data.replyTo ? { _reply_to: data.replyTo } : {}),
    });
    if (error) throw new Error(error.message);
    return id;
  });

export const forwardChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => forwardSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("forward_chat_message", {
      _source_kind: data.sourceKind,
      _source_message_id: data.sourceMessageId,
      _target_kind: data.targetKind,
      _destination: data.destination,
    });
    if (error) throw new Error(error.message);
    return id;
  });

export const sendChatImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => imageSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("send_chat_content", {
      _kind: data.kind,
      _destination: data.id,
      _body: data.body,
      _gif_url: null!,
      _paths: data.paths,
      ...(data.replyTo ? { _reply_to: data.replyTo } : {}),
    });
    if (error) throw new Error(error.message);
    return id;
  });

export const sendChatCoins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => coinSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("send_chat_coins", {
      _kind: data.kind,
      _destination: data.id,
      _amount: data.amount,
    });
    if (error) throw new Error(error.message);
    return id;
  });

export const acceptChatCoins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => acceptSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: result, error } = await context.supabase.rpc("accept_chat_coins", {
      _kind: data.kind,
      _message_id: data.messageId,
    });
    if (error) throw new Error(error.message);
    return result as { amount: number | string; balance: number | string; message_id: string };
  });

export const editChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => editSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("edit_chat_message", {
      _kind: data.kind,
      _message_id: data.messageId,
      _body: data.body,
    });
    if (error) throw new Error(error.message);
    return true;
  });

export const deleteChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => acceptSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("delete_chat_message", {
      _kind: data.kind,
      _message_id: data.messageId,
    });
    if (error) throw new Error(error.message);
    return true;
  });

export const chatCoinBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("my_chip_balance");
    if (error) throw new Error(error.message);
    return Number(data ?? 0);
  });
