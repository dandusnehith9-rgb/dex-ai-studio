import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import {
  defaults,
  type Chat,
  type Message,
  type Provider,
  type Profile,
  type Project,
} from "../src/shared";

const notes = sqliteTable("notes", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
});
export function openStore(path: string) {
  const db = new DatabaseSync(path);
  const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
  if (version > 4) {
    db.close();
    throw Error("This database requires a newer DEX AI Studio version.");
  }
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    BEGIN;
    CREATE TABLE IF NOT EXISTS profiles(provider TEXT PRIMARY KEY,url TEXT NOT NULL,model TEXT NOT NULL,secret TEXT);
    CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,title TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,pinned INTEGER DEFAULT 0,archived INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS messages(chat TEXT REFERENCES chats(id) ON DELETE CASCADE,role TEXT NOT NULL,content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS embeddings(key TEXT PRIMARY KEY,vector TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS executions(id INTEGER PRIMARY KEY,chat TEXT,tool TEXT,status TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
    ${version < 2 ? "ALTER TABLE messages ADD COLUMN image TEXT;" : ""}
    CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL,folder TEXT NOT NULL,instructions TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,entries TEXT NOT NULL);
    ${version < 3 ? "ALTER TABLE chats ADD COLUMN project TEXT REFERENCES projects(id);" : ""}
    CREATE VIRTUAL TABLE IF NOT EXISTS documents USING fts5(id UNINDEXED,title,body);
    CREATE TRIGGER IF NOT EXISTS index_note AFTER INSERT ON notes WHEN NEW.kind='Knowledge Base' BEGIN
      DELETE FROM documents WHERE id=NEW.id;
      INSERT INTO documents VALUES(NEW.id,NEW.title,NEW.body);
    END;
    CREATE TRIGGER IF NOT EXISTS unindex_note AFTER DELETE ON notes BEGIN DELETE FROM documents WHERE id=OLD.id; END;
    ${version < 3 ? "INSERT INTO documents SELECT id,title,body FROM notes WHERE kind='Knowledge Base';" : ""}
    ${version < 4 ? "ALTER TABLE chats ADD COLUMN mode TEXT NOT NULL DEFAULT 'Agent';" : ""}
    PRAGMA user_version=4; COMMIT;`);
  const orm = drizzle(async (sql, params, method) => {
    const statement = db.prepare(sql);
    statement.setReturnArrays(true);
    if (method === "run") {
      statement.run(...params);
      return { rows: [] };
    }
    return { rows: statement.all(...params) };
  });
  function profile(provider: Provider): Profile & { secret?: string } {
    return (
      (db
        .prepare("SELECT * FROM profiles WHERE provider=?")
        .get(provider) as unknown as ReturnType<typeof profile>) || {
        provider,
        url: defaults[provider],
        model: "",
      }
    );
  }
  return {
    db,
    profile,
    projects: (): Project[] =>
      db
        .prepare("SELECT * FROM projects ORDER BY name")
        .all()
        .map(
          (row) =>
            ({ ...row, entries: JSON.parse(String(row.entries)) }) as Project,
        ),
    profiles: () =>
      Object.keys(defaults).map((name) => {
        const { secret, ...p } = profile(name as Provider);
        return { ...p, hasKey: !!secret };
      }),
    chats: () =>
      db
        .prepare("SELECT * FROM chats ORDER BY pinned DESC,rowid DESC")
        .all() as unknown as Chat[],
    messages: (id: string) =>
      db
        .prepare(
          "SELECT role,content,image FROM messages WHERE chat=? ORDER BY rowid",
        )
        .all(id) as unknown as Message[],
    append: (
      id: string,
      role: string,
      content: string,
      image: string | null = null,
    ) =>
      db
        .prepare(
          "INSERT INTO messages(chat,role,content,image) VALUES(?,?,?,?)",
        )
        .run(id, role, content, image),
    create: (p: Provider, m: string, title: string) => {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO chats(id,title,provider,model,project) VALUES(?,?,?,?,(SELECT value FROM settings WHERE key='project' AND value<>''))",
      ).run(id, title, p, m);
      return id;
    },
    copy(
      chat: Pick<Chat, "provider" | "model" | "mode">,
      messages: Message[],
      title: string,
    ) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const id = this.create(chat.provider, chat.model, title);
        if (chat.mode)
          db.prepare("UPDATE chats SET mode=? WHERE id=?").run(chat.mode, id);
        for (const message of messages)
          this.append(id, message.role, message.content, message.image);
        db.exec("COMMIT");
        return id;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    notes: () => orm.select().from(notes).all(),
    setting: (key: string) =>
      String(
        db.prepare("SELECT value FROM settings WHERE key=?").get(key)?.value ||
          "",
      ),
    set: (key: string, value: string) =>
      db.prepare("INSERT OR REPLACE INTO settings VALUES(?,?)").run(key, value),
  };
}
