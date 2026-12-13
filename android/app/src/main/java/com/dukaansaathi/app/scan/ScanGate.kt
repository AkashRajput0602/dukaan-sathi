package com.dukaansaathi.app.scan

/**
 * Decides which camera reading counts. A code must be seen twice in a row, which removes most misreads, and the same
 * code is then ignored until the owner has dealt with it, so one packet held in view is never handled twice.
 */
class ScanGate(private val needed: Int = 2, private val cooldownMs: Long = 2500, private val now: () -> Long = System::currentTimeMillis) {
    private var last = ""; private var count = 0; private var accepted = ""; private var acceptedAt = 0L
    var locked = false; private set
    fun offer(code: String): Boolean {
        if (locked || code.isBlank()) return false
        if (code == accepted && now() - acceptedAt < cooldownMs) return false
        if (code == last) count++ else { last = code; count = 1 }
        if (count < needed) return false
        accepted = code; acceptedAt = now(); count = 0; last = ""; locked = true
        return true
    }
    /** Ready for the next product. */
    fun release() { locked = false; acceptedAt = now(); count = 0; last = "" }
}
