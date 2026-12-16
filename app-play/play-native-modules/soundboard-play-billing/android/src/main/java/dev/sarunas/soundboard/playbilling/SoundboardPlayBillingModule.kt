package dev.sarunas.soundboard.playbilling

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.android.billingclient.api.Purchase
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val PRODUCT_ID = "stimmyz_pro_lifetime"
private const val PREFS_NAME = "stimmyz_play_billing"
private const val CACHE_PRO = "verifiedPro"
private const val CACHE_VERIFIED_AT = "verifiedAt"

/**
 * Play Billing client bridge. Ownership is taken only from BillingClient's PURCHASED state.
 * This is on-device verification: it cannot validate tokens against Play Developer API or
 * detect a refund while the Play service is unavailable.
 */
class SoundboardPlayBillingModule : Module(), PurchasesUpdatedListener {
  private var client: BillingClient? = null
  private var productDetails: ProductDetails? = null
  private var offerToken: String? = null
  private var price: String? = null
  private var connected = false
  private var busy = false
  private var status = "idle"
  private var message: String? = null
  private var entitlementTier = "free"
  private var entitlementStatus = "unverified"
  private var verifiedAt: Long? = null
  private var cachedVerifiedPro = false
  private var purchasePromise: Promise? = null
  private val acknowledgementInFlight = mutableSetOf<String>()
  private val acknowledgementAttempts = mutableMapOf<String, Int>()
  private val acknowledgementStartedAt = mutableMapOf<String, Long>()
  private val acknowledgementHandler = Handler(Looper.getMainLooper())
  private var entitlementExpiryRunnable: Runnable? = null
  private var entitlementExpiryElapsedRealtime: Long? = null

  override fun definition() = ModuleDefinition {
    Name("SoundboardPlayBilling")
    Events("onBillingSnapshot")

    AsyncFunction("getBillingSnapshot") {
      loadCacheIfNeeded()
      snapshot()
    }

    AsyncFunction("initializeBilling") { promise: Promise ->
      loadCacheIfNeeded()
      connectAndRefresh(promise)
    }

    AsyncFunction("retryBilling") { promise: Promise ->
      loadCacheIfNeeded()
      connectAndRefresh(promise)
    }

    AsyncFunction("restorePro") { promise: Promise ->
      loadCacheIfNeeded()
      connectAndRefresh(promise)
    }

    AsyncFunction("purchasePro") { promise: Promise ->
      loadCacheIfNeeded()
      if (busy) {
        promise.resolve(mapOf("status" to "error", "message" to "A Play Billing action is already running."))
        return@AsyncFunction
      }
      purchasePromise = promise
      busy = true
      status = "connecting"
      message = null
      emit()
      ensureConnected { connectedNow ->
        if (!connectedNow) {
          finishPurchase("unavailable", "Google Play Billing is unavailable. Check your connection and try again.")
          return@ensureConnected
        }
        queryProduct { details, errorText ->
          if (details == null) {
            finishPurchase("unavailable", errorText ?: "Stimmyz Pro is not available in Google Play right now.")
            return@queryProduct
          }
          val activity: Activity? = appContext.activityProvider?.currentActivity
          if (activity == null) {
            finishPurchase("error", "Stimmyz must be open to start a Google Play purchase.")
            return@queryProduct
          }
          val paramsBuilder = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details)
          offerToken?.let { paramsBuilder.setOfferToken(it) }
          val flow = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(paramsBuilder.build()))
            .build()
          activity.runOnUiThread {
            val result = client?.launchBillingFlow(activity, flow)
            if (result?.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
              queryOwnedPurchases { ok, queryError ->
                if (ok && entitlementTier == "pro") finishPurchase("success", "Stimmyz Pro is active.")
                else finishPurchase("error", queryError ?: "Google Play reports an existing purchase, but its ownership could not be confirmed. Restore purchases or retry.")
              }
            } else if (result == null || result.responseCode != BillingClient.BillingResponseCode.OK) {
              val text = "Google Play could not start checkout. Check your connection and Play account, then retry."
              finishPurchase("error", text)
            } else {
              status = "ready"
              message = null
              emit()
            }
          }
        }
      }
    }

    OnDestroy {
      acknowledgementHandler.removeCallbacksAndMessages(null)
      entitlementExpiryRunnable?.let(acknowledgementHandler::removeCallbacks)
      entitlementExpiryRunnable = null
      entitlementExpiryElapsedRealtime = null
      client?.endConnection()
      client = null
      connected = false
    }
  }

  private fun billingClient(context: Context): BillingClient {
    client?.let { return it }
    val created = BillingClient.newBuilder(context.applicationContext)
      .setListener(this)
      .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
      .enableAutoServiceReconnection()
      .build()
    client = created
    return created
  }

  private fun ensureConnected(callback: (Boolean) -> Unit) {
    val context = appContext.reactContext
    if (context == null) {
      status = "error"
      message = "Android context is unavailable."
      emit()
      callback(false)
      return
    }
    val billing = billingClient(context)
    if (billing.isReady) {
      connected = true
      callback(true)
      return
    }
    status = "connecting"
    emit()
    billing.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(result: BillingResult) {
        connected = result.responseCode == BillingClient.BillingResponseCode.OK
        if (!connected) {
          status = "unavailable"
          message = "Could not connect to Google Play Billing. Check your connection and try again."
          emit()
        }
        callback(connected)
      }

      override fun onBillingServiceDisconnected() {
        connected = false
        // Billing v8+ auto reconnection will retry on the next API call; retain cached data.
        status = "error"
        message = "Google Play disconnected. Your saved sounds are still available."
        emit()
      }
    })
  }

  private fun connectAndRefresh(promise: Promise) {
    expireEntitlementIfDeadlinePassed()
    if (busy) {
      promise.resolve(snapshot())
      return
    }
    busy = true
    status = "connecting"
    message = null
    if (entitlementTier == "pro") applyOfflineGraceAfterUncertainCheck()
    else if (entitlementStatus != "expired" && entitlementStatus != "verified") entitlementStatus = "refreshing"
    emit()
    ensureConnected { connectedNow ->
      if (!connectedNow) {
        busy = false
        applyOfflineGraceAfterUncertainCheck()
        publishError(message ?: "Google Play Billing is unavailable.")
        promise.resolve(snapshot())
        return@ensureConnected
      }
      queryProduct { _, productError ->
        queryOwnedPurchases { ok, queryError ->
          busy = false
          if (ok) {
            status = "ready"
            message = null
          } else {
            status = "error"
            message = queryError ?: productError ?: "Could not check Google Play purchases. Check your connection, then retry or restore purchases."
            applyOfflineGraceAfterUncertainCheck()
          }
          emit()
          promise.resolve(snapshot())
        }
      }
    }
  }

  private fun queryProduct(callback: (ProductDetails?, String?) -> Unit) {
    val billing = client
    if (billing == null || !billing.isReady) {
      callback(null, "Google Play Billing is not connected.")
      return
    }
    val product = QueryProductDetailsParams.Product.newBuilder()
      .setProductId(PRODUCT_ID)
      .setProductType(BillingClient.ProductType.INAPP)
      .build()
    val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build()
    billing.queryProductDetailsAsync(params) { result, response ->
      val details = if (result.responseCode == BillingClient.BillingResponseCode.OK) {
        response.productDetailsList.firstOrNull { it.productId == PRODUCT_ID }
      } else null
      productDetails = details
      val offer = details?.oneTimePurchaseOfferDetailsList?.firstOrNull { it.rentalDetails == null }
        ?: details?.oneTimePurchaseOfferDetails?.takeIf { it.rentalDetails == null }
      if (details != null && (offer == null || offer.formattedPrice.isBlank() || offer.offerToken.isNullOrBlank())) {
        productDetails = null
        offerToken = null
        price = null
        callback(null, "Stimmyz Pro does not have a usable one-time purchase option in Google Play yet.")
        return@queryProductDetailsAsync
      }
      offerToken = offer?.offerToken
      price = offer?.formattedPrice
      if (details == null) {
        callback(null, "Stimmyz Pro is unavailable from Google Play right now. Check your connection and try again later.")
      } else {
        emit()
        callback(details, null)
      }
    }
  }

  private fun queryOwnedPurchases(callback: (Boolean, String?) -> Unit) {
    val billing = client
    if (billing == null || !billing.isReady) {
      callback(false, "Google Play Billing is not connected.")
      return
    }
    val params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
    billing.queryPurchasesAsync(params) { result, purchases ->
      if (result.responseCode != BillingClient.BillingResponseCode.OK) {
        callback(false, "Could not check Google Play purchases. Check your connection, then retry or restore purchases.")
        return@queryPurchasesAsync
      }
      val matching = purchases.filter { it.products.contains(PRODUCT_ID) }
      val purchasedWithoutToken = matching.any { it.purchaseState == Purchase.PurchaseState.PURCHASED && it.purchaseToken.isBlank() }
      if (purchasedWithoutToken) {
        callback(false, "Google Play returned an incomplete purchase record. Retry or restore purchases to verify ownership.")
        return@queryPurchasesAsync
      }
      val owned = matching.firstOrNull { it.purchaseState == Purchase.PurchaseState.PURCHASED && it.purchaseToken.isNotBlank() }
      if (owned != null) {
        grantPurchased(owned)
      } else {
        // A successful, empty/only-pending reconciliation is authoritative Free.
        persistEntitlement(isPro = false, verified = true)
      }
      matching.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED && it.purchaseToken.isNotBlank() && !it.isAcknowledged }
        .forEach { acknowledge(it) }
      callback(true, null)
    }
  }

  override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
    when (result.responseCode) {
      BillingClient.BillingResponseCode.OK -> {
        val matching = purchases.orEmpty().filter { it.products.contains(PRODUCT_ID) }
        val purchased = matching.firstOrNull { it.purchaseState == Purchase.PurchaseState.PURCHASED }
        if (purchased != null) {
          if (purchased.purchaseToken.isBlank()) {
            finishPurchase("error", "Google Play returned an incomplete purchase record. Retry or restore purchases to verify ownership.")
          } else {
            grantPurchased(purchased)
            if (!purchased.isAcknowledged) acknowledge(purchased)
            finishPurchase("success", "Stimmyz Pro is active.")
          }
        } else if (matching.any { it.purchaseState == Purchase.PurchaseState.PENDING }) {
          val pendingMessage = "Payment is pending. Pro will unlock after Google Play confirms payment."
          status = "pending"
          message = pendingMessage
          emit()
          finishPurchase("pending", pendingMessage)
        } else {
          finishPurchase("error", "Google Play did not confirm the purchase. Try restoring purchases.")
        }
      }
      BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> queryOwnedPurchases { ok, queryError ->
        if (ok && entitlementTier == "pro") finishPurchase("success", "Stimmyz Pro is active.")
        else finishPurchase("error", queryError ?: "Google Play reports an existing purchase, but its ownership could not be confirmed. Restore purchases or retry.")
      }
      BillingClient.BillingResponseCode.USER_CANCELED -> finishPurchase("cancelled", "Purchase canceled. You were not charged.")
      else -> finishPurchase("error", "Google Play could not confirm the purchase. Check your connection and Play account, then retry or restore purchases.")
    }
  }

  private fun grantPurchased(purchase: Purchase) {
    if (PRODUCT_ID !in purchase.products || purchase.purchaseState != Purchase.PurchaseState.PURCHASED || purchase.purchaseToken.isBlank()) return
    persistEntitlement(isPro = true, verified = true)
  }

  private fun acknowledge(purchase: Purchase) {
    val billing = client ?: return
    val token = purchase.purchaseToken
    if (purchase.isAcknowledged || token in acknowledgementInFlight) return
    if (!billing.isReady) {
      scheduleAcknowledgementRetry(purchase, token)
      return
    }
    acknowledgementInFlight.add(token)
    val params = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.purchaseToken).build()
    billing.acknowledgePurchase(params) { result ->
      acknowledgementInFlight.remove(token)
      if (result.responseCode != BillingClient.BillingResponseCode.OK) {
        // Entitlement stays granted; retry in this process and on the next successful reconciliation.
        message = "Pro is active. Google Play acknowledgement will retry."
        emit()
        scheduleAcknowledgementRetry(purchase, token)
      } else {
        acknowledgementAttempts.remove(token)
        acknowledgementStartedAt.remove(token)
      }
    }
  }

  private fun scheduleAcknowledgementRetry(purchase: Purchase, token: String) {
    val now = System.currentTimeMillis()
    val startedAt = acknowledgementStartedAt.getOrPut(token) { now }
    if (now - startedAt >= ACK_RETRY_WINDOW_MS) return
    val attempt = (acknowledgementAttempts[token] ?: 0) + 1
    acknowledgementAttempts[token] = attempt
    val delayIndex = (attempt - 1).coerceAtMost(ACK_RETRY_DELAYS_SECONDS.lastIndex)
    acknowledgementHandler.postDelayed({
      val latest = client
      if (latest != null && latest.isReady) acknowledge(purchase)
      else if (latest != null) ensureConnected { ready -> if (ready) acknowledge(purchase) }
    }, ACK_RETRY_DELAYS_SECONDS[delayIndex] * 1000L)
  }

  private fun persistEntitlement(isPro: Boolean, verified: Boolean) {
    val now = System.currentTimeMillis()
    entitlementTier = if (isPro) "pro" else "free"
    entitlementStatus = if (verified) "verified" else "unverified"
    verifiedAt = if (verified) now else null
    appContext.reactContext?.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)?.edit()
      ?.putBoolean(CACHE_PRO, isPro)
      ?.putLong(CACHE_VERIFIED_AT, now)
      ?.apply()
    status = "ready"
    cachedVerifiedPro = isPro
    if (isPro && verified) scheduleFreshEntitlementExpiry()
    else {
      entitlementExpiryRunnable?.let(acknowledgementHandler::removeCallbacks)
      entitlementExpiryRunnable = null
      entitlementExpiryElapsedRealtime = null
    }
    emit()
  }

  private var cacheLoaded = false
  private fun loadCacheIfNeeded() {
    if (cacheLoaded) return
    cacheLoaded = true
    val prefs = appContext.reactContext?.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE) ?: return
    cachedVerifiedPro = prefs.getBoolean(CACHE_PRO, false)
    val savedAt = prefs.getLong(CACHE_VERIFIED_AT, 0L)
    val decision = BillingOfflineGracePolicy.evaluate(cachedVerifiedPro, savedAt.takeIf { it > 0L }, System.currentTimeMillis())
    entitlementTier = decision.tier
    entitlementStatus = decision.status
    verifiedAt = savedAt.takeIf { it > 0L }
    if (decision.tier == "pro") scheduleEntitlementExpiry(decision.remainingMs)
  }

  /** Keep the existing deadline on uncertain responses; they must never restart grace. */
  private fun applyOfflineGraceAfterUncertainCheck() {
    expireEntitlementIfDeadlinePassed()
    if (entitlementTier != "pro") {
      if (entitlementStatus != "expired" && entitlementStatus != "verified") entitlementStatus = "unverified"
      return
    }
    val decision = BillingOfflineGracePolicy.evaluate(true, verifiedAt, System.currentTimeMillis())
    entitlementTier = decision.tier
    entitlementStatus = decision.status
    if (decision.tier == "pro") {
      if (entitlementExpiryElapsedRealtime == null) scheduleEntitlementExpiry(decision.remainingMs)
    } else {
      entitlementExpiryRunnable?.let(acknowledgementHandler::removeCallbacks)
      entitlementExpiryRunnable = null
      entitlementExpiryElapsedRealtime = null
    }
  }

  private fun scheduleFreshEntitlementExpiry() {
    entitlementExpiryRunnable?.let(acknowledgementHandler::removeCallbacks)
    entitlementExpiryRunnable = null
    entitlementExpiryElapsedRealtime = BillingOfflineGracePolicy.freshGrantDeadlineElapsedRealtime(
      SystemClock.elapsedRealtime(),
    )
    postEntitlementExpiry(entitlementExpiryElapsedRealtime ?: return)
  }

  private fun scheduleEntitlementExpiry(remainingMs: Long) {
    entitlementExpiryRunnable?.let(acknowledgementHandler::removeCallbacks)
    entitlementExpiryRunnable = null
    if (remainingMs <= 0L) return
    entitlementExpiryElapsedRealtime = BillingOfflineGracePolicy.deadlineElapsedRealtime(
      remainingMs,
      SystemClock.elapsedRealtime(),
      entitlementExpiryElapsedRealtime,
    )
    val deadline = entitlementExpiryElapsedRealtime ?: return
    postEntitlementExpiry(deadline)
  }

  private fun postEntitlementExpiry(deadline: Long) {
    val expiry = Runnable {
      val remaining = deadline - SystemClock.elapsedRealtime()
      if (entitlementTier == "pro" && remaining <= 0L) {
        expireEntitlementIfDeadlinePassed()
        emit()
      } else if (entitlementTier == "pro") {
        scheduleEntitlementExpiry(remaining)
      }
    }
    entitlementExpiryRunnable = expiry
    acknowledgementHandler.postDelayed(expiry, maxOf(1L, deadline - SystemClock.elapsedRealtime()))
  }

  /** Enforce the elapsed-time deadline when the app resumes after device sleep. */
  private fun expireEntitlementIfDeadlinePassed() {
    if (entitlementTier != "pro" || !BillingOfflineGracePolicy.deadlineHasPassed(
        entitlementExpiryElapsedRealtime,
        SystemClock.elapsedRealtime(),
      )) return
    entitlementTier = "free"
    entitlementStatus = "expired"
    entitlementExpiryElapsedRealtime = null
    entitlementExpiryRunnable?.let(acknowledgementHandler::removeCallbacks)
    entitlementExpiryRunnable = null
    // Keep the last verified cache intact; the next online query may restore Pro.
    message = "Offline Pro access expired. Reconnect to Google Play to refresh ownership."
  }

  private fun finishPurchase(result: String, text: String) {
    busy = false
    status = when (result) {
      "success" -> "ready"
      "pending" -> "pending"
      "cancelled" -> "cancelled"
      "unavailable", "error" -> "error"
      else -> "error"
    }
    message = text
    emit()
    val promise = purchasePromise
    purchasePromise = null
    promise?.resolve(mapOf("status" to result, "message" to text))
  }

  private fun publishError(text: String) {
    status = "error"
    message = text
    emit()
  }

  private fun snapshot(): Map<String, Any?> {
    expireEntitlementIfDeadlinePassed()
    return mapOf(
      "availability" to when {
        connected -> "available"
        status == "connecting" -> "loading"
        else -> "unavailable"
      },
      "localizedPrice" to price,
      "busy" to busy,
      "status" to status,
      "message" to message,
      "entitlement" to mapOf("tier" to entitlementTier, "status" to entitlementStatus, "verifiedAt" to verifiedAt)
    )
  }

  private fun emit() {
    sendEvent("onBillingSnapshot", snapshot())
  }

  companion object {
    private val ACK_RETRY_DELAYS_SECONDS = listOf(5L, 15L, 60L, 300L, 1800L)
    private const val ACK_RETRY_WINDOW_MS = 48 * 60 * 60 * 1000L
  }
}
