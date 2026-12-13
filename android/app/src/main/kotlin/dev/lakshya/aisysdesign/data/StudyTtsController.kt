package dev.lakshya.aisysdesign.data

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKittenModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.Locale

enum class KokoroVoice(
  val label: String,
  val shortLabel: String,
  val sid: Int,
) {
  HEART("Bella (Warm Female)", "Bella", 1),
  BELLA("Clara (Expressive Female)", "Clara", 3),
  NICOLE("Sarah (Clear Female)", "Sarah", 5),
  SARAH("Emma (Bright Female)", "Emma", 7),
  ADAM("Adam (Deep Male)", "Adam", 0),
  MICHAEL("Michael (Studio Male)", "Michael", 2),
  EMMA("George (Calm Male)", "George", 4),
  GEORGE("Lewis (Crisp Male)", "Lewis", 6),
}

enum class TtsEngineStage {
  IDLE,
  DOWNLOADING_MODEL,
  EXTRACTING_MODEL,
  LOADING_ENGINE,
  SYNTHESIZING,
  PLAYING,
  PAUSED,
  FALLBACK_SYSTEM,
}

data class TtsUiState(
  val isReady: Boolean = true,
  val isModelDownloaded: Boolean = false,
  val stage: TtsEngineStage = TtsEngineStage.IDLE,
  val isSpeaking: Boolean = false,
  val isPaused: Boolean = false,
  val activeId: String? = null,
  val speechRate: Float = 1.0f,
  val selectedVoice: KokoroVoice = KokoroVoice.HEART,
  val downloadProgress: Float? = null,
  val downloadedMb: Float = 0f,
  val totalMb: Float = 25.4f,
  val currentChunkIndex: Int = 0,
  val totalChunks: Int = 0,
  val currentChunkPreview: String = "",
  val statusMessage: String? = null,
)

class StudyTtsController(context: Context) {
  private val appContext = context.applicationContext
  private val prefs = appContext.getSharedPreferences("sysdesign_kokoro_tts_v1", Context.MODE_PRIVATE)
  private val modelManager = KokoroModelManager(appContext)

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val engineMutex = Mutex()

  private var offlineTts: OfflineTts? = null
  private var activeAudioTrack: AudioTrack? = null
  private var playbackJob: Job? = null

  private val pausedFlow = MutableStateFlow(false)
  private var activeChunks: List<String> = emptyList()
  private var lastText: String = ""
  private var lastId: String = ""

  // System Android TTS kept only as offline fallback if initial model download has no internet
  private var fallbackTts: TextToSpeech? = null
  private var fallbackReady: Boolean = false

  private val _uiState = MutableStateFlow(loadInitialState())
  val uiState: StateFlow<TtsUiState> = _uiState.asStateFlow()

  init {
    fallbackTts = TextToSpeech(appContext) { status ->
      if (status == TextToSpeech.SUCCESS) {
        fallbackTts?.language = Locale.US
        fallbackTts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(utteranceId: String?) {}
          override fun onDone(utteranceId: String?) {
            if (utteranceId == "end") {
              _uiState.update {
                it.copy(
                  isSpeaking = false,
                  isPaused = false,
                  stage = TtsEngineStage.IDLE,
                  activeId = null,
                )
              }
            }
          }

          @Deprecated("Deprecated in Java")
          override fun onError(utteranceId: String?) {
            _uiState.update {
              it.copy(
                isSpeaking = false,
                isPaused = false,
                stage = TtsEngineStage.IDLE,
                activeId = null,
              )
            }
          }
        })
        fallbackReady = true
      }
    }
  }

  private fun loadInitialState(): TtsUiState {
    val savedVoiceName = prefs.getString("voice", KokoroVoice.HEART.name) ?: KokoroVoice.HEART.name
    val voice = runCatching { KokoroVoice.valueOf(savedVoiceName) }.getOrDefault(KokoroVoice.HEART)
    val rate = prefs.getFloat("rate", 1.0f).takeIf { it in listOf(1.0f, 1.25f, 1.5f, 1.75f) } ?: 1.0f
    return TtsUiState(
      isReady = true,
      isModelDownloaded = modelManager.isInstalled(),
      speechRate = rate,
      selectedVoice = voice,
    )
  }

  fun toggleSpeak(id: String, plainText: String) {
    val cur = _uiState.value
    if (cur.isSpeaking && cur.activeId == id) {
      stop()
    } else {
      speak(id, plainText)
    }
  }

  fun speak(id: String, plainText: String) {
    if (plainText.isBlank()) return
    val chunks = splitIntoSentenceChunks(plainText)
    if (chunks.isEmpty()) return

    lastId = id
    lastText = plainText
    activeChunks = chunks
    startKokoroPlaybackFromChunk(id, chunks, startIndex = 0)
  }

  fun pauseOrResume() {
    val cur = _uiState.value
    if (!cur.isSpeaking) return
    if (cur.stage == TtsEngineStage.DOWNLOADING_MODEL || cur.stage == TtsEngineStage.EXTRACTING_MODEL) {
      return
    }
    if (cur.stage == TtsEngineStage.FALLBACK_SYSTEM) {
      stop()
      return
    }

    val nextPaused = !pausedFlow.value
    pausedFlow.value = nextPaused
    runCatching {
      if (nextPaused) activeAudioTrack?.pause() else activeAudioTrack?.play()
    }
    _uiState.update {
      it.copy(
        isPaused = nextPaused,
        stage = if (nextPaused) TtsEngineStage.PAUSED else TtsEngineStage.PLAYING,
      )
    }
  }

  fun skipChunk(delta: Int) {
    val cur = _uiState.value
    if (!cur.isSpeaking || activeChunks.isEmpty() || lastId.isBlank()) return
    val nextIdx = (cur.currentChunkIndex + delta).coerceIn(0, activeChunks.lastIndex)
    startKokoroPlaybackFromChunk(lastId, activeChunks, startIndex = nextIdx)
  }

  fun cycleSpeed() {
    val nextRate = when (_uiState.value.speechRate) {
      1.0f -> 1.25f
      1.25f -> 1.5f
      1.5f -> 1.75f
      else -> 1.0f
    }
    prefs.edit().putFloat("rate", nextRate).apply()
    _uiState.update { it.copy(speechRate = nextRate) }

    val cur = _uiState.value
    if (cur.isSpeaking && activeChunks.isNotEmpty() && lastId.isNotBlank()) {
      startKokoroPlaybackFromChunk(lastId, activeChunks, startIndex = cur.currentChunkIndex)
    }
  }

  fun selectVoice(voice: KokoroVoice) {
    prefs.edit().putString("voice", voice.name).apply()
    _uiState.update { it.copy(selectedVoice = voice) }

    val cur = _uiState.value
    if (cur.isSpeaking && activeChunks.isNotEmpty() && lastId.isNotBlank()) {
      startKokoroPlaybackFromChunk(lastId, activeChunks, startIndex = cur.currentChunkIndex)
    }
  }

  fun cycleVoice() {
    val entries = KokoroVoice.entries
    val next = entries[(entries.indexOf(_uiState.value.selectedVoice) + 1) % entries.size]
    selectVoice(next)
  }

  fun stop() {
    playbackJob?.cancel()
    playbackJob = null
    pausedFlow.value = false
    stopAndReleaseAudioTrack()
    fallbackTts?.stop()
    _uiState.update {
      it.copy(
        isSpeaking = false,
        isPaused = false,
        stage = TtsEngineStage.IDLE,
        activeId = null,
        downloadProgress = null,
        currentChunkPreview = "",
      )
    }
  }

  fun shutdown() {
    stop()
    scope.cancel()
    runCatching { offlineTts?.free() }
    offlineTts = null
    fallbackTts?.shutdown()
    fallbackTts = null
  }

  private fun startKokoroPlaybackFromChunk(
    id: String,
    chunks: List<String>,
    startIndex: Int,
  ) {
    playbackJob?.cancel()
    pausedFlow.value = false
    stopAndReleaseAudioTrack()
    fallbackTts?.stop()

    val safeStart = startIndex.coerceIn(0, chunks.lastIndex)
    _uiState.update {
      it.copy(
        isSpeaking = true,
        isPaused = false,
        activeId = id,
        currentChunkIndex = safeStart,
        totalChunks = chunks.size,
        currentChunkPreview = chunks[safeStart],
        statusMessage = null,
      )
    }

    playbackJob = scope.launch {
      try {
        val engine = ensureKokoroEngine()
        currentCoroutineContext().ensureActive()

        val sampleRate = engine.sampleRate().takeIf { it > 0 } ?: 24000
        val track = createStreamingAudioTrack(sampleRate)
        activeAudioTrack = track
        track.play()

        val maxSid = (engine.numSpeakers() - 1).coerceAtLeast(0)
        val voiceSid = _uiState.value.selectedVoice.sid.coerceIn(0, maxSid)
        val rate = _uiState.value.speechRate

        data class SynthesizedChunk(val index: Int, val samples: FloatArray)

        // Deep 6-sentence lookahead keeps playback completely gapless
        val audioChannel = Channel<SynthesizedChunk>(capacity = 6)

        val producer = launch {
          try {
            for (idx in safeStart until chunks.size) {
              currentCoroutineContext().ensureActive()
              val generated = engineMutex.withLock {
                currentCoroutineContext().ensureActive()
                engine.generate(
                  text = chunks[idx],
                  sid = voiceSid,
                  speed = rate,
                )
              }
              currentCoroutineContext().ensureActive()
              if (generated.samples.isNotEmpty()) {
                audioChannel.send(SynthesizedChunk(idx, generated.samples))
              }
            }
          } finally {
            audioChannel.close()
          }
        }

        _uiState.update { it.copy(stage = TtsEngineStage.SYNTHESIZING) }

        for (item in audioChannel) {
          currentCoroutineContext().ensureActive()
          _uiState.update {
            it.copy(
              stage = if (pausedFlow.value) TtsEngineStage.PAUSED else TtsEngineStage.PLAYING,
              currentChunkIndex = item.index,
              currentChunkPreview = chunks.getOrElse(item.index) { "" },
            )
          }
          writeSamplesInterruptibly(track, item.samples)
        }

        producer.join()
        currentCoroutineContext().ensureActive()

        stopAndReleaseAudioTrack()
        _uiState.update {
          it.copy(
            isSpeaking = false,
            isPaused = false,
            stage = TtsEngineStage.IDLE,
            activeId = null,
            currentChunkPreview = "",
          )
        }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (err: Throwable) {
        stopAndReleaseAudioTrack()
        speakWithSystemFallback(id, chunks.drop(safeStart).joinToString(" "), err.message)
      }
    }
  }

  private suspend fun ensureKokoroEngine(): OfflineTts {
    offlineTts?.let { return it }

    val paths = modelManager.ensureInstalled { prog ->
      val stage = when (prog.phase) {
        KokoroInstallPhase.DOWNLOADING -> TtsEngineStage.DOWNLOADING_MODEL
        KokoroInstallPhase.EXTRACTING -> TtsEngineStage.EXTRACTING_MODEL
      }
      _uiState.update {
        it.copy(
          stage = stage,
          downloadProgress = prog.progressFraction,
          downloadedMb = prog.downloadedMb,
          totalMb = prog.totalMb,
        )
      }
    }

    _uiState.update {
      it.copy(
        isModelDownloaded = true,
        stage = TtsEngineStage.LOADING_ENGINE,
        downloadProgress = null,
      )
    }

    return engineMutex.withLock {
      offlineTts?.let { return@withLock it }

      val cpuThreads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
      val config = OfflineTtsConfig(
        model = OfflineTtsModelConfig(
          kitten = OfflineTtsKittenModelConfig(
            model = paths.modelFile.absolutePath,
            voices = paths.voicesFile.absolutePath,
            tokens = paths.tokensFile.absolutePath,
            dataDir = paths.espeakDataDir.absolutePath,
          ),
          numThreads = cpuThreads,
          debug = false,
          provider = "cpu",
        ),
        maxNumSentences = 1,
      )

      val created = OfflineTts(assetManager = null, config = config)
      offlineTts = created
      created
    }
  }

  private fun createStreamingAudioTrack(sampleRate: Int): AudioTrack {
    val minBuf = AudioTrack.getMinBufferSize(
      sampleRate,
      AudioFormat.CHANNEL_OUT_MONO,
      AudioFormat.ENCODING_PCM_FLOAT,
    ).coerceAtLeast(sampleRate * 4 / 2)

    return AudioTrack.Builder()
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
      )
      .setAudioFormat(
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
          .setSampleRate(sampleRate)
          .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
          .build()
      )
      .setBufferSizeInBytes(minBuf)
      .setTransferMode(AudioTrack.MODE_STREAM)
      .build()
  }

  private suspend fun writeSamplesInterruptibly(track: AudioTrack, samples: FloatArray) {
    val sliceSize = 2048
    var offset = 0
    while (offset < samples.size) {
      currentCoroutineContext().ensureActive()
      if (pausedFlow.value) {
        pausedFlow.first { !it }
        currentCoroutineContext().ensureActive()
      }
      val count = (samples.size - offset).coerceAtMost(sliceSize)
      val written = track.write(samples, offset, count, AudioTrack.WRITE_BLOCKING)
      if (written <= 0) break
      offset += written
    }
  }

  private fun stopAndReleaseAudioTrack() {
    val track = activeAudioTrack ?: return
    activeAudioTrack = null
    runCatching {
      track.pause()
      track.flush()
      track.stop()
    }
    runCatching {
      track.release()
    }
  }

  private fun speakWithSystemFallback(id: String, text: String, reason: String?) {
    val engine = fallbackTts
    if (engine == null || !fallbackReady || text.isBlank()) {
      _uiState.update {
        it.copy(
          isSpeaking = false,
          isPaused = false,
          stage = TtsEngineStage.IDLE,
          activeId = null,
          statusMessage = reason ?: "Offline voice download failed",
        )
      }
      return
    }

    _uiState.update {
      it.copy(
        isSpeaking = true,
        isPaused = false,
        stage = TtsEngineStage.FALLBACK_SYSTEM,
        activeId = id,
        downloadProgress = null,
        statusMessage = "Using system TTS (connect once to download Kokoro-82M HD voice)",
      )
    }

    engine.stop()
    engine.setSpeechRate(_uiState.value.speechRate)
    val chunks = splitIntoSentenceChunks(text, targetMaxLen = 1800)
    chunks.forEachIndexed { idx, chunk ->
      val mode = if (idx == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
      val uttId = if (idx == chunks.lastIndex) "end" else "chunk-$idx"
      engine.speak(chunk, mode, null, uttId)
    }
  }

  companion object {
    fun splitIntoSentenceChunks(text: String, targetMaxLen: Int = 250): List<String> {
      if (text.isBlank()) return emptyList()
      val sentenceRegex = Regex("[^.?!;\\n]+[.?!;]+(?:\\s|$)|[^.?!;\\n]+(?:\\n|$)")
      val sentences = sentenceRegex.findAll(text)
        .map { it.value.replace(Regex("\\s+"), " ").trim() }
        .filter { it.isNotEmpty() }
        .toList()

      if (sentences.isEmpty()) return listOf(text.trim())

      val chunks = mutableListOf<String>()
      var current = ""

      fun pushLong(s: String, limit: Int) {
        var rest = s.trim()
        while (rest.length > limit) {
          var cut = rest.lastIndexOf(", ", limit)
          if (cut < limit * 2 / 5) cut = rest.lastIndexOf(' ', limit)
          if (cut <= 0) cut = limit
          chunks += rest.substring(0, (cut + 1).coerceAtMost(rest.length)).trim()
          rest = rest.substring((cut + 1).coerceAtMost(rest.length)).trim()
        }
        if (rest.isNotEmpty()) chunks += rest
      }

      for (sentence in sentences) {
        val maxForChunk = if (chunks.isEmpty()) 140.coerceAtMost(targetMaxLen) else targetMaxLen
        if (current.isEmpty()) {
          if (sentence.length > maxForChunk) {
            pushLong(sentence, maxForChunk)
          } else {
            current = sentence
          }
          continue
        }

        if (current.length + 1 + sentence.length <= maxForChunk) {
          current = "$current $sentence"
        } else {
          chunks += current
          current = ""
          if (sentence.length > targetMaxLen) {
            pushLong(sentence, targetMaxLen)
          } else {
            current = sentence
          }
        }
      }

      if (current.isNotEmpty()) {
        chunks += current
      }
      return chunks
    }
  }
}
