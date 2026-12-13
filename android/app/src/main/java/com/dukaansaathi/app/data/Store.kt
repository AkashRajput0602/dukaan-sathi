package com.dukaansaathi.app.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/** Locks the sign-in token with a key that never leaves the phone's secure storage. */
interface Vault { fun lock(plain: String): String; fun unlock(sealed: String): String? }
class KeystoreVault : Vault {
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    override fun lock(plain: String): String {
        val c = Cipher.getInstance(MODE).apply { init(Cipher.ENCRYPT_MODE, key()) }
        return Base64.encodeToString(c.iv + c.doFinal(plain.toByteArray()), Base64.NO_WRAP)
    }
    override fun unlock(sealed: String): String? = runCatching {
        val b = Base64.decode(sealed, Base64.NO_WRAP)
        Cipher.getInstance(MODE).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, b, 0, 12)) }.doFinal(b, 12, b.size - 12).decodeToString()
    }.getOrNull()
    private companion object { const val ALIAS = "dukaan-session"; const val MODE = "AES/GCM/NoPadding" }
}

/** An entry that could not be sent. The idempotency key inside `body` makes sending it twice harmless. */
@Serializable data class Waiting(val id: String, val shop: String, val path: String, val body: JsonObject, val title: String, val at: Long, val problem: String? = null)

class Store(context: Context, private val vault: Vault) {
    private val prefs = context.getSharedPreferences("dukaan", Context.MODE_PRIVATE)
    var token: String?
        get() = prefs.getString("token", null)?.let(vault::unlock)
        set(v) = prefs.edit().apply { if (v == null) remove("token") else putString("token", vault.lock(v)) }.apply()
    var server: String get() = prefs.getString("server", "") ?: ""; set(v) = prefs.edit().putString("server", v).apply()
    var language: String get() = prefs.getString("language", "en") ?: "en"; set(v) = prefs.edit().putString("language", v).apply()
    var speakReplies: Boolean get() = prefs.getBoolean("speak", true); set(v) = prefs.edit().putBoolean("speak", v).apply()
    /** The last shop and product list seen, so an entry can still be written down with no connection. Cleared on sign-out. */
    var shop: Business? get() = cached("shop"); set(v) = cache("shop", v)
    var products: ProductList? get() = cached("products"); set(v) = cache("products", v)
    private inline fun <reified T> cached(k: String): T? = prefs.getString(k, null)?.let { runCatching { json.decodeFromString<T>(it) }.getOrNull() }
    private inline fun <reified T> cache(k: String, v: T?) = prefs.edit().apply { if (v == null) remove(k) else putString(k, json.encodeToString(v)) }.apply()
    var outbox: List<Waiting>
        get() = prefs.getString("outbox", null)?.let { runCatching { json.decodeFromString<List<Waiting>>(it) }.getOrNull() } ?: emptyList()
        set(v) { prefs.edit().putString("outbox", json.encodeToString(v)).commit() } // written before returning, so a crash cannot lose an entry
}

/**
 * Entries saved while offline, sent in order when the server is back. An entry the server refuses (for example, not
 * enough stock) stays here with the reason until the owner deals with it; it never disappears silently.
 */
class Outbox(private val read: () -> List<Waiting>, private val write: (List<Waiting>) -> Unit) {
    fun all(shop: String) = read().filter { it.shop == shop }
    fun add(w: Waiting) = write(read().filterNot { it.id == w.id } + w)
    fun remove(id: String) = write(read().filterNot { it.id == id })
    /** Returns how many were accepted. Stops at the first connection problem. */
    suspend fun flush(shop: String, retryRefused: Boolean = false, send: suspend (Waiting) -> Unit): Int {
        var sent = 0
        for (w in all(shop)) {
            if (w.problem != null && !retryRefused) continue
            try { send(w); remove(w.id); sent++ } catch (e: ApiError) {
                if (e.canRetry || e.status == 401 || e.status == 429) return sent
                write(read().map { if (it.id == w.id) it.copy(problem = e.message) else it })
            }
        }
        return sent
    }
}
