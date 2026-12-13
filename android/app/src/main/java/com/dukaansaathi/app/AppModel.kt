package com.dukaansaathi.app

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.dukaansaathi.app.data.*
import com.dukaansaathi.app.voice.Assistant
import com.dukaansaathi.app.voice.PhoneVoice
import com.dukaansaathi.app.voice.Voice
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

enum class Stage { Starting, SignedOut, Setup, Ready }
enum class SaveResult { Saved, Queued }

/** State shared by every screen. */
class AppModel(context: Context, vault: Vault = KeystoreVault(), voice: Voice? = null, val allowHttp: Boolean = BuildConfig.DEBUG) : ViewModel() {
    val store = Store(context, vault)
    val api = Api(parseServer(store.server.ifBlank { BuildConfig.SERVER }, allowHttp), store.token)
    private val outbox = Outbox({ store.outbox }, { store.outbox = it })
    var stage by mutableStateOf(Stage.Starting); private set
    var business by mutableStateOf(Business()); private set
    var config by mutableStateOf<Config?>(null); private set
    var online by mutableStateOf(true); private set
    /** Goes up whenever the books change, here or on another device. Screens reload when it does. */
    var tick by mutableIntStateOf(0); private set
    var waiting by mutableStateOf<List<Waiting>>(emptyList()); private set
    var toast by mutableStateOf<String?>(null)
    private var marker = ""
    val assistant = Assistant(api, viewModelScope, voice ?: PhoneVoice(context.applicationContext), { business.language }, { config }, { store.speakReplies }, ::changed)

    init {
        Strings.load(context.assets.open("strings.txt").bufferedReader().use { it.readText() })
        Strings.language = store.language
        api.onSignedOut = { viewModelScope.launch { leave() } }
        viewModelScope.launch { restore() }
    }

    private fun enter(b: Business) {
        business = b; store.shop = b; Fmt.configure(b); Strings.language = b.language; store.language = b.language
        waiting = outbox.all(b.id); stage = if (b.onboarded) Stage.Ready else Stage.Setup
    }
    private fun leave() { store.token = null; api.token = null; store.shop = null; store.products = null; seen.clear(); marker = ""; assistant.reset(); stage = Stage.SignedOut }

    suspend fun restore() {
        if (api.token == null) { stage = Stage.SignedOut; return }
        try { enter(api.me().business); online = true } catch (e: ApiError) { online = !e.offline; if (e.status != 401) store.shop?.let { enter(it) } }
    }
    /** Called every few seconds while the app is on screen. */
    suspend fun sync() {
        if (stage == Stage.Starting) { restore(); return }
        if (stage == Stage.SignedOut) return
        try {
            if (config == null) config = api.config()
            val m = api.changes().marker
            online = true
            if (m != marker) { enter(api.me().business); tick++ } // also the first time: something may have changed since the screens loaded
            marker = m
            if (waiting.any { it.problem == null }) sendWaiting()
        } catch (e: ApiError) { online = !e.offline }
    }
    /** What each screen last showed, so it opens at once and stays readable without a connection. Kept in memory only. */
    val seen = object : LinkedHashMap<Any, Any?>() { override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Any, Any?>?) = size > 80 }
    fun changed() { tick++ }
    /** Every product, or the last known list when there is no connection. */
    suspend fun allProducts(): List<Product> = try { api.products().also { store.products = it }.items } catch (e: ApiError) { store.products?.items?.takeIf { e.offline } ?: throw e }

    suspend fun signIn(server: String, request: suspend (Api) -> AuthReply) {
        val url = parseServer(server, allowHttp) ?: throw ApiError("Server address is not valid.", "SERVER")
        api.server = url; api.token = null
        val r = request(api)
        store.server = url.toString().trimEnd('/'); store.token = r.token; api.token = r.token; config = null; marker = ""; online = true
        enter(r.business); tick++
    }
    suspend fun signOut() { runCatching { api.logout() }; leave() }
    suspend fun saveBusiness(vararg v: Pair<String, Any?>) { enter(api.updateBusiness(body(*v)).business); tick++ }

    /** Saves an entry. Without a connection it is kept on the phone and sent later; other problems are thrown to the form. */
    suspend fun save(path: String, b: JsonObject, title: String): SaveResult = try {
        post(path, b); tick++; SaveResult.Saved
    } catch (e: ApiError) {
        if (!e.offline) throw e
        online = false
        outbox.add(Waiting(UUID.randomUUID().toString(), business.id, path, b, title, System.currentTimeMillis()))
        waiting = outbox.all(business.id); SaveResult.Queued
    }
    private suspend fun post(path: String, b: JsonObject) { if (path.startsWith("correct/")) api.correct(path.removePrefix("correct/"), b) else api.createEntry(b) }
    suspend fun sendWaiting(retryRefused: Boolean = false) {
        val sent = outbox.flush(business.id, retryRefused) { post(it.path, it.body) }
        waiting = outbox.all(business.id)
        if (sent > 0) tick++
    }
    fun dropWaiting(id: String) { outbox.remove(id); waiting = outbox.all(business.id) }
    fun say(text: String) { toast = text; viewModelScope.launch { delay(2600); if (toast == text) toast = null } }
    override fun onCleared() { assistant.close() }
}
