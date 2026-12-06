package dev.lakshya.aisysdesign.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class GlossaryJsonItem(
  val term: String,
  val aliases: List<String> = emptyList(),
  val plain: String = "",
  val definition: String = "",
)

data class GlossaryEntry(
  val term: String,
  val aliases: List<String> = emptyList(),
  val plain: String = "",
  val definition: String = "",
  val isArticleLocal: Boolean = false,
)

data class GlossaryIndex(
  val byKey: Map<String, GlossaryEntry>,
  val regex: Regex?,
  val shortUppercaseKeys: Set<String>,
) {
  fun lookupExact(rawText: String): GlossaryEntry? {
    val trimmed = rawText.trim()
    if (trimmed.isEmpty()) return null
    val lower = trimmed.lowercase()
    val entry = byKey[lower] ?: return null
    if (lower in shortUppercaseKeys && trimmed == lower) return null
    return entry
  }

  companion object {
    val EMPTY = GlossaryIndex(emptyMap(), null, emptySet())
  }
}

object GlossaryMatcher {
  private val json = Json { ignoreUnknownKeys = true; isLenient = true }
  private val backtickRegex = Regex("`([^`]+)`")
  private val boldRegex = Regex("\\*\\*([^*]+)\\*\\*")
  private val italicRegex = Regex("\\*([^*]+)\\*")
  private val parenTermRegex = Regex("^(.+?)\\s*\\(([^)]+)\\)\\s*$")
  private val pureNumberRegex = Regex("^\\d+(\\.\\d+)?[%x×]?$", RegexOption.IGNORE_CASE)
  private val shortUpperRegex = Regex("^[A-Z0-9@._-]+$")

  fun parseGlobalGlossary(rawJson: String): List<GlossaryEntry> {
    return try {
      json.decodeFromString<List<GlossaryJsonItem>>(rawJson).map { item ->
        GlossaryEntry(
          term = item.term,
          aliases = item.aliases,
          plain = item.plain,
          definition = item.definition,
          isArticleLocal = false,
        )
      }
    } catch (_: Exception) {
      emptyList()
    }
  }

  private fun stripMarkup(raw: String): String {
    return raw
      .replace(backtickRegex, "$1")
      .replace(boldRegex, "$1")
      .replace(italicRegex, "$1")
      .trim()
  }

  private fun splitTermAndAliases(rawTerm: String): Pair<String, List<String>> {
    val clean = stripMarkup(rawTerm)
    val match = parenTermRegex.find(clean)
    if (match == null) {
      val slashParts = clean.split(Regex("\\s*/\\s*")).map { it.trim() }.filter { it.length >= 2 }
      return if (slashParts.size > 1) clean to slashParts else clean to emptyList()
    }

    val before = match.groupValues[1].trim()
    val inside = match.groupValues[2].trim()
    val aliases = mutableListOf<String>()
    if (inside.length >= 2 && !inside[0].isDigit() && !inside.startsWith("with ", ignoreCase = true)) {
      if ('+' !in inside && ',' !in inside) {
        aliases += inside
      }
    }
    if (before.length >= 2) {
      aliases += before
    }
    return clean to aliases
  }

  fun extractArticleJargon(parsed: ParsedArticle): List<GlossaryEntry> {
    val entries = mutableListOf<GlossaryEntry>()
    for (sec in parsed.sections) {
      for (block in StudyArticleParser.parseSectionBlocks(sec)) {
        if (block !is SectionBlock.JargonTable) continue
        for (row in block.rows) {
          if (row.size < 3) continue
          val plain = stripMarkup(row[0])
          val rawTerm = row[1]
          val definition = stripMarkup(row[2])
          if (rawTerm.isBlank() || definition.isBlank()) continue
          val (primary, aliases) = splitTermAndAliases(rawTerm)
          if (primary.length < 2) continue
          entries += GlossaryEntry(
            term = primary,
            aliases = aliases,
            plain = plain,
            definition = definition,
            isArticleLocal = true,
          )
        }
      }
    }
    return entries
  }

  fun buildIndex(
    globalEntries: List<GlossaryEntry>,
    articleEntries: List<GlossaryEntry>,
  ): GlossaryIndex {
    val byKey = LinkedHashMap<String, GlossaryEntry>()
    val allKeys = LinkedHashSet<String>()
    val shortUppercaseKeys = LinkedHashSet<String>()

    fun registerKey(rawKey: String, entry: GlossaryEntry, overwrite: Boolean) {
      val key = rawKey.trim()
      if (key.length < 2) return
      if (pureNumberRegex.matches(key) || '×' in key) return
      val lower = key.lowercase()
      if (!overwrite && lower in byKey) return
      byKey[lower] = entry
      allKeys += key
      if (key.length <= 5 && shortUpperRegex.matches(key) && key.any { it in 'A'..'Z' }) {
        shortUppercaseKeys += lower
      } else {
        shortUppercaseKeys -= lower
      }
    }

    for (e in globalEntries) {
      registerKey(e.term, e, overwrite = false)
      e.aliases.forEach { registerKey(it, e, overwrite = false) }
    }
    for (e in articleEntries) {
      registerKey(e.term, e, overwrite = true)
      e.aliases.forEach { registerKey(it, e, overwrite = true) }
    }

    if (allKeys.isEmpty()) return GlossaryIndex.EMPTY
    val sortedKeys = allKeys.sortedByDescending { it.length }
    val pattern = sortedKeys.joinToString("|") { Regex.escape(it) }
    val regex = Regex("(^|[^A-Za-z0-9_])($pattern)(?![A-Za-z0-9_])", RegexOption.IGNORE_CASE)
    return GlossaryIndex(byKey, regex, shortUppercaseKeys)
  }
}
