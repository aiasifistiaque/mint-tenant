'use client';

import { FC, useEffect, useState } from 'react';
import { Box, Button, Flex, Input, SegmentGroup, Skeleton, Text } from '@chakra-ui/react';
import { CircleAlert, CircleCheck, Eye, Info, Send } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader } from '@/components/library';
import { styles } from '@/components/library/config';
import { Dropdown, ErrorState } from '@/components/library/cl';
import GuideLink from '@/components/library/tenant/GuideLink';
import { useWorkspace } from '@/components/library/tenant';
import { useGetMarketingContactsQuery, usePreviewMarketingEmailMutation, useTestMarketingEmailMutation } from '@/components/library/store/services/marketingApi';
import type { EmailCheck, EmailPreview } from '@/components/library/store/services/marketingApi';
import { errorText } from '../_lib/format';
import { LinkButton, Note, label } from '../_components/ui';
import { Toggle } from './controls';
import { darkened } from './dark';
import type { Mail } from './store';

/** The email as one of the contacts gets it, what's in the way of sending it, and a test to yourself (backend docs/marketing/EMAIL_SMS.md E9, E10). */

export const Check: FC<{ c: EmailCheck; onOpen?: (block: string) => void }> = ({ c, onOpen }) => (
	<Flex gap={2} align='flex-start' fontSize='13px' lineHeight='1.5'>
		<Box mt='3px' flexShrink={0} color={c.stop ? 'orange.fg' : 'fg.muted'}>
			{c.stop ? <CircleAlert size={14} /> : <Info size={14} />}
		</Box>
		<Box>
			{c.text}{' '}
			{c.block && onOpen && (
				<Text as='button' textDecoration='underline' fontWeight='500' onClick={() => onOpen(c.block!)}>
					Show me
				</Text>
			)}
		</Box>
	</Flex>
);

const Preview: FC<{ open: boolean; onClose: () => void; mail: Mail; tested: boolean; canSetup: boolean; onBlock: (id: string) => void }> = ({ open, onClose, mail, tested, canSetup, onBlock }) => {
	const { self } = useWorkspace();
	const { data: people } = useGetMarketingContactsQuery({ limit: 50 }, { skip: !open });
	const [ask, asking] = usePreviewMarketingEmailMutation();
	const [test, testing] = useTestMarketingEmailMutation();
	const [as, setAs] = useState<'computer' | 'phone' | 'text'>('computer');
	const [dark, setDark] = useState(false);
	const [contact, setContact] = useState('');
	const [shown, setShown] = useState<EmailPreview | null>(null);
	const [typed, setTyped] = useState<string | null>(null);
	const [sent, setSent] = useState<{ ok: boolean; text: string } | null>(null);
	const parts = { doc: mail.design, subject: mail.subject, preview: mail.preview };
	const body = { ...parts, ...(contact && { contact }) };
	const load = () => ask(body).unwrap().then(setShown, () => setShown(null));
	useEffect(() => {
		if (!open) return;
		setSent(null);
		load();
	}, [open, contact]); // eslint-disable-line react-hooks/exhaustive-deps
	const to = typed ?? (self?.email || '');
	const send = async () => {
		setSent(null);
		try {
			setSent({ ok: true, text: (await test({ ...body, to: to.trim() }).unwrap()).message });
		} catch (e) {
			setSent({ ok: false, text: errorText(e) });
		}
	};
	const withEmail = (people?.doc || []).filter(c => c.email);
	const checks = shown?.checks || [];
	const stops = checks.filter(c => c.stop);
	const rest = checks.filter(c => !c.stop);
	const show = (id: string) => {
		onClose();
		onBlock(id);
	};
	return (
		<Dialog isOpen={open} onClose={onClose} size='xl' forceModal>
			<DialogHeader divider icon={<Eye size={17} strokeWidth={1.75} />} description='This is the email itself, as it will be sent.'>
				Preview
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<Flex gap={6} direction={{ base: 'column', md: 'row' }}>
					<Box flex={1} minW={0}>
						<Flex justify='space-between' align='center' gap={3} mb={3} wrap='wrap'>
							<SegmentGroup.Root size='sm' value={as} onValueChange={e => setAs(e.value as any)}>
								<SegmentGroup.Indicator />
								<SegmentGroup.Items
									items={[
										{ value: 'computer', label: 'Computer' },
										{ value: 'phone', label: 'Phone' },
										{ value: 'text', label: 'Text only' },
									]}
								/>
							</SegmentGroup.Root>
							{as !== 'text' && <Toggle label='Dark mode' checked={dark} onChange={setDark} />}
							{withEmail.length > 0 && (
								<Flex align='center' gap={2}>
									<Text fontSize='12px' color='fg.muted' whiteSpace='nowrap'>
										As it looks to
									</Text>
									<Box w='190px'>
										<Dropdown value={contact || shown?.for?._id || ''} onChange={setContact} items={withEmail.map(c => ({ value: c._id, label: c.name || c.email }))} />
									</Box>
								</Flex>
							)}
						</Flex>
						<Box borderWidth='1px' borderColor='border' borderRadius='lg' overflow='hidden' bg='white'>
							<Box px={4} py={3} borderBottomWidth='1px' borderColor='gray.200' color='gray.900'>
								<Text fontSize='14px' fontWeight='600' color='inherit' lineClamp={1}>
									{shown?.subject || mail.subject || 'No subject yet'}
								</Text>
								<Text fontSize='13px' color='gray.600' lineClamp={1}>
									{shown?.preview || mail.preview || 'No preview line yet'}
								</Text>
							</Box>
							{asking.error && !shown ? (
								<Box p={4} bg='bg'>
									<ErrorState error={asking.error} message={errorText(asking.error)} onRetry={load} />
								</Box>
							) : !shown ? (
								<Skeleton h='440px' />
							) : as === 'text' ? (
								<Text as='pre' h={{ base: '380px', md: '460px' }} overflowY='auto' p={4} fontSize='13px' lineHeight='1.6' fontFamily='mono' whiteSpace='pre-wrap' color='gray.900' tabIndex={0}>
									{shown.text}
								</Text>
							) : (
								<iframe title='The email' srcDoc={dark ? darkened(shown.html) : shown.html} sandbox='' style={{ display: 'block', border: 0, height: 460, width: as === 'phone' ? 375 : '100%', maxWidth: '100%', margin: '0 auto', background: dark ? '#111' : '#fff' }} />
							)}
						</Box>
						{dark && as !== 'text' && (
							<Text fontSize='12px' color='fg.muted' mt={2} lineHeight='1.5'>
								Mail apps each do this their own way, and many leave your email as it is. This is the strongest of them.
							</Text>
						)}
					</Box>
					<Flex direction='column' gap={5} w={{ base: 'full', md: '270px' }} flexShrink={0}>
						<Box>
							<Flex justify='space-between' align='center' mb={2}>
								<Text fontSize='13px' fontWeight='600'>
									{stops.length ? 'To do before you send' : 'Checks'}
								</Text>
								<GuideLink section='marketing-email-preview' />
							</Flex>
							<Flex direction='column' gap={2.5} data-testid='checks'>
								{shown && !checks.length && (
									<Flex gap={2} align='center' fontSize='13px'>
										<Box color='green.fg'>
											<CircleCheck size={15} />
										</Box>
										Everything looks right.
									</Flex>
								)}
								{stops.map((c, i) => (
									<Check key={`s${i}`} c={c} onOpen={show} />
								))}
								{rest.length > 0 && stops.length > 0 && (
									<Text fontSize='13px' fontWeight='600' mt={2}>
										Worth a look
									</Text>
								)}
								{rest.map((c, i) => (
									<Check key={`r${i}`} c={c} onOpen={show} />
								))}
							</Flex>
						</Box>
						<Box>
							<Text as='label' {...label} display='block' {...({ htmlFor: 'e-test' } as any)}>
								Send yourself a test
							</Text>
							{tested ? (
								<Flex gap={2}>
									<Input id='e-test' size='sm' type='email' value={to} placeholder='you@example.com' onChange={e => setTyped(e.target.value)} />
									<Button size='sm' px={3} variant='outline' loading={testing.isLoading} disabled={!to.trim()} onClick={send}>
										<Send size={13} />
										Send
									</Button>
								</Flex>
							) : (
								<Note tone='warning' action={canSetup ? <LinkButton href='/marketing/settings' size='xs' variant='outline'>Open Settings</LinkButton> : undefined}>
									Your email account has to be tested first, in Marketing settings.
								</Note>
							)}
							{sent && (
								<Box mt={2}>
									<Note tone={sent.ok ? 'success' : 'error'}>{sent.text}</Note>
								</Box>
							)}
						</Box>
					</Flex>
				</Flex>
			</DialogBody>
			<DialogFooter>
				<Button {...(styles.MODAL_BUTTON as any)} onClick={onClose}>
					Back to the design
				</Button>
			</DialogFooter>
		</Dialog>
	);
};

export default Preview;
