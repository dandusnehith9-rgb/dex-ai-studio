import {createOpenAICompatible} from '@ai-sdk/openai-compatible'
import {createAnthropic} from '@ai-sdk/anthropic'
import {createGoogleGenerativeAI} from '@ai-sdk/google'
import {createOpenAI} from '@ai-sdk/openai'
import type {Profile} from '../src/shared'
import {endpoint} from './guard'
const noRedirect:typeof fetch=(input,init)=>fetch(input,{...init,redirect:'error'})
export function model(p:Profile,key:string){
  const options={apiKey:key,baseURL:endpoint(p.url),fetch:noRedirect}
  if(p.provider.includes('Anthropic'))return createAnthropic(options)(p.model)
  if(p.provider==='Gemini')return createGoogleGenerativeAI(options)(p.model)
  if(p.provider==='OpenAI')return createOpenAI(options).chat(p.model)
  return createOpenAICompatible({...options,name:p.provider})(p.model)
}
export async function discover(p:Profile,key:string){
  const headers:Record<string,string>={}
  if(p.provider.includes('Anthropic')){headers['anthropic-version']='2023-06-01';headers['x-api-key']=key}
  else if(p.provider==='Gemini')headers['x-goog-api-key']=key
  else if(key)headers.Authorization=`Bearer ${key}`
  const r=await noRedirect(`${endpoint(p.url)}/models`,{headers,signal:AbortSignal.timeout(20000)})
  if(!r.ok)throw Error(`Model discovery: HTTP ${r.status} ${r.statusText}`)
  const data=await r.json()
  if(p.provider==='Gemini')return data.models.filter((m:{supportedGenerationMethods:string[]})=>m.supportedGenerationMethods?.includes('generateContent')).map((m:{name:string})=>m.name.replace(/^models\//,''))
  return data.data.map((m:{id:string})=>m.id)
}
