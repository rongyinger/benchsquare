'use strict';
const assert=require('node:assert/strict'),M=require('./leaderboard-model.js');
const teams=[{id:'c',name:'丙',score:9520,valid:3,achievedAt:3},{id:'a',name:'甲',score:9685,valid:3,achievedAt:2},{id:'d',name:'丁',score:9400,valid:4,achievedAt:4},{id:'b',name:'乙',score:9520,valid:6,achievedAt:1},{id:'pending',name:'待评分',score:null,valid:4},{id:'zero',name:'零道',score:9900,valid:0}];
const before=JSON.stringify(teams),ranked=M.rank(teams);
assert.deepEqual(ranked.map(t=>[t.id,t.rank]),[['a',1],['b',2],['c',2],['d',4]]);
assert.equal(JSON.stringify(teams),before);
assert.deepEqual(M.select(teams,{query:' 丙 '}).rows.map(t=>t.rank),[2]);
assert.deepEqual(M.select(teams,{mine:true,teamId:'d'}).rows.map(t=>t.rank),[4]);
assert.equal(M.select(teams,{mine:true,teamId:'missing'}).total,0);
const sample=M.fixtures('test',{id:'mine',name:'我的队',members:['我']});
assert.equal(M.select(sample).rows.length,10);assert.equal(M.select(sample).remaining,10);
assert.equal(M.select(sample,{expanded:true}).rows.length,20);
assert.equal(M.select(sample,{query:'新知'}).rows[0].rank,20);
assert.equal(M.select(sample,{query:'新知'}).remaining,0);
assert.equal(M.select(sample,{mine:true,teamId:sample.at(-1).id}).rows[0].rank,20);
assert.equal(M.select(sample,{mine:true,teamId:'mine'}).rows[0].rank,6);
assert.equal(M.select([]).rows.length,0);assert.equal(M.select([]).remaining,0);
const tied=sample.slice(0,11).map((t,i)=>({...t,score:10000-(i===10?9:i)*10}));
assert.equal(M.select(tied).rows.length,11,'all teams tied at tenth remain visible');
assert.equal(M.select(tied).remaining,0);
console.log('Leaderboard passed: eligibility, precision, stable ties, immutable input, global filtered ranks, top-ten folding and own team.');

assert.deepEqual(M.rank([{id:'one',score:9300,valid:1,achievedAt:1},{id:'two',score:9400,valid:2,achievedAt:1},{id:'zero',score:9900,valid:0},{id:'pending',score:null,valid:1}]).map(t=>t.id),['two','one']);
assert.equal(M.fixtures('test')[0].valid,1);assert.equal(M.fixtures('test')[1].valid,2);
const results=[
 {id:'one',competitionId:'event',teamId:'team',revision:1,status:'已录用',submittedAt:'2026-11-01',reviews:[{revision:1,to:'已录用',score:80,at:'2026-11-02'}]},
 {id:'two',competitionId:'event',teamId:'team',revision:2,status:'已通过',submittedAt:'2026-11-03',reviews:[{revision:2,to:'已通过',score:90,at:'2026-11-04'}]},
 {id:'three',competitionId:'event',teamId:'team',revision:1,status:'未通过',reviews:[{revision:1,to:'未通过',at:'2026-11-04'}]},
 {id:'four',competitionId:'other',teamId:'team',revision:1,status:'已录用',reviews:[{revision:1,to:'已录用',score:99,at:'2026-11-04'}]}
];
const [team]=M.aggregate([{id:'team',name:'测试团队'}],results,'event');
assert.equal(team.score,17000);
assert.equal(team.valid,2);
assert.equal(M.aggregate([{id:'team'}],results.map(r=>({...r,status:'未通过'})),'event')[0].valid,2,'a final score, including on a legacy status, establishes acceptance');

const fresh={competitionId:'event',teamId:'team',revision:2,status:'终检中',reviews:[{revision:1,score:99,at:'2026-11-01'},{revision:2,to:'已审核',score:0,at:'2026-11-05'}]};
assert.deepEqual([M.aggregate([{id:'team'}],[fresh],'event')[0].valid,M.aggregate([{id:'team'}],[fresh],'event')[0].score],[1,0]);
assert.equal(M.aggregate([{id:'team'}],[{...fresh,revision:3}],'event')[0].valid,0);
