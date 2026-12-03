import {app,BrowserWindow,dialog,ipcMain,safeStorage,session} from 'electron'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {z} from 'zod'
import {streamText,tool,stepCountIs} from 'ai'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {defaults,type Provider,type Message,type Chat} from '../src/shared'
import {openStore} from './store'
import {resolveFile,endpoint} from './guard'
import {model,discover} from './providers'
import type {IPty} from 'node-pty'

const ui=path.join(__dirname,'../ui/index.html')
const str=z.string().max(200000), short=z.string().trim().min(1).max(1024)
const provider=z.enum(Object.keys(defaults) as [Provider,...Provider[]])
const selection=z.object({provider,model:short})
if(process.env.DEX_DATA_DIR)app.setPath('userData',path.resolve(process.env.DEX_DATA_DIR))
const run=promisify(execFile)
let win:BrowserWindow
let store:ReturnType<typeof openStore>
const jobs=new Map<string,AbortController>(),activeChats=new Set<string>()
const clients=new Map<string,Client>(),terminals=new Map<string,IPty>()
function emit(id:string,text:string){if(!win.isDestroyed())win.webContents.send('dex:event',{id,text})}
function key(p:Provider){const secret=store.profile(p).secret;return secret?safeStorage.decryptString(Buffer.from(secret,'base64')):''}
async function approve(title:string,detail:string){
  return (await dialog.showMessageBox(win,{type:'question',title:'DEX AI Studio • Permission',message:title,detail:detail.slice(0,10000),buttons:['Deny','Allow once'],defaultId:0,cancelId:0})).response===1
}
async function list(root:string,dir:string){
  const entries=await fs.readdir(await resolveFile(root,dir),{withFileTypes:true})
  return entries.filter(e=>!e.name.startsWith('.')&&e.name!=='node_modules'&&!e.isSymbolicLink()).slice(0,1500).map(e=>({name:e.name,dir:e.isDirectory()}))
}
async function read(root:string,file:string){
  const dest=await resolveFile(root,file)
  if((await fs.stat(dest)).size>500000)throw Error('Text files are limited to 500 KB.')
  const text=await fs.readFile(dest,'utf8')
  if(text.includes('\0'))throw Error('Binary file; choose a text document.')
  return text
}
async function generate(input:unknown){
  const a=selection.extend({job:z.string().uuid(),chat:z.string().uuid().optional(),prompt:short.max(200000).or(str.min(1)),mode:z.enum(['Chat','Agent','Research']),context:str.optional()}).parse(input)
  if(jobs.size>=8||jobs.has(a.job)||(a.chat&&activeChats.has(a.chat)))throw Error('Generation already running or concurrency limit reached.')
  const root=store.setting('workspace'),p={...store.profile(a.provider),model:a.model}
  const messages:Message[]=a.chat?store.messages(a.chat):[]
  if(a.chat){
    store.db.prepare('UPDATE chats SET provider=?,model=? WHERE id=?').run(p.provider,p.model,a.chat)
    store.append(a.chat,'user',a.prompt);activeChats.add(a.chat)
  }
  messages.push({role:'user',content:a.prompt})
  const controller=new AbortController();jobs.set(a.job,controller)
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(180000)])
  async function permission(name:string,detail:string){
    emit(a.job+':log',`Requested ${name}\n`)
    const allowed=await approve(`${p.provider} / ${p.model} requests ${name}`,`${root}\n${detail}`)
    signal.throwIfAborted()
    store.db.prepare('INSERT INTO executions(chat,tool,status) VALUES(?,?,?)').run(a.chat??'',name,allowed?'allowed':'denied')
    if(!allowed)throw Error('User denied permission.')
  }
  let output=''
  try{
    const tools={
      list_files:tool({description:'List a workspace directory.',inputSchema:z.object({directory:z.string()}),execute:async({directory})=>{await permission('list files',directory);return list(root,directory)}}),
      read_file:tool({description:'Read a workspace text file.',inputSchema:z.object({file:short}),execute:async({file})=>{await permission('send file to model',file);return read(root,file)}}),
      create_file:tool({description:'Create a new text file. Existing files cannot be overwritten.',inputSchema:z.object({file:short,content:str.max(8000)}),execute:async({file,content})=>{await permission('create file',`${file}\n${content}`);const dest=await resolveFile(root,file,true);await fs.writeFile(dest,content,{flag:'wx'});return {verified:(await read(root,file))===content}}})
    }
    const result=streamText({model:model(p,key(p.provider)),messages,abortSignal:signal,maxRetries:2,
      system:`You are DEX AI Studio. ${a.mode==='Agent'?'Plan, request workspace tools, inspect results and report verified work.':a.mode==='Research'?'Analyze supplied sources. Cite only sources you have actually seen.':''}${a.context?'\nUser-selected reference material:\n'+a.context:''}`,
      ...(a.mode==='Agent'?{tools,stopWhen:stepCountIs(8)}:{})})
    for await(const part of result.fullStream){
      if(part.type==='error')throw part.error
      if(part.type==='text-delta'){output+=part.text;emit(a.job,part.text)}
    }
    signal.throwIfAborted()
    if(!output)throw Error('Provider returned no text.')
    const usage=await result.totalUsage
    return {tokens:usage.totalTokens??null}
  }finally{if(a.chat){activeChats.delete(a.chat);if(output)store.append(a.chat,'assistant',output)}jobs.delete(a.job)}
}
async function handle(action:string,input:unknown){
  const root=store.setting('workspace')
  switch(action){
    case 'state':return {profiles:store.profiles(),chats:store.chats(),notes:await store.notes(),workspace:root}
    case 'profile':{
      const a=z.object({provider,url:short,model:z.string().max(1024),key:z.string().max(16000).optional()}).parse(input)
      const url=endpoint(a.url),old=store.profile(a.provider)
      let secret=old.url===url?old.secret:null
      if(a.key!==undefined){if(a.key&&!safeStorage.isEncryptionAvailable())throw Error('Windows credential encryption unavailable.');secret=a.key?safeStorage.encryptString(a.key).toString('base64'):null}
      store.db.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?,?,?)').run(a.provider,url,a.model,secret??null);return
    }
    case 'discover':{const p=provider.parse(input);return discover(store.profile(p),key(p))}
    case 'workspace':{const d=await dialog.showOpenDialog(win,{properties:['openDirectory']});if(!d.canceled)store.set('workspace',await fs.realpath(d.filePaths[0]));return}
    case 'create':{const a=selection.extend({title:short}).parse(input);return store.create(a.provider,a.model,a.title)}
    case 'messages':return store.messages(short.parse(input))
    case 'manage':{
      const a=z.object({id:short,op:z.enum(['delete','rename','pin','archive']),title:short.optional()}).parse(input)
      if(activeChats.has(a.id))throw Error('Stop generation first.')
      if(a.op==='delete'){if(await approve('Delete this conversation?',a.id))store.db.prepare('DELETE FROM chats WHERE id=?').run(a.id)}
      else if(a.op==='rename')store.db.prepare('UPDATE chats SET title=? WHERE id=?').run(a.title??'Conversation',a.id)
      else {const col=a.op==='pin'?'pinned':'archived';store.db.prepare(`UPDATE chats SET ${col}=1-${col} WHERE id=?`).run(a.id)}
      return
    }
    case 'export':{
      const id=short.parse(input),chat=store.chats().find((c:Chat)=>c.id===id)
      if(!chat)throw Error('No conversation selected.')
      const d=await dialog.showSaveDialog(win,{defaultPath:'conversation.json'});if(d.filePath)await fs.writeFile(d.filePath,JSON.stringify({chat,messages:store.messages(id)},null,2));return
    }
    case 'generate':return generate(input)
    case 'cancel':jobs.get(short.parse(input))?.abort();return
    case 'list':return list(root,str.parse(input))
    case 'read':return read(root,short.parse(input))
    case 'write':{
      const a=z.object({file:short,content:str,original:str.nullable()}).parse(input)
      const dest=await resolveFile(root,a.file,true)
      if(a.original===null)await fs.writeFile(dest,a.content,{flag:'wx'})
      else {if(await read(root,a.file)!==a.original)throw Error('File changed on disk. Reopen it before saving.');await fs.writeFile(dest,a.content)}
      return
    }
    case 'note':{
      const a=z.object({id:z.string().uuid(),kind:z.enum(['Skills','Knowledge Base','Prompt Library','Projects','MCP Servers','Model Arena']),title:short,body:str}).parse(input)
      if(a.kind==='Skills'&&!/^---\r?\n[\s\S]*?^name:\s*\S[\s\S]*?^description:\s*\S[\s\S]*?^---\s*$/m.test(a.body))throw Error('SKILL.md needs name and description in its front matter.')
      store.db.prepare('INSERT OR REPLACE INTO notes VALUES(?,?,?,?)').run(a.id,a.kind,a.title,a.body);return
    }
    case 'removeNote':store.db.prepare('DELETE FROM notes WHERE id=?').run(short.parse(input));return
    case 'importText':{const d=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Text documents',extensions:['txt','md','json','csv','ts','js','py','cs','lua','luau']}]});if(d.canceled)return null;const f=d.filePaths[0];if((await fs.stat(f)).size>200000)throw Error('Limit is 200 KB.');return {title:path.basename(f),body:await fs.readFile(f,'utf8')}}
    case 'backup':{const d=await dialog.showSaveDialog(win,{defaultPath:'dex-backup.sqlite'});if(d.filePath)store.db.prepare('VACUUM INTO ?').run(d.filePath);return}
    case 'ollama':{
      const {op,name,job}=z.object({op:z.enum(['list','pull','remove','show']),name:str.default(''),job:str.default('ollama')}).parse(input)
      const url=new URL(endpoint(store.profile('Ollama').url))
      if(op==='pull'||op==='remove')if(!await approve(`${op==='pull'?'Download (may be several GB)':'Remove'} Ollama model?`,`${name} at ${url.origin}`))return
      const r=await fetch(`${url.origin}/api/${{list:'tags',pull:'pull',remove:'delete',show:'show'}[op]}`,{method:op==='list'?'GET':op==='remove'?'DELETE':'POST',body:op==='list'?undefined:JSON.stringify({model:name}),redirect:'error',signal:AbortSignal.timeout(op==='pull'?3600000:20000)})
      if(!r.ok)throw Error(`Ollama HTTP ${r.status}`)
      if(op==='pull'&&r.body){for await(const chunk of r.body as unknown as AsyncIterable<Uint8Array>)emit(job,new TextDecoder().decode(chunk));return}
      return r.text()
    }
    case 'mcpConnect':{
      const url=endpoint(short.parse(input));if(!await approve('Connect to MCP server?',url))return
      const client=new Client({name:'dex-ai-studio',version:'1.0.0'})
      try{await client.connect(new StreamableHTTPClientTransport(new URL(url),{fetch:(u,i)=>fetch(u,{...i,redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(30000),...(i?.signal?[i.signal]:[])])})}));const capabilities=client.getServerCapabilities()
        const tools=capabilities?.tools?(await client.listTools()).tools:[]
        const resources=capabilities?.resources?(await client.listResources()).resources:[]
        const prompts=capabilities?.prompts?(await client.listPrompts()).prompts:[]
        await clients.get(url)?.close();clients.set(url,client);return {tools,resources,prompts}
      }catch(e){await client.close();throw e}
    }
    case 'mcpClose':{const url=endpoint(short.parse(input));await clients.get(url)?.close();clients.delete(url);return}
    case 'mcpCall':{const a=z.object({url:short,name:short,args:z.record(z.string(),z.unknown())}).parse(input),c=clients.get(endpoint(a.url));if(!c)throw Error('Connect first.');if(await approve(`Execute MCP tool: ${a.name}?`,`${a.url}\n${JSON.stringify(a.args)}`))return c.callTool({name:a.name,arguments:a.args});return}
    case 'terminal':{
      if(!root)throw Error('Select a workspace first.')
      const shell=z.enum(['powershell.exe','cmd.exe']).parse(input)
      if(!await approve('Open an interactive terminal?',`Commands run as your Windows user, starting in ${root}.`))return
      const id=randomUUID(),{spawn}=await import('node-pty')
      const p=spawn(shell,shell==='powershell.exe'?['-NoLogo','-NoProfile']:[],{cwd:root,cols:80,rows:24,env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:process.env.TEMP,USERPROFILE:process.env.USERPROFILE,COMSPEC:process.env.COMSPEC}})
      terminals.set(id,p);p.onData(s=>emit(id,s));p.onExit(()=>{terminals.delete(id);emit(id,'\r\n[process exited]\r\n')});return id
    }
    case 'termInput':{const a=z.object({id:short,data:str}).parse(input);terminals.get(a.id)?.write(a.data);return}
    case 'termSize':{const a=z.object({id:short,cols:z.number().int().min(1).max(1000),rows:z.number().int().min(1).max(500)}).parse(input);terminals.get(a.id)?.resize(a.cols,a.rows);return}
    case 'termClose':terminals.get(short.parse(input))?.kill();return
    case 'git':{const op=z.enum(['status','history','diff','repos','issues','pulls','auth']).parse(input)
      const args={status:['status','--short','--branch'],history:['log','-30','--oneline'],diff:['diff','--no-ext-diff'],repos:['repo','list','--limit','50'],issues:['issue','list'],pulls:['pr','list'],auth:['auth','status']}[op]
      const local=['status','history','diff'].includes(op)
      if(!root&&local)throw Error('Choose a repository workspace first.')
      return (await run(local?'git.exe':'gh.exe',args,{cwd:root||app.getPath('userData'),timeout:20000,windowsHide:true})).stdout}
    default:throw Error('Unknown operation.')
  }
}
app.whenReady().then(async()=>{
  store=openStore(path.join(app.getPath('userData'),'studio.sqlite'))
  session.defaultSession.setPermissionRequestHandler((_a,_b,cb)=>cb(false))
  win=new BrowserWindow({width:1350,height:880,minWidth:800,minHeight:600,backgroundColor:'#111118',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  ipcMain.handle('dex:call',(e,action,input)=>{if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==pathToFileURL(ui).href)throw Error('Invalid sender.');return handle(action,input)})
  await win.loadFile(ui)
})
app.on('window-all-closed',()=>app.quit())
app.on('before-quit',()=>{for(const p of terminals.values())p.kill();for(const c of jobs.values())c.abort()})
