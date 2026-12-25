"use client";
import { ArrowLeft, Briefcase, ChevronDown, Crosshair, Home, Loader2, MapPin, Pencil, Search, Trash2, Users, X, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AddressForm, type EditableAddress } from "@/components/shop/address-form";
import { BRAND, cn } from "@/lib/utils";
import { api } from "./fetcher";
import { useToast } from "./toast";

export interface LocState {
  label: string;
  serviceable: boolean;
  etaMins?: number;
  reason?: string;
  /** true when we don't deliver to the saved location's PIN code at all */
  blocked?: boolean;
  /** true while the shop has stopped taking orders */
  closed?: boolean;
}

interface Place {
  label: string;
  sub?: string;
  lat: number;
  lng: number;
  pincode?: string;
  deliverable?: boolean;
}

type SavedAddress = EditableAddress & { deliverable: boolean };

interface LocResult {
  serviceable: boolean;
  saved: boolean;
  code?: "pincode";
  pincode?: string | null;
  reason?: string;
  etaMins?: number;
  label: string;
}

/** Marks whether the visitor has a deliverable location; AddToCart asks for a location first when not. */
function publishLocation(state: LocState | null, loggedIn: boolean) {
  const d = document.documentElement.dataset;
  d.loc = state && !state.blocked ? "ok" : "none";
  d.locLabel = state?.label ?? "";
  d.user = loggedIn ? "1" : "0";
}

export function LocationButton({ initial, loggedIn, compact }: { initial: LocState | null; loggedIn?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    publishLocation(initial, !!loggedIn);
    if (!initial || initial.blocked) {
      const seen = sessionStorage.getItem("mh_loc_prompt");
      if (!seen) {
        sessionStorage.setItem("mh_loc_prompt", "1");
        setOpen(true);
      }
    }
    const h = () => setOpen(true);
    window.addEventListener("open-location", h);
    return () => window.removeEventListener("open-location", h);
  }, [initial, loggedIn]);
  return (
    <>
      <button data-location onClick={() => setOpen(true)} className="flex w-full min-w-0 flex-col items-start text-left" aria-label="Change delivery location">
        {!compact && (
          <span className="flex max-w-full items-center gap-1 whitespace-nowrap text-[15px] font-extrabold leading-tight md:text-sm">
            {initial?.closed && !initial.blocked ? (
              "Orders are closed"
            ) : initial?.serviceable ? (
              <>
                <Zap className="size-4 fill-brand-500 text-brand-500" /> Delivery in {initial.etaMins} mins
              </>
            ) : initial?.blocked ? (
              <span className="text-danger">Not delivering here</span>
            ) : initial ? (
              <span className="text-warn">Not serviceable right now</span>
            ) : (
              "Select location"
            )}
          </span>
        )}
        <span className="flex max-w-full items-center gap-0.5 text-xs text-ink-2">
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">{initial?.label ?? "Choose your delivery address"}</span>
          <ChevronDown className="size-3 shrink-0" />
        </span>
      </button>
      <LocationModal open={open} onClose={() => setOpen(false)} loggedIn={!!loggedIn} />
    </>
  );
}

const LABEL_ICON = (label: string) => {
  const l = label.toLowerCase();
  if (l === "work" || l === "office") return Briefcase;
  if (l === "family" || l.includes("mom") || l.includes("dad")) return Users;
  if (l === "home") return Home;
  return MapPin;
};

export function LocationModal({ open, onClose, loggedIn }: { open: boolean; onClose: () => void; loggedIn: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [areas, setAreas] = useState<Place[]>([]);
  const [saved, setSaved] = useState<SavedAddress[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"list" | "oops" | "edit">("list");
  const [oopsPin, setOopsPin] = useState<string | null>(null);
  const [editing, setEditing] = useState<SavedAddress | null>(null);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadSaved = useCallback(async () => {
    if (!loggedIn) return setSaved([]);
    try {
      setSaved((await api<{ addresses: SavedAddress[] }>("/api/v1/addresses")).addresses);
    } catch {
      setSaved([]);
    }
  }, [loggedIn]);

  useEffect(() => {
    if (!open) return;
    setView("list");
    setQ("");
    setConfirmDel(null);
    void loadSaved();
    void api<{ results: Place[] }>("/api/v1/location/search?q=").then((r) => setAreas(r.results)).catch(() => setAreas([]));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, loadSaved, onClose]);

  useEffect(() => {
    if (!open || !q.trim()) return setResults([]);
    const t = setTimeout(async () => {
      try {
        setResults((await api<{ results: Place[] }>(`/api/v1/location/search?q=${encodeURIComponent(q.trim())}`)).results);
      } catch {
        setResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, open]);

  function showOops(pin: string | null | undefined) {
    setOopsPin(pin ?? null);
    setView("oops");
  }

  async function choose(p: Place) {
    if (p.deliverable === false && p.pincode && !p.lat && !p.lng) return showOops(p.pincode);
    setBusy(true);
    try {
      const r = await api<LocResult>("/api/v1/location", { body: { lat: p.lat, lng: p.lng, label: p.label, ...(p.pincode ? { pincode: p.pincode } : {}) } });
      if (!r.saved) return showOops(r.pincode ?? p.pincode);
      toast(r.serviceable ? `Delivering to ${r.label} in ~${r.etaMins} mins` : (r.reason ?? "No pharmacy is delivering here right now"), r.serviceable ? "ok" : "err");
      onClose();
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  function detect() {
    if (!("geolocation" in navigator)) return toast("Location is not supported on this device", "err");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => void choose({ label: "Current location", lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        setBusy(false);
        toast("Location permission denied. Search for your area or PIN code instead.", "err");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function remove(a: SavedAddress) {
    if (confirmDel !== a.id) return setConfirmDel(a.id);
    try {
      await api(`/api/v1/addresses?id=${a.id}`, { method: "DELETE" });
      setConfirmDel(null);
      toast("Address deleted");
      void loadSaved();
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  if (!open || typeof document === "undefined") return null;
  const hasSaved = !!saved?.length;

  // Portal to <body>: the sticky header uses backdrop-filter, which would otherwise trap this fixed overlay.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 md:items-start md:pt-[8vh]" onClick={onClose} role="dialog" aria-modal="true" aria-label="Change location">
      <div className="sheet-enter pb-safe relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white md:max-h-[84vh] md:max-w-[600px] md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        {/* Header: detect / search */}
        <div className="shrink-0 bg-[#f4f6fb] px-5 pb-5 pt-4 md:px-7 md:pt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold md:text-xl">
              {view === "edit" && (
                <button onClick={() => setView("list")} className="-ml-1 grid size-8 place-items-center rounded-full hover:bg-white" aria-label="Back">
                  <ArrowLeft className="size-5" />
                </button>
              )}
              {view === "edit" ? "Edit address" : "Change location"}
            </h2>
            <button onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-white" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>
          {view !== "edit" && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button onClick={detect} disabled={busy} className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60">
                <Crosshair className="size-5" /> Detect my location
              </button>
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-3 sm:gap-0" aria-hidden>
                <span className="h-px flex-1 bg-line sm:w-3 sm:flex-none" />
                <span className="grid size-9 place-items-center rounded-full border border-line bg-white">OR</span>
                <span className="h-px flex-1 bg-line sm:w-3 sm:flex-none" />
              </div>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    if (view === "oops") setView("list");
                  }}
                  placeholder="Search area or PIN code"
                  className="h-12 w-full rounded-xl border border-line bg-white pl-10 pr-9 text-[15px] focus:border-brand-500 focus:outline-none"
                  aria-label="Search delivery location"
                  autoFocus
                />
                {q && (
                  <button onClick={() => setQ("")} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-bg-2" aria-label="Clear search">
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {view === "edit" && editing && (
            <div className="p-5 md:px-7">
              <AddressForm
                address={editing}
                onSaved={() => {
                  setView("list");
                  void loadSaved();
                  router.refresh();
                }}
              />
            </div>
          )}

          {view === "oops" && (
            <div className="flex flex-col items-center px-6 pb-8 pt-4 text-center">
              <NotAvailableArt />
              <h3 className="mt-2 text-2xl font-semibold">Oops!</h3>
              <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-ink-2">{BRAND} is not available at this location at the moment. Please select a different location.</p>
              {oopsPin && <p className="mt-1 text-xs text-ink-3">We don&apos;t deliver to PIN code {oopsPin} yet.</p>}
              <button
                onClick={() => {
                  setView("list");
                  setQ("");
                  if (!hasSaved) inputRef.current?.focus();
                }}
                className="mt-6 h-12 rounded-xl bg-brand-600 px-6 font-semibold text-white hover:bg-brand-700"
              >
                {hasSaved ? "Select saved location" : "Try another location"}
              </button>
            </div>
          )}

          {view === "list" && q.trim() && (
            <ul className="divide-y divide-line px-5 md:px-7">
              {results.map((r) => (
                <li key={`${r.lat},${r.lng},${r.label},${r.pincode ?? ""}`}>
                  <button disabled={busy} onClick={() => choose(r)} className="flex w-full items-start gap-3 py-3.5 text-left hover:bg-bg-2/60">
                    <MapPin className="mt-0.5 size-5 shrink-0 text-ink-3" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{r.label}</span>
                      {r.sub && <span className="block truncate text-xs text-ink-3">{r.sub}</span>}
                    </span>
                    {r.deliverable && <span className="mt-0.5 shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">Delivers</span>}
                  </button>
                </li>
              ))}
              {!results.length && <li className="py-8 text-center text-sm text-ink-3">No matching places. Try your area name or 6-digit PIN code.</li>}
            </ul>
          )}

          {view === "list" && !q.trim() && (
            <div className="px-5 pb-6 pt-5 md:px-7">
              {hasSaved && (
                <>
                  <h3 className="mb-3 text-base font-medium text-ink-2">Your saved addresses</h3>
                  <div className="space-y-3">
                    {saved!.map((a) => {
                      const Icon = LABEL_ICON(a.label);
                      return (
                        <div key={a.id} className={cn("flex gap-4 rounded-2xl border border-line bg-white p-4 transition hover:border-brand-300", !a.deliverable && "bg-bg-2/50")}>
                          <button
                            disabled={busy}
                            onClick={() => (a.deliverable ? choose({ label: `${a.label} - ${a.line1}`, lat: a.lat, lng: a.lng, pincode: a.pincode }) : showOops(a.pincode))}
                            className="flex min-w-0 flex-1 gap-4 text-left"
                          >
                            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#f4f6fb] text-[#c99a2e]">
                              <Icon className="size-6" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-semibold">{a.label}</span>
                                {!a.deliverable && <span className="rounded-full bg-danger-bg px-2 py-0.5 text-[11px] font-semibold text-danger">Not deliverable</span>}
                              </span>
                              <span className="mt-0.5 block text-sm leading-snug text-ink-2">
                                {[a.line1, a.line2, a.landmark, a.city].filter(Boolean).join(", ")} {a.pincode}
                              </span>
                            </span>
                          </button>
                          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-start">
                            <button
                              onClick={() => {
                                setEditing(a);
                                setView("edit");
                              }}
                              className="grid size-9 place-items-center rounded-full border border-line text-brand-600 hover:bg-brand-50"
                              aria-label={`Edit ${a.label} address`}
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              onClick={() => remove(a)}
                              className={cn("grid size-9 place-items-center rounded-full border text-danger hover:bg-danger-bg", confirmDel === a.id ? "border-danger bg-danger-bg" : "border-line")}
                              aria-label={confirmDel === a.id ? "Tap again to delete" : `Delete ${a.label} address`}
                              title={confirmDel === a.id ? "Tap again to delete" : "Delete"}
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {confirmDel !== null && <p className="mt-2 text-xs text-danger">Tap the delete button again to remove this address.</p>}
                </>
              )}
              {areas.length > 0 && (
                <div className={cn(hasSaved && "mt-6")}>
                  <h3 className="mb-3 text-base font-medium text-ink-2">We deliver in</h3>
                  <div className="flex flex-wrap gap-2">
                    {areas.map((a) => (
                      <button key={a.pincode} disabled={busy} onClick={() => choose(a)} className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-sm hover:border-brand-400 hover:bg-brand-50">
                        <MapPin className="size-3.5 text-brand-600" />
                        {a.label.split(",")[0]} <span className="text-xs text-ink-3">{a.pincode}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-5 text-xs text-ink-3">We use your location only to find pharmacies, labs and doctors near you. Delivery is available only in the PIN codes we serve.</p>
            </div>
          )}
        </div>

        {busy && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-white/60">
            <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium shadow"><Loader2 className="size-4 animate-spin text-brand-600" /> Checking delivery…</span>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Original illustration: a folded map with a crossed-out pin. */
function NotAvailableArt() {
  return (
    <svg viewBox="0 0 240 170" className="h-40 w-auto" aria-hidden>
      <ellipse cx="120" cy="156" rx="92" ry="8" fill="#eef1f0" />
      <g fill="#e8eefb">
        <ellipse cx="52" cy="40" rx="20" ry="8" />
        <ellipse cx="66" cy="34" rx="14" ry="9" />
        <ellipse cx="190" cy="52" rx="16" ry="6" />
        <ellipse cx="200" cy="47" rx="10" ry="7" />
      </g>
      <path d="M50 70 L95 58 L145 72 L190 60 L190 140 L145 152 L95 138 L50 150 Z" fill="#f4f6fb" stroke="#cfd8d4" strokeWidth="2" strokeLinejoin="round" />
      <path d="M95 58 L95 138 M145 72 L145 152" stroke="#cfd8d4" strokeWidth="2" />
      <path d="M62 120 C 80 100, 100 125, 120 108 S 160 100, 178 92" fill="none" stroke="#9fd7b4" strokeWidth="3" strokeDasharray="6 6" strokeLinecap="round" />
      <path d="M120 22 c-19 0-33 14-33 32 c0 24 33 58 33 58 s33-34 33-58 c0-18-14-32-33-32 z" fill="#1f9d55" />
      <circle cx="120" cy="54" r="12" fill="#fff" />
      <circle cx="166" cy="40" r="15" fill="#fff" stroke="#e5484d" strokeWidth="3" />
      <path d="M160 34 l12 12 M172 34 l-12 12" stroke="#e5484d" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
