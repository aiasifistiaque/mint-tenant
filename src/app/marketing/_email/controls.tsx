'use client';

import { FC, ReactNode, createContext, useContext, useEffect, useId, useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { ImagePlus } from 'lucide-react';
import { UploadModal } from '@/components/library';
import { ALIGN, IconPick, Num, Toggle } from '@/app/pdf-templates/_components/designer/controls';
import { failed } from '../_components/ui';
import { COLUMNS } from './blocks';
import { toneOf, type Look } from './draw';
import type { Align, Layout } from './types';
import { usePictures } from './pictures';
import { tidyLink } from './words';

/** The designer's small inputs (backend docs/marketing/EMAIL_SMS.md E9): a label above, the value under it. */

export { Toggle };
export const LookContext = createContext<Look | null>(null);

export const Field: FC<{ label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }> = ({ label, hint, error, children, htmlFor }) => (
	<Box>
		{label && (
			<Text as={htmlFor ? 'label' : 'div'} display='block' fontSize='12px' fontWeight='500' mb={1.5} {...({ htmlFor } as any)}>
				{label}
			</Text>
		)}
		{children}
		{(error || hint) && (
			<Text as='div' fontSize='12px' lineHeight='1.45' mt={1} color={error ? 'red.fg' : 'fg.muted'} role={error ? 'alert' : undefined}>
				{error || hint}
			</Text>
		)}
	</Box>
);

export const Words: FC<{ label: string; value?: string; onChange: (v: string | undefined) => void; placeholder?: string; hint?: ReactNode; max?: number }> = ({ label, value, onChange, placeholder, hint, max = 200 }) => {
	const id = useId();
	return (
		<Field label={label} hint={hint} htmlFor={id}>
			<Input id={id} size='sm' value={value || ''} maxLength={max} placeholder={placeholder} onChange={e => onChange(e.target.value || undefined)} />
		</Field>
	);
};

/** A web address. Only one that works is kept, so a half-typed one never gets in the way of saving. */
export const LinkField: FC<{ label?: string; value?: string; onChange: (v: string | undefined) => void; placeholder?: string; hint?: ReactNode; secure?: boolean; /** Said instead of a label there's no room for. */ name?: string }> = ({ label = 'Link', value, onChange, placeholder = 'yourshop.com/offer', hint, secure, name }) => {
	const id = useId();
	const read = (v: string) => {
		const link = tidyLink(v);
		return secure && !link?.startsWith('https://') ? undefined : link;
	};
	const [typed, setTyped] = useState(value || '');
	const [left, setLeft] = useState(false);
	useEffect(() => setTyped(was => ((read(was) || '') === (value || '') ? was : value || '')), [value]); // eslint-disable-line react-hooks/exhaustive-deps
	const wrong = left && !!typed.trim() && !read(typed);
	return (
		<Field label={label} htmlFor={id} hint={hint} error={wrong ? 'This isn’t a web address. It looks like https://yourshop.com.' : undefined}>
			<Input
				id={id}
				size='sm'
				type='url'
				aria-label={label ? undefined : name}
				value={typed}
				placeholder={placeholder}
				aria-invalid={wrong || undefined}
				onBlur={() => setLeft(true)}
				onChange={e => {
					setTyped(e.target.value);
					setLeft(false);
					onChange(read(e.target.value));
				}}
			/>
		</Field>
	);
};

const HEX = /^#[0-9a-f]{6}$/i;
const Swatch: FC<{ color: string; on: boolean; name: string; onPick: () => void }> = ({ color, on, name, onPick }) => (
	<Box
		as='button'
		title={name}
		aria-label={name}
		aria-pressed={on}
		boxSize='24px'
		borderRadius='full'
		borderWidth='1px'
		borderColor='border.emphasized'
		outline={on ? '2px solid' : undefined}
		outlineColor='blue.500'
		outlineOffset='2px'
		cursor='pointer'
		style={{ background: color }}
		onClick={onPick}
	/>
);

/** A colour: the brand's own as dots, which follow it when it changes, or any other. `shown`: the one it has now. */
export const ColorField: FC<{ label: string; value?: string; shown: string; onChange: (v: string | undefined) => void; tones?: boolean; usual?: string }> = ({ label, value, shown, onChange, tones, usual = 'As usual' }) => {
	const look = useContext(LookContext);
	const [typed, setTyped] = useState('');
	const color = (look ? toneOf(value, look) : value) || shown;
	useEffect(() => setTyped(color), [color]);
	const DOTS: [string, string][] = [
		['brand', 'Your brand colour'],
		['soft', 'A light tint of it'],
		['onBrand', 'The words on your buttons'],
	];
	return (
		<Field label={label}>
			<Flex align='center' gap={2} wrap='wrap'>
				<Box as='label' position='relative' boxSize='32px' borderRadius='md' borderWidth='1px' borderColor='border.emphasized' overflow='hidden' cursor='pointer' flexShrink={0} style={{ background: color }}>
					<input type='color' aria-label={`${label}: pick`} value={HEX.test(color) ? color : '#000000'} onChange={e => onChange(e.target.value)} style={{ opacity: 0, position: 'absolute', inset: 0, width: '100%', height: '100%', cursor: 'pointer' }} />
				</Box>
				<Input
					size='sm'
					w='92px'
					fontFamily='mono'
					fontSize='12px'
					aria-label={`${label}: colour code`}
					value={typed}
					onChange={e => {
						const v = e.target.value.trim();
						setTyped(v);
						if (HEX.test(v)) onChange(v.toLowerCase());
					}}
					onBlur={() => setTyped(color)}
				/>
				{tones && look && DOTS.map(([tone, name]) => <Swatch key={tone} color={toneOf(tone, look)!} on={value === tone} name={name} onPick={() => onChange(tone)} />)}
				{value && (
					<Button size='xs' variant='ghost' color='fg.muted' onClick={() => onChange(undefined)}>
						{usual}
					</Button>
				)}
			</Flex>
		</Field>
	);
};

export const Side: FC<{ value?: Align; usual?: Align; onChange: (v: Align) => void }> = ({ value, usual = 'left', onChange }) => (
	<Field label='Place'>
		<IconPick label='Place' value={value || usual} options={ALIGN} onChange={v => onChange(v as Align)} />
	</Field>
);

/** A size in whole px (or %); empty is the usual one. */
export const Size: FC<{ label: string; value?: number; usual: number; min: number; max: number; unit?: string; onChange: (v: number | undefined) => void }> = ({ label, value, usual, min, max, unit = 'px', onChange }) => {
	// Kept to its limits when it's left: "2" on the way to "24" is fine.
	const [typed, setTyped] = useState<number | undefined>(value);
	useEffect(() => setTyped(value), [value]);
	const set = (v?: number) => {
		setTyped(v);
		if (v === undefined || (v >= min && v <= max)) onChange(v === undefined ? undefined : Math.round(v));
	};
	return (
		<Box onBlur={() => setTyped(value)}>
			<Field label={label}>
				<Num value={typed} onChange={set} min={0} max={max} placeholder={String(usual)} unit={unit} />
			</Field>
		</Box>
	);
};

/** A picture from the media library, or a new one. */
export const PictureButton: FC<{ children: ReactNode; onPick: (url: string) => void; onPickMany?: (urls: string[]) => void; folder?: string; mark?: string; variant?: any }> = ({ children, onPick, onPickMany, folder = 'emails', mark, variant = 'outline' }) => {
	const { busy, forEmail } = usePictures();
	const take = async (got: any) => {
		const urls = (Array.isArray(got) ? got : [got]).filter((u): u is string => typeof u === 'string' && !!u);
		const fine = urls.filter(u => /^https:\/\//i.test(u));
		if (fine.length < urls.length) failed({ data: { message: 'A picture in an email needs an address that starts with https://.' } });
		if (!fine.length) return;
		// Its copy for email: the library's own format doesn't show in every mail app.
		const ready = await Promise.all((onPickMany ? fine.slice(0, 18) : fine.slice(0, 1)).map(forEmail));
		if (onPickMany) onPickMany(ready);
		else onPick(ready[0]);
	};
	return (
		<UploadModal type='edit' fileType='image' folder={folder} multiSelect={!!onPickMany} handleImage={take}>
			<Button size='xs' px={3} variant={variant} loading={busy} loadingText='Getting it ready' {...(mark && { 'data-pick': mark })}>
				<ImagePlus size={13} />
				{children}
			</Button>
		</UploadModal>
	);
};

/** The columns of a section, drawn small. */
export const LayoutPick: FC<{ value?: Layout; onPick: (l: Layout) => void; onDragStart?: (e: any, l: Layout) => void; onDragEnd?: () => void; skip?: Layout }> = ({ value, onPick, onDragStart, onDragEnd, skip }) => (
	<Flex gap={2} wrap='wrap'>
		{COLUMNS.filter(c => c.layout !== skip).map(({ layout, name }) => (
			<Flex
				key={layout}
				as='button'
				title={name}
				aria-label={name}
				aria-pressed={value === undefined ? undefined : value === layout}
				w='46px'
				h='32px'
				p='5px'
				gap='3px'
				borderWidth='1px'
				borderRadius='md'
				borderColor={value === layout ? 'fg' : 'border'}
				cursor={onDragStart ? 'grab' : 'pointer'}
				_hover={{ borderColor: 'fg.muted' }}
				{...(onDragStart && { draggable: true, onDragStart: (e: any) => onDragStart(e, layout), onDragEnd })}
				onClick={() => onPick(layout)}>
				{layout.split('-').map((n, i) => (
					<Box key={i} flex={Number(n)} bg={value === layout ? 'fg.muted' : 'bg.emphasized'} borderRadius='2px' />
				))}
			</Flex>
		))}
	</Flex>
);
