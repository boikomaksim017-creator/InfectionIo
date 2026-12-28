import { readFileSync } from 'node:fs';

// D1 statement interface over the same SQL schema for the GitHub-hosted runner.
export async function database(){
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0001_match_reports.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0002_match_history.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0003_match_performance.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0004_player_profiles.sql',import.meta.url),'utf8'));
  return {
    batch:async statements=>Promise.all(statements.map(s=>s.run())),
    close:()=>db.close(),
    prepare(sql){
      const statement=db.prepare(sql);
      return {bind(...args){
        return {
          first:async()=>statement.get(...args),
          run:async()=>({meta:statement.run(...args)})
        };
      }};
    }
  };
}
