import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { drizzle } from 'drizzle-orm/sqlite-proxy'
import { sqliteTable,text } from 'drizzle-orm/sqlite-core'
import { defaults,type Chat,type Message,type Provider,type Profile } from '../src/shared'

const notes=sqliteTable('notes',{id:text('id').primaryKey(),kind:text('kind').notNull(),title:text('title').notNull(),body:text('body').notNull()})
export function openStore(path:string){
  const db=new DatabaseSync(path)
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    BEGIN;
    CREATE TABLE IF NOT EXISTS profiles(provider TEXT PRIMARY KEY,url TEXT NOT NULL,model TEXT NOT NULL,secret TEXT);
    CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,title TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,pinned INTEGER DEFAULT 0,archived INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS messages(chat TEXT REFERENCES chats(id) ON DELETE CASCADE,role TEXT NOT NULL,content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS executions(id INTEGER PRIMARY KEY,chat TEXT,tool TEXT,status TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
    PRAGMA user_version=1; COMMIT;`)
  const orm=drizzle(async(sql,params,method)=>{
    const statement=db.prepare(sql)
    statement.setReturnArrays(true)
    if(method==='run'){statement.run(...params);return {rows:[]}}
    return {rows:statement.all(...params)}
  })
  function profile(provider:Provider):Profile & {secret?:string}{
    return db.prepare('SELECT * FROM profiles WHERE provider=?').get(provider) as unknown as ReturnType<typeof profile> || {provider,url:defaults[provider],model:''}
  }
  return {db,profile,
    profiles:()=>Object.keys(defaults).map(name=>{const {secret,...p}=profile(name as Provider);return {...p,hasKey:!!secret}}),
    chats:()=>db.prepare('SELECT * FROM chats ORDER BY pinned DESC,rowid DESC').all() as unknown as Chat[],
    messages:(id:string)=>db.prepare('SELECT role,content FROM messages WHERE chat=? ORDER BY rowid').all(id) as unknown as Message[],
    append:(id:string,role:string,content:string)=>db.prepare('INSERT INTO messages VALUES(?,?,?)').run(id,role,content),
    create:(p:Provider,m:string,title:string)=>{const id=randomUUID();db.prepare('INSERT INTO chats(id,title,provider,model) VALUES(?,?,?,?)').run(id,title,p,m);return id},
    notes:()=>orm.select().from(notes).all(),
    setting:(key:string)=>String(db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value||''),
    set:(key:string,value:string)=>db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(key,value)
  }
}
