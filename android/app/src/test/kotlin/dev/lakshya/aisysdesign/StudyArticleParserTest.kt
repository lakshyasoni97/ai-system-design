package dev.lakshya.aisysdesign

import dev.lakshya.aisysdesign.data.SectionBlock
import dev.lakshya.aisysdesign.data.StudyArticleParser
import dev.lakshya.aisysdesign.data.StudyTabId
import dev.lakshya.aisysdesign.data.StudyTtsController
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class StudyArticleParserTest {

  private fun readContentFile(relPath: String): String {
    val candidates = listOf(
      File("src/main/assets/content/$relPath"),
      File("app/src/main/assets/content/$relPath"),
      File("../src/content/$relPath"),
      File("../../src/content/$relPath"),
    )
    val file = candidates.firstOrNull { it.exists() }
      ?: error("Could not locate $relPath from ${File(".").absolutePath}")
    return file.readText()
  }

  @Test
  fun parsesFundamentalsIntoTabsAndMicroBlocks() {
    (1..8).forEach { idx ->
      val name = "fundamentals/fund-0$idx.md"
      val article = StudyArticleParser.parseStudyArticle(readContentFile(name))
      assertTrue("Expected sections in $name", article.sections.isNotEmpty())
      assertTrue("Expected multiple study tabs in $name", article.availableTabs.size >= 2)
      assertTrue("Expected positive reading time in $name", article.totalMinutes > 0)
      val allBlocks = article.sections.flatMap { StudyArticleParser.parseSectionBlocks(it) }
      assertTrue("Expected parsed blocks in $name", allBlocks.isNotEmpty())
    }

    val fund01 = StudyArticleParser.parseStudyArticle(readContentFile("fundamentals/fund-01.md"))
    val blocks01 = fund01.sections.flatMap { StudyArticleParser.parseSectionBlocks(it) }
    assertTrue(blocks01.any { it is SectionBlock.SocraticLadder || it is SectionBlock.ExplainInLayers || it is SectionBlock.InterviewQaGroup })
  }

  @Test
  fun parsesPilotsIntoThreeTiersWithNewMicroBlocks() {
    val pilots = listOf(
      "fundamentals/fund-06.md",
      "fundamentals/fund-07.md",
      "sessions/session-21.md",
    )
    pilots.forEach { path ->
      val parsed = StudyArticleParser.parseStudyArticle(readContentFile(path))
      assertTrue("Expected 3 tabs for $path", parsed.availableTabs == listOf(StudyTabId.FAST_TRACK, StudyTabId.DEEP_DIVE, StudyTabId.INTERVIEW))
      assertTrue("Expected non-zero tier minutes for $path", parsed.tierMinutes.values.all { it > 0 })
      val blocks = parsed.sections.flatMap { StudyArticleParser.parseSectionBlocks(it) }
      assertTrue("Expected Recap block in $path", blocks.any { it is SectionBlock.Recap })
      assertTrue("Expected JargonTable block in $path", blocks.any { it is SectionBlock.JargonTable })
      assertTrue("Expected InlineQuiz block in $path", blocks.any { it is SectionBlock.InlineQuiz })
      assertTrue("Expected Calculator block in $path", blocks.any { it is SectionBlock.Calculator })
      assertTrue("Expected RapidFire block in $path", blocks.any { it is SectionBlock.RapidFire })
      assertTrue("Expected InterviewQaGroup block in $path", blocks.any { it is SectionBlock.InterviewQaGroup })
    }
  }

  @Test
  fun enforcesMonotonicTierOrderAcrossAllArticles() {
    val tierOrder = mapOf(
      StudyTabId.FAST_TRACK to 1,
      StudyTabId.DEEP_DIVE to 2,
      StudyTabId.INTERVIEW to 3,
    )
    val allPaths = (1..8).map { "fundamentals/fund-${it.toString().padStart(2, '0')}.md" } +
      (1..31).map { "sessions/session-${it.toString().padStart(2, '0')}.md" }

    allPaths.forEach { relPath ->
      val parsed = StudyArticleParser.parseStudyArticle(readContentFile(relPath))
      var prevOrder = 0
      parsed.sections.forEach { sec ->
        val currentOrder = tierOrder[sec.tab] ?: 0
        assertTrue(
          "Out-of-order section '${sec.title}' (${sec.tab}) in $relPath",
          currentOrder >= prevOrder,
        )
        prevOrder = currentOrder
      }
    }
  }

  @Test
  fun stripsMarkdownForCleanTtsSpeech() {
    val raw = """
      ## Pattern 1: Single-Leader
      Use `WAIT 1 50` and [Read more](https://example.com).
      ```mermaid
      flowchart TD
        A --> B
      ```
    """.trimIndent()

    val spoken = StudyArticleParser.stripMarkdownForSpeech(raw)
    assertFalse(spoken.contains("```"))
    assertFalse(spoken.contains("https://"))
    assertTrue(spoken.contains("Pattern 1: Single-Leader"))
    assertTrue(spoken.contains("Read more"))

    val tableMd = """
      | System | Latency |
      | --- | --- |
      | Redis | ~2ms |
    """.trimIndent()
    val tableSpeech = StudyArticleParser.stripMarkdownForSpeech(tableMd)
    assertTrue(tableSpeech.contains("Redis:"))
    assertTrue(tableSpeech.contains("Latency is about 2 milliseconds"))

    val chunks = StudyTtsController.splitIntoSentenceChunks(
      "First short sentence for rapid startup. " +
        "Second sentence explains how Kokoro-82M synthesizes speech locally on-device without cloud APIs. " +
        "Third sentence confirms lookahead buffering keeps playback gapless across long paragraphs."
    )
    assertTrue("Expected multiple sentence chunks", chunks.size >= 2)
    assertTrue("Expected compact first chunk for fast TTFA", chunks.first().length <= 150)
  }
}
