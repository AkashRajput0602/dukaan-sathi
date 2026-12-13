package com.dukaansaathi.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Edit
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
import com.dukaansaathi.app.R
import com.dukaansaathi.app.data.*
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonArray

@Composable fun Inventory(app: AppModel, go: (String) -> Unit) {
    var q by remember { mutableStateOf("") }; var sent by remember { mutableStateOf("") }; var filter by remember { mutableStateOf("") }
    LaunchedEffect(q) { if (q.isNotBlank()) delay(300); sent = q.trim() }
    val low = filter == "low"
    val r = load(app, app.business.id, sent, filter) { app.api.products(sent, if (low) "" else filter, if (low) "low" else "") }
    var cats by remember { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(r.data) { r.data?.categories?.takeIf { it.isNotEmpty() }?.let { c -> cats = (cats + c).distinct() } }
    Page("Inventory", actions = {
        IconButton({ go("scan") }) { Glyph(R.drawable.ic_barcode, "Scan a barcode") }
        IconButton({ go("productNew") }) { Icon(Icons.Filled.Add, tr("Add product")) }
    }) {
        Column(Modifier.background(Color.White).padding(vertical = 10.dp), Arrangement.spacedBy(10.dp)) {
            OutlinedTextField(q, { q = it.take(60) }, Modifier.fillMaxWidth().padding(horizontal = 16.dp), placeholder = { Text(tr("Name or barcode")) }, singleLine = true, shape = MaterialTheme.shapes.small, leadingIcon = { Icon(Icons.Filled.Search, tr("Search")) })
            Tabs(listOf("" to "All", "low" to "Low or out of stock") + cats.map { it to it }, filter) { filter = it }
        }
        Line()
        Box(Modifier.weight(1f)) {
            r.Show { list ->
                if (list.items.isEmpty()) Empty("No products found", "Add a product, or tap Speak and say what you bought.")
                else LazyColumn(contentPadding = PaddingValues(bottom = 100.dp)) { items(list.items, { it.id }) { p ->
                    Column(Modifier.background(Color.White).clickable(role = Role.Button) { go("product/${p.id}") }) {
                        Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) { Text(p.label, fontWeight = FontWeight.SemiBold, fontSize = 16.sp); Text(listOfNotNull(p.name.takeIf { it != p.label }, tr(p.category)).joinToString(" · "), color = Ink.soft, fontSize = 13.sp) }
                            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(3.dp)) { Text(Fmt.qty(p.stock.qty, p.baseUnit), fontWeight = FontWeight.Bold, fontSize = 16.sp); if (p.status != "ok") Pill(stockWord(p.status), stockTone(p.status)) }
                        }
                        Line()
                    }
                } }
            }
        }
    }
}

@Composable fun ProductPage(app: AppModel, id: String, go: (String) -> Unit, back: () -> Unit) {
    val r = load(app, id) { app.api.product(id).product }; val h = load(app, id, "h") { app.api.history(id) }
    val p = r.data
    Page(p?.label ?: "", back, translate = false, actions = { if (p != null) IconButton({ go("productEdit/$id") }) { Icon(Icons.Filled.Edit, tr("Edit product")) } }) {
        Body {
            r.Show { x ->
                Panel {
                    Row(verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(tr("In stock"), color = Ink.soft); Text(Fmt.qty(x.stock.qty, x.baseUnit), fontSize = 30.sp, fontWeight = FontWeight.Bold) }; Pill(stockWord(x.status), stockTone(x.status)) }
                    Spacer(Modifier.height(8.dp)); Line()
                    Pair2("Selling price", x.sellingPrice?.let { "${Fmt.money(it)} / ${tr(x.baseUnit)}" })
                    Pair2("Average cost", x.stock.avgCost?.let { "${Fmt.money(it)} / ${tr(x.baseUnit)}" } ?: tr("Cost unknown"))
                    Pair2("Stock value", Fmt.money(x.stock.value)); Pair2("Low-stock level", if (x.reorderThreshold > 0) Fmt.qty(x.reorderThreshold, x.baseUnit) else null)
                    Pair2("Suggested order", x.suggested?.let { Fmt.qty(it.quantity, x.baseUnit) }); Pair2("Category", tr(x.category)); Pair2("Barcode", x.barcodes.joinToString(", ") { it.barcode })
                    if (x.stock.knownQty + 0.0005 < x.stock.qty) Notice("Some of this stock came in without a price, so its value is incomplete.", Tone.Warn)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Big("Add stock", Modifier.weight(1f)) { go("new/purchase?product=$id") }; Big("Record sale", Modifier.weight(1f)) { go("new/sale?product=$id") } }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Plain("Change stock", Modifier.weight(1f)) { go("new/adjustment?product=$id") }; Plain("Speak about this product", Modifier.weight(1f)) { app.assistant.aboutProduct(id, x.label); go("voice") } }
            }
            Panel(title = "Stock history") { h.Show { list ->
                if (list.items.isEmpty()) Empty("No stock has moved yet.")
                list.items.take(40).forEachIndexed { n, m -> if (n > 0) Line()
                    Row(Modifier.fillMaxWidth().then(if (m.transactionId != null) Modifier.clickable(role = Role.Button) { go("entry/${m.transactionId}") } else Modifier).heightIn(min = 48.dp).padding(vertical = 8.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) { Text(tr(TYPES[m.movementType] ?: m.movementType), fontWeight = FontWeight.SemiBold); Text(Fmt.dateTime(m.date), color = Ink.soft, fontSize = 13.sp) }
                        if (m.voided || m.reversesId != null) Pill("Undone", Tone.Plain)
                        Text((if (m.quantity > 0) "+" else "") + Fmt.qty(m.quantity, p?.baseUnit), fontWeight = FontWeight.Bold, color = if (m.voided) Ink.soft else if (m.quantity < 0) Ink.bad else Ink.good, textDecoration = if (m.voided) TextDecoration.LineThrough else null)
                    }
                }
            } }
        }
    }
}

/** New product, optionally from a scanned barcode, or an existing one. */
@Composable fun ProductForm(app: AppModel, existing: Product?, scan: BarcodeReply?, done: (Product) -> Unit, back: () -> Unit) {
    val d = scan?.suggestion
    var name by remember { mutableStateOf(existing?.name ?: d?.name ?: "") }; var brand by remember { mutableStateOf(existing?.brand ?: d?.brand ?: "") }
    var category by remember { mutableStateOf(existing?.category ?: d?.category ?: "Other") }; var unit by remember { mutableStateOf(existing?.baseUnit ?: d?.baseUnit ?: if (scan != null) "packet" else "kg") }
    var price by remember { mutableStateOf(Fmt.plain(existing?.sellingPrice)) }; var level by remember { mutableStateOf(existing?.reorderThreshold?.takeIf { it > 0 }?.let { Fmt.plain(it) } ?: "") }
    var aliases by remember { mutableStateOf(existing?.aliases?.joinToString(", ") ?: "") }; var code by remember { mutableStateOf(scan?.barcode ?: "") }
    var packUnit by remember { mutableStateOf(existing?.packaging?.firstOrNull()?.unit ?: "") }; var packQty by remember { mutableStateOf(Fmt.plain(existing?.packaging?.firstOrNull()?.quantity)) }
    val job = remember { Job() }; val scope = rememberCoroutineScope()
    Page(if (existing != null) "Edit product" else "Add product", back) { Body {
        if (d != null && d.source.isNotBlank()) Notice("These details come from Open Food Facts, a public catalogue. Please check them before saving.", Tone.Warn)
        else if (scan != null) Notice("This product is not in your shop yet. Check the details and save it.", Tone.Warn)
        Input("Name", name, max = 80) { name = it }; Input("Brand (optional)", brand, max = 80) { brand = it }
        Choice("Category", category, CATEGORIES.map { it to it }) { category = it }; Choice("Count stock in", unit, UNITS.map { it to it }) { unit = it }
        Input("Selling price for one unit", price, number = true) { price = it }
        Input("Low-stock level", level, number = true, hint = "You are warned when stock falls below this.") { level = it }
        Input("Barcode (optional)", code, max = 48, keyboard = androidx.compose.ui.text.input.KeyboardType.Number) { code = it }
        Text(tr("Pack size (optional)") + ". " + tr("For example: 1 box holds 24."), color = Ink.soft, fontSize = 14.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Choice("Pack unit", packUnit, listOf("" to "None") + listOf("box", "bundle", "packet", "dozen").filter { it != unit }.map { it to it }, Modifier.weight(1f)) { packUnit = it }; Input("Quantity", packQty, Modifier.weight(1f), number = true) { packQty = it } }
        Input("Other names you say for it (optional)", aliases, hint = "Separate with commas. The voice assistant listens for these too.") { aliases = it }
        job.error?.let { Notice(it) }
        Big("Save", Modifier.fillMaxWidth(), name.isNotBlank(), job.busy) { job.run(scope) {
            val b = body("name" to name.trim(), "brand" to brand.trim(), "category" to category, "baseUnit" to unit, "sellingPrice" to price, "reorderThreshold" to level, "aliases" to aliases,
                "packaging" to JsonArray(if (packUnit.isNotBlank() && packQty.isNotBlank()) listOf(body("unit" to packUnit, "quantity" to packQty)) else emptyList()),
                "packDescription" to (existing?.packDescription ?: d?.packDescription ?: ""), "barcode" to code.trim().takeIf { existing == null && it.isNotEmpty() }, "barcodeSource" to d?.source?.takeIf { existing == null }, "imageUrl" to d?.imageUrl?.takeIf { existing == null })
            val p = if (existing != null) app.api.updateProduct(existing.id, b).product.also { if (code.isNotBlank()) app.api.linkBarcode(existing.id, code.trim()) } else app.api.createProduct(b).product
            app.changed(); app.say(tr(if (existing != null) "Product updated" else "Product added")); done(p)
        } }
    } }
}
