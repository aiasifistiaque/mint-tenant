'use client';

import { FC, ReactNode, useContext, useState } from 'react';
import NextLink from 'next/link';
import { Box, Button, Flex, IconButton, Image, Input, Link, Text, Textarea } from '@chakra-ui/react';
import { ArrowDown, ArrowUp, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Dropdown } from '@/components/library/cl';
import { projectHref } from '@/components/library/config/lib/constants/panel';
import { useGetEmailProductsQuery } from '@/components/library/store/services/marketingApi';
import { ColorField, Field, LayoutPick, LinkField, LookContext, PictureButton, Side, Size, Toggle, Words } from './controls';
import { frameOf, paddingOf, whyOf } from './draw';
import ProductPicker from './ProductPicker';
import { FONTS, type Block, type Brand, type EmailSettings, type Layout, type Picture, type Product, type Row } from './types';

/** The panel beside the email: what's picked, or the look of the whole when nothing is (backend docs/marketing/EMAIL_SMS.md E9). */

const Group: FC<{ title?: string; children: ReactNode }> = ({ title, children }) => (
	<Flex direction='column' gap={4} py={4} borderTopWidth='1px' borderColor='border.muted' _first={{ borderTopWidth: 0, pt: 0 }}>
		{title && (
			<Text fontSize='13px' fontWeight='600'>
				{title}
			</Text>
		)}
		{children}
	</Flex>
);
const Pair: FC<{ children: ReactNode }> = ({ children }) => (
	<Box display='grid' gridTemplateColumns='1fr 1fr' gap={3}>
		{children}
	</Box>
);
const Pick: FC<{ label: string; value: any; options: [any, string][]; onChange: (v: string) => void }> = ({ label, value, options, onChange }) => <Field label={label}><Dropdown value={String(value)} onChange={onChange} items={options.map(([v, l]) => ({ value: String(v), label: l }))} /></Field>;

const moved = <T,>(list: T[], i: number, by: number) => {
	const next = [...list];
	[next[i], next[i + by]] = [next[i + by], next[i]];
	return next;
};

/** One thing of a list: its picture, and move, open and remove. */
const Item: FC<{ i: number; of: number; image?: string; title: string; open: boolean; onOpen: () => void; onMove: (by: number) => void; onRemove: () => void; children: ReactNode }> = ({ i, of, image, title, open, onOpen, onMove, onRemove, children }) => (
	<Box borderWidth='1px' borderColor='border' borderRadius='md'>
		<Flex align='center' gap={2} p={1.5}>
			{image ? <Image src={image} alt='' boxSize='32px' objectFit='cover' borderRadius='sm' flexShrink={0} /> : <Box boxSize='32px' bg='bg.muted' borderRadius='sm' flexShrink={0} />}
			<Text as='button' flex={1} minW={0} fontSize='12.5px' textAlign='left' lineClamp={1} aria-expanded={open} onClick={onOpen} _hover={{ textDecoration: 'underline' }}>
				{title}
			</Text>
			<IconButton size='2xs' variant='ghost' aria-label={`Move ${title} up`} disabled={!i} onClick={() => onMove(-1)}>
				<ArrowUp size={12} />
			</IconButton>
			<IconButton size='2xs' variant='ghost' aria-label={`Move ${title} down`} disabled={i === of - 1} onClick={() => onMove(1)}>
				<ArrowDown size={12} />
			</IconButton>
			<IconButton size='2xs' variant='ghost' aria-label={`Remove ${title}`} onClick={onRemove}>
				<X size={12} />
			</IconButton>
		</Flex>
		{open && (
			<Flex direction='column' gap={3} p={3} borderTopWidth='1px' borderColor='border.muted'>
				{children}
			</Flex>
		)}
	</Box>
);

const Products: FC<{ block: Extract<Block, { type: 'products' }>; set: Set }> = ({ block, set }) => {
	const [picking, setPicking] = useState(false);
	const [open, setOpen] = useState(-1);
	const { data } = useGetEmailProductsQuery('');
	const items = block.items;
	const put = (i: number, patch: Partial<Product>) => set({ items: items.map((p, n) => (n === i ? { ...p, ...patch } : p)) }, 'items');
	return (
		<Group>
			<Flex gap={2} wrap='wrap'>
				{data?.store && (
					<Button size='xs' px={3} disabled={items.length >= 12} onClick={() => setPicking(true)}>
						<ShoppingBag size={13} />
						Choose from your store
					</Button>
				)}
				<Button
					size='xs'
					px={3}
					variant='outline'
					disabled={items.length >= 12}
					onClick={() => {
						set({ items: [...items, { title: '' }] });
						setOpen(items.length);
					}}>
					<Plus size={13} />
					Add by hand
				</Button>
			</Flex>
			{items.length > 0 && (
				<Flex direction='column' gap={2}>
					{items.map((p, i) => (
						<Item key={i} i={i} of={items.length} image={p.image} title={p.title || 'New product'} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} onMove={by => set({ items: moved(items, i, by) })} onRemove={() => set({ items: items.filter((_, n) => n !== i) })}>
							<PictureButton onPick={image => put(i, { image })}>{p.image ? 'Change picture' : 'Choose a picture'}</PictureButton>
							<Words label='Name' value={p.title} onChange={v => put(i, { title: v || '' })} />
							<Pair>
								<Words label='Price' value={p.price} placeholder='৳420' max={40} onChange={v => put(i, { price: v })} />
								<Words label='Old price' value={p.was} placeholder='৳500' max={40} onChange={v => put(i, { was: v })} />
							</Pair>
							<LinkField value={p.href} onChange={href => put(i, { href })} />
						</Item>
					))}
				</Flex>
			)}
			<Pick label='In a row' value={block.columns || 2} options={[[1, 'One, picture beside the words'], [2, 'Two'], [3, 'Three']]} onChange={v => set({ columns: Number(v) as any })} />
			<Words label='Button under each' value={block.button} placeholder='No button' max={60} hint='Shows on products that have a link.' onChange={button => set({ button }, 'button')} />
			<Side value={block.align} usual={(block.columns || 2) > 1 ? 'center' : 'left'} onChange={align => set({ align })} />
			<ProductPicker open={picking} room={12 - items.length} onClose={() => setPicking(false)} onPick={more => set({ items: [...items, ...more] })} />
		</Group>
	);
};

const Gallery: FC<{ block: Extract<Block, { type: 'gallery' }>; set: Set }> = ({ block, set }) => {
	const [open, setOpen] = useState(-1);
	const images = block.images;
	const put = (i: number, patch: Partial<Picture>) => set({ images: images.map((p, n) => (n === i ? { ...p, ...patch } : p)) }, 'images');
	return (
		<Group>
			<PictureButton mark={block.id} onPick={() => undefined} onPickMany={urls => set({ images: [...images, ...urls.map(src => ({ src, alt: '' }))].slice(0, 18) })}>
				Add pictures
			</PictureButton>
			{images.map((p, i) => (
				<Item key={i} i={i} of={images.length} image={p.src} title={p.alt || `Picture ${i + 1}`} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} onMove={by => set({ images: moved(images, i, by) })} onRemove={() => set({ images: images.filter((_, n) => n !== i) })}>
					<Words label='What it shows' value={p.alt} max={300} onChange={v => put(i, { alt: v || '' })} />
					<LinkField value={p.href} onChange={href => put(i, { href })} />
				</Item>
			))}
			<Pick label='In a row' value={block.columns || 3} options={[[2, 'Two'], [3, 'Three']]} onChange={v => set({ columns: Number(v) as any })} />
		</Group>
	);
};

export const SocialLinks: FC<{ links: { name: string; url: string }[]; onChange: (links: { name: string; url: string }[]) => void }> = ({ links, onChange }) => (
	<Flex direction='column' gap={3}>
		{links.map((l, i) => (
			<Flex key={i} gap={2} align='flex-start'>
				<Input size='sm' w='38%' aria-label={`Page ${i + 1}: name`} placeholder='Facebook' maxLength={40} value={l.name} onChange={e => onChange(links.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} />
				<Box flex={1}>
					<LinkField label='' name={`Page ${i + 1}: link`} value={l.url} placeholder='facebook.com/yourpage' onChange={url => onChange(links.map((x, n) => (n === i ? { ...x, url: url || '' } : x)))} />
				</Box>
				<IconButton size='xs' mt={0.5} variant='ghost' aria-label={`Remove ${l.name || 'this page'}`} onClick={() => onChange(links.filter((_, n) => n !== i))}>
					<X size={13} />
				</IconButton>
			</Flex>
		))}
		<Button size='xs' px={3} variant='outline' alignSelf='flex-start' disabled={links.length >= 10} onClick={() => onChange([...links, { name: '', url: '' }])}>
			<Plus size={13} />
			Add a page
		</Button>
	</Flex>
);

/** A footer's own words as plain lines; the design keeps them as paragraphs. */
const plainOfHtml = (html = '') => html.replace(/<br>/g, '\n').replace(/<\/p>\s*<p>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const htmlOfPlain = (text: string) => text.split(/\n\n/).map(p => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</p>`).join('');

/** `key`: typing in one field is one step to undo. */
type Set = (patch: Record<string, any>, key?: string) => void;

const Own: FC<{ b: Block; set: Set; brand: Brand }> = ({ b, set, brand }) => {
	const look = useContext(LookContext)!;
	switch (b.type) {
		case 'heading':
			return (
				<Group>
					<Pick label='Size' value={b.level || 2} options={[[1, 'Large'], [2, 'Medium'], [3, 'Small']]} onChange={v => set({ level: Number(v) })} />
					<Side value={b.align} onChange={align => set({ align })} />
					<ColorField label='Colour' tones value={b.color} shown={look.heading} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'text':
			return (
				<Group>
					<Size label='Letter size' value={b.size} usual={15} min={11} max={28} onChange={size => set({ size }, 'size')} />
					<Side value={b.align} onChange={align => set({ align })} />
					<ColorField label='Colour' tones value={b.color} shown={look.text} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'image':
			return (
				<Group>
					{b.src && <Image src={b.src} alt='' maxH='140px' objectFit='contain' borderRadius='md' bg='bg.muted' />}
					<PictureButton mark={b.id} variant={b.src ? 'outline' : 'solid'} onPick={src => set({ src })}>
						{b.src ? 'Change picture' : 'Choose a picture'}
					</PictureButton>
					<Words label='What it shows' value={b.alt} max={300} placeholder='Green tea in a glass cup' hint='Read out to people who can’t see it, and shown when pictures are off.' onChange={v => set({ alt: v || '' }, 'alt')} />
					<LinkField label='Opens' value={b.href} hint='Where a click on it goes. You can leave it empty.' onChange={href => set({ href }, 'href')} />
					<Pair>
						<Size label='Width' value={b.width} usual={100} min={5} max={100} unit='%' onChange={width => set({ width }, 'width')} />
						<Size label='Round corners' value={b.radius} usual={0} min={0} max={60} onChange={radius => set({ radius }, 'radius')} />
					</Pair>
					{!!b.width && b.width < 100 && <Side value={b.align} usual='center' onChange={align => set({ align })} />}
				</Group>
			);
		case 'button':
			return (
				<Group>
					<LinkField label='Opens' value={b.href} onChange={href => set({ href }, 'href')} />
					<Side value={b.align} usual='center' onChange={align => set({ align })} />
					<Toggle label='As wide as the email' checked={!!b.wide} onChange={wide => set({ wide: wide || undefined })} />
					<ColorField label='Button' tones value={b.background} shown={look.button} onChange={background => set({ background }, 'background')} />
					<ColorField label='Its words' tones value={b.color} shown={look.buttonText} onChange={color => set({ color }, 'color')} />
					<Size label='Round corners' value={b.radius} usual={look.radius} min={0} max={60} onChange={radius => set({ radius }, 'radius')} />
				</Group>
			);
		case 'divider':
			return (
				<Group>
					<Size label='Thickness' value={b.thickness} usual={1} min={1} max={12} onChange={thickness => set({ thickness }, 'thickness')} />
					<ColorField label='Colour' tones value={b.color} shown='#e5e7eb' onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'space':
			return (
				<Group>
					<Size label='Height' value={b.height} usual={24} min={4} max={200} onChange={height => set({ height: height || 24 }, 'height')} />
				</Group>
			);
		case 'video':
			return (
				<Group>
					<LinkField label='The video’s link' value={b.href} placeholder='youtube.com/watch?v=…' hint='Emails can’t play films, so people open it from here. YouTube’s own picture is used unless you choose one.' onChange={href => set({ href }, 'href')} />
					<PictureButton mark={b.id} onPick={picture => set({ picture })}>
						{b.picture ? 'Change picture' : 'Choose a picture'}
					</PictureButton>
					{b.picture && (
						<Button size='xs' variant='ghost' alignSelf='flex-start' onClick={() => set({ picture: undefined })}>
							Remove the picture
						</Button>
					)}
					<Words label='Words under it' value={b.label} placeholder='Watch the video' max={120} onChange={label => set({ label }, 'label')} />
				</Group>
			);
		case 'gallery':
			return <Gallery block={b} set={set} />;
		case 'quote':
			return (
				<Group>
					<Words label='Who said it' value={b.by} placeholder='Rahima, Dhaka' onChange={by => set({ by }, 'by')} />
					<Side value={b.align} onChange={align => set({ align })} />
				</Group>
			);
		case 'social':
			return (
				<Group>
					<SocialLinks links={b.links} onChange={links => set({ links }, 'links')} />
					{!b.links.length && !!brand.social?.length && (
						<Button size='xs' variant='outline' alignSelf='flex-start' onClick={() => set({ links: brand.social })}>
							Use your brand’s pages
						</Button>
					)}
					<Side value={b.align} usual='center' onChange={align => set({ align })} />
				</Group>
			);
		case 'products':
			return <Products block={b} set={set} />;
		case 'coupon':
			return (
				<Group>
					<Words label='Code' value={b.code} placeholder='TEA20' max={60} hint='Make sure this code works in your shop.' onChange={v => set({ code: v || '' }, 'code')} />
					<Words label='Words above it' value={b.text} placeholder='20% off everything' max={300} onChange={text => set({ text }, 'text')} />
					<Words label='Words under it' value={b.note} placeholder='Works until Friday' max={300} onChange={note => set({ note }, 'note')} />
					<ColorField label='Colour' tones value={b.color} shown={look.button} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'header':
			return (
				<Group>
					{(b.logo || brand.logo) && <Toggle label='Show the logo' checked={!b.hideLogo} onChange={on => set({ hideLogo: on ? undefined : true })} />}
					{!b.hideLogo && (
						<Flex gap={2} wrap='wrap'>
							<PictureButton mark={b.id} folder='logos' onPick={logo => set({ logo })}>
								{b.logo || brand.logo ? 'Another logo' : 'Choose a logo'}
							</PictureButton>
							{b.logo && (
								<Button size='xs' variant='ghost' onClick={() => set({ logo: undefined })}>
									Use the brand’s
								</Button>
							)}
						</Flex>
					)}
					<Words label='Words' value={b.title} placeholder={(b.logo || brand.logo) && !b.hideLogo ? 'None beside the logo' : brand.name} onChange={title => set({ title }, 'title')} />
					<Size label='Logo height' value={b.logoHeight} usual={brand.logoHeight} min={16} max={160} onChange={logoHeight => set({ logoHeight }, 'logoHeight')} />
					<Side value={b.align} onChange={align => set({ align })} />
					<ColorField label='Background' tones value={b.background} shown={look.header} onChange={background => set({ background }, 'background')} />
					<ColorField label='Words’ colour' tones value={b.color} shown={look.headerText} onChange={color => set({ color }, 'color')} />
				</Group>
			);
		case 'footer':
			return (
				<Group>
					<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
						Your business’s name, its address and the unsubscribe link are always here. The law asks for them, and so do Gmail and Outlook.
					</Text>
					<Field label='Your own words above them'>
						<Textarea size='sm' rows={3} aria-label='Your own words above them' value={plainOfHtml(b.html)} onChange={e => set({ html: e.target.value ? htmlOfPlain(e.target.value) : undefined }, 'html')} />
					</Field>
					<Words label='Why they get it' value={b.why} placeholder={brand.why || whyOf(brand)} max={300} onChange={why => set({ why }, 'why')} />
					<Words label='Words of the unsubscribe link' value={b.unsubscribe} placeholder={brand.unsubscribe || 'Unsubscribe'} max={60} onChange={unsubscribe => set({ unsubscribe }, 'unsubscribe')} />
					<Side value={b.align} usual='center' onChange={align => set({ align })} />
				</Group>
			);
	}
};

const Around: FC<{ value?: [number, number]; usual: [number, number]; onChange: (v: [number, number] | undefined) => void }> = ({ value, usual, onChange }) => {
	const set = (i: 0 | 1) => (n?: number) => {
		const next = [...(value || usual)] as [number, number];
		next[i] = n ?? usual[i];
		onChange(next[0] === usual[0] && next[1] === usual[1] ? undefined : next);
	};
	return (
		<Pair>
			<Size label='Space above and below' value={value?.[0]} usual={usual[0]} min={0} max={80} onChange={set(0)} />
			<Size label='Space at the sides' value={value?.[1]} usual={usual[1]} min={0} max={80} onChange={set(1)} />
		</Pair>
	);
};

export const BlockSettings: FC<{ block: Block; brand: Brand; set: Set }> = ({ block, brand, set }) => (
	<>
		<Own b={block} set={set} brand={brand} />
		{block.type !== 'space' && (
			<Group>
				<Around value={block.padding} usual={paddingOf({ ...block, padding: undefined })} onChange={padding => set({ padding }, 'padding')} />
			</Group>
		)}
	</>
);

export const RowSettings: FC<{ row: Row; set: Set; onLayout: (l: Layout) => void }> = ({ row, set, onLayout }) => {
	const look = useContext(LookContext)!;
	const usual = frameOf({ ...row, padding: undefined }, look);
	return (
		<>
			<Group>
				<Field label='Columns' hint='On a phone they go under each other.'>
					<LayoutPick value={row.layout} onPick={onLayout} />
				</Field>
				{row.layout !== '1' && <Toggle label='Line them up in the middle' checked={!!row.middle} onChange={middle => set({ middle: middle || undefined })} />}
			</Group>
			<Group>
				<ColorField label='Background' tones value={row.background} shown={look.card} usual='None' onChange={background => set({ background }, 'background')} />
				<Text fontSize='12px' color='fg.muted' lineHeight='1.5' mt={-2}>
					Words change to a colour that can be read on it, unless you chose their colour.
				</Text>
			</Group>
			<Group>
				<Around value={row.padding} usual={[usual.down, usual.side]} onChange={padding => set({ padding }, 'padding')} />
			</Group>
		</>
	);
};

const COLORS: [keyof EmailSettings, string][] = [
	['button', 'Buttons'],
	['buttonText', 'Words on buttons'],
	['heading', 'Headings'],
	['text', 'Words'],
	['link', 'Links'],
	['card', 'Email background'],
	['page', 'Around the email'],
];

/** The whole email's look: the brand's, with what this one changes. */
export const LookSettings: FC<{ settings: EmailSettings; brand: Brand; set: Set }> = ({ settings, brand, set }) => (
	<>
		<Group>
			<Text fontSize='12px' color='fg.muted' lineHeight='1.5'>
				This email has your brand’s look. What you change here is for this email only.{' '}
				<Link asChild textDecoration='underline'>
					<NextLink href={projectHref('/marketing/templates?tab=brand')}>Change it for every email</NextLink>
				</Link>
			</Text>
			<Pick label='Font' value={settings.font || ''} options={[['', `Your brand’s: ${FONTS[brand.font]?.label || 'Clean'}`], ...Object.entries(FONTS).map(([k, f]) => [k, f.label] as [string, string])]} onChange={font => set({ font: font || undefined })} />
			<Size label='Width' value={settings.width} usual={600} min={480} max={700} onChange={width => set({ width }, 'width')} />
		</Group>
		<Group title='Colours'>
			{COLORS.map(([k, name]) => (
				<ColorField key={k} label={name} value={settings[k] as string} shown={brand[k as keyof Brand] as string} usual='Brand’s' onChange={v => set({ [k]: v }, k)} />
			))}
		</Group>
	</>
);

export const RemoveButton: FC<{ onClick: () => void; children: ReactNode }> = ({ onClick, children }) => (
	<Button size='xs' px={3} variant='outline' colorPalette='red' onClick={onClick}>
		<Trash2 size={13} />
		{children}
	</Button>
);
