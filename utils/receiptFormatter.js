// utils/receiptFormatter.js
// Pure JavaScript – no browser APIs, no React Native dependencies

// Measured via ruler test print: switched from Font B (condensed, 40 chars)
// to Font A (larger, clearer) for readability. Font A's real usable width
// on this printer is 32 characters.
const DEFAULT_LINE_WIDTH = 32;
const QTY_COL_WIDTH = 4;

// Column widths for the sale/summary item table (Item | Qty | Rate | Total)
// Fills the 32-char measured width:
// 14 (item) + 1 (space) + 4 (qty) + 1 (space) + 5 (rate) + 1 (space) + 6 (total) = 32
const SALE_ITEM_COL_WIDTH = 14;    // Item/Barcode column
const SALE_QTY_COL_WIDTH = 4;      // Qty column
const SALE_RATE_COL_WIDTH = 5;     // Rate column
const SALE_TOTAL_COL_WIDTH = 6;    // Total column

// Shared "label ... value" layout for every totals line (Items, Subtotal,
// CGST, SGST, Total Payable) so the value's right edge always lands on the
// same character column regardless of label length. Sized for 32-char width.
// "CGST (18.00%):" and "Total Payable:" are both 14 chars, so this fits exactly.
const TOTAL_LABEL_WIDTH = 14;

// Helper functions (copied from your receiptPrinter.js, but cleaned)
const padRight = (text, length) =>
    (text + ' '.repeat(Math.max(length - text.length, 0))).slice(0, length);

const padLeft = (text, length) =>
    (' '.repeat(Math.max(length - text.length, 0)) + text).slice(-length);

const center = (text, lineWidth) => {
    const space = Math.floor((lineWidth - text.length) / 2);
    return ' '.repeat(Math.max(space, 0)) + text;
};

const safeText = (text, lineWidth) =>
    (text || '').toString().slice(0, lineWidth);

const getItemQty = (item) => item?.quantity ?? item?.qty ?? 0;

// Main export: builds receipt text from a JSON payload
export const buildReceiptText = (params) => {
    // Destructure with defaults
    const {
        type,           // 'sale', 'kot', 'summary'
        storeInfo = {},
        items = [],
        tableNo,
        kotNo,
        sale,
        lineWidth = DEFAULT_LINE_WIDTH,
    } = params;

    const nameColWidth = lineWidth - QTY_COL_WIDTH - 1;
    const lines = [];

    // Value column width is derived from lineWidth so the totals block
    // always fills exactly to the right margin, on any paper width.
    const totalValueWidth = lineWidth - TOTAL_LABEL_WIDTH;
    const totalLine = (label, value) =>
        padRight(label, TOTAL_LABEL_WIDTH) + padLeft(value, totalValueWidth);

    const storeName = storeInfo?.storeName || 'Store Name';
    const address = storeInfo?.address || 'Store Address';
    const gst = storeInfo?.gstin || '-';

    // ---------- Header ----------
    lines.push(center(safeText(storeName, lineWidth), lineWidth));
    lines.push(center(safeText(address, lineWidth), lineWidth));
    lines.push(center(`GST: ${safeText(gst, lineWidth)}`, lineWidth));
    lines.push('-'.repeat(lineWidth));

    // ---------- Type-specific header ----------
    if (type === 'summary') {
        lines.push(center('ORDER SUMMARY', lineWidth));
        lines.push('-'.repeat(lineWidth));
        lines.push(safeText(`Date: ${new Date().toLocaleString()}`, lineWidth));
        lines.push(safeText(`Table: ${tableNo || '--'}`, lineWidth));
        lines.push('-'.repeat(lineWidth));
    } else if (type === 'kot') {
        lines.push(center('*** KITCHEN ORDER ***', lineWidth));
        lines.push('-'.repeat(lineWidth));
        lines.push(safeText(`KOT#: ${kotNo || 'N/A'}`, lineWidth));
        lines.push(safeText(`Date: ${new Date().toLocaleString()}`, lineWidth));
        lines.push(safeText(`Table: ${tableNo || '--'}`, lineWidth));
        lines.push('-'.repeat(lineWidth));
    } else if (type === 'sale') {
        if (!sale) throw new Error('Sale object is required for type "sale"');
        lines.push(safeText(`Bill#: ${sale.billNo || ''}`, lineWidth));
        lines.push(safeText(`Date: ${sale.saleTime || new Date().toLocaleString()}`, lineWidth));
        lines.push(safeText(`Cashier: ${sale.userName || ''}`, lineWidth));
        if (sale.customerName) lines.push(safeText(`Name: ${sale.customerName}`, lineWidth));
        if (sale.mobileNumber) lines.push(safeText(`Mobile: ${sale.mobileNumber}`, lineWidth));
        lines.push('-'.repeat(lineWidth));
    }

    // ---------- Items ----------
    if (type === 'kot') {
        lines.push(padRight('Item', nameColWidth) + ' ' + padLeft('Qty', QTY_COL_WIDTH));
        items.forEach(item => {
            const qty = padLeft(String(getItemQty(item)), QTY_COL_WIDTH);
            const name = padRight(safeText(item.name, nameColWidth), nameColWidth);
            lines.push(`${name} ${qty}`);
        });
    } else {
        // Header row is built from the SAME column widths used for data rows below,
        // so labels always line up with their columns regardless of lineWidth changes.
        // Uses Font A measured width: 14 + 1 + 4 + 1 + 5 + 1 + 6 = 32 chars
        lines.push(
            padRight('Item', SALE_ITEM_COL_WIDTH) + ' ' +
            padLeft('Qty', SALE_QTY_COL_WIDTH) + ' ' +
            padLeft('Rate', SALE_RATE_COL_WIDTH) + ' ' +
            padLeft('Total', SALE_TOTAL_COL_WIDTH)
        );
        items.forEach(item => {
            const qty = padLeft(String(getItemQty(item)), SALE_QTY_COL_WIDTH);
            const rate = padLeft((item.price || 0).toFixed(2), SALE_RATE_COL_WIDTH);
            const total = padLeft((getItemQty(item) * (item.price || 0)).toFixed(2), SALE_TOTAL_COL_WIDTH);
            const itemDisplay = padRight(safeText(item.name, SALE_ITEM_COL_WIDTH), SALE_ITEM_COL_WIDTH);
            lines.push(`${itemDisplay} ${qty} ${rate} ${total}`);
        });
    }

    lines.push('-'.repeat(lineWidth));

    // ---------- Totals ----------
    // All lines below go through totalLine() so "Items:", "Subtotal:",
    // "CGST (..)：", "SGST (..):" and "Total Payable:" share one fixed
    // label column, and their values share one fixed, right-aligned
    // value column. That's what keeps them stacked vertically.
    let subtotal = 0, cgst = 0, sgst = 0, halfGstRate = 0, netAmount = 0;
    const itemCount = items.length;

    if (type === 'summary') {
        subtotal = params.subtotal || items.reduce((sum, item) => sum + (item.price * getItemQty(item)), 0);
        netAmount = subtotal;
        lines.push(totalLine('Items:', itemCount.toString()));
    } else if (type === 'kot') {
        lines.push(totalLine('Items:', itemCount.toString()));
    } else if (type === 'sale') {
        subtotal = parseFloat(sale?.totalAmount) || items.reduce((sum, item) => sum + (item.price * getItemQty(item)), 0);
        cgst = parseFloat(sale?.cgst) || 0;
        sgst = parseFloat(sale?.sgst) || 0;
        halfGstRate = parseFloat(sale?.halfGstRate) || 0;
        netAmount = parseFloat(sale?.netAmount) || subtotal;
        const totalAmount = parseFloat(sale?.totalAmount) || subtotal;

        lines.push(totalLine('Items:', itemCount.toString()));
        lines.push(totalLine('Subtotal:', totalAmount.toFixed(2)));
        lines.push(totalLine(`CGST (${halfGstRate.toFixed(2)}%):`, cgst.toFixed(2)));
        lines.push(totalLine(`SGST (${halfGstRate.toFixed(2)}%):`, sgst.toFixed(2)));
    }

    lines.push('-'.repeat(lineWidth));

    // ---------- Footer ----------
    if (type === 'kot') {
        lines.push(center('=== FOR KITCHEN ===', lineWidth));
        lines.push(center('Please prepare', lineWidth));
    } else {
        if (type === 'summary') {
            lines.push(totalLine('Subtotal:', subtotal.toFixed(2)));
            lines.push('-'.repeat(lineWidth));
            netAmount = subtotal;
        }
        lines.push(totalLine('Total Payable:', `Rs.${netAmount.toFixed(2)}`));
        lines.push('-'.repeat(lineWidth));
        lines.push(center('Thank you!', lineWidth));
        lines.push(center('Visit again!', lineWidth));
    }

    return lines.join('\n');
};

export default { buildReceiptText };