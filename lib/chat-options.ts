export const defaultOpenAIModel = "gpt-5.4-nano";

export function chatOptions(provider: {name: string; model: string}, temperature: number, limit: number) {
  const {name, model} = provider;
  if (name === "openai") {
    return {
      model,
      max_completion_tokens: limit,
      ...(model === defaultOpenAIModel ? {reasoning_effort: "none"} : {}),
    };
  }
  return {model, temperature, max_tokens: limit};
}
