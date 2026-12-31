'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import NextLink from 'next/link';
import { Badge, Box, Button, Checkbox, Flex, IconButton, Menu, Portal, Text } from '@chakra-ui/react';
import { Ellipsis, Globe, ListPlus, Plus, Upload } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { DataTable, Dropdown, EmptyState, ErrorState, FilterInput, Panel, TableSkeleton } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useDeleteMarketingContactsMutation, useExportMarketingContactsMutation, useGetMarketingContactsQuery, useGetMarketingGroupsQuery, useGroupMarketingContactsMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingContact, MarketingView } from '@/components/library/store/services/marketingApi';
import ContactDialog from '../_components/ContactDialog';
import ImportDialog from '../_components/ImportDialog';
import SourcesDialog from '../_components/SourcesDialog';
import { CAN, CAN_MAIL, WAITING, MarketingPage, Pager, failed, ok } from '../_components/ui';
import { day, errorText, num, people, plural } from '../_lib/format';

/** Marketing → Contacts (backend docs/marketing/EMAIL_SMS.md ES-04): everyone campaigns can go to, and how they got here. */

type Dialogs = 'add' | 'import' | 'sources' | null;

const List = ({ view, dialog, setDialog }: { view: MarketingView; dialog: Dialogs; setDialog: (d: Dialogs) => void }) => {
	const router = useRouter();
	const [typed, setTyped] = useState('');
	const [search, setSearch] = useState('');
	const [group, setGroup] = useState('');
	/** 'sms:off', 'mail:yes'… */
	const [can, setCan] = useState('');
	const { sms, email } = view.channels;
	const [key, value] = can.split(':');
	const [page, setPage] = useState(1);
	const [ids, setIds] = useState<string[]>([]);
	const [deleting, setDeleting] = useState(false);
	const { data, isLoading, isFetching, error, refetch } = useGetMarketingContactsQuery({ search, group, ...(key && { [key]: value }), page });
	const { data: groups } = useGetMarketingGroupsQuery();
	const [move, moving] = useGroupMarketingContactsMutation();
	const [remove, removing] = useDeleteMarketingContactsMutation();
	const hand = (groups?.doc || []).filter(g => g.kind === 'hand');
	const names = useMemo(() => new Map((groups?.doc || []).map(g => [g._id, g.name])), [groups]);

	// /marketing/contacts?group=… (Groups) and ?import=1 (the dashboard).
	useEffect(() => {
		const q = new URLSearchParams(window.location.search);
		if (q.get('group')) setGroup(q.get('group')!);
		if (q.get('import')) setDialog('import');
		if (q.toString()) window.history.replaceState(null, '', window.location.pathname);
	}, []);
	useEffect(() => {
		const t = setTimeout(() => setSearch(typed.trim()), 300);
		return () => clearTimeout(t);
	}, [typed]);
	useEffect(() => {
		setPage(1);
		setIds([]);
	}, [search, group, can]);

	const rows = data?.doc || [];
	const all = rows.length > 0 && rows.every(r => ids.includes(r._id));
	const filtered = !!(search || group || can);
	const put = async (g: string, on: boolean) => {
		try {
			await move({ ids, group: g, put: on }).unwrap();
			ok(`${people(ids.length)} ${on ? 'put in' : 'taken out of'} ${names.get(g)}`);
			setIds([]);
		} catch (e) {
			failed(e);
		}
	};
	const tick = (checked: boolean, onChange: (v: boolean) => void, name: string) => (
		<Box
			onClick={(e: any) => e.stopPropagation()}
			lineHeight={0}>
			<Checkbox.Root size='sm' checked={checked} onCheckedChange={e => onChange(!!e.checked)} aria-label={name}>
				<Checkbox.HiddenInput />
				<Checkbox.Control />
			</Checkbox.Root>
		</Box>
	);

	return (
		<>
			{!isLoading && !data?.total && !filtered && !error ? (
				<Panel>
					<EmptyState
						title='No contacts yet'
						description='Bring in the people you want to reach: from Excel, from a page here like Customers, or one at a time.'
						action={
							view.can.write ? (
								<Flex gap={2} wrap='wrap' justify='center'>
									<Button size='sm' px={3} onClick={() => setDialog('import')}>
										<Upload size={14} />
										Import a list
									</Button>
									<Button size='sm' px={3} variant='outline' onClick={() => setDialog('sources')}>
										From a page
									</Button>
									<Button size='sm' px={3} variant='outline' onClick={() => setDialog('add')}>
										Add one
									</Button>
								</Flex>
							) : undefined
						}
					/>
				</Panel>
			) : (
				<Panel
					flush
					title={
						<Flex gap={2} wrap='wrap' align='center'>
							<FilterInput value={typed} onChange={setTyped} placeholder='Name, number or email' width='230px' />
							<Box w='170px'>
								<Dropdown size='sm' value={group} onChange={setGroup} items={[{ value: '', label: 'Every group' }, ...(groups?.doc || []).map(g => ({ value: g._id, label: g.name }))]} />
							</Box>
							<Box w='170px'>
								<Dropdown
									size='sm'
									value={can}
									onChange={setCan}
									items={[
										{ value: '', label: 'Everyone' },
										...(sms
											? [
													{ value: 'sms:yes', label: CAN.yes.label },
													{ value: 'sms:off', label: email ? 'Stopped your SMS' : CAN.off.label },
													{ value: 'sms:none', label: email ? 'Hasn’t agreed to SMS' : CAN.none.label },
													{ value: 'sms:nophone', label: 'No phone number' },
												]
											: []),
										...(email
											? [
													{ value: 'mail:yes', label: CAN_MAIL.yes.label },
													{ value: 'mail:off', label: CAN_MAIL.off.label },
													{ value: 'mail:none', label: sms ? 'Hasn’t agreed to email' : CAN_MAIL.none.label },
													{ value: 'mail:bounced', label: CAN_MAIL.bounced.label },
													{ value: 'mail:noemail', label: 'No email address' },
												]
											: []),
									]}
								/>
							</Box>
						</Flex>
					}
					actions={<Text fontSize='12px' color='fg.muted'>{data ? plural(data.total, 'contact') : ''}</Text>}>
					{ids.length > 0 && (
						<Flex align='center' gap={2} px={4} py={2} bg='bg.subtle' borderBottomWidth='1px' borderColor='border.muted' wrap='wrap'>
							<Text fontSize='13px' fontWeight='500'>
								{num(ids.length)} chosen
							</Text>
							{[true, false].map(on => (
								<Menu.Root key={String(on)}>
									<Menu.Trigger asChild>
										<Button size='xs' variant='outline' loading={moving.isLoading} disabled={!hand.length}>
											{on ? 'Put in a group' : 'Take out of a group'}
										</Button>
									</Menu.Trigger>
									<Portal>
										<Menu.Positioner>
											<Menu.Content>
												{hand.map(g => (
													<Menu.Item key={g._id} value={g._id} onClick={() => put(g._id, on)}>
														{g.name}
													</Menu.Item>
												))}
											</Menu.Content>
										</Menu.Positioner>
									</Portal>
								</Menu.Root>
							))}
							<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setDeleting(true)}>
								Delete
							</Button>
							<Button size='xs' variant='ghost' onClick={() => setIds([])}>
								Clear
							</Button>
						</Flex>
					)}
					{isLoading ? (
						<TableSkeleton />
					) : error ? (
						<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
					) : !rows.length ? (
						<EmptyState title='Nobody matches' description='Try another name or number, or clear the filters.' />
					) : (
						<Box opacity={isFetching ? 0.6 : 1}>
							<DataTable
								rows={rows}
								rowKey={r => r._id}
								onRowClick={r => router.push(projectHref(`/marketing/contacts/${r._id}`))}
								columns={[
									...(view.can.write
										? [
												{
													key: 'tick',
													width: '36px',
													label: tick(all, v => setIds(v ? [...new Set([...ids, ...rows.map(r => r._id)])] : ids.filter(i => !rows.some(r => r._id === i))), 'Choose everyone on this page'),
													render: (r: any) => tick(ids.includes(r._id), v => setIds(v ? [...ids, r._id] : ids.filter(i => i !== r._id)), `Choose ${r.name || r.phoneText}`),
												},
											]
										: []),
									{ key: 'name', label: 'Name', render: r => <Text fontSize='inherit' fontWeight='500'>{r.name || 'No name'}</Text> },
									...(sms ? [{ key: 'phone', label: 'Phone', render: (r: MarketingContact) => r.phoneText || <Text fontSize='inherit' color='fg.muted'>None</Text> }] : []),
									...(email ? [{ key: 'email', label: 'Email', render: (r: MarketingContact) => r.email || <Text fontSize='inherit' color='fg.muted'>None</Text> }] : []),
									{ key: 'groups', label: 'Groups', render: r => <Text fontSize='inherit' color='fg.muted'>{r.groups.map(g => names.get(g)).filter(Boolean).join(', ')}</Text> },
									{
										key: 'can',
										label: sms && email ? 'Can get' : sms ? 'SMS' : 'Emails',
										render: r => (
											<Flex gap={1.5} wrap='wrap'>
												{sms && r.phone && (
													<Badge size='sm' colorPalette={CAN[r.sms.can].color}>
														{email && r.sms.can !== 'yes' ? `SMS: ${CAN[r.sms.can].label.toLowerCase()}` : CAN[r.sms.can].label}
													</Badge>
												)}
												{email && r.email && (
													<Badge size='sm' colorPalette={CAN_MAIL[r.mail.can].color}>
														{r.waiting ? WAITING : sms && r.mail.can === 'none' ? 'Email: hasn’t agreed' : CAN_MAIL[r.mail.can].label}
													</Badge>
												)}
											</Flex>
										),
									},
									{
										key: 'last',
										label: sms && email ? 'Last message' : sms ? 'Last SMS' : 'Last email',
										render: r => (
											<Text fontSize='inherit' color='fg.muted'>
												{day([sms && r.lastSmsAt, email && r.lastMailAt].filter(Boolean).sort().pop() as string | undefined, view.business.timeZone)}
											</Text>
										),
									},
								]}
							/>
						</Box>
					)}
					{data && <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />}
				</Panel>
			)}
			<ContactDialog open={dialog === 'add'} onClose={() => setDialog(null)} view={view} />
			<ImportDialog open={dialog === 'import'} onClose={() => setDialog(null)} group={hand.some(g => g._id === group) ? group : undefined} />
			<SourcesDialog open={dialog === 'sources'} onClose={() => setDialog(null)} timeZone={view.business.timeZone} />
			<PromptDialog
				open={deleting}
				onClose={() => setDeleting(false)}
				title={`Delete ${plural(ids.length, 'contact')}?`}
				description='They’re taken off your list for good. Anyone who stopped your messages stays stopped, even if you import them again.'
				confirmLabel='Delete'
				loading={removing.isLoading}
				onConfirm={() =>
					remove(ids)
						.unwrap()
						.then(r => {
							ok(`${plural(r.deleted, 'contact')} deleted`);
							setIds([]);
							setDeleting(false);
						}, failed)
				}
			/>
		</>
	);
};

export default function ContactsPage() {
	const [dialog, setDialog] = useState<Dialogs>(null);
	const [download, downloading] = useExportMarketingContactsMutation();
	return (
		<MarketingPage
			title='Contacts'
			path='marketing-contacts'
			guide='marketing-contacts'
			intro='The people your campaigns go to. Each person is here once.'
			actions={view =>
				view.can.write && (
					<>
						<Menu.Root positioning={{ placement: 'bottom-end' }}>
							<Menu.Trigger asChild>
								<IconButton size='sm' variant='outline' aria-label='More' loading={downloading.isLoading}>
									<Ellipsis size={16} />
								</IconButton>
							</Menu.Trigger>
							<Portal>
								<Menu.Positioner>
									<Menu.Content minW='190px'>
										<Menu.Item value='sources' onClick={() => setDialog('sources')}>
											<ListPlus size={14} />
											Contacts from a page
										</Menu.Item>
										{view.can.setup && (
											<Menu.Item value='form' asChild>
												<NextLink href={projectHref('/widgets?add=signup')}>
													<Globe size={14} />
													Sign-up form for your website
												</NextLink>
											</Menu.Item>
										)}
										<Menu.Item value='export' onClick={() => download().unwrap().catch(failed)}>
											Download as CSV
										</Menu.Item>
									</Menu.Content>
								</Menu.Positioner>
							</Portal>
						</Menu.Root>
						<Button size='sm' px={3} variant='outline' onClick={() => setDialog('import')}>
							<Upload size={14} />
							Import
						</Button>
						<Button size='sm' px={3} onClick={() => setDialog('add')}>
							<Plus size={14} />
							Add contact
						</Button>
					</>
				)
			}>
			{view => <List view={view} dialog={dialog} setDialog={setDialog} />}
		</MarketingPage>
	);
}
