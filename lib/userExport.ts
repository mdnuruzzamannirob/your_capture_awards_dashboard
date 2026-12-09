// Builds the registered-users export (CSV, Excel or PDF) in the browser.
// The rows come from GET /users/export; the backend sends only the fields the
// admin picked, keyed by the field keys below (keep them in step with
// USER_EXPORT_FIELDS in the backend's userExport.service.ts).
//
// Excel files are written directly (an .xlsx is a zip of a few XML files), so
// no spreadsheet library is needed. jsPDF and fflate are loaded only when an
// export runs, so they never weigh on normal page loads.

import {
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from 'date-fns';

// ── Fields ──────────────────────────────────────────────────────────────────

export type UserExportFieldType = 'text' | 'number' | 'date' | 'datetime';

export const USER_EXPORT_FIELD_GROUPS = ['Profile', 'Contact', 'Account', 'Activity'] as const;

export const USER_EXPORT_FIELDS = [
  { key: 'name', label: 'Name', group: 'Profile', type: 'text', defaultOn: true },
  { key: 'firstName', label: 'First name', group: 'Profile', type: 'text' },
  { key: 'lastName', label: 'Last name', group: 'Profile', type: 'text' },
  { key: 'username', label: 'Username', group: 'Profile', type: 'text', defaultOn: true },
  { key: 'dateOfBirth', label: 'Date of birth', group: 'Profile', type: 'date' },
  { key: 'email', label: 'Email', group: 'Contact', type: 'text', defaultOn: true },
  { key: 'phone', label: 'Phone', group: 'Contact', type: 'text' },
  { key: 'country', label: 'Country', group: 'Contact', type: 'text', defaultOn: true },
  { key: 'location', label: 'Location', group: 'Contact', type: 'text' },
  { key: 'role', label: 'Role', group: 'Account', type: 'text' },
  { key: 'status', label: 'Status', group: 'Account', type: 'text', defaultOn: true },
  { key: 'plan', label: 'Plan', group: 'Account', type: 'text' },
  { key: 'signUpMethod', label: 'Sign-up method', group: 'Account', type: 'text' },
  {
    key: 'registeredAt',
    label: 'Registered on',
    group: 'Account',
    type: 'datetime',
    defaultOn: true,
  },
  { key: 'level', label: 'Level', group: 'Activity', type: 'text' },
  { key: 'votingPower', label: 'Voting power', group: 'Activity', type: 'number' },
  { key: 'totalVotes', label: 'Total votes', group: 'Activity', type: 'number' },
  { key: 'photosUploaded', label: 'Photos uploaded', group: 'Activity', type: 'number' },
  { key: 'contestsJoined', label: 'Contests joined', group: 'Activity', type: 'number' },
  { key: 'followers', label: 'Followers', group: 'Activity', type: 'number' },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  group: (typeof USER_EXPORT_FIELD_GROUPS)[number];
  type: UserExportFieldType;
  defaultOn?: boolean;
}>;

export type UserExportFieldKey = (typeof USER_EXPORT_FIELDS)[number]['key'];
type UserExportField = (typeof USER_EXPORT_FIELDS)[number];

export const DEFAULT_USER_EXPORT_FIELDS: UserExportFieldKey[] = USER_EXPORT_FIELDS.filter(
  (field) => 'defaultOn' in field && field.defaultOn,
).map((field) => field.key);

export type UserExportRow = Partial<Record<UserExportFieldKey, string | number | null>>;

// ── Date range ──────────────────────────────────────────────────────────────

export const DATE_RANGE_PRESETS = [
  { key: 'last7', label: 'Last 7 days' },
  { key: 'last30', label: 'Last 30 days' },
  { key: 'last90', label: 'Last 90 days' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'thisYear', label: 'This year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom range' },
] as const;

export type DateRangePreset = (typeof DATE_RANGE_PRESETS)[number]['key'];

export interface ResolvedDateRange {
  from?: Date;
  to?: Date;
}

/** Turns a preset (or the custom yyyy-MM-dd inputs) into whole local days. */
export function resolveDateRange(
  preset: DateRangePreset,
  custom: { from: string; to: string },
  now = new Date(),
): ResolvedDateRange {
  const today = endOfDay(now);
  switch (preset) {
    case 'last7':
      return { from: startOfDay(subDays(now, 6)), to: today };
    case 'last30':
      return { from: startOfDay(subDays(now, 29)), to: today };
    case 'last90':
      return { from: startOfDay(subDays(now, 89)), to: today };
    case 'thisMonth':
      return { from: startOfMonth(now), to: today };
    case 'lastMonth': {
      const lastMonth = subMonths(now, 1);
      return { from: startOfMonth(lastMonth), to: endOfMonth(lastMonth) };
    }
    case 'thisYear':
      return { from: startOfYear(now), to: today };
    case 'all':
      return {};
    case 'custom':
      return {
        // "yyyy-MM-dd" parses as UTC on its own; adding a time makes it local.
        from: custom.from ? startOfDay(new Date(`${custom.from}T00:00:00`)) : undefined,
        to: custom.to ? endOfDay(new Date(`${custom.to}T00:00:00`)) : undefined,
      };
  }
}

export const describeDateRange = ({ from, to }: ResolvedDateRange) => {
  if (!from && !to) return 'All time';
  if (from && to) return `${format(from, 'd MMM yyyy')} – ${format(to, 'd MMM yyyy')}`;
  if (from) return `From ${format(from, 'd MMM yyyy')}`;
  return `Up to ${format(to!, 'd MMM yyyy')}`;
};

export const buildExportFileName = (range: ResolvedDateRange, extension: string) => {
  const day = (date: Date) => format(date, 'yyyy-MM-dd');
  const span =
    range.from || range.to
      ? `${range.from ? day(range.from) : 'start'}_to_${range.to ? day(range.to) : day(new Date())}`
      : `all-time_${day(new Date())}`;
  return `registered-users_${span}.${extension}`;
};

// ── Value formatting ────────────────────────────────────────────────────────

const parseDate = (value: unknown) => {
  if (typeof value !== 'string' && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// A birth date is a calendar date stored at midnight UTC; reading it in local
// time could move it a day, so take the date part as stored.
const toCalendarDate = (value: unknown) => {
  const date = parseDate(value);
  return date ? date.toISOString().slice(0, 10) : null;
};

/** The value as text, for CSV and PDF. */
const formatText = (field: UserExportField, value: unknown): string => {
  if (value === null || value === undefined || value === '') return '';
  if (field.type === 'datetime') {
    const date = parseDate(value);
    return date ? format(date, 'yyyy-MM-dd HH:mm') : '';
  }
  if (field.type === 'date') return toCalendarDate(value) ?? '';
  return String(value);
};

const selectedFields = (keys: UserExportFieldKey[]) =>
  USER_EXPORT_FIELDS.filter((field) => keys.includes(field.key));

// ── CSV ─────────────────────────────────────────────────────────────────────

// A cell starting with = + - @ can run as a formula when the CSV is opened in
// a spreadsheet. Such text is prefixed with ' so it shows as typed. Plain
// numbers and phone numbers like "+44 20 7946 0958" are left alone.
const neutralizeFormula = (text: string) =>
  /^[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text) ? `'${text}` : text;

const csvCell = (text: string) => {
  const safe = neutralizeFormula(text);
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function buildCsv(rows: UserExportRow[], keys: UserExportFieldKey[]): Blob {
  const fields = selectedFields(keys);
  const lines = [
    fields.map((field) => csvCell(field.label)).join(','),
    ...rows.map((row) =>
      fields.map((field) => csvCell(formatText(field, row[field.key]))).join(','),
    ),
  ];
  // The BOM makes Excel read the file as UTF-8, so non-Latin names survive.
  return new Blob(['﻿', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

// ── Excel (.xlsx) ───────────────────────────────────────────────────────────

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_EXCEL_CELL_TEXT = 32767;

const xmlEscape = (text: string) =>
  text
    // Characters XML 1.0 does not allow at all.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const columnName = (index: number) => {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
};

// Excel stores dates as days since 1899-12-30, in the sheet's (local) time.
const toExcelSerial = (date: Date) =>
  Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  ) /
    86400000 +
  25569;

// Style indexes into cellXfs in STYLES_XML.
const STYLE = { header: 1, dateTime: 2, date: 3 } as const;

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

const textCell = (ref: string, text: string, style?: number) =>
  `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xmlEscape(
    text.slice(0, MAX_EXCEL_CELL_TEXT),
  )}</t></is></c>`;

const excelCell = (field: UserExportField, value: unknown, ref: string) => {
  if (value === null || value === undefined || value === '') return '';
  if (field.type === 'number' && typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}"><v>${value}</v></c>`;
  }
  if (field.type === 'datetime') {
    const date = parseDate(value);
    return date ? `<c r="${ref}" s="${STYLE.dateTime}"><v>${toExcelSerial(date)}</v></c>` : '';
  }
  if (field.type === 'date') {
    const day = toCalendarDate(value);
    return day
      ? `<c r="${ref}" s="${STYLE.date}"><v>${toExcelSerial(new Date(`${day}T00:00:00`))}</v></c>`
      : '';
  }
  return textCell(ref, String(value));
};

// Column width in characters: the longest value in the first rows, capped.
const columnWidth = (field: UserExportField, rows: UserExportRow[]) => {
  const sample = rows.slice(0, 500).map((row) => formatText(field, row[field.key]).length);
  return Math.min(Math.max(field.label.length, ...sample, 8) + 2, 50);
};

export async function buildXlsx(rows: UserExportRow[], keys: UserExportFieldKey[]): Promise<Blob> {
  const { zipSync, strToU8 } = await import('fflate');
  const fields = selectedFields(keys);
  const lastColumn = columnName(fields.length - 1);
  const lastRow = rows.length + 1;

  const headerRow = `<row r="1">${fields
    .map((field, index) => textCell(`${columnName(index)}1`, field.label, STYLE.header))
    .join('')}</row>`;
  const bodyRows = rows.map((row, rowIndex) => {
    const r = rowIndex + 2;
    const cells = fields
      .map((field, index) => excelCell(field, row[field.key], `${columnName(index)}${r}`))
      .join('');
    return `<row r="${r}">${cells}</row>`;
  });
  const cols = fields
    .map(
      (field, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${columnWidth(field, rows)}" customWidth="1"/>`,
    )
    .join('');

  const sheet =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<dimension ref="A1:${lastColumn}${lastRow}"/>` +
    // Header row stays visible while scrolling.
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${cols}</cols>` +
    `<sheetData>${headerRow}${bodyRows.join('')}</sheetData>` +
    `<autoFilter ref="A1:${lastColumn}${lastRow}"/>` +
    '</worksheet>';

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Users" sheetId="1" r:id="rId1"/></sheets>' +
    `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Users!$A$1:$${lastColumn}$${lastRow}</definedName></definedNames>` +
    '</workbook>';

  const files = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    ),
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
    'xl/styles.xml': strToU8(STYLES_XML),
  };

  return new Blob([zipSync(files, { level: 6 })], { type: XLSX_MIME });
}

// ── PDF ─────────────────────────────────────────────────────────────────────

export async function buildPdf(
  rows: UserExportRow[],
  keys: UserExportFieldKey[],
  subtitle: string,
): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const fields = selectedFields(keys);
  const wide = fields.length > 5;
  const doc = new jsPDF({ orientation: wide ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const margin = 32;

  doc.setFontSize(14);
  doc.text('Registered users', margin, margin + 6);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(subtitle, margin, margin + 22);

  autoTable(doc, {
    startY: margin + 34,
    margin: { left: margin, right: margin, top: margin, bottom: margin + 8 },
    head: [fields.map((field) => field.label)],
    body: rows.map((row) => fields.map((field) => formatText(field, row[field.key]))),
    styles: {
      fontSize: fields.length > 10 ? 6.5 : 8,
      cellPadding: 3,
      overflow: 'linebreak',
    },
    headStyles: { fillColor: [33, 37, 41], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 246, 248] },
    // Too many columns for one page width: continue them on the next page,
    // repeating the first column so each row can still be identified.
    horizontalPageBreak: fields.length > 12,
    horizontalPageBreakRepeat: 0,
  });

  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(130);
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - margin / 2, {
      align: 'right',
    });
  }

  return doc.output('blob');
}

// ── Download ────────────────────────────────────────────────────────────────

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before freeing the file.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
