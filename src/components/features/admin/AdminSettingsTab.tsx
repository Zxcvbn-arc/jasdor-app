"use client";

import React from "react";
import { formatRupiah } from "@/lib/format";
import type { SettingsData } from "./types";

interface AdminSettingsTabProps {
  settings: SettingsData;
  markupInput: string;
  feeBpsInput: string;
  autoDispatchToKopsu: boolean;
  telegramEnabled: boolean;
  whatsappEnabled: boolean;
  whatsappNotifyPending: boolean;
  testWaPhone: string;
  notifTestBusy: boolean;
  onMarkupChange: (v: string) => void;
  onFeeBpsChange: (v: string) => void;
  onAutoDispatchChange: (v: boolean) => void;
  onTelegramChange: (v: boolean) => void;
  onWhatsappChange: (v: boolean) => void;
  onWhatsappNotifyPendingChange: (v: boolean) => void;
  onTestWaPhoneChange: (v: string) => void;
  onSaveSettings: (e: React.FormEvent) => void;
  onSendTestNotification: (channel: "telegram" | "whatsapp") => void;
}

export function AdminSettingsTab({
  settings,
  markupInput,
  feeBpsInput,
  autoDispatchToKopsu,
  telegramEnabled,
  whatsappEnabled,
  whatsappNotifyPending,
  testWaPhone,
  notifTestBusy,
  onMarkupChange,
  onFeeBpsChange,
  onAutoDispatchChange,
  onTelegramChange,
  onWhatsappChange,
  onWhatsappNotifyPendingChange,
  onTestWaPhoneChange,
  onSaveSettings,
  onSendTestNotification,
}: AdminSettingsTabProps) {
  return (
    <section className="mt-4 grid gap-4 md:grid-cols-2">
      <form
        onSubmit={onSaveSettings}
        className="space-y-4 rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]"
      >
        <h2 className="m-0 text-[16px] font-extrabold">Pengaturan Markup Global</h2>
        <div>
          <label className="mb-1 block text-[12px] font-bold">Persentase Markup (0–500%)</label>
          <input
            type="number"
            min={0}
            max={500}
            step={1}
            value={markupInput}
            onChange={(e) => onMarkupChange(e.target.value)}
            className="min-h-11 w-full rounded-full border border-[#dbefe8] px-4 text-[14px] font-bold"
          />
        </div>
        <div>
          <label className="mb-1 block text-[12px] font-bold">
            Estimasi Biaya Gateway (bps, 5 = 0.05%, 70 = 0.70%)
          </label>
          <input
            type="number"
            min={0}
            max={5000}
            step={1}
            value={feeBpsInput}
            onChange={(e) => onFeeBpsChange(e.target.value)}
            className="min-h-11 w-full rounded-full border border-[#dbefe8] px-4 text-[14px] font-bold"
          />
        </div>
        {!settings.feeCoverage.covered && settings.feeCoverage.warning && (
          <p className="m-0 rounded-2xl bg-[#fff1d6] p-3 text-[12px] font-bold text-[#8a5a00]">
            {settings.feeCoverage.warning}
          </p>
        )}
        <div className="space-y-2 border-t border-[#dbefe8] pt-3">
          <div className="text-[13px] font-extrabold">Alur Pengiriman Pesanan ke Kopsu</div>
          <label className="flex cursor-pointer items-start gap-2 text-[12px] font-semibold">
            <input
              type="checkbox"
              checked={autoDispatchToKopsu}
              onChange={(e) => onAutoDispatchChange(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Kirim otomatis ke Kopsu setelah pembayaran Midtrans{" "}
              <span className="block text-[11px] font-normal text-[#53756c]">
                Jika dimatikan (Mode Manual), order lunas akan berhenti di status{" "}
                <strong>DIBAYAR</strong> dan menunggu persetujuan admin di <code>/admin</code>{" "}
                sebelum dikirim ke Kopsu.
              </span>
            </span>
          </label>
        </div>
        <div className="space-y-2 border-t border-[#dbefe8] pt-3">
          <div className="text-[13px] font-extrabold">Notifikasi Telegram &amp; WhatsApp</div>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
            <input
              type="checkbox"
              checked={telegramEnabled}
              onChange={(e) => onTelegramChange(e.target.checked)}
            />
            <span>
              Aktifkan Notifikasi Telegram Admin{" "}
              <span className="text-[#53756c]">
                ({settings.notifications?.telegramConfigured ? "env siap" : "env belum diisi"})
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
            <input
              type="checkbox"
              checked={whatsappEnabled}
              onChange={(e) => onWhatsappChange(e.target.checked)}
            />
            <span>
              Aktifkan Status WhatsApp Pembeli{" "}
              <span className="text-[#53756c]">
                (provider: {settings.notifications?.whatsappProvider ?? "disabled"}
                {settings.notifications?.whatsappConfigured ? ", siap" : ", belum lengkap"})
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
            <input
              type="checkbox"
              checked={whatsappNotifyPending}
              onChange={(e) => onWhatsappNotifyPendingChange(e.target.checked)}
            />
            <span>Kirim WA juga saat order baru dibuat (Menunggu Pembayaran)</span>
          </label>
        </div>
        <button
          type="submit"
          className="min-h-11 w-full cursor-pointer rounded-full bg-[#08775c] text-[14px] font-extrabold text-white"
        >
          Simpan Pengaturan
        </button>

        <div className="space-y-2 border-t border-[#dbefe8] pt-3">
          <div className="text-[12px] font-extrabold text-[#0f3b30]">Uji Kirim Notifikasi</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={notifTestBusy}
              onClick={() => onSendTestNotification("telegram")}
              className="min-h-9 cursor-pointer rounded-full bg-[#0f3b30] px-4 text-[12px] font-bold text-white disabled:opacity-50"
            >
              Test Telegram Admin
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={testWaPhone}
              onChange={(e) => onTestWaPhoneChange(e.target.value)}
              placeholder="0812xxxx (nomor WA uji)"
              className="min-h-9 flex-1 rounded-full border border-[#dbefe8] px-3 text-[12px]"
            />
            <button
              type="button"
              disabled={notifTestBusy}
              onClick={() => onSendTestNotification("whatsapp")}
              className="min-h-9 cursor-pointer rounded-full bg-[#08775c] px-4 text-[12px] font-bold text-white disabled:opacity-50"
            >
              Test WhatsApp
            </button>
          </div>
        </div>
      </form>

      <div className="rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(15,59,48,0.08)]">
        <h2 className="m-0 mb-3 text-[16px] font-extrabold">
          Contoh Hitungan (Markup {settings.markupPercent}%)
        </h2>
        <p className="m-0 mb-3 text-[12px] text-[#53756c]">
          Dibulatkan ke atas ke Rp500. Perubahan markup tidak mengubah order yang sudah dibuat.
        </p>
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-[#dbefe8] text-[#53756c]">
            <tr>
              <th className="py-2">Modal Kopsu</th>
              <th className="py-2">Harga Jual</th>
            </tr>
          </thead>
          <tbody>
            {settings.examples.map((ex) => (
              <tr key={ex.costIdr} className="border-b border-[#f2fcf8]">
                <td className="py-2">{formatRupiah(ex.costIdr)}</td>
                <td className="py-2 font-extrabold text-[#08775c]">{formatRupiah(ex.sellIdr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
