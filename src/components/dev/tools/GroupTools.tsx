import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { RefreshCw, Search, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { devGroupList, devGroupMessages, devPartnerDecision } from '@/lib/groups.functions';
import { useDevAction } from '../useDevAction';
type Groups = Awaited<ReturnType<typeof devGroupList>>;

export function GroupListTool({ partners = false }: { partners?: boolean }) {
  const { run, busy } = useDevAction();
  const list = useServerFn(devGroupList);
  const decide = useServerFn(devPartnerDecision);
  const [groups, setGroups] = useState<Groups>([]);
  const [loaded, setLoaded] = useState(false);
  const [accept, setAccept] = useState<string | null>(null);
  const load = async () => { const r = await run(token => list({ data: { token } })); if (r) { setGroups(r); setLoaded(true); } };
  useEffect(() => { void load(); const iv = setInterval(load, 10000); return () => clearInterval(iv); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const decision = async (g: Groups[number], place?: number, deny = false, requestId?: string) => {
    const r = await run(token => decide({ data: { token, groupId: g.id, requestId, place, deny } }), deny ? 'Request denied' : 'Podium updated');
    if (r) { setAccept(null); await load(); }
  };
  const pending = groups.flatMap(g => g.requests.filter(r => r.status === 'pending').map(r => ({ g, r })));
  return <div className="space-y-4 pt-3"><div className="flex justify-between"><h3 className="font-semibold">{partners ? 'Partner Requests' : 'Group List'}</h3><Button variant="ghost" size="icon" disabled={busy} aria-label="Refresh groups" onClick={load}><RefreshCw /></Button></div>
    {!loaded && <p className="text-sm text-muted-foreground">Loading groups…</p>}
    {partners && <><h4 className="flex items-center gap-2 text-sm font-semibold"><Trophy className="size-4" />Partner leaderboard</h4>{groups.filter(g => g.place).sort((a,b) => (a.place ?? 4)-(b.place ?? 4)).map(g => <div key={g.id} className="border-b py-2"><p className="text-sm">#{g.place} · {g.name}</p><div className="mt-2 flex gap-1">{[1,2,3].map(p => <Button key={p} size="sm" variant={g.place === p ? 'secondary' : 'ghost'} disabled={busy} onClick={() => decision(g,p)}>#{p}</Button>)}</div></div>)}<h4 className="text-sm font-semibold">Pending requests ({pending.length})</h4>{loaded && !pending.length && <p className="text-sm text-muted-foreground">No pending requests.</p>}</>}
    {(partners ? pending.map(({g,r}) => ({g, request:r.id})) : groups.map(g => ({g,request:undefined}))).map(({g,request}) => <article key={request ?? g.id} className="space-y-2 rounded-md border p-3"><h4 className="break-words font-semibold">{g.name}</h4><p className="text-sm">{g.owner?.display_name ?? 'Deleted account'} · @{g.owner?.username ?? 'unknown'}</p><p className="text-xs text-muted-foreground">{g.visibility} · {g.memberCount} members · {g.boost_count} boosts</p><p className="break-words text-xs">Boosters: {g.boosters.map(b => `@${b}`).join(', ') || 'None'}</p><p className="break-all font-mono text-xs">#{g.custom_id}</p>{partners && <div className="flex flex-wrap gap-2">{accept === request ? [1,2,3].map(p => <Button key={p} size="sm" disabled={busy} onClick={() => decision(g,p,false,request)}>Place #{p}</Button>) : <Button size="sm" disabled={busy} onClick={() => setAccept(request ?? null)}>Accept</Button>}<Button size="sm" variant="outline" disabled={busy} onClick={() => decision(g,undefined,true,request)}>Deny</Button></div>}</article>)}
  </div>;
}
export function PartnerRequestsTool() { return <GroupListTool partners />; }
export function GroupMessageCheckerTool() {
  const { run, busy } = useDevAction();
  const inspect = useServerFn(devGroupMessages);
  const [id,setId] = useState(''); const [reason,setReason] = useState('');
  const [result,setResult] = useState<Awaited<ReturnType<typeof devGroupMessages>> | null>(null);
  const [lookup,setLookup] = useState<{id:string;reason:string} | null>(null);
  const load = async (older = false) => {
    const input = older && lookup ? lookup : { id, reason };
    const r = await run(token => inspect({ data: { token, groupId: input.id, reason: input.reason, before: older ? result?.next : undefined } }));
    if (r) { setLookup(input); setResult(older ? { ...r, messages: [...(result?.messages ?? []),...r.messages] } : r); }
  };
  return <div className="space-y-3 pt-3"><h3 className="font-semibold">Group Message Checker</h3><form className="space-y-3" onSubmit={e => { e.preventDefault(); void load(); }}><Label htmlFor="inspect-group">Group ID</Label><Input id="inspect-group" value={id} onChange={e => setId(e.target.value)} /><Label htmlFor="inspect-reason">Investigation reason</Label><Textarea id="inspect-reason" value={reason} minLength={10} maxLength={500} onChange={e => setReason(e.target.value)} /><Button disabled={busy || reason.trim().length<10 || !id.trim()}><Search />Open messages</Button></form>{result && <><h4 className="text-sm font-semibold">{result.group.name}</h4><ul className="space-y-3">{result.messages.slice().reverse().map(m => <li key={m.id} className="border-b pb-2 text-sm"><p className="text-xs text-muted-foreground">@{m.username} · {new Date(m.created_at).toLocaleString()}</p><p className="whitespace-pre-wrap break-words">{m.body}</p>{m.gif_url && <a href={m.gif_url} target="_blank" rel="noreferrer" className="text-primary">Open GIF</a>}</li>)}</ul>{!result.messages.length && <p>No messages.</p>}{result.next && <Button disabled={busy} variant="outline" onClick={() => load(true)}>Load older messages</Button>}</>}</div>;
}