package ai.nodemode.format

import android.app.Application

class FormatApp : Application() {
    val engine: Engine by lazy { Engine(this) }
}
