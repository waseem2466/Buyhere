export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * WR Smile & Supplies — Google Workspace Live Sync (Inventory, Categories & Orders)
 * Paste into Extensions -> Apps Script inside your Google Sheet, then Deploy -> Web app (Anyone).
 */
function doPost(e) {
  var payload = JSON.parse(e.postData.contents || '{}');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var inv = getOrCreateSheet_(ss, 'Inventory', ['ID','Product Title','Category','Retail Price (LKR)','Discount (%)','Final Price (LKR)','Stock Qty','Stock Value (LKR)','Status','Featured','Store Link']);
  var ord = getOrCreateSheet_(ss, 'Orders', ['Order ID','Date','Customer Name','Phone','City','Items Summary','Payment Method','Payment Status','Order Status','Coupon Code','Total (LKR)']);
  var cat = getOrCreateSheet_(ss, 'Categories', ['Category ID','Department Name','Icon Key','Description','Product Count']);

  if (payload.event === 'full.sync') {
    if (Array.isArray(payload.products)) syncAllRows_(inv, payload.products.map(toInventoryRow_));
    if (Array.isArray(payload.orders)) syncAllRows_(ord, payload.orders.map(toOrderRow_));
    if (Array.isArray(payload.categories)) syncAllRows_(cat, payload.categories.map(toCategoryRow_));
  } else if (payload.event === 'product.upsert' && payload.product) {
    upsertRowById_(inv, toInventoryRow_(payload.product));
  } else if (payload.event === 'product.delete' && payload.productId) {
    deleteRowById_(inv, String(payload.productId));
  } else if (payload.event === 'order.upsert' && payload.order) {
    upsertRowById_(ord, toOrderRow_(payload.order));
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

function toInventoryRow_(p) {
  var retail = Math.round(Number(p.price_retail || 0));
  var disc = Math.round(Number(p.discount || 0));
  var finalPrice = Math.round(retail * (1 - disc / 100));
  var stock = Math.max(0, Math.round(Number(p.stock || 0)));
  var status = stock <= 0 ? 'Out of Stock' : (stock <= 15 ? 'Low Stock' : 'In Stock');
  return [p.id, p.title || '', p.category || '', retail, disc, finalPrice, stock, finalPrice * stock, status, p.featured ? 'Yes' : 'No', 'https://smileandsupplies.vercel.app/product/' + (p.slug || '')];
}

function toOrderRow_(o) {
  var items = (o.items || []).map(function(i) { return i.title + ' (x' + i.qty + ')'; }).join('; ');
  var addrParts = String(o.shippingAddress || '').split(',');
  var city = addrParts.length > 1 ? addrParts[addrParts.length - 1].trim() : addrParts[0].trim();
  return [o.id, String(o.createdAt || '').slice(0, 10), o.customerName || '', o.customerPhone || '', city, items, String(o.paymentMethod || 'cod').toUpperCase(), o.paymentStatus || 'unpaid', o.status || 'pending', o.couponCode || '', Math.round(Number(o.total || 0))];
}

function toCategoryRow_(c) {
  return [c.id || '', c.name || '', c.icon || '', c.description || '', Number(c.productCount || 0)];
}

function getOrCreateSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  return sh;
}

function syncAllRows_(sh, rows) {
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  if (rows.length > 0) sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}

function upsertRowById_(sh, row) {
  var id = String(row[0] || '');
  var vals = sh.getDataRange().getValues();
  for (var r = 1; r < vals.length; r++) {
    if (String(vals[r][0]) === id) { sh.getRange(r + 1, 1, 1, row.length).setValues([row]); return; }
  }
  sh.appendRow(row);
}

function deleteRowById_(sh, id) {
  var vals = sh.getDataRange().getValues();
  for (var r = vals.length - 1; r >= 1; r--) {
    if (String(vals[r][0]) === id) sh.deleteRow(r + 1);
  }
}`;
