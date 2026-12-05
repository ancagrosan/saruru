const SHEET_NAME = "Waitlist";

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(10000);

    const p = (e && e.parameter) || {};

    // Anti-spam check
    if (p.website) return reply({ ok: false });

    const email = String(p.email || "")
      .trim()
      .toLowerCase();

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /^[=+\-@]/.test(email)) {
      return reply({ ok: false });
    }

    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);

    // Heading
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Data", "Email", "Source"]);
    }

    // Check duplicates
    const lastRow = sheet.getLastRow();

    if (lastRow >= 2) {
      const existing = sheet
        .getRange(2, 2, lastRow - 1, 1)
        .getValues()
        .flat()
        .map((value) => String(value).trim().toLowerCase());

      if (existing.includes(email)) {
        return reply({ ok: true, duplicate: true });
      }
    }

    // Save row
    sheet.appendRow([new Date(), email, String(p.source || "").slice(0, 200)]);

    try {
      MailApp.sendEmail({
        to: "saruru.hello@gmail.com",
        subject: "New website signup - Sarūrū",
        body:
          "Ai o înscriere nouă pe lista de lansare Sarūrū.\n\n" +
          "Email: " +
          email +
          "\n" +
          "Data: " +
          new Date().toLocaleString("ro-RO") +
          "\n" +
          "Sursa: " +
          String(p.source || ""),
      });
    } catch (mailError) {
      console.error("Email notification failed:", mailError);
    }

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
