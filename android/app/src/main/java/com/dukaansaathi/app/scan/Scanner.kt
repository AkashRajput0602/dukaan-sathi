package com.dukaansaathi.app.scan

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import android.util.Size
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.dukaansaathi.app.AppModel
import com.dukaansaathi.app.R
import com.dukaansaathi.app.data.*
import com.dukaansaathi.app.ui.*
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.Executors

fun allowed(c: Context, permission: String) = ContextCompat.checkSelfPermission(c, permission) == PackageManager.PERMISSION_GRANTED
fun openAppSettings(c: Context) = c.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", c.packageName, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
private fun formatName(f: Int) = when (f) { Barcode.FORMAT_EAN_13 -> "EAN_13"; Barcode.FORMAT_EAN_8 -> "EAN_8"; Barcode.FORMAT_UPC_A -> "UPC_A"; Barcode.FORMAT_UPC_E -> "UPC_E"; Barcode.FORMAT_CODE_128 -> "CODE_128"; Barcode.FORMAT_QR_CODE -> "QR_CODE"; else -> "" }

/** Scan, then act. A code is only ever looked up as text: links inside QR codes are never opened. */
@Composable fun ScanPage(app: AppModel, onNew: (BarcodeReply) -> Unit, go: (String) -> Unit, back: () -> Unit) {
    val context = LocalContext.current; val view = LocalView.current
    var granted by remember { mutableStateOf(allowed(context, Manifest.permission.CAMERA)) }; var refused by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it; refused = !it }
    val gate = remember { ScanGate() }; val job = remember { Job() }; val scope = rememberCoroutineScope()
    var found by remember { mutableStateOf<Product?>(null) }; var typed by remember { mutableStateOf("") }; var light by remember { mutableStateOf(false) }; var last by remember { mutableStateOf<Pair<String, String?>?>(null) }
    fun look(code: String, format: String?) { last = code to format; found = null
        job.run(scope) {
            val r = app.api.barcode(code, format)
            if (r.product != null) found = r.product else onNew(r)
        }
    }
    fun again() { found = null; job.error = null; typed = ""; gate.release() }
    Page("Scan a barcode", back, actions = { if (granted) IconToggleButton(light, { light = it }) { Glyph(R.drawable.ic_flash, "Light", tint = if (light) Ink.warn else Ink.soft) } }) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            if (granted) Box(Modifier.fillMaxWidth().height(if (found == null) 320.dp else 150.dp).background(Color.Black), Alignment.Center) {
                Camera(light) { code, format -> if (gate.offer(code)) { view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); look(code, format) } }
                Box(Modifier.fillMaxWidth(0.82f).height(if (found == null) 170.dp else 90.dp).border(3.dp, if (found != null) Color(0xFF4ADE9B) else Color.White, RoundedCornerShape(12.dp)))
                if (job.busy) CircularProgressIndicator(color = Color.White)
            }
            Column(Modifier.padding(16.dp), Arrangement.spacedBy(12.dp)) {
                if (granted && found == null && job.error == null) Text(tr(if (job.busy) "Looking…" else "Put the barcode inside the frame"), fontWeight = FontWeight.SemiBold)
                if (!granted) {
                    Text(tr("The camera is needed only to read barcodes. No picture is kept."))
                    if (refused) Big("Open phone settings", Modifier.fillMaxWidth()) { openAppSettings(context) } else Big("Allow camera", Modifier.fillMaxWidth()) { ask.launch(Manifest.permission.CAMERA) }
                }
                job.error?.let { Notice(it, action = "Try again") { val l = last; job.error = null; if (it == NO_CONNECTION && l != null) look(l.first, l.second) else again() } }
                found?.let { p ->
                    Panel {
                        Text(p.label, fontSize = 20.sp, fontWeight = FontWeight.Bold); if (p.brand.isNotBlank()) Text(p.brand, color = Ink.soft)
                        Pair2("In stock", Fmt.qty(p.stock.qty, p.baseUnit), strong = true); Pair2("Selling price", p.sellingPrice?.let { Fmt.money(it) })
                    }
                    Big("Speak about this product", Modifier.fillMaxWidth()) { app.assistant.aboutProduct(p.id, p.label); go("voice") }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Plain("Add stock", Modifier.weight(1f)) { go("new/purchase?product=${p.id}&source=scan") }; Plain("Record sale", Modifier.weight(1f)) { go("new/sale?product=${p.id}&source=scan") } }
                    Plain("Scan", Modifier.fillMaxWidth()) { again() }
                }
                if (found == null) {
                    Input("Type the number", typed, max = 48, keyboard = KeyboardType.Number) { typed = it }
                    Plain("Find", Modifier.fillMaxWidth(), typed.trim().length >= 3 && !job.busy) { look(typed.trim(), null) }
                }
            }
        }
    }
}

@OptIn(ExperimentalGetImage::class)
@Composable private fun Camera(light: Boolean, onCode: (String, String) -> Unit) {
    val context = LocalContext.current; val owner = LocalLifecycleOwner.current; val latest by rememberUpdatedState(onCode)
    val worker = remember { Executors.newSingleThreadExecutor() }
    val reader = remember { BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E, Barcode.FORMAT_CODE_128, Barcode.FORMAT_QR_CODE).build()) }
    val controller = remember { LifecycleCameraController(context).apply { setEnabledUseCases(CameraController.IMAGE_ANALYSIS); cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA; imageAnalysisBackpressureStrategy = ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST
        // The default is 640x480, too coarse for the thin bars of a product code at arm's length.
        imageAnalysisResolutionSelector = ResolutionSelector.Builder().setResolutionStrategy(ResolutionStrategy(Size(1920, 1080), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER)).build() } }
    LaunchedEffect(light) { runCatching { controller.enableTorch(light) } }
    DisposableEffect(owner) {
        controller.setImageAnalysisAnalyzer(worker) { frame ->
            val image = frame.image
            if (image == null) frame.close() else reader.process(InputImage.fromMediaImage(image, frame.imageInfo.rotationDegrees))
                .addOnSuccessListener { codes -> codes.firstOrNull { !it.rawValue.isNullOrBlank() }?.let { latest(it.rawValue!!, formatName(it.format)) } }.addOnCompleteListener { frame.close() }
        }
        controller.bindToLifecycle(owner)
        onDispose { controller.unbind(); controller.clearImageAnalysisAnalyzer(); reader.close(); worker.shutdown() }
    }
    AndroidView({ PreviewView(it).apply { this.controller = controller; scaleType = PreviewView.ScaleType.FILL_CENTER } }, Modifier.fillMaxSize())
}
