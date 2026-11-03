package dev.sarunas.soundboard.playbilling

import org.junit.Assert.assertEquals
import org.junit.Test

class BillingOfflineGracePolicyTest {
  @Test
  fun `seven day boundary is inclusive and expires immediately after`() {
    val verifiedAt = 1_000L
    val boundary = verifiedAt + BillingOfflineGracePolicy.GRACE_MS

    val atBoundary = BillingOfflineGracePolicy.evaluate(true, verifiedAt, boundary)
    assertEquals("pro", atBoundary.tier)
    assertEquals("grace", atBoundary.status)
    assertEquals(1L, atBoundary.remainingMs)

    val afterBoundary = BillingOfflineGracePolicy.evaluate(true, verifiedAt, boundary + 1L)
    assertEquals("free", afterBoundary.tier)
    assertEquals("expired", afterBoundary.status)
  }

  @Test
  fun `future or missing verification time never grants cached Pro`() {
    val now = 50_000L
    assertEquals("free", BillingOfflineGracePolicy.evaluate(true, now + 1L, now).tier)
    assertEquals("unverified", BillingOfflineGracePolicy.evaluate(true, now + 1L, now).status)
    assertEquals("free", BillingOfflineGracePolicy.evaluate(true, null, now).tier)
    assertEquals("free", BillingOfflineGracePolicy.evaluate(false, now, now).tier)
    assertEquals("verified", BillingOfflineGracePolicy.evaluate(false, now + 1L, now).status)
  }

  @Test
  fun `repeated uncertain refreshes keep the original monotonic deadline`() {
    val firstDeadline = BillingOfflineGracePolicy.deadlineElapsedRealtime(
      remainingMs = 6_000L,
      nowElapsedRealtime = 4_000L,
      currentDeadlineElapsedRealtime = null,
      resetForSuccessfulCheck = false,
    )
    assertEquals(10_000L, firstDeadline ?: -1L)

    val afterRetry = BillingOfflineGracePolicy.deadlineElapsedRealtime(
      remainingMs = 5_000L,
      nowElapsedRealtime = 8_000L,
      currentDeadlineElapsedRealtime = firstDeadline,
      resetForSuccessfulCheck = false,
    )
    assertEquals(firstDeadline ?: -1L, afterRetry ?: -2L)

    val afterFreshOwnershipCheck = BillingOfflineGracePolicy.deadlineElapsedRealtime(
      remainingMs = BillingOfflineGracePolicy.GRACE_MS,
      nowElapsedRealtime = 8_000L,
      currentDeadlineElapsedRealtime = firstDeadline,
      resetForSuccessfulCheck = true,
    )
    assertEquals(8_000L + BillingOfflineGracePolicy.GRACE_MS, afterFreshOwnershipCheck ?: -1L)
    assertEquals(false, BillingOfflineGracePolicy.deadlineHasPassed(firstDeadline, 9_999L))
    assertEquals(true, BillingOfflineGracePolicy.deadlineHasPassed(firstDeadline, 10_000L))
    assertEquals(false, BillingOfflineGracePolicy.deadlineHasPassed(null, 10_000L))
  }
}
