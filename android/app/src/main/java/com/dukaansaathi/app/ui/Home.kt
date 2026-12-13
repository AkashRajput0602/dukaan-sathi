package com.dukaansaathi.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.R
import com.dukaansaathi.app.data.*
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonPrimitive

@Composable fun Home(app: AppModel, go: (String) -> Unit) {
    val today = load(app, app.business.id, "today") { app.api.period("today") }
    val recent = load(app, app.business.id, "recent") { app.api.entries(limit = 5) }
    Page(app.business.name, translate = false, actions = { IconButton({ go("settings") }) { Icon(Icons.Filled.Settings, tr("Settings")) } }) {
        Body {
            if (app.waiting.isNotEmpty()) WaitingPanel(app)
            Row(Modifier.fillMaxWidth().background(Ink.brand, MaterialTheme.shapes.medium).clickable(role = Role.Button) { go("voice") }.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Box(Modifier.size(56.dp).background(Color.White, MaterialTheme.shapes.extraLarge), Alignment.Center) { Glyph(R.drawable.ic_mic, tint = Ink.brand, modifier = Modifier.size(32.dp)) }
                Column { Text(tr("Tap and speak"), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp); Text("“${(SAMPLES[Strings.language] ?: SAMPLES["en"]!!)[1]}”", color = Color.White, fontSize = 14.sp) }
            }
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                IconText(R.drawable.ic_barcode, "Scan", Modifier.weight(1f)) { go("scan") }
                IconText(Icons.Filled.Add, "Add stock", Modifier.weight(1f)) { go("new/purchase") }
                IconText(Icons.Filled.ShoppingCart, "Record sale", Modifier.weight(1f)) { go("new/sale") }
                IconText(R.drawable.ic_money, "Add expense", Modifier.weight(1f)) { go("new/expense") }
            }
            today.Show { r ->
                val t = r.totals
                Panel(title = "Today") {
                    Figure("Sales", Fmt.money(t.revenue), big = true) { go("activity/sales") }; Line()
                    Figure("Gross profit", Fmt.money(t.grossProfit), profitNote(t)) { go("reports") }; Line()
                    Figure("Expenses", Fmt.money(t.expenses)) { go("activity/expenses") }; Line()
                    Figure("Estimated net profit", Fmt.money(t.netProfit)) { go("reports") }; Line()
                    Figure("Stock value now", Fmt.money(r.inventory.value), if (r.inventory.unvaluedCount > 0) "Some stock has no cost and is not included" else null) { go("inventory") }
                }
                if (r.lowStock.isNotEmpty()) Panel(title = "Alerts", action = { TextButton({ go("insights") }) { Text(tr("Insights")) } }) {
                    r.lowStock.take(4).forEachIndexed { n, p -> if (n > 0) Line(); StockAlert(p) { go("product/${p.id}") } }
                }
            }
            recent.Show { list ->
                Panel(title = "Recent transactions", action = { TextButton({ go("activity/all") }) { Text(tr("View all")) } }) {
                    if (list.items.isEmpty()) Empty("No entries yet", "Tap Speak and say what you bought or sold.")
                    list.items.forEachIndexed { n, e -> if (n > 0) Line(); EntryRow(e) { go("entry/${e.id}") } }
                }
            }
        }
    }
}
fun profitNote(t: Totals) = when (t.profitStatus) { "complete" -> if (t.estimatedCost) "Estimated cost" else null; else -> "Cost unknown, so profit is not counted" }

@Composable fun Figure(label: String, value: String, note: String? = null, big: Boolean = false, onClick: () -> Unit) =
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).semantics(mergeDescendants = true) {}.heightIn(min = 52.dp).padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text(tr(label), color = if (big) Ink.text else Ink.soft, fontSize = if (big) 17.sp else 15.sp); if (note != null) Text(tr(note), color = Ink.warn, fontSize = 13.sp) }
        Text(value, fontWeight = FontWeight.Bold, fontSize = if (big) 28.sp else 18.sp); Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = Ink.soft)
    }
@Composable fun StockAlert(p: Product, onClick: () -> Unit) = Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp).padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
    Column(Modifier.weight(1f)) {
        Text(p.label, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text("${tr("Left")} ${Fmt.qty(p.stock.qty, p.baseUnit)}" + (p.suggested?.let { " · ${tr("Suggested order")} ${Fmt.qty(it.quantity, p.baseUnit)}" } ?: ""), color = Ink.soft, fontSize = 14.sp)
    }
    Pill(stockWord(p.status), stockTone(p.status))
}
@Composable fun EntryRow(e: Entry, onClick: () -> Unit) = Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Pill(TYPES[e.type] ?: e.type, typeTone(e.type))
            when { e.status == "corrected" -> Pill("Replaced", Tone.Plain); e.status == "reversed" -> Pill("Cancelled", Tone.Plain); e.correctsId != null -> Pill("Corrected", Tone.Plain); e.isDemo -> Pill("Sample", Tone.Plain) }
        }
        Text(summary(e), fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text(listOf(e.customerName, Fmt.dateTime(e.date)).filter { it.isNotBlank() }.joinToString(" · "), color = Ink.soft, fontSize = 13.sp)
    }
    e.amount?.let { Text(sign(e.type) + Fmt.money(it), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = if (e.status == "confirmed") Ink.text else Ink.soft) }
}
private fun sign(type: String) = when (type) { "sale", "payment_received" -> "+"; "purchase", "expense" -> "−"; else -> "" }

/** Entries not yet accepted by the server. They are not part of any figure until they are. */
@Composable fun WaitingPanel(app: AppModel) = Panel(title = "Waiting to send") {
    Text(tr("Saved on this phone. It will be sent when the connection is back."), color = Ink.soft, fontSize = 14.sp)
    app.waiting.forEach { w ->
        Column(Modifier.padding(top = 10.dp), Arrangement.spacedBy(6.dp)) {
            Text(w.title, fontWeight = FontWeight.SemiBold)
            if (w.problem != null) Notice(w.problem, Tone.Bad)
            if (w.problem != null) Plain("Delete from this phone", color = Ink.bad) { app.dropWaiting(w.id) }
        }
    }
}

private fun JsonObject.s(k: String) = this[k]?.jsonPrimitive?.contentOrNull ?: ""
private fun JsonObject.n(k: String) = this[k]?.jsonPrimitive?.doubleOrNull ?: 0.0
/** The server picks the facts; this only puts them into words. */
fun insightText(i: Insight): String {
    val d = i.data; val name = "name" to d.s("displayName").ifBlank { d.s("name") }; val unit = d.s("unit")
    return when (i.code) {
        "OUT_OF_STOCK" -> tr("{name} is out of stock.", name)
        "LOW_STOCK" -> tr("{name} is low: {left} left, your level is {level}.", name, "left" to Fmt.qty(d.n("qty"), unit), "level" to Fmt.qty(d.n("threshold"), unit))
        "RESTOCK" -> tr("Order about {amount} of {name}. You sell about {rate} a day, so this covers two weeks.", name, "amount" to Fmt.qty(d.n("quantity"), unit), "rate" to Fmt.qty(d.n("perDay"), unit))
        "TOP_PRODUCT" -> tr("{name} sold the most this week: {amount}, {revenue}.", name, "amount" to Fmt.qty(d.n("quantity"), unit), "revenue" to Fmt.money(d.n("revenue")))
        "SALES_UP" -> tr("Sales this week are {pct}% higher than the week before: {now}, was {before}.", "pct" to Fmt.num(d.n("pct")), "now" to Fmt.money(d.n("revenue")), "before" to Fmt.money(d.n("previous")))
        "SALES_DOWN" -> tr("Sales this week are {pct}% lower than the week before: {now}, was {before}.", "pct" to Fmt.num(d.n("pct")), "now" to Fmt.money(d.n("revenue")), "before" to Fmt.money(d.n("previous")))
        "EXPENSE_UP" -> tr("{category} expenses this month are {pct}% higher than last month: {amount}.", "category" to tr(d.s("category")), "pct" to Fmt.num(d.n("pct")), "amount" to Fmt.money(d.n("amount")))
        "PROFIT_INCOMPLETE" -> tr("Sales worth {amount} this month have no known cost, so real profit may differ.", "amount" to Fmt.money(d.n("amount")))
        else -> ""
    }
}
@Composable fun Insights(app: AppModel, back: () -> Unit) {
    val r = load(app, app.business.id) { app.api.insights() }
    Page("Insights", back) { Body {
        Text(tr("Worked out from your own entries with fixed rules. No AI model writes these numbers."), color = Ink.soft)
        r.Show { list ->
            val rows = list.items.map { it to insightText(it) }.filter { it.second.isNotBlank() }
            Panel {
                if (rows.isEmpty()) Empty("Nothing to point out yet", "Insights appear after a few days of entries.")
                rows.forEachIndexed { n, (i, text) ->
                    if (n > 0) Line()
                    Column(Modifier.padding(vertical = 10.dp), Arrangement.spacedBy(6.dp)) {
                        Text(text, fontSize = 16.sp)
                        when (i.kind) { "recommendation" -> Pill("Suggestion", Tone.Brand); "estimate" -> Pill("Estimate", Tone.Warn); else -> Pill("Fact from your records", Tone.Plain) }
                    }
                }
            }
        }
    } }
}
