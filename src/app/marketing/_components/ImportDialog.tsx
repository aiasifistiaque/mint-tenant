'use client';

import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Checkbox, Flex, Grid, Progress, SegmentGroup, Table, Text, Textarea } from '@chakra-ui/react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { saveFile } from '@/components/library/store/services/bulkApi';
import { useAddMarketingDetailsMutation, useFinishMarketingImportMutation, useImportMarketingContactsMutation } from '@/components/library/store/services/marketingApi';
import type { ImportRow, ImportState } from '@/components/library/store/services/marketingApi';
import { errorText, num, people, plural } from '../_lib/format';
import { Sheet, Use, cellText, guessUses, readFile, readPaste } from '../_lib/sheet';
import GroupPicker from './GroupPicker';
import { Choice, Note, Steps, help, label } from './ui';

/**
 * Contacts from a file or a pasted list (backend docs/marketing/EMAIL_SMS.md E2, ES-04): the list, what each column is,
 * then every row checked — new, already here, twice, not usable — before anything is saved.
 */

const CHUNK = 2000;
const USES: { value: Use; label: string }[] = [
	{ value: 'phone', label: 'Phone number' },
	{ value: 'name', label: 'Name' },
	{ value: 'email', label: 'Email' },
	{ value: 'detail', label: 'Keep it as a detail' },
	{ value: 'skip', label: 'Leave it out' },
];
type Result = { new: number; have: number; again: number; bad: number; off: number; problems: { row: number; what: string; why: string }[] };
const none = (): Result => ({ new: 0, have: 0, again: 0, bad: 0, off: 0, problems: [] });

const ImportDialog: FC<{ open: boolean; onClose: () => void; group?: string }> = ({ open, onClose, group }) => {
	const [step, setStep] = useState(0);
	const [how, setHow] = useState<'file' | 'paste'>('file');
	const [pasted, setPasted] = useState('');
	const [sheet, setSheet] = useState<Sheet | null>(null);
	const [uses, setUses] = useState<Use[]>([]);
	const [groups, setGroups] = useState<string[]>([]);
	const [agreed, setAgreed] = useState<boolean | null>(null);
	const [error, setError] = useState('');
	const [reading, setReading] = useState(false);
	const [progress, setProgress] = useState<number | null>(null);
	const [result, setResult] = useState<Result | null>(null);
	const [done, setDone] = useState(false);
	const [over, setOver] = useState(false);
	const input = useRef<HTMLInputElement>(null);
	const running = useRef(0);
	const [send] = useImportMarketingContactsMutation();
	const [finish] = useFinishMarketingImportMutation();
	const [addDetails] = useAddMarketingDetailsMutation();

	useEffect(() => {
		// Closed or opened again: whatever was still being checked is dropped.
		running.current++;
		if (!open) return;
		setStep(0);
		setHow('file');
		setPasted('');
		setSheet(null);
		setGroups(group ? [group] : []);
		setAgreed(null);
		setError('');
		setProgress(null);
		setResult(null);
		setDone(false);
	}, [open]);

	const take = async (read: () => Promise<Sheet> | Sheet) => {
		setError('');
		setReading(true);
		try {
			const s = await read();
			setSheet(s);
			setUses(guessUses(s));
			setStep(1);
		} catch (e: any) {
			setError(e?.message || 'It couldn’t be read. Try a CSV file.');
		} finally {
			setReading(false);
		}
	};

	const at = (use: Use) => uses.indexOf(use);
	const details = useMemo(() => uses.map((u, i) => (u === 'detail' ? i : -1)).filter(i => i >= 0), [uses]);
	const setUse = (i: number, use: Use) => setUses(list => list.map((u, n) => (n === i ? use : (use === 'phone' || use === 'name' || use === 'email') && u === use ? 'skip' : u)));

	/** Every row through the server, in pieces: looked at only, or saved. */
	const run = async (check: boolean) => {
		if (!sheet) return;
		const mine = ++running.current;
		setError('');
		setProgress(0);
		try {
			const keys = check || !details.length ? {} : (await addDetails(details.map(i => sheet.columns[i])).unwrap()).keys;
			const out = none();
			// The server sees one piece at a time, so a repeat further down is found here.
			const seen = new Set<string>();
			for (let from = 0; from < sheet.rows.length; from += CHUNK) {
				const part = sheet.rows.slice(from, from + CHUNK);
				const rows: ImportRow[] = part.map(r => ({
					name: cellText(r[at('name')]),
					phone: cellText(r[at('phone')]),
					email: cellText(r[at('email')]),
					...(!check && details.length && { details: Object.fromEntries(details.map(i => [keys[sheet.columns[i].trim().slice(0, 60)], r[i] instanceof Date ? cellText(r[i]) : r[i]]).filter(([k, v]) => k && v !== null && v !== '')) }),
				}));
				const { results } = await send({ rows, agreed: check ? false : agreed === true, groups: check ? [] : groups, file: sheet.name, check }).unwrap();
				if (mine !== running.current) return;
				results.forEach((x: ImportState, i) => {
					const key = x.phone || x.email || '';
					const state = x.state !== 'bad' && key && seen.has(key) ? 'again' : x.state;
					if (key) seen.add(key);
					out[state]++;
					if (x.off && state === 'have') out.off++;
					if (state === 'bad') out.problems.push({ row: from + i + 1, what: rows[i].phone || rows[i].email || rows[i].name || '(empty)', why: x.why || '' });
				});
				setProgress(Math.min(100, Math.round(((from + part.length) / sheet.rows.length) * 100)));
			}
			setResult(out);
			setProgress(null);
			if (check) return setStep(2);
			await finish({ file: sheet.name, people: out.new + out.have }).unwrap();
			if (mine === running.current) setDone(true);
		} catch (e) {
			if (mine !== running.current) return;
			setProgress(null);
			setError(check ? errorText(e) : `${errorText(e)} Import the same list again: people already added are only updated, never doubled.`);
		}
	};

	const usable = (result?.new || 0) + (result?.have || 0);
	const saveProblems = () => {
		const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : /^[=+\-@]/.test(v) ? `'${v}` : v);
		saveFile({ blob: new Blob([`\ufeffRow,What it says,Problem\n${result!.problems.map(p => [String(p.row), String(p.what), p.why].map(cell).join(',')).join('\n')}`], { type: 'text/csv' }), name: 'rows-left-out.csv' });
	};

	return (
		<Dialog isOpen={open} onClose={onClose} size='lg' forceModal>
			<DialogHeader divider icon={<FileSpreadsheet size={17} strokeWidth={1.75} />} description='From Excel, a CSV file, or a list you paste. Nothing is saved until you’ve seen what’s in it.'>
				Import contacts
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex justify='space-between' align='center' gap={3} mb={5} wrap='wrap'>
					<Steps steps={['Your list', 'Columns', 'Check and add']} step={step} />
					<GuideLink section='marketing-import' />
				</Flex>

				{step === 0 && (
					<Flex direction='column' gap={4}>
						<SegmentGroup.Root size='sm' value={how} onValueChange={e => setHow(e.value as any)} alignSelf='flex-start'>
							<SegmentGroup.Indicator />
							<SegmentGroup.Items
								items={[
									{ value: 'file', label: 'Upload a file' },
									{ value: 'paste', label: 'Paste a list' },
								]}
							/>
						</SegmentGroup.Root>
						{how === 'file' ? (
							<Flex
								as='button'
								direction='column'
								align='center'
								justify='center'
								gap={2}
								py={10}
								px={4}
								w='full'
								borderWidth='1px'
								borderStyle='dashed'
								borderColor={over ? 'fg.muted' : 'border.emphasized'}
								borderRadius='lg'
								bg={over ? 'bg.subtle' : 'transparent'}
								_hover={{ bg: 'bg.subtle' }}
								onClick={() => input.current?.click()}
								onDragOver={(e: any) => {
									e.preventDefault();
									setOver(true);
								}}
								onDragLeave={() => setOver(false)}
								onDrop={(e: any) => {
									e.preventDefault();
									setOver(false);
									const f = e.dataTransfer.files?.[0];
									if (f) take(() => readFile(f));
								}}>
								<Upload size={20} strokeWidth={1.75} />
								<Text fontSize='14px' fontWeight='500'>
									{reading ? 'Reading the file…' : 'Choose a file, or drop it here'}
								</Text>
								<Text fontSize='12px' color='fg.muted'>
									Excel (.xlsx) or CSV, with a column of phone numbers
								</Text>
							</Flex>
						) : (
							<Box>
								<Textarea aria-label='Your list' rows={9} fontSize='13px' value={pasted} placeholder={'01712 345678\n01812 345678\n\nor with names:\nRahim Uddin, 01712 345678\nSumi Akter, 01912 345678'} onChange={e => setPasted(e.target.value)} />
								<Text {...help}>One person on each line. You can also copy the cells straight from Excel or Google Sheets.</Text>
							</Box>
						)}
						<input
							ref={input}
							type='file'
							hidden
							accept='.xlsx,.xls,.csv,.tsv,.txt'
							data-testid='import-file'
							onChange={e => {
								const f = e.target.files?.[0];
								e.target.value = '';
								if (f) take(() => readFile(f));
							}}
						/>
					</Flex>
				)}

				{step === 1 && sheet && (
					<Flex direction='column' gap={3}>
						<Text fontSize='13px'>
							{plural(sheet.rows.length, 'row')} in {sheet.name}. Check that each column is what it should be.
						</Text>
						<Box borderWidth='1px' borderColor='border' borderRadius='md' overflowX='auto'>
							<Table.Root size='sm'>
								<Table.Header>
									<Table.Row bg='bg.subtle'>
										<Table.ColumnHeader fontSize='12px'>In your list</Table.ColumnHeader>
										<Table.ColumnHeader fontSize='12px'>For example</Table.ColumnHeader>
										<Table.ColumnHeader fontSize='12px' w='220px'>
											It’s their
										</Table.ColumnHeader>
									</Table.Row>
								</Table.Header>
								<Table.Body>
									{sheet.columns.map((c, i) => (
										<Table.Row key={i} bg='transparent'>
											<Table.Cell fontSize='13px' fontWeight='500'>
												{c}
											</Table.Cell>
											<Table.Cell fontSize='12px' color='fg.muted' maxW='200px' truncate>
												{sheet.rows
													.slice(0, 40)
													.map(r => cellText(r[i]))
													.filter(Boolean)
													.slice(0, 2)
													.join(', ')}
											</Table.Cell>
											<Table.Cell>
												<Dropdown size='xs' searchable={false} value={uses[i]} onChange={v => setUse(i, v as Use)} items={USES} />
											</Table.Cell>
										</Table.Row>
									))}
								</Table.Body>
							</Table.Root>
						</Box>
						<Text {...help} mt={0}>
							A detail, like City or Last order, can go in your messages and make groups.
						</Text>
						{at('phone') < 0 && <Note tone='warning'>{at('email') < 0 ? 'Choose the column with their phone numbers or email addresses.' : 'No phone column. These people can get emails, but no SMS.'}</Note>}
					</Flex>
				)}

				{step === 2 && result && !done && (
					<Flex direction='column' gap={5}>
						<Grid templateColumns='repeat(auto-fit, minmax(120px, 1fr))' gap={2}>
							{[
								['New', result.new],
								['Already here', result.have],
								['Twice in the list', result.again],
								['Can’t be used', result.bad],
							].map(([l, n]) => (
								<Box key={l as string} borderWidth='1px' borderColor='border' borderRadius='md' px={3} py={2.5}>
									<Text fontSize='20px' fontWeight='600'>
										{num(n as number)}
									</Text>
									<Text fontSize='12px' color='fg.muted'>
										{l}
									</Text>
								</Box>
							))}
						</Grid>
						{result.off > 0 && <Note>{people(result.off)} here stopped your messages before. They stay stopped.</Note>}
						{result.bad > 0 && (
							<Box>
								<Flex justify='space-between' align='center' mb={1}>
									<Text {...label} mb={0}>
										Left out
									</Text>
									<Button size='xs' variant='ghost' onClick={saveProblems}>
										Download this list
									</Button>
								</Flex>
								<Box borderWidth='1px' borderColor='border' borderRadius='md' maxH='150px' overflowY='auto' px={3} py={2}>
									{result.problems.slice(0, 50).map(p => (
										<Text key={p.row} fontSize='12px' py={0.5}>
											Row {num(p.row)}: {String(p.what)}. <Box as='span' fontSize='inherit' color='fg.muted'>{p.why}.</Box>
										</Text>
									))}
								</Box>
							</Box>
						)}
						{usable > 0 && (
							<>
								<Box>
									<Text {...label}>Put them in a group</Text>
									<GroupPicker value={groups} onChange={setGroups} handOnly canAdd />
								</Box>
								<Box>
									<Text {...label}>Did these people agree to get messages from you?</Text>
									<Flex direction='column' gap={2} role='radiogroup'>
										<Choice on={agreed === true} onPick={() => setAgreed(true)} title='Yes, they agreed' text='They’re customers, or they signed up or said yes. Campaigns go to them.' />
										<Choice on={agreed === false} onPick={() => setAgreed(false)} title='No, or I’m not sure' text='They’re kept as contacts, but no campaign goes to them until they agree.' />
									</Flex>
								</Box>
							</>
						)}
					</Flex>
				)}

				{done && result && (
					<Box py={4} textAlign='center'>
						<Text fontSize='18px' fontWeight='600'>
							{result.new ? `${people(result.new)} added` : 'Your contacts are up to date'}
						</Text>
						<Text fontSize='13px' color='fg.muted' mt={1}>
							{result.have ? `${people(result.have)} were already here, and got anything new from the list.` : 'They’re in Contacts now.'}
						</Text>
					</Box>
				)}

				{progress !== null && (
					<Box mt={4}>
						<Text fontSize='13px' mb={1.5}>
							{step === 2 ? 'Adding them' : 'Checking every row'}: {progress}%. Keep this window open.
						</Text>
						<Progress.Root value={progress} size='sm'>
							<Progress.Track>
								<Progress.Range />
							</Progress.Track>
						</Progress.Root>
					</Box>
				)}
				{error && (
					<Box mt={4}>
						<Note tone='error'>{error}</Note>
					</Box>
				)}
			</DialogBody>
			<DialogFooter>
				{done ? (
					<Button {...(styles.MODAL_BUTTON as any)} onClick={onClose}>
						Done
					</Button>
				) : (
					<>
						{step === 0 ? (
							<DiscardButton onClick={onClose}>Cancel</DiscardButton>
						) : (
							<DiscardButton disabled={progress !== null} onClick={() => setStep(step - 1)}>
								Back
							</DiscardButton>
						)}
						{step === 0 && how === 'paste' && (
							<Button {...(styles.MODAL_BUTTON as any)} disabled={!pasted.trim()} onClick={() => take(() => readPaste(pasted))}>
								Next
							</Button>
						)}
						{step === 1 && (
							<Button {...(styles.MODAL_BUTTON as any)} loading={progress !== null} disabled={at('phone') < 0 && at('email') < 0} onClick={() => run(true)}>
								Check the list
							</Button>
						)}
						{step === 2 && (
							<Button {...(styles.MODAL_BUTTON as any)} loading={progress !== null} disabled={!usable || agreed === null} title={agreed === null ? 'Answer the question above first' : undefined} onClick={() => run(false)}>
								Add {people(usable)}
							</Button>
						)}
					</>
				)}
			</DialogFooter>
		</Dialog>
	);
};

export default ImportDialog;
