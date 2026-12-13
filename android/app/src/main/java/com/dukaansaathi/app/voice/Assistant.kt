package com.dukaansaathi.app.voice

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.dukaansaathi.app.data.Api
import com.dukaansaathi.app.data.ApiError
import com.dukaansaathi.app.data.Config
import com.dukaansaathi.app.data.Reply
import com.dukaansaathi.app.data.Strings
import com.dukaansaathi.app.data.Turn
import com.dukaansaathi.app.data.tr
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

enum class Phase { Idle, Recording, Transcribing, Processing, Clarify, Confirm, Success, Error }
data class Line(val mine: Boolean, val text: String, val saved: Boolean = false, val reply: Reply? = null)

/**
 * One conversation with the server's assistant. The microphone runs only between two taps. Nothing is written to the
 * books until the owner confirms the card; a repeated confirm carries the same operation id, so it cannot save twice.
 */
class Assistant(
    private val api: Api, private val scope: CoroutineScope, private val voice: Voice, private val shopLanguage: () -> String, private val config: () -> Config?, private val speakReplies: () -> Boolean, private val onSaved: () -> Unit,
) {
    var phase by mutableStateOf(Phase.Idle); private set
    var turn by mutableStateOf<Turn?>(null); private set
    var error by mutableStateOf<String?>(null); private set
    var retry by mutableStateOf<(() -> Unit)?>(null); private set
    var heard by mutableStateOf(""); private set
    var voiceMissing by mutableStateOf(false); private set
    /** The product just scanned, so "add 20 packets at 12 rupees each" needs no name. */
    var scanned by mutableStateOf<String?>(null); private set
    val log = mutableStateListOf<Line>()
    private var session: String? = null
    private var spoken by mutableStateOf<Pair<String, String>?>(null)
    /** Follows what the owner speaks. Changing the shop's language in Settings starts again from that one. */
    val language: String get() = spoken?.takeIf { it.first == shopLanguage() }?.second ?: shopLanguage()
    fun talkIn(code: String) { spoken = shopLanguage() to code }

    val cloud get() = config()?.providers?.stt?.provider == "sarvam"
    val busy get() = phase == Phase.Transcribing || phase == Phase.Processing
    val canListen get() = cloud || voice.canRecognise

    private fun run(during: Phase, shown: String? = null, action: suspend () -> Turn) {
        if (busy) return
        phase = during; error = null; retry = null
        scope.launch {
            try {
                val t = action()
                session = t.sessionId
                (t.transcript ?: shown)?.takeIf { it.isNotBlank() }?.let { log += Line(true, it) }
                log += Line(false, t.reply.text, t.result != null, t.reply); t.language?.let { talkIn(it) }
                while (log.size > 30) log.removeAt(0)
                turn = t; heard = ""
                phase = when { t.state == "awaiting_confirmation" -> Phase.Confirm; t.state == "awaiting_clarification" -> Phase.Clarify; t.result != null -> Phase.Success; else -> Phase.Idle }
                if (t.state == "idle" && t.reply.code != "ACTIVE") scanned = null
                if (t.result != null) onSaved()
                speak(t.reply)
            } catch (e: ApiError) { error = e.message; sayError(e.message); if (e.canRetry) retry = { run(during, shown, action) }; phase = Phase.Error }
        }
    }
    /** Errors are spoken too: not everyone can read them. */
    private fun sayError(message: String?) { if (message != null && speakReplies()) voice.speak(tr(message), Strings.language) {} }
    fun again(r: Reply) { if (!busy && phase != Phase.Recording) scope.launch { speak(r) } }
    private suspend fun speak(r: Reply) {
        val words = r.speech.ifBlank { r.text }
        voiceMissing = false
        if (!speakReplies()) return
        if (config()?.providers?.tts?.provider == "sarvam") try { voice.play(api.speak(words, r.language)); return } catch (_: Exception) { /* use the phone's voice */ }
        voice.speak(words, r.language) { voiceMissing = !it }
    }

    fun say(text: String, source: String = "typed") { val s = text.trim(); if (s.isNotEmpty()) run(Phase.Processing) { api.say(s, source, session, language) } }
    fun confirm() { val id = turn?.card?.operationId ?: return; run(Phase.Processing) { api.assistant("confirm", session, language, "operationId" to id) } }
    fun cancel() = run(Phase.Processing) { api.assistant("cancel", session, language) }
    fun choose(id: String, label: String) = run(Phase.Processing, label) { api.assistant("choose", session, language, "optionId" to id) }
    fun aboutProduct(id: String, name: String) { scanned = name; run(Phase.Processing) { api.assistant("active-product", session, language, "productId" to id) } }

    /** Tap once to start, again to finish. */
    fun tapMic() {
        if (busy) return
        if (phase == Phase.Recording) { finishListening(); return }
        error = null; retry = null; heard = ""
        try {
            if (cloud) voice.startRecording { finishListening() }
            else voice.startRecognising(language, { heard = it }, { if (phase == Phase.Recording) { phase = Phase.Idle; say(it, "device") } }, { if (phase == Phase.Recording) fail(it) })
            phase = Phase.Recording
        } catch (_: Exception) { fail("Speech did not work. Please try again or type.") }
    }
    private fun finishListening() {
        if (phase != Phase.Recording) return
        if (!cloud) { voice.stopRecognising(); return } // the final words arrive through the callback
        val clip = voice.stopRecording()
        phase = Phase.Idle
        if (clip == null) fail("We did not hear anything. Hold the button a little longer and speak.")
        else run(Phase.Transcribing) { api.hear(clip, session, language) } // on a network failure the clip stays in memory for "Try again"
    }
    private fun fail(message: String) { error = message; phase = Phase.Error; sayError(message) }

    /** Closing the panel always stops the microphone and the voice. */
    fun pause() {
        if (phase == Phase.Recording) { if (cloud) voice.stopRecording() else voice.stopRecognising(); phase = Phase.Idle }
        voice.hush()
    }
    fun reset() { pause(); session = null; turn = null; log.clear(); error = null; retry = null; scanned = null; phase = Phase.Idle }
    fun close() = voice.close()
}
