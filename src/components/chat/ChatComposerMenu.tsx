import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Coins, ImagePlus, Loader2, MoreHorizontal, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { chatCoinBalance, sendChatCoins, sendChatImages } from "@/lib/chat.functions";
import { coinGiftError, validateChatImage } from "@/lib/chat-rules";
import { formatChips, parseBet } from "@/lib/gamble/chips";

const EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as const;
type SelectedImage = { file: File; preview: string };

export function ChatComposerMenu({ kind, id, uid, replyToId, onSent }: { kind: "dm" | "group"; id: string; uid: string; replyToId?: string | undefined; onSent: () => void }) {
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const [coinOpen, setCoinOpen] = useState(false);
  const [selected, setSelected] = useState<SelectedImage[]>([]);
  const [caption, setCaption] = useState("");
  const [amountText, setAmountText] = useState("500m");
  const uploadImages = useServerFn(sendChatImages);
  const sendCoins = useServerFn(sendChatCoins);
  const getBalance = useServerFn(chatCoinBalance);
  const balance = useQuery({ queryKey: ["arcade", "balance", uid], queryFn: () => getBalance(), enabled: coinOpen });

  useEffect(() => () => {
    selected.forEach((image) => URL.revokeObjectURL(image.preview));
  }, [selected]);

  const closeImages = () => {
    setImageOpen(false);
    setSelected([]);
    setCaption("");
  };
  const imageMutation = useMutation({
    mutationFn: async () => {
      if (!selected.length) throw new Error("Choose at least one image");
      const paths: string[] = [];
      try {
        for (const { file } of selected) {
          validateChatImage(file);
          const extension = EXTENSIONS[file.type as keyof typeof EXTENSIONS];
          if (!extension) throw new Error("Use PNG, JPG, WebP or GIF images");
          const path = `${kind}/${id}/${uid}/${crypto.randomUUID()}.${extension}`;
          const { error } = await supabase.storage.from("chat-media").upload(path, file, { contentType: file.type });
          if (error) throw new Error(error.message);
          paths.push(path);
        }
        await uploadImages({ data: { kind, id, body: caption.trim(), paths, replyTo: replyToId ?? null } });
      } catch (error) {
        if (paths.length) await supabase.storage.from("chat-media").remove(paths);
        throw error;
      }
    },
    onSuccess: () => {
      closeImages();
      toast.success("Images sent");
      onSent();
    },
    onError: (error) => toast.error(error.message),
  });
  const amount = parseBet(amountText);
  const amountError = coinGiftError(amount, Number(balance.data ?? 0));
  const coinMutation = useMutation({
    mutationFn: async () => {
      if (!amount || amountError) throw new Error(amountError ?? "Enter a valid amount");
      return sendCoins({ data: { kind, id, amount } });
    },
    onSuccess: async () => {
      toast.success(`${formatChips(amount ?? 0)} coins sent`);
      setCoinOpen(false);
      await qc.invalidateQueries({ queryKey: ["arcade"] });
      onSent();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Message options"><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top">
          <DropdownMenuItem onSelect={() => fileInput.current?.click()}><ImagePlus />Upload images</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setCoinOpen(true)}><Coins />Send coins</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        className="hidden"
        aria-label="Choose chat images"
        onChange={(event) => {
          try {
            const files = Array.from(event.target.files ?? []);
            if (!files.length) return;
            if (files.length > 4) throw new Error("Choose up to 4 images");
            files.forEach(validateChatImage);
            setSelected(files.map((file) => ({ file, preview: URL.createObjectURL(file) })));
            setImageOpen(true);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Invalid image");
          } finally {
            event.target.value = "";
          }
        }}
      />

      <Dialog open={imageOpen} onOpenChange={(open) => { if (!open && !imageMutation.isPending) closeImages(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload images</DialogTitle>
            <DialogDescription>Send up to 4 private images to this {kind === "dm" ? "conversation" : "group"}. PNG, JPG, WebP or GIF, 20MB each.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); imageMutation.mutate(); }}>
            <div className="grid grid-cols-2 gap-2">
              {selected.map((image, index) => (
                <div key={image.preview} className="relative">
                  <img src={image.preview} alt={`Selected upload ${index + 1}`} width={400} height={300} className="aspect-[4/3] w-full rounded-lg object-cover" />
                  <Button type="button" variant="secondary" size="icon" className="absolute right-1 top-1 size-7" aria-label={`Remove image ${index + 1}`} disabled={imageMutation.isPending} onClick={() => setSelected((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X /></Button>
                </div>
              ))}
            </div>
            {!selected.length && <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><ImagePlus />Choose images</Button>}
            <div className="space-y-2"><Label htmlFor="chat-image-caption">Caption (optional)</Label><Textarea id="chat-image-caption" value={caption} maxLength={2000} onChange={(event) => setCaption(event.target.value)} placeholder="Add a message" /></div>
            <Button type="submit" disabled={!selected.length || imageMutation.isPending}>{imageMutation.isPending ? <Loader2 className="animate-spin" /> : <Send />}{imageMutation.isPending ? "Uploading…" : "Send images"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={coinOpen} onOpenChange={(open) => { if (!coinMutation.isPending) setCoinOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send coins</DialogTitle>
            <DialogDescription>The amount leaves your balance now. The first other person in this {kind === "dm" ? "conversation" : "group"} to accept gets the exact amount for arcade play.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); coinMutation.mutate(); }}>
            <p className="rounded-lg bg-gold-soft p-3 text-sm font-medium">Available: {balance.isPending ? "…" : formatChips(Number(balance.data ?? 0))} AfterHours gamble coins</p>
            {balance.isError && <p role="alert" className="text-sm text-destructive">{balance.error.message}</p>}
            <div className="space-y-2"><Label htmlFor="chat-coin-amount">Amount</Label><Input id="chat-coin-amount" value={amountText} onChange={(event) => setAmountText(event.target.value)} placeholder="500m" autoComplete="off" /></div>
            {amountText && amountError && <p role="alert" className="text-sm text-destructive">{amountError}</p>}
            <p className="text-xs text-muted-foreground">AfterHours play money only. No external balance and not real cash.</p>
            <Button type="submit" disabled={Boolean(amountError) || coinMutation.isPending || balance.isPending || balance.isError}>{coinMutation.isPending ? <Loader2 className="animate-spin" /> : <Coins />}{coinMutation.isPending ? "Sending…" : "Send coin gift"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
