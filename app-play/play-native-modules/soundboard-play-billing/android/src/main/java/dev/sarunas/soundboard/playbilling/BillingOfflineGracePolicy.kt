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
    return OfflineGraceDecision("pro", "grace", (graceMs - age + 1L).coerceAtLeast(1L))
  }

  /** Start a full, inclusive grace window from monotonic time after a fresh Play check. */
  fun freshGrantDeadlineElapsedRealtime(nowElapsedRealtime: Long): Long =
    nowElapsedRealtime + GRACE_MS + 1L

  /** Anchor an unverified/cold-cache duration once; later retries keep this deadline. */
  fun deadlineElapsedRealtime(
    remainingMs: Long,
    nowElapsedRealtime: Long,
    currentDeadlineElapsedRealtime: Long?,
  ): Long? {
    if (remainingMs <= 0L) return null
    if (currentDeadlineElapsedRealtime == null) {
      return nowElapsedRealtime + remainingMs
    }
    return currentDeadlineElapsedRealtime
  }

  fun deadlineHasPassed(deadlineElapsedRealtime: Long?, nowElapsedRealtime: Long): Boolean =
    deadlineElapsedRealtime != null && nowElapsedRealtime >= deadlineElapsedRealtime
}
