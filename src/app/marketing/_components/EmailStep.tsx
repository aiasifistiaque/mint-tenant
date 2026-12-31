'use client';

import { FC, ReactNode, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Flex, Input, Skeleton, Text } from '@chakra-ui/react';
import { BookmarkPlus, Eye, Pencil, Replace, Send } from 'lucide-react';
import { PromptDialog } from '@/components/library';
import { ErrorState } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useCreateMarketingEmailMutation, useGetEmailBrandQuery } from '@/components/library/store/services/marketingApi';
import type { MarketingView } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';
import { fill, type Person } from '../_lib/sms';
import EmailView from '../_email/EmailView';
import { NameMenu, otherwiseFor } from '../_email/FormatBar';
import QuickForm from '../_email/QuickForm';
import StartEmail from '../_email/StartEmail';
import { freshCopy, type Mail } from '../_email/store';
import { DETAILS } from '../_email/words';
import { LinkButton, failed, help, label, ok } from './ui';
import type { DraftMail } from './useDraft';

/** The Email step of a campaign (backend docs/marketing/EMAIL_SMS.md ES-13): how to start, then who it's from, its subject and its design. */

/** How it looks in the list, before it's opened. */
export const InboxPreview: FC<{ view: MarketingView; mail: DraftMail; person: Person }> = ({ view, mail, person }) => (
	<Box borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden' data-testid='inbox-preview'>
		<Text fontSize='12px' color='fg.muted' px={3} py={2} bg='bg.subtle' borderBottomWidth='1px' borderColor='border.muted'>
			In their inbox
		</Text>
		<Box px={3} py={3}>
			<Text fontSize='13.5px' fontWeight='600' truncate>
				{view.mail?.fromName || view.business.name || view.mail?.email}
			</Text>
			<Text fontSize='13px' fontWeight='500' truncate color={mail.subject ? undefined : 'fg.muted'}>
				{fill(mail.subject, person) || 'Your subject'}
			</Text>
			<Text fontSize='12.5px' color='fg.muted' lineClamp={2}>
				{fill(mail.preview, person) || 'The preview line, or the first words of the email'}
			</Text>
		</Box>
	</Box>
);

type EmailStepProps = {
	view: MarketingView;
	mail: DraftMail;
	write: (patch: Partial<DraftMail>) => void;
	/** Saves what's here, and gives the campaign's id. */
	persist: () => Promise<string>;
	unread: any;
	reread: () => void;
	onSee: () => void;
	onTest: () => void;
};

const EmailStep: FC<EmailStepProps> = ({ view, mail, write, persist, unread, reread, onSee, onTest }) => {
	const router = useRouter();
	const { data: look, error, refetch } = useGetEmailBrandQuery();
	const [starting, setStarting] = useState<'ways' | 'quick' | null>(null);
	/** Picked while there's an email already: asked first. */
	const [instead, setInstead] = useState<{ mail: Mail; open: boolean } | null>(null);
	const [naming, setNaming] = useState<string | null>(null);
	const [opening, setOpening] = useState(false);
	const [keep, keeping] = useCreateMarketingEmailMutation();
	const subject = useRef<HTMLInputElement>(null);
	const details = [...DETAILS, ...view.details.filter(d => !DETAILS.some(x => x.key === d.key))];

	const design = async () => {
		setOpening(true);
		try {
			router.push(projectHref(`/marketing/campaigns/${await persist()}/email`));
		} catch (e) {
			setOpening(false);
			failed(e);
		}
	};
	/** A subject they already wrote stays, unless the email it was for goes too. */
	const use = async (m: Mail, open: boolean, over = false) => {
		write({ design: m.design, subject: (over ? m.subject || mail.subject : mail.subject || m.subject) || '', preview: (over ? m.preview || mail.preview : mail.preview || m.preview) || '' });
		setStarting(null);
		setInstead(null);
		if (open) return design();
		await persist().catch(failed);
	};
	const pick = async (m: Mail, open: boolean) => (mail.design ? setInstead({ mail: m, open }) : use(m, open));
	const nameInSubject = (d: { key: string }) => {
		const at = subject.current?.selectionStart ?? mail.subject.length;
		const other = otherwiseFor(d.key, mail.subject);
		write({ subject: `${mail.subject.slice(0, at)}{{${d.key}${other ? `|${other}` : ''}}}${mail.subject.slice(at)}`.slice(0, 200) });
	};
	const act = (icon: ReactNode, text: string, onClick: () => void) => (
		<Button size='sm' px={3} variant='outline' justifyContent='flex-start' onClick={onClick}>
			{icon}
			{text}
		</Button>
	);

	if (unread) return <ErrorState error={unread} message={errorText(unread)} onRetry={reread} />;
	if (error && !look) return <ErrorState error={error} message={errorText(error)} onRetry={refetch} />;
	if (mail.design === undefined || !look) return <Skeleton h='420px' />;

	const ways = starting === 'ways' || !mail.design;
	return (
		<>
			{starting === 'quick' ? (
				<QuickForm look={look} subject={mail.subject} done='Use this email' onDone={(m, then) => pick(m, then === 'designer')} onBack={() => setStarting('ways')} />
			) : ways ? (
				<Flex direction='column' gap={5}>
					<Flex justify='space-between' align='center' gap={3} wrap='wrap'>
						<Text fontSize='14px' fontWeight='600'>
							{mail.design ? 'Pick another email to start from' : 'How do you want to start?'}
						</Text>
						{mail.design && (
							<Button size='xs' px={3} variant='outline' onClick={() => setStarting(null)}>
								Keep the one I have
							</Button>
						)}
					</Flex>
					<StartEmail onPick={(m, own) => pick(m, !own)} onQuick={() => setStarting('quick')} />
				</Flex>
			) : (
				<Flex direction='column' gap={5}>
					<Box>
						<Text {...label}>From</Text>
						<Flex align='center' gap={3} wrap='wrap'>
							<Text fontSize='14px'>{view.mail ? `${view.mail.fromName || view.business.name} <${view.mail.email}>` : 'No email account yet'}</Text>
							{view.can.setup && (
								<LinkButton href='/marketing/settings' size='xs' variant='ghost'>
									Change in Settings
								</LinkButton>
							)}
						</Flex>
					</Box>
					<Box>
						<Flex justify='space-between' align='center' mb={1}>
							<Text as='label' {...label} mb={0} {...({ htmlFor: 'c-subject' } as any)}>
								Subject
							</Text>
							<NameMenu details={details} name='Add their name to the subject' onPick={nameInSubject} />
						</Flex>
						<Input ref={subject} id='c-subject' size='sm' value={mail.subject} maxLength={200} placeholder='What’s it about? Short is best' onChange={e => write({ subject: e.target.value })} />
						<Text {...help}>Phones show about the first 40 characters{mail.subject.length > 40 ? `. Yours is ${mail.subject.length}` : ''}.</Text>
					</Box>
					<Box>
						<Text as='label' {...label} display='block' {...({ htmlFor: 'c-preview' } as any)}>
							Preview line
						</Text>
						<Input id='c-preview' size='sm' value={mail.preview} maxLength={200} placeholder='The words the inbox shows after the subject' onChange={e => write({ preview: e.target.value })} />
						<Text {...help}>Left empty, the inbox shows the first words of the email.</Text>
					</Box>
					<Box>
						<Text {...label}>The email</Text>
						<Flex gap={4} direction={{ base: 'column', sm: 'row' }}>
							<Box as='button' aria-label='Open the designer' onClick={design} {...({ disabled: opening } as any)} display='block' w='full' maxW='340px' borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden' cursor='pointer' opacity={opening ? 0.6 : 1} _hover={{ borderColor: 'fg.muted' }}>
								<EmailView doc={mail.design!} brand={look.brand} tall={360} label='Your email' />
							</Box>
							<Flex direction='column' gap={2} align='stretch' w={{ base: 'full', sm: '210px' }}>
								<Button size='sm' px={3} justifyContent='flex-start' loading={opening} onClick={design}>
									<Pencil size={14} />
									Edit the email
								</Button>
								{act(<Eye size={14} />, 'See it as they do', onSee)}
								{act(<Send size={14} />, 'Send me a test', onTest)}
								{act(<BookmarkPlus size={14} />, 'Save as a template', () => setNaming(mail.subject.slice(0, 80)))}
								{act(<Replace size={14} />, 'Start from another', () => setStarting('ways'))}
							</Flex>
						</Flex>
					</Box>
				</Flex>
			)}

			<PromptDialog
				open={!!instead}
				onClose={() => setInstead(null)}
				tone='warning'
				title='Start with this one instead?'
				description='It takes the place of the email you have in this campaign. You can’t get that one back, so save it as a template first if you want to keep it.'
				confirmLabel='Use this one'
				onConfirm={() => instead && use(instead.mail, instead.open, true)}
			/>
			<PromptDialog
				open={naming !== null}
				onClose={() => setNaming(null)}
				tone='default'
				title='Save as a template'
				description='A copy goes to Templates, to use again in other campaigns.'
				confirmLabel='Save'
				loading={keeping.isLoading}
				disabled={!naming?.trim()}
				onConfirm={() =>
					mail.design &&
					keep({ name: naming || '', subject: mail.subject, preview: mail.preview, design: freshCopy(mail.design) })
						.unwrap()
						.then(() => {
							ok('Saved to Templates');
							setNaming(null);
						}, failed)
				}>
				<Input size='sm' aria-label='Name' value={naming || ''} maxLength={80} placeholder='A name, like Monthly news' onChange={e => setNaming(e.target.value)} />
			</PromptDialog>
		</>
	);
};

export default EmailStep;
