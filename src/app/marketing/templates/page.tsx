'use client';

import { FC, useEffect, useState } from 'react';
import { Badge, Box, Button, Flex, Grid, Input, Skeleton, Text } from '@chakra-ui/react';
import { MessageSquareText, Plus } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton, PromptDialog } from '@/components/library';
import { styles } from '@/components/library/config';
import { ErrorState, Panel } from '@/components/library/cl';
import { useDeleteSavedMessageMutation, useGetSavedMessagesQuery, useSaveSavedMessageMutation } from '@/components/library/store/services/marketingApi';
import type { MarketingView, SavedMessage } from '@/components/library/store/services/marketingApi';
import MessageEditor, { composed, usePreviewPerson } from '../_components/MessageEditor';
import { MarketingPage, Note, failed, label, ok } from '../_components/ui';
import { errorText, plural } from '../_lib/format';
import { measure } from '../_lib/sms';
import { STARTERS } from '../_lib/starters';

/** Marketing → Saved messages: texts to use again, and ready-made ones to start from (backend docs/marketing/EMAIL_SMS.md E6). */

type Editing = { id?: string; name: string; text: string } | null;

const Card: FC<{ name: string; text: string; parts: number; tag?: string; children?: React.ReactNode }> = ({ name, text, parts, tag, children }) => (
	<Flex direction='column' borderWidth='1px' borderColor='border' borderRadius='lg' p={4} gap={2}>
		<Flex justify='space-between' gap={2}>
			<Text fontSize='14px' fontWeight='600'>
				{name}
			</Text>
			{tag && (
				<Badge size='xs' variant='outline'>
					{tag}
				</Badge>
			)}
		</Flex>
		<Text fontSize='13px' color='fg.muted' lineHeight='1.6' whiteSpace='pre-wrap' flex='1'>
			{text}
		</Text>
		<Flex justify='space-between' align='center' gap={2} mt={1}>
			<Text fontSize='12px' color='fg.muted'>
				{plural(parts, 'SMS', 'SMS')} each
			</Text>
			<Flex gap={1}>{children}</Flex>
		</Flex>
	</Flex>
);

const Messages: FC<{ view: MarketingView; editing: Editing; setEditing: (e: Editing) => void }> = ({ view, editing, setEditing }) => {
	const { data, isLoading, error, refetch } = useGetSavedMessagesQuery();
	const person = usePreviewPerson();
	const [v, setV] = useState({ name: '', text: '' });
	const [wrong, setWrong] = useState('');
	const [deleting, setDeleting] = useState<SavedMessage | null>(null);
	const [save, saving] = useSaveSavedMessageMutation();
	const [remove, removing] = useDeleteSavedMessageMutation();
	useEffect(() => {
		if (!editing) return;
		setV({ name: editing.name, text: editing.text });
		setWrong('');
	}, [editing]);
	const parts = (text: string) => measure(composed(view, text, person)).parts;
	const submit = async () => {
		try {
			await save({ id: editing?.id, ...v }).unwrap();
			ok('Message saved');
			setEditing(null);
		} catch (e) {
			setWrong(errorText(e));
		}
	};
	return (
		<>
			{isLoading ? (
				<Skeleton h='160px' />
			) : error ? (
				<ErrorState error={error} message={errorText(error)} onRetry={refetch} />
			) : (
				!!data?.doc.length && (
					<Grid templateColumns='repeat(auto-fill, minmax(270px, 1fr))' gap={3}>
						{data.doc.map(t => (
							<Card key={t._id} name={t.name} text={t.text} parts={parts(t.text)}>
								{view.can.write && (
									<>
										<Button size='xs' variant='ghost' colorPalette='red' onClick={() => setDeleting(t)}>
											Delete
										</Button>
										<Button size='xs' px={3} variant='outline' onClick={() => setEditing({ id: t._id, name: t.name, text: t.text })}>
											Edit
										</Button>
									</>
								)}
							</Card>
						))}
					</Grid>
				)
			)}
			<Panel title='Ready-made messages' subtitle='Pick one, change the parts in [brackets], and save it as yours.'>
				<Grid templateColumns='repeat(auto-fill, minmax(270px, 1fr))' gap={3}>
					{STARTERS.map(s => (
						<Card key={`${s.lang}${s.name}`} name={s.name} text={s.text} parts={parts(s.text)} tag={s.lang === 'bn' ? 'বাংলা' : 'English'}>
							{view.can.write && (
								<Button size='xs' px={3} variant='outline' onClick={() => setEditing({ name: s.name, text: s.text })}>
									Use this
								</Button>
							)}
						</Card>
					))}
				</Grid>
			</Panel>
			<Dialog isOpen={!!editing} onClose={() => setEditing(null)} size='md' forceModal>
				<DialogHeader divider icon={<MessageSquareText size={17} strokeWidth={1.75} />} description='Pick it again whenever you write a campaign.'>
					{editing?.id ? 'Edit message' : 'New saved message'}
				</DialogHeader>
				<DialogCloseButton />
				<DialogBody>
					<Flex direction='column' gap={4}>
						<Box>
							<Text as='label' {...label} display='block' {...({ htmlFor: 't-name' } as any)}>
								Name
							</Text>
							<Input id='t-name' size='sm' value={v.name} maxLength={80} placeholder='Friday offer' onChange={e => setV({ ...v, name: e.target.value })} />
						</Box>
						<Box>
							<Text {...label}>Message</Text>
							<MessageEditor view={view} value={v.text} onChange={text => setV(x => ({ ...x, text }))} person={person} noPick />
						</Box>
						{wrong && <Note tone='error'>{wrong}</Note>}
					</Flex>
				</DialogBody>
				<DialogFooter>
					<DiscardButton onClick={() => setEditing(null)}>Cancel</DiscardButton>
					<Button {...(styles.MODAL_BUTTON as any)} loading={saving.isLoading} disabled={!v.name.trim() || !v.text.trim()} onClick={submit}>
						Save message
					</Button>
				</DialogFooter>
			</Dialog>
			<PromptDialog
				open={!!deleting}
				onClose={() => setDeleting(null)}
				title={`Delete ${deleting?.name || 'this message'}?`}
				description='Campaigns that used it keep their text.'
				confirmLabel='Delete'
				loading={removing.isLoading}
				onConfirm={() => deleting && remove(deleting._id).unwrap().then(() => setDeleting(null), failed)}
			/>
		</>
	);
};

export default function SavedMessagesPage() {
	const [editing, setEditing] = useState<Editing>(null);
	return (
		<MarketingPage
			title='Saved messages'
			path='marketing-templates'
			guide='marketing-saved'
			intro='Messages you use again and again.'
			actions={view =>
				view.can.write && (
					<Button size='sm' px={3} onClick={() => setEditing({ name: '', text: '' })}>
						<Plus size={14} />
						New message
					</Button>
				)
			}>
			{view => <Messages view={view} editing={editing} setEditing={setEditing} />}
		</MarketingPage>
	);
}
