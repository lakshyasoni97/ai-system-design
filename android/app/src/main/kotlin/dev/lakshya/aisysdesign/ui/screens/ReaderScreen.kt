package dev.lakshya.aisysdesign.ui.screens

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import android.view.WindowManager
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.MenuBook
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.FormatSize
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.FullscreenExit
import androidx.compose.material.icons.rounded.List
import androidx.compose.material.icons.rounded.Psychology
import androidx.compose.material.icons.rounded.Quiz
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Style
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lakshya.aisysdesign.data.KokoroVoice
import dev.lakshya.aisysdesign.data.NotebookLmExporter
import dev.lakshya.aisysdesign.data.ParsedArticle
import dev.lakshya.aisysdesign.data.ReaderFontFamily
import dev.lakshya.aisysdesign.data.ReaderFontWeight
import dev.lakshya.aisysdesign.data.ReaderLineSpacing
import dev.lakshya.aisysdesign.data.ReaderTextAlign
import dev.lakshya.aisysdesign.data.SectionBlock
import dev.lakshya.aisysdesign.data.StudyArticleParser
import dev.lakshya.aisysdesign.data.StudyTabId
import dev.lakshya.aisysdesign.data.ThemeMode
import dev.lakshya.aisysdesign.data.TtsEngineStage
import dev.lakshya.aisysdesign.data.TtsUiState
import dev.lakshya.aisysdesign.data.UserPrefs
import dev.lakshya.aisysdesign.data.model.QuizAttempt
import dev.lakshya.aisysdesign.data.model.QuizQuestion
import dev.lakshya.aisysdesign.data.model.StudyResource
import dev.lakshya.aisysdesign.data.model.TextHighlight
import dev.lakshya.aisysdesign.ui.ModuleExportMeta
import dev.lakshya.aisysdesign.ui.components.ArticleCalculatorCard
import dev.lakshya.aisysdesign.ui.components.ClozeState
import dev.lakshya.aisysdesign.ui.components.ExplainInLayersCard
import dev.lakshya.aisysdesign.ui.components.InlineFastTrackQuizCard
import dev.lakshya.aisysdesign.ui.components.InterviewQAGroupCard
import dev.lakshya.aisysdesign.ui.components.JargonTableCard
import dev.lakshya.aisysdesign.ui.components.KokoroTtsBanner
import dev.lakshya.aisysdesign.data.GlossaryEntry
import dev.lakshya.aisysdesign.data.GlossaryMatcher
import dev.lakshya.aisysdesign.ui.components.GlossaryUiState
import dev.lakshya.aisysdesign.ui.components.LocalGlossaryState
import dev.lakshya.aisysdesign.ui.components.LocalReaderTypography
import dev.lakshya.aisysdesign.ui.components.MarkdownBlockView
import dev.lakshya.aisysdesign.ui.components.RapidFireCard
import dev.lakshya.aisysdesign.ui.components.ReaderAppearanceSheet
import dev.lakshya.aisysdesign.ui.components.ReaderTypographyConfig
import dev.lakshya.aisysdesign.ui.components.RecapCard
import dev.lakshya.aisysdesign.ui.components.SocraticLadderCard
import dev.lakshya.aisysdesign.ui.components.TactilePillButton
import dev.lakshya.aisysdesign.ui.components.TimestampedTimelineCard
import dev.lakshya.aisysdesign.ui.components.TonalChip
import dev.lakshya.aisysdesign.ui.components.TonalIconPill
import dev.lakshya.aisysdesign.ui.components.parseMarkdownBlocks
import dev.lakshya.aisysdesign.ui.components.rememberTierColors
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private tailrec fun Context.findActivity(): Activity? = when (this) {
  is Activity -> this
  is ContextWrapper -> baseContext.findActivity()
  else -> null
}

private sealed interface ReaderRow {
  data class Intro(val markdown: String) : ReaderRow
  data class SectionHeader(val id: String, val title: String, val tab: StudyTabId) : ReaderRow
  data class Block(val block: SectionBlock, val tab: StudyTabId) : ReaderRow
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReaderScreen(
  itemType: String,
  itemId: String,
  title: String,
  markdown: String,
  studyPrompt: String,
  moduleMeta: ModuleExportMeta,
  isCompleted: Boolean,
  scratchpadNote: String,
  highlights: List<TextHighlight>,
  resources: List<StudyResource>,
  globalGlossary: List<GlossaryEntry> = emptyList(),
  quizzes: List<QuizQuestion> = emptyList(),
  quizResults: Map<String, QuizAttempt> = emptyMap(),
  quizCount: Int,
  flashcardCount: Int = 0,
  initialScrollIndex: Int,
  ttsState: TtsUiState,
  userPrefs: UserPrefs = UserPrefs(),
  isRefreshingContent: Boolean,
  onRefreshArticle: () -> Unit,
  onSaveScrollIndex: (Int) -> Unit,
  onSetThemeMode: (ThemeMode) -> Unit = {},
  onSetReaderFont: (ReaderFontFamily) -> Unit = {},
  onSetFontSizeSp: (Int) -> Unit = {},
  onSetLineSpacing: (ReaderLineSpacing) -> Unit = {},
  onSetTextAlign: (ReaderTextAlign) -> Unit = {},
  onSetFontWeight: (ReaderFontWeight) -> Unit = {},
  onSetWarmthLevel: (Float) -> Unit = {},
  onSetDimmerLevel: (Float) -> Unit = {},
  onSetBionicReading: (Boolean) -> Unit = {},
  onSetKeepScreenOn: (Boolean) -> Unit = {},
  onApplyBookLook: () -> Unit = {},
  onResetTypography: () -> Unit = {},
  onBack: () -> Unit,
  onToggleCompleted: () -> Unit,
  onSaveScratchpad: (String) -> Unit,
  onRecordQuizAnswer: (String, String, Boolean) -> Unit = { _, _, _ -> },
  onAddHighlight: (text: String, color: String, note: String?) -> Unit,
  onOpenQuizzes: () -> Unit,
  onOpenFlashcards: () -> Unit = {},
  onOpenInternalResource: (String) -> Unit,
  onToggleSpeak: (String, String) -> Unit,
  onPauseOrResumeTts: () -> Unit = {},
  onSkipTtsChunk: (Int) -> Unit = {},
  onStopTts: () -> Unit = {},
  onCycleTtsSpeed: () -> Unit,
  onSelectTtsVoice: (KokoroVoice) -> Unit = {},
  onCopyTopic: () -> Unit,
  onCopyModule: () -> Unit,
) {
  val context = LocalContext.current
  val clipboard = LocalClipboardManager.current
  val scope = rememberCoroutineScope()

  val parsedArticle = remember(markdown) { StudyArticleParser.parseStudyArticle(markdown) }
  var selectedTab by remember(itemId) {
    mutableStateOf(parsedArticle.availableTabs.firstOrNull() ?: StudyTabId.ALL)
  }
  var isFocusMode by remember(itemId) { mutableStateOf(false) }

  // Active Recall Cloze Mode state
  var isRecallMode by remember(itemId) { mutableStateOf(false) }
  var revealedClozes by remember(itemId) { mutableStateOf(setOf<String>()) }
  val clozeState = remember(isRecallMode, revealedClozes) {
    ClozeState(
      isRecallMode = isRecallMode,
      revealedIds = revealedClozes,
      onToggleCloze = { id ->
        revealedClozes = if (id in revealedClozes) revealedClozes - id else revealedClozes + id
      },
    )
  }

  val visibleSections = remember(parsedArticle, selectedTab) {
    if (selectedTab == StudyTabId.ALL) parsedArticle.sections
    else parsedArticle.sections.filter { it.tab == selectedTab }
  }

  val rows = remember(parsedArticle, visibleSections, selectedTab) {
    buildList {
      val showIntro =
        parsedArticle.introMarkdown.isNotBlank() &&
          (selectedTab == StudyTabId.ALL || selectedTab == parsedArticle.availableTabs.firstOrNull())
      if (showIntro) {
        add(ReaderRow.Intro(parsedArticle.introMarkdown))
      }
      visibleSections.forEach { sec ->
        add(ReaderRow.SectionHeader(sec.id, sec.title, sec.tab))
        StudyArticleParser.parseSectionBlocks(sec).forEach { sb ->
          add(ReaderRow.Block(sb, sec.tab))
        }
      }
    }
  }

  val listState = rememberLazyListState(initialFirstVisibleItemIndex = initialScrollIndex.coerceAtLeast(0))

  DisposableEffect(itemId) {
    onDispose {
      onSaveScrollIndex(listState.firstVisibleItemIndex)
    }
  }

  LaunchedEffect(selectedTab) {
    if (selectedTab != parsedArticle.availableTabs.firstOrNull()) {
      listState.scrollToItem(0)
    }
  }

  val bodyFontSize = userPrefs.fontSizeSp.sp
  val readerTypoConfig = remember(userPrefs) {
    ReaderTypographyConfig(
      fontFamily = when (userPrefs.readerFont) {
        ReaderFontFamily.SANS -> FontFamily.SansSerif
        ReaderFontFamily.SERIF -> FontFamily.Serif
        ReaderFontFamily.MONO -> FontFamily.Monospace
      },
      fontWeight = when (userPrefs.fontWeight) {
        ReaderFontWeight.REGULAR -> FontWeight.Normal
        ReaderFontWeight.MEDIUM -> FontWeight.Medium
      },
      lineHeightMultiplier = userPrefs.lineSpacing.multiplier,
      textAlign = when (userPrefs.textAlign) {
        ReaderTextAlign.LEFT -> TextAlign.Start
        ReaderTextAlign.JUSTIFY -> TextAlign.Justify
      },
      bionicReading = userPrefs.bionicReading,
      themeMode = userPrefs.themeMode,
    )
  }

  DisposableEffect(userPrefs.keepScreenOn, context) {
    val window = context.findActivity()?.window
    if (userPrefs.keepScreenOn) {
      window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
    onDispose {
      window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  var showAppearanceSheet by remember { mutableStateOf(false) }
  var showNotesSheet by remember { mutableStateOf(false) }
  var showTocSheet by remember { mutableStateOf(false) }
  var showResourcesSheet by remember { mutableStateOf(false) }
  var showCopySheet by remember { mutableStateOf(false) }
  var highlightDraft by remember { mutableStateOf<String?>(null) }

  val isSpeakingThis = ttsState.isSpeaking && ttsState.activeId == itemId
  val activeTierColors = rememberTierColors(selectedTab)

  val readProgress by remember(rows.size) {
    derivedStateOf {
      if (rows.isEmpty()) 0f
      else {
        val visible = listState.firstVisibleItemIndex + listState.layoutInfo.visibleItemsInfo.size
        (visible.toFloat() / rows.size.toFloat()).coerceIn(0f, 1f)
      }
    }
  }

  val activeTierMinutes = remember(parsedArticle, selectedTab) {
    if (selectedTab == StudyTabId.ALL) parsedArticle.totalMinutes
    else parsedArticle.tierMinutes[selectedTab] ?: parsedArticle.totalMinutes
  }
  val remainingMinutes = remember(activeTierMinutes, readProgress) {
    if (readProgress >= 0.98f) 0
    else (activeTierMinutes * (1f - readProgress)).roundToInt().coerceAtLeast(1)
  }

  fun jumpToSection(secId: String, tab: StudyTabId) {
    showTocSheet = false
    selectedTab = tab
    scope.launch {
      val idx = rows.indexOfFirst { it is ReaderRow.SectionHeader && it.id == secId }
      if (idx >= 0) listState.animateScrollToItem(idx)
    }
  }

  var selectedGlossaryTerm by remember { mutableStateOf<GlossaryEntry?>(null) }
  val glossaryIndex = remember(parsedArticle, globalGlossary) {
    GlossaryMatcher.buildIndex(
      globalEntries = globalGlossary,
      articleEntries = GlossaryMatcher.extractArticleJargon(parsedArticle),
    )
  }

  CompositionLocalProvider(
    LocalReaderTypography provides readerTypoConfig,
    LocalGlossaryState provides GlossaryUiState(
      index = glossaryIndex,
      onSelectTerm = { selectedGlossaryTerm = it },
    ),
  ) {
  Scaffold(
    containerColor = MaterialTheme.colorScheme.background,
    topBar = {
      Column(modifier = Modifier.statusBarsPadding()) {
        Row(
          modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 8.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          IconButton(onClick = onBack) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
          }
          Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
          )
          if (!isFocusMode) {
            TonalIconPill(
              icon = if (isRecallMode) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
              contentDescription = "Active recall cloze mode",
              badgeDotColor = if (isRecallMode) activeTierColors.accent else null,
              onClick = {
                isRecallMode = !isRecallMode
                if (!isRecallMode) revealedClozes = emptySet()
              },
            )
            TonalIconPill(
              icon = Icons.Rounded.Sync,
              contentDescription = "Refresh markdown from GitHub",
              badgeDotColor = if (isRefreshingContent) activeTierColors.accent else null,
              onClick = onRefreshArticle,
            )
            val pillLabel = when {
              !isSpeakingThis -> null
              ttsState.stage == TtsEngineStage.DOWNLOADING_MODEL ->
                ttsState.downloadProgress?.let { "${(it * 100f).toInt()}%" } ?: "DL…"
              ttsState.stage == TtsEngineStage.EXTRACTING_MODEL -> "Setup…"
              else -> "${ttsState.speechRate}x"
            }
            TonalIconPill(
              icon = if (isSpeakingThis) Icons.Rounded.Stop else Icons.Rounded.VolumeUp,
              label = pillLabel,
              contentDescription = "Listen to topic with Kokoro-82M neural TTS",
              onClick = {
                val textToRead = buildString {
                  append(title).append(". ")
                  if (selectedTab == StudyTabId.ALL) {
                    append(StudyArticleParser.stripMarkdownForSpeech(markdown))
                  } else {
                    visibleSections.forEach { sec ->
                      append(sec.title).append(". ")
                      append(StudyArticleParser.stripMarkdownForSpeech(sec.markdown)).append(" ")
                    }
                  }
                }
                onToggleSpeak(itemId, textToRead)
              },
            )
          } else {
            TonalIconPill(
              icon = Icons.Rounded.ContentCopy,
              contentDescription = "Copy text for NotebookLM",
              onClick = { showCopySheet = true },
            )
            TonalIconPill(
              icon = Icons.Rounded.List,
              label = "Headings",
              contentDescription = "Side content list",
              onClick = { showTocSheet = true },
            )
          }
          TonalIconPill(
            icon = Icons.Rounded.FormatSize,
            label = "Aa",
            contentDescription = "Reader appearance",
            onClick = { showAppearanceSheet = true },
          )
          TonalIconPill(
            icon = if (isFocusMode) Icons.Rounded.FullscreenExit else Icons.Rounded.Fullscreen,
            contentDescription = if (isFocusMode) "Exit focus mode" else "Enter focus mode",
            badgeDotColor = if (isFocusMode) activeTierColors.accent else null,
            onClick = { isFocusMode = !isFocusMode },
          )
        }

        // Sticky Reading Progress Bar colored by active tier
        LinearProgressIndicator(
          progress = { readProgress },
          modifier = Modifier.fillMaxWidth().height(3.dp),
          color = activeTierColors.accent,
          trackColor = MaterialTheme.colorScheme.surfaceContainerHigh,
        )

        // Proportional Reading Path Bar
        if (parsedArticle.availableTabs.isNotEmpty()) {
          ProportionalReadingPathBar(
            parsed = parsedArticle,
            selectedTab = selectedTab,
            remainingMinutes = remainingMinutes,
            onSelectTab = { selectedTab = it },
          )
        }

        if (isRecallMode && !isFocusMode) {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .background(activeTierColors.container.copy(alpha = 0.45f))
              .padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text(
              text = "Active Recall: tap [•••] pills (${revealedClozes.size} revealed)",
              style = MaterialTheme.typography.labelMedium,
              color = activeTierColors.onContainer,
            )
            TonalChip(
              text = "Reset",
              modifier = Modifier
                .clip(CircleShape)
                .clickable { revealedClozes = emptySet() },
            )
          }
        }

        if (isSpeakingThis && (!isFocusMode || ttsState.stage == TtsEngineStage.DOWNLOADING_MODEL || ttsState.stage == TtsEngineStage.EXTRACTING_MODEL)) {
          KokoroTtsBanner(
            ttsState = ttsState,
            sectionLabel = selectedTab.shortLabel,
            onPauseOrResume = onPauseOrResumeTts,
            onSkipChunk = onSkipTtsChunk,
            onCycleSpeed = onCycleTtsSpeed,
            onSelectVoice = onSelectTtsVoice,
            onStop = onStopTts,
          )
        }
      }
    },
    floatingActionButton = {
      if (isFocusMode && parsedArticle.sections.isNotEmpty()) {
        FloatingActionButton(
          onClick = { showTocSheet = true },
          containerColor = activeTierColors.container,
          contentColor = activeTierColors.onContainer,
          elevation = FloatingActionButtonDefaults.elevation(defaultElevation = 3.dp),
        ) {
          Icon(Icons.Rounded.List, contentDescription = "Headings")
        }
      }
    },
    bottomBar = {
      if (!isFocusMode) {
        Surface(
          color = MaterialTheme.colorScheme.surfaceContainerLow,
          tonalElevation = 2.dp,
        ) {
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .navigationBarsPadding()
              .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            TonalIconPill(
              icon = Icons.Rounded.List,
              contentDescription = "Side content list",
              onClick = { showTocSheet = true },
            )
            TonalIconPill(
              icon = Icons.Rounded.ContentCopy,
              contentDescription = "Copy text for NotebookLM",
              onClick = { showCopySheet = true },
            )
            if (resources.isNotEmpty()) {
              TonalIconPill(
                icon = Icons.AutoMirrored.Rounded.MenuBook,
                contentDescription = "Reading list",
                onClick = { showResourcesSheet = true },
              )
            }
            TonalIconPill(
              icon = Icons.Rounded.EditNote,
              contentDescription = "Scratchpad notes",
              badgeDotColor = if (scratchpadNote.isNotBlank()) activeTierColors.accent else null,
              onClick = { showNotesSheet = true },
            )
            if (quizCount > 0) {
              TonalIconPill(
                icon = Icons.Rounded.Quiz,
                label = "$quizCount",
                contentDescription = "Open topic quizzes",
                onClick = onOpenQuizzes,
              )
            }
            TactilePillButton(
              text = if (isCompleted) "Done ✓" else "Mark Done",
              icon = Icons.Rounded.Check,
              containerColor =
                if (isCompleted) MaterialTheme.colorScheme.primaryContainer
                else MaterialTheme.colorScheme.primary,
              contentColor =
                if (isCompleted) MaterialTheme.colorScheme.onPrimaryContainer
                else MaterialTheme.colorScheme.onPrimary,
              onClick = onToggleCompleted,
              modifier = Modifier.weight(1f),
            )
          }
        }
      }
    },
  ) { innerPadding ->
    BoxWithConstraints(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding),
    ) {
      val showSideHeadingsRail = maxWidth >= 840.dp

      Row(modifier = Modifier.fillMaxSize()) {
        // Tablet/Foldable Left-Side Headings Rail
        if (showSideHeadingsRail) {
          Column(
            modifier = Modifier
              .width(260.dp)
              .fillMaxHeight()
              .verticalScroll(rememberScrollState())
              .padding(start = 16.dp, end = 8.dp, top = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
          ) {
            Text(
              text = "CONTENTS · ~${parsedArticle.totalMinutes}M",
              style = MaterialTheme.typography.labelSmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            parsedArticle.sections.forEach { sec ->
              val secColors = rememberTierColors(sec.tab)
              Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                  verticalAlignment = Alignment.CenterVertically,
                  horizontalArrangement = Arrangement.spacedBy(6.dp),
                  modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .clickable { jumpToSection(sec.id, sec.tab) }
                    .padding(vertical = 4.dp, horizontal = 6.dp),
                ) {
                  Box(
                    modifier = Modifier
                      .size(7.dp)
                      .clip(CircleShape)
                      .background(secColors.accent),
                  )
                  Text(
                    text = sec.title,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = if (selectedTab == sec.tab || selectedTab == StudyTabId.ALL) secColors.accent else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                  )
                }
                sec.subHeadings.forEach { sub ->
                  Text(
                    text = sub.title,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                      .fillMaxWidth()
                      .clip(RoundedCornerShape(6.dp))
                      .clickable { jumpToSection(sec.id, sec.tab) }
                      .padding(start = 18.dp, end = 6.dp, top = 3.dp, bottom = 3.dp),
                  )
                }
              }
            }
          }
        }

        // Centered Main Prose Column
        Box(
          modifier = Modifier.weight(1f).fillMaxSize(),
          contentAlignment = Alignment.TopCenter,
        ) {
          LazyColumn(
            state = listState,
            modifier = Modifier
              .widthIn(max = if (isFocusMode) 680.dp else 820.dp)
              .fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 20.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            if (!isFocusMode && highlights.isNotEmpty()) {
              item {
                Surface(
                  shape = RoundedCornerShape(18.dp),
                  color = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.45f),
                  modifier = Modifier.fillMaxWidth(),
                ) {
                  Text(
                    text = "${highlights.size} saved highlight(s) · Long-press any paragraph to highlight more",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onTertiaryContainer,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                  )
                }
              }
            }

            items(rows) { row ->
              when (row) {
                is ReaderRow.Intro -> {
                  val mdBlocks = remember(row.markdown) { parseMarkdownBlocks(row.markdown) }
                  Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    mdBlocks.forEach { b ->
                      MarkdownBlockView(
                        block = b,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        onLongPressQuote = { highlightDraft = it },
                      )
                    }
                  }
                }

                is ReaderRow.SectionHeader -> {
                  val tierColors = rememberTierColors(row.tab)
                  Column(
                    modifier = Modifier.padding(top = 10.dp, bottom = 2.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                  ) {
                    TonalChip(
                      text = if (row.tab.isOptional) "${row.tab.shortLabel} · Optional" else row.tab.shortLabel,
                      containerColor = tierColors.container,
                      contentColor = tierColors.onContainer,
                    )
                    Text(
                      text = row.title,
                      style = MaterialTheme.typography.headlineSmall,
                      color = MaterialTheme.colorScheme.onSurface,
                    )
                    HorizontalDivider(color = tierColors.accent.copy(alpha = 0.3f))
                  }
                }

                is ReaderRow.Block -> {
                  val tierColors = rememberTierColors(row.tab)
                  when (val b = row.block) {
                    is SectionBlock.Markdown -> {
                      val mdBlocks = remember(b.markdown) { parseMarkdownBlocks(b.markdown) }
                      Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        mdBlocks.forEach { mdBlock ->
                          MarkdownBlockView(
                            block = mdBlock,
                            bodyFontSize = bodyFontSize,
                            clozeState = clozeState,
                            onLongPressQuote = { highlightDraft = it },
                          )
                        }
                      }
                    }

                    is SectionBlock.SocraticLadder -> {
                      SocraticLadderCard(
                        heading = b.heading,
                        steps = b.steps,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                        containerColor = tierColors.container,
                        onContainerColor = tierColors.onContainer,
                      )
                    }

                    is SectionBlock.ExplainInLayers -> {
                      ExplainInLayersCard(
                        heading = b.heading,
                        layers = b.layers,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                      )
                    }

                    is SectionBlock.Recap -> {
                      RecapCard(
                        heading = b.heading,
                        items = b.items,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                        containerColor = tierColors.container,
                      )
                    }

                    is SectionBlock.JargonTable -> {
                      JargonTableCard(
                        heading = b.heading,
                        rows = b.rows,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                      )
                    }

                    is SectionBlock.InlineQuiz -> {
                      val inlineQuestions = remember(quizzes, b.count) {
                        val fastTrack = quizzes.filter { it.tier == "fast-track" }
                        (if (fastTrack.isNotEmpty()) fastTrack else quizzes).take(b.count)
                      }
                      InlineFastTrackQuizCard(
                        heading = b.heading,
                        questions = inlineQuestions,
                        quizResults = quizResults,
                        onRecordAnswer = onRecordQuizAnswer,
                        bodyFontSize = bodyFontSize,
                        accentColor = tierColors.accent,
                        containerColor = tierColors.container,
                        onContainerColor = tierColors.onContainer,
                      )
                    }

                    is SectionBlock.Calculator -> {
                      ArticleCalculatorCard(
                        calculatorId = b.calculatorId,
                        heading = b.heading,
                        accentColor = tierColors.accent,
                        containerColor = tierColors.container,
                        onContainerColor = tierColors.onContainer,
                      )
                    }

                    is SectionBlock.TimestampedTimeline -> {
                      TimestampedTimelineCard(
                        heading = b.heading,
                        events = b.events,
                        takeawayMarkdown = b.takeawayMarkdown,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                        containerColor = tierColors.container,
                      )
                    }

                    is SectionBlock.InterviewQaGroup -> {
                      InterviewQAGroupCard(
                        items = b.items,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                      )
                    }

                    is SectionBlock.RapidFire -> {
                      RapidFireCard(
                        heading = b.heading,
                        items = b.items,
                        bodyFontSize = bodyFontSize,
                        clozeState = clozeState,
                        accentColor = tierColors.accent,
                      )
                    }
                  }
                }
              }
            }
            if (!isFocusMode && (flashcardCount > 0 || quizCount > 0)) {
              item(key = "topic-practice-footer") {
                Surface(
                  shape = RoundedCornerShape(24.dp),
                  color = MaterialTheme.colorScheme.surfaceContainerLow,
                  modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                ) {
                  Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                  ) {
                    Text(
                      text = "Active Recall & Practice",
                      style = MaterialTheme.typography.titleMedium,
                      color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                      text = "Lock in this topic with spaced-repetition flashcards and production scenario MCQs.",
                      style = MaterialTheme.typography.bodySmall,
                      color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(
                      modifier = Modifier.fillMaxWidth(),
                      horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                      if (flashcardCount > 0) {
                        TactilePillButton(
                          text = "$flashcardCount Flashcards",
                          icon = Icons.Rounded.Style,
                          containerColor = MaterialTheme.colorScheme.primaryContainer,
                          contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                          onClick = onOpenFlashcards,
                          modifier = Modifier.weight(1f),
                        )
                      }
                      if (quizCount > 0) {
                        TactilePillButton(
                          text = "$quizCount MCQs",
                          icon = Icons.Rounded.Quiz,
                          containerColor = MaterialTheme.colorScheme.secondaryContainer,
                          contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                          onClick = onOpenQuizzes,
                          modifier = Modifier.weight(1f),
                        )
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  // Side Content List Bottom Sheet (Grouped by Tier with Blue/Teal/Purple indicators)
  if (showTocSheet) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
      onDismissRequest = { showTocSheet = false },
      sheetState = sheetState,
      shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Text("Side Content List", style = MaterialTheme.typography.headlineSmall)
          TonalChip(text = "~${parsedArticle.totalMinutes} min")
        }
        LazyColumn(modifier = Modifier.height(380.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          items(parsedArticle.sections) { sec ->
            val tierColors = rememberTierColors(sec.tab)
            Surface(
              shape = RoundedCornerShape(18.dp),
              color = MaterialTheme.colorScheme.surfaceContainerLow,
              modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(18.dp))
                .clickable { jumpToSection(sec.id, sec.tab) },
            ) {
              Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                  horizontalArrangement = Arrangement.SpaceBetween,
                  verticalAlignment = Alignment.CenterVertically,
                  modifier = Modifier.fillMaxWidth(),
                ) {
                  Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f).padding(end = 8.dp),
                  ) {
                    Box(
                      modifier = Modifier
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(tierColors.accent),
                    )
                    Text(
                      text = sec.title,
                      style = MaterialTheme.typography.titleMedium,
                      color = MaterialTheme.colorScheme.onSurface,
                    )
                  }
                  TonalChip(
                    text = "${sec.tab.shortLabel} · ${parsedArticle.tierMinutes[sec.tab] ?: sec.minutes}m",
                    containerColor = tierColors.container,
                    contentColor = tierColors.onContainer,
                  )
                }
                if (sec.subHeadings.isNotEmpty()) {
                  Column(
                    modifier = Modifier.padding(start = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                  ) {
                    sec.subHeadings.forEach { sub ->
                      Text(
                        text = "• ${sub.title}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                      )
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  // Curated Reading List Sheet
  if (showResourcesSheet) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
      onDismissRequest = { showResourcesSheet = false },
      sheetState = sheetState,
      shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Text("Curated Reading List", style = MaterialTheme.typography.headlineSmall)
        resources.forEach { res ->
          Surface(
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            modifier = Modifier
              .fillMaxWidth()
              .clip(RoundedCornerShape(20.dp))
              .clickable {
                when {
                  !res.url.isNullOrBlank() -> {
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(res.url)))
                  }
                  !res.href.isNullOrBlank() -> {
                    showResourcesSheet = false
                    onOpenInternalResource(res.href)
                  }
                }
              },
          ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
              Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                TonalChip(text = res.type.uppercase())
                if (!res.url.isNullOrBlank() || !res.href.isNullOrBlank()) {
                  Text("Tap to open", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                }
              }
              Text(res.title, style = MaterialTheme.typography.titleMedium)
              if (res.why.isNotBlank()) {
                Text(res.why, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
              }
            }
          }
        }
      }
    }
  }

  // Scratchpad + Copy Prompt Sheet
  if (showNotesSheet) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var noteDraft by remember(scratchpadNote) { mutableStateOf(scratchpadNote) }

    ModalBottomSheet(
      onDismissRequest = {
        onSaveScratchpad(noteDraft)
        showNotesSheet = false
      },
      sheetState = sheetState,
      shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Text("Scratchpad · $itemId", style = MaterialTheme.typography.headlineSmall)
          TonalIconPill(
            icon = Icons.Rounded.ContentCopy,
            label = "Prompt",
            contentDescription = "Copy Socratic study prompt",
            onClick = {
              clipboard.setText(AnnotatedString(studyPrompt))
              Toast.makeText(context, "Study prompt copied", Toast.LENGTH_SHORT).show()
            },
          )
        }
        OutlinedTextField(
          value = noteDraft,
          onValueChange = { noteDraft = it },
          label = { Text("Interview defense notes & numbers") },
          minLines = 5,
          maxLines = 10,
          shape = RoundedCornerShape(18.dp),
          modifier = Modifier.fillMaxWidth(),
        )
        TactilePillButton(
          text = "Save Note",
          onClick = {
            onSaveScratchpad(noteDraft)
            showNotesSheet = false
          },
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }
  }

  // Copy for NotebookLM Sheet
  if (showCopySheet) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val topicWordCount = remember(markdown) {
      NotebookLmExporter.countWords(NotebookLmExporter.cleanArticleForNotebookLm(markdown))
    }

    ModalBottomSheet(
      onDismissRequest = { showCopySheet = false },
      sheetState = sheetState,
      shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Text("Copy for NotebookLM", style = MaterialTheme.typography.headlineSmall)
        Text(
          text = "Clean markdown ready to paste as a NotebookLM source for podcasts or explainers.",
          style = MaterialTheme.typography.bodyMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        Surface(
          shape = RoundedCornerShape(20.dp),
          color = MaterialTheme.colorScheme.surfaceContainerLow,
          modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable {
              showCopySheet = false
              onCopyTopic()
            },
        ) {
          Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            Icon(
              imageVector = Icons.Rounded.Description,
              contentDescription = null,
              tint = MaterialTheme.colorScheme.primary,
            )
            Column(modifier = Modifier.weight(1f)) {
              Text("Copy This Topic", style = MaterialTheme.typography.titleMedium)
              Text(
                text = "Full cleaned article (~$topicWordCount words) · Paste into NotebookLM",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
        }

        Surface(
          shape = RoundedCornerShape(20.dp),
          color = MaterialTheme.colorScheme.surfaceContainerLow,
          modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable {
              showCopySheet = false
              onCopyModule()
            },
        ) {
          Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            Icon(
              imageVector = Icons.Rounded.AutoStories,
              contentDescription = null,
              tint = MaterialTheme.colorScheme.tertiary,
            )
            Column(modifier = Modifier.weight(1f)) {
              Text("Copy Entire Module", style = MaterialTheme.typography.titleMedium)
              Text(
                text = "${moduleMeta.moduleTitle} (${moduleMeta.itemCount} items) · Paste into NotebookLM",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
        }

        Surface(
          shape = RoundedCornerShape(20.dp),
          color = MaterialTheme.colorScheme.surfaceContainerLow,
          modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable {
              showCopySheet = false
              clipboard.setText(AnnotatedString(studyPrompt))
              Toast.makeText(context, "Socratic study prompt copied", Toast.LENGTH_SHORT).show()
            },
        ) {
          Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            Icon(
              imageVector = Icons.Rounded.Psychology,
              contentDescription = null,
              tint = MaterialTheme.colorScheme.secondary,
            )
            Column(modifier = Modifier.weight(1f)) {
              Text("Copy Socratic Study Prompt", style = MaterialTheme.typography.titleMedium)
              Text(
                text = "Short AI tutor prompt",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
        }
      }
    }
  }

  // Long-Press Highlight Sheet
  selectedGlossaryTerm?.let { entry ->
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
      onDismissRequest = { selectedGlossaryTerm = null },
      sheetState = sheetState,
      shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 22.dp)
          .padding(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        Surface(
          shape = CircleShape,
          color = MaterialTheme.colorScheme.primaryContainer,
        ) {
          Text(
            text = if (entry.isArticleLocal) "Article Jargon" else "AI Systems Glossary",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
          )
        }
        Text(
          text = entry.term,
          style = MaterialTheme.typography.headlineSmall,
          fontWeight = FontWeight.Bold,
          color = MaterialTheme.colorScheme.onSurface,
        )
        if (entry.plain.isNotBlank()) {
          Surface(
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.fillMaxWidth(),
          ) {
            Text(
              text = "Plain English: ${entry.plain}",
              style = MaterialTheme.typography.labelLarge,
              color = MaterialTheme.colorScheme.primary,
              modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            )
          }
        }
        Text(
          text = entry.definition,
          style = MaterialTheme.typography.bodyLarge,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          lineHeight = 24.sp,
        )
      }
    }
  }

  highlightDraft?.let { initialQuote ->
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var quoteText by remember(initialQuote) { mutableStateOf(initialQuote) }
    var quoteNote by remember { mutableStateOf("") }
    var selectedColor by remember { mutableStateOf("emerald") }

    val colorMap = listOf(
      "amber" to Color(0xFFE0A13B),
      "emerald" to Color(0xFF3E8C5C),
      "indigo" to Color(0xFF5668C4),
      "rose" to Color(0xFFC95A6B),
    )

    ModalBottomSheet(
      onDismissRequest = { highlightDraft = null },
      sheetState = sheetState,
      shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .navigationBarsPadding()
          .padding(horizontal = 20.dp)
          .padding(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
      ) {
        Text("Save Highlight", style = MaterialTheme.typography.headlineSmall)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
          colorMap.forEach { (name, color) ->
            Box(
              modifier = Modifier
                .size(34.dp)
                .clip(CircleShape)
                .background(color)
                .clickable { selectedColor = name },
              contentAlignment = Alignment.Center,
            ) {
              if (selectedColor == name) {
                Icon(
                  imageVector = Icons.Rounded.Check,
                  contentDescription = name,
                  tint = Color.White,
                  modifier = Modifier.size(18.dp),
                )
              }
            }
          }
        }
        OutlinedTextField(
          value = quoteText,
          onValueChange = { quoteText = it },
          label = { Text("Highlighted text") },
          minLines = 3,
          maxLines = 6,
          shape = RoundedCornerShape(18.dp),
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = quoteNote,
          onValueChange = { quoteNote = it },
          label = { Text("Personal note (optional)") },
          singleLine = true,
          shape = RoundedCornerShape(18.dp),
          modifier = Modifier.fillMaxWidth(),
        )
        TactilePillButton(
          text = "Save Highlight",
          enabled = quoteText.isNotBlank(),
          onClick = {
            onAddHighlight(quoteText, selectedColor, quoteNote)
            highlightDraft = null
          },
          modifier = Modifier.fillMaxWidth(),
        )
      }
    }
  }

  if (showAppearanceSheet) {
    ReaderAppearanceSheet(
      prefs = userPrefs,
      onSetThemeMode = onSetThemeMode,
      onSetReaderFont = onSetReaderFont,
      onSetFontSizeSp = onSetFontSizeSp,
      onSetLineSpacing = onSetLineSpacing,
      onSetTextAlign = onSetTextAlign,
      onSetFontWeight = onSetFontWeight,
      onSetWarmthLevel = onSetWarmthLevel,
      onSetDimmerLevel = onSetDimmerLevel,
      onSetBionicReading = onSetBionicReading,
      onSetKeepScreenOn = onSetKeepScreenOn,
      onApplyBookLook = onApplyBookLook,
      onResetTypography = onResetTypography,
      onDismiss = { showAppearanceSheet = false },
    )
  }
  } // end CompositionLocalProvider
}

@Composable
private fun ProportionalReadingPathBar(
  parsed: ParsedArticle,
  selectedTab: StudyTabId,
  remainingMinutes: Int? = null,
  onSelectTab: (StudyTabId) -> Unit,
) {
  val tabs = parsed.availableTabs
  if (tabs.isEmpty()) return

  Column(
    modifier = Modifier
      .fillMaxWidth()
      .padding(horizontal = 14.dp, vertical = 8.dp),
    verticalArrangement = Arrangement.spacedBy(6.dp),
  ) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      val etaSuffix = when (remainingMinutes) {
        null -> ""
        0 -> " · Done"
        else -> " · ~${remainingMinutes}m left"
      }
      Text(
        text = "Reading Path · ~${parsed.totalMinutes} min$etaSuffix",
        fontFamily = FontFamily.Monospace,
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      if (tabs.size > 1) {
        val allSelected = selectedTab == StudyTabId.ALL
        Surface(
          shape = CircleShape,
          color = if (allSelected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.surfaceContainerHigh,
          modifier = Modifier
            .clip(CircleShape)
            .clickable { onSelectTab(StudyTabId.ALL) },
        ) {
          Text(
            text = "Full View",
            style = MaterialTheme.typography.labelSmall,
            color = if (allSelected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
          )
        }
      }
    }

    // Proportional colored timeline bar matching exact minute ratios
    Row(
      modifier = Modifier
        .fillMaxWidth()
        .height(5.dp)
        .clip(CircleShape),
      horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
      tabs.forEach { tab ->
        val mins = (parsed.tierMinutes[tab] ?: tab.defaultMinutes).coerceAtLeast(1)
        val tierColors = rememberTierColors(tab)
        val active = selectedTab == tab || selectedTab == StudyTabId.ALL
        Box(
          modifier = Modifier
            .weight(mins.toFloat())
            .fillMaxHeight()
            .background(tierColors.accent.copy(alpha = if (active) 1f else 0.28f)),
        )
      }
    }

    // Proportional clickable tier segments
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      tabs.forEach { tab ->
        val mins = (parsed.tierMinutes[tab] ?: tab.defaultMinutes).coerceAtLeast(1)
        val tierColors = rememberTierColors(tab)
        val selected = selectedTab == tab
        Surface(
          shape = RoundedCornerShape(12.dp),
          color = if (selected) tierColors.accent else tierColors.container.copy(alpha = 0.55f),
          modifier = Modifier
            .weight(mins.toFloat().coerceAtLeast(5f))
            .clip(RoundedCornerShape(12.dp))
            .clickable { onSelectTab(tab) },
        ) {
          Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(1.dp),
          ) {
            Text(
              text = tab.shortLabel,
              style = MaterialTheme.typography.labelSmall,
              fontWeight = FontWeight.Bold,
              color = if (selected) Color.White else tierColors.onContainer,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
            Text(
              text = "~${mins}m" + if (tab.isOptional) " opt" else "",
              fontFamily = FontFamily.Monospace,
              style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
              color = if (selected) Color.White.copy(alpha = 0.85f) else tierColors.onContainer.copy(alpha = 0.8f),
              maxLines = 1,
            )
          }
        }
      }
    }
  }
}
