package dev.lakshya.aisysdesign.data

import kotlin.math.max
import kotlin.math.roundToInt

enum class StudyTabId(
  val shortLabel: String,
  val fullLabel: String,
  val isOptional: Boolean = false,
  val defaultMinutes: Int = 10,
) {
  FAST_TRACK("Fast Track", "Fast Track", isOptional = false, defaultMinutes = 10),
  DEEP_DIVE("Deep Dive", "Deep Dive", isOptional = true, defaultMinutes = 16),
  INTERVIEW("Interview", "Interview Mode", isOptional = true, defaultMinutes = 7),
  ALL("Full View", "Full View", isOptional = false, defaultMinutes = 0),
}

data class ArticleSubHeading(
  val id: String,
  val title: String,
)

data class ArticleSection(
  val id: String,
  val title: String,
  val markdown: String,
  val tab: StudyTabId,
  val subHeadings: List<ArticleSubHeading>,
  val minutes: Int = 1,
)

data class ParsedArticle(
  val introMarkdown: String,
  val sections: List<ArticleSection>,
  val availableTabs: List<StudyTabId>,
  val tierMinutes: Map<StudyTabId, Int>,
  val totalMinutes: Int,
)

data class SocraticStep(
  val question: String,
  val answerMarkdown: String,
)

data class ExplainLayer(
  val label: String,
  val shortLabel: String,
  val bodyMarkdown: String,
)

data class TimelineEvent(
  val time: String,
  val bodyMarkdown: String,
)

data class InterviewQAItem(
  val id: String,
  val title: String,
  val bodyMarkdown: String,
)

data class RapidFireItem(
  val prompt: String,
  val answer: String,
)

sealed interface SectionBlock {
  data class Markdown(val markdown: String) : SectionBlock
  data class SocraticLadder(
    val id: String,
    val heading: String,
    val steps: List<SocraticStep>,
  ) : SectionBlock
  data class ExplainInLayers(
    val id: String,
    val heading: String,
    val layers: List<ExplainLayer>,
  ) : SectionBlock
  data class TimestampedTimeline(
    val id: String,
    val heading: String,
    val events: List<TimelineEvent>,
    val takeawayMarkdown: String? = null,
  ) : SectionBlock
  data class Recap(
    val id: String,
    val heading: String,
    val items: List<String>,
  ) : SectionBlock
  data class JargonTable(
    val id: String,
    val heading: String,
    val headers: List<String>,
    val rows: List<List<String>>,
  ) : SectionBlock
  data class InlineQuiz(
    val id: String,
    val heading: String,
    val count: Int,
  ) : SectionBlock
  data class Calculator(
    val id: String,
    val heading: String,
    val calculatorId: String,
  ) : SectionBlock
  data class InterviewQaGroup(val items: List<InterviewQAItem>) : SectionBlock
  data class RapidFire(
    val id: String,
    val heading: String,
    val items: List<RapidFireItem>,
  ) : SectionBlock
}

object StudyArticleParser {
  private val fenceRegex = Regex("^\\s*(```|~~~)")
  private val h1Regex = Regex("^#\\s+")
  private val h2Regex = Regex("^##\\s+(.+)$")
  private val h3Regex = Regex("^###\\s+(.+)$")
  private val trailingRuleRegex = Regex("(?:\\r?\\n\\s*---\\s*)+$")
  private val nonSlugRegex = Regex("[^\\w\\s-]")
  private val spaceRegex = Regex("\\s+")

  private val explicitTier1Regex = Regex("\\btier\\s*1\\b|fast[-\\s]?track", RegexOption.IGNORE_CASE)
  private val explicitTier2Regex = Regex("\\btier\\s*2\\b", RegexOption.IGNORE_CASE)
  private val explicitTier3Regex = Regex("\\btier\\s*3\\b", RegexOption.IGNORE_CASE)

  private val interviewTabRegex = Regex(
    "interview\\s*(question|mode|prep|drill|probe|answer)|common\\s*interview|rapid\\s*fire|quick\\s*recall|canonical\\s*problems|deliverable|socratic\\s*study\\s*prompt|\\bsection\\s*[fg]\\b|\\bpart\\s*8\\b",
    RegexOption.IGNORE_CASE,
  )
  private val deepDiveTabRegex = Regex(
    "deep[-\\s]?dive|failure|production\\s*ai|resume|\\bcode\\b|\\bmechanics\\b|\\bsection\\s*e\\b|\\bpart\\s*[67]\\b",
    RegexOption.IGNORE_CASE,
  )
  private val fastTrackLegacyRegex = Regex(
    "build\\s*it\\s*from\\s*zero|first\\s*principles|analogies|quick\\s*summary|topics\\s*to\\s*cover|why\\s*do\\s*we\\s*copy|jargon\\s*translated|\\bsection\\s*[abcd]\\b|\\bpart\\s*[12345]\\b|capacity|visual|blueprint|architecture|diagram|comparison|trade[-\\s]?off|decision|choose\\s*your|topologies|synchronous|consistency|\\bcap\\b|pacelc|consistent\\s*hashing|row[-\\s]?oriented|b-tree|how\\s*databases",
    RegexOption.IGNORE_CASE,
  )

  private val fencedBlockRegex = Regex("```([a-z0-9_-]*)\\r?\\n[\\s\\S]*?```", RegexOption.IGNORE_CASE)
  private val tableDetectRegex = Regex("^\\|.+\\|\\s*\\r?\\n\\|[\\s:|-]+\\|", RegexOption.MULTILINE)
  private val socraticQRegex = Regex("^\\*\\*🤔\\s*(.+?)\\*\\*\\s*$")
  private val layerItemRegex = Regex("^-\\s+\\*\\*([^*:]+):?\\*\\*:?\\s*(.*)$")
  private val timelineItemRegex = Regex("^-\\s+`([^`]+)`\\s*[—–-]\\s*(.+)$")
  private val recapItemRegex = Regex("^(?:-|\\d+\\.)\\s+(.+)$")
  private val quizCheckBlockRegex = Regex("```quiz-check\\r?\\n([\\s\\S]*?)```", RegexOption.IGNORE_CASE)
  private val calcBlockRegex = Regex("```calculator\\r?\\n([\\s\\S]*?)```", RegexOption.IGNORE_CASE)
  private val rapidFireQRegex = Regex("^-\\s+\\*\\*Q:\\s*(.+?)\\*\\*\\s*(.*)$", RegexOption.IGNORE_CASE)
  private val rapidFireARegex = Regex("^\\s*-\\s+\\*\\*A:\\*\\*\\s*(.+)$", RegexOption.IGNORE_CASE)
  private val singleBulletRegex = Regex("^-\\s+(.+)$")
  private val interviewQaHeadingRegex = Regex("^(Q\\d+|Question\\s*\\d+)\\s*[:.—–-]", RegexOption.IGNORE_CASE)

  fun slugifyHeading(text: String): String {
    return text.lowercase()
      .replace(nonSlugRegex, "")
      .replace(spaceRegex, "-")
  }

  private fun stripTrailingRule(md: String): String {
    return md.replace(trailingRuleRegex, "").trim()
  }

  private fun countReadableWords(md: String): Int {
    val clean = md
      .replace(Regex("```[\\s\\S]*?```"), " ")
      .replace(Regex("(?m)^#{1,6}\\s+"), "")
      .replace(Regex("`([^`]+)`"), "$1")
      .replace(Regex("\\[([^\\]]+)]\\([^)]+\\)"), "$1")
      .replace(Regex("[*_~>|]"), " ")
      .replace(Regex("\\s+"), " ")
      .trim()
    if (clean.isEmpty()) return 0
    return clean.split(Regex("\\s+")).count { it.isNotEmpty() }
  }

  private fun estimateSectionMinutes(markdown: String, tab: StudyTabId): Int {
    val words = countReadableWords(markdown)
    var codeBlocks = 0
    var mermaidBlocks = 0
    var calcBlocks = 0
    var quizBlocks = 0

    for (m in fencedBlockRegex.findAll(markdown)) {
      when (m.groupValues[1].lowercase()) {
        "mermaid" -> mermaidBlocks++
        "calculator" -> calcBlocks++
        "quiz-check" -> quizBlocks++
        else -> codeBlocks++
      }
    }

    val tableCount = tableDetectRegex.findAll(markdown).count()
    val wpm = when (tab) {
      StudyTabId.DEEP_DIVE -> 130.0
      StudyTabId.INTERVIEW -> 160.0
      else -> 220.0
    }
    val qaBonus = if (tab == StudyTabId.INTERVIEW) {
      Regex("(?m)^###\\s+Q\\d+\\s*:").findAll(markdown).count() * 0.75
    } else 0.0
    val rapidFireBonus = if (Regex("###\\s+60-Second\\s+Rapid\\s+Fire", RegexOption.IGNORE_CASE).containsMatchIn(markdown)) 1.0 else 0.0

    val mins = (
      words / wpm +
        codeBlocks * 3.0 +
        mermaidBlocks * 1.0 +
        calcBlocks * 3.0 +
        quizBlocks * 1.5 +
        tableCount * 1.0 +
        qaBonus +
        rapidFireBonus
      ).roundToInt()

    return max(1, mins)
  }

  private fun classifyHeading(rawHeading: String, index: Int, total: Int): StudyTabId {
    if (explicitTier1Regex.containsMatchIn(rawHeading)) return StudyTabId.FAST_TRACK
    if (explicitTier2Regex.containsMatchIn(rawHeading)) return StudyTabId.DEEP_DIVE
    if (explicitTier3Regex.containsMatchIn(rawHeading)) return StudyTabId.INTERVIEW

    if (fastTrackLegacyRegex.containsMatchIn(rawHeading)) return StudyTabId.FAST_TRACK
    if (interviewTabRegex.containsMatchIn(rawHeading)) return StudyTabId.INTERVIEW
    if (deepDiveTabRegex.containsMatchIn(rawHeading)) return StudyTabId.DEEP_DIVE
    if (index < (total + 1) / 2) return StudyTabId.FAST_TRACK
    return StudyTabId.DEEP_DIVE
  }

  private fun extractSubHeadings(markdown: String): List<ArticleSubHeading> {
    val result = mutableListOf<ArticleSubHeading>()
    var inFence = false
    for (line in markdown.lines()) {
      if (fenceRegex.containsMatchIn(line)) {
        inFence = !inFence
        continue
      }
      if (inFence) continue
      val m = h3Regex.find(line)
      if (m != null) {
        val title = m.groupValues[1].trim()
        result += ArticleSubHeading(slugifyHeading(title), title)
      }
    }
    return result
  }

  fun parseStudyArticle(content: String): ParsedArticle {
    val lines = content.replace("\r\n", "\n").split("\n")
    var startIdx = 0
    while (startIdx < lines.size && lines[startIdx].isBlank()) startIdx++
    if (startIdx < lines.size && h1Regex.containsMatchIn(lines[startIdx])) startIdx++

    val introLines = mutableListOf<String>()
    val rawSections = mutableListOf<Pair<String, MutableList<String>>>()
    var currentSection: Pair<String, MutableList<String>>? = null
    var inFence = false

    for (i in startIdx until lines.size) {
      val line = lines[i]
      if (fenceRegex.containsMatchIn(line)) inFence = !inFence
      if (!inFence) {
        val h2 = h2Regex.find(line)
        if (h2 != null) {
          currentSection?.let { rawSections += it }
          currentSection = h2.groupValues[1].trim() to mutableListOf()
          continue
        }
      }
      if (currentSection != null) currentSection.second += line else introLines += line
    }
    currentSection?.let { rawSections += it }

    val introMarkdown = stripTrailingRule(introLines.joinToString("\n"))

    val sections = rawSections.mapIndexed { idx, (title, secLines) ->
      val md = stripTrailingRule(secLines.joinToString("\n"))
      val tab = classifyHeading(title, idx, rawSections.size)
      ArticleSection(
        id = slugifyHeading(title),
        title = title,
        markdown = md,
        tab = tab,
        subHeadings = extractSubHeadings(md),
        minutes = estimateSectionMinutes(md, tab),
      )
    }

    val presentTabs = sections.map { it.tab }.toSet()
    val coreOrder = listOf(StudyTabId.FAST_TRACK, StudyTabId.DEEP_DIVE, StudyTabId.INTERVIEW)
    val availableTabs = coreOrder.filter { it in presentTabs }

    val tierMinutes = mutableMapOf(
      StudyTabId.FAST_TRACK to 0,
      StudyTabId.DEEP_DIVE to 0,
      StudyTabId.INTERVIEW to 0,
    )
    sections.forEach { sec ->
      tierMinutes[sec.tab] = (tierMinutes[sec.tab] ?: 0) + sec.minutes
    }
    if (introMarkdown.isNotBlank() && (tierMinutes[StudyTabId.FAST_TRACK] ?: 0) > 0) {
      tierMinutes[StudyTabId.FAST_TRACK] =
        (tierMinutes[StudyTabId.FAST_TRACK] ?: 0) + (countReadableWords(introMarkdown) / 220.0).roundToInt()
    }
    val totalMinutes = tierMinutes.values.sum()

    return ParsedArticle(
      introMarkdown = introMarkdown,
      sections = sections,
      availableTabs = availableTabs,
      tierMinutes = tierMinutes,
      totalMinutes = totalMinutes,
    )
  }

  private fun splitByH3(markdown: String): List<Pair<String?, String>> {
    val parts = mutableListOf<Pair<String?, MutableList<String>>>()
    var currentHeading: String? = null
    var currentLines = mutableListOf<String>()
    var inFence = false

    for (line in markdown.lines()) {
      if (fenceRegex.containsMatchIn(line)) inFence = !inFence
      if (!inFence) {
        val m = h3Regex.find(line)
        if (m != null) {
          if (currentHeading != null || currentLines.joinToString("\n").isNotBlank()) {
            parts += currentHeading to currentLines
          }
          currentHeading = m.groupValues[1].trim()
          currentLines = mutableListOf()
          continue
        }
      }
      currentLines += line
    }
    if (currentHeading != null || currentLines.joinToString("\n").isNotBlank()) {
      parts += currentHeading to currentLines
    }
    return parts.map { (h, ls) -> h to ls.joinToString("\n").trim() }
  }

  private fun tryParseSocraticLadder(heading: String, body: String): List<SocraticStep>? {
    if (!heading.contains("socratic", ignoreCase = true) || !heading.contains("ladder", ignoreCase = true)) {
      return null
    }
    val steps = mutableListOf<SocraticStep>()
    var currentQ: String? = null
    val answerLines = mutableListOf<String>()

    for (line in body.lines()) {
      val m = socraticQRegex.find(line)
      if (m != null) {
        currentQ?.let { steps += SocraticStep(it, answerLines.joinToString("\n").trim()) }
        currentQ = m.groupValues[1].trim()
        answerLines.clear()
      } else if (currentQ != null) {
        answerLines += line
      }
    }
    currentQ?.let { steps += SocraticStep(it, answerLines.joinToString("\n").trim()) }
    return steps.takeIf { it.size >= 2 }
  }

  private fun shortenLayerLabel(label: String): String {
    val lower = label.lowercase()
    return when {
      "12-year" in lower -> "12-Year-Old"
      "non-backend" in lower || "non-tech" in lower -> "Non-Backend"
      "engineer" in lower -> "Engineer"
      else -> label.replace(Regex("\\s*\\([^)]*\\)"), "").trim().ifEmpty { label }
    }
  }

  private fun tryParseExplainInLayers(heading: String, body: String): List<ExplainLayer>? {
    if (!Regex("explain\\s*it\\s*in\\s*layers", RegexOption.IGNORE_CASE).containsMatchIn(heading)) {
      return null
    }
    val layers = mutableListOf<ExplainLayer>()
    var currentLabel: String? = null
    val currentLines = mutableListOf<String>()

    for (line in body.lines()) {
      val m = layerItemRegex.find(line)
      if (m != null) {
        currentLabel?.let { lbl ->
          layers += ExplainLayer(lbl, shortenLayerLabel(lbl), currentLines.joinToString("\n").trim())
        }
        currentLabel = m.groupValues[1].trim().removeSuffix(":")
        currentLines.clear()
        val first = m.groupValues[2].trim()
        if (first.isNotEmpty()) currentLines += first
      } else if (currentLabel != null && line.isNotBlank()) {
        currentLines += line.trim()
      }
    }
    currentLabel?.let { lbl ->
      layers += ExplainLayer(lbl, shortenLayerLabel(lbl), currentLines.joinToString("\n").trim())
    }
    return layers.takeIf { it.size >= 2 }
  }

  private fun tryParseTimestampedStory(
    heading: String,
    body: String,
  ): Pair<List<TimelineEvent>, String?>? {
    if (!Regex("timestamped|alice\\s*&\\s*bob", RegexOption.IGNORE_CASE).containsMatchIn(heading)) {
      return null
    }
    val events = mutableListOf<TimelineEvent>()
    val trailing = mutableListOf<String>()
    for (line in body.lines()) {
      if (line.isBlank()) continue
      val m = timelineItemRegex.find(line)
      if (m != null) {
        events += TimelineEvent(m.groupValues[1].trim(), m.groupValues[2].trim())
      } else if (events.isNotEmpty()) {
        trailing += line
      } else {
        return null
      }
    }
    if (events.size < 2) return null
    val takeaway = trailing.joinToString("\n").trim().takeIf { it.isNotEmpty() }
    return events to takeaway
  }

  private fun tryParseRecap(heading: String, body: String): List<String>? {
    if (!Regex("3-point\\s*recap|\\brecap\\b", RegexOption.IGNORE_CASE).containsMatchIn(heading)) {
      return null
    }
    val items = body.lines().mapNotNull { line ->
      recapItemRegex.find(line.trim())?.groupValues?.get(1)?.trim()
    }
    return items.takeIf { it.size >= 2 }
  }

  private fun tryParseJargonTable(heading: String, body: String): Pair<List<String>, List<List<String>>>? {
    if (!Regex("jargon\\s*table", RegexOption.IGNORE_CASE).containsMatchIn(heading)) {
      return null
    }
    val tableLines = body.lines().map { it.trim() }.filter { it.startsWith("|") }
    if (tableLines.size < 3) return null
    fun splitRow(row: String): List<String> =
      row.trim('|').split("|").map { it.trim() }

    val headers = splitRow(tableLines[0])
    val rows = tableLines.drop(2).map(::splitRow)
    return if (rows.isNotEmpty()) headers to rows else null
  }

  private fun tryParseInlineQuiz(heading: String, body: String): Int? {
    val m = quizCheckBlockRegex.find(body)
    if (m == null && !Regex("quick\\s*check", RegexOption.IGNORE_CASE).containsMatchIn(heading)) {
      return null
    }
    if (m == null) return 2
    val countMatch = Regex("count\\s*:\\s*(\\d+)", RegexOption.IGNORE_CASE).find(m.groupValues[1])
    return countMatch?.groupValues?.get(1)?.toIntOrNull() ?: 2
  }

  private fun tryParseCalculator(body: String): String? {
    val m = calcBlockRegex.find(body) ?: return null
    val raw = m.groupValues[1].trim()
    val idMatch = Regex("id\\s*:\\s*([a-z0-9_-]+)", RegexOption.IGNORE_CASE).find(raw)
    return (idMatch?.groupValues?.get(1) ?: raw.split(Regex("\\s+")).firstOrNull())?.takeIf { it.isNotBlank() }
  }

  private fun tryParseRapidFire(heading: String, body: String): List<RapidFireItem>? {
    if (!Regex("rapid\\s*fire", RegexOption.IGNORE_CASE).containsMatchIn(heading)) {
      return null
    }
    val items = mutableListOf<RapidFireItem>()
    var currentPrompt: String? = null
    val answerLines = mutableListOf<String>()

    for (line in body.lines()) {
      val qm = rapidFireQRegex.find(line)
      if (qm != null) {
        currentPrompt?.let { items += RapidFireItem(it, answerLines.joinToString(" ").trim()) }
        currentPrompt = qm.groupValues[1].trim()
        answerLines.clear()
        val rest = qm.groupValues[2].trim()
        if (rest.isNotEmpty()) answerLines += rest
        continue
      }
      val am = rapidFireARegex.find(line)
      if (am != null && currentPrompt != null) {
        answerLines += am.groupValues[1].trim()
        continue
      }
      val sb = singleBulletRegex.find(line)
      if (sb != null && currentPrompt == null) {
        val raw = sb.groupValues[1].trim()
        val parts = raw.split(Regex("\\s+[—–]\\s+"))
        if (parts.size >= 2) {
          items += RapidFireItem(
            prompt = parts[0].replace("**", "").trim(),
            answer = parts.drop(1).joinToString(" — ").trim(),
          )
        }
      } else if (currentPrompt != null && line.isNotBlank()) {
        answerLines += line.trim()
      }
    }
    currentPrompt?.let { items += RapidFireItem(it, answerLines.joinToString(" ").trim()) }
    return items.takeIf { it.size >= 2 }
  }

  fun parseSectionBlocks(section: ArticleSection): List<SectionBlock> {
    val parts = splitByH3(section.markdown)
    val blocks = mutableListOf<SectionBlock>()
    val pendingQA = mutableListOf<InterviewQAItem>()

    fun flushQA() {
      if (pendingQA.isNotEmpty()) {
        blocks += SectionBlock.InterviewQaGroup(pendingQA.toList())
        pendingQA.clear()
      }
    }

    for ((heading, body) in parts) {
      if (heading == null) {
        flushQA()
        if (body.isNotBlank()) blocks += SectionBlock.Markdown(body)
        continue
      }

      tryParseSocraticLadder(heading, body)?.let { steps ->
        flushQA()
        blocks += SectionBlock.SocraticLadder(slugifyHeading(heading), heading, steps)
        continue
      }

      tryParseExplainInLayers(heading, body)?.let { layers ->
        flushQA()
        blocks += SectionBlock.ExplainInLayers(slugifyHeading(heading), heading, layers)
        continue
      }

      tryParseTimestampedStory(heading, body)?.let { (events, takeaway) ->
        flushQA()
        blocks += SectionBlock.TimestampedTimeline(slugifyHeading(heading), heading, events, takeaway)
        continue
      }

      tryParseRecap(heading, body)?.let { items ->
        flushQA()
        blocks += SectionBlock.Recap(slugifyHeading(heading), heading, items)
        continue
      }

      tryParseJargonTable(heading, body)?.let { (headers, rows) ->
        flushQA()
        blocks += SectionBlock.JargonTable(slugifyHeading(heading), heading, headers, rows)
        continue
      }

      tryParseInlineQuiz(heading, body)?.let { count ->
        flushQA()
        blocks += SectionBlock.InlineQuiz(slugifyHeading(heading), heading, count)
        continue
      }

      tryParseCalculator(body)?.let { calcId ->
        flushQA()
        blocks += SectionBlock.Calculator(slugifyHeading(heading), heading, calcId)
        continue
      }

      tryParseRapidFire(heading, body)?.let { items ->
        flushQA()
        blocks += SectionBlock.RapidFire(slugifyHeading(heading), heading, items)
        continue
      }

      if (section.tab == StudyTabId.INTERVIEW &&
        interviewQaHeadingRegex.containsMatchIn(heading) &&
        body.isNotBlank()
      ) {
        pendingQA += InterviewQAItem(slugifyHeading(heading), heading, body)
        continue
      }

      flushQA()
      blocks += SectionBlock.Markdown("### $heading\n\n$body".trim())
    }

    flushQA()
    return blocks
  }

  private fun convertTablesToSpeech(md: String): String {
    val lines = md.lines()
    val out = mutableListOf<String>()
    val sepRegex = Regex("^\\|?\\s*:?-{2,}:?(?:\\s*\\|\\s*:?-{2,}:?)+\\s*\\|?$")

    fun parseRow(line: String): List<String> =
      line.trim().removePrefix("|").removeSuffix("|").split("|").map { it.trim() }

    var i = 0
    while (i < lines.size) {
      val line = lines[i]
      if (line.trim().startsWith("|") && i + 1 < lines.size && sepRegex.matches(lines[i + 1].trim())) {
        val headers = parseRow(line)
        i += 2
        while (i < lines.size && lines[i].trim().startsWith("|")) {
          val cells = parseRow(lines[i])
          val rowSpeech = buildList {
            cells.forEachIndexed { idx, cell ->
              if (cell.isNotEmpty()) {
                val h = headers.getOrNull(idx).orEmpty()
                if (idx == 0) add("$cell:")
                else if (h.isNotEmpty()) add("$h is $cell.")
                else add("$cell.")
              }
            }
          }.joinToString(" ")
          if (rowSpeech.isNotBlank()) out += rowSpeech
          i++
        }
        continue
      }
      out += line
      i++
    }
    return out.joinToString("\n")
  }

  fun stripMarkdownForSpeech(markdown: String): String {
    if (markdown.isBlank()) return ""
    var text = markdown
    // Strip Mermaid diagrams, calculator blocks, quiz-check markers, and code blocks cleanly
    text = text.replace(Regex("(?i)```(?:mermaid|calculator|quiz-check)\\b[\\s\\S]*?```"), "\n")
    text = text.replace(Regex("```[\\s\\S]*?```"), "\n")
    text = text.replace(Regex("~~~[\\s\\S]*?~~~"), "\n")
    text = convertTablesToSpeech(text)

    text = text.replace(Regex("(?m)^#{1,6}\\s+(.+?)\\s*$")) { m ->
      val cleanHeading = m.groupValues[1].trimEnd('.', '?', '!', ':', ';').trim()
      "\n$cleanHeading.\n"
    }
    text = text.replace(Regex("(?m)^\\s*---+\\s*$"), "\n")
    text = text.replace(Regex("(?m)^\\s*[-*+]\\s+\\[[ xX]]\\s+"), "")
    text = text.replace(Regex("(?m)^>\\s*"), "")
    text = text.replace(Regex("(?m)^\\s*(?:[-*+]|\\d+\\.)\\s+"), "")
    text = text.replace(Regex("!\\[([^\\]]*)]\\([^)]+\\)"), "$1")
    text = text.replace(Regex("\\[([^\\]]+)]\\([^)]+\\)"), "$1")

    // Pronounce common system-design symbols naturally
    text = text.replace(Regex("\\s*(?:-->|->|=>|→)\\s*"), " to ")
    text = text.replace(Regex("\\s*↔\\s*"), " and ")
    text = text.replace(Regex("~(?=\\d)"), "about ")
    text = text.replace(Regex("(^|\\s)<(?=\\s*\\d)"), "$1under ")
    text = text.replace(Regex("(^|\\s)>(?=\\s*\\d)"), "$1over ")
    text = text.replace(Regex("\\b(\\d+)\\s*ms\\b"), "$1 milliseconds")

    text = text.replace(Regex("\\*\\*([^*]+)\\*\\*"), "$1")
    text = text.replace(Regex("__([^_]+)__"), "$1")
    text = text.replace(Regex("`([^`]+)`"), "$1")
    text = text.replace(Regex("\\*([^*]+)\\*"), "$1")
    text = text.replace(Regex("[\\x{1F300}-\\x{1FAFF}\\x{2600}-\\x{27BF}]"), " ")
    text = text.lines()
      .map { it.replace(Regex("\\s+"), " ").trim() }
      .filter { it.isNotEmpty() }
      .joinToString("\n")
    return text.trim()
  }
}
