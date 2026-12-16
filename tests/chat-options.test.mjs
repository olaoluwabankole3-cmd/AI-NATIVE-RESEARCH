import test from "node:test";
import assert from "node:assert/strict";
import {chatOptions,defaultOpenAIModel} from "../lib/chat-options.ts";

test("OpenAI uses the available nano model and Chat Completions token budget",()=>{
  for(const limit of [180,1200,2200,1500]){
    assert.deepEqual(chatOptions({name:"openai",model:defaultOpenAIModel},0.3,limit),
      {model:"gpt-5.4-nano",max_completion_tokens:limit,reasoning_effort:"none"});
  }
  assert.deepEqual(chatOptions({name:"openai",model:"custom"},0.2,180),
    {model:"custom",max_completion_tokens:180});
});

test("Earlier providers keep their own options, including Groq-hosted OpenAI models",()=>{
  for(const name of ["groq","gemini","openrouter"]){
    const model=name==="groq"?"openai/gpt-oss-20b":"example";
    assert.deepEqual(chatOptions({name,model},0.55,180),{model,temperature:0.55,max_tokens:180});
  }
});
