import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Coins, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptChatCoins } from "@/lib/chat.functions";
import { canAcceptCoinGift } from "@/lib/chat-rules";
import { formatChips } from "@/lib/gamble/chips";

export function CoinGift({ messageId, kind, chatId, amount, senderId, claimedBy, claimerName, uid, mine }: {
  messageId: string;
  kind: "dm" | "group";
  chatId: string;
  amount: number;
  senderId: string;
  claimedBy: string | null;
  claimerName?: string | undefined;
  uid: string;
  mine: boolean;
}) {
  const qc = useQueryClient();
  const accept = useServerFn(acceptChatCoins);
  const mutation = useMutation({
    mutationFn: accept,
    onSuccess: async (result) => {
      toast.success(`${formatChips(Number(result.amount))} coins added to your balance`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["messages", kind, chatId] }),
        qc.invalidateQueries({ queryKey: ["arcade"] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });
  const canAccept = canAcceptCoinGift(senderId, uid, claimedBy);
  return (
    <div className="min-w-52 py-1" aria-label={`${formatChips(amount)} website coin gift`}>
      <div className="flex items-center gap-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold-soft text-gold"><Coins className="size-5" /></span>
        <div className="min-w-0">
          <p className="font-display text-lg">{formatChips(amount)} coins</p>
          <p className="text-xs opacity-75">Website play money</p>
        </div>
      </div>
      <div className="mt-3">
        {claimedBy ? (
          <p className="text-xs font-medium">Accepted by {claimedBy === uid ? "you" : claimerName ?? "a member"}</p>
        ) : canAccept ? (
          <Button type="button" size="sm" variant="gold" disabled={mutation.isPending} onClick={() => mutation.mutate({ data: { kind, messageId } })}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Coins />}
            {mutation.isPending ? "Accepting…" : "Accept coins"}
          </Button>
        ) : (
          <p className="text-xs opacity-75">{mine ? "The first recipient can accept this gift." : "Waiting for the first recipient."}</p>
        )}
      </div>
    </div>
  );
}
