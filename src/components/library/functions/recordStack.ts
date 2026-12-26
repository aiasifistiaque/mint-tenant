'use client';

import { createContext, useContext } from 'react';

/**
 * The stack a record was opened from: its table's search, sort and filters,
 * kept in the record's own address (`/clients/<id>?status=open&sort=name`) so
 * Previous and Next go through those records — after a refresh or from a shared
 * link too. No parameters is every record, newest first.
 */

/** The record page's own parameters, and the table's paging — not part of the stack. */
const NOT_STACK = new Set(['tab', 'comment', 'from', 'view', 'page', 'limit']);
const DEFAULT_SORT = '-createdAt';

/** What a table is showing → `status=open&sort=name`, or '' when it shows everything. */
export const stackQuery = ({ search, sort, filters }: { search?: string; sort?: string; filters?: any }): string => {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(filters || {})) {
		if (value === undefined || value === null || value === '' || NOT_STACK.has(key)) continue;
		params.set(key, String(value));
	}
	if (search) params.set('search', search);
	if (sort && sort !== DEFAULT_SORT) params.set('sort', sort);
	return params.toString();
};

/** The stack in an address's parameters, in the same form. */
export const stackOf = (params: { forEach: (fn: (value: string, key: string) => void) => void }): string => {
	const out = new URLSearchParams();
	params.forEach((value, key) => {
		if (!NOT_STACK.has(key)) out.set(key, value);
	});
	return out.toString();
};

/** `href` with a query added, whether or not it has one. */
export const withQuery = (href: string, query: string): string => (query ? `${href}${href.includes('?') ? '&' : '?'}${query}` : href);

type Stack = { route: string; query: string };

/** The table around a row menu or quick view, for their links to the record's page. */
export const RecordStackContext = createContext<Stack | null>(null);

/** The surrounding table's stack — only for its own records, not ones they link to. */
export const useStackQuery = (route: string): string => {
	const stack = useContext(RecordStackContext);
	return stack && stack.route === route ? stack.query : '';
};
