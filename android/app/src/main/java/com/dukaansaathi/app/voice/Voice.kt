package com.dukaansaathi.app.voice

import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import com.dukaansaathi.app.data.languageOf
import java.io.File

/** The phone's microphone and speaker. Tests use a stand-in. */
interface Voice {
    val canRecognise: Boolean
    /** Records to a temporary file until [stopRecording]. `onLimit` fires when the longest allowed clip is reached. */
    fun startRecording(onLimit: () -> Unit)
    /** The clip, or null if nothing usable was recorded. The file is deleted straight away. */
    fun stopRecording(): ByteArray?
    fun startRecognising(language: String, partial: (String) -> Unit, done: (String) -> Unit, failed: (String) -> Unit)
    fun stopRecognising()
    fun play(audio: ByteArray)
    /** Speaks with the phone's own voice. Reports false when there is no voice for the language. */
    fun speak(text: String, language: String, result: (Boolean) -> Unit)
    fun hush()
    fun close()
}

class PhoneVoice(private val context: Context) : Voice {
    private var recorder: MediaRecorder? = null
    private var clip: File? = null
    private var recogniser: SpeechRecognizer? = null
    private var player: MediaPlayer? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    override val canRecognise get() = SpeechRecognizer.isRecognitionAvailable(context)

    override fun startRecording(onLimit: () -> Unit) {
        hush(); dropClip()
        val file = File.createTempFile("clip", ".m4a", context.cacheDir).also { clip = it }
        @Suppress("DEPRECATION") val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
        recorder = r
        r.setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4); r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        r.setAudioSamplingRate(16000); r.setAudioEncodingBitRate(64000); r.setAudioChannels(1)
        r.setMaxDuration(28_000); r.setOnInfoListener { _, what, _ -> if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) onLimit() } // the speech service accepts 30 seconds
        r.setOutputFile(file.absolutePath); r.prepare(); r.start()
    }
    override fun stopRecording(): ByteArray? {
        val ok = runCatching { recorder?.stop() }.isSuccess && recorder != null
        recorder?.release(); recorder = null
        val bytes = if (ok) clip?.takeIf { it.exists() }?.readBytes() else null
        dropClip()
        return bytes?.takeIf { it.size > 1500 }
    }
    private fun dropClip() { clip?.delete(); clip = null }

    override fun startRecognising(language: String, partial: (String) -> Unit, done: (String) -> Unit, failed: (String) -> Unit) {
        hush(); recogniser?.destroy()
        var finished = false
        recogniser = SpeechRecognizer.createSpeechRecognizer(context).apply {
            setRecognitionListener(object : RecognitionListener {
                private fun text(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                override fun onResults(b: Bundle?) { if (finished) return; finished = true; text(b).let { if (it.isBlank()) failed("We did not hear any words. Please try again.") else done(it) } }
                override fun onPartialResults(b: Bundle?) { if (!finished) text(b).let { if (it.isNotBlank()) partial(it) } }
                override fun onError(code: Int) {
                    if (finished) return
                    finished = true
                    failed(when (code) {
                        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "We did not hear any words. Please try again."
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is needed to speak. You can still type."
                        else -> "Speech did not work. Please try again or type."
                    })
                }
                override fun onReadyForSpeech(p: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(v: Float) {}
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onEvent(t: Int, b: Bundle?) {}
            })
            startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageOf(language).locale.toLanguageTag()).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
        }
    }
    override fun stopRecognising() { recogniser?.stopListening() }

    override fun play(audio: ByteArray) {
        hush()
        val f = File.createTempFile("reply", ".mp3", context.cacheDir).apply { writeBytes(audio) }
        player = MediaPlayer().apply {
            setDataSource(f.absolutePath)
            setOnCompletionListener { it.release(); if (player === it) player = null; f.delete() }
            setOnErrorListener { m, _, _ -> m.release(); if (player === m) player = null; f.delete(); true }
            prepare(); start()
        }
    }
    override fun speak(text: String, language: String, result: (Boolean) -> Unit) {
        hush()
        val go = {
            // A Hindi voice can read Marathi script: better than silence for someone who cannot read.
            val ok = listOfNotNull(language, if (language == "mr") "hi" else null).any { (tts?.setLanguage(languageOf(it).locale) ?: -2) >= TextToSpeech.LANG_AVAILABLE }
            tts?.setSpeechRate(0.88f) // a little slower than normal, so amounts are easy to catch
            if (ok) tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply")
            result(ok)
        }
        if (ttsReady) go() else tts = TextToSpeech(context) { status -> ttsReady = status == TextToSpeech.SUCCESS; if (ttsReady) go() else result(false) }
    }
    override fun hush() { runCatching { player?.stop(); player?.release() }; player = null; if (ttsReady) tts?.stop() }
    override fun close() { hush(); runCatching { recorder?.release() }; recorder = null; dropClip(); recogniser?.destroy(); recogniser = null; tts?.shutdown(); tts = null; ttsReady = false }
}
