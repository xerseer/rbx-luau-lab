(function(){
"use strict";
const T = Lab.subject({
  id:'interp', title:'Interpreters & DSLs', glyph:'interp', level:'Advanced',
  blurb:'Building a small language in Luau: tokenizers, recursive-descent and Pratt parsers, syntax trees, evaluation with variables, compiling to closures, a stack VM and a game command language.'
});

T({
  id:'ip-tokens', title:'Tokenizing text', short:'"2 + x*3" → { NUM 2, OP +, NAME x, ... }', sig:'string.find(src, "^%d+", pos) in a loop',
  ex:{code:`
local function Tokenize(src: string)
    local tokens, pos = {}, 1
    while pos <= #src do
        local ws = src:match("^%s+", pos)
        if ws then
            pos += #ws
        else
            local num = src:match("^%d+%.?%d*", pos)
            local name = src:match("^[%a_][%w_]*", pos)
            if num then
                table.insert(tokens, { kind = "num", value = tonumber(num) })
                pos += #num
            elseif name then
                table.insert(tokens, { kind = "name", value = name })
                pos += #name
            else
                table.insert(tokens, { kind = "op", value = src:sub(pos, pos) })
                pos += 1
            end
        end
    end
    return tokens
end

for _, t in Tokenize("dmg * 1.5 + 10") do print(t.kind, t.value) end`,
  steps:[
    ['for _, t in Tokenize', 'Turn a string into a list of <b>tokens</b>: the "words" of the language.'],
    ['local name = src:match', 'At position 1, <code>^[%a_][%w_]*</code> matches "dmg", a name.', {pos:'1'}],
    ['table.insert(tokens, { kind = "name"', '', {tokens:'{ name dmg }', pos:'4'}],
    ['local ws = src:match', 'Spaces are skipped.', {pos:'5'}],
    ['table.insert(tokens, { kind = "op"', 'Anything else is a one-character operator.', {tokens:'{ name dmg, op * }'}],
    ['table.insert(tokens, { kind = "num"', '"1.5" matches the number pattern and is converted with <code>tonumber</code>.', {tokens:'{ name dmg, op *, num 1.5 }'}],
    ['for _, t in Tokenize', 'The parser will work on this list, not on raw characters.', {tokens:'{ name dmg, op *, num 1.5, op +, num 10 }'}, ['name dmg', 'op *', 'num 1.5', 'op +', 'num 10']],
  ]},
  body:`<p>Every language implementation starts by splitting source text into <b>tokens</b>: numbers, names, operators, strings. Working with tokens instead of characters makes everything after it far simpler.</p>
<p>Luau patterns anchored with <code>^</code> and given a start position (<code>src:match("^%d+", pos)</code>) match only at that position, which is exactly what a tokenizer needs.</p>`,
  uses:[`<b>Admin and chat commands</b>, formula fields in config, quest scripts, dialogue markup.`],
  gotchas:[`<code>^</code> together with an <code>init</code> argument anchors at <code>init</code> in Luau's <code>string.match</code>, so this works. Test it if you port to another Lua.`,
           `Record the position of each token so error messages can say where the problem is.`]
});

T({
  id:'ip-parse', title:'Recursive-descent parsing', short:'one function per precedence level', sig:'expr → term (("+"|"-") term)*   ·   term → factor (("*"|"/") factor)*',
  ex:{code:`
local tokens, i = { 2, "+", 3, "*", 4 }, 1
local function peek() return tokens[i] end
local function take() i += 1 return tokens[i - 1] end

local Factor, Term, Expr
function Factor() return { num = take() } end
function Term()
    local node = Factor()
    while peek() == "*" do take() node = { op = "*", left = node, right = Factor() } end
    return node
end
function Expr()
    local node = Term()
    while peek() == "+" do take() node = { op = "+", left = node, right = Term() } end
    return node
end

local tree = Expr()
print(tree.op, tree.left.num, tree.right.op, tree.right.left.num, tree.right.right.num)`,
  steps:[
    ['local tree = Expr()', 'Parse <code>2 + 3 * 4</code>. Start at the lowest-precedence rule.'],
    ['local node = Term()', '<code>Expr</code> asks for a Term first…'],
    ['function Factor()', '…which asks for a Factor: the number 2.', {i:'2'}],
    ['while peek() == "*"', 'The next token is "+", not "*", so Term is done: just 2.'],
    ['while peek() == "+"', 'Expr sees "+", takes it, and asks for another Term.', {i:'3'}],
    ['node = { op = "*"', 'That Term reads 3, sees "*", and builds <code>3 * 4</code> <b>before</b> returning. Higher precedence binds tighter.', {i:'6'}],
    ['node = { op = "+"', 'Expr builds <code>2 + (3 * 4)</code>.', {tree:'+ (2, * (3, 4))'}],
    ['print(tree.op', '', null, '+ 2 * 3 4'],
  ]},
  body:`<p>A <b>recursive-descent parser</b> has one function per grammar rule, from lowest precedence (<code>+</code>) to highest (numbers and brackets). Each function calls the next level down for its operands, so higher-precedence operators get grouped first, automatically.</p>
<p>The output is a <b>syntax tree</b> (AST): nested tables that record the structure. <code>2 + 3 * 4</code> becomes "+ of 2 and (× of 3 and 4)".</p>`,
  uses:[`<b>Formula strings</b> in config: <code>"base * level ^ 1.2"</code>.`,
        `<b>Condition languages</b> for quests: <code>"kills >= 10 and hasItem"</code>.`],
  gotchas:[`Add a <code>Factor</code> case for <code>(</code> … <code>)</code> that calls <code>Expr</code> again. That's what makes it recursive.`,
           `Always check that all tokens were consumed at the end, or <code>2 3</code> parses silently as <code>2</code>.`]
});

T({
  id:'ip-eval', title:'Evaluating a syntax tree', short:'walk the tree, compute values', sig:'Eval(node, env) -> value',
  ex:{code:`
local function Eval(node, env)
    if node.num then return node.num end
    if node.var then
        local v = env[node.var]
        if v == nil then error("unknown variable " .. node.var, 0) end
        return v
    end
    local a, b = Eval(node.left, env), Eval(node.right, env)
    if node.op == "+" then return a + b end
    if node.op == "*" then return a * b end
    error("bad op " .. tostring(node.op), 0)
end

-- tree for: base * level + 5
local tree = { op = "+", left = { op = "*", left = { var = "base" }, right = { var = "level" } }, right = { num = 5 } }
print(Eval(tree, { base = 12, level = 3 }))
print(pcall(Eval, tree, { base = 12 }))`,
  steps:[
    ['local tree =', 'A tree for <code>base * level + 5</code>, as the parser would produce.'],
    ['print(Eval(tree, { base = 12, level = 3 }))', 'Evaluate with an <b>environment</b>: the variables the formula can see.', {env:'{ base = 12, level = 3 }'}],
    ['local a, b = Eval(node.left', 'The root is "+". Evaluate both sides first, recursively.'],
    ['local v = env[node.var]', 'Leaves that are variables are looked up in the environment: 12 and 3, so 12 × 3 = 36.'],
    ['if node.op == "+"', '36 + 5.'],
    ['print(Eval(tree, { base = 12, level = 3 }))', '', null, '41'],
    ['print(pcall(Eval', 'A missing variable gives a clear error, not a nil-maths crash.', null, 'false unknown variable level'],
  ]},
  body:`<p>An <b>interpreter</b> walks the syntax tree: numbers evaluate to themselves, variables are looked up in an environment table, and operators evaluate their children and combine the results. Recursion follows the tree's shape exactly.</p>
<p>Because formulas only see the environment you pass in, they're <b>sandboxed</b>. They can't touch anything else in your game.</p>`,
  uses:[`<b>Designer-editable formulas</b> for damage, prices and XP.`,
        `<b>Safe scripting</b> for user-made content, with no <code>loadstring</code> needed.`],
  gotchas:[`Untrusted input can still be expensive (deeply nested trees). Limit length and depth.`,
           `Evaluating the same tree thousands of times? Compile it to a closure (later topic).`]
});

T({
  id:'ip-pratt', title:'Pratt parsing (precedence climbing)', short:'one loop handles every operator', sig:'ParseExpr(minPrec): while prec(op) >= minPrec do ... end',
  ex:{code:`
local PREC = { ["+"] = 1, ["-"] = 1, ["*"] = 2, ["/"] = 2, ["^"] = 3 }
local RIGHT = { ["^"] = true }

local tokens, i = { 2, "^", 3, "^", 2, "-", 1 }, 1

local function Parse(minPrec)
    local left = tokens[i]; i += 1
    while PREC[tokens[i]] and PREC[tokens[i]] >= minPrec do
        local op = tokens[i]; i += 1
        local nextMin = if RIGHT[op] then PREC[op] else PREC[op] + 1
        local right = Parse(nextMin)
        left = if op == "^" then left ^ right elseif op == "-" then left - right
            elseif op == "+" then left + right elseif op == "*" then left * right else left / right
    end
    return left
end

print(Parse(1))`,
  steps:[
    ['local PREC', 'All operators in one table: precedence, plus which ones group right-to-left.', {PREC:'+ - : 1 · * / : 2 · ^ : 3'}],
    ['print(Parse(1))', 'Parse <code>2 ^ 3 ^ 2 - 1</code>.'],
    ['local nextMin =', '<code>^</code> is right-associative, so the right side may include another <code>^</code> at the same level.'],
    ['local right = Parse(nextMin)', 'So <code>3 ^ 2</code> is grouped first: 9.', {right:'9'}],
    ['left = if op ==', '2 ^ 9 = 512. Back in the outer loop, "-" has precedence 1 ≥ 1, so it continues.', {left:'512'}],
    ['print(Parse(1))', '512 − 1.', null, '511'],
  ]},
  body:`<p>Writing one function per precedence level gets long when you have many operators. A <b>Pratt parser</b> (precedence climbing) uses a single loop and a precedence table. It keeps absorbing operators while they bind at least as tightly as the current minimum, and recursion handles the tighter ones.</p>
<p>Right-associative operators like <code>^</code> (where <code>2^3^2 = 2^(3^2)</code>) just recurse with the same minimum instead of one higher. This example evaluates while parsing, but it could just as easily build a tree.</p>`,
  uses:[`<b>Expression languages</b> with many operators: comparisons, logic, maths.`],
  gotchas:[`Unary minus and brackets need a "prefix" step before the loop. Real Pratt parsers have a table of prefix handlers too.`]
});

T({
  id:'ip-commands', title:'A game command language', short:'"give Ana coins 50"', sig:'Commands[name] = { args = { "player", "string", "number" }, run = fn }',
  ex:{code:`
local players = { ana = { coins = 0 }, bo = { coins = 10 } }

local Commands = {
    give = { args = { "player", "string", "number" }, run = function(p, what, n)
        p[what] = (p[what] or 0) + n
        return \`gave {n} {what}\`
    end },
}

local Parsers = {
    player = function(s) return players[s:lower()] end,
    number = function(s) return tonumber(s) end,
    string = function(s) return s end,
}

local function Run(line)
    local words = string.split(line, " ")
    local cmd = Commands[table.remove(words, 1)]
    if not cmd then return "unknown command" end
    local args = {}
    for index, kind in cmd.args do
        local value = words[index] and Parsers[kind](words[index])
        if value == nil then return \`argument {index} should be a {kind}\` end
        args[index] = value
    end
    return cmd.run(table.unpack(args))
end

print(Run("give Ana coins 50"))
print(Run("give Zed coins 50"))
print(Run("give Bo coins lots"))
print(players.ana.coins)`,
  steps:[
    ['local Commands', 'Each command declares its argument <b>types</b> and a function. Adding a command is adding data.'],
    ['local Parsers', 'Each argument type has a parser that turns text into a value, or nil if it\'s invalid.'],
    ['print(Run("give Ana coins 50"))', '"give" picks the command. The words are checked one by one against the declared types.', {words:'{ "Ana", "coins", "50" }'}],
    ['return cmd.run', 'All valid: run it with real values (a player table, a string, a number).', {args:'{ ana, "coins", 50 }'}, 'gave 50 coins'],
    ['print(Run("give Zed coins 50"))', 'There\'s no player Zed, so the player parser returns nil.', null, 'argument 1 should be a player'],
    ['print(Run("give Bo coins lots"))', '"lots" isn\'t a number.', null, 'argument 3 should be a number'],
    ['print(players.ana.coins)', '', null, '50'],
  ]},
  body:`<p>Many games need a small <b>domain-specific language</b> (DSL): admin commands, debug consoles, cheat codes for testing. A declarative command table (name, typed arguments, handler) plus per-type parsers gives you validation, helpful errors and easy expansion. Libraries like Cmdr are built on this idea.</p>`,
  uses:[`<b>Admin and debug consoles</b>, QA cheat commands (gated to testers!).`],
  gotchas:[`Check permissions <b>on the server</b> before running any command. Never trust a client-side "is admin" flag.`,
           `<code>string.split</code> is a Roblox addition. Pure Luau elsewhere needs <code>gmatch("%S+")</code>.`]
});

T({
  id:'ip-compile', title:'Compiling to closures', short:'turn the tree into nested functions once', sig:'Compile(node) -> function(env) ... end',
  ex:{code:`
local function Compile(node)
    if node.num then
        local n = node.num
        return function() return n end
    elseif node.var then
        local name = node.var
        return function(env) return env[name] end
    end
    local left, right = Compile(node.left), Compile(node.right)
    if node.op == "+" then return function(env) return left(env) + right(env) end end
    if node.op == "*" then return function(env) return left(env) * right(env) end end
    error("bad op", 0)
end

local tree = { op = "+", left = { op = "*", left = { var = "base" }, right = { var = "level" } }, right = { num = 5 } }
local xpFor = Compile(tree)

for level = 1, 3 do print(xpFor({ base = 12, level = level })) end`,
  steps:[
    ['local xpFor = Compile(tree)', 'Walk the tree <b>once</b>, building a closure for every node.'],
    ['return function(env) return env[name] end', 'Variable nodes become tiny functions that already know their variable\'s name.'],
    ['if node.op == "+"', 'Operator nodes become functions that call their children\'s functions. The "which op is this?" check happened at compile time, not on every run.', {xpFor:'function (base * level + 5)'}],
    ['for level = 1, 3', 'Running it is just function calls, with no tree inspection.', null, ['17', '29', '41']],
  ]},
  body:`<p>Walking a tree re-checks every node's type on every evaluation. <b>Compiling to closures</b> moves that work to a one-off compile step. Each node becomes a function specialised for exactly what it does, holding its children's functions as upvalues.</p>
<p>It's a big speed-up for formulas evaluated thousands of times (per entity, per frame), and it's still completely sandboxed.</p>`,
  uses:[`<b>Hot formulas</b>: damage, AI scoring, procedural rules.`],
  gotchas:[`Compile once and cache by source string. Compiling per call throws the benefit away.`]
});

T({
  id:'ip-vm', title:'A tiny stack machine', short:'bytecode + a loop', sig:'{ "push", 2, "push", 3, "add" }',
  ex:{code:`
local function Run(code)
    local stack, pc = {}, 1
    while pc <= #code do
        local op = code[pc]
        if op == "push" then
            table.insert(stack, code[pc + 1])
            pc += 2
        else
            local b, a = table.remove(stack), table.remove(stack)
            if op == "add" then table.insert(stack, a + b)
            elseif op == "mul" then table.insert(stack, a * b) end
            pc += 1
        end
    end
    return stack[1]
end

-- (2 + 3) * 4
print(Run({ "push", 2, "push", 3, "add", "push", 4, "mul" }))`,
  steps:[
    ['print(Run(', 'Bytecode is a flat list of instructions. No tree at all.', {code:'push 2 · push 3 · add · push 4 · mul'}],
    ['table.insert(stack, code[pc + 1])', '<code>push</code> puts a value on the stack.', {stack:'{ 2 }', pc:'3'}],
    ['table.insert(stack, code[pc + 1])', '', {stack:'{ 2, 3 }', pc:'5'}],
    ['if op == "add"', '<code>add</code> pops two values and pushes their sum.', {stack:'{ 5 }', pc:'6'}],
    ['elseif op == "mul"', 'Push 4, then <code>mul</code>: 5 × 4.', {stack:'{ 20 }', pc:'9'}],
    ['print(Run(', '', null, '20'],
  ]},
  body:`<p>Real language runtimes (including Luau itself) compile to <b>bytecode</b>: a flat list of simple instructions run by a loop, the <b>virtual machine</b>. A stack machine keeps temporary values on a stack. Each instruction pops its inputs and pushes its result.</p>
<p>Flat bytecode is compact, easy to save or send, and simple to step through, which is great for things like visual-programming blocks or a "robot programming" game mechanic.</p>`,
  uses:[`<b>Programming puzzle games</b> where players write tiny programs.`,
        `<b>Replays and macros</b> stored as instruction lists.`,
        `<b>Understanding Luau</b>: its compiler and VM work on the same principle, with registers instead of a stack.`],
  gotchas:[`Untrusted bytecode can loop forever. Count instructions and stop at a budget.`,
           `Validate stack depth: popping an empty stack must be an error, not nil maths.`]
});

T({
  id:'ip-sandbox', title:'Sandboxing user scripts', short:'limits on what and how much', sig:'env whitelist · instruction budget · output limits',
  ex:{code:`
local function RunWithBudget(code, budget)
    local stack, pc, steps = {}, 1, 0
    while pc <= #code do
        steps += 1
        if steps > budget then return nil, "ran too long" end
        local op = code[pc]
        if op == "jump" then
            pc = code[pc + 1]
        elseif op == "push" then
            table.insert(stack, code[pc + 1]); pc += 2
        else
            return nil, "unknown instruction " .. tostring(op)
        end
    end
    return stack[#stack]
end

print(RunWithBudget({ "push", 7 }, 100))
print(RunWithBudget({ "jump", 1 }, 100))
print(RunWithBudget({ "explode" }, 100))`,
  steps:[
    ['print(RunWithBudget({ "push", 7 }', 'A well-behaved program finishes well within its budget.', null, '7'],
    ['print(RunWithBudget({ "jump", 1 }', 'This one jumps to itself forever…'],
    ['if steps > budget', '…until the step counter hits the budget and the VM stops it.', {steps:'101'}, 'nil ran too long'],
    ['print(RunWithBudget({ "explode" }', 'Anything not on the whitelist of instructions is refused.', null, 'nil unknown instruction explode'],
  ]},
  body:`<p>If players can write code (logic blocks, programmable robots, custom game modes), your interpreter is now a security boundary. Defend it on three fronts:</p>
<ul><li><b>Capability</b>: only expose a whitelist of operations and data, never your real tables or Instances.</li>
<li><b>Time</b>: count instructions and stop at a budget, so infinite loops can't freeze a server.</li>
<li><b>Space</b>: cap stack depth, string lengths and output size.</li></ul>`,
  uses:[`<b>User-generated logic</b> in sandbox and puzzle games.`],
  gotchas:[`Roblox's <code>loadstring</code> is disabled by default for good reason. A custom interpreter with limits is the safe way to run player logic.`]
});
})();
