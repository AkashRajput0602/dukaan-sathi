package com.dukaansaathi.app.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/** What the server sends. Totals, stock and profit are always the server's figures; the app never works them out itself. */
@Serializable data class Business(
    @SerialName("_id") val id: String = "", val name: String = "", val ownerName: String = "", val category: String = "Kirana", val language: String = "en",
    val currency: String = "INR", val timezone: String = "Asia/Kolkata", val onboarded: Boolean = false, val externalLookup: Boolean = true,
)
@Serializable data class AuthReply(val token: String = "", val business: Business)
@Serializable data class BusinessReply(val business: Business)
@Serializable data class Marker(val marker: String = "")
@Serializable data class Provider(val provider: String = "", val model: String? = null)
@Serializable data class Providers(val stt: Provider = Provider(), val intent: Provider = Provider(), val tts: Provider = Provider())
@Serializable data class Config(val dbConnected: Boolean = false, val dbTransactional: Boolean = false, val providers: Providers = Providers())

@Serializable data class Stock(val qty: Double = 0.0, val value: Double = 0.0, val knownQty: Double = 0.0, val avgCost: Double? = null)
@Serializable data class Pack(val unit: String = "", val quantity: Double = 0.0)
@Serializable data class Code(val barcode: String = "", val type: String = "", val source: String = "")
@Serializable data class Suggested(val quantity: Double = 0.0, val perDay: Double = 0.0)
@Serializable data class Product(
    @SerialName("_id") val id: String = "", val name: String = "", val displayName: String = "", val aliases: List<String> = emptyList(), val category: String = "Other", val brand: String = "",
    val baseUnit: String = "piece", val packDescription: String = "", val sellingPrice: Double? = null, val reorderThreshold: Double = 0.0, val stock: Stock = Stock(),
    val packaging: List<Pack> = emptyList(), val status: String = "ok", val suggested: Suggested? = null, val barcodes: List<Code> = emptyList(),
) { val label get() = displayName.ifBlank { name } }
@Serializable data class ProductList(val items: List<Product> = emptyList(), val categories: List<String> = emptyList())
@Serializable data class ProductReply(val product: Product)
@Serializable data class Movement(
    @SerialName("_id") val id: String = "", val transactionId: String? = null, val movementType: String = "", val quantity: Double = 0.0, val totalCost: Double? = null, val date: String = "",
    val voided: Boolean = false, val reversesId: String? = null,
)
@Serializable data class MovementList(val items: List<Movement> = emptyList())
/** A product proposed by the public catalogue. Unverified, so the owner checks it before it is saved. */
@Serializable data class Draft(val name: String = "", val brand: String = "", val packDescription: String = "", val imageUrl: String = "", val category: String = "Other", val baseUnit: String = "packet", val source: String = "")
@Serializable data class BarcodeReply(val barcode: String = "", val barcodeType: String? = null, val product: Product? = null, val suggestion: Draft? = null)
@Serializable data class Staple(val key: String = "", val name: String = "", val displayName: String = "", val category: String = "", val baseUnit: String = "kg")
@Serializable data class StapleList(val items: List<Staple> = emptyList())

@Serializable data class Item(
    val productId: String = "", val productName: String = "", val displayName: String = "", val quantity: Double = 0.0, val unit: String = "", val unitPrice: Double? = null, val totalAmount: Double? = null,
    val priceBasis: String? = null, val cogs: Double? = null, val costStatus: String? = null,
) { val label get() = displayName.ifBlank { productName } }
@Serializable data class Entry(
    @SerialName("_id") val id: String = "", val type: String = "", val amount: Double? = null, val items: List<Item> = emptyList(), val description: String = "", val expenseCategory: String? = null,
    val supplier: String = "", val paymentMethod: String? = null, val customerName: String = "", val date: String = "", val status: String = "confirmed", val correctsId: String? = null, val source: String = "", val isDemo: Boolean = false,
)
@Serializable data class EntryList(val items: List<Entry> = emptyList(), val total: Int = 0)
@Serializable data class EntryReply(val transaction: Entry, val previousVersions: List<Entry> = emptyList())

@Serializable data class Totals(
    val revenue: Double = 0.0, val uncostedRevenue: Double = 0.0, val cogs: Double = 0.0, val grossProfit: Double = 0.0, val expenses: Double = 0.0, val netProfit: Double = 0.0,
    val purchases: Double = 0.0, val stockLoss: Double = 0.0, val cashIn: Double = 0.0, val cashOut: Double = 0.0, val cashFlow: Double = 0.0, val estimatedCost: Boolean = false, val profitStatus: String = "complete",
)
@Serializable data class ChangePct(val revenue: Double? = null, val grossProfit: Double? = null, val expenses: Double? = null, val netProfit: Double? = null)
@Serializable data class Day(val date: String = "", val revenue: Double = 0.0, val grossProfit: Double = 0.0, val expenses: Double = 0.0)
@Serializable data class Top(val productId: String = "", val name: String = "", val displayName: String = "", val unit: String? = null, val quantity: Double = 0.0, val revenue: Double = 0.0, val grossProfit: Double = 0.0, val costKnown: Boolean = true) { val label get() = displayName.ifBlank { name } }
@Serializable data class Group(val name: String = "", val total: Double = 0.0)
@Serializable data class StockTotals(val value: Double = 0.0, val productCount: Int = 0, val unvaluedCount: Int = 0, val lowCount: Int = 0)
@Serializable data class Report(
    val from: String = "", val to: String = "", val totals: Totals = Totals(), val change: ChangePct? = null, val trend: List<Day> = emptyList(), val topProducts: List<Top> = emptyList(),
    val categories: List<Group> = emptyList(), val expenseByCategory: List<Group> = emptyList(), val inventory: StockTotals = StockTotals(), val lowStock: List<Product> = emptyList(),
)
@Serializable data class Dead(@SerialName("_id") val id: String = "", val name: String = "", val displayName: String = "", val qty: Double = 0.0, val unit: String = "", val value: Double = 0.0, val lastSale: String? = null) { val label get() = displayName.ifBlank { name } }
@Serializable data class StockReport(val value: Double = 0.0, val productCount: Int = 0, val unvaluedCount: Int = 0, val lowCount: Int = 0, val deadStock: List<Dead> = emptyList(), val deadStockValue: Double = 0.0)
@Serializable data class Insight(val kind: String = "", val tone: String = "", val code: String = "", val data: JsonObject = JsonObject(emptyMap()))
@Serializable data class InsightList(val items: List<Insight> = emptyList())

@Serializable data class Reply(val text: String = "", val language: String = "en", val code: String = "", val speech: String = "")
@Serializable data class Option(val id: String = "", val label: String = "")
@Serializable data class Card(
    val operationId: String = "", val kind: String = "", val date: String? = null, val awaiting: String? = null, val productName: String? = null, val displayName: String? = null, val isNewProduct: Boolean = false,
    val quantity: Double? = null, val unit: String? = null, val unitPrice: Double? = null, val totalAmount: Double? = null, val usedListPrice: Boolean = false, val stockBefore: Double? = null, val stockAfter: Double? = null,
    val baseUnit: String? = null, val customerName: String? = null, val expenseCategory: String? = null, val targetKind: String? = null, val label: String? = null, val before: String? = null, val after: String? = null,
)
@Serializable data class Active(@SerialName("_id") val id: String = "", val name: String = "", val displayName: String = "")
@Serializable data class Turn(
    val sessionId: String = "", val state: String = "idle", val reply: Reply = Reply(), val card: Card? = null, val options: List<Option> = emptyList(), val result: JsonObject? = null,
    val transcript: String? = null, val engine: String? = null, val language: String? = null,
)
