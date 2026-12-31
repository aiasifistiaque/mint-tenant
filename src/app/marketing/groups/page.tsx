'use client';

import { FC, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, Flex, Text } from '@chakra-ui/react';
import { Plus } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { DataTable, EmptyState, ErrorState, Panel, TableSkeleton } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useDeleteMarketingGroupMutation, useGetMarketingGroupsQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingGroup, MarketingView } from '@/components/library/store/services/marketingApi';
import GroupDialog from '../_components/GroupDialog';
import { LinkButton, MarketingPage, failed, ok } from '../_components/ui';
import { errorText, num } from '../_lib/format';

/** Marketing → Groups (backend docs/marketing/EMAIL_SMS.md E3, ES-09). */

type Editing = MarketingGroup | 'new' | null;

const Groups: FC<{ view: MarketingView; editing: Editing; setEditing: (g: Editing) => void }> = ({ view, editing, setEditing }) => {
	const router = useRouter();
	const { data, isLoading, error, refetch } = useGetMarketingGroupsQuery();
	const [deleting, setDeleting] = useState<MarketingGroup | null>(null);
	const [remove, removing] = useDeleteMarketingGroupMutation();
	return (
		<>
			<Panel flush>
				{isLoading ? (
					<TableSkeleton rows={4} />
				) : error ? (
					<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
				) : !data?.doc.length ? (
					<EmptyState
						title='No groups yet'
						description='Put people in groups, like Regular customers or Dhaka, and send each group what suits it.'
						action={
							view.can.write ? (
								<Button size='sm' px={3} onClick={() => setEditing('new')}>
									<Plus size={14} />
									New group
								</Button>
							) : undefined
						}
					/>
				) : (
					<DataTable
						rows={data.doc}
						rowKey={g => g._id}
						onRowClick={g => router.push(projectHref(`/marketing/contacts?group=${g._id}`))}
						columns={[
							{
								key: 'name',
								label: 'Group',
								render: g => (
									<Flex align='center' gap={2}>
										<Text fontSize='inherit' fontWeight='500'>{g.name}</Text>
										{g.kind === 'auto' && (
											<Badge size='xs' variant='outline'>
												Fills itself
											</Badge>
										)}
									</Flex>
								),
							},
							{ key: 'people', label: 'People', numeric: true, render: g => num(g.people) },
							...(view.channels.sms ? [{ key: 'sms', label: 'Can get SMS', numeric: true, render: (g: MarketingGroup) => num(g.sms) }] : []),
							...(view.channels.email ? [{ key: 'mail', label: 'Can get email', numeric: true, render: (g: MarketingGroup) => num(g.mail) }] : []),
							...(view.can.write
								? [
										{
											key: 'do',
											label: '',
											render: (g: MarketingGroup) => (
												<Flex justify='flex-end' gap={1} onClick={e => e.stopPropagation()}>
													<LinkButton href={`/marketing/campaigns/new?group=${g._id}`} size='xs' variant='outline'>
														{view.channels.sms && view.channels.email ? 'Send to them' : view.channels.email ? 'Send email' : 'Send SMS'}
													</LinkButton>
													<Button size='xs' variant='ghost' onClick={() => setEditing(g)}>
														Edit
													</Button>
													<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setDeleting(g)}>
														Delete
													</Button>
												</Flex>
											),
										},
									]
								: []),
						]}
					/>
				)}
			</Panel>
			<GroupDialog open={!!editing} onClose={() => setEditing(null)} view={view} group={editing === 'new' ? null : editing} />
			<PromptDialog
				open={!!deleting}
				onClose={() => setDeleting(null)}
				title={`Delete the group ${deleting?.name || ''}?`}
				description='The people in it stay in your contacts.'
				confirmLabel='Delete'
				loading={removing.isLoading}
				onConfirm={() =>
					deleting &&
					remove(deleting._id)
						.unwrap()
						.then(() => {
							ok('Group deleted');
							setDeleting(null);
						}, failed)
				}
			/>
		</>
	);
};

export default function GroupsPage() {
	const [editing, setEditing] = useState<Editing>(null);
	return (
		<MarketingPage
			title='Groups'
			path='marketing-groups'
			guide='marketing-groups'
			intro='Who a campaign goes to.'
			actions={view =>
				view.can.write && (
					<Button size='sm' px={3} onClick={() => setEditing('new')}>
						<Plus size={14} />
						New group
					</Button>
				)
			}>
			{view => <Groups view={view} editing={editing} setEditing={setEditing} />}
		</MarketingPage>
	);
}
