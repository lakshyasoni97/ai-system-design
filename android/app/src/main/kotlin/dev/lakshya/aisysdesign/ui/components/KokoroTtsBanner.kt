package dev.lakshya.aisysdesign.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.RecordVoiceOver
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.lakshya.aisysdesign.data.KokoroVoice
import dev.lakshya.aisysdesign.data.TtsEngineStage
import dev.lakshya.aisysdesign.data.TtsUiState
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KokoroTtsBanner(
  ttsState: TtsUiState,
  sectionLabel: String,
  onPauseOrResume: () -> Unit,
  onSkipChunk: (Int) -> Unit,
  onCycleSpeed: () -> Unit,
  onSelectVoice: (KokoroVoice) -> Unit,
  onStop: () -> Unit,
  modifier: Modifier = Modifier,
) {
  var showVoiceDialog by remember { mutableStateOf(false) }

  val isInstalling =
    ttsState.stage == TtsEngineStage.DOWNLOADING_MODEL ||
      ttsState.stage == TtsEngineStage.EXTRACTING_MODEL ||
      ttsState.stage == TtsEngineStage.LOADING_ENGINE

  Surface(
    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f),
    modifier = modifier.fillMaxWidth(),
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .padding(horizontal = 16.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      if (isInstalling) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Column(modifier = Modifier.weight(1f)) {
            val titleText = when (ttsState.stage) {
              TtsEngineStage.DOWNLOADING_MODEL -> "Downloading KittenTTS Nano HD Voice…"
              TtsEngineStage.EXTRACTING_MODEL -> "Extracting offline neural weights…"
              else -> "Initializing fast on-device TTS…"
            }
            Text(
              text = titleText,
              style = MaterialTheme.typography.labelLarge,
              color = MaterialTheme.colorScheme.onSecondaryContainer,
            )
            val subText = if (ttsState.stage == TtsEngineStage.DOWNLOADING_MODEL) {
              val pct = ttsState.downloadProgress?.let { " (${(it * 100f).toInt()}%)" } ?: ""
              String.format(
                Locale.US,
                "%.1f / %.1f MB%s · One-time download, 100%% offline after",
                ttsState.downloadedMb,
                ttsState.totalMb,
                pct,
              )
            } else {
              "Preparing offline phonemizer & INT8 weights…"
            }
            Text(
              text = subText,
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.8f),
            )
          }

          IconButton(onClick = onStop, modifier = Modifier.size(32.dp)) {
            Icon(
              Icons.Rounded.Close,
              contentDescription = "Cancel voice download",
              tint = MaterialTheme.colorScheme.onSecondaryContainer,
            )
          }
        }

        val prog = ttsState.downloadProgress
        if (prog != null && ttsState.stage == TtsEngineStage.DOWNLOADING_MODEL) {
          LinearProgressIndicator(
            progress = { prog.coerceIn(0f, 1f) },
            modifier = Modifier
              .fillMaxWidth()
              .height(6.dp)
              .clip(CircleShape),
            color = MaterialTheme.colorScheme.primary,
            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
          )
        } else {
          LinearProgressIndicator(
            modifier = Modifier
              .fillMaxWidth()
              .height(6.dp)
              .clip(CircleShape),
            color = MaterialTheme.colorScheme.primary,
            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
          )
        }
      } else {
        // Active Kokoro-82M neural narration controls
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          val engineTag =
            if (ttsState.stage == TtsEngineStage.FALLBACK_SYSTEM) "System TTS"
            else "KittenTTS · Fast HD"
          val counter =
            if (ttsState.totalChunks > 0 && ttsState.stage != TtsEngineStage.FALLBACK_SYSTEM) {
              " · ${ttsState.currentChunkIndex + 1}/${ttsState.totalChunks}"
            } else ""
          Text(
            text = "$engineTag · $sectionLabel$counter",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSecondaryContainer,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
          )

          IconButton(onClick = onStop, modifier = Modifier.size(28.dp)) {
            Icon(
              Icons.Rounded.Close,
              contentDescription = "Stop reading",
              tint = MaterialTheme.colorScheme.onSecondaryContainer,
              modifier = Modifier.size(18.dp),
            )
          }
        }

        if (ttsState.currentChunkPreview.isNotBlank()) {
          Text(
            text = ttsState.currentChunkPreview,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.85f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
          )
        }

        if (ttsState.totalChunks > 1 && ttsState.stage != TtsEngineStage.FALLBACK_SYSTEM) {
          val sentenceProg =
            ((ttsState.currentChunkIndex + 1).toFloat() / ttsState.totalChunks.toFloat()).coerceIn(0f, 1f)
          LinearProgressIndicator(
            progress = { sentenceProg },
            modifier = Modifier
              .fillMaxWidth()
              .height(3.dp)
              .clip(CircleShape),
            color = MaterialTheme.colorScheme.primary,
            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
          )
        }

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Row(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            if (ttsState.stage != TtsEngineStage.FALLBACK_SYSTEM) {
              FilledTonalIconButton(
                onClick = { onSkipChunk(-1) },
                enabled = ttsState.currentChunkIndex > 0,
                modifier = Modifier.size(32.dp),
              ) {
                Icon(
                  Icons.Rounded.SkipPrevious,
                  contentDescription = "Previous sentence",
                  modifier = Modifier.size(18.dp),
                )
              }

              FilledTonalIconButton(
                onClick = onPauseOrResume,
                modifier = Modifier.size(34.dp),
              ) {
                Icon(
                  imageVector = if (ttsState.isPaused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause,
                  contentDescription = if (ttsState.isPaused) "Resume" else "Pause",
                  modifier = Modifier.size(19.dp),
                )
              }

              FilledTonalIconButton(
                onClick = { onSkipChunk(1) },
                enabled = ttsState.currentChunkIndex < ttsState.totalChunks - 1,
                modifier = Modifier.size(32.dp),
              ) {
                Icon(
                  Icons.Rounded.SkipNext,
                  contentDescription = "Next sentence",
                  modifier = Modifier.size(18.dp),
                )
              }
            }
          }

          Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            if (ttsState.stage != TtsEngineStage.FALLBACK_SYSTEM) {
              TonalChip(
                text = "Voice · ${ttsState.selectedVoice.shortLabel}",
                modifier = Modifier
                  .clip(CircleShape)
                  .clickable { showVoiceDialog = true },
              )
            }
            TonalChip(
              text = "${ttsState.speechRate}x",
              modifier = Modifier
                .clip(CircleShape)
                .clickable(onClick = onCycleSpeed),
            )
          }
        }
      }
    }
  }

  if (showVoiceDialog) {
    AlertDialog(
      onDismissRequest = { showVoiceDialog = false },
      icon = { Icon(Icons.Rounded.RecordVoiceOver, contentDescription = null) },
      title = { Text("Select Offline Neural Voice") },
      text = {
        FlowRow(
          horizontalArrangement = Arrangement.spacedBy(8.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          KokoroVoice.entries.forEach { voice ->
            val selected = voice == ttsState.selectedVoice
            Surface(
              shape = RoundedCornerShape(14.dp),
              color = if (selected) {
                MaterialTheme.colorScheme.primary
              } else {
                MaterialTheme.colorScheme.surfaceContainerHigh
              },
              modifier = Modifier
                .clip(RoundedCornerShape(14.dp))
                .clickable {
                  onSelectVoice(voice)
                  showVoiceDialog = false
                },
            ) {
              Text(
                text = voice.label,
                style = MaterialTheme.typography.labelLarge,
                color = if (selected) {
                  MaterialTheme.colorScheme.onPrimary
                } else {
                  MaterialTheme.colorScheme.onSurface
                },
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
              )
            }
          }
        }
      },
      confirmButton = {
        TextButton(onClick = { showVoiceDialog = false }) {
          Text("Done")
        }
      },
    )
  }
}
