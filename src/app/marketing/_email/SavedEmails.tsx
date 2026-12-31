'use client';

import { FC, useDeferredValue, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Flex, Grid, IconButton, Input, Menu, Portal, Skeleton, Text } from '@chakra-ui/react';
import { Copy, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { EmptyState, ErrorState } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useCreateMarketingEmailMutation, useDeleteMarketingEmailMutation, useGetEmailBrandQuery, useGetMarketingEmailsQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView, SavedEmail } from '@/components/library/store/services/marketingApi';
import { LinkButton, Pager, failed, ok } from '../_components/ui';
import { day, errorText } from '../_lib/format';
import EmailCard, { GRID } from './Card';
import { freshCopy } from './store';

/** The project's saved emails (backend docs/marketing/EMAIL_SMS.md ES-12). */
const SavedEmails: FC<{ view: MarketingView }> = ({ view }) => {
	const router = useRouter();
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState('');
	const asked = useDeferredValue(search.trim());
	const { data, isLoading, error, refetch } = useGetMarketingEmailsQuery({ page, ...(asked && { search: asked }) });
	const { data: look } = useGetEmailBrandQuery();
	const [create] = useCreateMarketingEmailMutation();
	const [remove, removing] = useDeleteMarketingEmailMutation();
	const [deleting, setDeleting] = useState<SavedEmail | null>(null);
	const open = (e: SavedEmail) => router.push(projectHref(`/marketing/templates/email/${e._id}`));
	const copy = async (e: SavedEmail) => {
		try {
			await create({ name: `${e.name} copy`.slice(0, 80), subject: e.subject, preview: e.preview, design: freshCopy(e.design) }).unwrap();
			ok('Copied');
			setPage(1);
		} catch (err) {
			failed(err);
		}
	};
	if (error) return <ErrorState error={error} message={errorText(error)} onRetry={refetch} />;
	if (isLoading || !data || !look) return <Skeleton h='320px' />;
	if (!data.total && !asked)
		return (
			<EmptyState
				title='No saved emails yet'
				description='Type a few words, or start from a design made for you. It comes in your logo and colours.'
				action={view.can.write ? <LinkButton href='/marketing/templates/email/new'>Make your first email</LinkButton> : undefined}
			/>
		);
	return (
		<Flex direction='column' gap={4}>
			{(data.total > 8 || !!search) && (
				<Input
					size='sm'
					maxW='280px'
					aria-label='Search saved emails'
					placeholder='Search by name'
					value={search}
					onChange={e => {
						setSearch(e.target.value);
						setPage(1);
					}}
				/>
			)}
			{!data.total && (
				<Text fontSize='13px' color='fg.muted'>
					No saved email has this name.
				</Text>
			)}
			<Grid templateColumns={GRID} gap={4}>
				{data.doc.map(e => (
					<EmailCard key={e._id} doc={e.design} brand={look.brand} name={e.name} note={`Changed ${day(e.updatedAt, view.business.timeZone)}${e.updatedBy ? ` by ${e.updatedBy}` : ''}`} onOpen={() => open(e)}>
						{view.can.write && (
							<Menu.Root>
								<Menu.Trigger asChild>
									<IconButton size='xs' variant='ghost' aria-label={`What to do with ${e.name}`}>
										<Ellipsis size={15} />
									</IconButton>
								</Menu.Trigger>
								<Portal>
									<Menu.Positioner>
										<Menu.Content>
											<Menu.Item value='edit' onClick={() => open(e)}>
												<Pencil size={13} />
												Edit
											</Menu.Item>
											<Menu.Item value='copy' onClick={() => copy(e)}>
												<Copy size={13} />
												Make a copy
											</Menu.Item>
											<Menu.Item value='delete' color='fg.error' onClick={() => setDeleting(e)}>
												<Trash2 size={13} />
												Delete
											</Menu.Item>
										</Menu.Content>
									</Menu.Positioner>
								</Portal>
							</Menu.Root>
						)}
					</EmailCard>
				))}
			</Grid>
			<Pager page={page} limit={data.limit} total={data.total} onPage={setPage} />
			<PromptDialog
				open={!!deleting}
				onClose={() => setDeleting(null)}
				title={`Delete ${deleting?.name || 'this email'}?`}
				description='You can’t get it back.'
				confirmLabel='Delete'
				loading={removing.isLoading}
				onConfirm={() => deleting && remove(deleting._id).unwrap().then(() => setDeleting(null), failed)}
			/>
		</Flex>
	);
};

export default SavedEmails;
