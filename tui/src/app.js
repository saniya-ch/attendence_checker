import React, {useEffect, useMemo, useState} from 'react';
import {Box, Text, useApp, useInput} from 'ink';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const h = React.createElement;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const CSV_PATH = path.join(PROJECT_ROOT, 'result.csv');
const CHECKER_PATH = path.join(PROJECT_ROOT, 'checker.py');
const FILTERS = ['All', 'OK', 'Warning', 'Detained', 'Invalid'];
const PAGE_SIZE = 12;

function parseCsvLine(line) {
	const values = [];
	let current = '';
	let inQuotes = false;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (ch === '"') {
			if (inQuotes && line[i + 1] === '"') {
				current += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === ',' && !inQuotes) {
			values.push(current);
			current = '';
		} else {
			current += ch;
		}
	}
	values.push(current);
	return values;
}

function parseCsv(text) {
	const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim() !== '');
	if (lines.length === 0) return [];
	const headers = parseCsvLine(lines[0]).map((s) => s.trim());
	return lines.slice(1).map((line) => {
		const cols = parseCsvLine(line);
		const row = {};
		for (let i = 0; i < headers.length; i++) row[headers[i]] = (cols[i] ?? '').trim();
		return row;
	});
}

function loadRows() {
	if (!fs.existsSync(CSV_PATH)) {
		return {rows: [], error: `Missing ${path.basename(CSV_PATH)}. Press r to run checker.py.`};
	}
	try {
		const rows = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'));
		return {rows, error: rows.length === 0 ? 'No data rows found in result.csv.' : ''};
	} catch (error) {
		return {rows: [], error: `Failed to read result.csv: ${error.message}`};
	}
}

function runChecker() {
	const result = spawnSync('python', [CHECKER_PATH], {
		cwd: PROJECT_ROOT,
		encoding: 'utf8',
	});
	if (result.error) {
		return {ok: false, message: `Could not run python: ${result.error.message}`};
	}
	if (result.status !== 0) {
		const stderr = (result.stderr || '').trim();
		const stdout = (result.stdout || '').trim();
		return {ok: false, message: stderr || stdout || `checker.py exited with code ${result.status}`};
	}
	const stdout = (result.stdout || '').trim();
	return {ok: true, message: stdout || 'checker.py completed'};
}

function statusColor(status) {
	switch (status) {
		case 'OK':
			return 'green';
		case 'Warning':
			return 'yellow';
		case 'Detained':
			return 'red';
		case 'Invalid':
			return 'magenta';
		default:
			return undefined;
	}
}

function pad(text, width) {
	const s = String(text ?? '');
	if (s.length >= width) return s.slice(0, width);
	return s + ' '.repeat(width - s.length);
}

function Summary({rows}) {
	const counts = {All: rows.length, OK: 0, Warning: 0, Detained: 0, Invalid: 0};
	for (const row of rows) {
		if (Object.hasOwn(counts, row.status)) counts[row.status] += 1;
	}
	return h(
		Box,
		{flexDirection: 'row', gap: 2},
		h(Text, null, `Total: ${counts.All}`),
		h(Text, {color: 'green'}, `OK: ${counts.OK}`),
		h(Text, {color: 'yellow'}, `Warning: ${counts.Warning}`),
		h(Text, {color: 'red'}, `Detained: ${counts.Detained}`),
		h(Text, {color: 'magenta'}, `Invalid: ${counts.Invalid}`),
	);
}

export function App() {
	const {exit} = useApp();
	const initial = useMemo(() => loadRows(), []);
	const [rows, setRows] = useState(initial.rows);
	const [filter, setFilter] = useState('All');
	const [selectedIndex, setSelectedIndex] = useState(0);
	const [scrollOffset, setScrollOffset] = useState(0);
	const [message, setMessage] = useState(initial.error || 'Loaded result.csv');
	const [busy, setBusy] = useState(false);

	const filteredRows = useMemo(() => {
		if (filter === 'All') return rows;
		return rows.filter((row) => row.status === filter);
	}, [rows, filter]);

	useEffect(() => {
		setSelectedIndex((prev) => {
			if (filteredRows.length === 0) return 0;
			return Math.min(prev, filteredRows.length - 1);
		});
	}, [filteredRows.length]);

	useEffect(() => {
		setScrollOffset((prev) => {
			if (filteredRows.length === 0) return 0;
			const maxOffset = Math.max(0, filteredRows.length - PAGE_SIZE);
			let next = Math.min(prev, maxOffset);
			if (selectedIndex < next) next = selectedIndex;
			if (selectedIndex >= next + PAGE_SIZE) next = selectedIndex - PAGE_SIZE + 1;
			return Math.max(0, Math.min(next, maxOffset));
		});
	}, [selectedIndex, filteredRows.length]);

	const refresh = () => {
		setBusy(true);
		const result = runChecker();
		const loaded = loadRows();
		setRows(loaded.rows);
		setMessage(result.ok ? (loaded.error || result.message) : result.message);
		setBusy(false);
	};

	const canUseInput = Boolean(process.stdin.isTTY);
	useInput((input, key) => {
		if (input === 'q' || (key.ctrl && input === 'c')) {
			exit();
			return;
		}
		if (input === 'r') {
			refresh();
			return;
		}
		if (input === 'a') setFilter('All');
		if (input === 'o') setFilter('OK');
		if (input === 'w') setFilter('Warning');
		if (input === 'd') setFilter('Detained');
		if (input === 'i') setFilter('Invalid');

		if (key.leftArrow || key.rightArrow || key.tab) {
			const dir = key.leftArrow ? -1 : 1;
			setFilter((current) => {
				const idx = FILTERS.indexOf(current);
				const next = (idx + dir + FILTERS.length) % FILTERS.length;
				return FILTERS[next];
			});
		}
		if (key.upArrow) setSelectedIndex((prev) => Math.max(0, prev - 1));
		if (key.downArrow) setSelectedIndex((prev) => Math.min(Math.max(0, filteredRows.length - 1), prev + 1));
		if (key.pageUp) setSelectedIndex((prev) => Math.max(0, prev - PAGE_SIZE));
		if (key.pageDown) setSelectedIndex((prev) => Math.min(Math.max(0, filteredRows.length - 1), prev + PAGE_SIZE));
	}, {isActive: canUseInput});

	const visibleRows = filteredRows.slice(scrollOffset, scrollOffset + PAGE_SIZE);
	const statusMsgColor = /fail|could not|missing|error/i.test(message) ? 'red' : 'gray';

	return h(
		Box,
		{flexDirection: 'column', paddingX: 1},
		h(Text, {bold: true}, 'Attendance Checker (Ink TUI)'),
		h(Text, {color: 'gray'}, 'Rules: OK >= 75% | Warning 65-74.99% | Detained < 65% | Invalid on bad/zero-total data'),
		h(
			Box,
			{marginTop: 1, flexDirection: 'column'},
			h(Summary, {rows}),
			h(
				Text,
				null,
				'Filter: ',
				h(Text, {color: 'cyan', bold: true}, filter),
				` (${filteredRows.length} shown)`,
				busy ? h(Text, {color: 'yellow'}, '  [running checker...]') : null,
			),
		),
		h(
			Box,
			{marginTop: 1, flexDirection: 'column'},
			h(Text, {bold: true}, `${pad('Name', 18)} ${pad('Att/Total', 10)} ${pad('%', 8)} Status`),
			h(Text, {color: 'gray'}, '-'.repeat(52)),
			visibleRows.length === 0
				? h(Text, {color: 'gray'}, 'No rows for this filter.')
				: visibleRows.map((row, i) => {
						const absoluteIndex = scrollOffset + i;
						const selected = absoluteIndex === selectedIndex;
						const prefix = selected ? '>' : ' ';
						const line = `${pad(row.name || '', 18)} ${pad(`${row.attended ?? ''}/${row.total ?? ''}`, 10)} ${pad(row.percentage ?? '', 8)} ${row.status ?? ''}`;
						return h(
							Text,
							{
								key: `${row.name}-${absoluteIndex}`,
								inverse: selected,
								color: selected ? undefined : statusColor(row.status),
							},
							`${prefix} ${line}`,
						);
					}),
		),
		h(
			Box,
			{marginTop: 1, flexDirection: 'column'},
			h(Text, {color: 'gray'}, canUseInput
				? 'Keys: Up/Down scroll  Left/Right/Tab filter  a/o/w/d/i quick filter  r refresh/re-run checker.py  q quit'
				: 'Interactive input unavailable (non-TTY). Run in a terminal for key controls.'),
			h(Text, {color: statusMsgColor}, message),
			h(Text, {color: 'gray'}, `Source: ${path.relative(PROJECT_ROOT, CSV_PATH)} | Row ${filteredRows.length === 0 ? 0 : selectedIndex + 1}/${filteredRows.length}`),
		),
	);
}
