'use client';

import { FC, useDeferredValue, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Flex, Grid, Image, Input, Skeleton, Text, Textarea } from '@chakra-ui/react';
import { ErrorState, Panel } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useCreateMarketingEmailMutation, useGetEmailBrandQuery } from '@/components/library/store/services/marketingApi';
import type { EmailBrandView, MarketingView } from '@/components/library/store/services/marketingApi';
import { LinkButton, MarketingPage, Note, help, label, ok } from '../../../_components/ui';
import { errorText } from '../../../_lib/format';
import { LinkField, PictureButton, Words } from '../../../_email/controls';
import EmailOnly from '../../../_email/EmailOnly';
import EmailView from '../../../_email/EmailView';
import { quickDoc, type Quick } from '../../../_email/store';

/** Quick email: the words, and the brand does the rest (backend docs/marketing/EMAIL_SMS.md E8). It makes an ordinary design, so the designer opens it too. */

const Form: FC<{ look: EmailBrandView }> = ({ look }) => {
	const router = useRouter();
	const [subject, setSubject] = useState('');
	const [q, setQ] = useState<Quick>({ heading: '', words: '', picture: '', alt: '', button: '', link: look.brand.website || '' });
	const set = (patch: Partial<Quick>) => setQ(was => ({ ...was, ...patch }));
	const [wrong, setWrong] = useState('');
	const [busy, setBusy] = useState('');
	const [create] = useCreateMarketingEmailMutation();
	const shown = useDeferredValue(q);
	const doc = useMemo(() => quickDoc({ ...shown, heading: shown.heading || (shown.words ? '' : 'Your heading'), words: shown.words || 'Your words show here as you write.' }), [shown]);
	const save = async (then: 'list' | 'designer') => {
		setBusy(then);
		setWrong('');
		try {
			const made = await create({ name: (subject || q.heading || 'Quick email').slice(0, 80), subject, design: quickDoc(q) }).unwrap();
			if (then === 'list') ok('Email saved');
			router.push(projectHref(then === 'list' ? '/marketing/templates' : `/marketing/templates/email/${made._id}`));
		} catch (e) {
			setWrong(errorText(e));
			setBusy('');
		}
	};
	return (
		<Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) minmax(0, 500px)' }} gap={5} alignItems='start'>
			<Panel>
				<Flex direction='column' gap={5}>
					<Box>
						<Text as='label' {...label} display='block' {...({ htmlFor: 'q-subject' } as any)}>
							Subject
						</Text>
						<Input id='q-subject' size='sm' value={subject} maxLength={200} placeholder='New teas are here' onChange={e => setSubject(e.target.value)} />
						<Text {...help}>The first thing people see in their inbox.</Text>
					</Box>
					<Words label='Heading' value={q.heading} placeholder='New teas are here' max={200} onChange={v => set({ heading: v || '' })} />
					<Box>
						<Text as='label' {...label} display='block' {...({ htmlFor: 'q-words' } as any)}>
							Your message
						</Text>
						<Textarea id='q-words' size='sm' rows={9} lineHeight='1.6' maxLength={10000} value={q.words} placeholder={'Hi {{firstName|there}},\n\nWrite as you would to a friend.'} onChange={e => set({ words: e.target.value })} />
						<Text {...help}>Leave an empty line to start a new paragraph. {'{{firstName|there}}'} becomes each person’s name.</Text>
					</Box>
					<Flex align='center' gap={3} wrap='wrap'>
						{q.picture && <Image src={q.picture} alt='' boxSize='56px' objectFit='cover' borderRadius='md' />}
						<PictureButton onPick={picture => set({ picture })}>{q.picture ? 'Change picture' : 'Add a picture'}</PictureButton>
						{q.picture && (
							<Button size='xs' variant='ghost' color='fg.muted' onClick={() => set({ picture: '', alt: '' })}>
								Remove
							</Button>
						)}
					</Flex>
					{q.picture && <Words label='What the picture shows' value={q.alt} placeholder='Green tea in a glass cup' max={300} onChange={v => set({ alt: v || '' })} />}
					<Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={3}>
						<Words label='Button' value={q.button} placeholder='No button' max={60} onChange={v => set({ button: v || '' })} />
						<LinkField label='The button opens' value={q.link} onChange={v => set({ link: v || '' })} />
					</Grid>
					{wrong && <Note tone='error'>{wrong}</Note>}
					<Flex gap={2} wrap='wrap'>
						<Button size='sm' px={4} disabled={!q.words.trim() || !!busy} loading={busy === 'list'} onClick={() => save('list')}>
							Save email
						</Button>
						<Button size='sm' px={4} variant='outline' disabled={!q.words.trim() || !!busy} loading={busy === 'designer'} onClick={() => save('designer')}>
							Change more in the designer
						</Button>
					</Flex>
				</Flex>
			</Panel>
			<Box position={{ lg: 'sticky' }} top={{ lg: '72px' }} borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden'>
				<EmailView doc={doc} brand={look.brand} label='Your email' />
			</Box>
		</Grid>
	);
};

const QuickEmail: FC<{ view: MarketingView }> = ({ view }) => {
	const { data, error, refetch } = useGetEmailBrandQuery();
	if (!view.can.write) return <Text fontSize='13px'>Your role can look at marketing, but not write for it.</Text>;
	if (error && !data) return <ErrorState error={error} message={errorText(error)} onRetry={refetch} />;
	return data ? <Form look={data} /> : <Skeleton h='420px' />;
};

export default function QuickEmailPage() {
	return (
		<MarketingPage
			title='Quick email'
			path='marketing-templates'
			guide='marketing-emails'
			intro='Type the words. Your logo, colours and footer are added for you.'
			actions={() => (
				<LinkButton href='/marketing/templates/email/new' variant='outline'>
					Other ways to start
				</LinkButton>
			)}>
			{view => (
				<EmailOnly view={view}>
					<QuickEmail view={view} />
				</EmailOnly>
			)}
		</MarketingPage>
	);
}
