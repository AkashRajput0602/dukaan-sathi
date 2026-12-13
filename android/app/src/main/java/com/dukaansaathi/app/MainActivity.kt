package com.dukaansaathi.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Home
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.dukaansaathi.app.data.BarcodeReply
import com.dukaansaathi.app.data.tr
import com.dukaansaathi.app.scan.ScanPage
import com.dukaansaathi.app.ui.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val app: AppModel by viewModels { object : ViewModelProvider.Factory { @Suppress("UNCHECKED_CAST") override fun <T : ViewModel> create(modelClass: Class<T>): T = AppModel(applicationContext) as T } }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { DukaanTheme { Root(app) } }
    }
}

@Composable fun Root(app: AppModel) {
    val owner = LocalLifecycleOwner.current
    // Only while the app is on screen: a sale made on the web shows here within about three seconds.
    LaunchedEffect(owner) { owner.repeatOnLifecycle(Lifecycle.State.RESUMED) { while (true) { app.sync(); delay(if (app.online) 2500 else 4000) } } }
    Surface(Modifier.fillMaxSize(), color = Ink.page) { Box(Modifier.windowInsetsPadding(WindowInsets.safeDrawing)) {
        when (app.stage) {
            Stage.Starting -> Column(Modifier.fillMaxSize().padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                val scope = rememberCoroutineScope()
                Logo(); if (app.online) CircularProgressIndicator() else { Notice("Can't reach the server"); Text(tr("Trying again every few seconds."), color = Ink.soft); Plain("Sign out") { scope.launch { app.signOut() } } }
            }
            Stage.SignedOut -> SignIn(app)
            Stage.Setup -> Setup(app)
            Stage.Ready -> Main(app)
        }
        app.toast?.let { Text(it, Modifier.align(Alignment.TopCenter).padding(top = 72.dp, start = 16.dp, end = 16.dp).background(Ink.text, RoundedCornerShape(12.dp)).padding(horizontal = 18.dp, vertical = 12.dp), color = Color.White, fontWeight = FontWeight.SemiBold) }
    } }
}

private val TABS = listOf(Triple("home", "Home", Icons.Filled.Home as Any), Triple("inventory", "Inventory", R.drawable.ic_box), Triple("activity", "Activity", Icons.AutoMirrored.Filled.List), Triple("reports", "Reports", R.drawable.ic_chart))

@Composable fun Main(app: AppModel, nav: NavHostController = rememberNavController()) {
    val route = nav.currentBackStackEntryAsState().value?.destination?.route ?: "home"
    val tab = TABS.find { route.substringBefore('/') == it.first }?.first
    var scan by remember { mutableStateOf<BarcodeReply?>(null) }
    val top = { r: String -> nav.navigate(r) { popUpTo(nav.graph.findStartDestination().id); launchSingleTop = true } }
    val go = { r: String -> if (TABS.any { it.first == r.substringBefore('/') }) top(r) else nav.navigate(r) { launchSingleTop = true } }
    val back = { nav.popBackStack(); Unit }
    Scaffold(containerColor = Ink.page, contentWindowInsets = WindowInsets(0),
        bottomBar = { if (tab != null) NavigationBar(containerColor = Color.White, windowInsets = WindowInsets(0)) { TABS.forEach { (r, label, icon) ->
            NavigationBarItem(tab == r, { top(if (r == "activity") "activity/all" else r) }, { if (icon is Int) Glyph(icon) else Icon(icon as ImageVector, null) }, label = { Text(tr(label), fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }, colors = NavigationBarItemDefaults.colors(selectedIconColor = Ink.brand, selectedTextColor = Ink.brand, indicatorColor = Ink.brandSoft))
        } } },
        floatingActionButton = { if (tab != null) ExtendedFloatingActionButton({ go("voice") }, containerColor = Ink.brand, contentColor = Color.White) { Glyph(R.drawable.ic_mic); Spacer(Modifier.width(10.dp)); Text(tr("Speak"), fontSize = 17.sp, fontWeight = FontWeight.Bold) } },
    ) { pad ->
        Column(Modifier.padding(pad)) {
            if (!app.online) Box(Modifier.padding(8.dp)) { Notice("Showing the last loaded figures. Trying again every few seconds.", Tone.Warn) }
            NavHost(nav, "home", Modifier.weight(1f)) {
                composable("home") { Home(app, go) }
                composable("inventory") { Inventory(app, go) }
                composable("activity/{group}") { Activity(app, it.arguments?.getString("group") ?: "all", go) }
                composable("reports") { Reports(app, go) }
                composable("insights") { Insights(app, back) }
                composable("settings") { SettingsPage(app, back) }
                composable("voice") { VoicePage(app, back) }
                composable("scan") { ScanPage(app, { r -> scan = r; nav.navigate("productScanned") { popUpTo("scan") { inclusive = true } } }, go, back) }
                composable("product/{id}") { ProductPage(app, it.arguments!!.getString("id")!!, go, back) }
                composable("productNew") { ProductForm(app, null, null, { p -> back(); go("product/${p.id}") }, back) }
                // After saving a scanned product, go straight to talking about it: "add 20 packets at 12 rupees each".
                composable("productScanned") { ProductForm(app, null, scan, { p -> back(); go("product/${p.id}"); app.assistant.aboutProduct(p.id, p.label); go("voice") }, back) }
                composable("productEdit/{id}") { e ->
                    val id = e.arguments!!.getString("id")!!; val r = load(app, id, fresh = true) { app.api.product(id).product }; val first = remember(r.data != null) { r.data }
                    if (first != null) ProductForm(app, first, null, { back() }, back) else r.Show { }
                }
                composable("entry/{id}") { EntryPage(app, it.arguments!!.getString("id")!!, go, back) }
                composable("correct/{id}") { e ->
                    val id = e.arguments!!.getString("id")!!; val r = load(app, id, fresh = true) { app.api.entry(id).transaction }; val first = remember(r.data != null) { r.data }
                    if (first != null) EntryForm(app, first.type, first, null, "manual", { nav.popBackStack("entry/{id}", true) }, back) else r.Show { }
                }
                composable("new/{type}?product={product}&source={source}", listOf(navArgument("product") { type = NavType.StringType; nullable = true; defaultValue = null }, navArgument("source") { type = NavType.StringType; defaultValue = "manual" })) {
                    val a = it.arguments!!; EntryForm(app, a.getString("type")!!, null, a.getString("product"), a.getString("source")!!, back, back)
                }
            }
        }
    }
}
