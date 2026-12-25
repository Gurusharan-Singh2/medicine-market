"use client";
import { api } from "@/components/client/fetcher";
import { useToast } from "@/components/client/toast";
import { Button, Input, Select } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function CouponForm() {
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState({ code: "", description: "", type: "percent", value: "10", maxDiscount: "100", minOrder: "199", usageLimit: "" });
  return (
    <div className="flex flex-wrap items-end gap-2 text-sm">
      <Input className="h-9 w-28" placeholder="CODE" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
      <Input className="h-9 w-56" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <Select className="h-9 w-28" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="percent">%</option><option value="flat">₹ flat</option></Select>
      <Input className="h-9 w-20" placeholder="Value" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} />
      <Input className="h-9 w-24" placeholder="Max ₹" value={f.maxDiscount} onChange={(e) => setF({ ...f, maxDiscount: e.target.value })} />
      <Input className="h-9 w-24" placeholder="Min order" value={f.minOrder} onChange={(e) => setF({ ...f, minOrder: e.target.value })} />
      <Input className="h-9 w-24" placeholder="Limit" value={f.usageLimit} onChange={(e) => setF({ ...f, usageLimit: e.target.value })} />
      <Button size="sm" onClick={async () => {
        try { await api("/api/v1/admin/actions", { body: { action: "coupon.upsert", code: f.code, description: f.description, type: f.type, value: Number(f.value), maxDiscount: f.maxDiscount ? Number(f.maxDiscount) : null, minOrder: Number(f.minOrder), usageLimit: f.usageLimit ? Number(f.usageLimit) : null, active: true } }); toast("Coupon saved"); router.refresh(); } catch (e) { toast((e as Error).message, "err"); }
      }}>Add coupon</Button>
    </div>
  );
}
