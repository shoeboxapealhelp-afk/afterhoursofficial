import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;
type TicketRow = Database["public"]["Tables"]["arcade_tickets"]["Row"];

async function ticketProfiles(db: Db, tickets: TicketRow[]) {
  const ids = [...new Set(tickets.flatMap((ticket) => [ticket.user_id, ticket.claimed_by_user_id].filter((id): id is string => !!id)))];
  const [{ data: profiles }, { data: sessions }] = await Promise.all([
    ids.length ? db.from("profiles").select("id,username,display_name,avatar_path,created_at").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? db.from("staff_sessions").select("user_id").is("revoked_at", null).gte("last_activity", new Date(Date.now() - 10 * 60_000).toISOString()).in("user_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const active = new Set((sessions ?? []).map((session) => session.user_id));
  return new Map((profiles ?? []).map((profile) => [profile.id, {
    ...profile,
    display_name: active.has(profile.id) && !profile.display_name.startsWith("[MODERATOR] ") ? `[MODERATOR] ${profile.display_name}` : profile.display_name,
  }]));
}

function withProfiles<T extends TicketRow>(ticket: T, profiles: Awaited<ReturnType<typeof ticketProfiles>>) {
  return { ...ticket, opener: profiles.get(ticket.user_id) ?? null, claimer: ticket.claimed_by_user_id ? profiles.get(ticket.claimed_by_user_id) ?? null : null };
}

export async function getTicketList(db: Db, isStaff: boolean) {
  const { data: tickets, error } = await db.from("arcade_tickets").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const profiles = await ticketProfiles(db, tickets ?? []);
  return { tickets: (tickets ?? []).map((ticket) => withProfiles(ticket, profiles)), isStaff };
}

export async function getTicketDetail(db: Db, id: string) {
  const { data: ticket, error } = await db.from("arcade_tickets").select("*").eq("id", id).single();
  if (error) throw new Error("Ticket not accessible");
  const { data: messages, error: messageError } = await db.from("arcade_ticket_messages").select("*").eq("ticket_id", id).order("created_at", { ascending: false }).limit(200);
  if (messageError) throw new Error(messageError.message);
  const profiles = await ticketProfiles(db, [ticket]);
  const senderIds = [...new Set((messages ?? []).map((message) => message.sender_id).filter((sender): sender is string => !!sender && !profiles.has(sender)))];
  if (senderIds.length) {
    const { data: senders } = await db.from("profiles").select("id,username,display_name,avatar_path,created_at").in("id", senderIds);
    const { data: sessions } = await db.from("staff_sessions").select("user_id").is("revoked_at", null).gte("last_activity", new Date(Date.now() - 10 * 60_000).toISOString()).in("user_id", senderIds);
    const active = new Set((sessions ?? []).map((session) => session.user_id));
    senders?.forEach((sender) => profiles.set(sender.id, { ...sender, display_name: active.has(sender.id) ? `[MODERATOR] ${sender.display_name}` : sender.display_name }));
  }
  const paths = (messages ?? []).flatMap((message) => message.image_paths);
  const { data: urls, error: urlError } = paths.length ? await db.storage.from("ticket-images").createSignedUrls(paths, 600) : { data: [], error: null };
  if (urlError) throw new Error("Could not load ticket images");
  return {
    ticket: withProfiles(ticket, profiles),
    messages: (messages ?? []).reverse().map((message) => ({
      ...message,
      sender_label: message.sender_id ? profiles.get(message.sender_id)?.display_name ?? message.sender_label : message.sender_label,
      images: message.image_paths.map((path) => ({ path, url: urls?.find((url) => url.path === path)?.signedUrl ?? null })),
    })),
  };
}
