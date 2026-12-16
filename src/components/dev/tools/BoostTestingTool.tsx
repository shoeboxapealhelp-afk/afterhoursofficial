import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { devSetBoostAllowance } from "@/lib/groups.functions";
import { useDevAction } from "../useDevAction";

export function BoostTestingTool() {
  const { run, busy } = useDevAction();
  const save = useServerFn(devSetBoostAllowance);
  const [username, setUsername] = useState("");
  const [extra, setExtra] = useState(3);
  const [result, setResult] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const response = await run((token) => save({ data: { token, username: username.trim().replace(/^@/, ""), extraBoosts: extra } }));
    if (response) setResult(`@${response.username} now has ${response.totalBoosts} total boosts (${response.extraBoosts} testing extras).`);
  };
  return (
    <div className="space-y-4 pt-3">
      <div><h3 className="font-semibold">Boost testing</h3><p className="mt-1 text-sm text-muted-foreground">Grant an account extra boosts. Extra allowance also permits boosting the same group repeatedly and works without Premium for testing.</p></div>
      <form onSubmit={submit} className="space-y-3 rounded-lg border p-4">
        <div className="space-y-1.5"><Label htmlFor="boost-username">Exact username</Label><Input id="boost-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" maxLength={24} required /></div>
        <div className="space-y-1.5"><Label htmlFor="boost-extra">Extra boosts (0–100)</Label><Input id="boost-extra" type="number" min={0} max={100} step={1} value={extra} onChange={(e) => setExtra(Number(e.target.value))} required /><p className="text-xs text-muted-foreground">Everyone starts with 2. For example, 3 extras allows 5 total boosts.</p></div>
        <Button variant="gold" disabled={busy || !username.trim() || !Number.isInteger(extra) || extra < 0 || extra > 100}><Rocket />Save testing allowance</Button>
      </form>
      {result && <p className="rounded-lg bg-primary/10 p-3 text-sm text-primary" role="status">{result}</p>}
    </div>
  );
}
