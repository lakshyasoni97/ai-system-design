package dev.lakshya.aisysdesign.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

enum class ThemeMode(val label: String) {
  SYSTEM("Auto"),
  LIGHT("Light"),
  SEPIA("Sepia"),
  SAGE("Sage"),
  DARK("Dark"),
  AMOLED("OLED"),
}

enum class ReaderFontFamily(val label: String) {
  SANS("Sans"),
  SERIF("Book Serif"),
  MONO("Mono"),
}

enum class ReaderLineSpacing(val label: String, val multiplier: Float) {
  COMPACT("Compact", 1.42f),
  NORMAL("Normal", 1.64f),
  RELAXED("Relaxed", 1.90f),
}

enum class ReaderTextAlign(val label: String) {
  LEFT("Left"),
  JUSTIFY("Justify"),
}

enum class ReaderFontWeight(val label: String) {
  REGULAR("Regular"),
  MEDIUM("Medium"),
}

data class UserPrefs(
  val themeMode: ThemeMode = ThemeMode.SYSTEM,
  val useDynamicColor: Boolean = true,
  val reminderEnabled: Boolean = false,
  val reminderHour: Int = 20,
  val reminderMinute: Int = 30,
  val readerFont: ReaderFontFamily = ReaderFontFamily.SANS,
  val fontSizeSp: Int = 16,
  val lineSpacing: ReaderLineSpacing = ReaderLineSpacing.NORMAL,
  val textAlign: ReaderTextAlign = ReaderTextAlign.LEFT,
  val fontWeight: ReaderFontWeight = ReaderFontWeight.REGULAR,
  val warmthLevel: Float = 0f,
  val dimmerLevel: Float = 0f,
  val bionicReading: Boolean = false,
  val keepScreenOn: Boolean = false,
)

class UserPreferencesRepository(context: Context) {
  private val prefs = context.getSharedPreferences("sysdesign_user_prefs_v1", Context.MODE_PRIVATE)

  private val _userPrefs = MutableStateFlow(loadPrefs())
  val userPrefs: StateFlow<UserPrefs> = _userPrefs.asStateFlow()

  private fun loadPrefs(): UserPrefs {
    val modeName = prefs.getString("theme_mode", ThemeMode.SYSTEM.name) ?: ThemeMode.SYSTEM.name
    val mode = runCatching { ThemeMode.valueOf(modeName) }.getOrDefault(ThemeMode.SYSTEM)
    val fontName = prefs.getString("reader_font", ReaderFontFamily.SANS.name) ?: ReaderFontFamily.SANS.name
    val font = runCatching { ReaderFontFamily.valueOf(fontName) }.getOrDefault(ReaderFontFamily.SANS)
    val spacingName = prefs.getString("reader_spacing", ReaderLineSpacing.NORMAL.name) ?: ReaderLineSpacing.NORMAL.name
    val spacing = runCatching { ReaderLineSpacing.valueOf(spacingName) }.getOrDefault(ReaderLineSpacing.NORMAL)
    val alignName = prefs.getString("reader_align", ReaderTextAlign.LEFT.name) ?: ReaderTextAlign.LEFT.name
    val align = runCatching { ReaderTextAlign.valueOf(alignName) }.getOrDefault(ReaderTextAlign.LEFT)
    val weightName = prefs.getString("reader_weight", ReaderFontWeight.REGULAR.name) ?: ReaderFontWeight.REGULAR.name
    val weight = runCatching { ReaderFontWeight.valueOf(weightName) }.getOrDefault(ReaderFontWeight.REGULAR)

    return UserPrefs(
      themeMode = mode,
      useDynamicColor = prefs.getBoolean("dynamic_color", true),
      reminderEnabled = prefs.getBoolean("reminder_enabled", false),
      reminderHour = prefs.getInt("reminder_hour", 20),
      reminderMinute = prefs.getInt("reminder_minute", 30),
      readerFont = font,
      fontSizeSp = prefs.getInt("reader_font_size_sp", 16).coerceIn(14, 24),
      lineSpacing = spacing,
      textAlign = align,
      fontWeight = weight,
      warmthLevel = prefs.getFloat("reader_warmth", 0f).coerceIn(0f, 0.45f),
      dimmerLevel = prefs.getFloat("reader_dimmer", 0f).coerceIn(0f, 0.55f),
      bionicReading = prefs.getBoolean("reader_bionic", false),
      keepScreenOn = prefs.getBoolean("reader_keep_screen_on", false),
    )
  }

  fun setThemeMode(mode: ThemeMode) {
    prefs.edit().putString("theme_mode", mode.name).apply()
    _userPrefs.update { it.copy(themeMode = mode) }
  }

  fun setDynamicColor(enabled: Boolean) {
    prefs.edit().putBoolean("dynamic_color", enabled).apply()
    _userPrefs.update { it.copy(useDynamicColor = enabled) }
  }

  fun setReaderFont(font: ReaderFontFamily) {
    prefs.edit().putString("reader_font", font.name).apply()
    _userPrefs.update { it.copy(readerFont = font) }
  }

  fun setFontSizeSp(sizeSp: Int) {
    val clamped = sizeSp.coerceIn(14, 24)
    prefs.edit().putInt("reader_font_size_sp", clamped).apply()
    _userPrefs.update { it.copy(fontSizeSp = clamped) }
  }

  fun setLineSpacing(spacing: ReaderLineSpacing) {
    prefs.edit().putString("reader_spacing", spacing.name).apply()
    _userPrefs.update { it.copy(lineSpacing = spacing) }
  }

  fun setTextAlign(align: ReaderTextAlign) {
    prefs.edit().putString("reader_align", align.name).apply()
    _userPrefs.update { it.copy(textAlign = align) }
  }

  fun setFontWeight(weight: ReaderFontWeight) {
    prefs.edit().putString("reader_weight", weight.name).apply()
    _userPrefs.update { it.copy(fontWeight = weight) }
  }

  fun setWarmthLevel(level: Float) {
    val clamped = level.coerceIn(0f, 0.45f)
    prefs.edit().putFloat("reader_warmth", clamped).apply()
    _userPrefs.update { it.copy(warmthLevel = clamped) }
  }

  fun setDimmerLevel(level: Float) {
    val clamped = level.coerceIn(0f, 0.55f)
    prefs.edit().putFloat("reader_dimmer", clamped).apply()
    _userPrefs.update { it.copy(dimmerLevel = clamped) }
  }

  fun setBionicReading(enabled: Boolean) {
    prefs.edit().putBoolean("reader_bionic", enabled).apply()
    _userPrefs.update { it.copy(bionicReading = enabled) }
  }

  fun setKeepScreenOn(enabled: Boolean) {
    prefs.edit().putBoolean("reader_keep_screen_on", enabled).apply()
    _userPrefs.update { it.copy(keepScreenOn = enabled) }
  }

  fun applyBookLookPreset() {
    prefs.edit()
      .putString("theme_mode", ThemeMode.SEPIA.name)
      .putString("reader_font", ReaderFontFamily.SERIF.name)
      .putString("reader_spacing", ReaderLineSpacing.RELAXED.name)
      .putString("reader_align", ReaderTextAlign.JUSTIFY.name)
      .apply()
    _userPrefs.update {
      it.copy(
        themeMode = ThemeMode.SEPIA,
        readerFont = ReaderFontFamily.SERIF,
        lineSpacing = ReaderLineSpacing.RELAXED,
        textAlign = ReaderTextAlign.JUSTIFY,
      )
    }
  }

  fun resetReaderTypography() {
    prefs.edit()
      .putString("reader_font", ReaderFontFamily.SANS.name)
      .putInt("reader_font_size_sp", 16)
      .putString("reader_spacing", ReaderLineSpacing.NORMAL.name)
      .putString("reader_align", ReaderTextAlign.LEFT.name)
      .putString("reader_weight", ReaderFontWeight.REGULAR.name)
      .putFloat("reader_warmth", 0f)
      .putFloat("reader_dimmer", 0f)
      .putBoolean("reader_bionic", false)
      .putBoolean("reader_keep_screen_on", false)
      .apply()
    _userPrefs.update {
      it.copy(
        readerFont = ReaderFontFamily.SANS,
        fontSizeSp = 16,
        lineSpacing = ReaderLineSpacing.NORMAL,
        textAlign = ReaderTextAlign.LEFT,
        fontWeight = ReaderFontWeight.REGULAR,
        warmthLevel = 0f,
        dimmerLevel = 0f,
        bionicReading = false,
        keepScreenOn = false,
      )
    }
  }

  fun setReminder(enabled: Boolean, hour: Int = _userPrefs.value.reminderHour, minute: Int = _userPrefs.value.reminderMinute) {
    prefs.edit()
      .putBoolean("reminder_enabled", enabled)
      .putInt("reminder_hour", hour)
      .putInt("reminder_minute", minute)
      .apply()
    _userPrefs.update {
      it.copy(reminderEnabled = enabled, reminderHour = hour, reminderMinute = minute)
    }
  }

  fun saveScrollPosition(articleId: String, firstVisibleIndex: Int) {
    prefs.edit().putInt("scroll_$articleId", firstVisibleIndex).apply()
  }

  fun getScrollPosition(articleId: String): Int {
    return prefs.getInt("scroll_$articleId", 0)
  }
}
