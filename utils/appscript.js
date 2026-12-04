// Google Apps Script: saves sign-ups into the "Waitlist" tab of the spreadsheet it belongs to.
// Columns: Date | Email | Source | Consent
const SHEET_NAME = "Waitlist";
const HEADER = ["Date", "Email", "Source", "Consent"];

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(10000);
    const p = (e && e.parameter) || {};

    // Ignore bots (hidden field), missing consent, and anything that is not a plain email.
    if (p.website || p.consent !== "yes") return reply({ ok: false });

    const email = String(p.email || "")
      .trim()
      .toLowerCase();
    const looksValid = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!looksValid || /^[=+\-@]/.test(email)) return reply({ ok: false }); // no formulas in the sheet

    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADER);

    // One row per address.
    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      const existing = sheet
        .getRange(2, 2, lastRow - 1, 1)
        .getValues()
        .flat();
      if (existing.some((value) => String(value).trim().toLowerCase() === email)) {
        return reply({ ok: true, duplicate: true });
      }
    }

    sheet.appendRow([new Date(), email, String(p.source || "").slice(0, 200), "yes"]);
    return reply({ ok: true });
  } catch (error) {
    console.error(error);
    return reply({ ok: false, error: "server_error" });
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
