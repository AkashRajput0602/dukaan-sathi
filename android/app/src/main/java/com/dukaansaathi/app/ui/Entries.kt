package com.dukaansaathi.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.SaveResult
import com.dukaansaathi.app.data.*
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonArray

@Composable fun Activity(app: AppModel, start: String, go: (String) -> Unit) {
    var group by remember(start) { mutableStateOf(start) }; var q by remember { mutableStateOf("") }; var sent by remember { mutableStateOf("") }; var all by remember { mutableStateOf(false) }; var limit by remember(group, sent) { mutableIntStateOf(50) }
    LaunchedEffect(q) { if (q.isNotBlank()) delay(300); sent = q.trim() }
    val r = load(app, app.business.id, group, sent, all, limit) { app.api.entries(if (group == "all") "" else group, sent, if (all) "all" else "", limit) }
    Page("Activity") {
        Column(Modifier.background(Color.White).padding(vertical = 10.dp), Arrangement.spacedBy(8.dp)) {
            Tabs(listOf("all" to "All", "purchases" to "Purchases", "sales" to "Sales", "expenses" to "Expenses", "adjustments" to "Adjustments", "payments" to "Payments"), group) { group = it }
            OutlinedTextField(q, { q = it.take(60) }, Modifier.fillMaxWidth().padding(horizontal = 16.dp), placeholder = { Text(tr("Product, customer or note")) }, singleLine = true, shape = MaterialTheme.shapes.small, leadingIcon = { Icon(Icons.Filled.Search, tr("Search")) })
            Row(Modifier.fillMaxWidth().clickable(role = Role.Checkbox) { all = !all }.heightIn(min = 44.dp).padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) { Checkbox(all, null, Modifier.padding(end = 10.dp)); Text(tr("Show replaced and cancelled"), fontSize = 15.sp) }
        }
        Line()
        Box(Modifier.weight(1f)) { r.Show { list ->
            if (list.items.isEmpty()) Empty("No entries found", "Add one here, or tap Speak and say it.")
            else LazyColumn(Modifier.background(Color.White), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 100.dp)) {
                items(list.items, { it.id }) { e -> EntryRow(e) { go("entry/${e.id}") }; Line() }
                if (list.total > list.items.size) item { Plain("Show more", Modifier.fillMaxWidth().padding(top = 12.dp)) { limit = (limit + 50).coerceAtMost(500) } }
            }
        } }
    }
}

@Composable fun EntryPage(app: AppModel, id: String, go: (String) -> Unit, back: () -> Unit) {
    val r = load(app, id) { app.api.entry(id) }; var asking by remember { mutableStateOf(false) }
    val job = remember { Job() }; val scope = rememberCoroutineScope()
    Page("Entry", back) { Body { r.Show { d ->
        val t = d.transaction
        if (t.status != "confirmed") Notice(if (t.status == "corrected") "This entry was replaced by a correction and is no longer counted." else "This entry was cancelled and is no longer counted.", Tone.Warn)
        Panel {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Pill(TYPES[t.type] ?: t.type, typeTone(t.type)); t.amount?.let { Text(Fmt.money(it), fontSize = 28.sp, fontWeight = FontWeight.Bold) } }
            Spacer(Modifier.height(8.dp))
            t.items.forEach { i -> Line()
                Pair2(i.label, Fmt.qty(i.quantity, i.unit)); if (i.totalAmount != null) Pair2("${Fmt.money(i.unitPrice)} / ${tr(i.unit)}", Fmt.money(i.totalAmount))
                if (t.type == "sale" || t.type == "credit") if (i.cogs == null) Text(tr("Cost unknown, so profit is not counted"), color = Ink.warn, fontSize = 14.sp) else { Pair2(if (i.costStatus == "estimated") "Estimated cost" else "Cost of goods", Fmt.money(i.cogs)); Pair2("Gross profit", Fmt.money((i.totalAmount ?: 0.0) - i.cogs)) }
            }
            Line()
            Pair2("Category", t.expenseCategory?.let { tr(it) }); Pair2("Customer", t.customerName); Pair2("Supplier", t.supplier); Pair2("Payment", PAYMENTS.find { it.first == t.paymentMethod }?.second?.let { tr(it) }); Pair2("Note", t.description)
            Pair2("Date", Fmt.date(t.date)); Pair2("Entered", SOURCES[t.source]?.let { tr(it) })
        }
        if (d.previousVersions.isNotEmpty()) Panel(title = "Earlier versions") { d.previousVersions.forEach { p -> Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), Arrangement.SpaceBetween) { Text(summary(p), Modifier.weight(1f), color = Ink.soft, textDecoration = TextDecoration.LineThrough); Text(Fmt.money(p.amount), color = Ink.soft) } } }
        job.error?.let { Notice(it) }
        if (t.status == "confirmed") Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Plain("Cancel entry", Modifier.weight(1f), color = Ink.bad) { asking = true }; Big("Correct", Modifier.weight(1f)) { go("correct/$id") } }
        if (asking) AlertDialog({ asking = false }, { Big("Cancel entry", color = Ink.bad, busy = job.busy) { job.run(scope) { asking = false; app.api.reverse(id); app.changed(); app.say(tr("Entry cancelled")); back() } } }, dismissButton = { Plain("Keep it") { asking = false } },
            title = { Text(tr("Cancel this entry?")) }, text = { Text(tr("Stock and reports go back as if it never happened. It stays visible in the history.")) })
    } } }
}

private data class LineIn(val product: String = "", val qty: String = "", val unit: String = "", val total: Boolean = false, val price: String = "")

/** New entry, or a correction of one. The total shown is a preview; the server works out totals, stock and cost. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun EntryForm(app: AppModel, initial: String, entry: Entry?, productId: String?, source: String, done: () -> Unit, back: () -> Unit) {
    var type by remember { mutableStateOf(entry?.type ?: initial) }
    val lines = remember { mutableStateListOf<LineIn>().apply { if (entry != null) addAll(entry.items.map { LineIn(it.productId, Fmt.plain(it.quantity), it.unit, it.priceBasis == "total", Fmt.plain(if (it.priceBasis == "total") it.totalAmount else it.unitPrice)) }) else if (initial != "expense" && initial != "payment_received") add(LineIn()) } }
    var amount by remember { mutableStateOf(if (entry?.items?.isEmpty() == true) Fmt.plain(entry.amount) else "") }; var category by remember { mutableStateOf(entry?.expenseCategory ?: "") }
    var customer by remember { mutableStateOf(entry?.customerName ?: "") }; var supplier by remember { mutableStateOf(entry?.supplier ?: "") }; var pay by remember { mutableStateOf(if (entry != null) entry.paymentMethod ?: "" else "cash") }; var note by remember { mutableStateOf(entry?.description ?: "") }
    val firstDay = remember { Fmt.dayKey(entry?.date) }; var day by remember { mutableStateOf(firstDay) }; var dates by remember { mutableStateOf(false) }
    var warn by remember { mutableStateOf<Triple<String, String, Pair<String, Any>>?>(null) }
    val key = remember { UUID.randomUUID().toString() } // the same for every retry of this form, so it can only be saved once
    val job = remember { Job() }; val scope = rememberCoroutineScope()
    val products = load(app, app.business.id) { app.allProducts() }
    val isSale = type == "sale" || type == "credit"; val noPrice = type in listOf("adjustment", "damaged", "expired")
    fun pick(n: Int, id: String) { val p = products.data?.find { it.id == id } ?: return; lines[n] = lines[n].copy(product = id, unit = p.baseUnit, price = if (isSale && p.sellingPrice != null) Fmt.plain(p.sellingPrice) else lines[n].price, total = if (isSale && p.sellingPrice != null) false else lines[n].total) }
    LaunchedEffect(products.data) { if (entry == null && productId != null && lines.firstOrNull()?.product == "") pick(0, productId) }
    fun lineTotal(l: LineIn): Double { val p = l.price.toDoubleOrNull() ?: return 0.0; return if (l.total) p else Math.round(p * (l.qty.toDoubleOrNull() ?: 0.0) * 100) / 100.0 }
    val ready = if (lines.isEmpty()) (amount.toDoubleOrNull() ?: 0.0) > 0 && (type != "expense" || category.isNotBlank()) && (type != "payment_received" || customer.isNotBlank())
        else lines.all { it.product.isNotBlank() && it.qty.toDoubleOrNull() != null && (!isSale || it.price.toDoubleOrNull() != null) } && (type != "credit" || customer.isNotBlank())

    fun save(vararg extra: Pair<String, Any>) = job.run(scope) {
        warn = null
        val items = lines.map { l -> body("productId" to l.product, "unit" to l.unit, (if (type == "adjustment") "countedQuantity" else "quantity") to l.qty, (if (l.total) "totalAmount" else "unitPrice") to l.price.takeIf { !noPrice && it.isNotBlank() }) }
        // The form records when the entry was made, so one sent later still lands on the right day.
        val date = if (day != firstDay) day else if (entry == null) Instant.now().toString() else null
        val b = body("type" to type, "items" to items.takeIf { it.isNotEmpty() }?.let { JsonArray(it) }, "amount" to amount.takeIf { items.isEmpty() }, "expenseCategory" to category.takeIf { type == "expense" }, "customerName" to customer.trim(), "supplier" to supplier.trim(), "paymentMethod" to pay,
            "description" to note.trim(), "date" to date, "source" to source, "idempotencyKey" to key, *extra)
        val title = tr(TYPES[type] ?: type) + ": " + if (lines.isEmpty()) Fmt.money(amount.toDoubleOrNull()) else lines.joinToString(" + ") { l -> "${products.data?.find { it.id == l.product }?.label ?: ""}, ${Fmt.qty(l.qty.toDoubleOrNull() ?: 0.0, l.unit)}" }
        try {
            val r = app.save(if (entry != null) "correct/${entry.id}" else "create", b, title)
            app.say(tr(if (r == SaveResult.Queued) "Saved on this phone. It will be sent when the connection is back." else if (entry != null) "Correction saved" else "Entry saved")); done()
        } catch (e: ApiError) {
            when {
                e.code == "POSSIBLE_DUPLICATE" || e.code == "OVERPAYMENT" -> warn = Triple(e.message!!, "Save anyway", "force" to true)
                e.code == "INSUFFICIENT_STOCK" && isSale && entry == null -> warn = Triple(e.message!!, "Adjust stock and sell", "onShortage" to "adjust")
                else -> throw e
            }
        }
    }
    Page(if (entry != null) "Correct this entry" else when (initial) { "purchase" -> "Add purchase"; "sale" -> "Record sale"; "expense" -> "Add expense"; else -> "Change stock" }, back) { Body {
        if (entry != null) Text(tr("The old entry stays in the history. Stock and profit are worked out again."), color = Ink.soft)
        if (entry == null && initial == "adjustment") Choice("What happened?", type, listOf("adjustment" to "I counted the stock", "damaged" to "Damaged", "expired" to "Expired", "opening_stock" to "Opening stock")) { type = it }
        if (entry == null && initial == "sale") Row(Modifier.fillMaxWidth().clickable(role = Role.Checkbox) { type = if (type == "credit") "sale" else "credit" }.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) { Checkbox(type == "credit", null, Modifier.padding(end = 10.dp)); Text(tr("Customer will pay later (credit)"), fontWeight = FontWeight.SemiBold) }
        if (products.error != null && products.data == null && lines.isNotEmpty()) Notice(products.error)
        lines.forEachIndexed { n, l ->
            val p = products.data?.find { it.id == l.product }
            Panel { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Choice("Product", l.product, products.data?.map { it.id to if (it.label != it.name) "${it.label} (${it.name})" else it.name } ?: entry?.items?.map { it.productId to it.label } ?: emptyList(), translate = false, enabled = entry == null) { pick(n, it) }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Input(if (type == "adjustment") "Counted" else "Quantity", l.qty, Modifier.weight(1f), number = true) { lines[n] = l.copy(qty = it) }
                    Choice("Unit", l.unit, (listOf(l.unit).filter { it.isNotBlank() } + (if (p != null) unitsFor(p) else emptyList())).distinct().map { it to it }, Modifier.weight(1f)) { lines[n] = l.copy(unit = it) }
                }
                if (!noPrice) {
                    Input(if (isSale) "Price" else "Cost", l.price, number = true, hint = if (!isSale) "Leave the cost empty if you do not know it." else null) { lines[n] = l.copy(price = it) }
                    Choice("This price is for", if (l.total) "total" else "unit", listOf("unit" to "One unit", "total" to "The whole quantity")) { lines[n] = l.copy(total = it == "total") }
                }
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Text(if (p != null) "${tr("In stock")} ${Fmt.qty(p.stock.qty, p.baseUnit)}" else "", color = Ink.soft, fontSize = 14.sp); if (entry == null && lines.size > 1) IconButton({ lines.removeAt(n) }) { Icon(Icons.Filled.Delete, tr("Remove"), tint = Ink.bad) } }
            } }
        }
        if (lines.isNotEmpty() && entry == null) Plain("Another product", Modifier.fillMaxWidth()) { lines += LineIn() }
        if (lines.isEmpty()) Input("Amount", amount, number = true) { amount = it }
        if (type == "expense") Choice("Expense category", category, EXPENSES.map { it to it }) { category = it }
        if (isSale || type == "payment_received") Input(if (type == "sale") "Customer (optional)" else "Customer", customer, max = 80) { customer = it }
        if (type == "purchase") Input("Supplier (optional)", supplier, max = 80) { supplier = it }
        if (type in listOf("purchase", "sale", "expense")) Choice("Payment", pay, listOf("" to "Not recorded") + PAYMENTS.filter { it.first != "credit" || type == "purchase" }) { pay = it }
        Plain("${tr("Date")}: ${Fmt.day(day)}", Modifier.fillMaxWidth()) { dates = true }
        Input("Note (optional)", note) { note = it }
        if (lines.isNotEmpty() && !noPrice) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Text(tr("Total"), fontSize = 17.sp); Text(Fmt.money(lines.sumOf { lineTotal(it) }), fontSize = 24.sp, fontWeight = FontWeight.Bold) }
        job.error?.let { Notice(it) }
        warn?.let { (m, label, opt) -> Notice(m, Tone.Warn, label) { save(opt) } }
        Big("Save", Modifier.fillMaxWidth(), ready, job.busy) { save() }
    } }
    if (dates) {
        val limit = LocalDate.now(Fmt.zone)
        val state = rememberDatePickerState(LocalDate.parse(day).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(), selectableDates = object : SelectableDates { override fun isSelectableDate(utcTimeMillis: Long) = !Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate().isAfter(limit) })
        DatePickerDialog({ dates = false }, { TextButton({ state.selectedDateMillis?.let { day = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }; dates = false }) { Text(tr("Save")) } }, dismissButton = { TextButton({ dates = false }) { Text(tr("Cancel")) } }) { DatePicker(state) }
    }
}
