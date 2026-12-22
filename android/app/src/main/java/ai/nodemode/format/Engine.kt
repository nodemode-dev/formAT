package ai.nodemode.format

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import java.util.concurrent.Executors

class Engine(private val context: Context) {
    data class Address(val origin: String, val key: String)

    private val worker = Executors.newSingleThreadExecutor { task -> Thread(task, "format-python").apply { isDaemon = true } }
    private val main = Handler(Looper.getMainLooper())
    private val waiting = mutableListOf<(Result<Address>) -> Unit>()
    private var outcome: Result<Address>? = null
    private var starting = false

    fun whenReady(done: (Result<Address>) -> Unit) {
        outcome?.let { done(it); return }
        waiting.add(done)
        if (starting) return
        starting = true
        worker.execute {
            val result = runCatching {
                val key = FormSecretKey.load(context, KEY_ALIAS)
                try {
                    if (!Python.isStarted()) Python.start(AndroidPlatform(context))
                    val said = Python.getInstance().getModule("format_android")
                        .callAttr("start", context.filesDir.absolutePath, "", "", key).toString()
                    val parts = said.split("\n", limit = 2)
                    require(parts.size == 2 && parts[0].startsWith("http://127.0.0.1:")) { "the engine gave no address" }
                    Address(parts[0], parts[1])
                } finally {
                    key.fill(0)
                }
            }
            result.onSuccess {
                EngineProvider.publish(it.origin, it.key, "/mcp")
                watch()
            }.onFailure { EngineProvider.clear() }
            main.post {
                outcome = result
                starting = false
                val calls = waiting.toList()
                waiting.clear()
                calls.forEach { it(result) }
            }
        }
    }

    private fun watch() {
        Thread({
            val module = Python.getInstance().getModule("format_android")
            while (runCatching { module.callAttr("running").toBoolean() }.getOrDefault(false)) Thread.sleep(WATCH_MS)
            EngineProvider.clear()
        }, "format-engine-watch").apply { isDaemon = true }.start()
    }

    fun stop() {
        runCatching { Python.getInstance().getModule("format_android").callAttr("stop") }
        EngineProvider.clear()
    }

    private companion object {
        const val WATCH_MS = 5_000L
        const val KEY_ALIAS = "format-secrets"
    }
}
