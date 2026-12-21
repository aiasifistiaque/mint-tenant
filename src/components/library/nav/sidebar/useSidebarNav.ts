'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sidebarData as fallback, useAppSelector, useGetQuery, useGetSelfQuery } from '../..';
import { homeHref } from '../../config/lib/constants/panel';
import { useWorkspace } from '../../tenant/useWorkspace';

/**
 * The open section, shared by the desktop sidebar and the mobile drawer.
 * `undefined` until the page's own section has been opened or the user has
 * picked one; `null` when the user folded them all.
 */
let lastOpenSection: string | null | undefined = undefined;

/** The page whose section was last opened for it, so a remount doesn't reopen a folded one. */
let lastOpenedFor: string | undefined = undefined;

export type NavItem = {
	href: string;
	path: string;
	icon: any;
	title: string;
	sectionTitle?: string;
	sectionIcon?: string;
	startOfSection?: boolean;
};

export type NavSection = { title: string; icon?: string; items: NavItem[] };

/**
 * Turns the flat link list into sections.
 *
 * `/sidebar/crm/:type` returns one array with `startOfSection` marking where a
 * new category begins, so grouping happens here rather than in the payload.
 * Links before the first marker (Dashboard) keep rendering ungrouped at the top.
 */
const toSections = (items: NavItem[]): { lead: NavItem[]; sections: NavSection[] } => {
	const lead: NavItem[] = [];
	const sections: NavSection[] = [];

	for (const item of items) {
		if (item?.startOfSection && item?.sectionTitle) {
			sections.push({ title: item.sectionTitle, icon: item.sectionIcon, items: [item] });
			continue;
		}

		if (sections.length) sections[sections.length - 1].items.push(item);
		else lead.push(item);
	}

	return { lead, sections };
};

/**
 * Website setup (WO-55) straight after Site setup, for a backend that doesn't
 * send it yet (its tenantNav has it from a623cced) — the same Build-only rule,
 * since Site setup is Build-only too. Once the backend sends it, nothing is added.
 */
export const withWebsiteSetup = (items: NavItem[]): NavItem[] => {
	if (!Array.isArray(items) || items.some(item => item?.href === '/website-setup')) return items;
	const at = items.findIndex(item => item?.href === '/site-setup');
	if (at === -1) return items;
	return [...items.slice(0, at + 1), { title: 'Website setup', href: '/website-setup', path: 'website-setup', icon: 'code-xml' }, ...items.slice(at + 1)];
};

/**
 * Theme (the website's colours and fonts) straight after Site setup, under
 * Site, for a backend that doesn't send it — so existing projects get it too.
 * It opens Site setup on its Theme tab. Build-only like Site setup itself, and
 * only for website and ecommerce projects (`allowed`).
 */
export const withSiteTheme = (items: NavItem[], allowed = true): NavItem[] => {
	if (!allowed || !Array.isArray(items) || items.some(item => item?.path === 'site-setup-tab-theme')) return items;
	const at = items.findIndex(item => item?.href === '/site-setup');
	if (at === -1) return items;
	return [...items.slice(0, at + 1), { title: 'Theme', href: '/site-setup?tab=theme', path: 'site-setup-tab-theme', icon: 'palette' }, ...items.slice(at + 1)];
};

/**
 * Panel theme straight after Panel roles, for a backend that doesn't send it
 * yet — the same rule, since Panel roles is shown to the same people. It opens
 * a dialog (sidebarModals.tsx). Once the backend sends it, nothing is added.
 */
export const withPanelTheme = (items: NavItem[]): NavItem[] => {
	if (!Array.isArray(items) || items.some(item => item?.path === 'panel-theme')) return items;
	const at = items.findIndex(item => item?.href === '/panel-roles');
	if (at === -1) return items;
	return [...items.slice(0, at + 1), { title: 'Panel theme', href: '/panel-theme', path: 'panel-theme', icon: 'palette' }, ...items.slice(at + 1)];
};

/**
 * Everything the desktop sidebar and the mobile drawer share: the links,
 * grouped into sections, narrowed by the search, and which one section is open.
 */
const useSidebarNav = () => {
	const sidebarType = process.env.NEXT_PUBLIC_SIDEBAR_TYPE || 'generic';

	const { data: self } = useGetSelfQuery({});
	const { project } = useWorkspace();
	const hasTheme = project?.type === 'website' || project?.type === 'ecommerce';
	const { data: sidebarData, isFetching } = useGetQuery({ path: `/sidebar/crm/${sidebarType}` });
	const { selected } = useAppSelector((state: any) => state.route);

	// The tenant panel shows the organization it's working in.
	const title = self?.organization?.name || self?.shop?.name || process.env.NEXT_PUBLIC_STORE_NAME || 'MINT';

	const isLoading = isFetching || !Array.isArray(sidebarData);
	const source: NavItem[] = useMemo(
		// The sidebar's Home links to '/'; in the tenant panel that's the landing page (HOME).
		() => withPanelTheme(withSiteTheme(withWebsiteSetup((isLoading ? fallback : sidebarData) as NavItem[]), hasTheme)).map(item => ({ ...item, href: homeHref(item?.href) })),
		[isLoading, sidebarData, hasTheme]
	);

	const { lead, sections } = useMemo(() => toSections(source ?? []), [source]);

	const [search, setSearch] = useState('');
	const query = search.trim().toLowerCase();
	const isSearching = query.length > 0;

	const filteredLead = useMemo(
		() => (isSearching ? lead.filter(item => item.title?.toLowerCase().includes(query)) : lead),
		[lead, query, isSearching]
	);

	const filteredSections = useMemo(() => {
		if (!isSearching) return sections;

		return sections
			.map(section => {
				// A matching category name keeps its whole list, otherwise only
				// the items that actually match survive.
				const sectionMatches = section.title.toLowerCase().includes(query);
				const items = sectionMatches
					? section.items
					: section.items.filter(item => item.title?.toLowerCase().includes(query));

				return { ...section, items };
			})
			.filter(section => section.items.length > 0);
	}, [sections, query, isSearching]);

	const hasResults = filteredLead.length > 0 || filteredSections.length > 0;

	// One section open at a time: opening a section folds the one that was
	// open. A fresh load opens only the current page's section (none on a page
	// outside every section). Kept outside React so it survives the sidebar
	// remounting between pages.
	const [openSection, setOpenSection] = useState<string | null | undefined>(() => lastOpenSection);

	const toggle = useCallback((sectionTitle: string) => {
		setOpenSection(prev => {
			const next = prev === sectionTitle ? null : sectionTitle;
			lastOpenSection = next;
			return next;
		});
	}, []);

	const isActive = useCallback(
		(section: NavSection) => section.items.some(item => item?.path && item.path === selected),
		[selected]
	);

	// Once the real links are in, open the section holding this page — on load
	// and every time the page changes, however it was reached (a sidebar
	// click, the sidebar search, ⌘K, a link). Folding it afterwards sticks
	// until the next page.
	const activeTitle = useMemo(
		() => (isLoading ? undefined : sections.find(isActive)?.title),
		[isLoading, sections, isActive]
	);

	// The shared choice is made once per page; each sidebar (desktop and the
	// mobile drawer can both be mounted) then takes it up.
	const seenFor = useRef<string | undefined>(undefined);
	useEffect(() => {
		if (!activeTitle || !selected || seenFor.current === selected) return;
		seenFor.current = selected;
		if (lastOpenedFor !== selected) {
			lastOpenedFor = selected;
			lastOpenSection = activeTitle;
		}
		setOpenSection(lastOpenSection);
	}, [activeTitle, selected]);

	/**
	 * Only one section renders open: the current page's whenever the page
	 * changes, then whichever the user opens. The current page's section may be folded (its heading
	 * then shows a dot). While searching, every
	 * section with a match opens so the results are visible.
	 */
	const isOpen = useCallback(
		(section: NavSection) => isSearching || openSection === section.title,
		[isSearching, openSection]
	);

	return {
		title,
		selected,
		isLoading,
		search,
		setSearch,
		isSearching,
		lead: filteredLead,
		sections: filteredSections,
		hasResults,
		toggle,
		isActive,
		isOpen,
	};
};

export default useSidebarNav;
