'use client';

import { FC, useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Popover, Portal, Progress, Text } from '@chakra-ui/react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import GuideLink from '@/components/library/tenant/GuideLink';
import { usePreviewMarketingEmailMutation } from '@/components/library/store/services/marketingApi';
import type { EmailCheck } from '@/components/library/store/services/marketingApi';
import { Check } from './Preview';
import type { Mail } from './store';

/** What's left to do before it can be sent, and how heavy it is, counted while they work (backend docs/marketing/EMAIL_SMS.md §23). */

const WAIT_MS = 1800;
/** Gmail cuts an email here. */
const MOST = 102 * 1024;

export const useHealth = (mail: Mail, on: boolean) => {
	const [ask] = usePreviewMarketingEmailMutation();
	const [health, setHealth] = useState<{ checks: EmailCheck[]; bytes: number } | null>(null);
	const turn = useRef(0);
	const look = useCallback(
		async (m: Mail) => {
			const mine = ++turn.current;
			try {
				const { checks, bytes } = await ask({ doc: m.design, subject: m.subject, preview: m.preview }).unwrap();
				if (mine === turn.current) setHealth({ checks, bytes });
			} catch {
				// Kept as it was: saving says what's wrong.
			}
		},
		[ask]
	);
	const first = useRef(true);
	useEffect(() => {
		if (!on) return;
		const t = setTimeout(() => look(mail), first.current ? 0 : WAIT_MS);
		first.current = false;
		return () => clearTimeout(t);
	}, [mail, on, look]);
	return health;
};

const Health: FC<{ health: ReturnType<typeof useHealth>; onBlock: (id: string) => void; /** Makes copies of the pictures Outlook can't show. */ onFixPictures: () => void; fixing: boolean }> = ({ health, onBlock, onFixPictures, fixing }) => {
	const [open, setOpen] = useState(false);
	const checks = health?.checks || [];
	const stops = checks.filter(c => c.stop);
	const rest = checks.filter(c => !c.stop);
	const share = health ? Math.min(100, (health.bytes / MOST) * 100) : 0;
	const list = (some: EmailCheck[]) =>
		some.map((c, i) => (
			<Box key={`${c.code}${i}`}>
				<Check
					c={c}
					onOpen={id => {
						setOpen(false);
						onBlock(id);
					}}
				/>
				{c.code === 'webp' && (
					<Button size='xs' px={3} mt={1.5} ml='22px' variant='outline' loading={fixing} onClick={onFixPictures}>
						Make the copies
					</Button>
				)}
			</Box>
		));
	return (
		<Popover.Root open={open} onOpenChange={e => setOpen(e.open)} positioning={{ placement: 'bottom-end' }}>
			<Popover.Trigger asChild>
				<Button size='xs' px={2.5} variant='ghost' data-testid='health' color={stops.length ? 'orange.fg' : health ? 'green.fg' : 'fg.muted'} aria-label={stops.length ? `${stops.length} to do before you send` : 'Ready to send'}>
					{stops.length ? <CircleAlert size={14} /> : <CircleCheck size={14} />}
					<Box as='span' display={{ base: 'none', md: 'inline' }} color='inherit' fontSize='inherit'>
						{!health ? 'Checking…' : stops.length ? `${stops.length} to do` : rest.length ? 'Ready, with tips' : 'Ready'}
					</Box>
				</Button>
			</Popover.Trigger>
			<Portal>
				<Popover.Positioner>
					<Popover.Content w='340px' maxH='70vh' overflowY='auto'>
						<Popover.Body p={4}>
							<Flex direction='column' gap={2.5}>
								<Flex justify='space-between' align='center'>
									<Text fontSize='13px' fontWeight='600'>
										{stops.length ? 'To do before you send' : 'Nothing is in the way of sending it'}
									</Text>
									<GuideLink section='marketing-designer-checks' />
								</Flex>
								{list(stops)}
								{rest.length > 0 && (
									<Text fontSize='13px' fontWeight='600' mt={2}>
										Worth a look
									</Text>
								)}
								{list(rest)}
								{health && (
									<Box borderTopWidth='1px' borderColor='border.muted' pt={3} mt={1}>
										<Flex justify='space-between' fontSize='12px' mb={1.5}>
											<Text fontSize='inherit'>Size</Text>
											<Text fontSize='inherit' color='fg.muted'>
												{Math.max(1, Math.round(health.bytes / 1024))} KB of 102
											</Text>
										</Flex>
										<Progress.Root value={share} size='xs' aria-label='Size of the email'>
											<Progress.Track>
												<Progress.Range bg={share > 95 ? 'red.500' : share > 75 ? 'orange.500' : 'green.500'} />
											</Progress.Track>
										</Progress.Root>
										<Text fontSize='12px' color='fg.muted' mt={1.5} lineHeight='1.5'>
											Gmail cuts off emails over 102 KB. Pictures don’t count: they’re loaded from the web.
										</Text>
									</Box>
								)}
							</Flex>
						</Popover.Body>
					</Popover.Content>
				</Popover.Positioner>
			</Portal>
		</Popover.Root>
	);
};

export default Health;
