package com.dukaansaathi.app.ui

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.R
import com.dukaansaathi.app.data.*
import com.dukaansaathi.app.scan.allowed
import com.dukaansaathi.app.scan.openAppSettings
import com.dukaansaathi.app.voice.Phase

@Composable fun VoicePage(app: AppModel, back: () -> Unit) {
    val a = app.assistant; val context = LocalContext.current
    var typed by remember { mutableStateOf("") }; var micRefused by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { micRefused = !it; if (it) a.tapMic() }
    val tap = { if (allowed(context, Manifest.permission.RECORD_AUDIO)) a.tapMic() else ask.launch(Manifest.permission.RECORD_AUDIO) }
    DisposableEffect(Unit) { onDispose { a.pause() } }
    val scroll = rememberScrollState()
    LaunchedEffect(a.log.size, a.phase, a.turn, scroll.maxValue) { scroll.animateScrollTo(scroll.maxValue) }
    val send = { if (typed.isNotBlank()) { a.say(typed); typed = "" } }
    Page("Voice assistant", back) {
        Column(Modifier.weight(1f).verticalScroll(scroll).padding(16.dp), Arrangement.spacedBy(10.dp)) {
            if (app.config != null) Text(tr(if (a.cloud) "Speech by Sarvam AI" else "Using this phone’s speech. Sarvam AI is not connected."), color = Ink.soft, fontSize = 13.sp)
            Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                LANGUAGES.filter { it.code in SAMPLES || (a.cloud && it.code == Strings.language) }.forEach { l -> FilterChip(l.code == a.language, { a.talkIn(l.code) }, { Text(l.native, fontSize = 16.sp) }, Modifier.heightIn(min = 48.dp), enabled = !a.busy && a.phase != Phase.Recording) }
            }
            if (a.log.isEmpty()) {
                Text(tr("You can say things like:"), color = Ink.soft)
                (SAMPLES[a.language] ?: SAMPLES["en"]!!).forEach { s -> Text(s, Modifier.fillMaxWidth().background(Color.White, MaterialTheme.shapes.small).border(1.dp, Ink.line, MaterialTheme.shapes.small).clickable(enabled = !a.busy) { a.say(s) }.padding(14.dp), fontSize = 16.sp) }
            }
            a.log.forEach { m ->
                Row(Modifier.fillMaxWidth(), if (m.mine) Arrangement.End else Arrangement.Start) {
                    Row(Modifier.widthIn(max = 320.dp).background(if (m.mine) Ink.brandSoft else if (m.saved) Ink.goodSoft else Color.White, MaterialTheme.shapes.medium).then(if (m.mine || m.saved) Modifier else Modifier.border(1.dp, Ink.line, MaterialTheme.shapes.medium)).padding(12.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
                        if (m.saved) Icon(Icons.Filled.Check, tr("Saved"), Modifier.padding(end = 6.dp).size(20.dp), Ink.good)
                        Text(m.text, Modifier.weight(1f, fill = false), color = if (m.saved) Ink.good else Ink.text, fontSize = 18.sp)
                        m.reply?.let { r -> IconButton({ a.again(r) }) { Glyph(R.drawable.ic_speaker, "Hear it again", Modifier.size(24.dp), Ink.brand) } }
                    }
                }
            }
            if (a.voiceMissing) Text(tr("This device has no voice for your language, so the reply is text only."), color = Ink.soft, fontSize = 13.sp)
            val t = a.turn
            if (t != null && t.state != "idle") {
                t.card?.let { CardView(it) }
                t.options.forEach { o -> OutlinedButton({ a.choose(o.id, o.label) }, Modifier.fillMaxWidth().heightIn(min = 52.dp), enabled = !a.busy, shape = MaterialTheme.shapes.medium) { Text(o.label, fontSize = 16.sp) } }
                if (t.state == "awaiting_confirmation") Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Plain("Cancel", Modifier.weight(1f), !a.busy) { a.cancel() }; Big("Save", Modifier.weight(1f), !a.busy, color = Ink.good) { a.confirm() } }
            }
            a.error?.let { Notice(it, Tone.Bad, if (a.retry != null) "Try again" else null) { a.retry?.invoke() } }
            if (micRefused) Notice("Microphone permission is needed to speak. You can still type.", Tone.Warn, "Open phone settings") { openAppSettings(context) }
            else if (app.config != null && !a.canListen) Notice("This phone has no speech recognition. Please type.", Tone.Warn)
            if (t?.engine == "rules") Text(tr(if (a.cloud) "Sarvam AI did not answer, so built-in rules understood this sentence." else "Understood by built-in rules, not an AI model."), color = Ink.soft, fontSize = 12.sp)
        }
        Line()
        Column(Modifier.fillMaxWidth().background(Color.White).padding(14.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
            a.scanned?.let { Pill(it, Tone.Brand) }
            val on = a.phase == Phase.Recording
            FilledIconButton(tap, Modifier.size(84.dp), !a.busy && a.canListen, CircleShape, IconButtonDefaults.filledIconButtonColors(containerColor = if (on) Ink.bad else Ink.brand)) {
                if (a.busy) CircularProgressIndicator(Modifier.size(30.dp), color = Ink.brand) else Glyph(if (on) R.drawable.ic_stop else R.drawable.ic_mic, if (on) "Stop listening" else "Start speaking", Modifier.size(40.dp))
            }
            val status = when { on -> "Listening… tap to finish"; a.phase == Phase.Transcribing -> "Writing down what you said…"; a.phase == Phase.Processing -> "Understanding…"; a.turn?.state == "awaiting_confirmation" -> "Say yes to save, or tap Save"; a.turn?.state == "awaiting_clarification" -> "Tap and answer"; else -> "Tap and speak" }
            Text(if (on && a.heard.isNotBlank()) a.heard else tr(status), fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
            OutlinedTextField(typed, { typed = it.take(500) }, Modifier.fillMaxWidth(), placeholder = { Text(tr("Or type here")) }, singleLine = true, shape = MaterialTheme.shapes.small, keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { send() }),
                trailingIcon = { IconButton(send, enabled = typed.isNotBlank() && !a.busy) { Icon(Icons.AutoMirrored.Filled.Send, tr("Send")) } })
        }
    }
}

/** What will be saved, exactly as the server understood it. */
@Composable private fun CardView(c: Card) = Column(Modifier.fillMaxWidth().background(Color.White, MaterialTheme.shapes.medium).border(2.dp, Ink.brand, MaterialTheme.shapes.medium).padding(14.dp)) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Pill(TYPES[c.kind] ?: c.kind, typeTone(c.kind)); if (c.isNewProduct) Pill("New product", Tone.Warn) }
    if (c.kind == "correction" || c.kind == "reversal") { Pair2("Entry", c.label); Pair2("Now", c.before); Pair2("Change to", c.after, strong = true) } else {
        Pair2("Product", c.displayName ?: c.productName); Pair2("Category", c.expenseCategory?.let { tr(it) }); Pair2("Customer", c.customerName)
        c.quantity?.let { Pair2(if (c.kind == "adjustment") "Counted" else "Quantity", Fmt.qty(it, c.unit)) }
        if (c.unitPrice != null && c.quantity != null) Pair2(if (c.usedListPrice) "Price (your saved price)" else "Price", "${Fmt.money(c.unitPrice)} / ${tr(c.unit ?: "")}")
        c.totalAmount?.let { Pair2("Total", Fmt.money(it), strong = true) }
        if (c.stockAfter != null) Pair2("Stock after saving", "${Fmt.num(c.stockBefore ?: 0.0)} → ${Fmt.qty(c.stockAfter, c.baseUnit)}")
        if (c.date != null && c.date != Fmt.dayKey()) Pair2("Date", Fmt.day(c.date))
    }
}
