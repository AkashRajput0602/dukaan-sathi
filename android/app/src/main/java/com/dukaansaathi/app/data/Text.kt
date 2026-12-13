package com.dukaansaathi.app.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Currency
import java.util.Locale

/** Interface text. The English sentence is the key; the table is the web app's own file. */
object Strings {
    private var table: Map<String, List<String>> = emptyMap()
    var language by mutableStateOf("en")
    fun load(text: String) {
        table = text.lineSequence().filter { it.isNotBlank() && !it.startsWith("# ") }.map { row -> row.split(" | ").map { it.trim() } }.filter { it.size == 4 }.associateBy { it[0] }
    }
    fun get(key: String, lang: String = language): String = when (lang) { "hi" -> 1; "mr" -> 2; "kn" -> 3; else -> 0 }.let { table[key]?.get(it) ?: key }
}
fun tr(key: String, vararg values: Pair<String, String>): String {
    val text = Strings.get(key)
    if (values.isEmpty()) return text
    val map = values.toMap()
    return Regex("\\{(\\w+)\\}").replace(text) { map[it.groupValues[1]] ?: it.value } // one pass, so a product name containing {x} is left alone
}

data class Language(val code: String, val name: String, val native: String) { val locale: Locale get() = Locale(code, "IN") }
val LANGUAGES = listOf(
    Language("en", "English", "English"), Language("hi", "Hindi", "हिन्दी"), Language("mr", "Marathi", "मराठी"), Language("kn", "Kannada", "ಕನ್ನಡ"), Language("bn", "Bengali", "বাংলা"),
    Language("ta", "Tamil", "தமிழ்"), Language("te", "Telugu", "తెలుగు"), Language("ml", "Malayalam", "മലയാളം"), Language("gu", "Gujarati", "ગુજરાતી"), Language("pa", "Punjabi", "ਪੰਜਾਬੀ"),
)
fun languageOf(code: String) = LANGUAGES.find { it.code == code } ?: LANGUAGES[0]

val SAMPLES = mapOf(
    "en" to listOf("Bought 20 kilo rice for 1000 rupees", "Sold 5 kilo rice for 350 rupees", "Paid 500 rupees electricity bill", "How much rice is left?", "What is my profit today?"),
    "hi" to listOf("20 किलो चावल खरीदा, 1000 रुपये दिए", "5 किलो चावल 350 रुपये में बेचा", "आज बिजली का बिल 500 रुपये दिया", "कितना चावल बचा है?", "आज कितना मुनाफा हुआ?"),
    "mr" to listOf("20 किलो तांदूळ 1000 रुपयांना घेतला", "5 किलो तांदूळ 350 रुपयांना विकला", "आज वीज बिल 500 रुपये भरले", "किती तांदूळ शिल्लक आहे?", "आज किती नफा झाला?"),
    "kn" to listOf("20 ಕೆಜಿ ಅಕ್ಕಿ 1000 ರೂಪಾಯಿಗೆ ಖರೀದಿಸಿದೆ", "5 ಕೆಜಿ ಅಕ್ಕಿ 350 ರೂಪಾಯಿಗೆ ಮಾರಿದೆ", "ಇಂದು ವಿದ್ಯುತ್ ಬಿಲ್ 500 ರೂಪಾಯಿ ಕಟ್ಟಿದೆ", "ಎಷ್ಟು ಅಕ್ಕಿ ಉಳಿದಿದೆ?", "ಇಂದು ಎಷ್ಟು ಲಾಭ ಆಯಿತು?"),
)

/** Numbers and dates, in the shop's currency and timezone. */
object Fmt {
    var currency = "INR"
    var zone: ZoneId = ZoneId.of("Asia/Kolkata")
    private val india = Locale("en", "IN")
    fun configure(b: Business) { currency = b.currency; zone = runCatching { ZoneId.of(b.timezone) }.getOrDefault(ZoneId.of("Asia/Kolkata")) }
    fun money(n: Double?): String {
        if (n == null) return "—"
        val whole = Math.abs(n - Math.rint(n)) < 0.005
        val symbol = if (currency == "INR") "₹" else runCatching { Currency.getInstance(currency).getSymbol(india) }.getOrDefault(currency).let { if (it.length > 1) "$it " else it }
        val text = grouped(BigDecimal.valueOf(Math.abs(n)).setScale(if (whole) 0 else 2, RoundingMode.HALF_UP))
        return (if (n < 0 && text != "0") "-" else "") + symbol + text
    }
    fun num(n: Double): String = (if (n < 0) "-" else "") + grouped(BigDecimal.valueOf(Math.abs(n)).setScale(3, RoundingMode.HALF_UP).stripTrailingZeros())
    /** 1,23,45,678.50: written out here because phones differ in how they group Indian numbers. */
    private fun grouped(d: BigDecimal): String {
        val (int, dec) = d.toPlainString().split('.').let { it[0] to it.getOrNull(1) }
        val head = int.dropLast(3).reversed().chunked(2).joinToString(",").reversed()
        return (if (head.isEmpty()) int else "$head,${int.takeLast(3)}") + (dec?.let { ".$it" } ?: "")
    }
    fun qty(n: Double, unit: String? = null) = if (unit.isNullOrBlank()) num(n) else "${num(n)} ${tr(unit)}"
    /** For an input box: no grouping commas. */
    fun plain(n: Double?): String = n?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() } ?: ""
    private fun at(iso: String): ZonedDateTime? = runCatching { Instant.parse(iso).atZone(zone) }.getOrNull()
    private fun pattern(p: String) = DateTimeFormatter.ofPattern(p, languageOf(Strings.language).locale)
    fun date(iso: String) = at(iso)?.format(pattern("d MMM yyyy")) ?: ""
    fun dateTime(iso: String) = at(iso)?.format(pattern("d MMM, h:mm a")) ?: ""
    fun day(key: String) = runCatching { if (key.length == 7) LocalDate.parse("$key-01").format(pattern("MMM yy")) else LocalDate.parse(key).format(pattern("d MMM")) }.getOrDefault(key)
    fun dayKey(iso: String? = null): String = (iso?.let { at(it)?.toLocalDate() } ?: LocalDate.now(zone)).toString()
}

val UNITS = listOf("kg", "gram", "litre", "ml", "packet", "piece", "dozen", "box", "bundle")
val CATEGORIES = listOf("Grains", "Pulses", "Essentials", "Vegetables", "Dairy", "Snacks", "Beverages", "Household", "Personal care", "Other")
val SHOP_TYPES = listOf("Kirana", "Vegetables and fruit", "Dairy", "Medical", "Stationery", "Clothing", "Hardware", "Other")
val EXPENSES = listOf("Rent", "Electricity", "Salary", "Transportation", "Maintenance", "Packaging", "Phone/internet", "Other")
val PAYMENTS = listOf("cash" to "Cash", "upi" to "UPI", "card" to "Card", "bank" to "Bank", "credit" to "On credit")
val CURRENCIES = listOf("INR", "AED", "NPR", "BDT", "LKR", "SGD", "GBP", "USD")
val ZONES = listOf("Asia/Kolkata", "Asia/Dubai", "Asia/Kathmandu", "Asia/Dhaka", "Asia/Colombo", "Asia/Singapore", "Europe/London", "America/New_York")
val SOURCES = mapOf("voice" to "By voice", "typed" to "Typed to the assistant", "scan" to "Scanned", "manual" to "Entered by hand", "demo" to "Sample data")
val TYPES = mapOf(
    "sale" to "Sale", "credit" to "Sale on credit", "purchase" to "Purchase", "expense" to "Expense", "payment_received" to "Payment received", "opening_stock" to "Opening stock",
    "adjustment" to "Stock adjustment", "damaged" to "Damaged", "expired" to "Expired", "correction" to "Correction", "reversal" to "Cancel entry",
)
private val FAMILIES = listOf(listOf("kg", "gram"), listOf("litre", "ml"), listOf("piece", "dozen"))
/** Units the server can convert for this product. */
fun unitsFor(p: Product?) = p?.let { (listOf(it.baseUnit) + (FAMILIES.find { f -> it.baseUnit in f } ?: emptyList()) + it.packaging.map { x -> x.unit }).distinct() } ?: UNITS
fun summary(e: Entry): String = when {
    e.items.isNotEmpty() -> e.items.take(2).joinToString(" + ") { "${it.label}, ${Fmt.qty(it.quantity, it.unit)}" } + if (e.items.size > 2) " +${e.items.size - 2}" else ""
    e.description.isNotBlank() -> e.description
    e.expenseCategory != null -> tr(e.expenseCategory)
    else -> tr(TYPES[e.type] ?: e.type)
}
