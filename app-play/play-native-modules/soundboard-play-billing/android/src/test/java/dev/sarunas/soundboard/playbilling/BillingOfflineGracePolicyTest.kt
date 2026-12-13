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

    val atGrant = BillingOfflineGracePolicy.evaluate(true, verifiedAt, verifiedAt)
    assertEquals(BillingOfflineGracePolicy.GRACE_MS + 1L, atGrant.remainingMs)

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
  fun `fresh grant deadline uses a seven day monotonic duration`() {
    val verifiedAtWallClock = 1_700_000_000_000L
    val grantAtElapsedRealtime = 8_000L
    val grant = BillingOfflineGracePolicy.evaluate(true, verifiedAtWallClock, verifiedAtWallClock)
    val deadline = BillingOfflineGracePolicy.freshGrantDeadlineElapsedRealtime(grantAtElapsedRealtime)

    assertEquals(grantAtElapsedRealtime + grant.remainingMs, deadline)
    assertEquals(
      false,
      BillingOfflineGracePolicy.deadlineHasPassed(deadline, grantAtElapsedRealtime + BillingOfflineGracePolicy.GRACE_MS),
    )
    assertEquals(
      true,
      BillingOfflineGracePolicy.deadlineHasPassed(deadline, grantAtElapsedRealtime + BillingOfflineGracePolicy.GRACE_MS + 1L),
    )
  }

  @Test
  fun `repeated uncertain refreshes keep the original monotonic deadline`() {
    val firstDeadline = BillingOfflineGracePolicy.deadlineElapsedRealtime(
      remainingMs = 6_000L,
      nowElapsedRealtime = 4_000L,
      currentDeadlineElapsedRealtime = null,
    )
    assertEquals(10_000L, firstDeadline ?: -1L)

    val afterRetry = BillingOfflineGracePolicy.deadlineElapsedRealtime(
      remainingMs = 5_000L,
      nowElapsedRealtime = 8_000L,
      currentDeadlineElapsedRealtime = firstDeadline,
    )
    assertEquals(firstDeadline ?: -1L, afterRetry ?: -2L)

    val afterFreshOwnershipCheck = BillingOfflineGracePolicy.freshGrantDeadlineElapsedRealtime(8_000L)
    assertEquals(8_000L + BillingOfflineGracePolicy.GRACE_MS + 1L, afterFreshOwnershipCheck)
    assertEquals(false, BillingOfflineGracePolicy.deadlineHasPassed(afterFreshOwnershipCheck, afterFreshOwnershipCheck - 1L))
    assertEquals(true, BillingOfflineGracePolicy.deadlineHasPassed(afterFreshOwnershipCheck, afterFreshOwnershipCheck))
    assertEquals(false, BillingOfflineGracePolicy.deadlineHasPassed(firstDeadline, 9_999L))
    assertEquals(true, BillingOfflineGracePolicy.deadlineHasPassed(firstDeadline, 10_000L))
    assertEquals(false, BillingOfflineGracePolicy.deadlineHasPassed(null, 10_000L))
  }
}
