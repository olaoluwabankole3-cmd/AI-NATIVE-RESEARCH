export type Provider = { name: string; baseUrl: string; apiKey: string; model: string };


export function getProviders(): Provider[] {
  const order = (process.env.AGENT_PROVIDER_ORDER || "groq,gemini,openrouter")
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  const defaults: Record<string, { baseUrl: string; keyEnv: string; keyEnvAliases?: string[]; modelEnv: string; model: string }> = {
    groq: { baseUrl: "https://api.groq.com/openai/v1", keyEnv: "GROQ_API_KEY", keyEnvAliases: ["Converge_Groq_Api"], modelEnv: "GROQ_AGENT_MODEL", model: "openai/gpt-oss-20b" },
    gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", keyEnv: "GEMINI_API_KEY", keyEnvAliases: ["Converge_Gemini_Api"], modelEnv: "GEMINI_AGENT_MODEL", model: "gemini-3.5-flash-lite" },
    openrouter: { baseUrl: "https://openrouter.ai/api/v1", keyEnv: "OPENROUTER_API_KEY", keyEnvAliases: ["Converge_Openrouter_Api"], modelEnv: "OPENROUTER_AGENT_MODEL", model: "openrouter/free" },
  };

  return order.flatMap((name) => {
    if (!Object.hasOwn(defaults, name)) return [];
    const config = defaults[name];
    const apiKey = config ? [config.keyEnv, ...(config.keyEnvAliases || [])].map((key) => process.env[key]).find((value) => Boolean(value)) : undefined;
    if (!config || !apiKey) return [];
    return [{ name, baseUrl: process.env[`${name.toUpperCase()}_BASE_URL`] || config.baseUrl, apiKey, model: process.env[config.modelEnv] || config.model }];
  });
}

type RequestOptions<T> = {
  system:string; user:string; temperature:number; maxTokens:number;
  parse:(raw:string)=>T|null; unavailable:string; timeoutMs?:number;
};

export async function requestWithFallback<T>(
  providers: readonly Provider[],
  {system,user,temperature,maxTokens,parse,unavailable,timeoutMs=12000}: RequestOptions<T>,
  send: typeof fetch = fetch
) {
  const messages = [{role:"system",content:system},{role:"user",content:user}];
  for (const name of ["groq","gemini","openrouter"]) {
    const provider = providers.find(p => p.name === name && p.apiKey);
    if (!provider) continue;
    // Four attempts at most, with a smaller per-attempt budget for multi-agent discussions.
    const attempts = name === "openrouter" ? 2 : 1;
    for (let attempt=0; attempt<attempts; attempt++) {
      try {
        const response = await send(provider.baseUrl.replace(/\/$/,"")+"/chat/completions", {
          method:"POST", cache:"no-store", redirect:"error",
          signal:AbortSignal.timeout(timeoutMs),
          headers:{"Content-Type":"application/json",Authorization:"Bearer "+provider.apiKey},
          body:JSON.stringify({
            ...(name === "openrouter" && provider.model === "openrouter/free" && attempt===0
              ? {models:["google/gemma-4-31b-it:free","nvidia/nemotron-3.5-lightning:free","google/gemma-4-26b-a4b-it:free"]}
              : {model:provider.model}),
            temperature, max_tokens:maxTokens, messages,
            ...(name === "openrouter" ? {
              provider:{data_collection:"deny",sort:"latency"}, reasoning:{enabled:false}
            } : {})
          })
        });
        if (response.status===429 && name==="openrouter" && attempt===0 &&
            provider.model==="openrouter/free" && !response.headers.has("retry-after")) {
          const detail=await response.json();
          if (/rate[- ]limited upstream/i.test(JSON.stringify(detail?.error))) continue;
        }
        if ([502,503,504].includes(response.status)) continue;
        if (!response.ok) break;
        const payload = await response.json();
        // A partial completion must never become a saved answer.
        if (["length","content_filter","max_tokens"].includes(payload?.choices?.[0]?.finish_reason)) break;
        const raw = payload?.choices?.[0]?.message?.content;
        if (typeof raw !== "string" || !raw.trim()) break;
        const result = parse(raw);
        if (result !== null) return {value:result, provider:name, model:typeof payload.model==="string" ? payload.model : provider.model};
        break;
      } catch (error) {
        if (!(error instanceof Error && error.name === "TimeoutError")) break;
      }
    }
  }
  throw new Error(unavailable);
}
