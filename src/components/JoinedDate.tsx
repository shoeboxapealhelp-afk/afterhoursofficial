export const APP_TIMEZONE = "Europe/Rome";
export function formatJoinedDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: APP_TIMEZONE }).format(date);
}
export function JoinedDate({ value }: { value?: string | null }) {
  const date = formatJoinedDate(value);
  return <p className="mt-6 text-xs text-muted-foreground">{date ? <>Joined <time dateTime={value ?? undefined}>{date}</time></> : "Join date unavailable"}</p>;
}