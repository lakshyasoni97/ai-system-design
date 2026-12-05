package dev.lakshya.aisysdesign.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import dev.lakshya.aisysdesign.data.ThemeMode

private val BuckwheatLightColorScheme = lightColorScheme(
  primary = SagePrimaryLight,
  onPrimary = OnSageLight,
  primaryContainer = SageContainerLight,
  onPrimaryContainer = OnSageContainerLight,
  secondary = TerracottaSecondaryLight,
  onSecondary = OnTerracottaLight,
  secondaryContainer = TerracottaContainerLight,
  onSecondaryContainer = OnTerracottaContainerLight,
  tertiary = AmberTertiaryLight,
  tertiaryContainer = AmberContainerLight,
  onTertiaryContainer = OnAmberContainerLight,
  background = OatBackgroundLight,
  onBackground = OatOnSurfaceLight,
  surface = OatBackgroundLight,
  onSurface = OatOnSurfaceLight,
  surfaceVariant = OatSurfaceLight,
  onSurfaceVariant = OatOnSurfaceVariantLight,
  outline = OatOutlineLight,
  outlineVariant = OatOutlineVariantLight,
  surfaceContainerLowest = OatBackgroundLight,
  surfaceContainerLow = OatSurfaceLowLight,
  surfaceContainer = OatSurfaceLight,
  surfaceContainerHigh = OatSurfaceHighLight,
  surfaceContainerHighest = OatSurfaceHighestLight,
)

private val SepiaLightColorScheme = lightColorScheme(
  primary = SepiaPrimary,
  onPrimary = SepiaOnPrimary,
  primaryContainer = SepiaPrimaryContainer,
  onPrimaryContainer = SepiaOnPrimaryContainer,
  secondary = SepiaSecondary,
  onSecondary = SepiaOnSecondary,
  secondaryContainer = SepiaSecondaryContainer,
  onSecondaryContainer = SepiaOnSecondaryContainer,
  tertiary = AmberTertiaryLight,
  tertiaryContainer = AmberContainerLight,
  onTertiaryContainer = OnAmberContainerLight,
  background = SepiaBackground,
  onBackground = SepiaOnSurface,
  surface = SepiaBackground,
  onSurface = SepiaOnSurface,
  surfaceVariant = SepiaSurface,
  onSurfaceVariant = SepiaOnSurfaceVariant,
  outline = SepiaOutline,
  outlineVariant = SepiaOutlineVariant,
  surfaceContainerLowest = SepiaSurfaceLow,
  surfaceContainerLow = SepiaSurfaceLow,
  surfaceContainer = SepiaSurface,
  surfaceContainerHigh = SepiaSurfaceHigh,
  surfaceContainerHighest = SepiaSurfaceHighest,
)

private val SageLightColorScheme = lightColorScheme(
  primary = SagePaperPrimary,
  onPrimary = SagePaperOnPrimary,
  primaryContainer = SagePaperPrimaryContainer,
  onPrimaryContainer = SagePaperOnPrimaryContainer,
  secondary = SagePaperSecondary,
  onSecondary = SagePaperOnSecondary,
  secondaryContainer = SagePaperSecondaryContainer,
  onSecondaryContainer = SagePaperOnSecondaryContainer,
  tertiary = AmberTertiaryLight,
  tertiaryContainer = AmberContainerLight,
  onTertiaryContainer = OnAmberContainerLight,
  background = SagePaperBackground,
  onBackground = SagePaperOnSurface,
  surface = SagePaperBackground,
  onSurface = SagePaperOnSurface,
  surfaceVariant = SagePaperSurface,
  onSurfaceVariant = SagePaperOnSurfaceVariant,
  outline = SagePaperOutline,
  outlineVariant = SagePaperOutlineVariant,
  surfaceContainerLowest = SagePaperSurfaceLow,
  surfaceContainerLow = SagePaperSurfaceLow,
  surfaceContainer = SagePaperSurface,
  surfaceContainerHigh = SagePaperSurfaceHigh,
  surfaceContainerHighest = SagePaperSurfaceHighest,
)

private val BuckwheatDarkColorScheme = darkColorScheme(
  primary = SagePrimaryDark,
  onPrimary = OnSageDark,
  primaryContainer = SageContainerDark,
  onPrimaryContainer = OnSageContainerDark,
  secondary = TerracottaSecondaryDark,
  onSecondary = OnTerracottaDark,
  secondaryContainer = TerracottaContainerDark,
  onSecondaryContainer = OnTerracottaContainerDark,
  tertiary = AmberTertiaryDark,
  tertiaryContainer = AmberContainerDark,
  onTertiaryContainer = OnAmberContainerDark,
  background = CharcoalBackgroundDark,
  onBackground = CharcoalOnSurfaceDark,
  surface = CharcoalBackgroundDark,
  onSurface = CharcoalOnSurfaceDark,
  surfaceVariant = CharcoalSurfaceDark,
  onSurfaceVariant = CharcoalOnSurfaceVariantDark,
  outline = CharcoalOutlineDark,
  outlineVariant = CharcoalOutlineVariantDark,
  surfaceContainerLowest = CharcoalBackgroundDark,
  surfaceContainerLow = CharcoalSurfaceLowDark,
  surfaceContainer = CharcoalSurfaceDark,
  surfaceContainerHigh = CharcoalSurfaceHighDark,
  surfaceContainerHighest = CharcoalSurfaceHighestDark,
)

private val AmoledDarkColorScheme = darkColorScheme(
  primary = AmoledPrimary,
  onPrimary = AmoledOnPrimary,
  primaryContainer = AmoledPrimaryContainer,
  onPrimaryContainer = AmoledOnPrimaryContainer,
  secondary = TerracottaSecondaryDark,
  onSecondary = OnTerracottaDark,
  secondaryContainer = TerracottaContainerDark,
  onSecondaryContainer = OnTerracottaContainerDark,
  tertiary = AmberTertiaryDark,
  tertiaryContainer = AmberContainerDark,
  onTertiaryContainer = OnAmberContainerDark,
  background = AmoledBackground,
  onBackground = AmoledOnSurface,
  surface = AmoledBackground,
  onSurface = AmoledOnSurface,
  surfaceVariant = AmoledSurface,
  onSurfaceVariant = AmoledOnSurfaceVariant,
  outline = AmoledOutline,
  outlineVariant = AmoledOutlineVariant,
  surfaceContainerLowest = AmoledBackground,
  surfaceContainerLow = AmoledSurfaceLow,
  surfaceContainer = AmoledSurface,
  surfaceContainerHigh = AmoledSurfaceHigh,
  surfaceContainerHighest = AmoledSurfaceHighest,
)

@Composable
fun SysDesignTheme(
  themeMode: ThemeMode = ThemeMode.SYSTEM,
  dynamicColor: Boolean = true,
  content: @Composable () -> Unit,
) {
  val systemDark = isSystemInDarkTheme()
  val colorScheme =
    when (themeMode) {
      ThemeMode.SEPIA -> SepiaLightColorScheme
      ThemeMode.SAGE -> SageLightColorScheme
      ThemeMode.AMOLED -> AmoledDarkColorScheme
      ThemeMode.LIGHT ->
        if (dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          dynamicLightColorScheme(LocalContext.current)
        } else {
          BuckwheatLightColorScheme
        }
      ThemeMode.DARK ->
        if (dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          dynamicDarkColorScheme(LocalContext.current)
        } else {
          BuckwheatDarkColorScheme
        }
      ThemeMode.SYSTEM ->
        when {
          dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (systemDark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
          }
          systemDark -> BuckwheatDarkColorScheme
          else -> BuckwheatLightColorScheme
        }
    }

  MaterialTheme(
    colorScheme = colorScheme,
    typography = Typography,
    content = content,
  )
}
