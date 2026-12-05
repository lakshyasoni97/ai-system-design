package dev.lakshya.aisysdesign.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.lakshya.aisysdesign.data.ReaderFontFamily
import dev.lakshya.aisysdesign.data.ReaderFontWeight
import dev.lakshya.aisysdesign.data.ReaderLineSpacing
import dev.lakshya.aisysdesign.data.ReaderTextAlign
import dev.lakshya.aisysdesign.data.ThemeMode
import dev.lakshya.aisysdesign.data.UserPrefs
import kotlin.math.roundToInt

private data class ThemeSwatchMeta(
  val mode: ThemeMode,
  val label: String,
  val bg: Color,
  val fg: Color,
  val isAutoSplit: Boolean = false,
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ReaderAppearanceSheet(
  prefs: UserPrefs,
  onSetThemeMode: (ThemeMode) -> Unit,
  onSetReaderFont: (ReaderFontFamily) -> Unit,
  onSetFontSizeSp: (Int) -> Unit,
  onSetLineSpacing: (ReaderLineSpacing) -> Unit,
  onSetTextAlign: (ReaderTextAlign) -> Unit,
  onSetFontWeight: (ReaderFontWeight) -> Unit,
  onSetWarmthLevel: (Float) -> Unit,
  onSetDimmerLevel: (Float) -> Unit,
  onSetBionicReading: (Boolean) -> Unit,
  onSetKeepScreenOn: (Boolean) -> Unit,
  onApplyBookLook: () -> Unit,
  onResetTypography: () -> Unit,
  onDismiss: () -> Unit,
) {
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

  val swatches = listOf(
    ThemeSwatchMeta(ThemeMode.LIGHT, "Light", Color(0xFFFAF8F3), Color(0xFF1D1C18)),
    ThemeSwatchMeta(ThemeMode.SEPIA, "Sepia", Color(0xFFF4EDE0), Color(0xFF36281C)),
    ThemeSwatchMeta(ThemeMode.SAGE, "Sage", Color(0xFFEDF3EC), Color(0xFF1E2E24)),
    ThemeSwatchMeta(ThemeMode.DARK, "Dark", Color(0xFF141310), Color(0xFFEAE5DC)),
    ThemeSwatchMeta(ThemeMode.AMOLED, "OLED", Color(0xFF000000), Color(0xFFEAE8E3)),
    ThemeSwatchMeta(ThemeMode.SYSTEM, "Auto", Color(0xFFFAF8F3), Color(0xFF10B981), isAutoSplit = true),
  )

  val activeFont = when (prefs.readerFont) {
    ReaderFontFamily.SANS -> FontFamily.SansSerif
    ReaderFontFamily.SERIF -> FontFamily.Serif
    ReaderFontFamily.MONO -> FontFamily.Monospace
  }
  val activeWeight = when (prefs.fontWeight) {
    ReaderFontWeight.REGULAR -> FontWeight.Normal
    ReaderFontWeight.MEDIUM -> FontWeight.Medium
  }
  val activeAlign = when (prefs.textAlign) {
    ReaderTextAlign.LEFT -> TextAlign.Start
    ReaderTextAlign.JUSTIFY -> TextAlign.Justify
  }

  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = sheetState,
    shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    containerColor = MaterialTheme.colorScheme.surface,
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .navigationBarsPadding()
        .verticalScroll(rememberScrollState())
        .padding(horizontal = 20.dp)
        .padding(bottom = 28.dp),
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      // Header + Book Look Preset + Reset
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text("Reader Appearance", style = MaterialTheme.typography.headlineSmall)
          Text(
            text = "Paper theme, typeface & eye comfort",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        Row(
          horizontalArrangement = Arrangement.spacedBy(6.dp),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.primaryContainer,
            modifier = Modifier
              .clip(CircleShape)
              .clickable(onClick = onApplyBookLook),
          ) {
            Row(
              modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
              horizontalArrangement = Arrangement.spacedBy(5.dp),
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Icon(
                Icons.Rounded.AutoStories,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onPrimaryContainer,
                modifier = Modifier.size(15.dp),
              )
              Text(
                "Book Look",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
              )
            }
          }
          IconButton(onClick = onResetTypography) {
            Icon(Icons.Rounded.RestartAlt, contentDescription = "Reset typography")
          }
        }
      }

      // 1. Paper & Color Theme Swatches (3x2 grid)
      Surface(
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(
          modifier = Modifier.padding(16.dp),
          verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Text(
            text = "PAPER & THEME",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
          Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            swatches.chunked(3).forEach { rowSwatches ->
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
              ) {
                rowSwatches.forEach { sw ->
                  val selected = prefs.themeMode == sw.mode
                  Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                    else MaterialTheme.colorScheme.surface,
                    border = BorderStroke(
                      width = if (selected) 1.5.dp else 1.dp,
                      color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                    ),
                    modifier = Modifier
                      .weight(1f)
                      .clip(RoundedCornerShape(14.dp))
                      .clickable { onSetThemeMode(sw.mode) },
                  ) {
                    Row(
                      modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                      verticalAlignment = Alignment.CenterVertically,
                      horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                      Box(
                        modifier = Modifier
                          .size(22.dp)
                          .clip(CircleShape)
                          .then(
                            if (sw.isAutoSplit) {
                              Modifier.background(
                                Brush.linearGradient(
                                  listOf(Color(0xFFFAF8F3), Color(0xFF141310))
                                )
                              )
                            } else {
                              Modifier.background(sw.bg)
                            }
                          )
                          .border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape),
                        contentAlignment = Alignment.Center,
                      ) {
                        if (selected) {
                          Icon(
                            Icons.Rounded.Check,
                            contentDescription = null,
                            tint = sw.fg,
                            modifier = Modifier.size(13.dp),
                          )
                        }
                      }
                      Text(
                        text = sw.label,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                      )
                    }
                  }
                }
              }
            }
          }
        }
      }

      // 2. Typeface, Weight & Text Size
      Surface(
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(
          modifier = Modifier.padding(16.dp),
          verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          Text(
            text = "TYPEFACE & SIZE",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )

          SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            ReaderFontFamily.entries.forEachIndexed { idx, f ->
              val ff = when (f) {
                ReaderFontFamily.SANS -> FontFamily.SansSerif
                ReaderFontFamily.SERIF -> FontFamily.Serif
                ReaderFontFamily.MONO -> FontFamily.Monospace
              }
              SegmentedButton(
                selected = prefs.readerFont == f,
                onClick = { onSetReaderFont(f) },
                shape = SegmentedButtonDefaults.itemShape(idx, ReaderFontFamily.entries.size),
              ) {
                Text(f.label, fontFamily = ff, maxLines = 1)
              }
            }
          }

          Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            Surface(
              shape = RoundedCornerShape(10.dp),
              color = MaterialTheme.colorScheme.surfaceContainerHigh,
              modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .clickable(enabled = prefs.fontSizeSp > 14) {
                  onSetFontSizeSp(prefs.fontSizeSp - 1)
                },
            ) {
              Text(
                "A−",
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
              )
            }
            Slider(
              value = prefs.fontSizeSp.toFloat(),
              onValueChange = { onSetFontSizeSp(it.roundToInt()) },
              valueRange = 14f..24f,
              steps = 9,
              modifier = Modifier.weight(1f),
            )
            Surface(
              shape = RoundedCornerShape(10.dp),
              color = MaterialTheme.colorScheme.surfaceContainerHigh,
              modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .clickable(enabled = prefs.fontSizeSp < 24) {
                  onSetFontSizeSp(prefs.fontSizeSp + 1)
                },
            ) {
              Text(
                "A+",
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
              )
            }
            Text(
              text = "${prefs.fontSizeSp}sp",
              fontFamily = FontFamily.Monospace,
              style = MaterialTheme.typography.labelMedium,
              color = MaterialTheme.colorScheme.primary,
            )
          }

          // Line Spacing
          SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            ReaderLineSpacing.entries.forEachIndexed { idx, spOpt ->
              SegmentedButton(
                selected = prefs.lineSpacing == spOpt,
                onClick = { onSetLineSpacing(spOpt) },
                shape = SegmentedButtonDefaults.itemShape(idx, ReaderLineSpacing.entries.size),
              ) {
                Text(spOpt.label, maxLines = 1)
              }
            }
          }

          // Font Weight + Alignment
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
          ) {
            SingleChoiceSegmentedButtonRow(modifier = Modifier.weight(1f)) {
              ReaderFontWeight.entries.forEachIndexed { idx, wt ->
                SegmentedButton(
                  selected = prefs.fontWeight == wt,
                  onClick = { onSetFontWeight(wt) },
                  shape = SegmentedButtonDefaults.itemShape(idx, ReaderFontWeight.entries.size),
                ) {
                  Text(wt.label, maxLines = 1)
                }
              }
            }
            SingleChoiceSegmentedButtonRow(modifier = Modifier.weight(1f)) {
              ReaderTextAlign.entries.forEachIndexed { idx, al ->
                SegmentedButton(
                  selected = prefs.textAlign == al,
                  onClick = { onSetTextAlign(al) },
                  shape = SegmentedButtonDefaults.itemShape(idx, ReaderTextAlign.entries.size),
                ) {
                  Text(al.label, maxLines = 1)
                }
              }
            }
          }
        }
      }

      // 3. Screen Comfort & Reading Helpers
      Surface(
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(
          modifier = Modifier.padding(16.dp),
          verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Text(
            text = "SCREEN COMFORT & FOCUS",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text("Warmth Tint", style = MaterialTheme.typography.bodyMedium)
            Text(
              "${(prefs.warmthLevel * 100).roundToInt()}%",
              fontFamily = FontFamily.Monospace,
              style = MaterialTheme.typography.labelMedium,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          Slider(
            value = prefs.warmthLevel,
            onValueChange = onSetWarmthLevel,
            valueRange = 0f..0.45f,
          )

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Text("Screen Dimmer", style = MaterialTheme.typography.bodyMedium)
            Text(
              "${(prefs.dimmerLevel * 100).roundToInt()}%",
              fontFamily = FontFamily.Monospace,
              style = MaterialTheme.typography.labelMedium,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          Slider(
            value = prefs.dimmerLevel,
            onValueChange = onSetDimmerLevel,
            valueRange = 0f..0.55f,
          )

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column(modifier = Modifier.weight(1f)) {
              Text("Bionic Reading", style = MaterialTheme.typography.titleMedium)
              Text(
                "Bold leading word stems for faster scanning",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
            Switch(checked = prefs.bionicReading, onCheckedChange = onSetBionicReading)
          }

          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Column(modifier = Modifier.weight(1f)) {
              Text("Keep Screen On", style = MaterialTheme.typography.titleMedium)
              Text(
                "Prevent display sleep while reading",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
            Switch(checked = prefs.keepScreenOn, onCheckedChange = onSetKeepScreenOn)
          }
        }
      }

      // 4. Live Mini Preview
      Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth(),
      ) {
        Column(
          modifier = Modifier.padding(14.dp),
          verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
          Text(
            text = "LIVE PREVIEW · ${prefs.readerFont.label.uppercase()} · ${prefs.fontSizeSp}SP",
            fontFamily = FontFamily.Monospace,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
          val previewSample = "Distributed inference balances tail latency against throughput—tuned like ink on calm paper."
          val previewAnnotated = buildAnnotatedString {
            if (!prefs.bionicReading) {
              append(previewSample)
            } else {
              val regex = Regex("[A-Za-z]{3,}")
              var last = 0
              for (m in regex.findAll(previewSample)) {
                if (m.range.first > last) append(previewSample.substring(last, m.range.first))
                val w = m.value
                val split = kotlin.math.ceil(w.length * 0.42).toInt().coerceIn(1, w.length)
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(w.substring(0, split)) }
                append(w.substring(split))
                last = m.range.last + 1
              }
              if (last < previewSample.length) append(previewSample.substring(last))
            }
          }
          Text(
            text = previewAnnotated,
            fontFamily = activeFont,
            fontWeight = activeWeight,
            fontSize = prefs.fontSizeSp.coerceAtMost(20).sp,
            lineHeight = prefs.fontSizeSp.coerceAtMost(20).sp * prefs.lineSpacing.multiplier,
            textAlign = activeAlign,
            color = MaterialTheme.colorScheme.onSurface,
          )
        }
      }
    }
  }
}
