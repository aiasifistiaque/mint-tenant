'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button, Flex, Text, Textarea } from '@chakra-ui/react';
import { Check, Copy, Sparkles } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useReadEmailDesignMutation } from '@/components/library/store/services/marketingApi';
import { Note, help, label } from '../_components/ui';
import { errorText } from '../_lib/format';
import { answerIn, promptFor } from './ai';
import { Toggle } from './controls';
import type { Mail } from './store';
import type { Brand } from './types';

/** The email written by the AI they already use: copy what to ask, paste what it answers (backend docs/marketing/EMAIL_SMS.md §23). */

/** What the email says now, without its looks. */
const wordsOf = (mail: Mail) =>
	JSON.stringify({ subject: mail.subject, preview: mail.preview, design: { ...mail.design, rows: mail.design.rows.map(({ id: _r, ...r }) => ({ ...r, columns: r.columns.map(c => ({ ...c, blocks: c.blocks.map(({ id: _b, ...b }) => b) })) })) } });

const WithAI: FC<{ open: boolean; onClose: () => void; brand: Brand; mail: Mail; onMade: (m: Omit<Mail, 'name'>) => void }> = ({ open, onClose, brand, mail, onMade }) => {
	const [wish, setWish] = useState('');
	const [keep, setKeep] = useState(false);
	const [copied, setCopied] = useState('');
	const [answer, setAnswer] = useState('');
	const [wrong, setWrong] = useState<{ text: string; forAI?: string } | null>(null);
	const [read, reading] = useReadEmailDesignMutation();
	useEffect(() => {
		if (!open) return;
		setAnswer('');
		setWrong(null);
		setCopied('');
	}, [open]);
	const copy = async (what: string, text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setCopied(what);
			setTimeout(() => setCopied(c => (c === what ? '' : c)), 2500);
		} catch {
			setWrong({ text: 'Your browser didn’t let us copy. Allow it, and try again.' });
		}
	};
	const make = async () => {
		setWrong(null);
		const got = answerIn(answer);
		if (!got) return setWrong({ text: 'We couldn’t find an email in that. Copy the AI’s whole answer, from the first { to the last }.' });
		try {
			const made = await read(got).unwrap();
			onMade({ design: made.design, subject: made.subject || mail.subject, preview: made.preview || mail.preview });
			onClose();
		} catch (e: any) {
			const issues: { path: string; message: string }[] = e?.data?.issues || [];
			const list = issues.map(i => `- ${i.path ? `${i.path}: ` : ''}${i.message}`).join('\n');
			setWrong(issues.length ? { text: `${issues.length === 1 ? 'One thing' : `${issues.length} things`} in it can’t be used here. Ask your AI to put it right.`, forAI: `These parts can't be used. Fix them and answer with the whole JSON again, nothing else:\n${list}` } : { text: errorText(e) });
		}
	};
	return (
		<Dialog isOpen={open} onClose={onClose} size='lg' forceModal>
			<DialogHeader divider icon={<Sparkles size={17} strokeWidth={1.75} />} description='Works with ChatGPT, Claude, Gemini or any other. You only copy and paste.'>
				Write it with your AI
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex direction='column' gap={6}>
					<Box>
						<Text as='label' {...label} display='block' {...({ htmlFor: 'ai-wish' } as any)}>
							1. What’s the email about?
						</Text>
						<Textarea id='ai-wish' rows={3} fontSize='14px' value={wish} maxLength={1500} placeholder='Eid sale, 20% off all teas until Friday, for people who bought before. Friendly, in Bangla.' onChange={e => setWish(e.target.value)} />
						<Flex justify='space-between' align='center' mt={3} gap={3} wrap='wrap'>
							<Toggle label='Start from the email as it is now' checked={keep} onChange={setKeep} />
							<Button size='sm' px={4} variant='outline' onClick={() => copy('ask', promptFor(brand, wish, keep ? wordsOf(mail) : ''))}>
								{copied === 'ask' ? <Check size={14} /> : <Copy size={14} />}
								{copied === 'ask' ? 'Copied' : 'Copy what to ask'}
							</Button>
						</Flex>
					</Box>
					<Box>
						<Text as='label' {...label} display='block' {...({ htmlFor: 'ai-answer' } as any)}>
							2. Paste it into your AI, and its answer here
						</Text>
						<Textarea id='ai-answer' rows={6} fontSize='12.5px' fontFamily='mono' value={answer} placeholder='{"subject": …' spellCheck={false} onChange={e => setAnswer(e.target.value)} />
						<Text {...help}>It takes the place of what’s in the email now. Undo brings that back. Read it before you send it: an AI can get things wrong.</Text>
					</Box>
					{wrong && (
						<Note
							tone='error'
							action={
								wrong.forAI ? (
									<Button size='xs' px={3} variant='outline' onClick={() => copy('fix', wrong.forAI!)}>
										{copied === 'fix' ? 'Copied' : 'Copy what to fix'}
									</Button>
								) : undefined
							}>
							{wrong.text}
						</Note>
					)}
				</Flex>
			</DialogBody>
			<DialogFooter>
				<Box mr='auto'>
					<GuideLink section='marketing-designer-ai' />
				</Box>
				<DiscardButton onClick={onClose}>Cancel</DiscardButton>
				<Button {...(styles.MODAL_BUTTON as any)} disabled={!answer.trim()} loading={reading.isLoading} onClick={make}>
					Make the email
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default WithAI;
