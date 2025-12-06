<!-- src/routes/english/unit/[unit]/+page.svelte -->
<script lang="ts">
	const props = $props<{
		data: {
			unit: string;
			markdown: string;
			html: string;
		};
	}>();

	const { data } = props;

	import Quiz from '$lib/components/Quiz.svelte';
	import { quizStore } from '$lib/stores/quizStore';
	import { unitStore } from '$lib/stores/unitStore';
	import { onMount, onDestroy } from 'svelte';

	// set unit data for Chatbot
	onMount(() => {
		unitStore.set({ unit: data.unit, markdown: data.markdown, html: data.html });
	});

	onDestroy(() => {
		unitStore.clear();
	});

	type QuizQuestion = {
	    id: number;
	    question: string;
	    options: string[];
	    correctIndex: number;
	    explanation?: string;
	};

	let questions = $state<QuizQuestion[]>([]);
	let isGenerating = $state(false);
	let errorMessage = $state<string | null>(null);

	async function generateQuiz(count = 10) {
	    if (!data.markdown || data.markdown.trim().length === 0) {
	        errorMessage = 'Pro tento Unit nejsou dostupné žádné poznámky.';
	        return;
	    }

	    isGenerating = true;
	    errorMessage = null;

	    try {
	        const res = await fetch('/api/quiz', {
	            method: 'POST',
	            headers: { 'Content-Type': 'application/json' },
	            body: JSON.stringify({ unit: data.unit, markdown: data.markdown, count })
	        });

	        if (!res.ok) {
	            const err = await res.json().catch(() => ({ error: 'Neznámá chyba ze serveru' }));
	            errorMessage = err.error || 'Neznámá chyba při generování kvízu.';
	            return;
	        }

	        const json = await res.json();
	        questions = json.questions ?? [];
	        if (json.fallback) errorMessage = 'Server použil lokální generátor (AI API bylo omezené).';
	    } catch (err) {
	        console.error('Chyba při volání /api/quiz', err);
	        errorMessage = 'Chyba při připojení k serveru.';
	    } finally {
	        isGenerating = false;
	    }
	}
</script>

<section class="unit-notes">
	<header class="unit-header">
		<h1>Unit {data.unit} – Notes</h1>
		<p class="unit-subtitle">
			Shrnuté zápisky z učebnice – slovní zásoba, gramatika a užitečné fráze.
		</p>
	</header>

	<article class="unit-content" data-unit={data.unit}>
		{@html data.html}
	</article>

	<!-- Quiz UI -->
    <section class="mt-8 max-w-2xl mx-auto">
        <div class="flex items-center justify-between mb-4">
            <h2 class="font-semibold text-lg">Kvíz z poznámek</h2>
            <div class="flex items-center space-x-2">
                <!-- Button removed by request. Instruction shown below. -->
            </div>
        </div>

        {#if errorMessage}
            <div class="text-red-600 mb-4">{errorMessage}</div>
        {/if}

        <div class="mb-4 text-sm text-gray-600">Chceš-li spustit kvíz, napiš do chatbota: <strong>kviz</strong> nebo <strong>kviz téma</strong>.</div>

        {#if questions.length || $quizStore.active}
            <Quiz />
        {/if}
    </section>
</section>

<style>
	.unit-notes {
		max-width: 900px;
		margin: 0 auto;
		padding: 2rem 1.25rem 4rem;
	}

	.unit-header h1 {
		font-size: 2rem;
		margin-bottom: 0.25rem;
	}

	.unit-subtitle {
		color: #666;
		margin-bottom: 1.5rem;
	}

	.unit-content :global(h1) {
		font-size: 1.8rem;
		margin: 1.5rem 0 0.75rem;
	}

	.unit-content :global(h2) {
		font-size: 1.4rem;
		margin: 1.25rem 0 0.5rem;
	}

	.unit-content :global(h3) {
		font-size: 1.2rem;
		margin: 1rem 0 0.5rem;
	}

	.unit-content :global(p) {
		line-height: 1.6;
		margin-bottom: 0.75rem;
	}

	.unit-content :global(ul) {
		margin: 0.5rem 0 1rem 1.5rem;
	}

	.unit-content :global(li) {
		margin-bottom: 0.25rem;
	}
</style>
