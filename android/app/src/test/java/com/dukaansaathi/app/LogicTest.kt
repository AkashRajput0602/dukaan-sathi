package com.dukaansaathi.app

import com.dukaansaathi.app.data.*
import com.dukaansaathi.app.scan.ScanGate
import java.io.File
import kotlinx.coroutines.test.runTest
import org.junit.Assert.*
import org.junit.Test

class LogicTest {
    private val table = File("../../frontend/src/i18n/strings.txt").readText()

    @Test fun `a packet held in view is handled once, and a single misread never counts`() {
        var clock = 0L; val g = ScanGate(now = { clock })
        assertFalse(g.offer("111")); assertFalse("a different reading resets the count", g.offer("222")); assertTrue(g.offer("222"))
        repeat(5) { assertFalse("locked while the owner decides", g.offer("222")) }
        g.release(); clock += 500
        assertFalse(g.offer("222")); assertFalse("still inside the pause", g.offer("222"))
        assertFalse(g.offer("333")); assertTrue("another product is accepted at once", g.offer("333"))
        g.release(); clock += 3000; assertFalse(g.offer("333")); assertTrue(g.offer("333"))
    }

    private fun waiting(id: String, shop: String = "a") = Waiting(id, shop, "create", body("idempotencyKey" to id), id, 0)
    @Test fun `offline entries are sent in order, kept on failure, and never sent to another shop`() = runTest {
        var saved = listOf<Waiting>(); val box = Outbox({ saved }, { saved = it })
        listOf(waiting("1"), waiting("2"), waiting("3"), waiting("x", "b")).forEach(box::add)
        val sent = mutableListOf<String>()
        assertEquals(1, box.flush("a") { if (it.id == "2") throw ApiError(NO_CONNECTION, "NETWORK"); sent += it.id })
        assertEquals(listOf("1"), sent); assertEquals("order is kept: 3 waits behind 2", listOf("2", "3"), box.all("a").map { it.id })
        box.flush("a") { if (it.id == "2") throw ApiError("Only 3 kg of Rice in stock.", "INSUFFICIENT_STOCK", 409); sent += it.id }
        assertEquals(listOf("1", "3"), sent); assertEquals("Only 3 kg of Rice in stock.", box.all("a").single().problem)
        box.flush("a") { fail("a refused entry is not resent by itself") }
        assertEquals(1, box.all("b").size)
    }

    @Test fun `server address accepts what people type and release builds need https`() {
        assertEquals("http://192.168.1.5:5000/", parseServer(" 192.168.1.5:5000/ ", true).toString())
        assertEquals("https://shop.example.com/", parseServer("shop.example.com", false).toString())
        assertNull(parseServer("http://192.168.1.5:5000", false)); assertNull(parseServer("not a server", true)); assertNull(parseServer("", true)); assertNull(parseServer("ftp://x", true))
    }

    @Test fun `money and quantities read the Indian way`() {
        Fmt.configure(Business()); Strings.load(table); Strings.language = "en"
        assertEquals("₹1,00,000", Fmt.money(100000.0)); assertEquals("₹1,23,45,678.50", Fmt.money(12345678.5)); assertEquals("₹999", Fmt.money(999.0)); assertEquals("₹45.50", Fmt.money(45.5)); assertEquals("-₹239.80", Fmt.money(-239.8)); assertEquals("—", Fmt.money(null)); assertEquals("₹0", Fmt.money(0.0))
        assertEquals("1.5 kg", Fmt.qty(1.5, "kg")); assertEquals("1200.5", Fmt.plain(1200.5)); assertEquals("20", Fmt.plain(20.0))
        Strings.language = "hi"; assertEquals("5 किलो", Fmt.qty(5.0, "kg")); Strings.language = "kn"; assertEquals("5 ಕೆಜಿ", Fmt.qty(5.0, "kg")); Strings.language = "en"
    }
    @Test fun `the shop's day follows its timezone`() { Fmt.configure(Business()); assertEquals("2026-12-13", Fmt.dayKey("2026-12-12T20:59:46.631Z")); Fmt.configure(Business(timezone = "Europe/London")); assertEquals("2026-12-12", Fmt.dayKey("2026-12-12T20:59:46.631Z")); Fmt.configure(Business()) }
    @Test fun `a value containing braces is not substituted again`() { Strings.load(table); Strings.language = "en"; assertEquals("{left} is low: 2 left, your level is 5.", tr("{name} is low: {left} left, your level is {level}.", "name" to "{left}", "left" to "2", "level" to "5")) }

    /** Reads the source: any English sentence shown through tr(), or passed to a component that translates, must have Hindi, Marathi and Kannada. */
    @Test fun `every sentence on screen is translated`() {
        val keys = table.lineSequence().filter { " | " in it }.map { it.split(" | ") }.onEach { assertEquals(it[0], 4, it.size) }.map { it[0] }.toSet()
        val call = Regex("""(?:\btr|Big|Plain|Notice|Empty|Page|Pill|Pair2|Input|Choice|Panel\(title =|Figure|Toggle|Say|Glyph|IconText)\((?:if \([^"]*\) )?"((?:[^"\\$]|\\.)+)"""")
        val extra = Regex("""(?:to|else|->) "([A-Z][^"$]{2,})"""")
        val missing = File("src/main/java").walk().filter { it.extension == "kt" && it.name !in setOf("Api.kt", "Models.kt", "Store.kt") }.flatMap { f -> val s = f.readText(); (call.findAll(s) + extra.findAll(s)).map { it.groupValues[1] } }
            .filter { k -> k !in keys && k.any { it.isLowerCase() } && !Regex("[a-z0-9_/]+|[A-Z][a-z]+/[A-Z].*|.*(SAMPLES|rupees|rice|profit today).*").matches(k) && k !in LANGUAGES.map { it.name } }.toSet()
        assertEquals("missing translations", emptySet<String>(), missing)
    }
}
