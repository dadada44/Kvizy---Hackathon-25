import { writable } from 'svelte/store';

export type Question = {
	id: number;
	text: string;
	options: string[];
	answerIndex: number; // zero-based
	explanation?: string;
};

export type QuizState = {
	active: boolean;
	questions: Question[];
	current: number;
	score: number;
	title?: string;
	answers: { questionId: number; chosenIndex: number; correct: boolean }[];
};

const defaultState: QuizState = {
	active: false,
	questions: [],
	current: 0,
	score: 0,
	answers: []
};

const store = writable<QuizState>(defaultState);

export const quizStore = {
	subscribe: store.subscribe,
	startQuiz: (questions: Question[], title?: string) =>
		store.set({ active: true, questions, current: 0, score: 0, title, answers: [] }),
	stopQuiz: () => store.set(defaultState),
	answer: (index: number) =>
		store.update((s) => {
			if (!s.active) return s;
			const q = s.questions[s.current];
			const correct = q.answerIndex === index;
			const score = s.score + (correct ? 1 : 0);
			const next = s.current + 1;
			const answers = [...s.answers, { questionId: q.id, chosenIndex: index, correct }];
			if (next >= s.questions.length) {
				// finish
				return { ...s, active: false, score, current: next, answers };
			}
			return { ...s, score, current: next, answers };
		})
};

// Simple generator for sample questions (used when starting quiz from chat command)
export function createSampleQuestions(topic?: string) {
	// For now return a few hardcoded questions. You can replace this with API generated questions later.
	return [
		{
			id: 1,
			text: topic ? `Co víš o ${topic}?` : 'Které z následujících je správné? (příklad 1)',
			options: ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D'],
			answerIndex: 1,
			explanation: topic ? `Správná odpověď je Možnost B, protože ...` : 'Správná odpověď je Možnost B.'
		},
		{
			id: 2,
			text: topic ? `Jaký je hlavní koncept v ${topic}?` : 'Příklad otázky 2',
			options: ['Odpověď 1', 'Odpověď 2', 'Odpověď 3'],
			answerIndex: 0,
			explanation: 'Krátké vysvětlení k otázce 2.'
		},
		{
			id: 3,
			text: topic ? `Vyber správné tvrzení o ${topic}` : 'Příklad otázky 3',
			options: ['Správně', 'Špatně'],
			answerIndex: 0,
			explanation: 'Vysvětlení otázky 3.'
		}
	] as Question[];
}
