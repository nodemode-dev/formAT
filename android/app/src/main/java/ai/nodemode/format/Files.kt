package ai.nodemode.format

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder

object Files {
    const val SHARE_LIMIT = 25L * 1024 * 1024
    private const val NAME_MAX = 120
    private val unsafe = Regex("[^A-Za-z0-9 ._()-]")
    private val disposition = Regex("filename\\*?=(?:UTF-8'')?\"?([^\";]+)\"?", RegexOption.IGNORE_CASE)

    data class Shared(val name: String, val mime: String, val bytes: ByteArray)

    fun safeName(given: String?, fallback: String): String = unsafe.replace(given.orEmpty(), "_").trim('.', ' ').take(NAME_MAX).ifEmpty { fallback }

    fun displayName(context: Context, uri: Uri): String? = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/')

    fun read(context: Context, uri: Uri): Shared? = runCatching {
        val out = ByteArrayOutputStream()
        context.contentResolver.openInputStream(uri)?.use { input ->
            val buffer = ByteArray(64 * 1024)
            var total = 0L
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                total += n
                if (total > SHARE_LIMIT) return null
                out.write(buffer, 0, n)
            }
        } ?: return null
        val mime = context.contentResolver.getType(uri) ?: "application/octet-stream"
        Shared(safeName(displayName(context, uri), "Shared file"), mime, out.toByteArray())
    }.getOrNull()

    fun fetch(context: Context, url: String, key: String): File? = runCatching {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.setRequestProperty("x-format-window-key", key)
        connection.connectTimeout = 10_000
        connection.readTimeout = 300_000
        try {
            if (connection.responseCode >= 400) return null
            val said = connection.getHeaderField("Content-Disposition")?.let { disposition.find(it)?.groupValues?.get(1) }
            val path = URL(url).path.substringAfterLast('/')
            val name = safeName(said?.let { URLDecoder.decode(it, "UTF-8") } ?: path, "download")
            val folder = File(context.cacheDir, "downloads").apply { mkdirs() }
            val target = File(folder, name)
            connection.inputStream.use { input -> target.outputStream().use { input.copyTo(it) } }
            target
        } finally {
            connection.disconnect()
        }
    }.getOrNull()

    fun copyOut(context: Context, file: File, uri: Uri): Boolean = runCatching {
        context.contentResolver.openOutputStream(uri, "wt")?.use { out -> FileInputStream(file).use { it.copyTo(out) } } != null
    }.getOrDefault(false)
}
