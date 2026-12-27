"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { ImageField } from "@/components/portal/image-field";
import { Badge, Button, Card, Field, Input, Select, Stat, Table, Td, Textarea } from "@/components/ui";
import { Bell, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface PushStats {
  fcmReady: boolean;
  webPushReady: boolean;
  appDevices: number;
  webSubscriptions: number;
  reachableUsers: number;
  recent: {
    id: number;
    title: string;
    body: string;
    link: string | null;
    status: string;
    createdAt: string | Date;
  }[];
}

const AUDIENCE_OPTIONS = [
  { value: "all", label: "All users with push enabled" },
  { value: "customer", label: "Customers only" },
  { value: "delivery", label: "Delivery partners only" },
  { value: "vendor", label: "Pharmacies only" },
  { value: "lab", label: "Labs only" },
  { value: "doctor", label: "Doctors only" },
  { value: "user", label: "Single user (phone, email, or ID)" },
] as const;

export function NotificationComposer({ initial }: { initial: PushStats }) {
  const router = useRouter();
  const toast = useToast();
  const [stats, setStats] = useState(initial);
  const [audience, setAudience] = useState<string>("all");
  const [target, setTarget] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("/");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast("Enter both a title and message", "err");
      return;
    }
    if (audience === "user" && !target.trim()) {
      toast("Enter a phone number, email, or user ID", "err");
      return;
    }
    setBusy(true);
    setResult(null);
    setError(null);
    try {
      const res = await api<{ targeted: number; reached: number; failed: number }>("/api/v1/admin/notifications", {
        body: {
          title: title.trim(),
          body: body.trim(),
          link: link.trim() || "/",
          image: image.trim() || undefined,
          audience,
          target: audience === "user" ? target.trim() : undefined,
        },
      });
      const msg = `Sent to ${res.reached} of ${res.targeted} device(s)${res.failed ? ` (${res.failed} failed)` : ""}.`;
      setResult(msg);
      toast(msg);
      setTitle("");
      setBody("");
      setImage("");
      const fresh = await api<PushStats>("/api/v1/admin/notifications", { method: "GET" }).catch(() => null);
      if (fresh) setStats(fresh);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send notification";
      setError(msg);
      toast(msg, "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Android Push (FCM)"
          value={
            <Badge tone={stats.fcmReady ? "green" : "red"}>
              {stats.fcmReady ? "Connected" : "Missing keys"}
            </Badge>
          }
          hint="Upper bar & lock screen"
        />
        <Stat
          label="Web / PWA Push"
          value={
            <Badge tone={stats.webPushReady ? "green" : "red"}>
              {stats.webPushReady ? "Connected" : "Missing keys"}
            </Badge>
          }
          hint="Chrome & desktop browsers"
        />
        <Stat label="Registered app devices" value={stats.appDevices} hint="Android / iOS FCM tokens" />
        <Stat label="Reachable users" value={stats.reachableUsers} hint={`${stats.webSubscriptions} browser subscription(s)`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card className="p-5">
          <h2 className="text-base font-bold">Send push notification</h2>
          <p className="mt-1 text-xs text-ink-3">Sends immediately to the upper notification bar, lock screen, and in-app inbox.</p>

          <form onSubmit={send} className="mt-4 space-y-4">
            <Field label="Send to">
              <Select value={audience} onChange={(e) => setAudience(e.target.value)}>
                {AUDIENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>

            {audience === "user" && (
              <Field label="User phone, email, or ID" hint="Example: 9000000001 or user@example.com or 12">
                <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Enter phone, email, or user ID" />
              </Field>
            )}

            <Field label="Title" hint={`${title.length}/100`}>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="Flat 20% off on medicines today"
                required
              />
            </Field>

            <Field label="Message" hint={`${body.length}/300`}>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Order before 8 PM for express delivery from a pharmacy near you."
                required
              />
            </Field>

            <Field label="Open page when tapped (optional)" hint="Starts with / — e.g. /, /medicines, /account/orders">
              <Input value={link} onChange={(e) => setLink(e.target.value)} maxLength={200} placeholder="/" />
            </Field>

            <div className="space-y-2 rounded-xl border border-line bg-bg-2/40 p-3">
              <ImageField
                label="Banner image (optional — shows large on Android & Chrome)"
                value={image}
                onChange={setImage}
                format="jpeg"
                hint="Best size: 1024 × 512 px (2:1 landscape). Auto-optimized as JPEG (< 1 MB) for all Android versions."
              />
              <Input
                value={image}
                onChange={(e) => setImage(e.target.value)}
                maxLength={500}
                placeholder="Or paste an https:// banner image URL..."
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="submit" loading={busy} className="gap-2">
                <Send className="size-4" /> Send notification
              </Button>
              {result && <span className="text-sm font-medium text-brand-700">{result}</span>}
              {error && <span className="text-sm font-medium text-red-600">{error}</span>}
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-bold">Android lock screen preview</h2>
          <p className="mt-1 text-xs text-ink-3">Approximate look on the upper banner and locked screen.</p>

          <div className="mt-4 rounded-2xl bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 p-5 text-white">
            <div className="mb-4 text-center">
              <div className="text-3xl font-light tracking-tight">12:30</div>
              <div className="text-[11px] text-slate-300">Sunday, 27 December</div>
            </div>

            <div className="rounded-2xl bg-white/95 p-3.5 text-ink shadow-lg">
              <div className="flex items-center gap-2 text-[11px] text-ink-3">
                <span className="grid size-4 place-items-center rounded-full bg-brand-600 text-white">
                  <Bell className="size-2.5" />
                </span>
                <span className="font-semibold text-ink-2">Nearwell</span>
                <span>·</span>
                <span>now</span>
              </div>
              <div className="mt-1.5 text-sm font-bold leading-snug">
                {title.trim() || "Flat 20% off on medicines today"}
              </div>
              <div className="mt-0.5 text-xs leading-relaxed text-ink-2">
                {body.trim() || "Order before 8 PM for express delivery from a pharmacy near you."}
              </div>
              {image.trim() && (
                <div className="mt-2 overflow-hidden rounded-xl border border-line bg-bg-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- live preview of banner URL */}
                  <img src={image.trim()} alt="" className="aspect-[2/1] w-full object-cover" />
                </div>
              )}
              {link.trim() && (
                <div className="mt-1.5 truncate text-[10px] text-ink-3">Opens: {link.trim()}</div>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold">Recent admin notifications</h2>
        <Table head={["Title", "Message", "Link", "Time"]} empty={!stats.recent.length}>
          {stats.recent.map((row) => (
            <tr key={row.id}>
              <Td className="font-semibold">{row.title}</Td>
              <Td className="max-w-md truncate text-ink-2">{row.body}</Td>
              <Td className="text-xs text-ink-3">{row.link || "/"}</Td>
              <Td className="whitespace-nowrap text-xs text-ink-3">
                {new Date(row.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
