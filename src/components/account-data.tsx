import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { BellRing, Download, ShieldAlert, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DELETE_PHRASE, DELETE_WARNING, EXPORT_SUMMARY, confirmsDeletion, exportFileName, readableBytes } from "@/lib/data-rights";
import { disablePush, enablePush, pushConfigured, pushEnabledHere } from "@/lib/push";

/**
 * Data rights and phone alerts, in one card on the settings page.
 *
 * The export and the deletion both run in the database against the caller's own rows
 * (`export_my_data()` and `delete_my_account()`, migration `0036`), so the browser cannot ask
 * for somebody else's data or delete somebody else's account.
 */
export function AccountDataCard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"export" | "delete" | "push" | null>(null);
  const [phrase, setPhrase] = useState("");
  const [pushOn, setPushOn] = useState(false);

  useEffect(() => {
    void pushEnabledHere().then(setPushOn).catch(() => setPushOn(false));
  }, []);

  async function exportData() {
    setBusy("export");
    try {
      const { data, error } = await supabase.rpc("export_my_data");
      if (error) throw error;
      const text = JSON.stringify(data, null, 2);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = exportFileName(new Date(), user?.email);
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Your data is ready (${readableBytes(blob.size)}).`);
    } catch (error) {
      toast.error(String((error as Error)?.message ?? error));
    } finally {
      setBusy(null);
    }
  }

  async function deleteAccount() {
    if (!confirmsDeletion(phrase)) return toast.error(`Type ${DELETE_PHRASE} to confirm.`);
    if (!confirm("Close your account now? This cannot be undone.")) return;
    setBusy("delete");
    try {
      const { error } = await supabase.rpc("delete_my_account");
      if (error) throw error;
      await supabase.auth.signOut();
      toast.success("Your account is closed. We are sorry to see you go.");
      navigate({ to: "/", replace: true });
    } catch (error) {
      toast.error(String((error as Error)?.message ?? error));
    } finally {
      setBusy(null);
    }
  }

  async function togglePush() {
    setBusy("push");
    try {
      const result = pushOn ? await disablePush() : await enablePush();
      toast[result.ok ? "success" : "error"](result.message);
      setPushOn(await pushEnabledHere().catch(() => false));
    } catch (error) {
      toast.error(String((error as Error)?.message ?? error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="flex items-center gap-2 font-display text-lg">
          <BellRing className="h-4 w-4 text-gold" /> Phone alerts
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Get a notification on this phone when someone sends a message or changes a booking, even when the app is
          closed. One switch per device; the notification centre stays the full list.
        </p>
        <Button variant="outline" className="mt-3" disabled={busy === "push" || !pushConfigured()} onClick={togglePush}>
          {busy === "push" ? "Working…" : pushOn ? "Turn off phone alerts" : "Turn on phone alerts"}
        </Button>
        {!pushConfigured() && (
          <p className="mt-2 text-xs text-muted-foreground">
            Phone alerts are not configured on this deployment yet. In-app notifications still work.
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="flex items-center gap-2 font-display text-lg">
          <Download className="h-4 w-4 text-gold" /> Download my data
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          One JSON file with everything the platform holds about you. It includes:
        </p>
        <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">
          {EXPORT_SUMMARY.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Button variant="outline" className="mt-3" disabled={busy === "export"} onClick={exportData}>
          <Download className="h-4 w-4" /> {busy === "export" ? "Preparing…" : "Download my data"}
        </Button>
      </div>

      <div className="rounded-2xl border border-destructive/40 bg-card p-5">
        <p className="flex items-center gap-2 font-display text-lg text-destructive">
          <ShieldAlert className="h-4 w-4" /> Close my account
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{DELETE_WARNING}</p>
        <div className="mt-3 max-w-xs">
          <Label htmlFor="delete-phrase">Type {DELETE_PHRASE} to confirm</Label>
          <Input
            id="delete-phrase"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder={DELETE_PHRASE}
            autoComplete="off"
          />
        </div>
        <Button
          variant="ghost"
          className="mt-2 text-destructive"
          disabled={busy === "delete" || !confirmsDeletion(phrase)}
          onClick={deleteAccount}
        >
          <Trash2 className="h-4 w-4" /> {busy === "delete" ? "Closing…" : "Close my account for good"}
        </Button>
      </div>
    </div>
  );
}
