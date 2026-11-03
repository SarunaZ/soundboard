package dev.sarunas.soundboard.playbilling

internal data class OfflineGraceDecision(
  val tier: String,
  val status: String,
  val remainingMs: Long,
)

/** Policy for the private on-device cache; this is not server-side receipt verification. */
internal object BillingOfflineGracePolicy {
  const val GRACE_MS = 7L * 24L * 60L * 60L * 1_000L

  fun evaluate(hasCachedPro: Boolean, verifiedAt: Long?, now: Long, graceMs: Long = GRACE_MS): OfflineGraceDecision {
    if (!hasCachedPro && verifiedAt != null && verifiedAt > 0L) {
      return OfflineGraceDecision("free", "verified", 0L)
    }
    if (!hasCachedPro || verifiedAt == null || verifiedAt <= 0L || now < verifiedAt || graceMs <= 0L) {
      return OfflineGraceDecision("free", "unverified", 0L)
    }

    val age = now - verifiedAt
    if (age > graceMs) return OfflineGraceDecision("free", "expired", 0L)

    // Exact boundary is still entitled. Post a one millisecond check so the
    // in-process timer expires immediately after that inclusive boundary.
    return OfflineGraceDecision("pro", "grace", (graceMs - age).coerceAtLeast(1L))
  }

  /**
   * A successful ownership check may start a fresh window. Uncertain retries
   * reuse the established monotonic deadline and therefore cannot extend it.
   */
  fun deadlineElapsedRealtime(
    remainingMs: Long,
    nowElapsedRealtime: Long,
    currentDeadlineElapsedRealtime: Long?,
    resetForSuccessfulCheck: Boolean,
  ): Long? {
    if (remainingMs <= 0L) return null
    if (resetForSuccessfulCheck || currentDeadlineElapsedRealtime == null) {
      return nowElapsedRealtime + remainingMs
    }
    return currentDeadlineElapsedRealtime
  }

  fun deadlineHasPassed(deadlineElapsedRealtime: Long?, nowElapsedRealtime: Long): Boolean =
    deadlineElapsedRealtime != null && nowElapsedRealtime >= deadlineElapsedRealtime
}
