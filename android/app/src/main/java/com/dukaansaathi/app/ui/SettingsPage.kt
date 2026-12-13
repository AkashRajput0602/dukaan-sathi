package com.dukaansaathi.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.data.*
import kotlinx.coroutines.launch

@Composable fun SettingsPage(app: AppModel, back: () -> Unit) {
    val b = app.business; val job = remember { Job() }; val scope = rememberCoroutineScope()
    var name by remember(b.id) { mutableStateOf(b.name) }; var owner by remember(b.id) { mutableStateOf(b.ownerName) }; var speak by remember { mutableStateOf(app.store.speakReplies) }
    fun set(vararg v: Pair<String, Any?>) = job.run(scope) { app.saveBusiness(*v); app.say(tr("Settings saved")) }
    Page("Settings", back) { Body {
        job.error?.let { Notice(it) }
        Panel(title = "Language and voice") {
            Choice("Language", b.language, LANGUAGES.map { it.code to "${it.native} (${it.name})" }, translate = false) { set("language" to it) }
            Toggle("Read replies aloud", null, speak) { speak = it; app.store.speakReplies = it }
        }
        Panel(title = "Your shop") { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Input("Shop name", name, max = 80) { name = it }; Input("Your name (optional)", owner, max = 80) { owner = it }
            Choice("Type of shop", b.category, SHOP_TYPES.map { it to it }) { set("category" to it) }; Choice("Currency", b.currency, CURRENCIES.map { it to it }, translate = false) { set("currency" to it) }; Choice("Time zone", b.timezone, ZONES.map { it to it }, translate = false) { set("timezone" to it) }
            Big("Save", Modifier.fillMaxWidth(), name.isNotBlank() && (name != b.name || owner != b.ownerName), job.busy) { set("name" to name.trim(), "ownerName" to owner.trim()) }
        } }
        Panel(title = "Connections") {
            val p = app.config?.providers
            Pair2("Server address", app.api.server?.host); Pair2("Database", tr(if (app.online && app.config?.dbConnected == true) "Connected" else "Not connected"))
            if (p != null) {
                Say("Hearing you", if (p.stt.provider == "sarvam") "Sarvam AI · ${p.stt.model}" else tr("Sarvam AI is not connected. This phone’s own speech recognition is used."))
                Say("Understanding what you mean", if (p.intent.provider == "rules") tr("Built-in rules, not an AI model.") else "${p.intent.provider} · ${p.intent.model}")
                Say("Spoken replies", if (p.tts.provider == "sarvam") "Sarvam AI · ${p.tts.model}" else tr("This device’s own voice is used."))
            }
            Toggle("Look up unknown barcodes online", "Sends only the barcode number to Open Food Facts, a public catalogue.", b.externalLookup) { set("externalLookup" to it) }
        }
        if (app.waiting.isNotEmpty()) WaitingPanel(app)
        Plain("Sign out", Modifier.fillMaxWidth(), color = Ink.bad) { scope.launch { app.signOut() } }
    } }
}
@Composable private fun Say(label: String, text: String) = Column(Modifier.padding(vertical = 7.dp)) { Text(tr(label), color = Ink.soft, fontSize = 14.sp); Text(text, fontSize = 15.sp) }
@Composable private fun Toggle(label: String, note: String?, on: Boolean, set: (Boolean) -> Unit) = Row(Modifier.fillMaxWidth().clickable(role = Role.Switch) { set(!on) }.heightIn(min = 52.dp).padding(vertical = 6.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) { Text(tr(label), fontSize = 16.sp); if (note != null) Text(tr(note), color = Ink.soft, fontSize = 13.sp) }; Switch(on, null)
}
