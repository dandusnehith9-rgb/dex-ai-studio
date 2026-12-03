import {useEffect,useRef,useState} from 'react'
import * as monaco from 'monaco-editor/editor/editor.api'
import Worker from 'monaco-editor/editor/editor.worker?worker'
import 'monaco-editor/languages/definitions/typescript/register'
import 'monaco-editor/languages/definitions/python/register'
import 'monaco-editor/languages/definitions/lua/register'
import 'monaco-editor/languages/definitions/csharp/register'
import {Terminal} from '@xterm/xterm'
import {FitAddon} from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import {Title,Notice,call,useTask,type PanelProps} from './ui'
import type {FileEntry} from './shared'
Object.assign(self,{MonacoEnvironment:{getWorker:()=>new Worker()}})
function Console({id}:{id:string}){
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const term=new Terminal({theme:{background:'#101016'},cursorBlink:true}),fit=new FitAddon()
    term.loadAddon(fit);term.open(ref.current!)
    const resize=()=>{fit.fit();void call('termSize',{id,cols:term.cols,rows:term.rows})}
    const observer=new ResizeObserver(resize);observer.observe(ref.current!)
    const off=window.dex.listen(e=>{if(e.id===id)term.write(e.text)})
    term.onData(data=>void call('termInput',{id,data}));term.focus()
    return ()=>{observer.disconnect();off();term.dispose();void call('termClose',id)}
  },[id])
  return <div className="terminal" ref={ref}/>
}
type Tab={file:string;original:string|null;content:string}
function Editor({tab,change}:{tab:Tab;change:(text:string)=>void}){
  const container=useRef<HTMLDivElement>(null),handler=useRef(change);handler.current=change
  useEffect(()=>{
    const language:Record<string,string>={ts:'typescript',tsx:'typescript',js:'typescript',py:'python',cs:'csharp',lua:'lua',luau:'lua'}
    const editor=monaco.editor.create(container.current!,{value:tab.content,language:language[tab.file.split('.').pop()||'']||'plaintext',theme:'vs-dark',automaticLayout:true,minimap:{enabled:false}})
    const sub=editor.onDidChangeModelContent(()=>handler.current(editor.getValue()))
    return ()=>{sub.dispose();const model=editor.getModel();editor.dispose();model?.dispose()}
  },[tab.file])
  return <div className="editor" ref={container}/>
}
export default function Workspace({state,refresh}:PanelProps){
  const [dir,D]=useState(''),[files,F]=useState<FileEntry[]>([]),[tabs,T]=useState<Tab[]>([]),[active,A]=useState(''),[name,N]=useState(''),[terminal,S]=useState(''),{task,error}=useTask()
  const tab=tabs.find(t=>t.file===active)
  async function browse(d:string){F(await call('list',d));D(d)}
  useEffect(()=>{if(state.workspace)void task(()=>browse(''))},[state.workspace])
  function change(content:string){T(old=>old.map(t=>t.file===active?{...t,content}:t))}
  return <><Title tag="DEVELOPMENT" title="Coding Workspace">{state.workspace||'Choose a folder to start editing.'}</Title><div className="row"><button onClick={()=>task(async()=>{await call('workspace');await refresh()})}>Open folder</button><button onClick={()=>task(async()=>S(await call('terminal','powershell.exe')))}>PowerShell</button><button onClick={()=>task(async()=>S(await call('terminal','cmd.exe')))}>CMD</button>{terminal&&<button onClick={()=>S('')}>Close terminal</button>}</div><Notice>{error}</Notice><div className="columns"><section className="card stack files"><button onClick={()=>task(()=>browse(dir.split('/').slice(0,-1).join('/')))}>↑ /{dir}</button>{files.map(f=><button key={f.name} onClick={()=>task(async()=>{const p=[dir,f.name].filter(Boolean).join('/');if(f.dir)return browse(p);if(!tabs.some(t=>t.file===p)){const content=await call<string>('read',p);T(old=>[...old,{file:p,content,original:content}])}A(p)})}>{f.dir?'▸ ':''}{f.name}</button>)}</section><section className="card stack"><div className="row"><input placeholder="New relative file path" value={name} onChange={e=>N(e.target.value)}/><button onClick={()=>{if(name&&!tabs.some(t=>t.file===name)){T([...tabs,{file:name,original:null,content:''}]);A(name);N('')}}}>New file</button></div><div className="row">{tabs.map(t=><button key={t.file} onClick={()=>A(t.file)}>{t.file}{t.content!==t.original?' •':''}</button>)}</div>{tab&&<><Editor tab={tab} change={change}/><button onClick={()=>task(async()=>{await call('write',tab);T(old=>old.map(t=>t.file===tab.file?{...t,original:tab.content}:t));await browse(dir)})}>Save file</button></>}</section></div>{terminal&&<Console key={terminal} id={terminal}/>}</>
}
