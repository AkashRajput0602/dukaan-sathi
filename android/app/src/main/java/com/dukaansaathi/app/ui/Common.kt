package com.dukaansaathi.app.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.R
import com.dukaansaathi.app.data.ApiError
import com.dukaansaathi.app.data.tr

/** Same palette as the web app. Green, red and amber mean success, error and attention, and always come with words. */
object Ink {
    val text = Color(0xFF14213D); val soft = Color(0xFF55617C); val line = Color(0xFFE6E9EF); val page = Color(0xFFF6F7F9)
    val brand = Color(0xFF1D52BC); val brandSoft = Color(0xFFE7EEFB); val good = Color(0xFF0B7350); val goodSoft = Color(0xFFE0F3EA)
    val bad = Color(0xFFB42D3F); val badSoft = Color(0xFFFBE9EB); val warn = Color(0xFF8F5A08); val warnSoft = Color(0xFFFDF1D8)
    val sales = Color(0xFF2A78D6); val spend = Color(0xFFEB6834); val profit = Color(0xFF1BAF7A)
}
@Composable fun DukaanTheme(content: @Composable () -> Unit) = MaterialTheme(
    colorScheme = lightColorScheme(
        primary = Ink.brand, onPrimary = Color.White, primaryContainer = Ink.brandSoft, onPrimaryContainer = Ink.text, secondaryContainer = Ink.brandSoft, onSecondaryContainer = Ink.brand, background = Ink.page, onBackground = Ink.text,
        surface = Color.White, onSurface = Ink.text, surfaceVariant = Ink.page, onSurfaceVariant = Ink.soft, surfaceContainer = Color.White, surfaceContainerLow = Color.White, surfaceContainerHigh = Color.White, surfaceContainerHighest = Color.White,
        outline = Color(0xFFB9C0CE), outlineVariant = Ink.line, error = Ink.bad,
    ),
    shapes = Shapes(small = RoundedCornerShape(8.dp), medium = RoundedCornerShape(12.dp), large = RoundedCornerShape(16.dp)), content = content,
)

enum class Tone(val ink: Color, val soft: Color) { Good(Ink.good, Ink.goodSoft), Bad(Ink.bad, Ink.badSoft), Warn(Ink.warn, Ink.warnSoft), Brand(Ink.brand, Ink.brandSoft), Plain(Ink.soft, Ink.line) }
fun typeTone(type: String) = when (type) { "sale", "payment_received" -> Tone.Good; "credit" -> Tone.Warn; "purchase", "correction" -> Tone.Brand; "expense", "damaged", "expired", "reversal" -> Tone.Bad; else -> Tone.Plain }
fun stockTone(status: String) = when (status) { "out" -> Tone.Bad; "low" -> Tone.Warn; else -> Tone.Good }
fun stockWord(status: String) = when (status) { "out" -> "Out of stock"; "low" -> "Low stock"; else -> "In stock" }

@Composable fun Pill(text: String, tone: Tone) = Text(tr(text), color = tone.ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.background(tone.soft, RoundedCornerShape(50)).padding(horizontal = 8.dp, vertical = 2.dp))
@Composable fun Glyph(@DrawableRes id: Int, label: String? = null, modifier: Modifier = Modifier.size(24.dp), tint: Color = LocalContentColor.current) = Icon(painterResource(id), label?.let { tr(it) }, modifier, tint)

/** A white section. Used for groups that need an edge, not around every item. */
@Composable fun Panel(modifier: Modifier = Modifier, title: String? = null, action: (@Composable () -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) =
    Surface(modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium, color = Color.White, border = BorderStroke(1.dp, Ink.line)) {
        Column(Modifier.padding(16.dp)) {
            if (title != null) Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) { Text(tr(title), Modifier.weight(1f).semantics { heading() }, fontWeight = FontWeight.Bold, fontSize = 17.sp); action?.invoke() }
            content()
        }
    }
@Composable fun Notice(text: String, tone: Tone = Tone.Bad, action: String? = null, onAction: () -> Unit = {}) =
    Row(Modifier.fillMaxWidth().background(tone.soft, MaterialTheme.shapes.small).padding(12.dp).semantics { liveRegion = LiveRegionMode.Polite }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(Icons.Filled.Warning, null, Modifier.size(20.dp), tone.ink)
        Text(tr(text), Modifier.weight(1f), color = Ink.text, fontSize = 15.sp)
        if (action != null) OutlinedButton(onAction, colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.White)) { Text(tr(action)) }
    }
@Composable fun Big(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false, color: Color = Ink.brand, onClick: () -> Unit) =
    Button(onClick, modifier.heightIn(min = 52.dp), enabled = enabled && !busy, shape = MaterialTheme.shapes.medium, colors = ButtonDefaults.buttonColors(containerColor = color)) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp) else Text(tr(text), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
    }
@Composable fun Plain(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, color: Color = Ink.text, onClick: () -> Unit) =
    OutlinedButton(onClick, modifier.heightIn(min = 52.dp), enabled = enabled, shape = MaterialTheme.shapes.medium, border = BorderStroke(1.dp, Ink.line), colors = ButtonDefaults.outlinedButtonColors(contentColor = color, containerColor = Color.White)) { Text(tr(text), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center) }

@Composable fun Input(label: String, value: String, modifier: Modifier = Modifier, number: Boolean = false, secret: Boolean = false, hint: String? = null, enabled: Boolean = true, max: Int = 300, single: Boolean = true, keyboard: KeyboardType? = null, onChange: (String) -> Unit) =
    OutlinedTextField(
        value, { onChange(it.take(max).let { t -> if (number) t.filter { c -> c.isDigit() || c == '.' } else t }) }, modifier.fillMaxWidth(), enabled, label = { Text(tr(label)) }, singleLine = single, supportingText = hint?.let { { Text(tr(it)) } },
        visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None, shape = MaterialTheme.shapes.small,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard ?: if (number) KeyboardType.Decimal else if (secret) KeyboardType.Password else KeyboardType.Text),
    )
/** A pick-one list. `options` pairs a value with what is shown; set `translate` to false for names the owner typed. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Choice(label: String, value: String, options: List<Pair<String, String>>, modifier: Modifier = Modifier, translate: Boolean = true, enabled: Boolean = true, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val show = { s: String -> if (translate) tr(s) else s }
    ExposedDropdownMenuBox(open && enabled, { if (enabled) open = it }, modifier) {
        OutlinedTextField(options.find { it.first == value }?.second?.let(show) ?: "", {}, Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled).fillMaxWidth(), enabled, readOnly = true, label = { Text(tr(label)) }, singleLine = true, shape = MaterialTheme.shapes.small, trailingIcon = { Icon(Icons.Filled.ArrowDropDown, null) })
        ExposedDropdownMenu(open && enabled, { open = false }) { options.forEach { (k, v) -> DropdownMenuItem({ Text(show(v), fontSize = 16.sp) }, { onPick(k); open = false }, Modifier.heightIn(min = 48.dp)) } }
    }
}
/** A row of filters that scrolls sideways. */
@Composable fun Tabs(options: List<Pair<String, String>>, value: String, modifier: Modifier = Modifier, onPick: (String) -> Unit) =
    Row(modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) {
        options.forEach { (k, v) ->
            val on = k == value
            Box(Modifier.heightIn(min = 44.dp).background(if (on) Ink.brand else Color.White, RoundedCornerShape(50)).border(1.dp, if (on) Ink.brand else Ink.line, RoundedCornerShape(50)).selectable(on, role = Role.Tab) { onPick(k) }.padding(horizontal = 16.dp), Alignment.Center) { Text(tr(v), color = if (on) Color.White else Ink.text, fontWeight = FontWeight.SemiBold, fontSize = 15.sp) }
        }
    }
@Composable fun Pair2(label: String, value: String?, tone: Color = Ink.text, strong: Boolean = false) {
    if (value.isNullOrBlank()) return
    Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), Arrangement.spacedBy(16.dp)) { Text(tr(label), Modifier.weight(1f), color = Ink.soft, fontSize = 15.sp); Text(value, color = tone, fontWeight = if (strong) FontWeight.Bold else FontWeight.SemiBold, fontSize = if (strong) 18.sp else 15.sp, textAlign = TextAlign.End, modifier = Modifier.weight(1.2f, false)) }
}
@Composable fun Line() = HorizontalDivider(color = Ink.line)
@Composable fun Empty(title: String, note: String? = null) = Column(Modifier.fillMaxWidth().padding(24.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) { Text(tr(title), fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center); if (note != null) Text(tr(note), color = Ink.soft, textAlign = TextAlign.Center) }

/** Loads from the server and loads again whenever the books change anywhere. Old figures stay visible meanwhile. */
class Load<T>(val data: T?, val error: String?)
@Composable fun <T> load(app: AppModel, vararg keys: Any?, fresh: Boolean = false, fetch: suspend () -> T): Load<T> {
    val key = listOf(fetch.javaClass.name, *keys) // the class name tells one call from another
    @Suppress("UNCHECKED_CAST") var data by remember(*keys) { mutableStateOf(if (fresh) null else app.seen[key] as T?) }
    var error by remember(*keys) { mutableStateOf<String?>(null) }
    LaunchedEffect(app.tick, app.online, *keys) { try { data = fetch().also { app.seen[key] = it }; error = null } catch (e: ApiError) { error = e.message } }
    return Load(data, error)
}
@Composable fun <T> Load<T>.Show(content: @Composable (T) -> Unit) {
    if (data == null && error != null) Notice(error)
    else if (data == null) Box(Modifier.fillMaxWidth().padding(40.dp), Alignment.Center) { CircularProgressIndicator() }
    else content(data)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Page(title: String, onBack: (() -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}, translate: Boolean = true, content: @Composable ColumnScope.() -> Unit) = Column(Modifier.fillMaxSize().background(Ink.page)) {
    TopAppBar(title = { Text(if (translate) tr(title) else title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis) }, windowInsets = WindowInsets(0), navigationIcon = { if (onBack != null) IconButton(onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, tr("Back")) } }, actions = actions, colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White))
    Line()
    content()
}
@Composable fun ColumnScope.Body(content: @Composable ColumnScope.() -> Unit) = Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(14.dp)) { content(); Spacer(Modifier.height(88.dp)) }
@Composable fun IconText(icon: Any, text: String, modifier: Modifier = Modifier, onClick: () -> Unit) =
    Column(modifier.heightIn(min = 84.dp).background(Color.White, MaterialTheme.shapes.medium).clickable(role = Role.Button, onClick = onClick).padding(8.dp), Arrangement.Center, Alignment.CenterHorizontally) {
        if (icon is ImageVector) Icon(icon, null, Modifier.size(28.dp), Ink.brand) else Glyph(icon as Int, tint = Ink.brand, modifier = Modifier.size(28.dp))
        Spacer(Modifier.height(6.dp)); Text(tr(text), fontSize = 14.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, lineHeight = 18.sp)
    }
