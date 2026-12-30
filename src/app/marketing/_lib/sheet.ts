/**
 * Reading a contact list in the browser (backend docs/marketing/EMAIL_SMS.md E2, E15): an Excel or CSV file, or pasted
 * numbers, as rows of cells. The file never goes to the server: it gets the rows, 2,000 at a time.
 */

export type Cell = string | number | boolean | Date | null;
export type Sheet = { name: string; columns: string[]; rows: Cell[][] };

const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_ROWS = 100_000;

/** Comma, semicolon or tab — whichever the first line uses most, outside quotes. */
const delimiterOf = (text: string) => {
	const line = text.slice(0, 5000).split(/\r?\n/)[0].replace(/"[^"]*"/g, '');
	return [',', ';', '\t'].map(d => ({ d, n: line.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
};

export const parseCsv = (input: string, delimiter = delimiterOf(input.replace(/^\ufeff/, ''))): string[][] => {
	const text = input.replace(/^\ufeff/, '');
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') {
				cell += '"';
				i++;
			} else if (c === '"') quoted = false;
			else cell += c;
		} else if (c === '"' && !cell.trim()) {
			quoted = true;
			cell = '';
		} else if (c === delimiter) {
			row.push(cell.trim());
			cell = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && text[i + 1] === '\n') i++;
			row.push(cell.trim());
			rows.push(row);
			row = [];
			cell = '';
		} else cell += c;
	}
	if (cell || row.length) rows.push([...row, cell.trim()]);
	return rows;
};

const isEmpty = (c: Cell | undefined) => c === null || c === undefined || c === '';
const westernDigits = (s: string) => s.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const looksPhone = (c: Cell) => /^\+?\d{8,15}$/.test(westernDigits(String(c ?? '')).replace(/[\s().-]/g, ''));
const looksEmail = (c: Cell) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c ?? '').trim());

/** Rows of cells → named columns. A first row with a number or an email in it is a person, not the headings. */
export const toSheet = (name: string, all: Cell[][]): Sheet => {
	const filled = all.filter(r => r.some(c => !isEmpty(c)));
	if (!filled.length) throw new Error('There’s nothing in it.');
	const width = Math.min(60, filled.slice(0, 200).reduce((n, r) => Math.max(n, r.length), 0));
	const heading = !filled[0].some(c => looksPhone(c) || looksEmail(c));
	const rows = heading ? filled.slice(1) : filled;
	if (!rows.length) throw new Error('It only has headings, no people.');
	if (rows.length > MAX_ROWS) throw new Error(`It has ${rows.length.toLocaleString()} rows. Split it into files of ${MAX_ROWS.toLocaleString()} at most.`);
	const columns = Array.from({ length: width }, (_, i) => (heading && !isEmpty(filled[0][i]) ? String(filled[0][i]).trim() : `Column ${i + 1}`));
	return { name, columns, rows };
};

export const readFile = async (file: File): Promise<Sheet> => {
	if (file.size > MAX_BYTES) throw new Error('The file is over 20 MB. Split it into smaller ones.');
	if (/\.xlsx$/i.test(file.name)) {
		// Only loaded when someone picks an Excel file.
		const { readSheet } = await import('read-excel-file/browser');
		const rows = await readSheet(file).catch(() => {
			throw new Error('This Excel file couldn’t be read. Open it, save it again as .xlsx or .csv, and try that.');
		});
		return toSheet(file.name, rows as Cell[][]);
	}
	if (/\.xls$/i.test(file.name)) throw new Error('This is an old Excel file. Open it and save it as .xlsx, then try again.');
	if (!/\.(csv|txt|tsv)$/i.test(file.name)) throw new Error('Choose an Excel (.xlsx) or CSV file.');
	return toSheet(file.name, parseCsv(await file.text()));
};

/** Pasted: a column of numbers, or rows copied out of a spreadsheet. "Rahim, 01712 345678" works too. */
export const readPaste = (text: string): Sheet => toSheet('Pasted list', parseCsv(text));

export type Use = 'phone' | 'email' | 'name' | 'detail' | 'skip';

/** What each column probably is, from its heading and what's in it. */
export const guessUses = (sheet: Sheet): Use[] => {
	const taken = new Set<Use>();
	const some = sheet.rows.slice(0, 50);
	const most = (i: number, test: (c: Cell) => boolean) => {
		const cells = some.map(r => r[i]).filter(c => !isEmpty(c));
		return cells.length > 0 && cells.filter(test as any).length / cells.length > 0.6;
	};
	const uses: Use[] = sheet.columns.map(() => 'skip');
	const give = (use: Use, test: (i: number) => boolean) => {
		if (taken.has(use)) return;
		const i = sheet.columns.findIndex((_, n) => uses[n] === 'skip' && test(n));
		if (i < 0) return;
		uses[i] = use;
		taken.add(use);
	};
	give('phone', i => /phone|mobile|cell|whats ?app|contact.?(no|num)|মোবাইল|ফোন|নম্বর/i.test(sheet.columns[i]) && some.some(r => looksPhone(r[i])));
	give('phone', i => most(i, looksPhone));
	give('email', i => most(i, looksEmail));
	give('email', i => /e-?mail|ইমেইল/i.test(sheet.columns[i]));
	give('name', i => /^(full|customer|client|contact)?[\s_]?name$|^নাম$/i.test(sheet.columns[i]));
	give('name', i => /name|নাম/i.test(sheet.columns[i]));
	// No headings: the first column of words is the name.
	give('name', i => /^Column \d+$/.test(sheet.columns[i]) && most(i, c => typeof c === 'string' && /\p{L}/u.test(c)));
	return uses;
};

export const cellText = (c: Cell | undefined) => (c instanceof Date ? c.toISOString().slice(0, 10) : isEmpty(c) ? '' : String(c));
