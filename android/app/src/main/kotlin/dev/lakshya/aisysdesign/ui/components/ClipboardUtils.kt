package dev.lakshya.aisysdesign.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast

fun copyTextForNotebookLm(
  context: Context,
  label: String,
  text: String,
  successToast: String,
): Boolean {
  return try {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText(label, text))
    Toast.makeText(context, successToast, Toast.LENGTH_SHORT).show()
    true
  } catch (_: Throwable) {
    Toast.makeText(
      context,
      "Text too large for Android clipboard — try copying individual topics",
      Toast.LENGTH_LONG,
    ).show()
    false
  }
}
