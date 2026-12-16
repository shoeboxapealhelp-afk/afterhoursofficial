export type ChatKind = "dm" | "group";

export type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  gif_url: string | null;
  created_at: string;
  image_paths: string[];
  coin_amount: number | null;
  coin_claimed_by: string | null;
  coin_claimed_at: string | null;
  reply_to_message_id: string | null;
  forwarded_from_author: string | null;
};

export const MESSAGE_COLUMNS = "id,sender_id,body,gif_url,created_at,image_paths,coin_amount,coin_claimed_by,coin_claimed_at,reply_to_message_id,forwarded_from_author";

export function messagePreview(message: Pick<ChatMessage, "body" | "gif_url" | "image_paths" | "coin_amount">) {
  if (message.body.trim()) return message.body.trim();
  if (message.coin_amount !== null) return "AfterHours coin gift";
  if (message.image_paths.length) return `[Image${message.image_paths.length > 1 ? "s" : ""}]`;
  if (message.gif_url) return "[GIF]";
  return "Message";
}
