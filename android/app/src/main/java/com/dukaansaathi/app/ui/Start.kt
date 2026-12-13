package com.dukaansaathi.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.BuildConfig
import com.dukaansaathi.app.R
import com.dukaansaathi.app.data.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray

/** Runs a save, shows its error, and blocks a second tap while it is working. */
class Job { var busy by mutableStateOf(false); var error by mutableStateOf<String?>(null)
    fun run(scope: CoroutineScope, work: suspend () -> Unit) { if (busy) return; busy = true; error = null; scope.launch(Dispatchers.Main.immediate) { try { work() } catch (e: ApiError) { error = e.message } finally { busy = false } } } }

@Composable fun Logo() = Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Box(Modifier.size(52.dp).background(Ink.brand, RoundedCornerShape(12.dp)), Alignment.Center) { Glyph(R.drawable.ic_mic, tint = Color.White, modifier = Modifier.size(30.dp)) }
    Column { Text("Dukaan Saathi", fontSize = 24.sp, fontWeight = FontWeight.Bold); Text(tr("Run your shop by speaking."), color = Ink.soft) }
}

@Composable fun SignIn(app: AppModel) {
    var fresh by remember { mutableStateOf(false) }
    var login by remember { mutableStateOf("") }; var password by remember { mutableStateOf("") }; var shop by remember { mutableStateOf("") }; var owner by remember { mutableStateOf("") }
    var server by remember { mutableStateOf(app.store.server.ifBlank { BuildConfig.SERVER }) }; var showServer by remember { mutableStateOf(app.store.server.isBlank()) }
    val job = remember { Job() }; val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().background(Ink.page).verticalScroll(rememberScrollState()).padding(20.dp), Arrangement.spacedBy(16.dp)) {
        Spacer(Modifier.height(8.dp)); Logo()
        Panel(title = if (fresh) "Open a new shop account" else "Sign in") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Choice("Language", Strings.language, LANGUAGES.map { it.code to "${it.native} (${it.name})" }, translate = false) { Strings.language = it; app.store.language = it }
                if (fresh) { Input("Shop name", shop, max = 80) { shop = it }; Input("Your name (optional)", owner, max = 80) { owner = it } }
                Input("Phone number or email", login, max = 120, keyboard = KeyboardType.Email) { login = it }
                Input("Password", password, secret = true, max = 200, hint = if (fresh) "At least 6 characters." else null) { password = it }
                if (showServer) Input("Server address", server, keyboard = KeyboardType.Uri) { server = it }
                job.error?.let { Notice(it) }
                Big(if (fresh) "Create account" else "Sign in", Modifier.fillMaxWidth(), login.isNotBlank() && password.isNotBlank() && (!fresh || shop.isNotBlank()), job.busy) {
                    job.run(scope) { app.signIn(server) { if (fresh) it.register(body("login" to login.trim(), "password" to password, "shopName" to shop.trim(), "ownerName" to owner.trim(), "language" to Strings.language)) else it.login(login.trim(), password) } }
                }
                TextButton({ fresh = !fresh; job.error = null }, Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(tr(if (fresh) "I already have an account" else "Open a new shop account")) }
                if (!showServer) TextButton({ showServer = true }, Modifier.fillMaxWidth()) { Text(tr("Server address"), color = Ink.soft) }
            }
        }
    }
}

/** First-run setup. Every step can be skipped. */
@Composable fun Setup(app: AppModel) {
    var step by remember { mutableIntStateOf(1) }
    var category by remember { mutableStateOf(app.business.category) }; var currency by remember { mutableStateOf(app.business.currency) }; var zone by remember { mutableStateOf(app.business.timezone) }
    val picked = remember { mutableStateMapOf<String, Pair<String, String>>() }
    val job = remember { Job() }; val scope = rememberCoroutineScope()
    val staples = load(app, app.business.language) { app.api.staples() }
    Page(if (step == 1) "About your shop" else "What is in your shop now?") {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(12.dp)) {
            if (step == 1) {
                Choice("Type of shop", category, SHOP_TYPES.map { it to it }) { category = it }
                Choice("Currency", currency, CURRENCIES.map { it to it }, translate = false) { currency = it }
                Choice("Time zone", zone, ZONES.map { it to it }, translate = false) { zone = it }
                Text(tr("Decides when a new day starts in your reports."), color = Ink.soft, fontSize = 14.sp)
            } else {
                Text(tr("Tick what you sell and enter what is on the shelf. You can leave amounts empty and add more later by speaking or scanning."), color = Ink.soft)
                staples.Show { list ->
                    Panel { list.items.forEachIndexed { n, s ->
                        val row = picked[s.key]
                        if (n > 0) Line()
                        Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(role = Role.Checkbox) { if (row == null) picked[s.key] = "" to "" else picked.remove(s.key) }, verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(row != null, null, Modifier.padding(end = 12.dp)); Text(s.displayName.ifBlank { s.name }, fontWeight = FontWeight.SemiBold)
                            if (s.displayName.isNotBlank() && s.displayName != s.name) Text(" · ${s.name}", color = Ink.soft)
                        }
                        if (row != null) Row(Modifier.padding(bottom = 10.dp), Arrangement.spacedBy(10.dp)) {
                            OutlinedTextField(row.first, { picked[s.key] = it.filter { c -> c.isDigit() || c == '.' } to row.second }, Modifier.weight(1f), label = { Text("${tr("Quantity")} (${tr(s.baseUnit)})") }, singleLine = true, keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Decimal))
                            Input("Cost", row.second, Modifier.weight(1f), number = true) { picked[s.key] = row.first to it }
                        }
                    } }
                }
            }
            job.error?.let { Notice(it) }
        }
        Row(Modifier.fillMaxWidth().background(Color.White).padding(16.dp), Arrangement.spacedBy(12.dp)) {
            Plain(if (step == 1) "Skip setup" else "Skip for now", Modifier.weight(1f), !job.busy) { job.run(scope) { app.saveBusiness("onboarded" to true) } }
            if (step == 1) Big("Next", Modifier.weight(1f), busy = job.busy) { job.run(scope) { app.saveBusiness("category" to category, "currency" to currency, "timezone" to zone); step = 2 } }
            else Big("Add to my shop", Modifier.weight(1f), picked.isNotEmpty(), job.busy) {
                job.run(scope) {
                    val rows = staples.data!!.items.filter { it.key in picked }.map { s -> body("name" to s.name, "unit" to s.baseUnit, "category" to s.category, "quantity" to picked[s.key]!!.first, "purchaseCost" to picked[s.key]!!.second) }
                    app.api.importProducts(JsonArray(rows)); app.saveBusiness("onboarded" to true)
                }
            }
        }
    }
}
