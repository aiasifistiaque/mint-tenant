'use client';

import { FC, ReactNode, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import NextLink from 'next/link';
import { Badge, Box, Button, Flex, Grid, Link, Skeleton, Text } from '@chakra-ui/react';
import { PromptDialog } from '@/components/library';
import { DataTable, EmptyState, Panel } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useDeleteMarketingContactsMutation, useGetMarketingContactQuery, useGetMarketingGroupsQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingContact, MarketingView } from '@/components/library/store/services/marketingApi';
import ContactDialog from '../../_components/ContactDialog';
import { CAN, CAN_MAIL, WAITING, ChannelIcon, MarketingPage, PERSON, failed, ok } from '../../_components/ui';
import { errorText, when } from '../../_lib/format';

/** One contact (backend docs/marketing/EMAIL_SMS.md ES-04): what we know, whether they may be messaged and why, everything they were sent. */

const Fact: FC<{ name: string; children: ReactNode }> = ({ name, children }) => (
	<Box minW={0}>
		<Text fontSize='12px' color='fg.muted'>
			{name}
		</Text>
		<Text as='div' fontSize='13.5px' wordBreak='break-word'>
			{children || 'Not filled in'}
		</Text>
	</Box>
);

const HOW: Record<string, string> = { form: 'with the sign-up form', confirm: 'with the button in the email', api: 'by your own server', typed: 'set by hand', import: 'from an imported list', page: 'from a page', link: 'with the link in a message', reply: 'by answering STOP', inbox: 'with the button in their inbox', server: 'their mail server said so' };
const from = (c: MarketingContact) => (c.source.how === 'import' ? `Imported${c.source.file ? ` from ${c.source.file}` : ''}` : c.source.how === 'form' ? 'Signed up on your website' : c.source.how === 'api' ? 'Added by your own server' : c.source.how === 'page' ? `From the page ${c.source.title || c.source.route || ''}` : 'Added by hand');

const Contact: FC<{ view: MarketingView; id: string }> = ({ view, id }) => {
	const router = useRouter();
	const tz = view.business.timeZone;
	const { data: c, error, isLoading } = useGetMarketingContactQuery(id);
	const { data: groups } = useGetMarketingGroupsQuery();
	const [editing, setEditing] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [remove, removing] = useDeleteMarketingContactsMutation();
	if (isLoading) return <Skeleton h='240px' />;
	if (!c) return <EmptyState title='This contact isn’t here' description={errorText(error)} />;
	return (
		<>
			<Panel
				title={
					<Flex align='center' gap={2}>
						{c.name || c.phoneText || c.email}
						{view.channels.sms && c.phone && (
							<Badge size='sm' colorPalette={CAN[c.sms.can].color}>
								{CAN[c.sms.can].label}
							</Badge>
						)}
						{view.channels.email && c.email && (
							<Badge size='sm' colorPalette={CAN_MAIL[c.mail.can].color}>
								{c.waiting ? WAITING : CAN_MAIL[c.mail.can].label}
							</Badge>
						)}
					</Flex>
				}
				subtitle={`${from(c)}, ${when(c.createdAt, tz)}`}
				actions={
					view.can.write && (
						<>
							<Button size='xs' variant='outline' onClick={() => setEditing(true)}>
								Edit
							</Button>
							<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setDeleting(true)}>
								Delete
							</Button>
						</>
					)
				}>
				<Grid templateColumns='repeat(auto-fill, minmax(180px, 1fr))' gap={4}>
					<Fact name='Mobile number'>{c.phoneText}</Fact>
					<Fact name='Email'>{c.email}</Fact>
					<Fact name='Groups'>{(groups?.doc || []).filter(g => c.groups.includes(g._id)).map(g => g.name).join(', ') || 'None'}</Fact>
					{view.channels.sms && (
						<Fact name='SMS'>
							{CAN[c.sms.can].label}
							{c.sms.at && c.sms.can !== 'none' && (
								<Text fontSize='12px' color='fg.muted'>
									{HOW[c.sms.how] || ''} {when(c.sms.at, tz)}
								</Text>
							)}
						</Fact>
					)}
					{view.channels.email && (
						<Fact name='Emails'>
							{c.waiting ? 'Hasn’t pressed the button in the email yet' : CAN_MAIL[c.mail.can].label}
							{c.mail.at && c.mail.can !== 'none' && (
								<Text fontSize='12px' color='fg.muted'>
									{HOW[c.mail.how] || ''} {when(c.mail.at, tz)}
								</Text>
							)}
						</Fact>
					)}
					{view.channels.email && c.lastOpenAt && <Fact name='Last opened an email'>{when(c.lastOpenAt, tz)}</Fact>}
					{view.details
						.filter(d => c.details[d.key] !== undefined)
						.map(d => (
							<Fact key={d.key} name={d.label}>
								{String(c.details[d.key])}
							</Fact>
						))}
				</Grid>
			</Panel>
			<Panel flush title='What they were sent'>
				{c.sent?.length ? (
					<DataTable
						rows={c.sent}
						rowKey={s => s._id}
						columns={[
							{
								key: 'name',
								label: 'Campaign',
								render: s => (
									<Flex align='center' gap={2} minW={0}>
										<Box color='fg.muted'>
											<ChannelIcon channel={s.channel} />
										</Box>
										<Link asChild>
											<NextLink href={projectHref(`/marketing/campaigns/${s.campaign}`)}>{s.name}</NextLink>
										</Link>
									</Flex>
								),
							},
							{ key: 'at', label: 'When', render: s => when(s.at, tz) },
							{
								key: 'state',
								label: 'What happened',
								render: s => (
									<Flex gap={2} align='center'>
										<Badge size='sm' colorPalette={PERSON[s.state].color}>
											{PERSON[s.state].label}
										</Badge>
										<Text fontSize='inherit' color='fg.muted'>{[s.opened && 'opened it', s.clicked && 'opened a link', s.stopped && (s.channel === 'email' ? 'unsubscribed' : 'stopped your SMS'), s.reason].filter(Boolean).join(', ')}</Text>
									</Flex>
								),
							},
						]}
					/>
				) : (
					<EmptyState title='Nothing yet' description='Campaigns they get are listed here.' />
				)}
			</Panel>
			<ContactDialog open={editing} onClose={() => setEditing(false)} view={view} contact={c} />
			<PromptDialog
				open={deleting}
				onClose={() => setDeleting(false)}
				title={`Delete ${c.name || 'this contact'}?`}
				description='They’re taken off your list for good. If they stopped your messages, they stay stopped.'
				confirmLabel='Delete'
				loading={removing.isLoading}
				onConfirm={() =>
					remove([c._id])
						.unwrap()
						.then(() => {
							ok('Contact deleted');
							router.push(projectHref('/marketing/contacts'));
						}, failed)
				}
			/>
		</>
	);
};

export default function ContactPage() {
	const { id } = useParams() as { id: string };
	return (
		<MarketingPage title='Contact' path='marketing-contacts' guide='marketing-contacts'>
			{view => <Contact view={view} id={id} />}
		</MarketingPage>
	);
}
