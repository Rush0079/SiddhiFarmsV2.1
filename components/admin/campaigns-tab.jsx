"use client";

import React, { useState, useEffect } from "react";
import {
  Calendar,
  Send,
  Mail,
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  AlertCircle,
  Tag,
  Gift,
  RefreshCw,
} from "lucide-react";

export default function CampaignsTab({ adminFetch = fetch }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [testEmail, setTestEmail] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const fetchCampaigns = async () => {
    try {
      setLoading(true);
      const res = await adminFetch("/api/campaigns/holiday");
      if (res.status === 401 || res.status === 403) return;
      const json = await res.json();
      if (json.success) {
        setData(json);
      }
    } catch (err) {
      console.error("Failed to load holiday campaigns:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const handleTestPreview = async (campaignId, stage, forceStayStatus = undefined) => {
    try {
      setActionLoading(true);
      const modeLabel = forceStayStatus === 'sold_out' 
        ? ' (Day Tour Only Variant)' 
        : forceStayStatus === 'available' 
        ? ' (Villa Stay Variant)' 
        : '';
      setStatusMessage({ type: "info", text: `Dispatching Stage ${stage} preview email${modeLabel}...` });

      const res = await adminFetch("/api/campaigns/holiday", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preview_test",
          campaignId,
          stage,
          forceStayStatus,
          testEmail: testEmail.trim() || undefined,
        }),
      });
      if (res.status === 401 || res.status === 403) return;

      const json = await res.json();
      if (json.success) {
        setStatusMessage({
          type: "success",
          text: `✓ ${json.message || "Preview email sent successfully! Please check your inbox."}`,
        });
      } else {
        setStatusMessage({
          type: "error",
          text: `Failed: ${json.error || "Could not dispatch test email"}`,
        });
      }
    } catch (err) {
      setStatusMessage({ type: "error", text: err.message || "Network error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTriggerToday = async () => {
    try {
      setActionLoading(true);
      setStatusMessage({ type: "info", text: "Checking for active holiday campaigns..." });

      const res = await adminFetch("/api/campaigns/holiday", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "trigger_today" }),
      });
      if (res.status === 401 || res.status === 403) return;

      const json = await res.json();
      if (json.success) {
        const sent = json.result?.sentCount || 0;
        const skipped = json.result?.skippedDuplicateCount || 0;
        setStatusMessage({
          type: "success",
          text: `✓ Campaign cycle complete. Sent: ${sent}, Skipped (Already Received): ${skipped}`,
        });
        fetchCampaigns();
      } else {
        setStatusMessage({
          type: "error",
          text: `Failed: ${json.error || "Campaign trigger failed"}`,
        });
      }
    } catch (err) {
      setStatusMessage({ type: "error", text: err.message || "Network error" });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-slate-500">
        <RefreshCw className="mx-auto h-8 w-8 animate-spin text-[#173d35]" />
        <p className="mt-3 font-serif">Loading Holiday Sales Campaigns...</p>
      </div>
    );
  }

  const campaigns = data?.campaigns || [];
  const audienceCount = data?.eligibleAudienceCount || 0;
  const deliveryHistory = data?.deliveryHistory || [];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header & Metrics Banner */}
      <div className="flex flex-col gap-4 rounded-3xl bg-gradient-to-br from-[#173d35] via-[#1e4d42] to-[#0f2823] p-6 text-white shadow-xl md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#d5b36a]/20 px-3 py-0.5 text-xs font-bold tracking-wider text-[#d5b36a] uppercase">
              Automated Customer Re-Engagement
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-300">
              <Sparkles className="h-3 w-3 text-amber-400" /> 2-Stage Strategy
            </span>
          </div>
          <h2 className="font-serif text-2xl font-bold text-white md:text-3xl">
            Seasonal Holiday Sales Campaigns
          </h2>
          <p className="max-w-2xl text-xs text-slate-200">
            Re-engage verified past guests for the 4 flagship celebrations with automated
            luxury emails: <strong>20 days early at 10% off</strong> and <strong>5 days prior at 15% off</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-2xl bg-black/25 border border-white/10 px-4 py-3 text-center backdrop-blur-md">
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-300">
              <Users className="h-4 w-4 text-[#d5b36a]" /> Loyal Guest Audience
            </div>
            <div className="mt-1 font-serif text-2xl font-bold text-white">{audienceCount}</div>
            <div className="text-[10px] text-slate-400">Verified Past Bookings</div>
          </div>

          <button
            type="button"
            onClick={handleTriggerToday}
            disabled={actionLoading}
            className="flex items-center gap-2 rounded-xl bg-[#d5b36a] px-4 py-3 text-xs font-bold text-[#173d35] shadow-lg transition hover:bg-[#c4a259] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${actionLoading ? "animate-spin" : ""}`} />
            Run Campaign Check Now
          </button>
        </div>
      </div>

      {/* Status Notice Banner */}
      {statusMessage && (
        <div
          className={`flex items-center justify-between rounded-2xl p-4 text-xs font-medium shadow-sm ${
            statusMessage.type === "success"
              ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
              : statusMessage.type === "error"
              ? "bg-rose-50 text-rose-900 border border-rose-200"
              : "bg-amber-50 text-amber-900 border border-amber-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Test Preview Dispatch Box */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-serif text-sm font-bold text-slate-900 flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#173d35]" /> Test Preview Email Dispatch
            </h3>
            <p className="text-xs text-slate-500">
              Send a real sample of either stage email to any inbox to verify layout, colors, and coupons.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="email"
              placeholder="e.g. your-email@gmail.com"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-[#173d35] focus:outline-none"
            />
            <span className="text-[11px] text-slate-400">
              (Leave blank to send to owner email)
            </span>
          </div>
        </div>
      </div>

      {/* The 4 Holiday Campaign Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {campaigns.map((camp) => (
          <div
            key={camp.id}
            className="flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
          >
            {/* Card Header */}
            <div
              className="p-5 text-white"
              style={{
                background: `linear-gradient(135deg, ${camp.themeColor} 0%, #0f172a 100%)`,
                borderBottom: `3px solid ${camp.accentColor}`,
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider uppercase"
                    style={{ backgroundColor: `${camp.accentColor}33`, color: camp.accentColor }}
                  >
                    Annual Celebration Sale
                  </span>
                  <h3 className="mt-1.5 font-serif text-lg font-bold text-white">{camp.name}</h3>
                  <p className="text-xs text-slate-300 italic">{camp.tagline}</p>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2 text-center backdrop-blur-md">
                  <div className="text-[10px] uppercase font-bold text-slate-300">Holiday Date</div>
                  <div className="font-serif text-sm font-bold text-white">{camp.holidayDate}</div>
                  <div className="text-[10px] text-amber-300 font-semibold">
                    {camp.daysUntilHoliday > 0 ? `In ${camp.daysUntilHoliday} days` : "Passed"}
                  </div>
                </div>
              </div>
            </div>

            {/* Stages Breakdown */}
            <div className="p-5 space-y-4 text-xs text-slate-700">
              {/* Real-time Room Stay Availability Badge */}
              {camp.stayAvailability && (
                <div
                  className={`rounded-2xl p-3.5 border transition-all ${
                    camp.stayAvailability.stayStatus === "sold_out"
                      ? "bg-rose-50/80 border-rose-200 text-rose-900"
                      : camp.stayAvailability.stayStatus === "limited"
                      ? "bg-amber-50/80 border-amber-200 text-amber-900"
                      : "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 text-xs">
                        {camp.stayAvailability.stayStatus === "sold_out"
                          ? "🔴"
                          : camp.stayAvailability.stayStatus === "limited"
                          ? "🟡"
                          : "🟢"}
                      </span>
                      <div>
                        <div className="font-bold text-[12px]">
                          {camp.stayAvailability.stayStatus === "sold_out"
                            ? "Overnight Stays: Sold Out"
                            : camp.stayAvailability.stayStatus === "limited"
                            ? `Only 1 Stay Unit Left (${camp.stayAvailability.availableStayServices[0]})`
                            : `Overnight Stays: Available (${camp.stayAvailability.availableCount}/${camp.stayAvailability.totalStayUnits} free)`}
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          {camp.stayAvailability.stayStatus === "sold_out"
                            ? "Emails dynamically pivot to Grand One Day Tour & Water Park Celebration."
                            : "Emails promote Luxury Villa Stays with One Day Tour options."}
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-1 font-medium">
                          ✦ One Day Tour: Open with unlimited capacity for large groups &amp; families
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider border ${
                        camp.stayAvailability.stayStatus === "sold_out"
                          ? "bg-rose-100 text-rose-800 border-rose-300"
                          : camp.stayAvailability.stayStatus === "limited"
                          ? "bg-amber-100 text-amber-800 border-amber-300"
                          : "bg-emerald-100 text-emerald-800 border-emerald-300"
                      }`}
                    >
                      {camp.stayAvailability.stayStatus === "sold_out" ? "Tour Mode" : "Stay Mode"}
                    </span>
                  </div>
                </div>
              )}

              {/* Stage 1: 20 Days Early */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 transition hover:border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e3eee1] font-bold text-[#173d35] text-[11px]">
                      1
                    </span>
                    <div>
                      <strong className="text-slate-900">Stage 1: Early Bird Announcement</strong>
                      <div className="text-[11px] text-slate-500">20 Days Prior to Sale Date</div>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#e3eee1] text-[#173d35] border border-[#cbe1ca] px-2.5 py-1 font-bold text-[11px]">
                    10% DISCOUNT
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 text-[11px]">
                  <div>
                    <span className="text-slate-500">Dispatch Date: </span>
                    <strong className="text-slate-800">{camp.stage1.date}</strong>{" "}
                    <span className="text-slate-400">
                      ({camp.stage1.daysUntil > 0 ? `in ${camp.stage1.daysUntil} days` : "scheduled annually"})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 border border-slate-200">
                      {camp.stage1.couponCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTestPreview(camp.id, 1)}
                      disabled={actionLoading}
                      title="Preview email based on real-time room availability"
                      className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-slate-700 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                    >
                      Send Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestPreview(camp.id, 1, "sold_out")}
                      disabled={actionLoading}
                      title="Test how email appears when rooms are sold out (Day Tour Only)"
                      className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                    >
                      Test Day Tour
                    </button>
                  </div>
                </div>
              </div>

              {/* Stage 2: 5 Days Prior */}
              <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4 transition hover:border-amber-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 font-bold text-amber-800 text-[11px]">
                      2
                    </span>
                    <div>
                      <strong className="text-slate-900">Stage 2: Final Urgency Call</strong>
                      <div className="text-[11px] text-slate-500">5 Days Prior to Sale Date</div>
                    </div>
                  </div>
                  <span className="rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 font-bold text-[11px]">
                    15% DISCOUNT
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/60 pt-2.5 text-[11px]">
                  <div>
                    <span className="text-slate-500">Dispatch Date: </span>
                    <strong className="text-slate-800">{camp.stage2.date}</strong>{" "}
                    <span className="text-slate-400">
                      ({camp.stage2.daysUntil > 0 ? `in ${camp.stage2.daysUntil} days` : "scheduled annually"})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 border border-slate-200">
                      {camp.stage2.couponCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTestPreview(camp.id, 2)}
                      disabled={actionLoading}
                      title="Preview email based on real-time room availability"
                      className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-slate-700 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                    >
                      Send Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestPreview(camp.id, 2, "sold_out")}
                      disabled={actionLoading}
                      title="Test how email appears when rooms are sold out (Day Tour Only)"
                      className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                    >
                      Test Day Tour
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Card Footer */}
            <div className="border-t border-slate-100 bg-slate-50/70 p-3 text-center text-[11px] text-slate-500">
              🛡️ Anti-Spam Protected • Automatic Single Dispatch per Customer Stage
            </div>
          </div>
        ))}
      </div>

      {/* Recent Campaign Dispatch Logs Table */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-serif text-base font-bold text-slate-900">
              Recent Holiday Campaign Delivery Logs
            </h3>
            <p className="text-xs text-slate-500">
              Track of customers who have received specific holiday sale stage offers.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            {deliveryHistory.length} Logged Entries
          </span>
        </div>

        {deliveryHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
            No emails have been dispatched for the current cycle yet. Use "Run Campaign Check Now" or "Send Preview" to test.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Customer Email</th>
                  <th className="py-2.5 px-3">Campaign &amp; Stage</th>
                  <th className="py-2.5 px-3">Discount</th>
                  <th className="py-2.5 px-3">Coupon Code</th>
                  <th className="py-2.5 px-3">Dispatched At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveryHistory.slice(0, 10).map((log, i) => (
                  <tr key={i} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-800">
                      {log.details?.email || log.key}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#173d35]">
                      {log.details?.campaignKey || "Holiday Sale"}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                        {log.details?.discount ? `${log.details.discount}%` : "Offer"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                      {log.details?.couponCode || "—"}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                      {log.details?.sentAt ? new Date(log.details.sentAt).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
