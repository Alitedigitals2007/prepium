

async function groqPrompt(prompt, jsonMode = false, useSmart = false, maxTokens = 4000) {
    const key = process.env.GROQ_API_KEY;
    if (!key) return { text: 'AI error: No Groq API key', provider: 'groq' };

    const model = useSmart ? 'llama-3.3-70b-versatile' : 'llama-3.1-8b-instant';

    try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
            body: JSON.stringify({
                model,
                messages: [{ role: 'user', content: prompt }],
                temperature: jsonMode ? 0.1 : 0.3,
                max_tokens: maxTokens,
                response_format: jsonMode ? { type: 'json_object' } : undefined
            }),
            signal: AbortSignal.timeout(25000)
        });

        if (!res.ok) throw new Error(`Groq API error: ${res.status}`);
        const data = await res.json();
        return { text: data.choices?.[0]?.message?.content || '', provider: 'groq' };
    } catch (err) {
        return { text: `AI error: ${err.message}`, provider: 'groq' };
    }
}

async function cerebrasPrompt(prompt, jsonMode = false, maxTokens = 4000) {
    const key = process.env.CEREBRAS_API_KEY;
    if (!key) return { text: 'AI error: No Cerebras API key', provider: 'cerebras' };

    try {
        const res = await fetch('https://api.cerebras.ai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
            body: JSON.stringify({
                model: 'llama3.1-8b',
                messages: [{ role: 'user', content: prompt }],
                temperature: jsonMode ? 0.1 : 0.3,
                max_tokens: maxTokens,
                response_format: jsonMode ? { type: 'json_object' } : undefined
            }),
            signal: AbortSignal.timeout(25000)
        });

        if (!res.ok) throw new Error(`Cerebras API error: ${res.status}`);
        const data = await res.json();
        return { text: data.choices?.[0]?.message?.content || '', provider: 'cerebras' };
    } catch (err) {
        return { text: `AI error: ${err.message}`, provider: 'cerebras' };
    }
}

async function openRouterPrompt(prompt, jsonMode = false, maxTokens = 4000) {
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) return { text: 'AI error: No OpenRouter API key', provider: 'openrouter' };

    const models = ['google/gemma-3-27b-it:free', 'mistralai/mistral-7b-instruct:free', 'google/gemini-2.0-flash-lite-preview-02-05:free'];

    for (const model of models) {
        try {
            const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
                body: JSON.stringify({
                    model,
                    messages: [{ role: 'user', content: prompt }],
                    temperature: jsonMode ? 0.1 : 0.3,
                    max_tokens: maxTokens,
                    response_format: jsonMode ? { type: 'json_object' } : undefined
                }),
                signal: AbortSignal.timeout(30000)
            });

            if (!res.ok) continue;
            const data = await res.json();
            return { text: data.choices?.[0]?.message?.content || '', provider: 'openrouter' };
        } catch (_) { continue; }
    }
    return { text: 'AI error: All OpenRouter models failed', provider: 'openrouter' };
}

async function studyPromptJSON(prompt) {
    const fast = await groqPrompt(prompt, true, false, 4000);
    if (fast.text && !fast.text.startsWith('AI error')) return fast;

    const smart = await groqPrompt(prompt, true, true, 4000);
    if (smart.text && !smart.text.startsWith('AI error')) return smart;

    const cerebras = await cerebrasPrompt(prompt, true, 4000);
    if (cerebras.text && !cerebras.text.startsWith('AI error')) return cerebras;

    return await openRouterPrompt(prompt, true, 4000);
}

async function studyPromptText(prompt, maxTokens = 4000) {
    const fast = await groqPrompt(prompt, false, false, maxTokens);
    if (fast.text && !fast.text.startsWith('AI error')) return fast;

    const smart = await groqPrompt(prompt, false, true, maxTokens);
    if (smart.text && !smart.text.startsWith('AI error')) return smart;

    return await openRouterPrompt(prompt, false, maxTokens);
}

module.exports = {
    groqPrompt,
    cerebrasPrompt,
    openRouterPrompt,
    studyPromptJSON,
    studyPromptText
};