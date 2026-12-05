package dev.lakshya.aisysdesign

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.viewmodel.compose.viewModel
import dev.lakshya.aisysdesign.ui.AppViewModel
import dev.lakshya.aisysdesign.ui.theme.SysDesignTheme

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    enableEdgeToEdge()
    setContent {
      val vm: AppViewModel = viewModel()
      val prefs by vm.userPrefs.collectAsState()

      SysDesignTheme(
        themeMode = prefs.themeMode,
        dynamicColor = prefs.useDynamicColor,
      ) {
        Surface(
          modifier = Modifier.fillMaxSize(),
          color = MaterialTheme.colorScheme.background,
        ) {
          Box(modifier = Modifier.fillMaxSize()) {
            MainNavigation(vm = vm)

            if (prefs.warmthLevel > 0f) {
              Box(
                modifier = Modifier
                  .fillMaxSize()
                  .background(Color(0xFFFFA63E).copy(alpha = prefs.warmthLevel * 0.55f)),
              )
            }

            if (prefs.dimmerLevel > 0f) {
              Box(
                modifier = Modifier
                  .fillMaxSize()
                  .background(Color.Black.copy(alpha = prefs.dimmerLevel)),
              )
            }
          }
        }
      }
    }
  }
}
