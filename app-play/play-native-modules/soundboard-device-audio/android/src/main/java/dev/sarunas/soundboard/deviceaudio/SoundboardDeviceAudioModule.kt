package dev.sarunas.soundboard.deviceaudio

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Float32Array
import java.io.File
import java.io.FileOutputStream

class SoundboardDeviceAudioModule : Module() {
  private val playbackPreparation = PlaybackPreparation()
  @Volatile private var listedTransferTree: Pair<String, String>? = null

  override fun definition() = ModuleDefinition {
    Name("SoundboardDeviceAudio")
    Constants("isSupported" to (Build.VERSION.SDK_INT >= 29))

    Function("startPlaybackPreparation") { channels: List<Float32Array>, gain: Double, sampleRate: Double ->
      playbackPreparation.start(channels, gain, sampleRate)
    }

    Function("pollPlaybackPreparation") { jobId: String ->
      playbackPreparation.poll(jobId)
    }

    Function("cancelPlaybackPreparation") { jobId: String ->
      playbackPreparation.cancel(jobId)
      Unit
    }

    OnDestroy { playbackPreparation.close() }

    AsyncFunction("getStatus") {
      val context = appContext.reactContext ?: error("React context is unavailable")
      CaptureStatus.sweepStale(context)
      CaptureStatus.read(context)
    }

    AsyncFunction("listTransferFiles") { treeUri: String ->
      val context = appContext.reactContext ?: error("React context is unavailable")
      val selectedTree = Uri.parse(treeUri)
      require(DocumentsContract.isTreeUri(selectedTree)) { "The selected transfer folder is not a document tree" }
      val treeDocumentId = DocumentsContract.getTreeDocumentId(selectedTree)
      val treeAuthority = selectedTree.authority ?: error("The selected transfer folder has no provider")
      val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(selectedTree, treeDocumentId)
      val projection = arrayOf(
        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE,
      )
      val files = mutableListOf<Map<String, String>>()
      val cursor = context.contentResolver.query(childrenUri, projection, null, null, null)
        ?: error("Could not read the selected transfer folder")
      cursor.use {
        val idColumn = it.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
        val nameColumn = it.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
        val mimeColumn = it.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE)
        while (it.moveToNext()) {
          if (it.getString(mimeColumn) == DocumentsContract.Document.MIME_TYPE_DIR) continue
          val documentId = it.getString(idColumn) ?: continue
          val name = it.getString(nameColumn) ?: continue
          val fileUri = DocumentsContract.buildDocumentUriUsingTree(selectedTree, documentId)
          files.add(mapOf("uri" to fileUri.toString(), "name" to name))
        }
      }
      listedTransferTree = treeAuthority to treeDocumentId
      files
    }

    AsyncFunction("stageTransferAudio") { uri: String, expectedSize: Int ->
      require(expectedSize in 1..(32 * 1024 * 1024)) { "The transfer audio size is outside the allowed range" }
      val context = appContext.reactContext ?: error("React context is unavailable")
      val sourceUri = Uri.parse(uri)
      require(sourceUri.scheme == "content" && DocumentsContract.isDocumentUri(context, sourceUri) && DocumentsContract.isTreeUri(sourceUri)) {
        "The transfer audio must be a document in the selected folder"
      }
      val treeAuthority = sourceUri.authority ?: error("The transfer audio has no provider")
      val sourceTree = treeAuthority to DocumentsContract.getTreeDocumentId(sourceUri)
      require(sourceTree == listedTransferTree) { "The transfer audio is outside the selected folder" }
      val documentId = DocumentsContract.getDocumentId(sourceUri)
      require(documentId.isNotBlank()) { "The transfer audio document is invalid" }

      val staged = File.createTempFile("stimmyz-transfer-", ".audio", context.cacheDir)
      try {
        val input = context.contentResolver.openInputStream(sourceUri)
          ?: error("Could not open the selected transfer audio")
        input.use { source ->
          FileOutputStream(staged).use { output ->
            val buffer = ByteArray(64 * 1024)
            var total = 0
            while (total < expectedSize) {
              val count = source.read(buffer, 0, minOf(buffer.size, expectedSize - total))
              if (count < 0) error("The transfer audio is shorter than its declared size")
              if (count == 0) continue
              output.write(buffer, 0, count)
              total += count
            }
            if (source.read() != -1) error("The transfer audio is larger than its declared size")
          }
        }
        Uri.fromFile(staged).toString()
      } catch (error: Throwable) {
        staged.delete()
        throw error
      }
    }

    AsyncFunction("start") { sessionId: String ->
      require(sessionId.matches(Regex("[A-Za-z0-9_-]{1,80}"))) { "Invalid device audio session id" }
      val context = appContext.reactContext ?: error("React context is unavailable")
      CaptureStatus.sweepStale(context)
      if (Build.VERSION.SDK_INT < 29) {
        CaptureStatus.begin(context, sessionId)
        CaptureStatus.transition(context, sessionId, setOf("requesting-permission"), mapOf("state" to "failed", "error" to "Device audio capture requires Android 10 or newer"))
        return@AsyncFunction CaptureStatus.forSession(context, sessionId)
      }
      val (status, created) = CaptureStatus.begin(context, sessionId)
      if (!created) return@AsyncFunction status
      val activity = appContext.activityProvider?.currentActivity
      if (activity == null) {
        CaptureStatus.transition(context, sessionId, setOf("requesting-permission"), mapOf("state" to "failed", "error" to "Stimmyz must be open to request capture consent"))
      } else {
        try {
          activity.startActivity(Intent(activity, DeviceAudioConsentActivity::class.java).putExtra("sessionId", sessionId))
        } catch (error: Throwable) {
          CaptureStatus.transition(context, sessionId, setOf("requesting-permission"), mapOf("state" to "failed", "error" to (error.message ?: "Could not open capture permission flow")))
        }
      }
      CaptureStatus.forSession(context, sessionId)
    }

    AsyncFunction("stop") { sessionId: String ->
      val context = appContext.reactContext ?: error("React context is unavailable")
      var status = CaptureStatus.read(context)
      if (status["sessionId"] != sessionId) return@AsyncFunction status
      when (status["state"]) {
        "recording", "preparing", "stopping" -> try {
          context.startService(Intent(context, DeviceAudioCaptureService::class.java).setAction(DeviceAudioCaptureService.ACTION_STOP).putExtra(DeviceAudioCaptureService.EXTRA_SESSION, sessionId))
        } catch (error: Throwable) {
          CaptureStatus.transition(context, sessionId, setOf("recording", "preparing", "stopping"), mapOf("state" to "failed", "error" to (error.message ?: "Could not stop capture")))
        }
        "requesting-permission" -> CaptureStatus.transition(context, sessionId, setOf("requesting-permission"), mapOf("state" to "cancelled", "result" to null, "stopReason" to "stopped-before-consent"))
      }
      CaptureStatus.forSession(context, sessionId)
    }

    AsyncFunction("cancel") { sessionId: String ->
      val context = appContext.reactContext ?: error("React context is unavailable")
      val status = CaptureStatus.read(context)
      if (status["sessionId"] != sessionId) return@AsyncFunction Unit
      when (status["state"]) {
        "recording", "preparing", "stopping" -> {
          if (CaptureStatus.requestCancel(context, sessionId)) {
            runCatching { context.startService(Intent(context, DeviceAudioCaptureService::class.java).setAction(DeviceAudioCaptureService.ACTION_CANCEL).putExtra(DeviceAudioCaptureService.EXTRA_SESSION, sessionId)) }
          } else CaptureStatus.cancelReady(context, sessionId)
        }
        "requesting-permission" -> CaptureStatus.transition(context, sessionId, setOf("requesting-permission"), mapOf("state" to "cancelled", "result" to null, "error" to null, "stopReason" to "cancelled"))
        "ready" -> CaptureStatus.cancelReady(context, sessionId)
      }
      Unit
    }

    AsyncFunction("release") { sessionId: String ->
      val context = appContext.reactContext ?: error("React context is unavailable")
      val status = CaptureStatus.read(context)
      if (status["sessionId"] != sessionId) return@AsyncFunction Unit
      check(status["state"] !in setOf("requesting-permission", "preparing", "recording", "stopping")) { "Stop or cancel the active capture before releasing it" }
      CaptureStatus.deleteResult(context, status)
      CaptureStatus.transition(context, sessionId, setOf("ready", "failed", "cancelled"), CaptureStatus.idle())
      Unit
    }
  }
}
