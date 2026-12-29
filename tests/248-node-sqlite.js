const j=x=>console.log(JSON.stringify(x));

const {DatabaseSync}=require("node:sqlite");
const db=new DatabaseSync(":memory:");
db.exec("create table t (a integer, b text)");
const ins=db.prepare("insert into t values (?, ?)");
j(ins.run(1,"x").changes); ins.run(2,"y");
j(db.prepare("select a, b from t order by a").all().map(r=>[r.a,r.b]));
j(db.prepare("select b from t where a = ?").get(2).b);
j(db.prepare("update t set b = ? where a = ?").run("z",1).changes);
j(db.prepare("delete from t where a = ?").run(2).changes);
j(db.prepare("select a from t").all().length);
db.close();
