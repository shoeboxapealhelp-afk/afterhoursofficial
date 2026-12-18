import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getSiteAccess, saveMaintenance } from "@/lib/site-access.functions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
export function MaintenanceTool() {
  const get = useServerFn(getSiteAccess); const save = useServerFn(saveMaintenance); const qc = useQueryClient();
  const status = useQuery({ queryKey: ["site-access"], queryFn: () => get() });
  const [time, setTime] = useState("");
  const mutation = useMutation({ mutationFn: (enabled: boolean) => save({ data: { enabled, expectedBack: time ? new Date(time).toISOString() : status.data?.expectedBack ?? null } }), onSuccess: () => { toast.success("Maintenance saved"); void qc.invalidateQueries({ queryKey: ["site-access"] }); }, onError: (e) => toast.error(e.message) });
  return <section className="max-w-xl space-y-5 rounded-xl border p-5"><div><h2 className="font-display text-2xl">Maintenance</h2><p className="mt-2 text-sm text-muted-foreground">Everyone is locked out except Rupert and explicitly approved testing accounts. Rupert keeps access to every tool.</p></div><p className="font-medium">Status: {status.data?.enabled ? "ON" : "OFF"}</p>{status.data?.expectedBack && <p className="text-sm">Expected return: {new Date(status.data.expectedBack).toLocaleString()}</p>}<div className="space-y-2"><Label htmlFor="maintenance-time">Website expected back on</Label><Input id="maintenance-time" type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} /></div><div className="flex flex-wrap gap-2"><Button disabled={mutation.isPending || (!time && !status.data?.expectedBack)} onClick={() => mutation.mutate(true)}>{status.data?.enabled ? "Update return time" : "Enable Maintenance"}</Button><Button variant="outline" disabled={mutation.isPending || !status.data?.enabled} onClick={() => mutation.mutate(false)}>End Maintenance</Button></div></section>;
}
