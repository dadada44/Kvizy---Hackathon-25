import { writable } from 'svelte/store';

export type UnitData = {
	unit?: string | null;
	markdown?: string | null;
	html?: string | null;
};

const defaultValue: UnitData = { unit: null, markdown: null, html: null };

const { subscribe, set, update } = writable<UnitData>(defaultValue);

export const unitStore = {
	subscribe,
	set: (data: UnitData) => set({ ...defaultValue, ...data }),
	clear: () => set(defaultValue)
};
