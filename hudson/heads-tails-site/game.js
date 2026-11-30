"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const PALETTE = [
    {id:"gold",name:"Gold",hex:"#e2a839",ink:"#493009",requirement:"Starter"},
    {id:"blue",name:"Blue",hex:"#396eb6",ink:"#ffffff",requirement:"Starter"},
    {id:"green",name:"Green",hex:"#268656",ink:"#ffffff",requirement:"Win a game"},
    {id:"red",name:"Red",hex:"#c33d47",ink:"#ffffff",requirement:"Lose a game"},
    {id:"orange",name:"Orange",hex:"#e87825",ink:"#ffffff",requirement:"Gold + Red"},
    {id:"purple",name:"Purple",hex:"#8856b0",ink:"#ffffff",requirement:"Blue + Red"},
    {id:"lime",name:"Lime",hex:"#a2b742",ink:"#243209",requirement:"Gold + Green"},
    {id:"teal",name:"Teal",hex:"#19a7a0",ink:"#082b2a",requirement:"Blue + Green"}
  ];
  const MIXES = [["gold","red","orange"],["blue","red","purple"],["gold","green","lime"],["blue","green","teal"]];
  const STORAGE_KEY = "heads-tails-collection-v1";
  let mode="computer", human="H", difficulty="medium", chosen="gold";
  let unlocked=new Set(["gold","blue"]), board=[], turn="H", selected=-1;
  let history=[], winner="", winning=[], reward="", busy=false, taskId=0, computerTimer=null;

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || !Array.isArray(saved.unlocked)) return;
      for (const id of saved.unlocked) if (PALETTE.some(p => p.id===id)) unlocked.add(id);
      addMixtures();
      if (unlocked.has(saved.chosen)) chosen=saved.chosen;
    } catch (_) { /* Storage may be unavailable: game still works. */ }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify({unlocked:[...unlocked],chosen})); }
    catch (_) { /* Private browsing may disallow persistence. */ }
  }
  function addMixtures() {
    const newly=[];
    for (const [a,b,c] of MIXES) if (unlocked.has(a)&&unlocked.has(b)&&!unlocked.has(c)) {
      unlocked.add(c);newly.push(c);
    }
    return newly;
  }
  function color(id) {return PALETTE.find(p=>p.id===id) || PALETTE[0];}
  const other = p => p==="H"?"T":"H";
  const inBounds = (r,c) => r>=0&&r<7&&c>=0&&c<7;
  function initialBoard() {
    const b=Array(49).fill("");
    ["HTHTH","T---T","H---H","T---T","HTHTH"].forEach((line,r)=>[...line].forEach((piece,c)=>{
      if (piece!=="-") b[(r+1)*7+c+1]=piece;
    }));
    return b;
  }
  function destinations(b,i) {
    if (i<0 || !b[i]) return [];
    const r=Math.floor(i/7),c=i%7;
    return [[-1,0],[1,0],[0,-1],[0,1]].map(([dr,dc])=>[r+dr,c+dc])
      .filter(([rr,cc])=>inBounds(rr,cc)&&!b[rr*7+cc]).map(([rr,cc])=>rr*7+cc);
  }
  function legalMoves(b,p) {
    const result=[];
    for(let i=0;i<49;i++) if(b[i]===p) for(const to of destinations(b,i)) result.push([i,to]);
    return result;
  }
  function after(b,m,p) {
    const next=b.slice();next[m[0]]="";next[m[1]]=p;return next;
  }
  function findWin(b,p) {
    for(let r=0;r<7;r++) for(let c=0;c<7;c++) if(b[r*7+c]===p) {
      for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
        const rr=r+2*dr,cc=c+2*dc;
        if(inBounds(rr,cc)&&b[(r+dr)*7+c+dc]===p&&b[rr*7+cc]===p)
          return [r*7+c,(r+dr)*7+c+dc,rr*7+cc];
      }
    }
    return [];
  }
  function winningMoves(b,p) {
    return legalMoves(b,p).filter(m=>findWin(after(b,m,p),p).length>0);
  }
  function heuristic(b,p) {
    let score=0;
    for(let r=0;r<7;r++) for(let c=0;c<7;c++) for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      const rr=r+2*dr,cc=c+2*dc;
      if(!inBounds(rr,cc)) continue;
      const line=[b[r*7+c],b[(r+dr)*7+c+dc],b[rr*7+cc]];
      const a=line.filter(x=>x===p).length,o=line.filter(x=>x===other(p)).length;
      if(a&&!o)score+=a===2?15:1;
      if(o&&!a)score-=o===2?17:1;
    }
    for(let i=0;i<49;i++) if(b[i]) {
      const centrality=6-Math.abs(Math.floor(i/7)-3)-Math.abs(i%7-3);
      score+=(b[i]===p?1:-1)*centrality*.24;
    }
    return score;
  }
  function chooseComputerMove(b,p,level) {
    const ms=legalMoves(b,p);
    if(!ms.length) return null;
    if(level==="easy") {
      const w=winningMoves(b,p);
      if(w.length&&Math.random()<.30) return w[Math.floor(Math.random()*w.length)];
      return ms[Math.floor(Math.random()*ms.length)];
    }
    const direct=winningMoves(b,p);
    if(direct.length) return direct[0];
    const op=other(p);
    function ratedMoves(pos,side,max) {
      const options=legalMoves(pos,side).map(m=>{
        const n=after(pos,m,side);
        const victory=findWin(n,side).length>0;
        const estimate=heuristic(n,p)+(victory?(side===p?100000:-100000):0);
        return {m,n,estimate,victory};
      });
      options.sort((a,b)=>side===p?b.estimate-a.estimate:a.estimate-b.estimate);
      // Always include all immediate wins, even if a beam is otherwise limited.
      const subset=options.slice(0,max);
      for(const item of options) if(item.victory&&!subset.includes(item)) subset.push(item);
      return subset;
    }
    if(level==="medium") {
      let best=-Infinity,choice=ms[0];
      for(const m of ms) {
        const n=after(b,m,p);
        const value=heuristic(n,p)-winningMoves(n,op).length*700+winningMoves(n,p).length*25+Math.random()*.01;
        if(value>best){best=value;choice=m;}
      }
      return choice;
    }
    // Hard: beam-limited alpha-beta minimax with four-ply horizon (including root).
    // Immediate wins are terminal and receive priority over positional estimates.
    const cache=new Map();
    function minimax(pos,side,depth,alpha,beta) {
      const key=pos.join("")+side+depth;
      if(cache.has(key))return cache.get(key);
      if(findWin(pos,p).length)return 100000+depth*100;
      if(findWin(pos,op).length)return-100000-depth*100;
      const opts=legalMoves(pos,side);
      if(!opts.length)return side===p?-10000:10000;
      if(depth===0)return heuristic(pos,p)+winningMoves(pos,p).length*16-winningMoves(pos,op).length*20;
      const candidates=ratedMoves(pos,side,depth>=2?11:9);
      let value=side===p?-Infinity:Infinity,cutoff=false;
      for(const item of candidates) {
        const v=minimax(item.n,other(side),depth-1,alpha,beta);
        if(side===p){value=Math.max(value,v);alpha=Math.max(alpha,value);}
        else {value=Math.min(value,v);beta=Math.min(beta,value);}
        if(beta<=alpha){cutoff=true;break;}
      }
      if(!cutoff&&cache.size<16000)cache.set(key,value);
      return value;
    }
    let choice=ms[0],best=-Infinity;
    for(const {m,n} of ratedMoves(b,p,Infinity)) {
      const value=findWin(n,p).length?100000:minimax(n,op,3,-Infinity,Infinity);
      if(value>best){best=value;choice=m;}
    }
    return choice;
  }
  function show(screen) {
    for(const id of ["menu","setup","game"])$(id).classList.toggle("hidden",id!==screen);
  }
  function renderPalette(id) {
    const area=$(id),frag=document.createDocumentFragment();
    for(const item of PALETTE) {
      const available=unlocked.has(item.id);
      const btn=document.createElement("button");btn.type="button";
      btn.className="swatch"+(chosen===item.id?" selected":"")+(!available?" locked":"");
      btn.disabled=!available;
      btn.setAttribute("aria-pressed",String(chosen===item.id));
      btn.setAttribute("aria-label",item.name+(available?chosen===item.id?", selected":", unlocked":", locked. "+item.requirement));
      const coin=document.createElement("span");coin.className="coin";
      coin.style.setProperty("--coin",available?item.hex:"#718388");coin.style.setProperty("--ink",available?item.ink:"#fff");
      coin.textContent=available?"H":"🔒";coin.setAttribute("aria-hidden","true");
      const label=document.createElement("strong");label.textContent=item.name;
      const state=document.createElement("small");state.textContent=available?(chosen===item.id?"✓ Selected":"Unlocked"):item.requirement;
      btn.append(coin,label,state);
      btn.addEventListener("click",()=>{if(!available)return;chosen=item.id;save();renderPalettes();});
      frag.appendChild(btn);
    }
    area.replaceChildren(frag);
  }
  function renderPalettes(){renderPalette("menu-palette");renderPalette("setup-palette");$("collection-count").textContent=unlocked.size+" of 8 unlocked";}
  function renderSetup(){
    for(const btn of document.querySelectorAll("[data-side]")){
      btn.classList.toggle("chosen",btn.dataset.side===human);
      btn.setAttribute("aria-pressed",String(btn.dataset.side===human));
    }
    for(const btn of document.querySelectorAll("[data-difficulty]")){
      btn.classList.toggle("chosen",btn.dataset.difficulty===difficulty);
      btn.setAttribute("aria-pressed",String(btn.dataset.difficulty===difficulty));
    }
    $("side-group").classList.toggle("hidden",mode==="local");
    $("difficulty-group").classList.toggle("hidden",mode==="local");
    $("setup-subtitle").textContent=mode==="local"?"Two people, one device. Heads moves first.":"Choose your side, difficulty, and coin color.";
    $("difficulty-description").textContent=({easy:"Casual play with random moves.",medium:"Finds wins and blocks immediate threats.",hard:"Searches multiple turns ahead and anticipates your moves."})[difficulty];
    renderPalettes();
  }
  function configure(newMode){mode=newMode;human="H";renderSetup();show("setup");}
  function cancelComputer(){taskId++;if(computerTimer!==null)clearTimeout(computerTimer);computerTimer=null;busy=false;}
  function startGame(){
    cancelComputer();board=initialBoard();turn="H";selected=-1;history=[];winner="";winning=[];reward="";
    show("game");renderBoard();scheduleComputer();
  }
  function coinFor(p) {
    if(mode==="computer") return color(p===human?chosen:p==="H"?"gold":"blue");
    return color(p==="H"?chosen:"blue");
  }
  function finish(result) {
    winner=result;
    if(mode!=="computer"||result==="draw")return;
    const unlockId=result===human?"green":"red";
    const old=new Set(unlocked);
    unlocked.add(unlockId);addMixtures();
    const earned=[...unlocked].filter(x=>!old.has(x));
    if(earned.length){reward="🎉 New colors unlocked: "+earned.map(id=>color(id).name).join(", ")+"!";save();renderPalettes();}
  }
  function doMove(m){
    if(winner)return;
    history.push({board:board.slice(),turn});
    board=after(board,m,turn);selected=-1;winning=findWin(board,turn);reward="";
    if(winning.length)finish(turn);
    else {turn=other(turn);if(!legalMoves(board,turn).length)finish("draw");}
    renderBoard();scheduleComputer();
  }
  function scheduleComputer(){
    if(mode!=="computer"||winner||turn===human||busy)return;
    busy=true;renderBoard();
    const id=taskId;
    computerTimer=setTimeout(()=>{
      computerTimer=null;
      if(id!==taskId||winner||turn===human)return;
      const m=chooseComputerMove(board,turn,difficulty);
      busy=false;
      if(m)doMove(m);
      else {finish("draw");renderBoard();}
    },250);
  }
  function clickCell(i){
    if(winner||busy||(mode==="computer"&&turn!==human))return;
    if(selected>=0&&destinations(board,selected).includes(i)){doMove([selected,i]);return;}
    if(board[i]===turn){selected=selected===i?-1:i;renderBoard();}
    else if(selected>=0){$("status").textContent="Choose a highlighted adjacent square.";}
  }
  function renderBoard(){
    const valid=selected>=0?destinations(board,selected):[];
    const frag=document.createDocumentFragment();
    for(let i=0;i<49;i++) {
      const square=document.createElement("button");square.type="button";
      square.className="square"+((Math.floor(i/7)+i%7)%2?" alternate":"")+(selected===i?" selected":"")+(valid.includes(i)?" legal":"")+(winning.includes(i)?" winning":"");
      square.disabled=!!winner||busy||(mode==="computer"&&turn!==human);
      square.setAttribute("aria-label","Row "+(Math.floor(i/7)+1)+", column "+(i%7+1)+": "+(board[i]==="H"?"Heads":board[i]==="T"?"Tails":"empty")+(valid.includes(i)?", valid move":""));
      square.setAttribute("aria-pressed",String(selected===i));
      if(board[i]) {
        const item=coinFor(board[i]),coin=document.createElement("span");
        coin.className="coin coin-board";coin.style.setProperty("--coin",item.hex);coin.style.setProperty("--ink",item.ink);
        coin.textContent=board[i];coin.setAttribute("aria-hidden","true");square.appendChild(coin);
      }
      square.addEventListener("click",()=>clickCell(i));frag.appendChild(square);
    }
    $("board").replaceChildren(frag);
    for(const p of ["H","T"]){
      const item=coinFor(p),coin=$("player-coin-"+p);
      coin.style.setProperty("--coin",item.hex);coin.style.setProperty("--ink",item.ink);
      $("player-"+p).classList.toggle("active",!winner&&turn===p);
      $("player-label-"+p).textContent=mode==="computer"?(p===human?"You":"Computer"):(p==="H"?"Player 1":"Player 2");
    }
    $("move-number").textContent="Move "+(history.length+1);
    $("undo").disabled=!history.length||busy;
    let message;
    if(winner==="draw") message="Draw — no legal moves remain.";
    else if(winner) message=mode==="computer"?(winner===human?"You win! Three in a row!":"Computer wins! Three in a row!"):(winner==="H"?"Heads":"Tails")+" wins! Three in a row!";
    else if(busy)message="Computer is thinking…";
    else if(selected>=0)message="Choose a highlighted adjacent square.";
    else message=(turn==="H"?"Heads":"Tails")+" to move"+(mode==="computer"?" — your turn!":" — select a piece.");
    $("status").textContent=message;
    $("reward").classList.toggle("hidden",!reward);$("reward").textContent=reward;
  }
  function undo(){
    if(!history.length)return;
    cancelComputer();
    // In computer matches, undo the last full human/computer pair where possible.
    let last=null;
    do{last=history.pop();board=last.board.slice();turn=last.turn;}while(mode==="computer"&&turn!==human&&history.length);
    selected=-1;winner="";winning=[];reward="";renderBoard();scheduleComputer();
  }
  $("vs-human").addEventListener("click",()=>configure("local"));
  $("vs-computer").addEventListener("click",()=>configure("computer"));
  $("back-menu").addEventListener("click",()=>show("menu"));
  $("game-menu").addEventListener("click",()=>{cancelComputer();renderPalettes();show("menu");});
  for(const btn of document.querySelectorAll("[data-side]"))btn.addEventListener("click",()=>{human=btn.dataset.side;renderSetup();});
  for(const btn of document.querySelectorAll("[data-difficulty]"))btn.addEventListener("click",()=>{difficulty=btn.dataset.difficulty;renderSetup();});
  $("start-game").addEventListener("click",startGame);
  $("new-game").addEventListener("click",startGame);
  $("undo").addEventListener("click",undo);
  restore();renderPalettes();show("menu");
})();
