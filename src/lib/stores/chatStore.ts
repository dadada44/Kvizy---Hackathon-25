import { writable } from 'svelte/store';

export type Message = {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	createdAt: string; // iso date string
	name?: string;
};

const initial: Message[] = [
	{
		id: String(Date.now()),
		role: 'assistant',
		content: 'Ahoj! Jsem AI asistent a pomůžu ti s učením. Máš nějakou otázku k učebnici nebo pracovnímu sešitu?\nChceš-li spustit kvíz, napiš do chatbota: kviz nebo kviz [téma].',
		createdAt: new Date().toISOString(),
		name: 'Daruna'
	}
];

const store = writable<Message[]>(initial);

function makeId() {
	// simple unique-ish id
	return `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

export const chatStore = {
	subscribe: store.subscribe,
	addMessage: (m: Omit<Message, 'id' | 'createdAt'>) =>
		store.update((arr) => [
			...arr,
			{
				...m,
				id: makeId(),
				createdAt: new Date().toISOString()
			}
		]),
	set: (m: Message[]) => store.set(m),
	reset: () => store.set(initial),
	clear: () => store.set([])
};
