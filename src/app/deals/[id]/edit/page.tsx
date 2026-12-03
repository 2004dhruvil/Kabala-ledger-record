"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DealForm, InitialDealData } from "@/components/DealForm";
import { useApp } from "@/components/AppContext";

function EditDealInner() {
  const params = useParams<{ id: string }>();
  const { t } = useApp();
  const [deal, setDeal] = useState<InitialDealData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/deals/${params.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data.deal) setDeal(data.deal);
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return <div className="py-12 text-center text-stone-500">{t.common.loading}</div>;
  }
  if (!deal) {
    return <div className="py-12 text-center text-rose-600">Deal not found</div>;
  }
  return <DealForm initialDeal={deal} />;
}

export default function EditDealPage() {
  return (
    <AppShell>
      <EditDealInner />
    </AppShell>
  );
}

