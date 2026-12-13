package dev.lakshya.aisysdesign.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

data class KokoroModelPaths(
  val modelDir: File,
  val modelFile: File,
  val voicesFile: File,
  val tokensFile: File,
  val espeakDataDir: File,
)

enum class KokoroInstallPhase {
  DOWNLOADING,
  EXTRACTING,
}

data class KokoroInstallProgress(
  val phase: KokoroInstallPhase,
  val progressFraction: Float?,
  val downloadedMb: Float,
  val totalMb: Float,
)

class KokoroModelManager(context: Context) {
  private val filesRoot = context.applicationContext.filesDir
  private val rootDir = File(filesRoot, "kitten_nano_v02")
  private val readyMarker = File(rootDir, ".kitten_v02_ready")
  private val installMutex = Mutex()

  companion object {
    const val MODEL_ARCHIVE_URL =
      "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kitten-nano-en-v0_2-fp16.tar.bz2"
    private const val APPROX_TOTAL_MB = 25.4f
  }

  fun resolveInstalledModel(): KokoroModelPaths? {
    if (!readyMarker.exists() || !rootDir.exists()) return null
    return findValidModelPaths(rootDir)
  }

  fun isInstalled(): Boolean = resolveInstalledModel() != null

  suspend fun ensureInstalled(
    onProgress: (KokoroInstallProgress) -> Unit,
  ): KokoroModelPaths = installMutex.withLock {
    resolveInstalledModel()?.let { return@withLock it }

    withContext(Dispatchers.IO) {
      if (!rootDir.exists()) {
        rootDir.mkdirs()
      }
      val tempArchive = File(rootDir, "kitten-nano-en-v0_2-fp16.tar.bz2.part")

      // Free disk space from older larger Kokoro-82M int8 download if present
      runCatching {
        val legacyDir = File(filesRoot, "kokoro_models")
        if (legacyDir.exists()) legacyDir.deleteRecursively()
      }

      try {
        downloadArchive(tempArchive, onProgress)
        currentCoroutineContext().ensureActive()

        onProgress(
          KokoroInstallProgress(
            phase = KokoroInstallPhase.EXTRACTING,
            progressFraction = null,
            downloadedMb = APPROX_TOTAL_MB,
            totalMb = APPROX_TOTAL_MB,
          )
        )
        extractTarBz2(tempArchive, rootDir)
      } finally {
        if (tempArchive.exists()) {
          tempArchive.delete()
        }
      }

      val resolved = findValidModelPaths(rootDir)
        ?: throw IOException("Extracted Kokoro-82M archive is missing required ONNX/voice files")

      readyMarker.writeText("ok")
      resolved
    }
  }

  private suspend fun downloadArchive(
    destFile: File,
    onProgress: (KokoroInstallProgress) -> Unit,
  ) {
    var url = URL(MODEL_ARCHIVE_URL)
    var redirects = 0
    var connection: HttpURLConnection

    while (true) {
      currentCoroutineContext().ensureActive()
      connection = (url.openConnection() as HttpURLConnection).apply {
        connectTimeout = 25_000
        readTimeout = 45_000
        instanceFollowRedirects = true
        setRequestProperty("User-Agent", "SysDesign-Android-KokoroTTS/1.5")
      }
      val code = connection.responseCode
      if (code in 301..308) {
        val location = connection.getHeaderField("Location")
          ?: throw IOException("Redirect missing Location header")
        connection.disconnect()
        url = URL(url, location)
        redirects++
        if (redirects > 6) throw IOException("Too many redirects downloading Kokoro model")
        continue
      }
      if (code !in 200..299) {
        connection.disconnect()
        throw IOException("HTTP $code downloading Kokoro-82M voice model")
      }
      break
    }

    try {
      val contentLength = connection.contentLengthLong
      val totalMb =
        if (contentLength > 0L) contentLength.toFloat() / (1024f * 1024f) else APPROX_TOTAL_MB

      onProgress(
        KokoroInstallProgress(
          phase = KokoroInstallPhase.DOWNLOADING,
          progressFraction = 0f,
          downloadedMb = 0f,
          totalMb = totalMb,
        )
      )

      connection.inputStream.use { rawIn ->
        BufferedInputStream(rawIn, 64 * 1024).use { input ->
          BufferedOutputStream(FileOutputStream(destFile), 64 * 1024).use { output ->
            val buffer = ByteArray(32 * 1024)
            var downloaded = 0L
            var lastEmitMs = 0L

            while (true) {
              currentCoroutineContext().ensureActive()
              val read = input.read(buffer)
              if (read == -1) break
              output.write(buffer, 0, read)
              downloaded += read

              val now = System.currentTimeMillis()
              if (now - lastEmitMs >= 100L) {
                lastEmitMs = now
                val dlMb = downloaded.toFloat() / (1024f * 1024f)
                val fraction =
                  if (contentLength > 0L) (downloaded.toFloat() / contentLength.toFloat()).coerceIn(0f, 0.99f)
                  else (dlMb / APPROX_TOTAL_MB).coerceIn(0f, 0.98f)
                onProgress(
                  KokoroInstallProgress(
                    phase = KokoroInstallPhase.DOWNLOADING,
                    progressFraction = fraction,
                    downloadedMb = dlMb,
                    totalMb = totalMb,
                  )
                )
              }
            }
            output.flush()
          }
        }
      }
    } finally {
      connection.disconnect()
    }
  }

  private suspend fun extractTarBz2(archiveFile: File, targetRoot: File) {
    val canonicalRoot = targetRoot.canonicalPath + File.separator

    FileInputStream(archiveFile).use { fis ->
      BufferedInputStream(fis, 64 * 1024).use { bis ->
        BZip2CompressorInputStream(bis).use { bzipIn ->
          TarArchiveInputStream(bzipIn).use { tarIn ->
            val buffer = ByteArray(32 * 1024)
            while (true) {
              currentCoroutineContext().ensureActive()
              val entry = tarIn.nextEntry ?: break
              val outFile = File(targetRoot, entry.name)
              val canonicalOut = outFile.canonicalPath
              if (!canonicalOut.startsWith(canonicalRoot)) {
                throw SecurityException("Blocked unsafe tar entry path: ${entry.name}")
              }

              if (entry.isDirectory) {
                outFile.mkdirs()
              } else {
                outFile.parentFile?.mkdirs()
                BufferedOutputStream(FileOutputStream(outFile), 32 * 1024).use { out ->
                  while (true) {
                    val count = tarIn.read(buffer)
                    if (count == -1) break
                    out.write(buffer, 0, count)
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  private fun findValidModelPaths(searchRoot: File): KokoroModelPaths? {
    val candidates = buildList {
      add(searchRoot)
      searchRoot.listFiles()?.filter { it.isDirectory }?.let { addAll(it) }
    }

    for (dir in candidates) {
      val voices = File(dir, "voices.bin")
      val tokens = File(dir, "tokens.txt")
      val espeak = File(dir, "espeak-ng-data")
      val model = listOf(
        File(dir, "model.fp16.onnx"),
        File(dir, "model.int8.onnx"),
        File(dir, "model.onnx"),
      ).firstOrNull { it.exists() && it.length() > 1_000_000L }

      if (model != null && voices.exists() && tokens.exists() && espeak.isDirectory) {
        return KokoroModelPaths(
          modelDir = dir,
          modelFile = model,
          voicesFile = voices,
          tokensFile = tokens,
          espeakDataDir = espeak,
        )
      }
    }
    return null
  }
}
