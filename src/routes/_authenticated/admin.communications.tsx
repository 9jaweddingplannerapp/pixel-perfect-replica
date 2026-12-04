import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, MessageSquare, Save, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { niceDate } from "@/lib/ng";
import {
  DEFAULT_EMAIL_BODY,
  DEFAULT_EMAIL_CAP,
  DEFAULT_EMAIL_SUBJECT,
  DEFAULT_SMS_CAP,
  DEFAULT_SMS_TEMPLATE,
  RFP_PLACEHOLDERS,
  SETTING_EMAIL_CAP,
  SETTING_EMAIL_TEMPLATE,
  SETTING_SMS_CAP,
  SETTING_SMS_TEMPLATE,
  previewValues,
  readCap,
  readEmailTemplate,
  readSmsTemplate,
  renderTemplate,
  smsSegments,
} from "@/lib/communications";

export const Route = createFileRoute("/_authenticated/admin/communications")({
  component: CommunicationsDesk,
});

const KEYS = [SETTING_EMAIL_TEMPLATE, SETTING_SMS_TEMPLATE, SETTING_EMAIL_CAP, SETTING_SMS_CAP];

type SettingRow = { key: string; value: unknown };
type LogRow = {
  id: string;
  client_id: string;
  channel: string;
  recipient: string;
  provider: string | null;
  status: string;
  detail: string | null;
  created_at: string;
};

/**
 * The wording a vendor receives, and the caps that protect the gateway balance. Templates are
 * stored in `platform_settings` and read by the server functions at send time, so saving here
 * changes the next message without a deploy.
 */
function CommunicationsDesk() {
  const qc = useQueryClient();
  const [subject, setSubject] = useState(DEFAULT_EMAIL_SUBJECT);
  const [body, setBody] = useState(DEFAULT_EMAIL_BODY);
  const [sms, setSms] = useState(DEFAULT_SMS_TEMPLATE);
  const [emailCap, setEmailCap] = useState(String(DEFAULT_EMAIL_CAP));
  const [smsCap, setSmsCap] = useState(String(DEFAULT_SMS_CAP));
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const settings = useQuery({
    queryKey: ["communications-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_settings").select("key, value").in("key", KEYS);
      if (error) throw error;
      return (data ?? []) as SettingRow[];
    },
  });

  const logs = useQuery({
    queryKey: ["outreach-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_outreach_logs")
        .select("id, client_id, channel, recipient, provider, status, detail, created_at")
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return (data ?? []) as LogRow[];
    },
  });

  useEffect(() => {
    if (!settings.data || loaded) return;
    const map = new Map(settings.data.map((row) => [row.key, row.value]));
    const email = readEmailTemplate(map.get(SETTING_EMAIL_TEMPLATE));
    setSubject(email.subject);
    setBody(email.body);
    setSms(readSmsTemplate(map.get(SETTING_SMS_TEMPLATE)));
    setEmailCap(String(readCap(map.get(SETTING_EMAIL_CAP), DEFAULT_EMAIL_CAP)));
    setSmsCap(String(readCap(map.get(SETTING_SMS_CAP), DEFAULT_SMS_CAP)));
    setLoaded(true);
  }, [settings.data, loaded]);

  async function save(key: string, value: unknown, what: string) {
    setBusy(true);
    const { error } = await supabase.from("platform_settings").update({ value: value as never }).eq("key", key);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${what} saved — the next message uses it`);
    qc.invalidateQueries({ queryKey: ["communications-settings"] });
  }

  function appendTo(setter: (value: string) => void, current: string, placeholder: string) {
    setter(`${current}${current.endsWith(" ") || current === "" ? "" : " "}{{${placeholder}}}`);
  }

  const values = previewValues();
  const emailPreviewSubject = renderTemplate(subject, values);
  const emailPreviewBody = renderTemplate(body, values);
  const smsPreview = renderTemplate(sms, values);

  return (
    <AdminPage
      title="Vendor outreach"
      subtitle="The email and SMS an external vendor receives, and the daily caps that protect the gateway balance. Every send is logged per client and resets at Lagos midnight."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Mail className="h-4 w-4 text-gold" /> RFP email
          </h2>
          <p className="text-xs text-muted-foreground">
            Sent through Resend when the deployment has <code>RESEND_API_KEY</code>; otherwise the mailbox offers WhatsApp and SMS.
          </p>

          <div className="mt-3 space-y-3">
            <div>
              <Label>Subject</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div>
              <Label>Body</Label>
              <Textarea rows={11} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-xs" />
            </div>
            <PlaceholderRow onPick={(key) => appendTo(setBody, body, key)} />
            <Button type="button" disabled={busy} onClick={() => save(SETTING_EMAIL_TEMPLATE, { subject, body }, "Email template")}>
              <Save className="h-4 w-4" /> Save email template
            </Button>
          </div>

          <div className="mt-4 rounded-xl bg-secondary/50 p-3 text-xs">
            <p className="font-semibold text-foreground">Preview · {emailPreviewSubject}</p>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{emailPreviewBody}</p>
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <MessageSquare className="h-4 w-4 text-gold" /> RFP SMS / WhatsApp
            </h2>
            <p className="text-xs text-muted-foreground">
              Sent through Termii on the DND route when <code>TERMII_API_KEY</code> and <code>TERMII_SENDER_ID</code> are set. Each 160 characters is one billed segment.
            </p>
            <div className="mt-3 space-y-3">
              <Textarea rows={5} value={sms} onChange={(e) => setSms(e.target.value)} className="font-mono text-xs" />
              <PlaceholderRow onPick={(key) => appendTo(setSms, sms, key)} />
              <p className="text-[11px] text-muted-foreground">{smsPreview.length} characters · {smsSegments(smsPreview)} SMS segment{smsSegments(smsPreview) === 1 ? "" : "s"}</p>
              <Button type="button" variant="outline" disabled={busy} onClick={() => save(SETTING_SMS_TEMPLATE, sms, "SMS template")}>
                <Save className="h-4 w-4" /> Save SMS template
              </Button>
            </div>
            <div className="mt-3 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">{smsPreview}</div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4 text-gold" /> Daily outreach caps
            </h2>
            <p className="text-xs text-muted-foreground">
              Per client account, counted from Lagos midnight. Only successful sends count, so a gateway outage does not use up a couple's allowance.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Emails per day</Label>
                <Input type="number" min={0} max={100} value={emailCap} onChange={(e) => setEmailCap(e.target.value)} />
              </div>
              <div>
                <Label>SMS per day</Label>
                <Input type="number" min={0} max={100} value={smsCap} onChange={(e) => setSmsCap(e.target.value)} />
              </div>
            </div>
            <Button
              type="button"
              className="mt-3"
              disabled={busy}
              onClick={async () => {
                await save(SETTING_EMAIL_CAP, readCap(emailCap, DEFAULT_EMAIL_CAP), "Email cap");
                await save(SETTING_SMS_CAP, readCap(smsCap, DEFAULT_SMS_CAP), "SMS cap");
              }}
            >
              <Save className="h-4 w-4" /> Save caps
            </Button>
          </section>
        </div>
      </div>

      <section className="mt-5 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Recent vendor messages</h2>
        <p className="text-xs text-muted-foreground">
          The last 25 attempts platform-wide, sent or failed. Recipients are printable here because this desk is admin-only.
        </p>
        {logs.isLoading && <p className="mt-2 text-sm text-muted-foreground">Loading…</p>}
        {logs.error && <p className="mt-2 text-sm text-destructive">Could not load the outreach log.</p>}
        {logs.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing has been sent yet.</p>}
        {!!logs.data?.length && (
          <ul className="mt-2 divide-y divide-border text-sm">
            {logs.data.map((row) => (
              <li key={row.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="capitalize">{row.channel} · {row.recipient}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${row.status === "sent" ? "bg-accent" : "bg-destructive/10 text-destructive"}`}>
                    {row.status}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {niceDate(row.created_at)} · {row.provider ?? "manual"} · client {row.client_id.slice(0, 8)}…
                  {row.detail ? ` · ${row.detail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminPage>
  );
}

function PlaceholderRow({ onPick }: { onPick: (key: string) => void }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Placeholders</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {RFP_PLACEHOLDERS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onPick(key)}
            className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {`{{${key}}}`}
          </button>
        ))}
      </div>
    </div>
  );
}
