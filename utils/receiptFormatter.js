// utils/receiptFormatter.js
// Pure JavaScript – no browser APIs, no React Native dependencies

// Your printer is 58mm paper at normal font = 32 characters per line.
// (58 was left over from an 80mm-style assumption and caused wraps mid-line.)
const DEFAULT_LINE_WIDTH = 32;
const QTY_COL_WIDTH = 3;

// Column widths for the sale/summary item table (Barcode | Qty | Rate | Total)
// 10 + 1 + 2 + 1 + 4 + 1 + 7 = 26 chars, fits inside the 32-char line.
const SALE_BARCODE_COL_WIDTH = 10;
const SALE_QTY_COL_WIDTH = 3;
const SALE_RATE_COL_WIDTH = 4;
const SALE_TOTAL_COL_WIDTH = 7;

// Shared "label ... value" layout for every totals line (Items, Subtotal,
// CGST, SGST, Total Payable) so the value's right edge always lands on the
// same character column regardless of label length.
const TOTAL_LABEL_WIDTH = 18;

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
        lines.push(
            padRight('Item', SALE_BARCODE_COL_WIDTH) + ' ' +
            padLeft('Qty', SALE_QTY_COL_WIDTH) + ' ' +
            padLeft('Rt', SALE_RATE_COL_WIDTH) + ' ' +
            padLeft('Total', SALE_TOTAL_COL_WIDTH)
        );
        items.forEach(item => {
            lines.push(safeText(item.name, lineWidth));
            const qty = padLeft(String(getItemQty(item)), SALE_QTY_COL_WIDTH);
            const rate = padLeft((item.price || 0).toFixed(0), SALE_RATE_COL_WIDTH);
            const total = padLeft((getItemQty(item) * (item.price || 0)).toFixed(0), SALE_TOTAL_COL_WIDTH);
            const barcode = padRight(item.barcode || '-', SALE_BARCODE_COL_WIDTH);
            lines.push(`${barcode} ${qty} ${rate} ${total}`);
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