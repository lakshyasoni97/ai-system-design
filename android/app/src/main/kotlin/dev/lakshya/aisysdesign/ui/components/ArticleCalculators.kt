package dev.lakshya.aisysdesign.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Calculate
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val SECONDS_PER_DAY = 86_400.0

@Composable
fun ArticleCalculatorCard(
  calculatorId: String,
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  when (calculatorId) {
    "fund-06-rate-cache" -> Fund06RateCacheCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "fund-07-llm-gpu" -> Fund07LlmGpuCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "session-21-roofline" -> Session21RooflineCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "session-22-ingestion" -> Session22IngestionCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "session-23-chunking" -> Session23ChunkingCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "session-24-embeddings" -> Session24EmbeddingsCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "session-05-vector-index" -> Session05VectorIndexCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
    "session-06-hybrid-rerank" -> Session06HybridRerankCalculator(
      heading = heading,
      accentColor = accentColor,
      containerColor = containerColor,
      onContainerColor = onContainerColor,
    )
  }
}

@Composable
private fun CalcSliderRow(
  label: String,
  valueText: String,
  value: Float,
  minValue: Float,
  maxValue: Float,
  onValueChange: (Float) -> Unit,
  accentColor: Color,
) {
  Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        text = label,
        style = MaterialTheme.typography.labelLarge,
        color = MaterialTheme.colorScheme.onSurface,
        modifier = Modifier.weight(1f),
      )
      Text(
        text = valueText,
        fontFamily = FontFamily.Monospace,
        style = MaterialTheme.typography.labelLarge,
        fontWeight = FontWeight.Bold,
        color = accentColor,
      )
    }
    Slider(
      value = value.coerceIn(minValue, maxValue),
      onValueChange = onValueChange,
      valueRange = minValue..maxValue,
      colors = SliderDefaults.colors(
        thumbColor = accentColor,
        activeTrackColor = accentColor,
      ),
    )
  }
}

@Composable
private fun BindingLimitBar(
  label: String,
  valueText: String,
  fraction: Float,
  isBinding: Boolean,
  accentColor: Color,
) {
  Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
    ) {
      Text(
        text = if (isBinding) "$label ← Binding" else label,
        style = MaterialTheme.typography.labelMedium,
        fontWeight = if (isBinding) FontWeight.Bold else FontWeight.Normal,
        color = if (isBinding) accentColor else MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Text(
        text = valueText,
        fontFamily = FontFamily.Monospace,
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.onSurface,
      )
    }
    LinearProgressIndicator(
      progress = { fraction.coerceIn(0.04f, 1f) },
      modifier = Modifier.fillMaxWidth().height(7.dp).clip(CircleShape),
      color = if (isBinding) accentColor else MaterialTheme.colorScheme.outlineVariant,
      trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
    )
  }
}

@Composable
private fun KpiMetricTile(
  label: String,
  value: String,
  modifier: Modifier = Modifier,
) {
  Surface(
    modifier = modifier,
    shape = RoundedCornerShape(16.dp),
    color = MaterialTheme.colorScheme.surface,
  ) {
    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
      Text(
        text = label,
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Text(
        text = value,
        fontFamily = FontFamily.Monospace,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.onSurface,
      )
    }
  }
}

@Composable
private fun CalculatorShell(
  heading: String,
  subtitle: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
  presets: List<Pair<String, () -> Unit>>,
  content: @Composable () -> Unit,
) {
  Surface(
    shape = RoundedCornerShape(24.dp),
    color = containerColor.copy(alpha = 0.25f),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Column(
      modifier = Modifier.padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Surface(
          shape = RoundedCornerShape(12.dp),
          color = containerColor,
        ) {
          Icon(
            imageVector = Icons.Rounded.Calculate,
            contentDescription = null,
            tint = onContainerColor,
            modifier = Modifier.padding(8.dp).size(18.dp),
          )
        }
        Column(modifier = Modifier.weight(1f)) {
          Text(
            text = heading,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
          )
          Text(
            text = subtitle,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
      }

      Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.fillMaxWidth(),
      ) {
        presets.forEachIndexed { idx, (label, onClick) ->
          Surface(
            shape = CircleShape,
            color = if (idx == 0) MaterialTheme.colorScheme.surface else containerColor,
            modifier = Modifier
              .clip(CircleShape)
              .clickable(onClick = onClick),
          ) {
            Row(
              modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
              if (idx == 0) {
                Icon(
                  imageVector = Icons.Rounded.Refresh,
                  contentDescription = null,
                  tint = MaterialTheme.colorScheme.onSurfaceVariant,
                  modifier = Modifier.size(13.dp),
                )
              }
              Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = if (idx == 0) MaterialTheme.colorScheme.onSurface else onContainerColor,
              )
            }
          }
        }
      }

      HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))

      content()
    }
  }
}

@Composable
private fun Fund06RateCacheCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var requestsPerMin by remember { mutableFloatStateOf(120f) }
  var inputTokens by remember { mutableFloatStateOf(1800f) }
  var estOutputTokens by remember { mutableFloatStateOf(800f) }
  var actualOutputTokens by remember { mutableFloatStateOf(400f) }
  var l2HitPct by remember { mutableFloatStateOf(25f) }
  var maxRpm by remember { mutableFloatStateOf(180f) }
  var maxTpm by remember { mutableFloatStateOf(250_000f) }

  val l1Frac = 0.15
  val l2Frac = min(1.0 - l1Frac, max(0.0, l2HitPct.toDouble() / 100.0))
  val missFrac = max(0.0, 1.0 - l1Frac - l2Frac)
  val effectiveLlmRpm = requestsPerMin.toDouble() * missFrac
  val reserved = inputTokens.roundToInt() + estOutputTokens.roundToInt()
  val actual = inputTokens.roundToInt() + actualOutputTokens.roundToInt()
  val refund = reserved - actual
  val settledTpm = effectiveLlmRpm * actual
  val rpmUtil = (effectiveLlmRpm / max(1.0, maxRpm.toDouble())) * 100.0
  val tpmUtil = (settledTpm / max(1.0, maxTpm.toDouble())) * 100.0
  val bindingLimit = if (tpmUtil >= rpmUtil) "TPM Quota" else "RPM Quota"
  val overLimit = effectiveLlmRpm > maxRpm || settledTpm > maxTpm
  val effLatencyMs = (l1Frac * 0.5) + (l2Frac * 20.0) + (missFrac * 2500.0)
  val maxPct = max(100.0, max(rpmUtil, tpmUtil))

  CalculatorShell(
    heading = heading.ifBlank { "Live Rate-Limit & AI Cache Calculator" },
    subtitle = "Synced 1:1 with evaluate_gateway() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "HR Example" to {
        requestsPerMin = 120f; inputTokens = 1800f; estOutputTokens = 800f
        actualOutputTokens = 400f; l2HitPct = 25f; maxRpm = 180f; maxTpm = 250_000f
      },
      "Flip to RPM-Bound" to {
        requestsPerMin = 260f; inputTokens = 250f; estOutputTokens = 300f
        actualOutputTokens = 120f; l2HitPct = 25f; maxRpm = 180f; maxTpm = 250_000f
      },
    ),
  ) {
    CalcSliderRow("Incoming Requests / Min", "${requestsPerMin.roundToInt()} req/m", requestsPerMin, 20f, 400f, { requestsPerMin = (it / 10f).roundToInt() * 10f }, accentColor)
    CalcSliderRow("Input Tokens / Call", "${inputTokens.roundToInt()} tok", inputTokens, 200f, 6000f, { inputTokens = (it / 100f).roundToInt() * 100f }, accentColor)
    CalcSliderRow("Actual Output Tokens", "${actualOutputTokens.roundToInt()} tok", actualOutputTokens, 50f, 1500f, { actualOutputTokens = (it / 50f).roundToInt() * 50f }, accentColor)
    CalcSliderRow("L2 Semantic Cache Hit %", "${l2HitPct.roundToInt()}%", l2HitPct, 0f, 70f, { l2HitPct = (it / 5f).roundToInt() * 5f }, accentColor)
    CalcSliderRow("Tenant Max TPM Quota", "${(maxTpm / 1000f).roundToInt()}k TPM", maxTpm, 50_000f, 600_000f, { maxTpm = (it / 25_000f).roundToInt() * 25_000f }, accentColor)

    Surface(
      shape = RoundedCornerShape(18.dp),
      color = if (overLimit) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f) else MaterialTheme.colorScheme.surface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit" + if (overLimit) " (429 Throttled)" else " (Within Quota)",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = if (overLimit) MaterialTheme.colorScheme.error else accentColor,
        )
        BindingLimitBar(
          label = "RPM Bucket",
          valueText = "${effectiveLlmRpm.roundToInt()} / ${maxRpm.roundToInt()} (${rpmUtil.roundToInt()}%)",
          fraction = (rpmUtil / maxPct).toFloat(),
          isBinding = bindingLimit == "RPM Quota",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "TPM Bucket (Settled)",
          valueText = "${settledTpm.roundToInt()} / ${maxTpm.roundToInt()} (${tpmUtil.roundToInt()}%)",
          fraction = (tpmUtil / maxPct).toFloat(),
          isBinding = bindingLimit == "TPM Quota",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Post-Stream Refund", "${if (refund >= 0) "+" else ""}$refund tok", Modifier.weight(1f))
      KpiMetricTile("Effective Latency", "${effLatencyMs.roundToInt()} ms", Modifier.weight(1f))
    }
  }
}

@Composable
private fun Fund07LlmGpuCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var dau by remember { mutableFloatStateOf(17_000f) }
  var fanOut by remember { mutableFloatStateOf(4f) }
  var inputTokens by remember { mutableFloatStateOf(3000f) }
  var outputTokens by remember { mutableFloatStateOf(250f) }
  var kvKbPerToken by remember { mutableFloatStateOf(128f) }
  var resolutionPct by remember { mutableFloatStateOf(60f) }

  val avgQps = (dau.toDouble() * 6.0) / SECONDS_PER_DAY
  val peakLlmQps = avgQps * 3.0 * fanOut.toDouble()
  val gpusCompute = (peakLlmQps * outputTokens.toDouble()) / 1500.0
  val streamSeconds = 0.5 + (outputTokens.toDouble() * 0.025)
  val concurrentStreams = peakLlmQps * streamSeconds
  val kvGb = (concurrentStreams * (inputTokens + outputTokens).toDouble() * kvKbPerToken.toDouble()) / 1e6
  val gpusMemory = kvGb / 40.0
  val bindingLimit = if (gpusCompute >= gpusMemory) "Decode Compute" else "KV-Cache Memory"
  val gpusNeeded = ceil(max(gpusCompute, gpusMemory) * 1.3).toInt()
  val costPerCall = ((inputTokens * 1.25) + (outputTokens * 10.0)) / 1e6
  val costPerReq = costPerCall * fanOut.toDouble()
  val costPer1k = costPerReq * 1000.0
  val costPerResolved = costPerReq / max(0.05, resolutionPct.toDouble() / 100.0)
  val maxGpus = max(1.0, max(gpusCompute, gpusMemory))

  CalculatorShell(
    heading = heading.ifBlank { "Live Dual-Constraint Capacity Calculator" },
    subtitle = "Synced 1:1 with estimate() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "Bank Example" to {
        dau = 17_000f; fanOut = 4f; inputTokens = 3000f
        outputTokens = 250f; kvKbPerToken = 128f; resolutionPct = 60f
      },
      "Memory-Bound 70B" to {
        dau = 17_000f; fanOut = 4f; inputTokens = 16_000f
        outputTokens = 250f; kvKbPerToken = 320f; resolutionPct = 60f
      },
    ),
  ) {
    CalcSliderRow("Daily Active Users", "${dau.roundToInt()}", dau, 2000f, 80_000f, { dau = (it / 1000f).roundToInt() * 1000f }, accentColor)
    CalcSliderRow("LLM Fan-Out Calls / Turn", "${fanOut.roundToInt()}x", fanOut, 1f, 8f, { fanOut = it.roundToInt().toFloat() }, accentColor)
    CalcSliderRow("Input Prompt Tokens", "${inputTokens.roundToInt()} tok", inputTokens, 500f, 24_000f, { inputTokens = (it / 500f).roundToInt() * 500f }, accentColor)
    CalcSliderRow("KV Cache / Token (8B vs 70B)", "${kvKbPerToken.roundToInt()} KB", kvKbPerToken, 64f, 320f, { kvKbPerToken = (it / 64f).roundToInt() * 64f }, accentColor)
    CalcSliderRow("Resolution Rate", "${resolutionPct.roundToInt()}%", resolutionPct, 20f, 95f, { resolutionPct = (it / 5f).roundToInt() * 5f }, accentColor)

    Surface(
      shape = RoundedCornerShape(18.dp),
      color = MaterialTheme.colorScheme.surface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit → $gpusNeeded GPUs (1.3× headroom)",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = accentColor,
        )
        BindingLimitBar(
          label = "Decode Compute",
          valueText = String.format(Locale.US, "%.2f GPUs", gpusCompute),
          fraction = (gpusCompute / maxGpus).toFloat(),
          isBinding = bindingLimit == "Decode Compute",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "KV-Cache Memory",
          valueText = String.format(Locale.US, "%.2f GPUs (%.1f GB)", gpusMemory, kvGb),
          fraction = (gpusMemory / maxGpus).toFloat(),
          isBinding = bindingLimit == "KV-Cache Memory",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Peak LLM QPS", String.format(Locale.US, "%.1f", peakLlmQps), Modifier.weight(1f))
      KpiMetricTile("Cost / 1k Turns", String.format(Locale.US, "$%.2f", costPer1k), Modifier.weight(1f))
      KpiMetricTile("Cost / Resolved", String.format(Locale.US, "$%.3f", costPerResolved), Modifier.weight(1f))
    }
  }
}

@Composable
private fun Session21RooflineCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var peakQps by remember { mutableFloatStateOf(20f) }
  var promptTokens by remember { mutableFloatStateOf(3000f) }
  var outputTokens by remember { mutableFloatStateOf(300f) }
  var fertility by remember { mutableFloatStateOf(1.0f) }
  var weightBytes by remember { mutableDoubleStateOf(1.0) }
  var kvBytes by remember { mutableDoubleStateOf(2.0) }

  val effIn = floor(promptTokens.toDouble() * fertility.toDouble()).toInt()
  val effOut = floor(outputTokens.toDouble() * fertility.toDouble()).toInt()
  val ridge = (1979.0 * 1e12) / (3350.0 * 1e9)
  val minTpotMs = ((70.0 * weightBytes) / (3350.0 * 2.0)) * 1000.0
  val kvBytesPerTok = 2.0 * 80.0 * 8.0 * 128.0 * kvBytes
  val usableKvGb = (80.0 * 2.0) * 0.90 - (70.0 * weightBytes)
  val concurrentStreams = peakQps.toDouble() * (0.8 + effOut * 0.035)
  val maxBatchAtSlo = max(1, floor(((0.035 * 1000.0) / max(0.1, minTpotMs)) * 18.0).toInt())
  val replicaTokS = min(maxBatchAtSlo / 0.035, ridge * 12.0)
  val replicasBw = (peakQps.toDouble() * effOut) / max(1.0, replicaTokS)
  val replicasMem = if (usableKvGb > 0) (concurrentStreams * ((effIn + effOut) * kvBytesPerTok / 1e9)) / usableKvGb else Double.POSITIVE_INFINITY
  val bindingLimit = when {
    usableKvGb <= 0 -> "Weights Exceed HBM"
    replicasMem >= replicasBw -> "KV-Cache HBM Memory"
    else -> "Decode HBM Bandwidth"
  }
  val replicasNeeded = if (usableKvGb > 0) ceil(max(replicasMem, replicasBw) * 1.3).toInt() else 0
  val totalGpus = replicasNeeded * 2
  val maxRep = max(1.0, max(if (replicasMem.isFinite()) replicasMem else 0.0, replicasBw))

  CalculatorShell(
    heading = heading.ifBlank { "Live Roofline & KV-Cache Sizer" },
    subtitle = "Synced 1:1 with size_inference_fleet() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "English 70B-FP8" to {
        peakQps = 20f; promptTokens = 3000f; outputTokens = 300f
        fertility = 1.0f; weightBytes = 1.0; kvBytes = 2.0
      },
      "Hindi 2.2× Fertility" to {
        peakQps = 20f; promptTokens = 3000f; outputTokens = 300f
        fertility = 2.2f; weightBytes = 1.0; kvBytes = 2.0
      },
    ),
  ) {
    CalcSliderRow("Peak QPS", "${peakQps.roundToInt()} QPS", peakQps, 5f, 80f, { peakQps = (it / 5f).roundToInt() * 5f }, accentColor)
    CalcSliderRow("Base Prompt Tokens", "${promptTokens.roundToInt()} tok", promptTokens, 500f, 20_000f, { promptTokens = (it / 500f).roundToInt() * 500f }, accentColor)
    CalcSliderRow("Tokenizer Fertility", String.format(Locale.US, "%.1f×", fertility), fertility, 1.0f, 3.0f, { fertility = (it * 5f).roundToInt() / 5f }, accentColor)

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      listOf(1.0 to "FP8 Weights (70GB)", 2.0 to "FP16 (140GB)").forEach { (wb, lbl) ->
        val selected = weightBytes == wb
        Surface(
          shape = CircleShape,
          color = if (selected) accentColor else MaterialTheme.colorScheme.surface,
          modifier = Modifier
            .weight(1f)
            .clip(CircleShape)
            .clickable { weightBytes = wb },
        ) {
          Text(
            text = lbl,
            style = MaterialTheme.typography.labelMedium,
            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
          )
        }
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      listOf(2.0 to "FP16 KV (320KB)", 1.0 to "FP8 KV (160KB)").forEach { (kb, lbl) ->
        val selected = kvBytes == kb
        Surface(
          shape = CircleShape,
          color = if (selected) accentColor else MaterialTheme.colorScheme.surface,
          modifier = Modifier
            .weight(1f)
            .clip(CircleShape)
            .clickable { kvBytes = kb },
        ) {
          Text(
            text = lbl,
            style = MaterialTheme.typography.labelMedium,
            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
          )
        }
      }
    }

    Surface(
      shape = RoundedCornerShape(18.dp),
      color = if (usableKvGb <= 0) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f) else MaterialTheme.colorScheme.surface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit" + if (totalGpus > 0) " → $totalGpus H100s" else "",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = if (usableKvGb <= 0) MaterialTheme.colorScheme.error else accentColor,
        )
        BindingLimitBar(
          label = "Decode HBM Bandwidth",
          valueText = String.format(Locale.US, "%.2f replicas", replicasBw),
          fraction = (replicasBw / maxRep).toFloat(),
          isBinding = bindingLimit == "Decode HBM Bandwidth",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "KV-Cache HBM Memory",
          valueText = if (replicasMem.isFinite()) String.format(Locale.US, "%.2f replicas", replicasMem) else "OOM",
          fraction = if (replicasMem.isFinite()) (replicasMem / maxRep).toFloat() else 1f,
          isBinding = bindingLimit != "Decode HBM Bandwidth",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Eff. Tokens", "$effIn/$effOut", Modifier.weight(1f))
      KpiMetricTile("Streams", "${concurrentStreams.roundToInt()}", Modifier.weight(1f))
      KpiMetricTile("H100 GPUs", if (totalGpus > 0) "$totalGpus" else "TP≥4", Modifier.weight(1f))
    }
  }
}

@Composable
private fun Session22IngestionCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var totalDocsM by remember { mutableFloatStateOf(100f) }
  var ocrPct by remember { mutableFloatStateOf(25f) }
  var vlmPct by remember { mutableFloatStateOf(5f) }
  var dedupPct by remember { mutableFloatStateOf(12f) }
  var backfillHours by remember { mutableFloatStateOf(72f) }
  var cpuPagesPerSec by remember { mutableFloatStateOf(45f) }
  var layoutPct by remember { mutableFloatStateOf(10f) }

  val textPct = max(0.0, 100.0 - ocrPct - layoutPct - vlmPct)
  val effDocs = totalDocsM.toDouble() * 1_000_000.0 * (1.0 - dedupPct / 100.0)
  val totalPages = effDocs * 8.0
  val cpuPages = totalPages * ((textPct + ocrPct) / 100.0)
  val gpuPages = totalPages * ((layoutPct + vlmPct) / 100.0)
  val vlmPages = totalPages * (vlmPct / 100.0)
  val windowS = max(1.0, backfillHours.toDouble() * 3600.0)

  val cpuWorkers = ceil((cpuPages / (windowS * max(1.0, cpuPagesPerSec.toDouble()))) * 1.3).toInt()
  val gpuWorkers = ceil((gpuPages / (windowS * 6.0)) * 1.3).toInt()
  val bindingLimit = if (gpuWorkers >= cpuWorkers) "GPU Layout/VLM Fleet" else "CPU Text/OCR Fleet"
  val vlmCostUsd = (vlmPages / 1000.0) * 0.25
  val maxWorkers = max(1.0, max(cpuWorkers, gpuWorkers).toDouble())

  CalculatorShell(
    heading = heading.ifBlank { "Live Ingestion Fleet Sizer" },
    subtitle = "Synced 1:1 with size_ingestion_pipeline() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "Balanced Mix" to {
        totalDocsM = 100f; ocrPct = 25f; layoutPct = 10f; vlmPct = 5f
        dedupPct = 12f; backfillHours = 72f; cpuPagesPerSec = 45f
      },
      "Scan-Heavy Archive" to {
        totalDocsM = 100f; ocrPct = 55f; layoutPct = 7f; vlmPct = 3f
        dedupPct = 12f; backfillHours = 72f; cpuPagesPerSec = 15f
      },
    ),
  ) {
    CalcSliderRow("Total Docs", "${totalDocsM.roundToInt()}M", totalDocsM, 10f, 200f, { totalDocsM = (it / 10f).roundToInt() * 10f }, accentColor)
    CalcSliderRow("OCR Scan Share", "${ocrPct.roundToInt()}%", ocrPct, 5f, 65f, { ocrPct = (it / 5f).roundToInt() * 5f }, accentColor)
    CalcSliderRow("VLM Visual Share", "${vlmPct.roundToInt()}%", vlmPct, 1f, 25f, { vlmPct = it.roundToInt().toFloat() }, accentColor)
    CalcSliderRow("Backfill Window", "${backfillHours.roundToInt()}h", backfillHours, 12f, 168f, { backfillHours = (it / 12f).roundToInt() * 12f }, accentColor)
    CalcSliderRow("CPU Speed", "${cpuPagesPerSec.roundToInt()} pg/s", cpuPagesPerSec, 10f, 80f, { cpuPagesPerSec = (it / 5f).roundToInt() * 5f }, accentColor)

    Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = accentColor,
        )
        BindingLimitBar(
          label = "GPU Layout/VLM Pool",
          valueText = "$gpuWorkers workers",
          fraction = (gpuWorkers / maxWorkers).toFloat(),
          isBinding = bindingLimit == "GPU Layout/VLM Fleet",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "CPU Text/OCR Pool",
          valueText = "$cpuWorkers workers",
          fraction = (cpuWorkers / maxWorkers).toFloat(),
          isBinding = bindingLimit == "CPU Text/OCR Fleet",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Eff. Pages", String.format(Locale.US, "%.0fM", totalPages / 1e6), Modifier.weight(1f))
      KpiMetricTile("VLM Spend", String.format(Locale.US, "$%,.0f", vlmCostUsd), Modifier.weight(1f))
      KpiMetricTile("Total Pods", "${cpuWorkers + gpuWorkers}", Modifier.weight(1f))
    }
  }
}

@Composable
private fun Session23ChunkingCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var chunkTokens by remember { mutableFloatStateOf(512f) }
  var overlapPct by remember { mutableFloatStateOf(15f) }
  var topK by remember { mutableFloatStateOf(10f) }
  var parentMult by remember { mutableFloatStateOf(2.0f) }
  var ramBudgetGb by remember { mutableFloatStateOf(300f) }

  val stride = max(64, floor(chunkTokens.toDouble() * (1.0 - overlapPct / 100.0)).toInt())
  val chunksPerDoc = ceil(3200.0 / stride).toInt()
  val totalChunks = 10_000_000.0 * chunksPerDoc
  val indexRamGb = (totalChunks * 1536.0 * 1.0 * 1.5) / 1e9
  val retrievedTokens = floor(topK.toDouble() * chunkTokens.toDouble() * parentMult.toDouble()).toInt()
  val ramUtilPct = (indexRamGb / max(1.0, ramBudgetGb.toDouble())) * 100.0
  val ctxUtilPct = (retrievedTokens / 8000.0) * 100.0
  val bindingLimit = if (ctxUtilPct >= ramUtilPct) "Context Token Budget" else "Index RAM Budget"
  val overBudget = indexRamGb > ramBudgetGb || retrievedTokens > 8000

  CalculatorShell(
    heading = heading.ifBlank { "Live Chunking RAM vs. Context Sizer" },
    subtitle = "Synced 1:1 with evaluate_chunking() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "Baseline 512t" to {
        chunkTokens = 512f; overlapPct = 15f; topK = 10f; parentMult = 2.0f; ramBudgetGb = 300f
      },
      "Small-Child 256t" to {
        chunkTokens = 256f; overlapPct = 15f; topK = 10f; parentMult = 2.0f; ramBudgetGb = 300f
      },
    ),
  ) {
    CalcSliderRow("Chunk Size", "${chunkTokens.roundToInt()} tok", chunkTokens, 128f, 1024f, { chunkTokens = (it / 64f).roundToInt() * 64f }, accentColor)
    CalcSliderRow("Overlap", "${overlapPct.roundToInt()}%", overlapPct, 0f, 30f, { overlapPct = (it / 5f).roundToInt() * 5f }, accentColor)
    CalcSliderRow("Top-K Hits", "${topK.roundToInt()} chunks", topK, 4f, 24f, { topK = it.roundToInt().toFloat() }, accentColor)
    CalcSliderRow("Parent Expansion", String.format(Locale.US, "%.1f×", parentMult), parentMult, 1.0f, 4.0f, { parentMult = (it * 2f).roundToInt() / 2f }, accentColor)

    Surface(
      shape = RoundedCornerShape(18.dp),
      color = if (overBudget) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f) else MaterialTheme.colorScheme.surface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit" + if (overBudget) " (Over Budget)" else " (Healthy)",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = if (overBudget) MaterialTheme.colorScheme.error else accentColor,
        )
        BindingLimitBar(
          label = "Context Budget (8K)",
          valueText = "$retrievedTokens tok (${String.format(Locale.US, "%.0f%%", ctxUtilPct)})",
          fraction = (ctxUtilPct / 100.0).toFloat(),
          isBinding = bindingLimit == "Context Token Budget",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "Index RAM (${ramBudgetGb.roundToInt()} GB)",
          valueText = "${String.format(Locale.US, "%.1f", indexRamGb)} GB (${String.format(Locale.US, "%.0f%%", ramUtilPct)})",
          fraction = (ramUtilPct / 100.0).toFloat(),
          isBinding = bindingLimit == "Index RAM Budget",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Stride", "$stride tok", Modifier.weight(1f))
      KpiMetricTile("Chunks/Doc", "$chunksPerDoc", Modifier.weight(1f))
      KpiMetricTile("Total Vectors", String.format(Locale.US, "%.0fM", totalChunks / 1e6), Modifier.weight(1f))
    }
  }
}

@Composable
private fun Session24EmbeddingsCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var newDims by remember { mutableIntStateOf(512) }
  var newBytes by remember { mutableIntStateOf(1) }
  var numGpus by remember { mutableFloatStateOf(24f) }
  var chunksPerSecPerGpu by remember { mutableFloatStateOf(1200f) }
  var slaHours by remember { mutableFloatStateOf(72f) }
  var ramBudgetGb by remember { mutableFloatStateOf(850f) }

  val oldRamGb = (100_000_000.0 * 1536.0 * 4.0 * 1.5) / 1e9
  val newRamGb = (100_000_000.0 * newDims * newBytes * 1.5) / 1e9
  val shadowPeakRamGb = oldRamGb + newRamGb
  val ramUtilPct = (shadowPeakRamGb / max(1.0, ramBudgetGb.toDouble())) * 100.0
  val backfillHours = 100_000_000.0 / (max(1.0, chunksPerSecPerGpu.toDouble()) * max(1.0, numGpus.toDouble()) * 3600.0)
  val slaUtilPct = (backfillHours / max(1.0, slaHours.toDouble())) * 100.0
  val bindingLimit = if (ramUtilPct >= slaUtilPct) "Shadow Migration Peak RAM" else "Backfill GPU Time SLA"
  val savingsPct = ((oldRamGb - newRamGb) / oldRamGb) * 100.0
  val overLimit = shadowPeakRamGb > ramBudgetGb || backfillHours > slaHours

  CalculatorShell(
    heading = heading.ifBlank { "Live Matryoshka & Shadow Migration Sizer" },
    subtitle = "Synced 1:1 with plan_embedding_migration() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "24-GPU Matryoshka" to {
        newDims = 512; newBytes = 1; numGpus = 24f; chunksPerSecPerGpu = 1200f; slaHours = 72f; ramBudgetGb = 850f
      },
      "2-GPU Tight SLA" to {
        newDims = 512; newBytes = 1; numGpus = 2f; chunksPerSecPerGpu = 300f; slaHours = 24f; ramBudgetGb = 1200f
      },
    ),
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      listOf(256 to "256-d", 512 to "512-d (MRL)", 1536 to "1536-d").forEach { (d, lbl) ->
        val selected = newDims == d
        Surface(
          shape = CircleShape,
          color = if (selected) accentColor else MaterialTheme.colorScheme.surface,
          modifier = Modifier.weight(1f).clip(CircleShape).clickable { newDims = d },
        ) {
          Text(
            text = lbl,
            style = MaterialTheme.typography.labelMedium,
            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
          )
        }
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      listOf(1 to "INT8 (1B)", 2 to "FP16 (2B)", 4 to "FP32 (4B)").forEach { (b, lbl) ->
        val selected = newBytes == b
        Surface(
          shape = CircleShape,
          color = if (selected) accentColor else MaterialTheme.colorScheme.surface,
          modifier = Modifier.weight(1f).clip(CircleShape).clickable { newBytes = b },
        ) {
          Text(
            text = lbl,
            style = MaterialTheme.typography.labelMedium,
            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
          )
        }
      }
    }

    CalcSliderRow("Backfill GPUs", "${numGpus.roundToInt()} GPUs", numGpus, 2f, 48f, { numGpus = (it / 2f).roundToInt() * 2f }, accentColor)
    CalcSliderRow("Cluster RAM Budget", "${ramBudgetGb.roundToInt()} GB", ramBudgetGb, 500f, 1500f, { ramBudgetGb = (it / 50f).roundToInt() * 50f }, accentColor)

    Surface(
      shape = RoundedCornerShape(18.dp),
      color = if (overLimit) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f) else MaterialTheme.colorScheme.surface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = if (overLimit) MaterialTheme.colorScheme.error else accentColor,
        )
        BindingLimitBar(
          label = "Shadow Peak RAM (v1 + v2)",
          valueText = String.format(Locale.US, "%.1f GB (%.0f%%)", shadowPeakRamGb, ramUtilPct),
          fraction = (ramUtilPct / 100.0).toFloat(),
          isBinding = bindingLimit == "Shadow Migration Peak RAM",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "GPU Backfill Time",
          valueText = String.format(Locale.US, "%.2fh / %.0fh", backfillHours, slaHours),
          fraction = (slaUtilPct / 100.0).toFloat(),
          isBinding = bindingLimit == "Backfill GPU Time SLA",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("New RAM", String.format(Locale.US, "%.1f GB", newRamGb), Modifier.weight(1f))
      KpiMetricTile("Savings", String.format(Locale.US, "%.1f%%", savingsPct), Modifier.weight(1f))
      KpiMetricTile("Backfill", String.format(Locale.US, "%.2fh", backfillHours), Modifier.weight(1f))
    }
  }
}

@Composable
private fun Session05VectorIndexCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var bytesPerDim by remember { mutableDoubleStateOf(1.0) }
  var hnswM by remember { mutableFloatStateOf(16f) }
  var peakQps by remember { mutableFloatStateOf(150f) }
  var filterPct by remember { mutableFloatStateOf(10f) }

  val vectorGb = (100_000_000.0 * 1536.0 * bytesPerDim) / 1e9
  val graphGb = (100_000_000.0 * hnswM.toDouble() * 8.0 * 1.3) / 1e9
  val totalIndexGb = vectorGb + graphGb
  val shardsRam = ceil(totalIndexGb / 64.0).toInt()
  val shardsQps = ceil((peakQps.toDouble() / 250.0) * 1.3).toInt()
  val shardsNeeded = max(shardsRam, shardsQps)
  val bindingLimit = if (shardsRam >= shardsQps) "Shard RAM Capacity" else "Shard QPS Throughput"
  val postFilterSurvivors = (20.0 * (filterPct / 100.0) * 10.0).roundToInt() / 10.0
  val maxShards = max(1.0, shardsNeeded.toDouble())

  CalculatorShell(
    heading = heading.ifBlank { "Live 100M Vector Index & Filter Sizer" },
    subtitle = "Synced 1:1 with size_vector_index() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "INT8 Baseline" to { bytesPerDim = 1.0; hnswM = 16f; peakQps = 150f; filterPct = 10f },
      "FP32 Raw" to { bytesPerDim = 4.0; hnswM = 16f; peakQps = 150f; filterPct = 10f },
      "Binary + 450 QPS" to { bytesPerDim = 0.125; hnswM = 16f; peakQps = 450f; filterPct = 1f },
    ),
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
      listOf(4.0 to "FP32", 2.0 to "FP16", 1.0 to "INT8", 0.125 to "Binary").forEach { (b, lbl) ->
        val selected = bytesPerDim == b
        Surface(
          shape = CircleShape,
          color = if (selected) accentColor else MaterialTheme.colorScheme.surface,
          modifier = Modifier.weight(1f).clip(CircleShape).clickable { bytesPerDim = b },
        ) {
          Text(
            text = lbl,
            style = MaterialTheme.typography.labelMedium,
            color = if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 8.dp),
          )
        }
      }
    }

    CalcSliderRow("HNSW M (Links)", "M = ${hnswM.roundToInt()}", hnswM, 8f, 64f, { hnswM = (it / 8f).roundToInt() * 8f }, accentColor)
    CalcSliderRow("Peak QPS", "${peakQps.roundToInt()} QPS", peakQps, 50f, 600f, { peakQps = (it / 50f).roundToInt() * 50f }, accentColor)
    CalcSliderRow("Filter Selectivity", "${filterPct.roundToInt()}%", filterPct, 1f, 50f, { filterPct = it.roundToInt().toFloat() }, accentColor)

    Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.fillMaxWidth()) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = "Binding Limit: $bindingLimit → $shardsNeeded shards",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = accentColor,
        )
        BindingLimitBar(
          label = "Shard RAM (64 GB/shard)",
          valueText = "$shardsRam shards (${String.format(Locale.US, "%.1f", totalIndexGb)} GB)",
          fraction = (shardsRam / maxShards).toFloat(),
          isBinding = bindingLimit == "Shard RAM Capacity",
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "Shard QPS (250 QPS/shard)",
          valueText = "$shardsQps shards (${peakQps.roundToInt()} QPS)",
          fraction = (shardsQps / maxShards).toFloat(),
          isBinding = bindingLimit == "Shard QPS Throughput",
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Vectors", String.format(Locale.US, "%.1f GB", vectorGb), Modifier.weight(1f))
      KpiMetricTile("Graph Links", String.format(Locale.US, "%.1f GB", graphGb), Modifier.weight(1f))
      KpiMetricTile("Post-Filter Hits", "$postFilterSurvivors / 20", Modifier.weight(1f))
    }
  }
}

@Composable
private fun Session06HybridRerankCalculator(
  heading: String,
  accentColor: Color,
  containerColor: Color,
  onContainerColor: Color,
) {
  var peakQps by remember { mutableFloatStateOf(80f) }
  var rerankK by remember { mutableFloatStateOf(100f) }
  var batchSize by remember { mutableFloatStateOf(32f) }
  var msPerBatch by remember { mutableFloatStateOf(38f) }

  val stage1Ms = max(35.0, 45.0) + 5.0
  val batchesPerQuery = ceil(rerankK.toDouble() / max(1.0, batchSize.toDouble())).toInt()
  val stage2Ms = batchesPerQuery * msPerBatch.toDouble()
  val totalMs = stage1Ms + stage2Ms
  val utilPct = (totalMs / 350.0) * 100.0
  val rerankGpus = ceil(((peakQps.toDouble() * batchesPerQuery) / 26.0) * 1.3).toInt()
  val overBudget = totalMs > 350.0

  CalculatorShell(
    heading = heading.ifBlank { "Live Hybrid & Reranker Latency Sizer" },
    subtitle = "Synced 1:1 with size_hybrid_rerank() Python code",
    accentColor = accentColor,
    containerColor = containerColor,
    onContainerColor = onContainerColor,
    presets = listOf(
      "Baseline Top-100" to { peakQps = 80f; rerankK = 100f; batchSize = 32f; msPerBatch = 38f },
      "Overloaded Top-250" to { peakQps = 80f; rerankK = 250f; batchSize = 32f; msPerBatch = 38f },
    ),
  ) {
    CalcSliderRow("Peak QPS", "${peakQps.roundToInt()} QPS", peakQps, 20f, 200f, { peakQps = (it / 20f).roundToInt() * 20f }, accentColor)
    CalcSliderRow("Stage 2 Rerank K", "Top ${rerankK.roundToInt()}", rerankK, 20f, 300f, { rerankK = (it / 10f).roundToInt() * 10f }, accentColor)
    CalcSliderRow("GPU Batch Size", "${batchSize.roundToInt()} pairs", batchSize, 16f, 64f, { batchSize = (it / 8f).roundToInt() * 8f }, accentColor)
    CalcSliderRow("Time / Batch", "${msPerBatch.roundToInt()} ms", msPerBatch, 15f, 60f, { msPerBatch = it.roundToInt().toFloat() }, accentColor)

    Surface(
      shape = RoundedCornerShape(18.dp),
      color = if (overBudget) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f) else MaterialTheme.colorScheme.surface,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
          text = if (overBudget) "Over 350ms P99 Budget (${totalMs.roundToInt()} ms)" else "Within 350ms P99 Budget (${totalMs.roundToInt()} ms)",
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.Bold,
          color = if (overBudget) MaterialTheme.colorScheme.error else accentColor,
        )
        BindingLimitBar(
          label = "Stage 1 (BM25 || Dense + RRF)",
          valueText = "${stage1Ms.roundToInt()} ms",
          fraction = (stage1Ms / 350.0).toFloat(),
          isBinding = false,
          accentColor = accentColor,
        )
        BindingLimitBar(
          label = "Stage 2 Cross-Encoder ($batchesPerQuery batches)",
          valueText = "${stage2Ms.roundToInt()} ms (${String.format(Locale.US, "%.0f%%", utilPct)} total)",
          fraction = (totalMs / 350.0).toFloat(),
          isBinding = true,
          accentColor = accentColor,
        )
      }
    }

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
      KpiMetricTile("Total P99", "${totalMs.roundToInt()} ms", Modifier.weight(1f))
      KpiMetricTile("Batches/Q", "$batchesPerQuery", Modifier.weight(1f))
      KpiMetricTile("Rerank GPUs", "$rerankGpus", Modifier.weight(1f))
    }
  }
}
