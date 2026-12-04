package dev.lakshya.aisysdesign.data

import dev.lakshya.aisysdesign.data.model.CaseStudyProblem
import dev.lakshya.aisysdesign.data.model.ResumeProject

data class ModuleExportItem(
  val label: String,
  val title: String,
  val tieIn: String = "",
  val markdown: String,
)

object NotebookLmExporter {
  private val headingPlusUiFenceRegex = Regex(
    "(?:^|\\n)###[^\\n]*\\n+```(?:quiz-check|calculator)[^\\n]*\\n[\\s\\S]*?```\\s*(?=\\n#{1,6}\\s|\\n---|\\s*$)",
    RegexOption.IGNORE_CASE,
  )
  private val standaloneUiFenceRegex = Regex(
    "(?:^|\\n)```(?:quiz-check|calculator)[^\\n]*\\n[\\s\\S]*?```\\s*(?=\\n|$)",
    RegexOption.IGNORE_CASE,
  )
  private val multiBlankLinesRegex = Regex("\\n{3,}")
  private val leadingH1Regex = Regex("^#\\s+([^\\n]+)\\n*([\\s\\S]*)$")
  private val whitespaceRegex = Regex("\\s+")

  fun cleanArticleForNotebookLm(markdown: String): String {
    var text = markdown.replace("\r\n", "\n")
    text = headingPlusUiFenceRegex.replace(text, "\n")
    text = standaloneUiFenceRegex.replace(text, "\n")
    return multiBlankLinesRegex.replace(text, "\n\n").trim()
  }

  private fun splitLeadingH1(cleanedMarkdown: String): Pair<String?, String> {
    val match = leadingH1Regex.find(cleanedMarkdown)
    return if (match != null) {
      match.groupValues[1].trim() to match.groupValues[2].trim()
    } else {
      null to cleanedMarkdown.trim()
    }
  }

  fun formatTopicForNotebookLm(
    title: String,
    moduleTitle: String,
    itemLabel: String,
    tieIn: String = "",
    markdown: String,
  ): String {
    val cleaned = cleanArticleForNotebookLm(markdown)
    val (heading, body) = splitLeadingH1(cleaned)
    val resolvedTitle = heading ?: title

    return buildString {
      appendLine("# $resolvedTitle")
      appendLine()
      appendLine("> Source: AI System Design Study Portal | $moduleTitle | $itemLabel")
      if (tieIn.isNotBlank()) {
        appendLine("> Tie-In: ${tieIn.trim()}")
      }
      if (body.isNotBlank()) {
        appendLine()
        append(body)
      }
    }.trim() + "\n"
  }

  fun formatModuleForNotebookLm(
    moduleTitle: String,
    moduleFocus: String,
    items: List<ModuleExportItem>,
  ): String {
    val separator = "\n\n" + "=".repeat(80) + "\n\n"
    val header = buildString {
      appendLine("# $moduleTitle")
      if (moduleFocus.isNotBlank()) {
        appendLine()
        appendLine("> ${moduleFocus.trim()}")
      }
      appendLine()
      appendLine("Contains ${items.size} topics:")
      appendLine()
      items.forEachIndexed { idx, item ->
        appendLine("${idx + 1}. ${item.label}: ${item.title}")
      }
    }.trimEnd()

    val parts = items.mapIndexed { idx, item ->
      val cleaned = cleanArticleForNotebookLm(item.markdown)
      val (_, body) = splitLeadingH1(cleaned)
      buildString {
        appendLine("## Part ${idx + 1} of ${items.size}: ${item.label} — ${item.title}")
        if (item.tieIn.isNotBlank()) {
          appendLine("> Tie-In: ${item.tieIn.trim()}")
        }
        if (body.isNotBlank()) {
          appendLine()
          append(body)
        }
      }.trimEnd()
    }

    return if (parts.isEmpty()) {
      header + "\n"
    } else {
      header + separator + parts.joinToString(separator) + "\n"
    }
  }

  fun formatProblemForNotebookLm(problem: CaseStudyProblem): String {
    val metaParts = buildList {
      add(problem.difficulty)
      if (problem.tier.isNotBlank()) add(problem.tier)
      add("Week ${problem.week}")
    }
    val raw = buildString {
      appendLine("# ${problem.title}")
      appendLine()
      appendLine("> Source: AI System Design Study Portal | Case Study (${metaParts.joinToString(" · ")})")
      appendLine()
      appendLine("## Interview Prompt")
      appendLine()
      appendLine(problem.prompt)

      if (problem.resumeTie.isNotBlank()) {
        appendLine()
        appendLine("## Resume Bridge")
        appendLine()
        appendLine(problem.resumeTie.trim())
      }

      if (problem.clarifying.isNotEmpty()) {
        appendLine()
        appendLine("## 1. Clarifying Questions to Ask")
        appendLine()
        problem.clarifying.forEach { appendLine("- $it") }
      }

      if (problem.estimation.isNotEmpty()) {
        appendLine()
        appendLine("## 2. Back-of-the-Envelope Estimation")
        appendLine()
        problem.estimation.forEach { appendLine("- $it") }
      }

      if (problem.architecture.isNotEmpty()) {
        appendLine()
        appendLine("## 3. Reference Architecture")
        appendLine()
        problem.architecture.forEachIndexed { idx, step -> appendLine("${idx + 1}. $step") }
      }

      if (problem.mermaid.isNotBlank()) {
        appendLine()
        appendLine("## Architecture Blueprint (Mermaid)")
        appendLine()
        appendLine("```mermaid")
        appendLine(problem.mermaid.trim())
        appendLine("```")
      }

      if (problem.deepDives.isNotEmpty()) {
        appendLine()
        appendLine("## 4. Hostile Interviewer Deep Dives")
        appendLine()
        problem.deepDives.forEachIndexed { idx, qa ->
          appendLine("### Q${idx + 1}: ${qa.q}")
          appendLine()
          appendLine(qa.a)
          appendLine()
        }
      }

      if (problem.tradeoffs.isNotEmpty()) {
        appendLine("## 5. Key Trade-Offs")
        appendLine()
        problem.tradeoffs.forEach { appendLine("- $it") }
      }

      if (problem.failureModes.isNotEmpty()) {
        appendLine()
        appendLine("## 6. Failure Modes")
        appendLine()
        problem.failureModes.forEach { appendLine("- $it") }
      }

      if (problem.followUps.isNotEmpty()) {
        appendLine()
        appendLine("## Follow-Up Extensions")
        appendLine()
        problem.followUps.forEach { appendLine("- $it") }
      }

      if (problem.relatedSessions.isNotEmpty()) {
        appendLine()
        appendLine("Related Curriculum Sessions: ${problem.relatedSessions.joinToString(", ")}")
      }
    }

    return multiBlankLinesRegex.replace(raw, "\n\n").trim() + "\n"
  }

  fun formatProjectForNotebookLm(project: ResumeProject): String {
    val raw = buildString {
      appendLine("# ${project.company}: ${project.title}")
      appendLine()
      appendLine("> Source: AI System Design Study Portal | 100x Scale Resume Defense")
      appendLine("> Stack Summary: ${project.subtitle}")
      appendLine()
      appendLine("## 30-Second Elevator Pitch")
      appendLine()
      appendLine(project.elevatorPitch)

      if (project.impactMetrics.isNotEmpty()) {
        appendLine()
        appendLine("## Verified Impact Metrics")
        appendLine()
        project.impactMetrics.forEach { m ->
          appendLine("- **${m.label}:** ${m.value} (${m.delta})")
        }
      }

      if (project.techStack.isNotEmpty()) {
        appendLine()
        appendLine("## Tech Stack")
        appendLine()
        appendLine(project.techStack.joinToString(", "))
      }

      appendLine()
      appendLine("## Hard Numbers Cheat Sheet")
      appendLine()
      appendLine("- **QPS Target:** ${project.hardNumbers.qps}")
      appendLine("- **Daily Volume:** ${project.hardNumbers.dailyVolume}")
      appendLine("- **Latency:** ${project.hardNumbers.latency}")
      appendLine("- **Unit Economics:** ${project.hardNumbers.costPer1k}")
      appendLine("- **Eval Metrics:** ${project.hardNumbers.evalMetrics}")

      if (project.currentArchitectureMermaid.isNotBlank()) {
        appendLine()
        appendLine("## Deployed Production Architecture (Mermaid)")
        appendLine()
        appendLine("```mermaid")
        appendLine(project.currentArchitectureMermaid.trim())
        appendLine("```")
      }

      if (project.scale100xArchitectureMermaid.isNotBlank()) {
        appendLine()
        appendLine("## 100x Scale Defense Architecture (Mermaid)")
        appendLine()
        appendLine("```mermaid")
        appendLine(project.scale100xArchitectureMermaid.trim())
        appendLine("```")
      }

      if (project.hostileQuestions.isNotEmpty()) {
        appendLine()
        appendLine("## Hostile Interviewer Questions & Answers")
        appendLine()
        project.hostileQuestions.forEachIndexed { idx, hq ->
          appendLine("### Q${idx + 1}: ${hq.question}")
          appendLine()
          appendLine(hq.answer)
          appendLine()
        }
      }
    }

    return multiBlankLinesRegex.replace(raw, "\n\n").trim() + "\n"
  }

  fun countWords(text: String): Int {
    val trimmed = text.trim()
    if (trimmed.isEmpty()) return 0
    return trimmed.split(whitespaceRegex).count { it.isNotEmpty() }
  }
}
