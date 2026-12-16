"use client";

import { use, useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft } from "@fortawesome/free-solid-svg-icons/faArrowLeft";
import { faUserCircle } from "@fortawesome/free-solid-svg-icons/faUserCircle";
import { faStar } from "@fortawesome/free-solid-svg-icons/faStar";
import { faLocationDot } from "@fortawesome/free-solid-svg-icons/faLocationDot";
import { faSpinner } from "@fortawesome/free-solid-svg-icons/faSpinner";
import { faCircleCheck } from "@fortawesome/free-solid-svg-icons/faCircleCheck";
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons/faTriangleExclamation";
import { faComments } from "@fortawesome/free-solid-svg-icons/faComments";
import { faCreditCard } from "@fortawesome/free-solid-svg-icons/faCreditCard";
import { faHospital } from "@fortawesome/free-solid-svg-icons/faHospital";
import { faRotateRight } from "@fortawesome/free-solid-svg-icons/faRotateRight";
import { faFileLines } from "@fortawesome/free-solid-svg-icons/faFileLines";
import { faUserInjured } from "@fortawesome/free-solid-svg-icons/faUserInjured";
import { faCamera } from "@fortawesome/free-solid-svg-icons/faCamera";
import { faXmark } from "@fortawesome/free-solid-svg-icons/faXmark";
import ChatModal from "@/components/ChatModal";
import { getBookingDetail, getBookingProgress, fetchPatientById, rateBooking, chargePayment, getPaymentStatus, getToken, getSocketBaseUrl } from "@/lib/api";
import { BOOKING_STATUS_LABELS, PROGRESS_LABELS } from "@/lib/constants";
import styles from "../bookings.module.css";
import { io } from "socket.io-client";

const PROGRESS_ORDER = [
  "heading_to_patient",
  "picked_up_patient",
  "heading_to_facility",
  "arrived_registration",
  "waiting_in_queue",
  "in_consultation",
  "heading_back",
  "completed",
];

export default function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const [booking, setBooking] = useState<any>(null);
  const [patient, setPatient] = useState<any>(null);
  const [caregiver, setCaregiver] = useState<any>(null);
  const [progressList, setProgressList] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [rating, setRating] = useState<number>(0);
  const [review, setReview] = useState("");
  const [showChat, setShowChat] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const b = await getBookingDetail(id);
      setBooking(b);
      
      // Extract nested caregiver data from booking response
      if (b.caregiver) {
        setCaregiver(b.caregiver);
      }
      
      if (b.patientId) {
        try {
          const p = await fetchPatientById(b.patientId);
          setPatient(p);
        } catch (e) { console.error(e); }
      }

      if (b.report) {
        setReport(b.report);
      }
      
      try {
        const prog = await getBookingProgress(id);
        setProgressList(prog.history);
      } catch (e) { console.error(e); }
    } catch (e) {
      console.error("Failed to load booking details", e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();

    // ── WebSocket Listener ──
    const token = getToken();
    const socketUrl = getSocketBaseUrl();
    const socket = io(socketUrl, { auth: { token } });

    socket.on("connect", () => {
      socket.emit("join_booking", id);
    });

    const handleUpdate = (data: any) => {
      console.log("WebSocket booking event received", data);
      loadData();
    };

    socket.on("booking_status_updated", handleUpdate);
    socket.on("booking_updated", handleUpdate);
    socket.on("booking_status_changed", handleUpdate);
    socket.on("progress_update", handleUpdate);

    return () => {
      socket.disconnect();
    };
  }, [id, loadData]);

  const syncPaymentAndReload = useCallback(async () => {
    await getPaymentStatus(id).catch(() => null);
    await loadData();
  }, [id, loadData]);

  // Auto-poll while waiting for matching, payment, or live progress
  useEffect(() => {
    if (!booking || !["pending_matching", "matched", "in_progress"].includes(booking.status)) return;
    const poll = setInterval(() => {
      if (booking.status === "matched") {
        void syncPaymentAndReload();
      } else {
        void loadData();
      }
    }, 5000);
    return () => clearInterval(poll);
  }, [booking?.status, loadData, syncPaymentAndReload]);

  const progressStatuses = new Set(progressList.map((p) => p.status));
  const latestProgress = progressList[progressList.length - 1];
  const latestIdx = latestProgress ? PROGRESS_ORDER.indexOf(latestProgress.status) : -1;

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      alert("Pilih rating bintang terlebih dahulu.");
      return;
    }
    try {
      setActionLoading(true);
      await rateBooking(id, rating, review);
      alert("Terima kasih atas ulasan Anda!");
      window.location.reload();
    } catch (err: any) {
      alert(err.message || "Gagal mengirim rating");
    } finally {
      setActionLoading(false);
    }
  };

  const handlePay = async () => {
    setIsProcessingPayment(true);
    try {
      const res = await chargePayment(id);
      await loadData();
      if (res && res.redirectUrl) {
        window.open(res.redirectUrl, "_blank");
      } else {
        alert("Gagal mendapatkan link pembayaran.");
      }
    } catch (err: any) {
      alert("Error memproses pembayaran: " + err.message);
    } finally {
      setIsProcessingPayment(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", color: "var(--color-primary)" }}>
        <FontAwesomeIcon icon={faSpinner} spin size="2x" />
      </div>
    );
  }

  if (!booking) {
    return (
      <>
        <div className={styles.pageHeader}>
          <button className={styles.backButton} onClick={() => router.push("/dashboard")} aria-label="Kembali">
            <FontAwesomeIcon icon={faArrowLeft} />
          </button>
          <h1 className={styles.pageTitle}>Booking Tidak Ditemukan</h1>
        </div>
      </>
    );
  }

  const getStatusBanner = () => {
    switch (booking.status) {
      case "pending_matching":
      case "rescheduling":
        return styles.statusBannerPending;
      case "in_progress":
      case "matched":
      case "paid":
      case "scheduled":
        return styles.statusBannerActive;
      case "completed":
      case "reported":
        return styles.statusBannerComplete;
      default:
        return styles.statusBannerError;
    }
  };

  const getStatusBannerIcon = () => {
    switch (booking.status) {
      case "pending_matching":
      case "rescheduling":
        return faSpinner;
      case "in_progress":
        return faLocationDot;
      case "completed":
      case "reported":
        return faCircleCheck;
      default:
        return faTriangleExclamation;
    }
  };

  return (
    <>
      {/* ── Header ── */}
      <div className={styles.pageHeader}>
        <button className={styles.backButton} onClick={() => router.push("/dashboard")} aria-label="Kembali" id="booking-detail-back">
          <FontAwesomeIcon icon={faArrowLeft} />
        </button>
        <h1 className={styles.pageTitle}>Detail Booking</h1>
      </div>

      <div className={styles.detailContainer}>
        {/* ── Status Banner ── */}
        <div className={`${styles.statusBanner} ${getStatusBanner()}`}>
          <div className={styles.statusBannerIcon}>
            <FontAwesomeIcon icon={getStatusBannerIcon()} />
          </div>
          <div className={styles.statusBannerText}>
            <span className={styles.statusBannerTitle}>{BOOKING_STATUS_LABELS[booking.status]}</span>
            <span className={styles.statusBannerSub}>
              {booking.bookingType === "immediate" ? "Layanan segera" : `Dijadwalkan ${booking.scheduledAt ? new Date(booking.scheduledAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}`}
            </span>
          </div>
        </div>

        {/* ── Searching Animation (pending_matching / rescheduling) ── */}
        {(booking.status === "pending_matching" || booking.status === "rescheduling") && (
          <div className={styles.searchingAnimation}>
            <div className={styles.searchingDots}>
              <div className={styles.searchingDot} />
              <div className={styles.searchingDot} />
              <div className={styles.searchingDot} />
            </div>
            <p className={styles.searchingText}>
              {booking.status === "rescheduling"
                ? "Mencari caregiver pengganti untuk Anda..."
                : "Mencari caregiver terbaik berdasarkan lokasi dan rating..."}
            </p>
          </div>
        )}

        {/* ── Caregiver Profile (matched+) ── */}
        {caregiver && booking.status !== "pending_matching" && (
          <div className={styles.caregiverCard}>
            <div className={styles.caregiverTop}>
              <div className={styles.caregiverAvatar}>
                <FontAwesomeIcon icon={faUserCircle} />
              </div>
              <div className={styles.caregiverInfo}>
                <span className={styles.caregiverName}>{caregiver.name}</span>
                <div className={styles.caregiverMeta}>
                  <span className={styles.caregiverRating}>
                    <FontAwesomeIcon icon={faStar} /> {caregiver.rating}
                  </span>
                  <span>{caregiver.totalReviews} ulasan</span>
                </div>
              </div>
            </div>
            {["matched", "paid", "scheduled", "in_progress"].includes(booking.status) && (
              <div className={styles.actionRow}>
                <button className={styles.primaryAction} id="booking-chat-btn" onClick={() => setShowChat(true)}>
                  <FontAwesomeIcon icon={faComments} /> Chat
                </button>
                {booking.status === "in_progress" && (
                  <button className={styles.secondaryAction} id="booking-reschedule-btn">
                    <FontAwesomeIcon icon={faRotateRight} /> Ganti
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Payment Button (matched) ── */}
        {booking.status === "matched" && (
          <button 
            className={styles.primaryAction} 
            style={{ padding: "16px" }} 
            id="booking-pay-btn"
            onClick={handlePay}
            disabled={isProcessingPayment}
          >
            <FontAwesomeIcon icon={faCreditCard} /> {isProcessingPayment ? "Memproses..." : `Bayar via Midtrans Rp${(booking.payment?.amount ?? 150000).toLocaleString("id-ID")}`}
          </button>
        )}

        {/* ── Progress Timeline (scheduled / in_progress / completed / reported) ── */}
        {["scheduled", "in_progress", "completed", "reported"].includes(booking.status) && (
          <div className={styles.infoCard}>
            <h3 className={styles.infoCardTitle}>
              <span className={styles.infoCardTitleIcon}><FontAwesomeIcon icon={faLocationDot} /></span>
              Progress Layanan
            </h3>
            <div className={styles.timeline}>
              {PROGRESS_ORDER.map((status, i) => {
                const isDone = i <= latestIdx;
                const isCurrent = i === latestIdx;
                const progressEntry = progressList.find((p) => p.status === status);
                return (
                  <div
                    key={status}
                    className={`${styles.timelineItem} ${isDone ? styles.timelineItemDone : ""}`}
                  >
                    <div className={`${styles.timelineDot} ${isDone ? styles.timelineDotDone : ""} ${isCurrent ? styles.timelineDotCurrent : ""}`} />
                    <div className={styles.timelineContent}>
                      <span className={`${styles.timelineLabel} ${!isDone && !isCurrent ? styles.timelineLabelMuted : ""}`}>
                        {PROGRESS_LABELS[status]}
                      </span>
                      {progressEntry && (
                        <>
                          <span className={styles.timelineTime}>
                            {new Date(progressEntry.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {progressEntry.note && <span className={styles.timelineNote}>{progressEntry.note}</span>}
                          {progressEntry.photoUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxPhoto(progressEntry.photoUrl)}
                              style={{
                                marginTop: "8px",
                                padding: 0,
                                border: "1px solid #e2e8f0",
                                borderRadius: "10px",
                                overflow: "hidden",
                                background: "#f8fafc",
                                cursor: "pointer",
                                display: "inline-flex",
                                flexDirection: "column",
                                alignItems: "flex-start",
                                maxWidth: "220px",
                              }}
                            >
                              <img
                                src={progressEntry.photoUrl}
                                alt={`Bukti ${PROGRESS_LABELS[status]}`}
                                style={{ width: "100%", height: "130px", objectFit: "cover", display: "block" }}
                              />
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  padding: "6px 10px",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  color: "var(--color-primary)",
                                }}
                              >
                                <FontAwesomeIcon icon={faCamera} /> Lihat Foto Bukti
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Facility Info ── */}
        <div className={styles.infoCard}>
          <h3 className={styles.infoCardTitle}>
            <span className={styles.infoCardTitleIcon}><FontAwesomeIcon icon={faHospital} /></span>
            Fasilitas Tujuan
          </h3>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>Nama</span>
            <span className={styles.infoValue}>{booking.facility?.name || booking.facilityName || "-"}</span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>Alamat</span>
            <span className={styles.infoValue}>{booking.facility?.address || booking.facilityAddress || "-"}</span>
          </div>
        </div>

        {/* ── Patient Info ── */}
        {patient && (
          <div className={styles.infoCard}>
            <h3 className={styles.infoCardTitle}>
              <span className={styles.infoCardTitleIcon}><FontAwesomeIcon icon={faUserInjured} /></span>
              Pasien
            </h3>
            <div className={styles.infoRow}>
              <span className={styles.infoLabel}>Nama</span>
              <span className={styles.infoValue}>{patient.name}</span>
            </div>
            <div className={styles.infoRow}>
              <span className={styles.infoLabel}>Alamat</span>
              <span className={styles.infoValue}>{patient.address}</span>
            </div>
          </div>
        )}

        {/* ── Report (completed) ── */}
        {(booking.status === "completed" || booking.status === "reported") && report && (
          <div className={styles.reportCard}>
            <h3 className={styles.infoCardTitle}>
              <span className={styles.infoCardTitleIcon}><FontAwesomeIcon icon={faFileLines} /></span>
              Laporan Caregiver
            </h3>
            <p className={styles.reportText}>{report.conditionSummary}</p>
            <p className={styles.reportText}>{report.notes}</p>
          </div>
        )}

        {/* ── Rating Form (completed / reported, not yet rated) ── */}
        {(booking.status === "completed" || booking.status === "reported") && !booking.rating && (
          <div className={styles.ratingForm}>
            <h3 className={styles.infoCardTitle}>Beri Rating</h3>
            <div className={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  className={`${styles.starButton} ${star <= rating ? styles.starActive : ""}`}
                  onClick={() => setRating(star)}
                  aria-label={`${star} bintang`}
                  id={`rating-star-${star}`}
                >
                  <FontAwesomeIcon icon={faStar} />
                </button>
              ))}
            </div>
            <textarea
              className={styles.ratingTextarea}
              placeholder="Tulis ulasan Anda (opsional)..."
              value={review}
              onChange={(e) => setReview(e.target.value)}
            />
            <button
              className={styles.submitRatingButton}
              disabled={rating === 0}
              onClick={handleSubmitRating}
              id="submit-rating-btn"
            >
              Kirim Rating
            </button>
          </div>
        )}

        {/* ── Payment Info ── */}
        <div className={styles.infoCard}>
          <h3 className={styles.infoCardTitle}>
            <span className={styles.infoCardTitleIcon}><FontAwesomeIcon icon={faCreditCard} /></span>
            Pembayaran
          </h3>
          {booking.payment ? (
            <>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Total</span>
                <span className={styles.infoValue}>Rp{booking.payment.amount?.toLocaleString("id-ID") || " -"}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Status</span>
                <span className={styles.infoValue} style={{ textTransform: "capitalize" }}>{booking.payment.status}</span>
              </div>
              
              {booking.payment.status === "pending" && (
                <div style={{ display: "flex", gap: "10px", marginTop: "1rem", flexDirection: "column" }}>
                  <button 
                    onClick={handlePay} 
                    disabled={isProcessingPayment}
                    style={{ padding: "12px", background: "var(--color-primary)", color: "white", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: 600 }}
                  >
                    {isProcessingPayment ? "Memproses..." : "Bayar via Midtrans"}
                  </button>
                  <button 
                    type="button"
                    onClick={() => { void syncPaymentAndReload(); }}
                    style={{ padding: "10px", background: "transparent", color: "var(--color-primary)", border: "1px solid var(--color-primary)", borderRadius: "8px", cursor: "pointer", fontWeight: 600, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                  >
                    <FontAwesomeIcon icon={faRotateRight} /> Cek Status Pembayaran
                  </button>
                </div>
              )}
            </>
          ) : (
            <div style={{ textAlign: "center", padding: "1rem 0" }}>
              <p style={{ color: "var(--text-secondary)", marginBottom: "1rem", fontSize: "0.9rem" }}>
                Tagihan pembayaran belum tersedia atau masih dalam proses pencarian caregiver.
              </p>
              {booking.status === "matched" && (
                <button 
                  onClick={handlePay} 
                  disabled={isProcessingPayment}
                  style={{ padding: "12px", background: "var(--color-primary)", color: "white", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: 600, width: "100%" }}
                >
                  {isProcessingPayment ? "Memproses..." : "Buat Tagihan & Bayar via Midtrans"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── Submitted Rating View ── */}
        {booking.rating && (
          <div className={styles.infoCard}>
            <h3 className={styles.infoCardTitle}>Ulasan Anda</h3>
            <div style={{ display: "flex", gap: "4px", color: "#fbbf24", marginBottom: "8px" }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <FontAwesomeIcon key={star} icon={faStar} style={{ opacity: booking.rating >= star ? 1 : 0.3 }} />
              ))}
            </div>
            <p style={{ fontStyle: "italic", fontSize: "14px", color: "var(--text-secondary)" }}>&quot;{booking.review}&quot;</p>
          </div>
        )}
      </div>
      
      {showChat && (
        <ChatModal bookingId={id} onClose={() => setShowChat(false)} />
      )}

      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 10000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ position: "relative", maxWidth: "480px", width: "100%" }}
          >
            <button
              type="button"
              aria-label="Tutup foto"
              onClick={() => setLightboxPhoto(null)}
              style={{
                position: "absolute",
                top: "-14px",
                right: "-10px",
                width: "34px",
                height: "34px",
                borderRadius: "50%",
                border: "none",
                background: "#ffffff",
                color: "#0f172a",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
              }}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
            <img
              src={lightboxPhoto}
              alt="Foto bukti tracking caregiver"
              style={{ width: "100%", maxHeight: "80vh", objectFit: "contain", borderRadius: "12px", background: "#000" }}
            />
          </div>
        </div>
      )}
    </>
  );
}
