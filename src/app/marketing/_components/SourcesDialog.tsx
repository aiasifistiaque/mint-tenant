'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button, Checkbox, Flex, Grid, Skeleton, Text } from '@chakra-ui/react';
import { ListPlus } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton, PromptDialog } from '@/components/library';
import { styles } from '@/components/library/config';
import { Dropdown } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useGetMarketingSourcesQuery, useRemoveMarketingSourceMutation, useSaveMarketingSourceMutation, useSyncMarketingSourceMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingSource } from '@/components/library/store/services/marketingApi';
import { errorText, people, when } from '../_lib/format';
import GroupPicker from './GroupPicker';
import { Choice, Note, failed, help, label, ok } from './ui';

/** Contacts kept from the project's own pages — Customers, Leads (backend docs/marketing/EMAIL_SMS.md E2, ES-09). It only reads them. */

const PARTS = [
	{ key: 'phone', label: 'Phone number', kinds: ['text', 'phone', 'number'] },
	{ key: 'name', label: 'Name', kinds: ['text'] },
	{ key: 'email', label: 'Email', kinds: ['email', 'text'] },
] as const;
type Draft = { route: string; fields: MarketingSource['fields']; details: string[]; group: string; agreed: boolean | null };

const SourcesDialog: FC<{ open: boolean; onClose: () => void; timeZone: string }> = ({ open, onClose, timeZone }) => {
	const { data, isLoading } = useGetMarketingSourcesQuery(undefined, { skip: !open });
	const [draft, setDraft] = useState<Draft | null>(null);
	const [error, setError] = useState('');
	const [removing, setRemoving] = useState<MarketingSource | null>(null);
	const [save, saving] = useSaveMarketingSourceMutation();
	const [sync, syncing] = useSyncMarketingSourceMutation();
	const [remove, removal] = useRemoveMarketingSourceMutation();
	useEffect(() => {
		if (open) {
			setDraft(null);
			setError('');
		}
	}, [open]);
	const choice = data?.choices.find(c => c.route === draft?.route);
	const free = (data?.choices || []).filter(c => !data?.doc.some(s => s.route === c.route));
	const pick = (route: string) => {
		const c = data?.choices.find(x => x.route === route);
		if (c) setDraft({ route, fields: c.guess, details: [], group: '', agreed: null });
	};
	const submit = async () => {
		if (!draft || draft.agreed === null) return;
		setError('');
		try {
			const r = await save({ ...draft, agreed: draft.agreed }).unwrap();
			const s = r.doc.find(x => x.route === draft.route);
			ok(s ? `${people(s.people)} from ${s.title} are contacts now` : 'Saved');
			setDraft(null);
		} catch (e) {
			setError(errorText(e));
		}
	};
	return (
		<>
			<Dialog isOpen={open} onClose={onClose} size='md' forceModal>
				<DialogHeader divider icon={<ListPlus size={17} strokeWidth={1.75} />} description='People already on a page here, like Customers or Leads, become contacts. New and changed ones follow within half an hour.'>
					Contacts from a page
				</DialogHeader>
				<DialogCloseButton />
				<DialogBody>
					<Flex justify='flex-end' mb={2}>
						<GuideLink section='marketing-from-page' />
					</Flex>
					{isLoading || !data ? (
						<Skeleton h='120px' />
					) : !draft ? (
						<Flex direction='column' gap={3}>
							{data.doc.map(s => (
								<Box key={s._id} borderWidth='1px' borderColor='border' borderRadius='lg' p={3}>
									<Flex justify='space-between' gap={3} wrap='wrap' align='center'>
										<Box>
											<Text fontSize='13.5px' fontWeight='500'>
												{s.title}
											</Text>
											<Text fontSize='12px' color='fg.muted'>
												{people(s.people)}
												{s.skipped ? `, ${s.skipped} left out (no usable number or email)` : ''}. {s.lastAt ? `Read ${when(s.lastAt, timeZone)}` : 'Being read'}
											</Text>
										</Box>
										<Flex gap={1}>
											<Button size='xs' variant='outline' loading={syncing.isLoading && syncing.originalArgs === s._id} onClick={() => sync(s._id).unwrap().then(() => ok('Up to date'), failed)}>
												Update now
											</Button>
											<Button size='xs' variant='ghost' onClick={() => setDraft({ route: s.route, fields: s.fields, details: s.details.map(d => d.from), group: s.group, agreed: s.agreed })}>
												Edit
											</Button>
											<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setRemoving(s)}>
												Stop
											</Button>
										</Flex>
									</Flex>
									{s.lastError && (
										<Text fontSize='12px' color='red.fg' mt={1}>
											{s.lastError}
										</Text>
									)}
								</Box>
							))}
							{free.length > 0 ? (
								<Box>
									<Text {...label}>{data.doc.length ? 'Add another page' : 'Which page?'}</Text>
									<Dropdown size='sm' value='' placeholder='Choose a page' onChange={pick} items={free.map(c => ({ value: c.route, label: c.title }))} />
									<Text {...help}>Pages with a phone number or an email in them.</Text>
								</Box>
							) : (
								!data.doc.length && <Note>No page here has a phone number or an email in it yet. Import a list, or add contacts by hand.</Note>
							)}
						</Flex>
					) : (
						<Flex direction='column' gap={5}>
							<Box>
								<Text fontSize='14px' fontWeight='600' mb={2}>
									{choice?.title || draft.route}
								</Text>
								<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3}>
									{PARTS.map(p => (
										<Box key={p.key}>
											<Text {...label}>{p.label}</Text>
											<Dropdown
												size='sm'
												value={draft.fields[p.key]}
												onChange={v => setDraft({ ...draft, fields: { ...draft.fields, [p.key]: v } })}
												items={[{ value: '', label: 'None' }, ...(choice?.fields || []).filter(f => (p.kinds as readonly string[]).includes(f.kind)).map(f => ({ value: f.key, label: f.label }))]}
											/>
										</Box>
									))}
								</Grid>
							</Box>
							<Box>
								<Text {...label}>Also keep</Text>
								<Flex gap={4} rowGap={2} wrap='wrap'>
									{(choice?.fields || [])
										.filter(f => !Object.values(draft.fields).includes(f.key))
										.slice(0, 24)
										.map(f => (
											<Checkbox.Root
												key={f.key}
												size='sm'
												checked={draft.details.includes(f.key)}
												disabled={!draft.details.includes(f.key) && draft.details.length >= 10}
												onCheckedChange={e => setDraft({ ...draft, details: e.checked ? [...draft.details, f.key] : draft.details.filter(k => k !== f.key) })}>
												<Checkbox.HiddenInput />
												<Checkbox.Control />
												<Checkbox.Label fontSize='13px'>{f.label}</Checkbox.Label>
											</Checkbox.Root>
										))}
								</Flex>
								<Text {...help}>To use in messages and groups. Up to 10.</Text>
							</Box>
							<Box>
								<Text {...label}>Put them in a group</Text>
								<GroupPicker value={draft.group ? [draft.group] : []} onChange={ids => setDraft({ ...draft, group: ids[ids.length - 1] || '' })} handOnly canAdd />
							</Box>
							<Box>
								<Text {...label}>Did these people agree to get messages from you?</Text>
								<Flex direction='column' gap={2} role='radiogroup'>
									<Choice on={draft.agreed === true} onPick={() => setDraft({ ...draft, agreed: true })} title='Yes, they agreed' text='Campaigns go to them.' />
									<Choice on={draft.agreed === false} onPick={() => setDraft({ ...draft, agreed: false })} title='No, or I’m not sure' text='They’re kept as contacts, but no campaign goes to them until they agree.' />
								</Flex>
							</Box>
							{error && <Note tone='error'>{error}</Note>}
						</Flex>
					)}
				</DialogBody>
				<DialogFooter>
					{draft ? (
						<>
							<DiscardButton onClick={() => setDraft(null)}>Back</DiscardButton>
							<Button {...(styles.MODAL_BUTTON as any)} loading={saving.isLoading} disabled={draft.agreed === null || (!draft.fields.phone && !draft.fields.email)} onClick={submit}>
								Bring them in
							</Button>
						</>
					) : (
						<Button {...(styles.MODAL_BUTTON as any)} onClick={onClose}>
							Done
						</Button>
					)}
				</DialogFooter>
			</Dialog>
			<PromptDialog
				open={!!removing}
				onClose={() => setRemoving(null)}
				tone='default'
				title={`Stop bringing in people from ${removing?.title || 'this page'}?`}
				description='The contacts it brought in stay. New records on that page won’t become contacts.'
				confirmLabel='Stop'
				loading={removal.isLoading}
				onConfirm={() => removing && remove(removing._id).unwrap().then(() => setRemoving(null), failed)}
			/>
		</>
	);
};

export default SourcesDialog;
