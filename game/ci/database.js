import { readFileSync } from 'node:fs';

// D1 statement interface over the same SQL schema for the GitHub-hosted runner.
export async function database(){
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
  return {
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
