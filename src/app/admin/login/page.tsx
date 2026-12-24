"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error?.message || "Gagal masuk.");
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f2fcf8] px-4 py-10">
      <div className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-[0_8px_30px_rgba(15,59,48,0.1)]">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#08775c] text-white">
            <Lock size={20} />
          </div>
          <div>
            <p className="m-0 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#065844]">
              jasdor
            </p>
            <h1 className="m-0 text-[20px] font-extrabold text-[#0f3b30]">
              Login Admin
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="mb-1 block text-[12px] font-extrabold text-[#0f3b30]">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-11 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white px-4 text-[14px] font-semibold text-[#0f3b30] outline-none focus:border-[#08775c]"
              placeholder="admin@contoh.com"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-1 block text-[12px] font-extrabold text-[#0f3b30]">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 w-full rounded-full border-[1.5px] border-[#e4f4ef] bg-white px-4 text-[14px] font-semibold text-[#0f3b30] outline-none focus:border-[#08775c]"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="m-0 rounded-2xl bg-red-50 px-3 py-2 text-[12px] font-bold text-[#b42318]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full cursor-pointer rounded-full bg-[#08775c] px-4 text-[14px] font-extrabold text-white transition hover:bg-[#07664f] disabled:opacity-55"
          >
            {loading ? "Memverifikasi..." : "Masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}
