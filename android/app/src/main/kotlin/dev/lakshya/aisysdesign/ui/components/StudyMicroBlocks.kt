package dev.lakshya.aisysdesign.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.HelpOutline
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.QuestionAnswer
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Cancel
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import dev.lakshya.aisysdesign.data.ExplainLayer
import dev.lakshya.aisysdesign.data.InterviewQAItem
import dev.lakshya.aisysdesign.data.RapidFireItem
import dev.lakshya.aisysdesign.data.SocraticStep
import dev.lakshya.aisysdesign.data.StudyTabId
import dev.lakshya.aisysdesign.data.TimelineEvent
import dev.lakshya.aisysdesign.data.model.QuizAttempt
import dev.lakshya.aisysdesign.data.model.QuizQuestion
import dev.lakshya.aisysdesign.ui.theme.DeepDiveAccentDark
import dev.lakshya.aisysdesign.ui.theme.DeepDiveAccentLight
import dev.lakshya.aisysdesign.ui.theme.DeepDiveContainerDark
import dev.lakshya.aisysdesign.ui.theme.DeepDiveContainerLight
import dev.lakshya.aisysdesign.ui.theme.DeepDiveOnContainerDark
import dev.lakshya.aisysdesign.ui.theme.DeepDiveOnContainerLight
import dev.lakshya.aisysdesign.ui.theme.EasyOnTintDark
import dev.lakshya.aisysdesign.ui.theme.EasyOnTintLight
import dev.lakshya.aisysdesign.ui.theme.EasyTintDark
import dev.lakshya.aisysdesign.ui.theme.EasyTintLight
import dev.lakshya.aisysdesign.ui.theme.FastTrackAccentDark
import dev.lakshya.aisysdesign.ui.theme.FastTrackAccentLight
import dev.lakshya.aisysdesign.ui.theme.FastTrackContainerDark
import dev.lakshya.aisysdesign.ui.theme.FastTrackContainerLight
import dev.lakshya.aisysdesign.ui.theme.FastTrackOnContainerDark
import dev.lakshya.aisysdesign.ui.theme.FastTrackOnContainerLight
import dev.lakshya.aisysdesign.ui.theme.HardOnTintDark
import dev.lakshya.aisysdesign.ui.theme.HardOnTintLight
import dev.lakshya.aisysdesign.ui.theme.HardTintDark
import dev.lakshya.aisysdesign.ui.theme.HardTintLight
import dev.lakshya.aisysdesign.ui.theme.InterviewAccentDark
import dev.lakshya.aisysdesign.ui.theme.InterviewAccentLight
import dev.lakshya.aisysdesign.ui.theme.InterviewContainerDark
import dev.lakshya.aisysdesign.ui.theme.InterviewContainerLight
import dev.lakshya.aisysdesign.ui.theme.InterviewOnContainerDark
import dev.lakshya.aisysdesign.ui.theme.InterviewOnContainerLight

data class TierColorPalette(
  val accent: Color,
  val container: Color,
  val onContainer: Color,
)

@Composable
fun rememberTierColors(tab: StudyTabId): TierColorPalette {
  val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
  return when (tab) {
    StudyTabId.FAST_TRACK -> if (isDark) {
      TierColorPalette(FastTrackAccentDark, FastTrackContainerDark, FastTrackOnContainerDark)
    } else {
      TierColorPalette(FastTrackAccentLight, FastTrackContainerLight, FastTrackOnContainerLight)
    }
    StudyTabId.DEEP_DIVE -> if (isDark) {
      TierColorPalette(DeepDiveAccentDark, DeepDiveContainerDark, DeepDiveOnContainerDark)
    } else {
      TierColorPalette(DeepDiveAccentLight, DeepDiveContainerLight, DeepDiveOnContainerLight)
    }
    StudyTabId.INTERVIEW -> if (isDark) {
      TierColorPalette(InterviewAccentDark, InterviewContainerDark, InterviewOnContainerDark)
    } else {
      TierColorPalette(InterviewAccentLight, InterviewContainerLight, InterviewOnContainerLight)
    }
    StudyTabId.ALL -> TierColorPalette(
      MaterialTheme.colorScheme.primary,
      MaterialTheme.colorScheme.primaryContainer,
      MaterialTheme.colorScheme.onPrimaryContainer,
    )
  }
}

@Composable
fun SocraticLadderCard(
  heading: String,
  steps: List<SocraticStep>,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color = MaterialTheme.colorScheme.primary,
  containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
  onContainerColor: Color = MaterialTheme.colorScheme.onPrimaryContainer,
) {
  val openMap = remember(heading) { mutableStateMapOf<Int, Boolean>() }
  val allOpen = steps.indices.all { openMap[it] == true }
  val haptics = LocalHapticFeedback.current

  Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.weight(1f),
      ) {
        Icon(Icons.Rounded.HelpOutline, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
        Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
      }
      TonalChip(
        text = if (allOpen) "Hide all" else "Reveal all",
        modifier = Modifier
          .clip(CircleShape)
          .clickable {
            val next = !allOpen
            steps.indices.forEach { openMap[it] = next }
          },
      )
    }

    steps.forEachIndexed { idx, step ->
      val open = openMap[idx] == true
      Surface(
        shape = RoundedCornerShape(22.dp),
        color =
          if (open) containerColor.copy(alpha = 0.28f)
          else MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier
          .fillMaxWidth()
          .clip(RoundedCornerShape(22.dp))
          .clickable {
            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            openMap[idx] = !open
          },
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
          ) {
            TonalChip(
              text = "Q${idx + 1}",
              containerColor = containerColor,
              contentColor = onContainerColor,
            )
            Text(
              text = step.question,
              style = MaterialTheme.typography.titleMedium,
              color = MaterialTheme.colorScheme.onSurface,
              modifier = Modifier.weight(1f),
            )
            Icon(
              imageVector = if (open) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
              contentDescription = null,
              tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }

          if (open) {
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))
            val blocks = remember(step.answerMarkdown) { parseMarkdownBlocks(step.answerMarkdown) }
            blocks.forEach { b ->
              MarkdownBlockView(block = b, bodyFontSize = bodyFontSize, clozeState = clozeState)
            }
          }
        }
      }
    }
  }
}

@Composable
fun ExplainInLayersCard(
  heading: String,
  layers: List<ExplainLayer>,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color = MaterialTheme.colorScheme.primary,
) {
  val selectedIdx = remember(heading) { mutableIntStateOf(0) }
  val activeLayer = layers.getOrNull(selectedIdx.intValue) ?: layers.first()
  val blocks = remember(activeLayer.bodyMarkdown) { parseMarkdownBlocks(activeLayer.bodyMarkdown) }

  Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Row(
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Icon(Icons.Rounded.Layers, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
      Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
    }

    SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
      layers.forEachIndexed { idx, layer ->
        SegmentedButton(
          selected = selectedIdx.intValue == idx,
          onClick = { selectedIdx.intValue = idx },
          shape = SegmentedButtonDefaults.itemShape(index = idx, count = layers.size),
        ) {
          Text(layer.shortLabel, maxLines = 1)
        }
      }
    }

    Surface(
      shape = RoundedCornerShape(22.dp),
      color = MaterialTheme.colorScheme.surfaceContainerLow,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = activeLayer.label,
          style = MaterialTheme.typography.labelSmall,
          color = accentColor,
        )
        blocks.forEach { b ->
          MarkdownBlockView(block = b, bodyFontSize = bodyFontSize, clozeState = clozeState)
        }
      }
    }
  }
}

@Composable
fun RecapCard(
  heading: String,
  items: List<String>,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color,
  containerColor: Color,
) {
  Surface(
    shape = RoundedCornerShape(24.dp),
    color = containerColor.copy(alpha = 0.25f),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        Icon(Icons.Rounded.Checklist, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
        Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
      }
      items.forEachIndexed { idx, item ->
        Surface(
          shape = RoundedCornerShape(16.dp),
          color = MaterialTheme.colorScheme.surface,
          modifier = Modifier.fillMaxWidth(),
        ) {
          Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.Top,
          ) {
            Box(
              modifier = Modifier
                .padding(top = 2.dp)
                .size(22.dp)
                .clip(CircleShape)
                .background(accentColor),
              contentAlignment = Alignment.Center,
            ) {
              Text(
                text = "${idx + 1}",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                color = Color.White,
              )
            }
            Text(
              text = renderInlineMarkdown(item, clozeState = clozeState, idPrefix = "recap-$idx"),
              style = MaterialTheme.typography.bodyMedium.copy(
                fontSize = bodyFontSize * 0.94f,
                lineHeight = bodyFontSize * 1.45f,
              ),
              color = MaterialTheme.colorScheme.onSurface,
              modifier = Modifier.weight(1f),
            )
          }
        }
      }
    }
  }
}

@Composable
fun JargonTableCard(
  heading: String,
  rows: List<List<String>>,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color,
) {
  Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Row(
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Icon(Icons.Rounded.Bookmark, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
      Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
    }

    rows.forEachIndexed { rIdx, row ->
      val plainIdea = row.getOrElse(0) { "" }
      val term = row.getOrElse(1) { "" }
      val definition = row.getOrElse(2) { "" }
      Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text(
              text = renderInlineMarkdown(term.ifBlank { plainIdea }, clozeState = clozeState, idPrefix = "jt-$rIdx"),
              style = MaterialTheme.typography.titleSmall,
              fontWeight = FontWeight.Bold,
              color = accentColor,
              modifier = Modifier.weight(1f),
            )
            if (plainIdea.isNotBlank() && term.isNotBlank()) {
              Text(
                text = renderInlineMarkdown(plainIdea, clozeState = clozeState, idPrefix = "jp-$rIdx"),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
          if (definition.isNotBlank()) {
            Text(
              text = renderInlineMarkdown(definition, clozeState = clozeState, idPrefix = "jd-$rIdx"),
              style = MaterialTheme.typography.bodyMedium.copy(
                fontSize = bodyFontSize * 0.92f,
                lineHeight = bodyFontSize * 1.4f,
              ),
              color = MaterialTheme.colorScheme.onSurface,
            )
          }
        }
      }
    }
  }
}

@Composable
fun InlineFastTrackQuizCard(
  heading: String,
  questions: List<QuizQuestion>,
  quizResults: Map<String, QuizAttempt>,
  onRecordAnswer: (questionId: String, optionId: String, isCorrect: Boolean) -> Unit,
  bodyFontSize: TextUnit,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  if (questions.isEmpty()) return
  val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
  val correctTint = if (isDark) EasyTintDark else EasyTintLight
  val correctOnTint = if (isDark) EasyOnTintDark else EasyOnTintLight
  val wrongTint = if (isDark) HardTintDark else HardTintLight
  val wrongOnTint = if (isDark) HardOnTintDark else HardOnTintLight
  val correctCount = questions.count { quizResults[it.id]?.isCorrect == true }

  Surface(
    shape = RoundedCornerShape(24.dp),
    color = containerColor.copy(alpha = 0.25f),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp),
          modifier = Modifier.weight(1f),
        ) {
          Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
          Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
        }
        TonalChip(
          text = "$correctCount/${questions.size} Correct",
          containerColor = containerColor,
          contentColor = onContainerColor,
        )
      }

      questions.forEachIndexed { qIdx, q ->
        val attempt = quizResults[q.id]
        val isAnswered = attempt != null

        Surface(
          shape = RoundedCornerShape(20.dp),
          color = MaterialTheme.colorScheme.surface,
          modifier = Modifier.fillMaxWidth(),
        ) {
          Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
              text = "Check ${qIdx + 1} of ${questions.size} · ${q.category}",
              style = MaterialTheme.typography.labelMedium,
              fontWeight = FontWeight.Bold,
              color = accentColor,
            )
            Text(
              text = renderInlineMarkdown(q.scenario),
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
              text = renderInlineMarkdown(q.question),
              style = MaterialTheme.typography.titleSmall,
              fontWeight = FontWeight.SemiBold,
              color = MaterialTheme.colorScheme.onSurface,
            )

            q.options.forEach { opt ->
              val isCorrectOpt = opt.id == q.correctOptionId
              val isSelected = attempt?.selectedOptionId == opt.id
              val bg = when {
                isAnswered && isCorrectOpt -> correctTint
                isAnswered && isSelected -> wrongTint
                else -> MaterialTheme.colorScheme.surfaceContainerLow
              }
              val badgeFg = when {
                isAnswered && isCorrectOpt -> correctOnTint
                isAnswered && isSelected -> wrongOnTint
                else -> MaterialTheme.colorScheme.onSurfaceVariant
              }

              Surface(
                shape = RoundedCornerShape(14.dp),
                color = bg,
                modifier = Modifier
                  .fillMaxWidth()
                  .clip(RoundedCornerShape(14.dp))
                  .clickable(enabled = !isAnswered) {
                    onRecordAnswer(q.id, opt.id, isCorrectOpt)
                  },
              ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                  Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                    Text(
                      text = "${opt.id}.",
                      fontFamily = FontFamily.Monospace,
                      fontWeight = FontWeight.Bold,
                      color = accentColor,
                    )
                    Text(
                      text = renderInlineMarkdown(opt.text),
                      style = MaterialTheme.typography.bodyMedium.copy(fontSize = bodyFontSize * 0.92f),
                      color = MaterialTheme.colorScheme.onSurface,
                      modifier = Modifier.weight(1f),
                    )
                  }
                  if (isAnswered) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.35f))
                    Row(
                      verticalAlignment = Alignment.CenterVertically,
                      horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                      Icon(
                        imageVector = if (isCorrectOpt) Icons.Rounded.CheckCircle else Icons.Rounded.Cancel,
                        contentDescription = null,
                        tint = badgeFg,
                        modifier = Modifier.size(14.dp),
                      )
                      Text(
                        text = opt.trapLabel + if (isSelected) " (Your choice)" else "",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = badgeFg,
                      )
                    }
                    Text(
                      text = renderInlineMarkdown(opt.explanation),
                      style = MaterialTheme.typography.bodySmall,
                      color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                  }
                }
              }
            }

            if (isAnswered) {
              Surface(
                shape = RoundedCornerShape(12.dp),
                color = containerColor.copy(alpha = 0.4f),
                modifier = Modifier.fillMaxWidth(),
              ) {
                Text(
                  text = renderInlineMarkdown("**Takeaway:** ${q.takeaway}"),
                  style = MaterialTheme.typography.bodySmall,
                  color = MaterialTheme.colorScheme.onSurface,
                  modifier = Modifier.padding(10.dp),
                )
              }
            }
          }
        }
      }
    }
  }
}

@Composable
fun TimestampedTimelineCard(
  heading: String,
  events: List<TimelineEvent>,
  takeawayMarkdown: String?,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color = MaterialTheme.colorScheme.primary,
  containerColor: Color = MaterialTheme.colorScheme.primaryContainer,
) {
  Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    Row(
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Icon(Icons.Rounded.Schedule, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
      Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
    }

    Surface(
      shape = RoundedCornerShape(24.dp),
      color = MaterialTheme.colorScheme.surfaceContainerLow,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(
        modifier = Modifier.padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
      ) {
        events.forEach { ev ->
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top,
          ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
              Box(
                modifier = Modifier
                  .padding(top = 6.dp)
                  .size(10.dp)
                  .clip(CircleShape)
                  .background(accentColor),
              )
            }
            Column(
              modifier = Modifier.weight(1f),
              verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
              Surface(
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surfaceContainerHigh,
              ) {
                Text(
                  text = ev.time,
                  fontFamily = FontFamily.Monospace,
                  style = MaterialTheme.typography.labelMedium,
                  color = accentColor,
                  modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                )
              }
              Text(
                text = renderInlineMarkdown(ev.bodyMarkdown, clozeState = clozeState),
                style = MaterialTheme.typography.bodyLarge.copy(
                  fontSize = bodyFontSize * 0.95f,
                  lineHeight = bodyFontSize * 1.45f,
                ),
                color = MaterialTheme.colorScheme.onSurface,
              )
            }
          }
        }
      }
    }

    if (!takeawayMarkdown.isNullOrBlank()) {
      Surface(
        shape = RoundedCornerShape(20.dp),
        color = containerColor.copy(alpha = 0.45f),
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
          val blocks = remember(takeawayMarkdown) { parseMarkdownBlocks(takeawayMarkdown) }
          blocks.forEach { b ->
            MarkdownBlockView(block = b, bodyFontSize = bodyFontSize * 0.95f, clozeState = clozeState)
          }
        }
      }
    }
  }
}

@Composable
fun InterviewQAGroupCard(
  items: List<InterviewQAItem>,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color = MaterialTheme.colorScheme.primary,
) {
  val openMap = remember(items.firstOrNull()?.id) {
    mutableStateMapOf<String, Boolean>().apply {
      items.firstOrNull()?.let { put(it.id, true) }
    }
  }
  val allOpen = items.all { openMap[it.id] == true }

  Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        Icon(Icons.Rounded.QuestionAnswer, contentDescription = null, tint = accentColor, modifier = Modifier.size(16.dp))
        Text("${items.size} Practice Questions", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
      }
      TonalChip(
        text = if (allOpen) "Collapse all" else "Expand all",
        modifier = Modifier
          .clip(CircleShape)
          .clickable {
            val next = !allOpen
            items.forEach { openMap[it.id] = next }
          },
      )
    }

    items.forEach { item ->
      val open = openMap[item.id] == true
      Surface(
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier
          .fillMaxWidth()
          .clip(RoundedCornerShape(22.dp))
          .clickable { openMap[item.id] = !open },
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            Text(
              text = item.title,
              style = MaterialTheme.typography.titleMedium,
              color = MaterialTheme.colorScheme.onSurface,
              modifier = Modifier.weight(1f),
            )
            Icon(
              imageVector = if (open) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
              contentDescription = null,
              tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }

          if (open) {
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))
            val blocks = remember(item.bodyMarkdown) { parseMarkdownBlocks(item.bodyMarkdown) }
            blocks.forEach { b ->
              MarkdownBlockView(block = b, bodyFontSize = bodyFontSize, clozeState = clozeState)
            }
          }
        }
      }
    }
  }
}

@Composable
fun RapidFireCard(
  heading: String,
  items: List<RapidFireItem>,
  bodyFontSize: TextUnit,
  clozeState: ClozeState,
  accentColor: Color = MaterialTheme.colorScheme.primary,
) {
  val revealed = remember(heading) { mutableStateMapOf<Int, Boolean>() }
  val allRevealed = items.indices.all { revealed[it] == true }

  Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        modifier = Modifier.weight(1f),
      ) {
        Icon(Icons.Rounded.Bolt, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
        Text(heading, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
      }
      TonalChip(
        text = if (allRevealed) "Hide all" else "Reveal all",
        modifier = Modifier
          .clip(CircleShape)
          .clickable {
            val next = !allRevealed
            items.indices.forEach { revealed[it] = next }
          },
      )
    }

    Surface(
      shape = RoundedCornerShape(24.dp),
      color = MaterialTheme.colorScheme.surfaceContainerLow,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column {
        items.forEachIndexed { idx, item ->
          val open = revealed[idx] == true
          Column(
            modifier = Modifier
              .fillMaxWidth()
              .clickable { revealed[idx] = !open }
              .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.Top,
            ) {
              Text(
                text = item.prompt,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.weight(1f).padding(end = 10.dp),
              )
              Text(
                text = if (open) "Hide" else "Reveal",
                style = MaterialTheme.typography.labelMedium,
                color = accentColor,
              )
            }
            if (open) {
              Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(
                  modifier = Modifier
                    .width(3.dp)
                    .padding(vertical = 2.dp)
                    .background(accentColor.copy(alpha = 0.6f)),
                )
                Text(
                  text = renderInlineMarkdown(item.answer, clozeState = clozeState),
                  style = MaterialTheme.typography.bodyMedium.copy(
                    fontSize = bodyFontSize * 0.92f,
                    lineHeight = bodyFontSize * 1.4f,
                  ),
                  color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
              }
            }
          }
          if (idx < items.lastIndex) {
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))
          }
        }
      }
    }
  }
}
