package com.dukaansaathi.app.data

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

const val NO_CONNECTION = "No connection to the server. Nothing was lost: please try again."

class ApiError(message: String, val code: String, val status: Int = 0) : Exception(message) { val offline get() = code == "NETWORK"; val canRetry get() = offline || status >= 500 }

val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; explicitNulls = false }

/** Builds a JSON object, leaving out nulls. */
fun body(vararg pairs: Pair<String, Any?>): JsonObject = JsonObject(pairs.filter { it.second != null }.associate { (k, v) ->
    k to when (v) { is JsonElement -> v; is Boolean -> JsonPrimitive(v); is Number -> JsonPrimitive(v); null -> JsonNull; else -> JsonPrimitive(v.toString()) }
})

/** Accepts "192.168.1.5:5000" as well as a full address. Plain http is refused unless the build allows it. */
fun parseServer(text: String, allowHttp: Boolean): HttpUrl? {
    val t = text.trim().trimEnd('/')
    if (t.isEmpty()) return null
    val url = (if ("://" in t) t else (if (allowHttp) "http://" else "https://") + t).toHttpUrlOrNull() ?: return null
    return url.takeIf { it.isHttps || allowHttp }?.newBuilder()?.query(null)?.fragment(null)?.build()
}

/** The only way this app reads or changes shop data. The web app uses the same routes. */
class Api(var server: HttpUrl?, var token: String? = null, client: OkHttpClient? = null) {
    private val http = client ?: OkHttpClient.Builder().connectTimeout(6, TimeUnit.SECONDS).readTimeout(40, TimeUnit.SECONDS).writeTimeout(40, TimeUnit.SECONDS).build()
    var onSignedOut: () -> Unit = {}

    private fun url(path: String, params: Map<String, String?>): HttpUrl {
        val base = server ?: throw ApiError("Server address is not valid.", "SERVER")
        val b = base.newBuilder().addPathSegment("api")
        path.trim('/').split('/').forEach { b.addPathSegment(it.replace(SLASH, '/')) } // encodes each part, so a scanned code cannot change the path
        params.forEach { (k, v) -> if (!v.isNullOrBlank()) b.addQueryParameter(k, v) }
        return b.build()
    }

    private suspend fun <T> send(method: String, path: String, params: Map<String, String?>, payload: RequestBody?, read: (ByteArray) -> T): T = withContext(Dispatchers.IO) {
        val sent = token
        val req = Request.Builder().url(url(path, params)).method(method, payload ?: if (method in setOf("POST", "PATCH")) "{}".toRequestBody(JSON) else null).apply { sent?.let { header("Authorization", "Bearer $it") } }.build()
        val (status, bytes) = try { http.newCall(req).execute().use { it.code to (it.body?.bytes() ?: ByteArray(0)) } } catch (e: IOException) { throw ApiError(NO_CONNECTION, "NETWORK") }
        if (status in 200..299) return@withContext try { read(bytes) } catch (e: IllegalArgumentException) { throw ApiError("Something went wrong on the server.", "BAD_REPLY", status) }
        val err = runCatching { json.parseToJsonElement(bytes.decodeToString()).jsonObject }.getOrNull()
        if (status == 401 && sent != null && sent == token) onSignedOut()
        throw ApiError(err?.get("message")?.jsonPrimitive?.contentOrNull ?: "Something went wrong on the server.", err?.get("error")?.jsonPrimitive?.contentOrNull ?: "HTTP_$status", status)
    }
    private suspend inline fun <reified T> call(method: String, path: String, params: Map<String, String?> = emptyMap(), b: JsonObject? = null): T =
        send(method, path, params, b?.let { json.encodeToString(JsonObject.serializer(), it).toRequestBody(JSON) }) { json.decodeFromString<T>(it.decodeToString()) }

    suspend fun config(): Config = call("GET", "config")
    suspend fun me(): BusinessReply = call("GET", "me")
    suspend fun changes(): Marker = call("GET", "changes")
    suspend fun login(login: String, password: String): AuthReply = call("POST", "auth/login", b = body("login" to login, "password" to password))
    suspend fun register(b: JsonObject): AuthReply = call("POST", "auth/register", b = b)
    suspend fun logout(): JsonObject = call("POST", "auth/logout")
    suspend fun updateBusiness(b: JsonObject): BusinessReply = call("PATCH", "business", b = b)

    suspend fun products(q: String = "", category: String = "", status: String = ""): ProductList = call("GET", "products", mapOf("q" to q, "category" to category, "status" to status))
    suspend fun product(id: String): ProductReply = call("GET", "products/$id")
    suspend fun history(id: String): MovementList = call("GET", "products/$id/history")
    suspend fun staples(): StapleList = call("GET", "products/suggestions")
    suspend fun createProduct(b: JsonObject): ProductReply = call("POST", "products", b = b)
    suspend fun updateProduct(id: String, b: JsonObject): ProductReply = call("PATCH", "products/$id", b = b)
    suspend fun linkBarcode(id: String, code: String): JsonObject = call("POST", "products/$id/barcodes", b = body("barcode" to code))
    suspend fun importProducts(rows: JsonElement): JsonObject = call("POST", "products/import", b = body("rows" to rows))
    suspend fun barcode(code: String, format: String? = null): BarcodeReply = call("GET", "barcodes/${code.trim().replace('/', SLASH)}", mapOf("format" to format))

    suspend fun entries(group: String = "", q: String = "", status: String = "", limit: Int = 50, skip: Int = 0): EntryList =
        call("GET", "transactions", mapOf("group" to group, "q" to q, "status" to status, "limit" to "$limit", "skip" to "$skip"))
    suspend fun entry(id: String): EntryReply = call("GET", "transactions/$id")
    suspend fun createEntry(b: JsonObject): JsonObject = call("POST", "transactions", b = b)
    suspend fun correct(id: String, b: JsonObject): JsonObject = call("POST", "transactions/$id/correct", b = b)
    suspend fun reverse(id: String): JsonObject = call("POST", "transactions/$id/reverse")

    suspend fun period(range: String, from: String? = null, to: String? = null): Report = call("GET", "reports/period", mapOf("range" to range, "from" to from, "to" to to))
    suspend fun stockReport(): StockReport = call("GET", "reports/inventory")
    suspend fun insights(): InsightList = call("GET", "insights")

    suspend fun say(text: String, source: String, session: String?, language: String): Turn = call("POST", "assistant/text", b = body("text" to text, "source" to source, "sessionId" to session, "language" to language))
    suspend fun assistant(action: String, session: String?, language: String, vararg extra: Pair<String, Any?>): Turn = call("POST", "assistant/$action", b = body("sessionId" to session, "language" to language, *extra))
    suspend fun hear(audio: ByteArray, session: String?, language: String): Turn =
        send("POST", "assistant/audio", mapOf("sessionId" to session, "language" to language), audio.toRequestBody("audio/mp4".toMediaType())) { json.decodeFromString<Turn>(it.decodeToString()) }
    suspend fun speak(text: String, language: String): ByteArray =
        send("POST", "assistant/speak", emptyMap(), json.encodeToString(JsonObject.serializer(), body("text" to text, "language" to language)).toRequestBody(JSON)) { it }

    private companion object { const val SLASH = '\u001F'; val JSON = "application/json".toMediaType() }
}
