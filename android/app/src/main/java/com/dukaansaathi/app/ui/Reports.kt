package com.dukaansaathi.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.data.*
import java.time.Instant
import java.time.ZoneOffset

val RANGES = listOf("today" to "Today", "yesterday" to "Yesterday", "week" to "This week", "month" to "This month", "last30" to "Last 30 days", "custom" to "Choose dates")

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Reports(app: AppModel, go: (String) -> Unit) {
    var range by remember { mutableStateOf("week") }; var custom by remember { mutableStateOf<Pair<String, String>?>(null) }; var picking by remember { mutableStateOf(false) }
    val r = load(app, app.business.id, range, custom) { if (range == "custom" && custom != null) app.api.period("custom", custom!!.first, custom!!.second) else app.api.period(if (range == "custom") "week" else range) }
    val stock = load(app, app.business.id, "stock") { app.api.stockReport() }
    Page("Reports", actions = { TextButton({ go("insights") }) { Text(tr("Insights")) } }) {
        Box(Modifier.background(Color.White).padding(vertical = 10.dp)) { Tabs(RANGES, range) { if (it == "custom") picking = true else range = it } }
        Line()
        Body { r.Show { d ->
            val t = d.totals
            Text("${Fmt.day(d.from)} – ${Fmt.day(d.to)}", color = Ink.soft)
            if (t.uncostedRevenue > 0) Notice("${tr("Profit is incomplete. The cost is unknown for sales worth")} ${Fmt.money(t.uncostedRevenue)}${tr(", so they are left out of profit.")}", Tone.Warn)
            else if (t.estimatedCost) Notice("Part of the cost is estimated because some stock came in without a price.", Tone.Warn)
            Panel(title = "Profit") {
                Pair2("Sales", Fmt.money(t.revenue)); Delta(d.change?.revenue, true); Pair2("Cost of goods sold", Fmt.money(-t.cogs)); Line(); Pair2("Gross profit", Fmt.money(t.grossProfit), strong = true); Delta(d.change?.grossProfit, true)
                Pair2("Expenses", Fmt.money(-t.expenses)); Delta(d.change?.expenses, false); Line(); Pair2("Estimated net profit", Fmt.money(t.netProfit), if (t.netProfit < 0) Ink.bad else Ink.text, true)
                if (t.stockLoss > 0) Text("${tr("Damaged and expired stock, not subtracted above:")} ${Fmt.money(t.stockLoss)}", color = Ink.warn, fontSize = 14.sp)
            }
            if (d.trend.size > 1) {
                Panel(title = "Daily sales") { Bars(d.trend, "Daily sales", Ink.sales) { it.revenue } }
                Panel(title = "Revenue and expenses") { Lines(d.trend) }
                Panel(title = "Gross profit by day") { Bars(d.trend, "Gross profit by day", Ink.profit) { it.grossProfit } }
            }
            Panel(title = "Top products by sales") { Ranks(d.topProducts.take(6).map { Triple(it.label, it.revenue, Fmt.qty(it.quantity, it.unit)) }, Ink.sales) }
            Panel(title = "Sales by category") { Ranks(d.categories.map { Triple(tr(it.name), it.total, "") }, Ink.sales) }
            Panel(title = "Expenses by category") { Ranks(d.expenseByCategory.map { Triple(tr(it.name), it.total, "") }, Ink.spend) }
            Panel(title = "Money in and out") { Pair2("Received from sales and customers", Fmt.money(t.cashIn)); Pair2("Paid for purchases and expenses", Fmt.money(-t.cashOut)); Line(); Pair2("Difference", Fmt.money(t.cashFlow), strong = true); Pair2("Stock purchases in this period", Fmt.money(t.purchases)); Text(tr("Buying stock is not an expense. It becomes a cost when the goods are sold."), color = Ink.soft, fontSize = 13.sp) }
            stock.Show { s -> Panel(title = "Inventory") {
                Pair2("Stock value now", Fmt.money(s.value), strong = true); Pair2("Products", "${s.productCount}"); Pair2("Low or out of stock", "${s.lowCount}")
                Text(tr("Not sold for 30 days"), Modifier.padding(top = 10.dp), fontWeight = FontWeight.SemiBold)
                if (s.deadStock.isEmpty()) Text(tr("Everything you have kept for a month has sold at least once."), color = Ink.soft, fontSize = 14.sp)
                s.deadStock.forEach { Pair2(it.label, "${Fmt.qty(it.qty, it.unit)} · ${Fmt.money(it.value)}") }
            } }
        } }
    }
    if (picking) {
        val s = rememberDateRangePickerState(); val day = { ms: Long -> Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate().toString() }
        DatePickerDialog({ picking = false }, { TextButton({ custom = day(s.selectedStartDateMillis!!) to day(s.selectedEndDateMillis ?: s.selectedStartDateMillis!!); range = "custom"; picking = false }, enabled = s.selectedStartDateMillis != null) { Text(tr("Find")) } }, dismissButton = { TextButton({ picking = false }) { Text(tr("Cancel")) } }) { DateRangePicker(s, Modifier.height(460.dp), title = null, showModeToggle = false) }
    }
}
/** Shown only when the server could compare with a recorded earlier period. */
@Composable private fun Delta(pct: Double?, upIsGood: Boolean) { if (pct != null && pct != 0.0) Text("${if (pct > 0) "↑" else "↓"} ${Fmt.num(Math.abs(pct))}% ${tr("than the period before")}", color = if ((pct > 0) == upIsGood) Ink.good else Ink.bad, fontSize = 13.sp) }
@Composable private fun Ranks(rows: List<Triple<String, Double, String>>, color: Color) {
    if (rows.isEmpty()) { Text(tr("No entries in this period."), color = Ink.soft); return }
    val top = rows.maxOf { it.second }.coerceAtLeast(1.0)
    rows.forEach { (name, v, note) -> Column(Modifier.padding(vertical = 6.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) { Text(name, Modifier.weight(1f), maxLines = 1); if (note.isNotBlank()) Text(note, color = Ink.soft); Text(Fmt.money(v), fontWeight = FontWeight.SemiBold) }
        Box(Modifier.padding(top = 4.dp).fillMaxWidth((v / top).toFloat().coerceIn(0.01f, 1f)).height(8.dp).background(color, RoundedCornerShape(4.dp)))
    } }
}
@Composable private fun Readout(days: List<Day>, at: Int?, text: (Day) -> String) = Text(at?.let { days.getOrNull(it) }?.let { "${Fmt.day(it.date)}: ${text(it)}" } ?: "${Fmt.day(days.first().date)} – ${Fmt.day(days.last().date)}", color = if (at != null) Ink.text else Ink.soft, fontWeight = if (at != null) FontWeight.SemiBold else FontWeight.Normal, fontSize = 14.sp)
private fun Modifier.pickDay(count: Int, onPick: (Int) -> Unit) = pointerInput(count) { detectTapGestures { onPick((it.x / size.width * count).toInt().coerceIn(0, count - 1)) } }

/** One series per day. Tap a bar to read its value. */
@Composable private fun Bars(days: List<Day>, title: String, color: Color, value: (Day) -> Double) {
    var at by remember(days) { mutableStateOf<Int?>(null) }
    val hi = days.maxOf(value).coerceAtLeast(0.0); val lo = days.minOf(value).coerceAtMost(0.0); val span = (hi - lo).takeIf { it > 0 } ?: 1.0
    val label = "${tr(title)}. " + days.joinToString(", ") { "${Fmt.day(it.date)} ${Fmt.money(value(it))}" }
    Text(Fmt.money(hi), color = Ink.soft, fontSize = 12.sp)
    Canvas(Modifier.fillMaxWidth().height(130.dp).semantics { contentDescription = label }.pickDay(days.size) { at = it }) {
        val slot = size.width / days.size; val w = (slot * 0.7f).coerceAtMost(28.dp.toPx()).coerceAtLeast(2f); val zero = (hi / span * size.height).toFloat()
        drawLine(Ink.line, Offset(0f, zero), Offset(size.width, zero), 1.dp.toPx())
        days.forEachIndexed { i, d -> val h = (value(d) / span * size.height).toFloat(); if (h != 0f) drawRoundRect(if (at == null || at == i) color else color.copy(alpha = 0.4f), Offset(slot * i + (slot - w) / 2, if (h > 0) zero - h else zero), Size(w, Math.abs(h).coerceAtLeast(2f)), CornerRadius(3.dp.toPx())) }
    }
    Readout(days, at) { Fmt.money(value(it)) }
}
@Composable private fun Lines(days: List<Day>) {
    var at by remember(days) { mutableStateOf<Int?>(null) }
    val top = days.maxOf { maxOf(it.revenue, it.expenses) }.coerceAtLeast(1.0)
    val label = "${tr("Revenue and expenses")}. " + days.joinToString(", ") { "${Fmt.day(it.date)} ${Fmt.money(it.revenue)} / ${Fmt.money(it.expenses)}" }
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) { listOf("Revenue" to Ink.sales, "Expenses" to Ink.spend).forEach { (n, c) -> Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(10.dp).background(c, CircleShape)); Text(" " + tr(n), fontSize = 13.sp) } } }
    Text(Fmt.money(top), color = Ink.soft, fontSize = 12.sp)
    Canvas(Modifier.fillMaxWidth().height(130.dp).semantics { contentDescription = label }.pickDay(days.size) { at = it }) {
        val slot = size.width / days.size
        drawLine(Ink.line, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
        listOf<Pair<Color, (Day) -> Double>>(Ink.sales to { it.revenue }, Ink.spend to { it.expenses }).forEach { (c, v) ->
            val y = { d: Day -> (size.height - v(d) / top * (size.height - 4.dp.toPx())).toFloat() - 1.dp.toPx() }
            val path = Path(); days.forEachIndexed { i, d -> if (i == 0) path.moveTo(slot / 2, y(d)) else path.lineTo(slot * i + slot / 2, y(d)) }
            drawPath(path, c, style = Stroke(2.dp.toPx())); at?.let { drawCircle(Color.White, 6.dp.toPx(), Offset(slot * it + slot / 2, y(days[it]))); drawCircle(c, 4.dp.toPx(), Offset(slot * it + slot / 2, y(days[it]))) }
        }
    }
    Readout(days, at) { "${tr("Revenue")} ${Fmt.money(it.revenue)}, ${tr("Expenses")} ${Fmt.money(it.expenses)}" }
}
