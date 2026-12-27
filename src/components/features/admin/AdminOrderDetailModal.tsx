"use client";

import React from "react";
import { ExternalLink, X } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { formatWib } from "./helpers";
import type { AdminOrderDetail, KopsuReceiptInfo } from "./types";

interface AdminOrderDetailModalProps {
  order: AdminOrderDetail;
  receiptInfo: KopsuReceiptInfo | null;
  refundBusy: boolean;
  refundMode: "none" | "api" | "manual";
  refundReason: string;
  refundProof: string;
  refundConfirmCode: string;
  refundConfirmPaidKopsu: boolean;
  onClose: () => void;
  onRunOrderAction: (orderId: string, action: string, extra?: Record<string, unknown>) => void;
  onShowKopsuReceipt: () => void;
  onCancelKopsuOrder: () => void;
  onRefundModeChange: (mode: "none" | "api" | "manual") => void;
  onRefundReasonChange: (v: string) => void;
  onRefundProofChange: (v: string) => void;
  onRefundConfirmCodeChange: (v: string) => void;
  onRefundConfirmPaidKopsuChange: (v: boolean) => void;
}

export function AdminOrderDetailModal({
  order,
  receiptInfo,
  refundBusy,
  refundMode,
  refundReason,
  refundProof,
  refundConfirmCode,
  refundConfirmPaidKopsu,
  onClose,
  onRunOrderAction,
  onShowKopsuReceipt,
  onCancelKopsuOrder,
  onRefundModeChange,
  onRefundReasonChange,
  onRefundProofChange,
  onRefundConfirmCodeChange,
  onRefundConfirmPaidKopsuChange,
}: AdminOrderDetailModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="m-0 text-[11px] font-extrabold text-[#065844]">
              {order.code} {order.kopsuOrderId ? `· ${order.kopsuOrderId}` : ""}
            </p>
            <h2 className="m-0 text-[18px] font-extrabold">{order.outletName}</h2>
            <p className="m-0 text-[12px] text-[#53756c]">
              {order.customer.name} · {order.customer.whatsapp} · Status:{" "}
              <strong>{order.status}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer p-1">
            <X size={20} />
          </button>
        </div>

        {order.status === "MENUNGGU_BAYAR_KOPSU" && order.kopsuPayment && (
          <div className="mt-3 rounded-2xl bg-[#fff1d6] p-3 text-[12px]">
            <p className="m-0 font-extrabold text-[#8a5a00]">Antrean: Perlu dibayar ke Kopsu</p>
            {order.kopsuPayment.type === "qris" && order.kopsuPayment.qr_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={order.kopsuPayment.qr_image}
                alt="QRIS Kopsu"
                className="mt-2 h-48 w-48 rounded-xl bg-white p-2"
              />
            )}
            {order.kopsuPayment.type === "link" && order.kopsuPayment.url && (
              <a
                href={order.kopsuPayment.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-extrabold text-[#065844]"
              >
                <ExternalLink size={14} /> Buka link bayar Kopsu
              </a>
            )}
            {order.kopsuPayment.type === "push" && (
              <p className="m-0 mt-1">Tagihan push dikirim ke e-wallet terkait.</p>
            )}
          </div>
        )}

        {receiptInfo && (
          <div className="mt-3 rounded-xl bg-[#f2fcf8] p-3 text-[12px]">
            {receiptInfo.url && (
              <a
                href={receiptInfo.url}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#065844]"
              >
                Buka struk Kopsu
              </a>
            )}
            {receiptInfo.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={receiptInfo.image} alt="Struk Kopsu" className="mt-2 max-h-72 rounded-lg" />
            )}
            {!receiptInfo.url && !receiptInfo.image && (
              <pre>{JSON.stringify(receiptInfo, null, 2)}</pre>
            )}
          </div>
        )}

        <div className="mt-3 rounded-2xl bg-[#f2fcf8] p-3 text-[12px]">
          <p className="m-0">
            Modal: <strong>{formatRupiah(order.actualCostIdr ?? order.totalCostIdr)}</strong> · Jual:{" "}
            <strong>{formatRupiah(order.totalSellIdr)}</strong> · Markup: {order.markupPercent}%
          </p>
          {order.idempotencyKey && (
            <p className="m-0 mt-1 text-[11px] text-[#53756c]">
              Idempotency-Key: {order.idempotencyKey}
            </p>
          )}
          {order.kopsuErrorMessage && (
            <p className="m-0 mt-1 font-bold text-[#b42318]">{order.kopsuErrorMessage}</p>
          )}
        </div>

        {order.refund && (
          <div className="mt-3 rounded-2xl border border-red-200 bg-red-50/70 p-3 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 font-extrabold text-[#b42318]">
                Status Refund: {order.refund.status}
                {order.refund.status === "DITERIMA" && !order.refund.bankConfirmedAt
                  ? " (menunggu konfirmasi bank)"
                  : ""}
              </p>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0f3b30]">
                {order.refund.channel || "-"}
              </span>
            </div>
            <p className="m-0 mt-1 text-[#53756c]">
              Nominal: <strong>{formatRupiah(order.refund.amountIdr)}</strong> · Percobaan:{" "}
              {order.refund.attempts ?? 0}
              {order.refund.refundKey ? ` · Key: ${order.refund.refundKey}` : ""}
            </p>
            {order.refund.midtransMessage && (
              <p className="m-0 mt-1 text-[11px] text-[#0f3b30]">
                Midtrans ({order.refund.midtransStatusCode || "-"}): {order.refund.midtransMessage}
              </p>
            )}
            {order.refund.manualReference && (
              <p className="m-0 mt-1 text-[11px] text-[#0f3b30]">
                Ref Manual: <strong>{order.refund.manualReference}</strong>
              </p>
            )}
            {order.refund.bankConfirmedAt && (
              <p className="m-0 mt-1 text-[11px] text-[#065844]">
                Terkonfirmasi bank: {formatWib(order.refund.bankConfirmedAt)} WIB
              </p>
            )}
            {order.refund.needsReview && (
              <p className="m-0 mt-1 font-bold text-[#8a5a00]">
                Terdeteksi partial_refund di luar aplikasi — perlu ditinjau manual.
              </p>
            )}
          </div>
        )}

        {order.refundEligibility && (
          <div className="mt-3 rounded-2xl bg-[#f8faf9] p-3 text-[12px]">
            <p className="m-0 font-bold text-[#0f3b30]">
              Pembayaran: {order.payment?.paymentType || "-"}
              {order.payment?.acquirer ? ` (${order.payment.acquirer})` : ""} · Jalur refund:{" "}
              <strong>{order.refundEligibility.channel}</strong> · Batas:{" "}
              {order.refundEligibility.windowLabel}
              {order.refundEligibility.windowRemainingDays !== null
                ? ` (sisa ${order.refundEligibility.windowRemainingDays} hari)`
                : ""}
            </p>
            {order.refundEligibility.blockedReason && (
              <p className="m-0 mt-1 font-bold text-[#b42318]">
                {order.refundEligibility.blockedReason}
              </p>
            )}
            {order.refundEligibility.warnings.map((w, idx) => (
              <p key={idx} className="m-0 mt-1 text-[11px] text-[#8a5a00]">
                ⚠ {w}
              </p>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {order.kopsuOrderId && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRunOrderAction(order.id, "sync_kopsu")}
              className="cursor-pointer rounded-full bg-[#f2fcf8] px-3 py-1.5 text-[11px] font-extrabold text-[#065844] disabled:opacity-50"
            >
              Sinkron Kopsu
            </button>
          )}
          {order.kopsuOrderId && (
            <button
              type="button"
              onClick={onShowKopsuReceipt}
              className="cursor-pointer rounded-full bg-[#e0eeff] px-3 py-1.5 text-[11px] font-extrabold text-[#175cd3]"
            >
              Lihat struk Kopsu
            </button>
          )}
          {order.kopsuOrderId && order.status === "MENUNGGU_BAYAR_KOPSU" && (
            <button
              type="button"
              onClick={onCancelKopsuOrder}
              className="cursor-pointer rounded-full bg-red-50 px-3 py-1.5 text-[11px] font-extrabold text-[#b42318]"
            >
              Batalkan Order Kopsu
            </button>
          )}
          {(order.status === "DIBAYAR" || order.status === "GAGAL_KOPSU") && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRunOrderAction(order.id, "approve_and_send_kopsu")}
              className="cursor-pointer rounded-full bg-[#08775c] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
            >
              {order.status === "DIBAYAR" ? "Setujui & Kirim ke Kopsu" : "Kirim ulang ke Kopsu"}
            </button>
          )}
          {order.status === "DIPROSES" && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRunOrderAction(order.id, "mark_ready")}
              className="cursor-pointer rounded-full bg-[#d6f5e9] px-3 py-1.5 text-[11px] font-extrabold text-[#065844] disabled:opacity-50"
            >
              Tandai Siap Diambil
            </button>
          )}
          {(order.status === "DIPROSES" || order.status === "SIAP_DIAMBIL") && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRunOrderAction(order.id, "mark_done")}
              className="cursor-pointer rounded-full bg-[#08775c] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
            >
              Tandai Selesai
            </button>
          )}
          {order.payment && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRunOrderAction(order.id, "refund_check")}
              className="cursor-pointer rounded-full bg-[#e0eeff] px-3 py-1.5 text-[11px] font-extrabold text-[#175cd3] disabled:opacity-50"
            >
              Cek status refund
            </button>
          )}
          {order.refundEligibility?.canUseApi && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRefundModeChange(refundMode === "api" ? "none" : "api")}
              className="cursor-pointer rounded-full bg-[#b42318] px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
            >
              Refund Midtrans
            </button>
          )}
          {order.refundEligibility?.allowed && (
            <button
              type="button"
              disabled={refundBusy}
              onClick={() => onRefundModeChange(refundMode === "manual" ? "none" : "manual")}
              className="cursor-pointer rounded-full bg-red-100 px-3 py-1.5 text-[11px] font-extrabold text-[#b42318] disabled:opacity-50"
            >
              Catat refund manual
            </button>
          )}
        </div>

        {refundMode !== "none" && order.refundEligibility?.allowed && (
          <div className="mt-3 space-y-2 rounded-2xl bg-red-50 p-3 text-[12px]">
            <p className="m-0 font-extrabold text-[#b42318]">
              {refundMode === "api"
                ? `Konfirmasi Refund Penuh Midtrans (${formatRupiah(order.totalSellIdr)})`
                : `Catat Refund Manual (${formatRupiah(order.totalSellIdr)})`}
            </p>
            <input
              type="text"
              value={refundReason}
              onChange={(e) => onRefundReasonChange(e.target.value)}
              placeholder="Alasan refund (wajib)"
              className="min-h-10 w-full rounded-full border border-red-200 bg-white px-3 text-[12px]"
            />
            {refundMode === "manual" && (
              <input
                type="text"
                value={refundProof}
                onChange={(e) => onRefundProofChange(e.target.value)}
                placeholder="Nomor bukti transfer / catatan refund manual (wajib)"
                className="min-h-10 w-full rounded-full border border-red-200 bg-white px-3 text-[12px]"
              />
            )}
            <input
              type="text"
              value={refundConfirmCode}
              onChange={(e) => onRefundConfirmCodeChange(e.target.value)}
              placeholder={`Ketik kode order "${order.code}" untuk konfirmasi`}
              className="min-h-10 w-full rounded-full border border-red-200 bg-white px-3 text-[12px]"
            />
            {order.refundEligibility.requiresPaidKopsuConfirm && (
              <label className="flex items-start gap-2 text-[11px] font-bold text-[#b42318]">
                <input
                  type="checkbox"
                  checked={refundConfirmPaidKopsu}
                  onChange={(e) => onRefundConfirmPaidKopsuChange(e.target.checked)}
                  className="mt-0.5"
                />
                Saya paham order ini sudah dibayar/diproses di Kopsu dan modal Kopsu menjadi kerugian.
              </label>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={
                  refundBusy ||
                  !refundReason.trim() ||
                  refundConfirmCode.trim() !== order.code ||
                  (refundMode === "manual" && !refundProof.trim()) ||
                  (order.refundEligibility.requiresPaidKopsuConfirm && !refundConfirmPaidKopsu)
                }
                onClick={() =>
                  refundMode === "api"
                    ? onRunOrderAction(order.id, "refund", {
                        reason: refundReason,
                        confirmOrderCode: refundConfirmCode,
                        confirmPaidKopsu: refundConfirmPaidKopsu,
                      })
                    : onRunOrderAction(order.id, "refund_manual", {
                        reason: refundReason,
                        manualReference: refundProof,
                        confirmOrderCode: refundConfirmCode,
                        confirmPaidKopsu: refundConfirmPaidKopsu,
                      })
                }
                className="cursor-pointer rounded-full bg-[#b42318] px-4 py-2 text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {refundBusy
                  ? "Memproses..."
                  : refundMode === "api"
                    ? "Kirim Refund ke Midtrans"
                    : "Simpan Refund Manual"}
              </button>
              <button
                type="button"
                onClick={() => onRefundModeChange("none")}
                className="cursor-pointer rounded-full bg-white px-4 py-2 text-[12px] font-bold text-[#53756c]"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        <div className="mt-4">
          <h3 className="m-0 mb-2 text-[12px] font-extrabold text-[#065844]">Timeline Status</h3>
          <ul className="m-0 space-y-1.5 text-[11px]">
            {order.history.map((h) => (
              <li key={h.id} className="rounded-xl bg-[#f2fcf8] px-3 py-1.5">
                <strong>
                  {h.fromStatus ?? "BARU"} → {h.toStatus}
                </strong>{" "}
                ({h.actorType}) · {formatWib(h.createdAt)}
                {h.note ? <div className="text-[#53756c]">{h.note}</div> : null}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
