'use client';

import { FC, useDeferredValue, useMemo, useState } from 'react';
import { Box, Button, Flex, Grid, Image, Input, Text, Textarea } from '@chakra-ui/react';
import { Panel } from '@/components/library/cl';
import type { EmailBrandView } from '@/components/library/store/services/marketingApi';
import { Note, help, label } from '../_components/ui';
import { errorText } from '../_lib/format';
import { LinkField, PictureButton, Words } from './controls';
import EmailView from './EmailView';
import { quickDoc, type Mail, type Quick } from './store';

/**
 * Quick email: the words, and the brand does the rest (backend docs/marketing/EMAIL_SMS.md E8). It makes an ordinary
 * design, so the designer opens it too. `onDone` keeps it: as it is, or on to the designer; what it throws is shown here.
 */
const QuickForm: FC<{ look: EmailBrandView; done: string; onDone: (mail: Mail, then: 'keep' | 'designer') => Promise<unknown>; subject?: string; onBack?: () => void }> = ({ look, done, onDone, subject: first = '', onBack }) => {
	const [subject, setSubject] = useState(first);
	const [q, setQ] = useState<Quick>({ heading: '', words: '', picture: '', alt: '', button: '', link: look.brand.website || '' });
	const set = (patch: Partial<Quick>) => setQ(was => ({ ...was, ...patch }));
	const [wrong, setWrong] = useState('');
	const [busy, setBusy] = useState('');
	const shown = useDeferredValue(q);
	const doc = useMemo(() => quickDoc({ ...shown, heading: shown.heading || (shown.words ? '' : 'Your heading'), words: shown.words || 'Your words show here as you write.' }), [shown]);
	const save = async (then: 'keep' | 'designer') => {
		setBusy(then);
		setWrong('');
		try {
			await onDone({ name: (subject || q.heading || 'Quick email').slice(0, 80), subject, preview: '', design: quickDoc(q) }, then);
		} catch (e) {
			setWrong(errorText(e));
		} finally {
			setBusy('');
		}
	};
	const fields = (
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
				<Button size='sm' px={4} disabled={!q.words.trim() || !!busy} loading={busy === 'keep'} onClick={() => save('keep')}>
					{done}
				</Button>
				<Button size='sm' px={4} variant='outline' disabled={!q.words.trim() || !!busy} loading={busy === 'designer'} onClick={() => save('designer')}>
					Change more in the designer
				</Button>
				{onBack && (
					<Button size='sm' px={3} variant='ghost' disabled={!!busy} onClick={onBack}>
						Other ways to start
					</Button>
				)}
			</Flex>
		</Flex>
	);
	return (
		<Grid templateColumns={{ base: '1fr', [onBack ? 'xl' : 'lg']: onBack ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 500px)' }} gap={5} alignItems='start'>
			{onBack ? fields : <Panel>{fields}</Panel>}
			<Box position={{ lg: 'sticky' }} top={{ lg: '72px' }} borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden'>
				<EmailView doc={doc} brand={look.brand} label='Your email' />
			</Box>
		</Grid>
	);
};

export default QuickForm;
