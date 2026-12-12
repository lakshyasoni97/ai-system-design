package dev.lakshya.aisysdesign.ui

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import dev.lakshya.aisysdesign.data.ContentSyncUiState
import dev.lakshya.aisysdesign.data.GitHubContentSyncClient
import dev.lakshya.aisysdesign.data.ModuleExportItem
import dev.lakshya.aisysdesign.data.NotebookLmExporter
import dev.lakshya.aisysdesign.data.PortalCatalog
import dev.lakshya.aisysdesign.data.PortalRepository
import dev.lakshya.aisysdesign.data.ProgressRepository
import dev.lakshya.aisysdesign.data.ReaderFontFamily
import dev.lakshya.aisysdesign.data.ReaderFontWeight
import dev.lakshya.aisysdesign.data.ReaderLineSpacing
import dev.lakshya.aisysdesign.data.ReaderTextAlign
import dev.lakshya.aisysdesign.data.SrsEngine
import dev.lakshya.aisysdesign.data.KokoroVoice
import dev.lakshya.aisysdesign.data.StudyTtsController
import dev.lakshya.aisysdesign.data.ThemeMode
import dev.lakshya.aisysdesign.data.TtsUiState
import dev.lakshya.aisysdesign.data.UserPreferencesRepository
import dev.lakshya.aisysdesign.data.UserPrefs
import dev.lakshya.aisysdesign.data.model.RoadmapItem
import dev.lakshya.aisysdesign.data.model.SyncUiState
import dev.lakshya.aisysdesign.data.model.SyncedStudyState
import dev.lakshya.aisysdesign.notifications.StudyReminderManager
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale

data class ModuleExportMeta(
  val moduleId: String,
  val moduleTitle: String,
  val itemCount: Int,
)

enum class RecommendationMode {
  ROADMAP,
  READY,
}

data class MockPhaseInfo(
  val label: String,
  val rangeMinutes: IntRange,
  val tip: String,
)

val MOCK_INTERVIEW_PHASES = listOf(
  MockPhaseInfo("1. Clarify & Scope", 0 until 5, "Nail functional/non-functional reqs, SLOs, and hard constraints."),
  MockPhaseInfo("2. Back-of-Envelope", 5 until 10, "QPS, peak multiplier, RAM/VRAM sizing, and token/cost budget."),
  MockPhaseInfo("3. High-Level Design", 10 until 25, "End-to-end boxes: ingestion, retrieval/routing, inference, state."),
  MockPhaseInfo("4. Deep Dive", 25 until 40, "Failure modes, tail latency, quantization, RBAC, evals & security."),
  MockPhaseInfo("5. Wrap-Up & Trade-offs", 40..45, "Summarize bottlenecks, cost levers, and resume bridge."),
)

data class MockTimerState(
  val totalSeconds: Int = 45 * 60,
  val remainingSeconds: Int = 45 * 60,
  val isRunning: Boolean = false,
) {
  val isActiveOrModified: Boolean
    get() = isRunning || remainingSeconds < totalSeconds

  val elapsedMinutes: Int
    get() = (totalSeconds - remainingSeconds) / 60

  val currentPhase: MockPhaseInfo
    get() = MOCK_INTERVIEW_PHASES.firstOrNull { elapsedMinutes in it.rangeMinutes }
      ?: MOCK_INTERVIEW_PHASES.last()

  val formattedTime: String
    get() = String.format(Locale.US, "%02d:%02d", remainingSeconds / 60, remainingSeconds % 60)
}

class AppViewModel(application: Application) : AndroidViewModel(application) {
  private val appContext = application.applicationContext
  private val portalRepo = PortalRepository(appContext)
  private val progressRepo = ProgressRepository(appContext)
  private val prefsRepo = UserPreferencesRepository(appContext)
  private val ttsController = StudyTtsController(appContext)
  private val contentSyncClient = GitHubContentSyncClient()
  private val contentPrefs = appContext.getSharedPreferences("sysdesign_content_sync_v1", Context.MODE_PRIVATE)

  private val _catalog = MutableStateFlow(portalRepo.loadCatalog())
  val catalog: StateFlow<PortalCatalog> = _catalog.asStateFlow()

  private val _contentVersion = MutableStateFlow(0)
  val contentVersion: StateFlow<Int> = _contentVersion.asStateFlow()

  private val _contentSyncUi = MutableStateFlow(
    ContentSyncUiState(
      lastSyncedAt = contentPrefs.getString("last_content_sync_at", null),
    )
  )
  val contentSyncUi: StateFlow<ContentSyncUiState> = _contentSyncUi.asStateFlow()

  val studyState: StateFlow<SyncedStudyState> = progressRepo.state
  val syncUi: StateFlow<SyncUiState> = progressRepo.syncUi
  val userPrefs: StateFlow<UserPrefs> = prefsRepo.userPrefs
  val ttsState: StateFlow<TtsUiState> = ttsController.uiState

  private val _mockTimer = MutableStateFlow(MockTimerState())
  val mockTimer: StateFlow<MockTimerState> = _mockTimer.asStateFlow()
  private var timerJob: Job? = null

  init {
    val lastMs = contentPrefs.getLong("last_content_sync_ms", 0L)
    if (System.currentTimeMillis() - lastMs > 30L * 60L * 1000L) {
      refreshContentFromGitHub(silent = true)
    }
  }

  fun isCompleted(itemId: String, state: SyncedStudyState): Boolean {
    val rawId = itemId.removePrefix("problem:")
    return itemId in state.completedItems ||
      rawId in state.completedItems ||
      itemId in state.completedSessions ||
      rawId in state.completedSessions
  }

  fun getActiveNextItem(state: SyncedStudyState, mode: RecommendationMode): RoadmapItem {
    val items = _catalog.value.sequenceItems
    val roadmapNext = items.firstOrNull { !isCompleted(it.id, state) } ?: items.first()
    return when (mode) {
      RecommendationMode.ROADMAP -> roadmapNext
      RecommendationMode.READY ->
        items.firstOrNull { !isCompleted(it.id, state) && it.status == "written" } ?: roadmapNext
    }
  }

  fun dueFlashcardsCount(state: SyncedStudyState): Int {
    val now = System.currentTimeMillis()
    return _catalog.value.flashcards.count { card ->
      SrsEngine.isCardDue(state.flashcardSRS[card.id], now)
    }
  }

  fun computeStudyStreakDays(state: SyncedStudyState): Int {
    val zone = ZoneId.systemDefault()
    val dates = buildSet {
      state.flashcardSRS.values.forEach { srs ->
        val ms = SrsEngine.parseIsoMillis(srs.lastReviewedAt)
        if (ms > 0) add(Instant.ofEpochMilli(ms).atZone(zone).toLocalDate())
      }
      state.quizResults.values.forEach { q ->
        val ms = SrsEngine.parseIsoMillis(q.answeredAt)
        if (ms > 0) add(Instant.ofEpochMilli(ms).atZone(zone).toLocalDate())
      }
      state.highlights.forEach { h ->
        val ms = SrsEngine.parseIsoMillis(h.createdAt)
        if (ms > 0) add(Instant.ofEpochMilli(ms).atZone(zone).toLocalDate())
      }
    }
    if (dates.isEmpty()) return 0

    val today = LocalDate.now(zone)
    var cursor = if (today in dates) today else if (today.minusDays(1) in dates) today.minusDays(1) else return 0
    var streak = 0
    while (cursor in dates) {
      streak++
      cursor = cursor.minusDays(1)
    }
    return streak
  }

  fun toggleCompleted(itemId: String) = progressRepo.toggleItemCompleted(itemId)

  fun rateFlashcard(cardId: String, rating: String) = progressRepo.rateFlashcard(cardId, rating)

  fun recordQuizAnswer(questionId: String, selectedOptionId: String, isCorrect: Boolean) =
    progressRepo.recordQuizAnswer(questionId, selectedOptionId, isCorrect)

  fun resetQuizQuestions(questionIds: List<String>) =
    progressRepo.resetQuizQuestions(questionIds)

  fun updateScratchpad(key: String, note: String) = progressRepo.updateScratchpad(key, note)

  fun addHighlight(
    sourceType: String,
    sourceId: String,
    sourceTitle: String,
    sectionTitle: String,
    text: String,
    color: String,
    note: String?,
  ) = progressRepo.addHighlight(sourceType, sourceId, sourceTitle, sectionTitle, text, color, note)

  fun removeHighlight(id: String) = progressRepo.removeHighlight(id)

  fun loadMarkdown(itemType: String, itemId: String): String =
    portalRepo.loadMarkdown(itemType, itemId)

  fun loadGlobalGlossary() =
    dev.lakshya.aisysdesign.data.GlossaryMatcher.parseGlobalGlossary(portalRepo.loadGlossaryJson())

  fun getModuleMetaForItem(itemType: String, itemId: String): ModuleExportMeta {
    val cat = _catalog.value
    if (itemType == "fundamental") {
      return ModuleExportMeta(
        moduleId = "mod-0",
        moduleTitle = cat.fundamentals.title,
        itemCount = cat.fundamentals.topics.size,
      )
    }
    val mod = cat.curriculum.modules.firstOrNull { m ->
      m.sessions.any { it.id == itemId }
    }
    return if (mod != null) {
      ModuleExportMeta(
        moduleId = mod.id,
        moduleTitle = mod.title,
        itemCount = mod.sessions.size,
      )
    } else {
      ModuleExportMeta(
        moduleId = "mod-1",
        moduleTitle = "Curriculum Module",
        itemCount = 1,
      )
    }
  }

  fun buildTopicExportText(itemType: String, itemId: String): Pair<String, String> {
    val cat = _catalog.value
    val md = portalRepo.loadMarkdown(itemType, itemId)
    if (itemType == "fundamental") {
      val topic = cat.fundamentals.topics.firstOrNull { it.id == itemId }
      val label = topic?.let { "Topic ${it.number}" } ?: itemId
      val title = topic?.title ?: itemId
      val formatted = NotebookLmExporter.formatTopicForNotebookLm(
        title = title,
        moduleTitle = cat.fundamentals.title,
        itemLabel = label,
        tieIn = topic?.aiTieIn.orEmpty(),
        markdown = md,
      )
      return title to formatted
    }
    val mod = cat.curriculum.modules.firstOrNull { m -> m.sessions.any { it.id == itemId } }
    val session = mod?.sessions?.firstOrNull { it.id == itemId }
      ?: cat.sessions.firstOrNull { it.id == itemId }
    val label = session?.let { "Session ${it.number.toString().padStart(2, '0')}" } ?: itemId
    val title = session?.title ?: itemId
    val formatted = NotebookLmExporter.formatTopicForNotebookLm(
      title = title,
      moduleTitle = mod?.title ?: "AI System Design Roadmap",
      itemLabel = label,
      tieIn = session?.projectTieIn.orEmpty(),
      markdown = md,
    )
    return title to formatted
  }

  fun buildModuleExportText(moduleId: String): Pair<String, String> {
    val cat = _catalog.value
    if (moduleId == "mod-0") {
      val items = cat.fundamentals.topics.map { t ->
        ModuleExportItem(
          label = "Topic ${t.number}",
          title = t.title,
          tieIn = t.aiTieIn,
          markdown = portalRepo.loadMarkdown("fundamental", t.id),
        )
      }
      return cat.fundamentals.title to NotebookLmExporter.formatModuleForNotebookLm(
        moduleTitle = cat.fundamentals.title,
        moduleFocus = cat.fundamentals.focus,
        items = items,
      )
    }
    val mod = cat.curriculum.modules.firstOrNull { it.id == moduleId }
      ?: return moduleId to ""
    val items = mod.sessions.map { s ->
      ModuleExportItem(
        label = "Session ${s.number.toString().padStart(2, '0')}",
        title = s.title,
        tieIn = s.projectTieIn,
        markdown = portalRepo.loadMarkdown("session", s.id),
      )
    }
    return mod.title to NotebookLmExporter.formatModuleForNotebookLm(
      moduleTitle = mod.title,
      moduleFocus = mod.focus,
      items = items,
    )
  }

  // Sync & Backup
  fun connectSync(token: String) {
    viewModelScope.launch { progressRepo.connectSync(token) }
  }

  fun syncNow() {
    viewModelScope.launch { progressRepo.syncNow() }
  }

  fun disconnectSync() = progressRepo.disconnectSync()

  fun exportProgressJson(): String = progressRepo.exportProgressJson()

  fun importProgressJson(rawJson: String): Boolean = progressRepo.importProgressJson(rawJson)

  // GitHub Repo OTA Content Sync
  fun refreshContentFromGitHub(silent: Boolean = false) {
    if (_contentSyncUi.value.isSyncing) return
    viewModelScope.launch {
      _contentSyncUi.update { it.copy(isSyncing = true, error = null, statusMessage = null) }
      try {
        val result = contentSyncClient.syncAll(portalRepo.otaDir)
        _catalog.value = portalRepo.loadCatalog()
        _contentVersion.update { it + 1 }
        contentPrefs.edit()
          .putString("last_content_sync_at", result.syncedAtIso)
          .putLong("last_content_sync_ms", System.currentTimeMillis())
          .apply()
        val msg =
          if (result.updatedCount > 0) "Updated ${result.updatedCount} file(s) from GitHub"
          else "Already up to date (${result.totalTracked} files)"
        _contentSyncUi.value = ContentSyncUiState(
          isSyncing = false,
          lastSyncedAt = result.syncedAtIso,
          updatedCount = result.updatedCount,
          error = null,
          statusMessage = msg,
        )
      } catch (e: Exception) {
        _contentSyncUi.update { cur ->
          cur.copy(
            isSyncing = false,
            error = if (silent) cur.error else (e.message ?: "Could not reach GitHub"),
          )
        }
      }
    }
  }

  fun refreshSingleArticle(itemType: String, itemId: String, onDone: (Boolean) -> Unit = {}) {
    if (_contentSyncUi.value.isSyncing) return
    viewModelScope.launch {
      _contentSyncUi.update { it.copy(isSyncing = true, error = null) }
      val ok = try {
        val downloaded = contentSyncClient.refreshSingleMarkdown(portalRepo.otaDir, itemType, itemId)
        if (downloaded) {
          _contentVersion.update { it + 1 }
        }
        downloaded
      } catch (_: Exception) {
        false
      }
      _contentSyncUi.update { it.copy(isSyncing = false) }
      onDone(ok)
    }
  }

  // Preferences & Notifications
  fun setThemeMode(mode: ThemeMode) = prefsRepo.setThemeMode(mode)

  fun setDynamicColor(enabled: Boolean) = prefsRepo.setDynamicColor(enabled)

  fun setReaderFont(font: ReaderFontFamily) = prefsRepo.setReaderFont(font)

  fun setFontSizeSp(sizeSp: Int) = prefsRepo.setFontSizeSp(sizeSp)

  fun setLineSpacing(spacing: ReaderLineSpacing) = prefsRepo.setLineSpacing(spacing)

  fun setTextAlign(align: ReaderTextAlign) = prefsRepo.setTextAlign(align)

  fun setFontWeight(weight: ReaderFontWeight) = prefsRepo.setFontWeight(weight)

  fun setWarmthLevel(level: Float) = prefsRepo.setWarmthLevel(level)

  fun setDimmerLevel(level: Float) = prefsRepo.setDimmerLevel(level)

  fun setBionicReading(enabled: Boolean) = prefsRepo.setBionicReading(enabled)

  fun setKeepScreenOn(enabled: Boolean) = prefsRepo.setKeepScreenOn(enabled)

  fun applyBookLookPreset() = prefsRepo.applyBookLookPreset()

  fun resetReaderTypography() = prefsRepo.resetReaderTypography()

  fun updateReminder(enabled: Boolean, hour: Int, minute: Int) {
    prefsRepo.setReminder(enabled, hour, minute)
    if (enabled) {
      StudyReminderManager.scheduleDailyReminder(appContext, hour, minute)
    } else {
      StudyReminderManager.cancelReminder(appContext)
    }
  }

  fun sendTestNotification() {
    StudyReminderManager.showDueNotification(appContext)
  }

  fun saveArticleScroll(articleId: String, firstVisibleIndex: Int) =
    prefsRepo.saveScrollPosition(articleId, firstVisibleIndex)

  fun getArticleScroll(articleId: String): Int = prefsRepo.getScrollPosition(articleId)

  // TTS Listen Mode (Kokoro-82M On-Device Neural TTS)
  fun toggleSpeak(id: String, plainText: String) = ttsController.toggleSpeak(id, plainText)

  fun pauseOrResumeTts() = ttsController.pauseOrResume()

  fun skipTtsChunk(delta: Int) = ttsController.skipChunk(delta)

  fun stopSpeaking() = ttsController.stop()

  fun cycleTtsSpeed() = ttsController.cycleSpeed()

  fun cycleTtsVoice() = ttsController.cycleVoice()

  fun selectTtsVoice(voice: KokoroVoice) = ttsController.selectVoice(voice)

  // Persistent 45-min Mock Timer
  fun toggleMockTimer() {
    val cur = _mockTimer.value
    if (cur.isRunning) {
      timerJob?.cancel()
      _mockTimer.update { it.copy(isRunning = false) }
    } else {
      _mockTimer.update {
        val secs = if (it.remainingSeconds <= 0) it.totalSeconds else it.remainingSeconds
        it.copy(remainingSeconds = secs, isRunning = true)
      }
      timerJob?.cancel()
      timerJob = viewModelScope.launch {
        while (_mockTimer.value.isRunning && _mockTimer.value.remainingSeconds > 0) {
          delay(1000L)
          _mockTimer.update { state ->
            val next = (state.remainingSeconds - 1).coerceAtLeast(0)
            state.copy(remainingSeconds = next, isRunning = next > 0)
          }
        }
      }
    }
  }

  fun startMockTimerFresh() {
    timerJob?.cancel()
    _mockTimer.value = MockTimerState(remainingSeconds = 45 * 60, isRunning = true)
    timerJob = viewModelScope.launch {
      while (_mockTimer.value.isRunning && _mockTimer.value.remainingSeconds > 0) {
        delay(1000L)
        _mockTimer.update { state ->
          val next = (state.remainingSeconds - 1).coerceAtLeast(0)
          state.copy(remainingSeconds = next, isRunning = next > 0)
        }
      }
    }
  }

  fun resetMockTimer() {
    timerJob?.cancel()
    _mockTimer.value = MockTimerState()
  }

  override fun onCleared() {
    super.onCleared()
    timerJob?.cancel()
    ttsController.shutdown()
  }
}
