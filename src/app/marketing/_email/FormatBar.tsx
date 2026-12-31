'use client';

import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, IconButton, Input, Menu, Portal, Text } from '@chakra-ui/react';
import { Bold, ChevronDown, Italic, Link2, List, ListOrdered, Palette, Underline, UserRound } from 'lucide-react';
import { Dialog, DialogBody, DialogCloseButton, DialogFooter, DialogHeader, DiscardButton } from '@/components/library';
import { styles } from '@/components/library/config';
import { LinkField } from './controls';
import type { Look } from './draw';
import { chipOf, chipParts, type Detail } from './words';

/** Bold, links, a person's name…: for the words being typed on the email. The buttons never take the cursor out of them. */

const COMMANDS: [string, string, ReactNode][] = [
	['bold', 'Bold', <Bold key='b' size={15} />],
	['italic', 'Italic', <Italic key='i' size={15} />],
	['underline', 'Underline', <Underline key='u' size={15} />],
	['insertUnorderedList', 'Bullets', <List key='l' size={15} />],
	['insertOrderedList', 'Numbers', <ListOrdered key='n' size={15} />],
];

export const NameMenu: FC<{ details: Detail[]; onPick: (d: Detail) => void; name?: string; children?: ReactNode }> = ({ details, onPick, name, children }) => (
	<Menu.Root>
		<Menu.Trigger asChild>
			<Button size='xs' px={2} variant='ghost' aria-label={name} onMouseDown={e => e.preventDefault()}>
				<UserRound size={14} />
				{children || 'Add their name'}
				<ChevronDown size={12} />
			</Button>
		</Menu.Trigger>
		<Portal>
			<Menu.Positioner zIndex='popover'>
				<Menu.Content>
					{details.map(d => (
						<Menu.Item key={d.key} value={d.key} onClick={() => onPick(d)}>
							{d.label}
						</Menu.Item>
					))}
				</Menu.Content>
			</Menu.Positioner>
		</Portal>
	</Menu.Root>
);

/** What's written when a contact has no name: in the words' own language. */
export const otherwiseFor = (key: string, around: string) => (key === 'firstName' || key === 'name' ? (/[\u0980-\u09ff]/.test(around) ? 'প্রিয় গ্রাহক' : 'there') : '');

const FormatBar: FC<{
	frame: Document | null;
	/** The block whose words are typed; rich: with bold, links and lists. */
	block: string | null;
	rich: boolean;
	chip: HTMLElement | null;
	look: Look;
	details: Detail[];
}> = ({ frame, block, rich, chip, look, details }) => {
	const [on, setOn] = useState<Record<string, boolean>>({});
	const [link, setLink] = useState<{ value: string; has: boolean } | null>(null);
	const [otherwise, setOtherwise] = useState('');
	useEffect(() => setOtherwise(chip ? chipParts(chip.dataset.tag || '').otherwise : ''), [chip]);
	/** Where the cursor was in the words: a menu or a window of the panel takes it away. */
	const place = useRef<Range | null>(null);
	useEffect(() => {
		if (!frame) return;
		const keep = () => {
			const at = frame.getSelection();
			const n = at?.rangeCount ? at.anchorNode : null;
			const el = n && (n.nodeType === 1 ? (n as HTMLElement) : n.parentElement);
			if (el?.closest('[data-edit]')) place.current = at!.getRangeAt(0).cloneRange();
		};
		frame.addEventListener('selectionchange', keep);
		return () => frame.removeEventListener('selectionchange', keep);
	}, [frame]);
	useEffect(() => {
		if (!frame || !rich) return setOn({});
		const look = () => {
			const next = Object.fromEntries(COMMANDS.map(([c]) => [c, frame.queryCommandState(c)]));
			setOn(was => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
		};
		look();
		frame.addEventListener('selectionchange', look);
		return () => frame.removeEventListener('selectionchange', look);
	}, [frame, rich, block]);

	const words = () => (block && frame?.querySelector<HTMLElement>(`[data-block="${block}"] [data-edit]`)) || null;
	/** In the words, where the cursor was, else at their end. */
	const back = () => {
		const el = words();
		if (!el || !frame) return null;
		const was = place.current?.cloneRange();
		frame.defaultView?.focus();
		if (frame.activeElement !== el) el.focus();
		const at = frame.getSelection();
		if (was && el.contains(was.startContainer) && el.contains(was.endContainer)) {
			at?.removeAllRanges();
			at?.addRange(was);
		} else {
			at?.selectAllChildren(el);
			at?.collapseToEnd();
		}
		return el;
	};
	const run = (command: string, value?: string) => {
		if (!back() || !frame) return;
		// Bold is a tag, not a style; a colour can only be a style.
		frame.execCommand('styleWithCSS', false, String(command === 'foreColor'));
		frame.execCommand(command, false, value);
	};
	const linkAt = () => {
		const n = place.current?.startContainer;
		const el = n && (n.nodeType === 1 ? (n as HTMLElement) : n.parentElement);
		return el?.closest<HTMLAnchorElement>('[data-edit] a') || null;
	};
	const saveLink = (href?: string) => {
		setLink(null);
		// After the dialog has given the focus back.
		setTimeout(() => {
			if (!back() || !frame) return;
			const at = frame.getSelection();
			const a = linkAt();
			if (a) at?.selectAllChildren(a);
			if (!href) run('unlink');
			else if (at?.isCollapsed) run('insertHTML', `<a href="${href.replace(/"/g, '%22')}">${href.replace(/^(https?:\/\/|mailto:)|\/$/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a>`);
			else run('createLink', href);
		}, 80);
	};
	const addName = (d: Detail) =>
		setTimeout(() => {
			const el = back();
			const at = frame?.getSelection();
			if (!el || !frame || !at?.rangeCount) return;
			const range = at.getRangeAt(0);
			range.deleteContents();
			// By hand: the browser's own command puts it on a new line when it's at the end of one. Behind it goes a space too
			// small to see, for the cursor to stand in.
			const after = frame.createTextNode('\u200b');
			range.insertNode(after);
			range.insertNode(chipOf(frame, d.key, otherwiseFor(d.key, el.textContent || ''), d.label));
			at.collapse(after, 1);
			el.dispatchEvent(new Event('input', { bubbles: true }));
		}, 80);

	if (chip && block)
		return (
			<Flex align='center' gap={2} minH='32px'>
				<Text fontSize='12px' whiteSpace='nowrap'>
					{chip.textContent}: when we don’t know it, write
				</Text>
				<Input
					size='xs'
					w='160px'
					aria-label='When we don’t know it, write'
					value={otherwise}
					maxLength={60}
					placeholder='nothing'
					onChange={e => {
						const v = e.target.value.replace(/[{}|<>]/g, '');
						setOtherwise(v);
						const { key } = chipParts(chip.dataset.tag || '');
						chip.dataset.tag = `{{${key}${v ? `|${v}` : ''}}}`;
						chip.closest('[data-edit]')?.dispatchEvent(new Event('input', { bubbles: true }));
					}}
				/>
			</Flex>
		);

	return (
		<Flex align='center' gap={0.5} wrap='wrap' minH='32px' role='toolbar' aria-label='Words'>
			{!block ? (
				<Text fontSize='12px' color='fg.muted'>
					Click any words to change them.<Box as='span' fontSize='inherit' color='inherit' hideBelow='md'> Drag blocks to move them.</Box>
				</Text>
			) : (
				<>
					{rich && (
						<>
							{COMMANDS.map(([c, name, icon]) => (
								<IconButton key={c} size='xs' variant='ghost' aria-label={name} title={name} aria-pressed={!!on[c]} bg={on[c] ? 'bg.emphasized' : undefined} onMouseDown={e => e.preventDefault()} onClick={() => run(c)}>
									{icon}
								</IconButton>
							))}
							<IconButton
								size='xs'
								variant='ghost'
								aria-label='Link'
								title='Link'
								onMouseDown={e => e.preventDefault()}
								onClick={() => {
									const a = linkAt();
									setLink({ value: a?.getAttribute('href') || '', has: !!a });
								}}>
								<Link2 size={15} />
							</IconButton>
							<Menu.Root>
								<Menu.Trigger asChild>
									<IconButton size='xs' variant='ghost' aria-label='Colour of the words' title='Colour of the words' onMouseDown={e => e.preventDefault()}>
										<Palette size={15} />
									</IconButton>
								</Menu.Trigger>
								<Portal>
									<Menu.Positioner zIndex='popover'>
										<Menu.Content minW='150px'>
											{(
												[
													[look.text, 'As the rest'],
													[look.button, 'Your brand'],
													['#dc2626', 'Red'],
													['#15803d', 'Green'],
													['#1d4ed8', 'Blue'],
													['#6b7280', 'Grey'],
												] as const
											).map(([color, name]) => (
												<Menu.Item key={name} value={name} onClick={() => setTimeout(() => run('foreColor', color), 80)}>
													<Box boxSize='14px' borderRadius='full' borderWidth='1px' borderColor='border' style={{ background: color }} />
													{name}
												</Menu.Item>
											))}
										</Menu.Content>
									</Menu.Positioner>
								</Portal>
							</Menu.Root>
						</>
					)}
					<NameMenu details={details} onPick={addName} />
				</>
			)}
			<Dialog isOpen={!!link} onClose={() => setLink(null)} size='sm' forceModal>
				<LinkForm value={link?.value || ''} has={!!link?.has} onCancel={() => setLink(null)} onSave={saveLink} />
			</Dialog>
		</Flex>
	);
};

const LinkForm: FC<{ value: string; has: boolean; onCancel: () => void; onSave: (href?: string) => void }> = ({ value, has, onCancel, onSave }) => {
	const [href, setHref] = useState<string | undefined>(value || undefined);
	return (
		<>
			<DialogHeader divider icon={<Link2 size={17} strokeWidth={1.75} />} description='Where people go when they click these words.'>
				Link
			</DialogHeader>
			<DialogCloseButton />
			<DialogBody>
				<LinkField label='Web address or email address' value={href} onChange={setHref} />
			</DialogBody>
			<DialogFooter>
				{has ? <DiscardButton onClick={() => onSave()}>Remove the link</DiscardButton> : <DiscardButton onClick={onCancel}>Cancel</DiscardButton>}
				<Button {...(styles.MODAL_BUTTON as any)} disabled={!href} onClick={() => onSave(href)}>
					Save link
				</Button>
			</DialogFooter>
		</>
	);
};

export default FormatBar;
