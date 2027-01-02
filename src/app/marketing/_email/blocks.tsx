import { Columns2, Frame, Grid2x2, Heading, Image as ImageIcon, ListChecks, LucideIcon, Menu, Minus, MousePointerClick, PanelBottom, PanelTop, Play, Quote, Share2, ShoppingBag, StretchHorizontal, Table2, Ticket, Timer, Type } from 'lucide-react';
import type { BlockType, Layout, Row } from './types';

/** What each block is called, in the order they're offered. */
export const BLOCKS: { type: BlockType; name: string; icon: LucideIcon; hint: string }[] = [
	{ type: 'heading', name: 'Heading', icon: Heading, hint: 'Big words that say what it’s about' },
	{ type: 'text', name: 'Text', icon: Type, hint: 'What you have to say' },
	{ type: 'image', name: 'Picture', icon: ImageIcon, hint: 'From your media library, or a new one' },
	{ type: 'button', name: 'Button', icon: MousePointerClick, hint: 'Takes people to your page' },
	{ type: 'products', name: 'Products', icon: ShoppingBag, hint: 'Pictures, names and prices' },
	{ type: 'points', name: 'Points', icon: ListChecks, hint: 'Short points with an icon or a number each' },
	{ type: 'coupon', name: 'Coupon', icon: Ticket, hint: 'A code people can use' },
	{ type: 'countdown', name: 'Countdown', icon: Timer, hint: 'The time that’s left, as it is when they open it' },
	{ type: 'gallery', name: 'Gallery', icon: Grid2x2, hint: 'Pictures side by side' },
	{ type: 'video', name: 'Video', icon: Play, hint: 'A picture that opens your film' },
	{ type: 'table', name: 'Table', icon: Table2, hint: 'Prices, opening hours, sizes' },
	{ type: 'quote', name: 'Quote', icon: Quote, hint: 'Something a customer said' },
	{ type: 'social', name: 'Social links', icon: Share2, hint: 'Facebook, Instagram and the rest' },
	{ type: 'menu', name: 'Menu', icon: Menu, hint: 'Links to your pages, in a row' },
	{ type: 'divider', name: 'Line', icon: Minus, hint: 'Between two parts' },
	{ type: 'space', name: 'Space', icon: StretchHorizontal, hint: 'Some room to breathe' },
	{ type: 'header', name: 'Logo bar', icon: PanelTop, hint: 'Your logo or name, on top' },
	{ type: 'footer', name: 'Footer', icon: PanelBottom, hint: 'Your address and the unsubscribe link' },
];
/** Other words people look for them by. */
export const ALSO: Partial<Record<BlockType, string>> = {
	heading: 'title headline', text: 'paragraph words list', image: 'image photo', button: 'link call to action cta', products: 'shop items', points: 'list steps features icons numbers', coupon: 'discount code promo voucher',
	countdown: 'timer clock deadline', gallery: 'images photos grid', video: 'youtube film', table: 'prices hours', quote: 'review testimonial', social: 'facebook instagram whatsapp', menu: 'navigation links', divider: 'divider separator', space: 'spacer gap', header: 'header logo', footer: 'unsubscribe address',
};
export const NAMES = Object.fromEntries(BLOCKS.map(b => [b.type, b.name])) as Record<BlockType, string>;

export const COLUMNS: { layout: Layout; name: string }[] = [
	{ layout: '1', name: 'One column' },
	{ layout: '1-1', name: 'Two columns' },
	{ layout: '1-2', name: 'Narrow and wide' },
	{ layout: '2-1', name: 'Wide and narrow' },
	{ layout: '1-1-1', name: 'Three columns' },
	{ layout: '1-3', name: 'Small and wide' },
	{ layout: '3-1', name: 'Wide and small' },
	{ layout: '1-1-1-1', name: 'Four columns' },
];
/** A section in the outline: what its first words say. */
export const rowName = (row: Row): string => {
	const blocks = row.columns.flatMap(c => c.blocks);
	for (const b of blocks) {
		const said = b.type === 'heading' || b.type === 'quote' ? b.text : b.type === 'text' ? b.html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') : b.type === 'button' ? b.label : '';
		const one = said.replace(/\{\{[^{}|]*\|?([^{}]*)\}\}/g, '$1').replace(/\s+/g, ' ').trim();
		if (one) return one.slice(0, 60);
	}
	return blocks.length ? NAMES[blocks[0].type] : 'Empty section';
};
export const HIDDEN = { phone: 'Only on computers', computer: 'Only on phones' } as const;
export const SectionIcon = Frame;
export const ColumnsIcon = Columns2;
