import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/adminAuth";
import { AdminDashboard } from "@/components/features/admin/AdminDashboard";

async function AdminSessionGate() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  return <AdminDashboard adminName={session.name} adminEmail={session.email} />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-[#f2fcf8] text-[13px] font-bold text-[#53756c]">
          Memuat dashboard admin...
        </main>
      }
    >
      <AdminSessionGate />
    </Suspense>
  );
}
