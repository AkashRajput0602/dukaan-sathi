package com.dukaansaathi.app

import com.dukaansaathi.app.data.*
import com.dukaansaathi.app.voice.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.*
import org.junit.Test

class FakeVoice(override val canRecognise: Boolean = true) : Voice {
    var recording = false; var clip: ByteArray? = ByteArray(4000); val spoken = mutableListOf<String>(); var played = 0; var listening: ((String) -> Unit)? = null
    override fun startRecording(onLimit: () -> Unit) { recording = true }
    override fun stopRecording(): ByteArray? { recording = false; return clip }
    override fun startRecognising(language: String, partial: (String) -> Unit, done: (String) -> Unit, failed: (String) -> Unit) { listening = done }
    override fun stopRecognising() { }
    override fun play(audio: ByteArray) { played++ }
    override fun speak(text: String, language: String, result: (Boolean) -> Unit) { spoken += text; result(true) }
    override fun hush() {}
    override fun close() {}
}

class ApiTest {
    private val web = MockWebServer().apply { start() }
    private val api = Api(web.url("/"), "tok")
    @After fun stop() { runCatching { web.shutdown() } }
    private fun reply(text: String, code: Int = 200) = web.enqueue(MockResponse().setResponseCode(code).setBody(text).setHeader("Content-Type", "application/json"))
    private fun error(block: suspend () -> Unit): ApiError = runBlocking { try { block(); throw AssertionError("no error") } catch (e: ApiError) { e } }

    @Test fun `a scanned link stays inside the lookup address`() = runBlocking {
        reply("""{"barcode":"x"}"""); api.barcode("https://evil.example/../../products?a=1#b", "QR_CODE")
        val r = web.takeRequest(); assertEquals("/api/barcodes/https:%2F%2Fevil.example%2F..%2F..%2Fproducts%3Fa=1%23b?format=QR_CODE", r.path); assertEquals("Bearer tok", r.getHeader("Authorization"))
    }
    @Test fun `server messages, unknown failures and lost connections are told apart`() {
        reply("""{"error":"INSUFFICIENT_STOCK","message":"Only 3 kg of Rice in stock."}""", 409); error { api.createEntry(body("a" to 1)) }.let { assertEquals("INSUFFICIENT_STOCK", it.code); assertEquals("Only 3 kg of Rice in stock.", it.message); assertFalse(it.canRetry) }
        reply("<html>bad gateway</html>", 502); assertTrue(error { api.me() }.canRetry)
        web.shutdown(); assertTrue(error { api.me() }.offline)
    }
    @Test fun `an expired session signs out, a wrong password does not`() {
        var out = 0; api.onSignedOut = { out++ }
        reply("""{"error":"UNAUTHORIZED","message":"Please sign in."}""", 401); error { api.me() }; assertEquals(1, out)
        api.token = null; reply("""{"error":"BAD_LOGIN","message":"x"}""", 401); error { api.login("a", "b") }; assertEquals(1, out)
    }

    private fun assistant(voice: FakeVoice, stt: String, tts: String = "device", saved: () -> Unit = {}) =
        Assistant(api, CoroutineScope(Dispatchers.Unconfined), voice, { "en" }, { Config(providers = Providers(stt = Provider(stt), tts = Provider(tts))) }, { true }, saved)
    private fun await(what: String, ok: () -> Boolean) { val end = System.currentTimeMillis() + 5000; while (!ok()) { if (System.currentTimeMillis() > end) fail(what); Thread.sleep(10) } }
    private val card = """{"sessionId":"s1","state":"awaiting_confirmation","reply":{"text":"Save?","language":"en","code":"C"},"card":{"operationId":"op1","kind":"sale","totalAmount":350},"transcript":"sold rice"}"""

    @Test fun `with Sarvam the clip is recorded, uploaded and answered, and a lost confirm is repeated with the same operation id`() {
        var saves = 0; val v = FakeVoice(); val a = assistant(v, "sarvam") { saves++ }
        a.tapMic(); assertEquals(Phase.Recording, a.phase); assertTrue(v.recording)
        reply(card); a.tapMic(); assertFalse(v.recording); await("card") { a.phase == Phase.Confirm }
        web.takeRequest().let { assertTrue(it.path!!.startsWith("/api/assistant/audio?")); assertEquals("audio/mp4", it.getHeader("Content-Type")); assertEquals(4000L, it.bodySize) }
        assertEquals(listOf("sold rice", "Save?"), a.log.map { it.text }); assertEquals(0, saves)
        repeat(2) { web.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)) }
        a.confirm(); await("error") { a.phase == Phase.Error }; assertEquals(NO_CONNECTION, a.error); assertNotNull("the card is still there", a.turn?.card); assertEquals(0, saves)
        val first = web.takeRequest().body.readUtf8()
        while (web.requestCount > 2 && web.takeRequest(50, java.util.concurrent.TimeUnit.MILLISECONDS) != null) { }
        web.dispatcher = object : okhttp3.mockwebserver.Dispatcher() { override fun dispatch(request: okhttp3.mockwebserver.RecordedRequest) = MockResponse().setBody("""{"sessionId":"s1","state":"idle","reply":{"text":"Saved.","language":"en","code":"SAVED"},"result":{"transactionId":"t"}}""") }
        a.retry!!.invoke(); await("saved") { a.phase == Phase.Success }; assertEquals(first, web.takeRequest().body.readUtf8()); assertTrue(first.contains("op1")); assertEquals(1, saves)
    }
    @Test fun `without Sarvam the phone's own recogniser is used and marked as such`() {
        val v = FakeVoice(); val a = assistant(v, "device"); a.tapMic(); assertFalse(v.recording)
        reply(card); v.listening!!("sold rice"); await("card") { a.phase == Phase.Confirm }
        assertTrue(web.takeRequest().body.readUtf8().contains("\"source\":\"device\"")); assertEquals(listOf("Save?"), v.spoken)
    }
    @Test fun `silence is an error and leaving the screen stops the microphone`() {
        val v = FakeVoice().apply { clip = null }; val a = assistant(v, "sarvam"); a.tapMic(); a.tapMic(); assertEquals(Phase.Error, a.phase); assertEquals(0, web.requestCount)
        a.tapMic(); a.pause(); assertEquals(Phase.Idle, a.phase); assertFalse(v.recording); assertEquals("a cancelled recording is never uploaded", 0, web.requestCount)
    }
}
