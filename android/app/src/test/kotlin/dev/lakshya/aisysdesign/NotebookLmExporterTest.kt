package dev.lakshya.aisysdesign

import dev.lakshya.aisysdesign.data.ModuleExportItem
import dev.lakshya.aisysdesign.data.NotebookLmExporter
import dev.lakshya.aisysdesign.data.model.CaseStudyProblem
import dev.lakshya.aisysdesign.data.model.DeepDiveQA
import dev.lakshya.aisysdesign.data.model.HardNumbers
import dev.lakshya.aisysdesign.data.model.HostileQuestion
import dev.lakshya.aisysdesign.data.model.ImpactMetric
import dev.lakshya.aisysdesign.data.model.ResumeProject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class NotebookLmExporterTest {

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
  fun cleanArticleStripsQuizCheckAndCalculatorBlocksAndEmptyHeadings() {
    val raw = """
      # Caching & Rate Limiting

      ### 3-Point Recap

      - Point one

      ### Quick Check (2 Questions)

      ```quiz-check
      count: 2
      ```

      ### Visual Blueprint

      Prose stays here.

      ### Live Calculator

      ```calculator
      id: fund-06-rate-cache
      ```

      ### Trade-Off Table

      | A | B |
      | :--- | :--- |
      | 1 | 2 |

      ```mermaid
      flowchart TD
        A --> B
      ```

      ```python
      def hello():
          return 42
      ```
    """.trimIndent()

    val cleaned = NotebookLmExporter.cleanArticleForNotebookLm(raw)
    assertFalse(cleaned.contains("quiz-check"))
    assertFalse(cleaned.contains("calculator"))
    assertFalse(cleaned.contains("### Quick Check"))
    assertFalse(cleaned.contains("### Live Calculator"))
    assertTrue(cleaned.contains("### 3-Point Recap"))
    assertTrue(cleaned.contains("### Visual Blueprint"))
    assertTrue(cleaned.contains("```mermaid"))
    assertTrue(cleaned.contains("```python"))
    assertTrue(cleaned.contains("### Trade-Off Table"))
  }

  @Test
  fun formatsRealFundamentalsAndSessionArticlesCleanly() {
    val fund06 = readContentFile("fundamentals/fund-06.md")
    val formattedFund = NotebookLmExporter.formatTopicForNotebookLm(
      title = "Caching & Rate Limiting Fundamentals",
      moduleTitle = "Module 0: Distributed Systems Fundamentals",
      itemLabel = "Topic 6",
      tieIn = "Prompt/semantic caches, TPM quotas",
      markdown = fund06,
    )
    assertTrue(formattedFund.startsWith("# Caching & Rate Limiting Fundamentals"))
    assertTrue(formattedFund.contains("> Source: AI System Design Study Portal | Module 0: Distributed Systems Fundamentals | Topic 6"))
    assertTrue(formattedFund.contains("> Tie-In: Prompt/semantic caches, TPM quotas"))
    assertFalse(formattedFund.contains("```quiz-check"))
    assertFalse(formattedFund.contains("```calculator"))
    assertFalse(formattedFund.contains("### Quick Check"))
    assertFalse(formattedFund.contains("### Live Calculator"))

    val session21 = readContentFile("sessions/session-21.md")
    val formattedSession = NotebookLmExporter.formatTopicForNotebookLm(
      title = "LLM Inference Fundamentals",
      moduleTitle = "Module 4: Models & Serving",
      itemLabel = "Session 21",
      tieIn = "Gemini API usage",
      markdown = session21,
    )
    assertFalse(formattedSession.contains("```quiz-check"))
    assertFalse(formattedSession.contains("```calculator"))
    assertTrue(NotebookLmExporter.countWords(formattedSession) > 500)
  }

  @Test
  fun formatsModuleWithTocAndPartSeparators() {
    val exported = NotebookLmExporter.formatModuleForNotebookLm(
      moduleTitle = "Module 0: Fundamentals",
      moduleFocus = "Core distributed systems concepts.",
      items = listOf(
        ModuleExportItem(
          label = "Topic 1",
          title = "Replication",
          tieIn = "Vector DB replicas",
          markdown = "# Replication\n\n## Section 1\n\nBody one.",
        ),
        ModuleExportItem(
          label = "Topic 2",
          title = "Sharding",
          tieIn = "Sharding 100M vectors",
          markdown = "# Sharding\n\n## Section 1\n\nBody two.",
        ),
      ),
    )

    assertTrue(exported.contains("# Module 0: Fundamentals"))
    assertTrue(exported.contains("Contains 2 topics:"))
    assertTrue(exported.contains("1. Topic 1: Replication"))
    assertTrue(exported.contains("2. Topic 2: Sharding"))
    assertTrue(exported.contains("## Part 1 of 2: Topic 1 — Replication"))
    assertTrue(exported.contains("## Part 2 of 2: Topic 2 — Sharding"))
    assertTrue(exported.contains("=".repeat(80)))
    assertFalse(exported.contains("\n# Replication\n"))
  }

  @Test
  fun formatsCaseStudyProblemAndResumeProject() {
    val problem = CaseStudyProblem(
      id = "test-rag",
      title = "Design an Enterprise RAG",
      difficulty = "Medium",
      prompt = "Design a RAG system.",
      clarifying = listOf("QPS?"),
      estimation = listOf("10 QPS"),
      architecture = listOf("Gateway -> Vector DB"),
      mermaid = "flowchart LR\nA --> B",
      deepDives = listOf(DeepDiveQA("RBAC?", "Pre-filter.")),
      tradeoffs = listOf("Small vs large chunks"),
      failureModes = listOf("Stale index"),
      resumeTie = "Deloitte Slide RAG",
      relatedSessions = listOf("session-05"),
      followUps = listOf("Add audio"),
      tier = "must-know",
      week = 3,
    )
    val pText = NotebookLmExporter.formatProblemForNotebookLm(problem)
    assertTrue(pText.contains("# Design an Enterprise RAG"))
    assertTrue(pText.contains("## 4. Hostile Interviewer Deep Dives"))
    assertTrue(pText.contains("### Q1: RBAC?"))
    assertTrue(pText.contains("```mermaid"))

    val project = ResumeProject(
      id = "proj-1",
      tag = "Deloitte",
      company = "Deloitte",
      title = "Multi-Agent Support",
      subtitle = "FastAPI + GKE",
      elevatorPitch = "Reduced latency.",
      impactMetrics = listOf(ImpactMetric("Savings", "$1.3M+", "OpEx")),
      techStack = listOf("FastAPI", "GKE"),
      currentArchitectureMermaid = "flowchart TD\nA --> B",
      scale100xArchitectureMermaid = "flowchart TD\nA --> C",
      hardNumbers = HardNumbers("45 QPS", "120k/day", "1.75s", "$2.85/1k", "96.2%"),
      hostileQuestions = listOf(HostileQuestion("Why GKE?", "Zero cold starts.")),
    )
    val projText = NotebookLmExporter.formatProjectForNotebookLm(project)
    assertTrue(projText.contains("# Deloitte: Multi-Agent Support"))
    assertTrue(projText.contains("## Hard Numbers Cheat Sheet"))
    assertTrue(projText.contains("### Q1: Why GKE?"))
  }
}
