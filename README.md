# Stock Count

A phone-friendly stock count app. Scan a barcode with the live camera, type the count, and see straight away whether the item needs ordering.

**Open the app:** https://brd-xcvii.github.io/Stock-Count/

## First time on a phone

1. Open the link in Safari (iPhone) or Chrome (Android).
2. Add it to the Home Screen from the share or browser menu, then open it from the new icon.
3. Enter the access code once.
4. Allow the camera when asked.

## What it does

- **Live scanning.** All part numbers are built in, so a barcode containing the part number opens that item. Any other barcode can be linked to an item once.
- **Part barcodes.** Every part number has a ready-made barcode to scan from the screen or print.
- **Counts.** Dates are saved automatically. From an item's second count, weekly demand and the reorder point are recalculated.
- **Export.** One Excel file for any day, or the last 7 days: previous count, this count, change, stock used, reorder point and status.
- **Back up and combine.** Counts are stored on the phone that made them. A backup file moves them to another phone, or combines two phones.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The screens |
| `scanner.js` | Live camera scanning |
| `engine.js` | Weekly demand and reorder point rules |
| `files.js` | Barcode pictures and the Excel file |
| `items.json` | Part numbers and descriptions |
| `history.json` | Stock and sales history, encrypted. The access code is not in this repository |
| `sw.js`, `manifest.webmanifest` | Home Screen install and offline use |

No build step: the files are served as they are by GitHub Pages. Item `id` values must never change, or saved counts lose their item.

Barcode reading uses [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT).
