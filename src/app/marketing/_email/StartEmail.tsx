'use client';

import { FC, ReactNode, useState } from 'react';
import { Box, Flex, Grid, SegmentGroup, Skeleton, Text } from '@chakra-ui/react';
import { PencilLine, SquareDashed } from 'lucide-react';
import { ErrorState } from '@/components/library/cl';
import { useGetEmailBrandQuery, useGetEmailStartersQuery, useGetMarketingEmailsQuery } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';
import EmailCard, { GRID } from './Card';
import { blankDoc, freshCopy, type Mail } from './store';

/** The ways to start an email: quick, blank, a ready design, or one of their own again (backend docs/marketing/EMAIL_SMS.md E8). For a template and for a campaign. */

const Way: FC<{ icon: ReactNode; title: string; text: string; onClick: () => void }> = ({ icon, title, text, onClick }) => (
	<Flex as='button' textAlign='left' gap={3} p={4} borderWidth='1px' borderColor='border' borderRadius='lg' bg='bg.panel' cursor='pointer' _hover={{ borderColor: 'fg.muted' }} onClick={onClick}>
		<Box color='fg.muted' mt='1px'>
			{icon}
		</Box>
		<Box>
			<Text fontSize='14px' fontWeight='600'>
				{title}
			</Text>
			<Text fontSize='13px' color='fg.muted' lineHeight='1.5'>
				{text}
			</Text>
		</Box>
	</Flex>
);

/** `own`: one of their saved emails, which is ready to use as it is. */
export type Pick = (mail: Mail, own: boolean) => Promise<unknown>;

const StartEmail: FC<{ onPick: Pick; onQuick: () => void }> = ({ onPick, onQuick }) => {
	const [lang, setLang] = useState<'en' | 'bn'>('en');
	const { data: look, error } = useGetEmailBrandQuery();
	const { currentData: ready, error: noReady, refetch } = useGetEmailStartersQuery(lang);
	const { data: saved } = useGetMarketingEmailsQuery({ page: 1 });
	const [busy, setBusy] = useState('');
	const begin = async (key: string, mail: Mail, own = false) => {
		if (busy) return;
		setBusy(key);
		try {
			await onPick({ ...mail, design: freshCopy(mail.design) }, own);
		} finally {
			setBusy('');
		}
	};
	const mine = !!saved?.doc.length && look && (
		<Box>
			<Text as='h2' fontSize='15px' fontWeight='600'>
				Your saved emails
			</Text>
			<Text fontSize='13px' color='fg.muted' mb={3}>
				Start from a copy of one.
			</Text>
			<Grid templateColumns={GRID} gap={4}>
				{saved.doc.slice(0, 8).map(e => (
					<EmailCard key={e._id} doc={e.design} brand={look.brand} name={e.name} busy={busy === e._id} onOpen={() => begin(e._id, { name: `${e.name} copy`.slice(0, 80), subject: e.subject, preview: e.preview, design: e.design }, true)} />
				))}
			</Grid>
		</Box>
	);
	if (error && !look) return <ErrorState error={error} message={errorText(error)} />;
	return (
		<Flex direction='column' gap={8}>
			<Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3}>
				<Way icon={<PencilLine size={18} strokeWidth={1.75} />} title='Quick email' text='Type the words, add a picture and a button. Your brand does the rest.' onClick={onQuick} />
				<Way icon={<SquareDashed size={18} strokeWidth={1.75} />} title='Blank' text='Your logo, a heading and some text, to build on as you like.' onClick={() => begin('blank', { name: 'Untitled email', subject: '', preview: '', design: blankDoc() })} />
			</Grid>
			<Box>
				<Flex justify='space-between' align='center' gap={3} mb={3} wrap='wrap'>
					<Box>
						<Text as='h2' fontSize='15px' fontWeight='600'>
							Ready designs
						</Text>
						<Text fontSize='13px' color='fg.muted'>
							Already in your look. Change the parts in [brackets].
						</Text>
					</Box>
					<SegmentGroup.Root size='sm' value={lang} onValueChange={e => setLang(e.value as any)}>
						<SegmentGroup.Indicator />
						<SegmentGroup.Items
							items={[
								{ value: 'en', label: 'English' },
								{ value: 'bn', label: 'বাংলা' },
							]}
						/>
					</SegmentGroup.Root>
				</Flex>
				{noReady ? (
					<ErrorState error={noReady} message={errorText(noReady)} onRetry={refetch} />
				) : !ready || !look ? (
					<Skeleton h='620px' />
				) : (
					<Grid templateColumns={GRID} gap={4}>
						{ready.doc.map(s => (
							<EmailCard key={s.key} doc={s.design} brand={look.brand} name={s.name} note={s.about} busy={busy === s.key} onOpen={() => begin(s.key, { name: s.name, subject: s.subject, preview: s.preview, design: s.design })} />
						))}
					</Grid>
				)}
			</Box>
			{mine}
		</Flex>
	);
};

export default StartEmail;
