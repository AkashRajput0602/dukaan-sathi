package com.dukaansaathi.app

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import com.dukaansaathi.app.data.*
import java.io.File
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

class PlainVault : Vault { override fun lock(plain: String) = plain; override fun unlock(sealed: String) = sealed }

/**
 * Drives the real screens against a running server: set DUKAAN_TEST_API to its address. Skipped otherwise.
 * `web` is a second signed-in client for the same shop, standing in for the web dashboard.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w400dp-h860dp-xhdpi")
class AppTest {
    @get:Rule val ui = createAndroidComposeRule<ComponentActivity>()
    private val server = System.getenv("DUKAAN_TEST_API").orEmpty()
    private val login = "app${System.nanoTime()}@example.test"
    private lateinit var app: AppModel; private lateinit var web: Api; private val voice = FakeVoice()
    @Before fun start() { assumeTrue("DUKAAN_TEST_API not set", server.isNotBlank()) }

    private fun open(language: String = "en", seed: Boolean = false) {
        web = Api(parseServer(server, true))
        web.token = runBlocking { web.register(body("login" to login, "password" to "local-test-pass", "shopName" to "Sharma Kirana", "language" to language)) }.token
        runBlocking { web.updateBusiness(body("onboarded" to true, "externalLookup" to false)); if (seed) { web.importProducts(JsonArray(listOf(body("name" to "Rice", "unit" to "kg", "category" to "Grains", "quantity" to 30, "purchaseCost" to 50, "reorderThreshold" to 10)))) } }
        val c = ui.activity; val store = Store(c, PlainVault()); store.server = server; store.token = web.token
        app = AppModel(c, PlainVault(), voice); ui.setContent { com.dukaansaathi.app.ui.DukaanTheme { Root(app) } }; see(tr2("Today"))
    }
    private fun tr2(s: String) = Strings.get(s)
    private fun see(text: String, substring: Boolean = false) = ui.waitUntil("\"$text\" on screen", 15_000) { ui.onAllNodesWithText(text, substring).fetchSemanticsNodes().isNotEmpty() }
    private fun tap(text: String) { see(text); ui.onAllNodesWithText(text).onLast().let { n -> runCatching { n.performScrollTo() }; n.performClick() } }
    private fun type(label: String, text: String) { ui.onNode(hasSetTextAction() and hasText(label)).let { runCatching { it.performScrollTo() }; it.performTextReplacement(text) } }
    private fun shot(name: String) { ui.waitForIdle(); val f = File("build/screens/$name.png").apply { parentFile!!.mkdirs() }; f.outputStream().use { val v = ui.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); v.draw(android.graphics.Canvas(b)); b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
    /** Does something that should save through the assistant and waits for its "saved" reply. */
    private fun saving(act: () -> Unit) { val n = app.assistant.log.count { it.saved }; act(); try { ui.waitUntil("saved", 8_000) { ui.waitForIdle(); app.assistant.log.count { it.saved } == n + 1 } } catch (e: Throwable) { shot("99-not-saved"); throw AssertionError("${app.assistant.phase} ${app.assistant.error} ${app.assistant.log.toList()}", e) } }
    private fun say(text: String, expect: String) { ui.onNode(hasSetTextAction()).performTextReplacement(text); ui.onNodeWithContentDescription("Send").performClick(); see(expect, true) }

    @Test fun `sign in, set up and land on home`() {
        val c = ui.activity; Store(c, PlainVault()).server = server
        app = AppModel(c, PlainVault(), voice); ui.setContent { com.dukaansaathi.app.ui.DukaanTheme { Root(app) } }
        see("Sign in"); shot("01-sign-in"); tap("Open a new shop account")
        type("Shop name", "Test Kirana"); type("Phone number or email", login); type("Password", "local-test-pass"); tap("Create account")
        see("About your shop"); tap("Next"); see("What is in your shop now?"); tap("Rice"); ui.onNode(hasSetTextAction() and hasText("Quantity (kg)")).performTextReplacement("30"); type("Cost", "50"); shot("02-setup"); tap("Add to my shop")
        see("Today"); see("₹1,500"); shot("03-home-new")
        assertNotNull(app.store.token)
    }

    @Test fun `scan, speak, confirm, correct, and both clients show the same books`() {
        open(seed = true)
        // Unknown barcode -> new product -> talk about it without naming it.
        tap("Scan"); see("Allow camera"); shot("04-scan"); type("Type the number", "8901058000290"); tap("Find"); see("Add product"); type("Name", "Maggi 70g"); shot("05-scanned-product"); tap("Save")
        see("Voice assistant"); see("Maggi 70g", true)
        say("Add 20 packets at 12 rupees each", "₹240"); shot("06-confirm"); saving { tap("Save") }; see("20 packets", true)
        // The web side sees the purchase.
        runBlocking { val p = web.products().items.first { it.name == "Maggi 70g" }; assertEquals(20.0, p.stock.qty, 0.0); assertEquals(12.0, p.stock.avgCost!!, 0.0) }
        // From here the owner speaks Hindi in an English shop, so the replies turn to Hindi and keep to it.
        say("20 kilo chawal kharida, 1000 rupaye diye", "₹1,000"); saving { tap("Save") }; see("50 किलो", true)
        say("5 kilo chawal 350 rupaye mein becha", "₹350"); saving { say("haan likh do", "45 किलो") }
        say("Aaj electricity bill 500 rupaye diya", "₹500"); saving { say("yes", "लिख दिया") }; assertEquals("hi", app.assistant.language); assertTrue(voice.spoken.none { "₹" in it })
        say("Aaj kitna munafa hua?", "₹100"); shot("07-profit-answer")
        runBlocking { val r = web.period("today"); assertEquals(350.0, r.totals.revenue, 0.0); assertEquals(250.0, r.totals.cogs, 0.0); assertEquals(100.0, r.totals.grossProfit, 0.0); assertEquals(500.0, r.totals.expenses, 0.0); assertEquals(-400.0, r.totals.netProfit, 0.0) }
        say("Pichli purchase 20 nahi, 25 kilo thi", "25 किलो"); shot("08-correction"); saving { tap("Save") }; see("50 किलो", true)
        repeat(2) { ui.onNodeWithContentDescription("Back").performClick(); ui.waitForIdle() } // assistant, then the new product's page
        // A sale made on the web appears here by itself.
        val rice = runBlocking { web.products().items.first { it.name == "Rice" } }; assertEquals(50.0, rice.stock.qty, 0.0)
        tap("Home"); see("₹350")
        runBlocking { web.createEntry(body("type" to "sale", "items" to JsonArray(listOf(body("productId" to rice.id, "quantity" to 1, "unit" to "kg", "unitPrice" to 70))), "idempotencyKey" to "web-1")) }
        see("₹420"); shot("09-home-synced")
        tap("Reports"); see("Daily sales"); shot("10-reports"); tap("Inventory"); see("49 kg"); shot("11-inventory"); tap("Rice"); see("Stock history"); see("Average cost"); shot("12-product"); ui.onNodeWithContentDescription("Back").performClick(); tap("Activity"); see("Sale"); shot("13-activity")
        assertTrue(voice.spoken.isNotEmpty())
    }

    @Test fun `manual sale, shortage warning, correction and cancel`() {
        open(seed = true)
        tap("Record sale"); see("This price is for"); ui.onAllNodes(hasText("Product") and hasClickAction()).onFirst().performClick(); tap("Rice"); type("Quantity", "35"); type("Price", "70"); shot("14-sale-form"); tap("Save"); see("Adjust stock and sell"); shot("15-shortage")
        assertEquals(30.0, runBlocking { web.products().items.single().stock.qty }, 0.0)
        type("Quantity", "5"); tap("Save"); see("Today"); see("₹350")
        tap("Activity"); see("Rice, 5 kg"); tap("Rice, 5 kg"); see("Gross profit"); shot("16-entry"); tap("Correct"); see("Correct this entry"); type("Quantity", "6"); tap("Save"); see("Rice, 6 kg")
        assertEquals(24.0, runBlocking { web.products().items.single().stock.qty }, 0.0)
        tap("Rice, 6 kg"); see("Earlier versions"); tap("Cancel entry"); see("Cancel this entry?"); tap("Cancel entry"); ui.waitUntil(10_000) { runBlocking { web.products().items.single().stock.qty } == 30.0 }
    }

    @Test fun `without a connection the entry waits and is then sent once`() {
        open(seed = true); runBlocking { app.allProducts() }
        tap("Add expense"); type("Amount", "500"); ui.onAllNodes(hasText("Expense category") and hasClickAction()).onFirst().performClick(); tap("Electricity")
        val good = app.api.server; app.api.server = parseServer("http://127.0.0.1:9", true); tap("Save"); see("Waiting to send"); shot("17-offline"); assertEquals(1, app.waiting.size); see("Gross profit")
        app.api.server = good; ui.waitUntil(15_000) { ui.waitForIdle(); app.waiting.isEmpty() && app.online }; runBlocking { app.sendWaiting() }
        assertEquals(1, runBlocking { web.entries(group = "expenses").total }); see("₹500")
    }

    @Test fun `Hindi, Marathi and Kannada screens and replies`() {
        open("hi", seed = true); shot("20-home-hi"); tap("बोलें"); ui.onNode(hasSetTextAction()).performTextReplacement("5 किलो चावल 350 रुपये में बेचा"); ui.onNodeWithContentDescription("भेजें").performClick(); see("₹350", true); shot("21-voice-hi"); saving { tap("सेव करें") }; see("25 किलो", true)
        ui.onNodeWithContentDescription("वापस").performClick()
        runBlocking { web.updateBusiness(body("language" to "mr")) }; ui.waitUntil(15_000) { ui.mainClock.advanceTimeBy(250); ui.waitForIdle(); Strings.language == "mr" }; shot("22-home-mr"); see("माल")
        runBlocking { web.updateBusiness(body("language" to "kn")) }; see("ಇಂದು"); shot("23-home-kn"); tap("ವರದಿಗಳು"); see("ದಿನದ ಮಾರಾಟ"); shot("24-reports-kn")
    }
}
