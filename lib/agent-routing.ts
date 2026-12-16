import { agents, type Agent } from "@/lib/agents";

const stopWords = new Set([
  "about", "after", "again", "also", "because", "being", "between", "could",
  "from", "have", "into", "more", "most", "other", "should", "their",
  "there", "these", "they", "this", "what", "when", "where", "which",
  "with", "would", "your", "then", "than", "that", "while", "will", "does",
]);

const specialistTerms: Record<string, string[]> = {
  "research-analyst": [
    "research", "evidence", "source", "sources", "citation", "citations", "paper",
    "papers", "study", "studies", "literature", "synthesis", "findings", "review",
    "reference", "references", "publication", "journal", "investigate", "compare",
  ],
  "critical-reviewer": [
    "critique", "criticize", "challenge", "assumption", "assumptions", "contradiction",
    "contradict", "bias", "biased", "weakness", "weaknesses", "flaw", "flaws",
    "risk", "risks", "verify", "verification", "counterargument", "unsupported",
    "accuracy", "limitation", "limitations", "validity", "robustness",
  ],
  economist: [
    "economy", "economic", "economics", "inflation", "prices", "price", "market",
    "markets", "trade", "currency", "naira", "employment", "unemployment", "gdp",
    "policy", "cost", "costs", "incentive", "incentives", "consumer", "consumers",
    "poverty", "growth", "tax", "taxes", "budget", "income", "wages", "finance",
    "financial", "business", "businesses", "supply", "demand", "exchange",
  ],
  historian: [
    "history", "historical", "timeline", "past", "origin", "origins", "archive",
    "archives", "colonial", "chronology", "heritage", "precedent", "decade",
    "century", "centuries", "historian", "institution", "institutions",
  ],
  "data-analyst": [
    "data", "dataset", "datasets", "statistics", "statistic", "statistical",
    "numbers", "chart", "charts", "trend", "trends", "measure", "measurement",
    "quantitative", "survey", "surveys", "percentage", "percentages", "correlation",
    "regression", "csv", "spreadsheet", "metric", "metrics", "sample", "sampling",
    "distribution", "calculate", "calculation", "visualization", "visualize",
  ],
  strategy: [
    "strategy", "strategic", "plan", "planning", "implement", "implementation",
    "priority", "priorities", "decision", "decisions", "option", "options",
    "scenario", "scenarios", "roadmap", "action", "actions", "recommendation",
    "recommendations", "tradeoff", "tradeoffs", "execution", "operational",
    "launch", "rollout", "stakeholder", "stakeholders", "next",
  ],
};

function words(value: string) {
  return new Set(
    value.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((word) => word.length > 2 && !stopWords.has(word)),
  );
}

function tokenScore(input: Set<string>, values: string[]) {
  return values.reduce((score, value) => score + (input.has(value) ? 1 : 0), 0);
}

export function selectAgentsForResponse(
  topic: { title: string; body: string },
  latestMessage: string,
  attachedAgentIds: string[],
  limit = 2,
  registryAgents: Agent[] = agents,
  previousAgentId?: string,
): Agent[] {
  if (limit < 1) return [];
  const available = registryAgents.filter(a =>
    a.status === "AVAILABLE" && a.isActive !== false && attachedAgentIds.includes(a.id));
  const message = latestMessage.trim().toLowerCase();
  if (/\b(?:no ai (?:replies|responses)|humans only|(?:do not|don['’]t) (?:reply|respond)|no reply needed)\b/.test(message)) return [];
  const tags = Array.from(message.matchAll(/(?:^|[\s,(])@([\p{L}\p{N}_-]+)/gu), m=>m[1]);
  const directed = tags.flatMap(tag=>available.filter(a=>a.handle.toLowerCase().replace(/^@/,"")===tag));
  if (tags.length) return [...new Map(directed.map(a=>[a.id,a])).values()].slice(0,limit);
  const named = available.find(a=>message.startsWith(a.name.toLowerCase()) &&
    /^[,:!?]/.test(message.slice(a.name.length)));
  if (named) return [named];

  // An ordinary exchange between members does not need an automatic answer.
  const plain = message.replace(/[^\p{L}\p{N}]+/gu," ").trim();
  if (!plain || /^(?:hi|hey|hello|good (?:morning|afternoon|evening)|thanks?(?: you)?|thank you|ok(?:ay)?|noted|agreed|got it|well done|great|nice|yes|no|alright|cool|makes sense)(?: everyone| all| team| so much| a lot)?$/.test(plain)) return [];
  const followUp = /^(?:why|how so|what about|and if|and what|go on|go ahead|continue|tell me more|explain (?:it|that)|give (?:me )?an example|can you elaborate|what do you mean)\b/.test(plain);
  const request = /[?？]/.test(message) || followUp ||
    /^(?:(?:please|kindly|ai|someone|can you|could you|would you|help me)\s+)*(?:who|what|when|where|why|how|which|is|are|does|do|should|can|could|would|will|did|has|have|explain|summari[sz]e|review|analyse|analyze|compare|critique|calculate|check|verify|find|show|give|help|identify|suggest|evaluate|assess|challenge|interpret|describe|define|list|recommend|estimate|discuss|draft|clarify|outline|provide|tell|expand|break down)\b/.test(plain);
  if (!request) return [];

  const topicInput=words(topic.title+" "+topic.body);
  const input=words(message);
  const ranked=available.map(agent=>{
    const terms=specialistTerms[agent.id]??[];
    const profile=words([agent.role,...agent.capabilities,...agent.specialties].join(" "));
    const score=(tokens:Set<string>)=>tokenScore(tokens,terms)*4+tokenScore(tokens,[...profile]);
    return {agent, direct:score(input), context:score(topicInput)};
  }).sort((a,b)=>b.direct-a.direct || b.context-a.context ||
    Number(b.agent.id===previousAgentId)-Number(a.agent.id===previousAgentId) ||
    Number(b.agent.id==="research-analyst")-Number(a.agent.id==="research-analyst") ||
    a.agent.name.localeCompare(b.agent.name));
  const last=available.find(a=>a.id===previousAgentId);
  if(last && followUp && !ranked[0]?.direct) return [last];
  return ranked.slice(0,1).map(entry=>entry.agent);
}
