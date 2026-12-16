import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const targetSchema = z.object({ kind: z.enum(["dm", "group"]), id: z.string().uuid() });
const imageSchema = targetSchema.extend({
  body: z.string().max(2000),
  paths: z.array(z.string().min(1).max(500)).min(1).max(4),
});
const coinSchema = targetSchema.extend({ amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) });
const acceptSchema = z.object({ kind: z.enum(["dm", "group"]), messageId: z.string().uuid() });

export const sendChatImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => imageSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("send_chat_images", {
      _kind: data.kind,
      _destination: data.id,
      _body: data.body,
      _paths: data.paths,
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

export const chatCoinBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("my_chip_balance");
    if (error) throw new Error(error.message);
    return Number(data ?? 0);
  });
